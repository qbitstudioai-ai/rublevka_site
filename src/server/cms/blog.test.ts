import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { randomUUID } from "node:crypto";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { emptyBlogContent } from "@/content/blog";
import { db, pool } from "../events/db";
import { provisionSiteStaff, findSiteUser, startSiteLogin, syncBlogOwner } from "./staff";
import { readDocument } from "./store";
import { siteDefaults } from "./defaults";
import { cmsSiteDocuments } from "./schema";
import { changeBlogNote, indexableBlogNotes, publicBlogNote, publicBlogPage, publishedBlogContentDate, readBlogNote, recordBlogRead } from "./blog";

let actor: string;
before(async () => {
  const target = new URL(process.env.DATABASE_URL ?? "");
  assert.equal(target.hostname, "127.0.0.1");
  assert.equal(target.pathname, "/rublevka_events_test");
  await migrate(db, { migrationsFolder: "drizzle" });
  actor = await provisionSiteStaff(null, "blog-test-admin", "blog test administrator password", "admin");
});
after(() => pool.end());

test("migration over PARTNERS-01 preserves its eleven documents and all stored editions", async () => {
  await pool.query("CREATE DATABASE rublevka_blog_migration_test");
  const url = new URL(process.env.DATABASE_URL!);
  url.pathname = "/rublevka_blog_migration_test";
  const legacyPool = new Pool({ connectionString: url.href });
  const legacyDb = drizzle(legacyPool);
  const directory = await mkdtemp(join(tmpdir(), "blog-migrations-"));
  try {
    await mkdir(join(directory, "meta"));
    const journal = JSON.parse(await readFile("drizzle/meta/_journal.json", "utf8"));
    journal.entries = journal.entries.filter(({ idx }: { idx: number }) => idx <= 12);
    await writeFile(join(directory, "meta/_journal.json"), JSON.stringify(journal));
    await Promise.all(journal.entries.map(({ tag }: { tag: string }) => copyFile(join("drizzle", tag + ".sql"), join(directory, tag + ".sql"))));
    await migrate(legacyDb, { migrationsFolder: directory });
    const legacyDocuments = Object.entries(siteDefaults).filter(([key]) => key !== "blog" && key !== "dop-uslugi");
    await legacyPool.query(`insert into cms_site_documents (key, draft, published, previous, state, revision)
      select key, value, value, value, 'review', 3 from jsonb_each($1::jsonb)
      on conflict (key) do update set previous=excluded.previous, state=excluded.state, revision=excluded.revision`,
      [JSON.stringify(Object.fromEntries(legacyDocuments))]);
    const before = await legacyDb.select().from(cmsSiteDocuments).orderBy(cmsSiteDocuments.key);
    assert.equal(before.length, 11);
    await migrate(legacyDb, { migrationsFolder: "drizzle" });
    const after = await legacyDb.select().from(cmsSiteDocuments).orderBy(cmsSiteDocuments.key);
    const existing = new Set(before.map(({ key }) => key));
    assert.deepEqual(after.filter(({ key }) => existing.has(key)), before);
    assert.equal(after.find(({ key }) => key === "blog")?.revision, 1);
    assert.deepEqual(after.find(({ key }) => key === "dop-uslugi")?.published, siteDefaults["dop-uslugi"]);
  } finally {
    await legacyPool.end();
    await rm(directory, { recursive: true, force: true });
  }
});

test("migrates settings and publishes an independent, stable note with revision checks and restoration", async () => {
  assert.equal((await readDocument("blog")).published.heading, "Записки Хозяйки");
  const body = { ...emptyBlogContent, title: "Роща", blocks: [{ kind: "paragraph" as const, text: [{ text: "Первая версия." }] }] };
  const draft = await changeBlogNote({ command: "save", content: body }, actor);
  assert.equal((await publicBlogPage(1)).notes.length, 0);
  const published = await changeBlogNote({ ...draft, command: "publish", content: body }, actor);
  assert.ok(published.slug);
  const edited = { ...body, title: "Роща вечером" };
  const saved = await changeBlogNote({ ...published, command: "save", content: edited }, actor);
  assert.equal((await publicBlogNote(published.slug))?.content.title, "Роща");
  await assert.rejects(changeBlogNote({ ...published, command: "save", content: body }, actor), /Обновите страницу/u);
  const again = await changeBlogNote({ ...saved, command: "publish", content: edited }, actor);
  assert.equal(again.slug, published.slug);
  assert.equal(again.publishedAt, published.publishedAt);
  const hidden = await changeBlogNote({ ...again, command: "unpublish" }, actor);
  assert.equal(await publicBlogNote(published.slug), null);
  const removed = await changeBlogNote({ ...hidden, command: "delete" }, actor);
  const record = await readBlogNote(removed.id);
  const first = record?.history.find(({ revision }) => revision === 1);
  assert.ok(first);
  await changeBlogNote({ ...removed, command: "restore", historyId: first.id }, actor);
  assert.equal((await readBlogNote(removed.id))?.draft.title, body.title);
  assert.equal(await publicBlogNote(published.slug), null);
});

test("sitemap lastmod tracks changed publications, including a return to a previous edition", async () => {
  const content = { ...emptyBlogContent, title: "Тест lastmod", indexable: true, blocks: [{ kind: "paragraph" as const, text: [{ text: "Первая редакция." }] }] };
  const note = await changeBlogNote({ command: "publish", content }, actor);
  const lastmod = async () => (await indexableBlogNotes()).find(({ slug }) => slug === note.slug)?.lastModified;
  const publishedAt = new Date(note.publishedAt!);
  // A transaction's history timestamp can precede the assigned publication date.
  await pool.query("update cms_blog_history set created_at=$1 where note_id=$2", [new Date(publishedAt.getTime() - 10), note.id]);
  const initial = await lastmod();
  assert.deepEqual(initial, publishedAt);
  assert.deepEqual(await publishedBlogContentDate(note.id), publishedAt);
  const edited = { ...content, title: "Тест исправленной публикации" };
  const draft = await changeBlogNote({ ...note, command: "save", content: edited }, actor);
  await recordBlogRead(note.slug!, randomUUID());
  assert.deepEqual(await lastmod(), initial);

  const second = await changeBlogNote({ ...draft, command: "publish", content: edited }, actor);
  const changed = await lastmod();
  assert.ok(changed && changed > initial);
  assert.deepEqual(await publishedBlogContentDate(note.id), changed);
  const duplicate = await changeBlogNote({ ...second, command: "publish", content: edited }, actor);
  assert.deepEqual(await lastmod(), changed);
  const reverted = await changeBlogNote({ ...duplicate, command: "publish", content }, actor);
  assert.ok((await lastmod())! > changed);

  await pool.query("delete from cms_blog_history where note_id=$1", [note.id]);
  assert.equal(await lastmod(), null);
  assert.equal(await publishedBlogContentDate(note.id), null);
  await changeBlogNote({ ...reverted, command: "delete" }, actor);
  assert.equal(await lastmod(), undefined);
});

test("public read counts start at zero, count repeat visits and deduplicate delivery", async () => {
  const content = { ...emptyBlogContent, title: "Прочтения", blocks: [{ kind: "paragraph" as const, text: [{ text: "Содержимое записки." }] }] };
  const draft = await changeBlogNote({ command: "save", content }, actor);
  const note = await changeBlogNote({ ...draft, command: "publish", content }, actor);
  assert.ok(note.slug);
  const slug = note.slug;

  assert.equal((await publicBlogPage(1)).notes.find((row) => row.id === note.id)?.readCount, 0);
  const firstVisit = randomUUID();
  await Promise.all([recordBlogRead(slug, firstVisit), recordBlogRead(slug, firstVisit)]);
  assert.equal((await publicBlogNote(slug))?.readCount, 1);
  await Promise.all([recordBlogRead(slug, randomUUID()), recordBlogRead(slug, randomUUID())]);
  assert.equal((await publicBlogPage(1)).notes.find((row) => row.id === note.id)?.readCount, 3);
  assert.equal((await recordBlogRead("unpublished-note", randomUUID())), false);

  const hidden = await changeBlogNote({ ...note, command: "unpublish" }, actor);
  assert.equal(await recordBlogRead(slug, randomUUID()), false);
  const publishedAgain = await changeBlogNote({ ...hidden, command: "publish", content }, actor);
  assert.equal((await publicBlogNote(slug))?.readCount, 3);
  await changeBlogNote({ ...publishedAgain, command: "delete" }, actor);
  assert.equal(await recordBlogRead(slug, randomUUID()), false);
});

test("env credentials retain author identity, revoke old sessions and reject conflicts with staff", async () => {
  process.env.BLOG_OWNER_LOGIN = "blog-test-owner";
  process.env.BLOG_OWNER_PASSWORD = "first blog test passphrase";
  assert.equal(await syncBlogOwner(), "synced");
  assert.equal(await startSiteLogin("blog-test-owner", "wrong blog test passphrase", true), null);
  const first = await startSiteLogin("blog-test-owner", process.env.BLOG_OWNER_PASSWORD, true);
  assert.ok(first);
  const owner = await findSiteUser(first);
  assert.equal(owner?.role, "blog_author");
  process.env.BLOG_OWNER_PASSWORD = "changed but not provisioned password";
  assert.equal(await findSiteUser(first), null);
  process.env.BLOG_OWNER_PASSWORD = "first blog test passphrase";
  for (let attempt = 0; attempt < 8; attempt++) {
    assert.equal(await startSiteLogin("blog-test-owner", "wrong", true), null);
  }
  assert.equal(await startSiteLogin("blog-test-owner", process.env.BLOG_OWNER_PASSWORD, true), null);
  process.env.BLOG_OWNER_LOGIN = "blog-test-admin";
  await assert.rejects(syncBlogOwner(), /Логин автора уже занят/u);
  process.env.BLOG_OWNER_LOGIN = "blog-test-owner-new";
  process.env.BLOG_OWNER_PASSWORD = "second blog test passphrase";
  assert.equal(await syncBlogOwner(), "synced");
  assert.equal(await findSiteUser(first), null);
  const second = await startSiteLogin("blog-test-owner-new", process.env.BLOG_OWNER_PASSWORD, true);
  assert.ok(second);
  assert.equal((await findSiteUser(second))?.id, owner?.id);
  delete process.env.BLOG_OWNER_LOGIN;
  delete process.env.BLOG_OWNER_PASSWORD;
  assert.equal(await findSiteUser(second), null);
  assert.equal(await syncBlogOwner(), "disabled");
});

test("public pages paginate and allocate a distinct URL when headlines match", async () => {
  const content = { ...emptyBlogContent, title: "Дневник", blocks: [{ kind: "paragraph" as const, text: [{ text: "Запись для проверки разбивки." }] }] };
  await assert.rejects(changeBlogNote({ command: "save", content: {
    ...content, blocks: [{ kind: "paragraph", text: [{ text: "Ссылка", href: "javascript:alert(1)" }] }],
  } }, actor), /адреса ссылок/u);
  const notes = [];
  for (let i = 0; i < 11; i += 1) notes.push(await changeBlogNote({ command: "publish", content }, actor));
  assert.equal(new Set(notes.map(({ slug }) => slug)).size, 11);
  const first = await publicBlogPage(1);
  const second = await publicBlogPage(2);
  assert.equal(first.notes.length, 10);
  assert.equal(first.more, true);
  assert.equal(second.notes.length, 1);
  assert.equal(second.more, false);
  assert.equal(first.notes[0].publishedAt?.getTime(), Math.max(...notes.map(({ publishedAt }) => Date.parse(publishedAt!))));
});
