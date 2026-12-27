import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { and, eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Children, isValidElement } from "react";
import sharp from "sharp";
import { getSeasonSelection } from "../../../events-original/lib/shared/season";
import { emptyBlogContent } from "@/content/blog";
import ExtraServicesPage from "@/app/(public)/dop-uslugi/page";
import { blogIndexMetadata, blogNoteMetadata, liveNote } from "./blog-public";
import { changeBlogNote, registerBlogImage } from "./blog";
import { schemaImages } from "./published-schema";
import { getSiteUrl } from "../site-url";
import { db, pool } from "../events/db";
import { cmsSiteStaff } from "./auth-schema";
import { siteDefaults } from "./defaults";
import { isPublishedExtraServicesCategory } from "./extra-services";
import { prepareCmsImage, storeCmsImage } from "./image";
import { getSeasonMedia } from "./season";
import { CmsError, type SiteData } from "./model";
import {
  cmsSiteContentAudit,
  cmsSiteDocumentMediaDrafts,
  cmsSiteDocuments,
} from "./schema";
import {
  publishDraft,
  readDocument,
  readPublished,
  restorePublished,
  saveDraft,
  seedSiteContent,
  submitDraft,
} from "./store";

let admin: string;
let editor: string;
let mediaDirectory: string;

before(async () => {
  mediaDirectory = await mkdtemp(join(tmpdir(), "rublevka-cms-media-"));
  process.env.CMS_MEDIA_DIR = mediaDirectory;
  const target = new URL(process.env.DATABASE_URL ?? "");
  assert.ok(
    ["127.0.0.1", "localhost"].includes(target.hostname) &&
      target.pathname === "/rublevka_events_test" &&
      !target.search &&
      !target.hash,
    "CMS tests require an isolated local PostgreSQL database",
  );
  await migrate(db, { migrationsFolder: "drizzle" });
  await migrate(db, { migrationsFolder: "drizzle" });
  assert.equal(await seedSiteContent(), 10);
  assert.equal(await seedSiteContent(), 0);
  assert.deepEqual(await readPublished("partnery"), siteDefaults.partnery);

  const staff = await db
    .insert(cmsSiteStaff)
    .values([
      {
        login: "site-test-admin",
        role: "admin",
        passwordHash: "disabled-test-fixture",
      },
      {
        login: "site-test-editor",
        role: "editor",
        passwordHash: "disabled-test-fixture",
      },
    ])
    .returning();
  admin = staff.find((user) => user.role === "admin")!.id;
  editor = staff.find((user) => user.role === "editor")!.id;
});
after(async () => {
  await pool.end();
  await rm(mediaDirectory, {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 100,
  });
});

test("a three-chapter PostgreSQL record keeps existing edits and publishes chapter V through review", async () => {
  const published = {
    ...siteDefaults.book,
    chapters: structuredClone([
      siteDefaults.book.chapters[0],
      siteDefaults.book.chapters[2],
      siteDefaults.book.chapters[3],
    ]),
  };
  published.chapters[0].title = "Старая обложка";
  const draft = structuredClone(published);
  draft.chapters[0].title = "Обложка в черновике";
  const key = eq(cmsSiteDocuments.key, "book");
  await db.update(cmsSiteDocuments).set({ published, draft, state: "draft" }).where(key);

  const legacy = await readDocument("book");
  assert.deepEqual(legacy.draft.chapters.map((chapter) => chapter.layout), [
    "opening", "events", "index", "closing", "manifesto",
  ]);
  assert.equal(legacy.draft.chapters[0].title, "Обложка в черновике");
  assert.equal(legacy.published.chapters[0].title, "Старая обложка");
  assert.deepEqual(legacy.draft.chapters.slice(2, 4).map((chapter) => chapter.layout), ["index", "closing"]);
  assert.deepEqual(legacy.published.chapters.slice(2, 4).map((chapter) => chapter.layout), ["index", "closing"]);
  const [untouched] = await db.select().from(cmsSiteDocuments).where(key);
  assert.deepEqual(untouched.published, published);
  assert.deepEqual(untouched.draft, draft);
  assert.equal(untouched.state, "draft");
  assert.equal(untouched.revision, legacy.revision);
  await assert.rejects(saveDraft("book", draft, legacy.revision, admin), CmsError);

  const chapter = legacy.draft.chapters[4];
  assert.ok(chapter.layout === "manifesto");
  chapter.subtitle = "Тепло и внимание к каждому Гостю!";
  const saved = await saveDraft("book", legacy.draft, legacy.revision, admin);
  assert.deepEqual(await readPublished("book"), legacy.published);
  const review = await submitDraft("book", saved.revision, admin);
  const live = await publishDraft("book", review.revision, admin);
  assert.deepEqual(await readPublished("book"), legacy.draft);

  await restorePublished("book", live.revision, admin);
  assert.deepEqual(await readPublished("book"), legacy.published);
});

test("editing and review preserve the public page until an administrator publishes, with rollback", async () => {
  const current = await readDocument("prozhivanie");
  const content = structuredClone(current.draft);
  content.title = "Тестовый SEO-заголовок раздела проживания";
  content.items[0].description = "Тестовое описание дома.";
  content.items[0].photo = "cottage";

  const draft = await saveDraft(
    "prozhivanie",
    content,
    current.revision,
    editor,
  );
  assert.deepEqual(
    await readPublished("prozhivanie"),
    siteDefaults.prozhivanie,
  );
  await assert.rejects(
    publishDraft("prozhivanie", draft.revision, editor),
    CmsError,
  );
  const review = await submitDraft("prozhivanie", draft.revision, editor);
  await assert.rejects(
    publishDraft("prozhivanie", draft.revision, admin),
    CmsError,
  );
  const published = await publishDraft("prozhivanie", review.revision, admin);
  assert.deepEqual(await readPublished("prozhivanie"), content);
  assert.equal((await readDocument("prozhivanie")).hasPrevious, true);
  assert.equal(await seedSiteContent(), 0);
  assert.deepEqual(await readPublished("prozhivanie"), content);

  const pending = { ...content, body: "Следующая редакция ещё готовится." };
  const nextDraft = await saveDraft(
    "prozhivanie",
    pending,
    published.revision,
    editor,
  );
  await restorePublished("prozhivanie", nextDraft.revision, admin);
  assert.deepEqual(
    await readPublished("prozhivanie"),
    siteDefaults.prozhivanie,
  );
  const restored = await readDocument("prozhivanie");
  assert.equal(restored.state, "draft");
  assert.deepEqual(restored.draft, pending);
});

test("extra services start with an empty banner and require a price and note before publication", async () => {
  const key = "dop-uslugi";
  const initial = await readDocument(key);
  assert.deepEqual(initial.published, { photo: "", categories: [] });
  const service = {
    id: "test-service", name: "Тестовая услуга", description: "Полное описание.",
    price: "", priceNote: "", gallery: ["woodland-path", "oak-forest"], visible: true,
  };
  const document = {
    photo: "",
    categories: [{ id: "test-category", name: "Тестовая тематика", photo: "oak-forest", visible: true, services: [service] }],
  };
  let saved = await saveDraft(key, document, initial.revision, editor);
  await assert.rejects(publishDraft(key, saved.revision, admin), /цену и комментарий/u);
  assert.deepEqual(await readPublished(key), initial.published);

  service.price = "2500,50";
  saved = await saveDraft(key, document, saved.revision, editor);
  await assert.rejects(publishDraft(key, saved.revision, admin), /цену и комментарий/u);
  service.priceNote = "за одного человека";
  saved = await saveDraft(key, document, saved.revision, editor);
  const review = await submitDraft(key, saved.revision, editor);
  const live = await publishDraft(key, review.revision, admin);
  const published = await readPublished(key);
  assert.deepEqual(published, document);
  const [category] = published.categories;
  assert.ok(isPublishedExtraServicesCategory(category));
  assert.ok(!isPublishedExtraServicesCategory({ ...category, visible: false }));
  assert.ok(!isPublishedExtraServicesCategory({ ...category, services: [] }));
  assert.ok(!isPublishedExtraServicesCategory({ ...category, services: [{ ...service, visible: false }] }));
  await restorePublished(key, live.revision, admin);
  assert.deepEqual(await readPublished(key), initial.published);
});

test("the assistant reads only published extra-service notes through the existing catalog", async () => {
  const { assistantRequest } = await import("../assistant/http");
  const { pageContext } = await import("../assistant/chat-contract");
  const { publicContent, publishedSite } = await import("./public");
  const original = { CMS_ENABLED: process.env.CMS_ENABLED, ASSISTANT_KNOWLEDGE_KEY: process.env.ASSISTANT_KNOWLEDGE_KEY };
  const key = "dop-uslugi";
  const token = "local-extra-services-knowledge";
  process.env.CMS_ENABLED = "true";
  process.env.ASSISTANT_KNOWLEDGE_KEY = token;
  const initial = await readDocument(key);
  const sectionNote = "Справка по разделу.";
  const itemNote = "Справка по услуге.\n\nВторой абзац.";
  const service = {
    id: "shared-id", name: "Прокат", description: "Опубликованное описание.",
    price: "2500,50", priceNote: "за сутки", gallery: ["woodland-path"], visible: true,
    assistantKnowledge: itemNote,
  };
  const category = { id: "active", name: "Проверочная тематика", photo: "", visible: true, services: [
    service,
    { ...service, id: "hidden-service", name: "Скрытая услуга", visible: false },
  ] };
  const document = { photo: "", assistantKnowledge: sectionNote, categories: [
    category,
    { ...category, id: "second", name: "Другая тематика", services: [{ ...service, assistantKnowledge: "" }] },
    { ...category, id: "hidden-category", name: "Скрытая тематика", visible: false },
  ] };
  async function get(path: string, search = "", status = 200, authorization = token) {
    const response = await assistantRequest(new Request("http://localhost/api/assistant/v1/" + path + search, {
      headers: authorization ? { Authorization: "Bearer " + authorization } : {},
    }), path.split("/"));
    assert.equal(response.status, status);
    return (await response.json()).data;
  }
  try {
    await assert.rejects(saveDraft(key, { ...document, assistantKnowledge: "я".repeat(20001) }, initial.revision, editor), CmsError);
    const draft = await saveDraft(key, document, initial.revision, editor);
    assert.equal((await get("services/dop-uslugi")).assistantKnowledge, null);
    const review = await submitDraft(key, draft.revision, editor);
    assert.equal((await get("services", "?section=dop-uslugi")).total, 1);
    const live = await publishDraft(key, review.revision, admin);
    assert.equal((await get("services/dop-uslugi")).assistantKnowledge, sectionNote);
    const catalog = await get("services", "?section=dop-uslugi");
    assert.deepEqual(catalog.items.map((item: { title: string }) => item.title), ["Доп. услуги", "Прокат", "Прокат"]);
    assert.doesNotMatch(JSON.stringify(catalog), /assistantKnowledge|Справка/u);
    const [, first, second] = catalog.items;
    assert.notEqual(first.id, second.id);
    assert.match(first.id, /^[a-z0-9][a-z0-9-]{0,99}$/);
    assert.deepEqual((await get("services", "?q=" + encodeURIComponent("Проверочная"))).items, [first]);
    const detailRoute = "services/" + first.id;
    const detail = await get(detailRoute);
    assert.equal(detail.assistantKnowledge, itemNote);
    assert.equal(detail.priceRub, 2500.50);
    assert.equal(detail.priceNote, "за сутки");
    assert.match(detail.details, /за сутки/u);
    assert.match(detail.url, /\/dop-uslugi\/active$/u);
    assert.equal((await get("services/" + second.id)).assistantKnowledge, null);
    await get(detailRoute, "", 401, "");
    await get(detailRoute, "", 401, "wrong-key");
    assert.deepEqual(await pageContext({ path: "/dop-uslugi/active" }), {
      route: "/dop-uslugi/active", type: "service", id: key, stay: null,
    });
    assert.equal((await pageContext({ path: "/dop-uslugi/hidden-category" })).type, "other");
    assert.doesNotMatch(JSON.stringify(await publicContent(key)), /assistantKnowledge|Справка/u);
    assert.doesNotMatch(JSON.stringify((await publishedSite())[key]), /assistantKnowledge|Справка/u);
    const cleared = await saveDraft(key, { ...document, categories: [{ ...category, services: [
      { ...service, assistantKnowledge: "" },
    ] }] }, live.revision, editor);
    assert.equal((await get(detailRoute)).assistantKnowledge, itemNote);
    const updated = await publishDraft(key, cleared.revision, admin);
    assert.equal((await get(detailRoute)).assistantKnowledge, null);
    await restorePublished(key, updated.revision, admin);
    assert.equal((await get(detailRoute)).assistantKnowledge, itemNote);
  } finally {
    const current = await readDocument(key);
    const clean = await saveDraft(key, initial.published, current.revision, admin);
    await publishDraft(key, clean.revision, admin);
    for (const [name, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

test("the Partners document uses CMS review, publication and restoration in PostgreSQL", async () => {
  const initial = await readDocument("partnery");
  const document = structuredClone(initial.draft);
  const direction = document.directions[0];
  direction.partners.push({
    id: "test-partner", name: "Локальная проверка", phone: "", website: "",
    contact: "", description: "", visible: true,
  });
  const draft = await saveDraft("partnery", document, initial.revision, editor);
  assert.deepEqual(await readPublished("partnery"), initial.published);
  await assert.rejects(publishDraft("partnery", draft.revision, admin), /телефон или адрес сайта/u);
  const removed = { ...document, directions: document.directions.slice(1) };
  await assert.rejects(saveDraft("partnery", removed, draft.revision, editor), /Перенесите/u);
  direction.partners[0].website = "https://example.com/";
  direction.partners[0].gallery = ["missing-partner-photo"];
  const missing = await saveDraft("partnery", document, draft.revision, editor);
  await assert.rejects(publishDraft("partnery", missing.revision, admin), /Сначала опубликуйте выбранные фотографии/u);
  direction.partners[0].gallery = ["woodland-path", "oak-forest"];
  const saved = await saveDraft("partnery", document, missing.revision, editor);
  const review = await submitDraft("partnery", saved.revision, editor);
  await assert.rejects(publishDraft("partnery", review.revision, editor), CmsError);
  const published = await publishDraft("partnery", review.revision, admin);
  assert.deepEqual(await readPublished("partnery"), document);
  await assert.rejects(restorePublished("partnery", published.revision, editor), CmsError);
  const legacy = await restorePublished("partnery", published.revision, admin);
  assert.deepEqual(await readPublished("partnery"), initial.published);
  const galleryPublication = await restorePublished("partnery", legacy.revision, admin);
  assert.deepEqual(await readPublished("partnery"), document);
  const [partner] = direction.partners.splice(0, 1);
  document.directions[1].partners.push(partner);
  const moved = await saveDraft("partnery", document, galleryPublication.revision, editor);
  assert.deepEqual((await readDocument("partnery")).draft.directions[1].partners[0].gallery, ["woodland-path", "oak-forest"]);
  const secondPublication = await publishDraft("partnery", moved.revision, admin);
  await restorePublished("partnery", secondPublication.revision, admin);
  assert.deepEqual((await readPublished("partnery")).directions[0].partners[0].gallery, ["woodland-path", "oak-forest"]);
});

test("concurrent saves reject stale revisions and contact publications are audited", async () => {
  const current = await readDocument("contacts");
  const candidates = await Promise.allSettled([
    saveDraft(
      "contacts",
      { ...current.draft, phone: "+7 (999) 000-00-01" },
      current.revision,
      editor,
    ),
    saveDraft(
      "contacts",
      { ...current.draft, phone: "+7 (999) 000-00-02" },
      current.revision,
      editor,
    ),
  ]);
  assert.equal(
    candidates.filter((result) => result.status === "fulfilled").length,
    1,
  );
  assert.deepEqual(await readPublished("contacts"), siteDefaults.contacts);
  const next = await readDocument("contacts");
  await publishDraft("contacts", next.revision, admin);
  assert.equal((await readPublished("contacts")).phone, next.draft.phone);
  const audit = await db
    .select()
    .from(cmsSiteContentAudit)
    .where(
      and(
        eq(cmsSiteContentAudit.documentKey, "contacts"),
        eq(cmsSiteContentAudit.action, "publish"),
      ),
    );
  assert.equal(audit[0].actorId, admin);
});

test("duplicate SEO titles and missing media references fail publication", async () => {
  const current = await readDocument("galereya");
  const duplicate = await saveDraft(
    "galereya",
    { ...current.draft, title: siteDefaults.kontakty.title },
    current.revision,
    editor,
  );
  await assert.rejects(
    publishDraft("galereya", duplicate.revision, admin),
    /SEO-заголовок/,
  );
  const invalidMedia = await saveDraft(
    "galereya",
    { ...current.draft, photo: "absent-cms-image" },
    duplicate.revision,
    editor,
  );
  await assert.rejects(
    publishDraft("galereya", invalidMedia.revision, admin),
    /фотографи/,
  );
  assert.deepEqual(await readPublished("galereya"), siteDefaults.galereya);
});

test("a fabricated upload cannot be published and published references cannot be removed", async () => {
  const document = await readDocument("media");
  const missing = "7".repeat(64);
  const src = "/cms-media/" + missing + ".webp";
  const draft = await saveDraft(
    "media",
    {
      items: [
        ...document.draft.items,
        {
          id: "upload-" + missing,
          name: "Отсутствующая фотография",
          alt: "Отсутствующая фотография",
          description: "Описание к тестовой записи",
          sourceUrl: src,
          src,
          width: 100,
          height: 100,
          focalPoint: "50% 50%",
        },
      ],
    },
    document.revision,
    editor,
  );
  await assert.rejects(
    publishDraft("media", draft.revision, admin),
    /файлов отсутствует/,
  );
  const broken = await saveDraft(
    "media",
    { items: document.draft.items.filter((item) => item.id !== "house-oaks") },
    draft.revision,
    editor,
  );
  await assert.rejects(
    publishDraft("media", broken.revision, admin),
    /фотографи/,
  );
  assert.deepEqual(await readPublished("media"), document.published);
});

test("a page and its stable media replacement publish atomically", async () => {
  const page = await readDocument("prozhivanie");
  const media = await readDocument("media");
  const digest = "c".repeat(64);
  const replacementSrc = `/cms-media/${digest}.webp`;
  await storeCmsImage(
    `${digest}.webp`,
    await sharp({
      create: {
        width: 16,
        height: 9,
        channels: 3,
        background: "#6b4b2a",
      },
    }).webp().toBuffer(),
  );
  const replacementMedia = structuredClone(media.published);
  const replacement = replacementMedia.items.find(
    (item) => item.id === "house-oaks",
  );
  assert.ok(replacement);
  Object.assign(replacement, {
    src: replacementSrc,
    sourceUrl: replacementSrc,
    width: 16,
    height: 9,
  });

  const saved = await saveDraft(
    "prozhivanie",
    page.draft,
    page.revision,
    editor,
    { revision: media.revision, input: replacementMedia },
  );
  assert.equal(
    (await readPublished("media")).items.find(
      (item) => item.id === "house-oaks",
    )?.src,
    media.published.items.find((item) => item.id === "house-oaks")?.src,
  );
  assert.ok(saved.mediaRevision);
  const [link] = await db
    .select()
    .from(cmsSiteDocumentMediaDrafts)
    .where(eq(cmsSiteDocumentMediaDrafts.documentKey, "prozhivanie"));
  assert.equal(link.mediaRevision, saved.mediaRevision);

  // Emulate a replacement saved before the linkage migration was deployed.
  await db
    .delete(cmsSiteDocumentMediaDrafts)
    .where(eq(cmsSiteDocumentMediaDrafts.documentKey, "prozhivanie"));

  // Publishing can happen after a reload or by another administrator, so the
  // server must remember the media draft without a client-supplied revision.
  await publishDraft("prozhivanie", saved.revision, admin);
  assert.equal(
    (await readPublished("media")).items.find(
      (item) => item.id === "house-oaks",
    )?.src,
    replacementSrc,
  );
  assert.equal((await readPublished("prozhivanie")).photo, "house-oaks");
});

test("publishing media separately clears linked page revisions", async () => {
  const page = await readDocument("prozhivanie");
  const media = await readDocument("media");
  const digest = "e".repeat(64);
  const replacementSrc = `/cms-media/${digest}.webp`;
  await storeCmsImage(
    `${digest}.webp`,
    await sharp({
      create: {
        width: 18,
        height: 10,
        channels: 3,
        background: "#345f87",
      },
    }).webp().toBuffer(),
  );
  const replacementMedia = structuredClone(media.published);
  const replacement = replacementMedia.items.find(
    (item) => item.id === "house-oaks",
  );
  assert.ok(replacement);
  Object.assign(replacement, {
    src: replacementSrc,
    sourceUrl: replacementSrc,
    width: 18,
    height: 10,
  });

  const saved = await saveDraft(
    "prozhivanie",
    page.draft,
    page.revision,
    editor,
    { revision: media.revision, input: replacementMedia },
  );
  assert.ok(saved.mediaRevision);
  await publishDraft("media", saved.mediaRevision, admin);
  assert.equal(
    (await db.select().from(cmsSiteDocumentMediaDrafts)).length,
    0,
  );

  await publishDraft("prozhivanie", saved.revision, admin);
  assert.equal(
    (await readPublished("media")).items.find(
      (item) => item.id === "house-oaks",
    )?.src,
    replacementSrc,
  );
});

test("assistant knowledge stays private, follows publication and can be replaced or cleared", async () => {
  const { assistantRequest } = await import("../assistant/http");
  const { publishedSite } = await import("./public");
  const original = { CMS_ENABLED: process.env.CMS_ENABLED, ASSISTANT_KNOWLEDGE_KEY: process.env.ASSISTANT_KNOWLEDGE_KEY };
  process.env.CMS_ENABLED = "true";
  process.env.ASSISTANT_KNOWLEDGE_KEY = "local-test-knowledge";
  const first = "Справочная заметка для гостя.\n\nВторой абзац с кириллицей.";
  const second = "Изменённая справочная заметка.";
  async function get(path: string, key?: string) {
    const response = await assistantRequest(new Request("http://localhost/api/assistant/v1/" + path, {
      headers: key ? { Authorization: "Bearer " + key } : {},
    }), path.split("/"));
    return { status: response.status, ...await response.json() };
  }
  try {
    const contacts = await readDocument("contacts");
    const rooms = await readDocument("prozhivanie");
    const services = await readDocument("uslugi");
    const key = process.env.ASSISTANT_KNOWLEDGE_KEY;
    const serviceItem = services.published.items.find((item) => item.visible);
    for (const draft of [first, second, ""]) {
      const currentContacts = await readDocument("contacts");
      const currentRooms = await readDocument("prozhivanie");
      const currentServices = await readDocument("uslugi");
      const savedContacts = await saveDraft("contacts", { ...contacts.published, guestInformation: {
        ...contacts.published.guestInformation, restaurant: "Ресторан из тестового каталога",
        assistantKnowledge: draft, restaurantAssistantKnowledge: draft,
      } }, currentContacts.revision, editor);
      const savedRooms = await saveDraft("prozhivanie", { ...rooms.published, items: rooms.published.items.map((item, index) =>
        index === 0 ? { ...item, assistantKnowledge: draft } : item) }, currentRooms.revision, editor);
      const savedServices = await saveDraft("uslugi", { ...services.published, assistantKnowledge: draft,
        items: services.published.items.map((item) => item.id === serviceItem?.id ? { ...item, assistantKnowledge: draft } : item),
      }, currentServices.revision, editor);
      if (draft === first)
        assert.notEqual((await get("complex", key)).data.assistantKnowledge, first);
      for (const [section, revision] of [
        ["contacts", savedContacts.revision], ["prozhivanie", savedRooms.revision], ["uslugi", savedServices.revision],
      ] as const) {
        await submitDraft(section, revision, editor);
        await publishDraft(section, (await readDocument(section)).revision, admin);
      }
      const routes = ["complex", "services/uslugi", "services/restaurant", "accommodations/" + rooms.published.items[0].id];
      if (serviceItem) routes.push("services/uslugi-" + serviceItem.id);
      assert.equal((await get("events/1")).status, 401);
      for (const path of routes) {
        assert.equal((await get(path)).status, 401);
        assert.equal((await get(path, "wrong-key")).status, 401);
        assert.equal((await get(path, key)).data.assistantKnowledge, draft || null, path);
      }
      for (const path of ["accommodations", "services"])
        assert.doesNotMatch(JSON.stringify(await get(path, key)), /assistantKnowledge/);
      assert.doesNotMatch(JSON.stringify(await publishedSite()), /assistantKnowledge|restaurantAssistantKnowledge/);
    }
    const current = await readDocument("contacts");
    await assert.rejects(saveDraft("contacts", { ...current.draft, guestInformation: {
      ...current.draft.guestInformation, assistantKnowledge: "я".repeat(20001),
    } }, current.revision, editor), CmsError);
  } finally {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("legacy lodging revisions preserve distinct owner edits through read, publish and restore", async () => {
  const { assistantRequest } = await import("../assistant/http");
  const cmsEnabled = process.env.CMS_ENABLED;
  const knowledgeKey = process.env.ASSISTANT_KNOWLEDGE_KEY;
  process.env.CMS_ENABLED = "true";
  process.env.ASSISTANT_KNOWLEDGE_KEY = "local-cms-01-knowledge";
  const request = async (path: string, search = "", status = 200) => {
    const response = await assistantRequest(new Request("http://localhost/api/assistant/v1/" + path + search, {
      headers: { authorization: "Bearer " + process.env.ASSISTANT_KNOWLEDGE_KEY },
    }), path.split("/"));
    assert.equal(response.status, status);
    return (await response.json()).data;
  };
  const key = eq(cmsSiteDocuments.key, "prozhivanie");
  try {
    const legacy = structuredClone(siteDefaults.prozhivanie);
    legacy.items = legacy.items.slice(0, 4);
    for (const item of legacy.items) delete item.lodging;
    const edition = (name: string) => {
      const guide = structuredClone(legacy);
      Object.assign(guide.items[0], {
        description: name,
        assistantKnowledge: name + " для ассистента",
        photo: "cottage",
        lodging: { capacity: 3, adults: 2, amenities: name + " об удобствах" },
      });
      return guide;
    };
    const published = edition("Опубликованный текст владельца");
    const draft = edition("Новый черновик владельца");
    const previous = edition("Предыдущий текст владельца");
    await db.update(cmsSiteDocuments).set({ published, draft, previous, state: "draft" }).where(key);

    const document = await readDocument("prozhivanie");
    assert.equal(document.draft.items[0].description, draft.items[0].description);
    assert.equal(document.published.items[0].description, published.items[0].description);
    const [stored] = await db.select().from(cmsSiteDocuments).where(key);
    assert.deepEqual([stored.draft, stored.published, stored.previous], [draft, published, previous]);
    const list = await request("accommodations", "?capacity=6");
    assert.deepEqual(list.items.map(({ id }: { id: string }) => id), ["bedrooms", "family"]);
    assert.equal((await request("accommodations/room")).assistantKnowledge, published.items[0].assistantKnowledge);
    assert.equal((await request("accommodations/room")).capacity, 2);
    await request("accommodations/modular", "", 404);

    const restored = await restorePublished("prozhivanie", document.revision, admin);
    assert.equal((await request("accommodations/room")).assistantKnowledge, previous.items[0].assistantKnowledge);
    const editable = await readDocument("prozhivanie");
    assert.equal(editable.revision, restored.revision);
    assert.equal(editable.draft.items[0].description, draft.items[0].description);
    const modular = editable.draft.items.find(({ id }) => id === "modular")!;
    assert.equal(modular.visible, false);
    modular.description = "Описание модульного дома для проверки публикации";
    modular.lodging = { standardCapacity: 2, maximumCapacity: 3, extraBeds: 1, children: 0 };
    modular.assistantKnowledge = "Сведения о модульном доме для ассистента";
    modular.photo = "cottage"; // Existing catalog asset used only in the test fixture.
    modular.visible = true;
    modular.lodging.adults = 4;
    await assert.rejects(saveDraft("prozhivanie", editable.draft, editable.revision, editor), /Количество взрослых/u);
    modular.lodging.adults = 3;
    const saved = await saveDraft("prozhivanie", editable.draft, editable.revision, editor);
    await request("accommodations/modular", "", 404);
    await submitDraft("prozhivanie", saved.revision, editor);
    const accepted = await publishDraft("prozhivanie", (await readDocument("prozhivanie")).revision, admin);
    const detail = await request("accommodations/modular");
    assert.equal(detail.description, modular.description);
    assert.equal(detail.assistantKnowledge, modular.assistantKnowledge);
    assert.equal(detail.children, 0);
    assert.equal(detail.maximumCapacity, 3);
    assert.equal(detail.extraBedPriceRub, null);
    assert.equal(detail.photos.length, 1);
    const { resolveCards } = await import("../assistant/chat-contract");
    const [card] = await resolveCards([{ type: "accommodation", id: "modular" }]);
    assert.deepEqual(card.telegram?.actions, [
      { kind: "details", path: "/miniapp/prozhivanie/modular" },
      { kind: "dates", path: "/miniapp/bronirovanie?room=modular" },
    ]);
    assert.equal((await request("accommodations/room")).assistantKnowledge, draft.items[0].assistantKnowledge);
    const active = await readPublished("prozhivanie");
    assert.equal(active.items[0].photo, draft.items[0].photo);
    assert.equal(active.items[0].lodging?.amenities, draft.items[0].lodging?.amenities);

    await restorePublished("prozhivanie", accepted.revision, admin);
    assert.equal((await request("accommodations/room")).assistantKnowledge, previous.items[0].assistantKnowledge);
    await request("accommodations/modular", "", 404);
  } finally {
    if (cmsEnabled === undefined) delete process.env.CMS_ENABLED;
    else process.env.CMS_ENABLED = cmsEnabled;
    if (knowledgeKey === undefined) delete process.env.ASSISTANT_KNOWLEDGE_KEY;
    else process.env.ASSISTANT_KNOWLEDGE_KEY = knowledgeKey;
  }
});

test("Telegram cards use published lodging facts, description and photo from CMS", async () => {
  const { resolveCards } = await import("../assistant/chat-contract");
  const previous = process.env.CMS_ENABLED;
  process.env.CMS_ENABLED = "true";
  try {
    const current = await readDocument("prozhivanie");
    const draft = structuredClone(current.published);
    const room = draft.items.find(({ id }) => id === "cottage")!;
    room.lodging = { ...room.lodging, capacity: 2, standardCapacity: 3, maximumCapacity: 4 };
    room.description = "Описание из локальной публикации CMS.";
    room.photo = "house-oaks";
    room.assistantKnowledge = "Приватная информация для ассистента.";
    const saved = await saveDraft("prozhivanie", draft, current.revision, editor);
    const reference = [{ type: "accommodation", id: "cottage" }] as const;
    const [unpublished] = await resolveCards([...reference]);
    assert.doesNotMatch(unpublished.telegram!.text, /локальной публикации/u);
    await submitDraft("prozhivanie", saved.revision, editor);
    await publishDraft("prozhivanie", (await readDocument("prozhivanie")).revision, admin);
    const [published] = await resolveCards([...reference]);
    assert.match(published.telegram!.text, /Описание из локальной публикации CMS\.\n\nСтандартное размещение — 3 гостя\.\nМаксимальное размещение — 4 гостя\./u);
    assert.doesNotMatch(published.telegram!.text, /Приватная/u);
    const media = (await readPublished("media")).items.find(({ id }) => id === "house-oaks")!;
    assert.equal(new URL(published.photo!).pathname, media.src);
  } finally {
    if (previous === undefined) delete process.env.CMS_ENABLED;
    else process.env.CMS_ENABLED = previous;
  }
});

test("house bath appears only after publication and is selected for ten guests", async (t) => {
  const { knowledge } = await import("../assistant/knowledge");
  const { pageContext, resolveCards } = await import("../assistant/chat-contract");
  const originalCmsEnabled = process.env.CMS_ENABLED;
  process.env.CMS_ENABLED = "true";
  t.after(() => {
    if (originalCmsEnabled === undefined) delete process.env.CMS_ENABLED;
    else process.env.CMS_ENABLED = originalCmsEnabled;
  });
  const key = eq(cmsSiteDocuments.key, "prozhivanie");
  const current = await readDocument("prozhivanie");
  const legacyEdition = (guide: SiteData["prozhivanie"]) => ({
    ...guide, items: guide.items.filter(({ id }) => id !== "dom-banya"),
  });
  const published = legacyEdition(current.published);
  const draft = legacyEdition(current.draft);
  const previous = structuredClone(published);
  previous.items[0].description = "Предыдущая редакция владельца";
  await db.update(cmsSiteDocuments).set({ published, draft, previous }).where(key);
  const unaffected = async () => (await db.select().from(cmsSiteDocuments))
    .filter(({ key }) => key !== "prozhivanie").sort((a, b) => a.key.localeCompare(b.key));
  const originalDocuments = await unaffected();
  const record = await readDocument("prozhivanie");
  assert.deepEqual(legacyEdition(record.draft), draft);
  assert.deepEqual(legacyEdition(record.published), published);
  const [stored] = await db.select().from(cmsSiteDocuments).where(key);
  assert.deepEqual([stored.draft, stored.published, stored.previous], [draft, published, previous]);

  const id = "dom-banya";
  const reference = [{ type: "accommodation" as const, id }];
  const detail = () => knowledge("accommodations", id, new URLSearchParams());
  const house = record.draft.items.find((item) => item.id === id)!;
  Object.assign(house, {
    visible: true, description: "Краткое тестовое описание", publicDescription: "Подробное тестовое описание",
    assistantKnowledge: "Внутренняя тестовая справка", photo: "cottage", gallery: ["oak-forest"],
    seo: { title: "Тестовый заголовок", description: "Тестовый сниппет", indexable: false },
  });
  const saved = await saveDraft("prozhivanie", record.draft, record.revision, editor);
  await assert.rejects(detail(), { code: "not_found" });
  await assert.rejects(resolveCards(reference), { code: "invalid_card" });
  await submitDraft("prozhivanie", saved.revision, editor);
  const accepted = await publishDraft("prozhivanie", (await readDocument("prozhivanie")).revision, admin);
  const { data } = await detail();
  assert.ok("assistantKnowledge" in data);
  assert.equal(data.assistantKnowledge, house.assistantKnowledge);
  const count = async (capacity: number) => {
    const { data } = await knowledge("accommodations", undefined, new URLSearchParams({ category: id, capacity: String(capacity) }));
    assert.ok("items" in data && Array.isArray(data.items));
    return data.items.map((item) => "id" in item && item.id);
  };
  assert.deepEqual(await count(10), [id]);
  assert.deepEqual(await count(11), []);
  const [card] = await resolveCards(reference);
  assert.equal(new URL(card.url!).pathname, "/prozhivanie/dom-banya");
  assert.deepEqual(card.telegram?.actions, [
    { kind: "details", path: "/miniapp/prozhivanie/dom-banya" },
    { kind: "dates", path: "/miniapp/bronirovanie?room=dom-banya" },
  ]);
  assert.equal((await pageContext({ path: "/bronirovanie", stay: { adults: 10, categoryId: id } })).id, id);
  const active = await readPublished("prozhivanie");
  assert.deepEqual(legacyEdition(active), draft);
  assert.deepEqual(active.items.find((item) => item.id === id), house);

  await restorePublished("prozhivanie", accepted.revision, admin);
  assert.deepEqual(legacyEdition(await readPublished("prozhivanie")), published);
  await assert.rejects(detail(), { code: "not_found" });
  await assert.rejects(resolveCards(reference), { code: "invalid_card" });
  assert.deepEqual(await unaffected(), originalDocuments);
});

test("the rollback procedure projects and restores every lodging edition and rejects concurrent changes", async () => {
  const key = eq(cmsSiteDocuments.key, "prozhivanie");
  const [before] = await db.select().from(cmsSiteDocuments).where(key);
  const draft = structuredClone(before.draft as SiteData["prozhivanie"]);
  draft.items = draft.items.filter(({ id }) => id !== "dom-banya");
  const modular = draft.items.find(({ id }) => id === "modular")!;
  Object.assign(modular, {
    description: "Черновик владельца", assistantKnowledge: "Сведения владельца", photo: "cottage",
    lodging: { standardCapacity: 2, maximumCapacity: 3, extraBeds: 1 },
  });
  const legacyPublished = structuredClone(draft);
  legacyPublished.items = legacyPublished.items.filter(({ id }) => id !== "modular");
  for (const item of legacyPublished.items) delete item.lodging;
  await db.update(cmsSiteDocuments).set({ draft, published: legacyPublished, previous: draft }).where(key);

  const client = await pool.connect();
  try {
    await client.query("SET TIME ZONE 'UTC'");
    const snapshot = async () => (await client.query(
      "SELECT to_jsonb(d) AS document FROM cms_site_documents d WHERE key = 'prozhivanie'",
    )).rows[0].document;
    const original = await snapshot();
    const sql = await readFile("deploy/staging/cms-01-rollback.sql", "utf8");
    const apply = (restore: boolean) => client.query(sql.replace(":'restore'", restore ? "'true'" : "'false'"));
    await client.query("CREATE TEMP TABLE cms01_archive (document jsonb)");
    await client.query("INSERT INTO cms01_archive VALUES ($1)", [original]);
    await apply(false);

    const projected = await snapshot();
    assert.deepEqual(projected.published, legacyPublished);
    for (const edition of [projected.draft, projected.previous]) {
      assert.deepEqual(edition.items.map(({ id }: { id: string }) => id), ["room", "cottage", "bedrooms", "family"]);
      assert.equal(edition.items[0].lodging.capacity, draft.items[0].lodging?.standardCapacity);
      assert.equal(edition.items[0].lodging.adults, draft.items[0].lodging?.adults);
      assert.equal(edition.items[0].lodging.amenities, draft.items[0].lodging?.amenities);
      assert.ok(!("standardCapacity" in edition.items[0].lodging));
      assert.equal(edition.items[0].assistantKnowledge, draft.items[0].assistantKnowledge);
    }
    assert.equal(projected.revision, original.revision);
    await client.query("UPDATE cms_site_documents SET revision = revision + 1 WHERE key = 'prozhivanie'");
    await assert.rejects(apply(true), /Lodging changed since the snapshot/u);
    await client.query("ROLLBACK");
    assert.equal((await snapshot()).revision, original.revision + 1);
    await client.query("UPDATE cms_site_documents SET revision = revision - 1 WHERE key = 'prozhivanie'");
    await apply(true);
    assert.deepEqual(await snapshot(), original);
  } finally {
    client.release(true);
    const { draft, published, previous } = before;
    await db.update(cmsSiteDocuments).set({ draft, published, previous }).where(key);
  }
});

test("an accommodation gallery is private until published, validated against media, and restored with its edition", async () => {
  const current = await readDocument("prozhivanie");
  const draft = structuredClone(current.published);
  const item = draft.items.find(({ id }) => id === "bedrooms")!;
  const original = structuredClone(item);
  item.publicDescription = "Подробное описание владельца для проверки.";
  item.assistantKnowledge = "Сведения ассистента, доступные в закрытом API.";
  item.gallery = ["missing-gallery-photo"];
  const invalid = await saveDraft("prozhivanie", draft, current.revision, editor);
  await assert.rejects(publishDraft("prozhivanie", invalid.revision, admin), /Сначала опубликуйте выбранные фотографии/u);
  assert.deepEqual((await readPublished("prozhivanie")).items.find(({ id }) => id === item.id), original);

  item.gallery = ["woodland-path", "oak-forest"];
  const saved = await saveDraft("prozhivanie", draft, invalid.revision, editor);
  const published = await publishDraft("prozhivanie", saved.revision, admin);
  const publicItem = (await readPublished("prozhivanie", true)).items.find(({ id }) => id === item.id)!;
  assert.deepEqual(publicItem.gallery, item.gallery);
  assert.equal(publicItem.photo, original.photo);
  assert.equal(publicItem.publicDescription, item.publicDescription);
  assert.equal(publicItem.description, original.description);
  assert.ok(!Object.hasOwn(publicItem, "assistantKnowledge"));
  const removed = await restorePublished("prozhivanie", published.revision, admin);
  assert.deepEqual((await readPublished("prozhivanie")).items.find(({ id }) => id === item.id), original);
  assert.ok((await readPublished("media")).items.some(({ id }) => id === "woodland-path"));
  await restorePublished("prozhivanie", removed.revision, admin);
  assert.deepEqual((await readPublished("prozhivanie")).items.find(({ id }) => id === item.id), item);
});

test("publishing checks CMS dimensions against the stored image", async () => {
  const media = await readDocument("media");
  const digest = "d".repeat(64);
  const src = `/cms-media/${digest}.webp`;
  await storeCmsImage(
    `${digest}.webp`,
    await sharp({
      create: {
        width: 20,
        height: 10,
        channels: 3,
        background: "#24452d",
      },
    }).webp().toBuffer(),
  );
  const draft = structuredClone(media.published);
  const asset = draft.items.find((item) => item.id === "house-oaks");
  assert.ok(asset);
  Object.assign(asset, { src, sourceUrl: src, width: 2000, height: 1000 });
  const saved = await saveDraft("media", draft, media.revision, editor);

  await assert.rejects(
    publishDraft("media", saved.revision, admin),
    /размеры файла/i,
  );
});

test("guest rules, FAQ and restaurant reach the API only after contacts publication", async () => {
  const { knowledge } = await import("../assistant/knowledge");
  const previous = process.env.CMS_ENABLED;
  process.env.CMS_ENABLED = "true";
  try {
    const contacts = await readDocument("contacts");
    const guestInformation = { description: "Описание из CMS", visitingTerms: "Правила посещения из CMS",
      stayRules: "Правила проживания из CMS", checkIn: "14:30", checkOut: "11:00",
      faq: [{ question: "Вопрос из CMS?", answer: "Ответ из CMS." }], restaurant: "Сведения о ресторане из CMS" };
    const saved = await saveDraft("contacts", { ...contacts.published, guestInformation }, contacts.revision, editor);
    assert.notDeepEqual((await knowledge("faq", undefined, new URLSearchParams())).data,
      { items: guestInformation.faq, status: "published" });
    await submitDraft("contacts", saved.revision, editor);
    const ready = await readDocument("contacts");
    await publishDraft("contacts", ready.revision, admin);
    const complex = await knowledge("complex", undefined, new URLSearchParams());
    assert.equal((complex.data as { checkIn: string }).checkIn, "14:30");
    assert.equal((complex.data as { description: string }).description, guestInformation.description);
    assert.deepEqual((await knowledge("faq", undefined, new URLSearchParams())).data,
      { items: guestInformation.faq, status: "published" });
    const restaurant = await knowledge("services", "restaurant", new URLSearchParams());
    assert.equal((restaurant.data as { description: string }).description, guestInformation.restaurant);
  } finally {
    if (previous === undefined) delete process.env.CMS_ENABLED;
    else process.env.CMS_ENABLED = previous;
  }
});

test("blog Open Graph follows published banner changes on web and Mini App", async (t) => {
  const previous = { CMS_ENABLED: process.env.CMS_ENABLED, SITE_SEASON_MODE: process.env.SITE_SEASON_MODE, SITE_SEASON: process.env.SITE_SEASON };
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  Object.assign(process.env, { CMS_ENABLED: "true", SITE_SEASON_MODE: "manual", SITE_SEASON: "spring" });

  const content = {
    ...emptyBlogContent,
    title: "Spring diary",
    blocks: [{ kind: "paragraph" as const, text: [{ text: "A note without a cover." }] }],
  };
  const note = await changeBlogNote({ command: "publish", content }, admin);
  assert.ok(note.slug);
  const slug = note.slug;
  async function expectImages(expected: string) {
    for (const mini of [false, true]) {
      for (const metadata of [await blogIndexMetadata(undefined, mini), await blogNoteMetadata(slug, mini)]) {
        const images = metadata.openGraph?.images;
        assert.ok(Array.isArray(images));
        const first = images[0];
        assert.ok(first && typeof first === "object" && "url" in first);
        assert.equal(mini ? first.url : new URL(first.url).pathname, expected);
      }
    }
  }

  const seasonal = `/art/seasons/${getSeasonSelection({ mode: "auto" }).season}/blog-banner.webp`;
  await expectImages(seasonal);
  const settings = await readDocument("blog");
  const chosen = await saveDraft("blog", { ...settings.draft, photo: "gazebo-oaks" }, settings.revision, admin);
  await expectImages(seasonal);
  const published = await publishDraft("blog", chosen.revision, admin);
  await expectImages("/images/rublevka/gazebo-oaks.jpg");
  const cleared = await saveDraft("blog", { ...settings.draft, photo: "" }, published.revision, admin);
  await expectImages("/images/rublevka/gazebo-oaks.jpg");
  await publishDraft("blog", cleared.revision, admin);
  await expectImages(seasonal);
});

test("the published cover supplies the same image and ALT to Open Graph and structured data", async () => {
  const name = "a".repeat(64) + ".webp";
  const media = await registerBlogImage(name, {
    id: "cover-test", src: "/cms-media/" + name, sourceUrl: "", alt: "",
    description: "", width: 900, height: 600, focalPoint: "50% 50%",
  });
  const cover = { id: media.id, alt: "Подпись опубликованной обложки", caption: "" };
  const note = await changeBlogNote({ command: "publish", content: {
    ...emptyBlogContent, title: "Тест обложки", cover,
    blocks: [{ kind: "paragraph", text: [{ text: "Содержание опубликованной записки." }] }],
  } }, admin);
  const previous = process.env.CMS_ENABLED;
  process.env.CMS_ENABLED = "true";
  try {
    const { coverImage } = await liveNote(note.slug!);
    const url = new URL("/cms-media/blog/" + name, getSiteUrl()).href;
    assert.equal(coverImage?.alt, cover.alt);
    assert.deepEqual(schemaImages([coverImage]), [url]);
    const metadata = await blogNoteMetadata(note.slug!);
    assert.deepEqual(metadata.openGraph?.images, [{ url, width: 900, height: 600, alt: cover.alt }]);
  } finally {
    if (previous === undefined) delete process.env.CMS_ENABLED;
    else process.env.CMS_ENABLED = previous;
    await changeBlogNote({ ...note, command: "unpublish" }, admin);
  }
});

test("season settings preserve the public edition until an admin publishes and can restore it", async () => {
  const initial = await readDocument("season");
  assert.deepEqual(initial.published, { mode: "auto" });
  assert.equal(initial.hasPrevious, false);
  const manual = { mode: "manual", season: "spring" };
  const book = await readDocument("book");
  const blog = await readDocument("blog");
  const media = await readDocument("media");
  const [author, inactive] = await db.insert(cmsSiteStaff).values([
    { login: "season-test-author", role: "blog_author", passwordHash: "disabled-test-fixture" },
    { login: "season-test-inactive", role: "admin", active: false, passwordHash: "disabled-test-fixture" },
  ]).returning({ id: cmsSiteStaff.id });

  for (const actor of [editor, author.id, inactive.id]) {
    await assert.rejects(saveDraft("season", manual, initial.revision, actor), CmsError);
    await assert.rejects(publishDraft("season", initial.revision, actor), CmsError);
    await assert.rejects(restorePublished("season", initial.revision, actor), CmsError);
  }
  await assert.rejects(saveDraft("season", { mode: "manual", season: "invalid" }, initial.revision, admin), CmsError);

  const saved = await saveDraft("season", manual, initial.revision, admin);
  await assert.rejects(saveDraft("season", { mode: "auto" }, initial.revision, admin), CmsError);
  assert.deepEqual(await readPublished("season"), { mode: "auto" });
  const published = await publishDraft("season", saved.revision, admin);
  assert.deepEqual(await readPublished("season"), manual);
  const pending = await saveDraft("season", { mode: "manual", season: "summer" }, published.revision, admin);
  await restorePublished("season", pending.revision, admin);
  const restored = await readDocument("season");
  assert.deepEqual(restored.published, { mode: "auto" });
  assert.deepEqual(restored.draft, { mode: "manual", season: "summer" });
  const audit = await db.select().from(cmsSiteContentAudit)
    .where(eq(cmsSiteContentAudit.documentKey, "season")).orderBy(cmsSiteContentAudit.revision);
  assert.deepEqual(audit.map(({ action }) => action), ["save", "publish", "save", "restore"]);
  assert.deepEqual(await readDocument("book"), book);
  assert.deepEqual(await readDocument("blog"), blog);
  assert.deepEqual(await readDocument("media"), media);
});

test("seasonal references use published assets, preserve other media drafts and audit revisions", async (t) => {
  const prior = process.env.CMS_ENABLED;
  process.env.CMS_ENABLED = "true";
  t.after(() => {
    if (prior === undefined) delete process.env.CMS_ENABLED;
    else process.env.CMS_ENABLED = prior;
  });
  const season = await readDocument("season");
  const manual = await saveDraft("season", { mode: "manual", season: "summer" }, season.revision, admin);
  const summer = await publishDraft("season", manual.revision, admin);

  const extraServices = await readDocument("dop-uslugi");
  const extraDraft = await saveDraft("dop-uslugi", { ...extraServices.published, photo: "woodland-path" }, extraServices.revision, admin);
  const extraPublished = await publishDraft("dop-uslugi", extraDraft.revision, admin);
  t.after(() => restorePublished("dop-uslugi", extraPublished.revision, admin));

  async function extraBannerId() {
    const [index] = Children.toArray((await ExtraServicesPage()).props.children);
    assert.ok(isValidElement<{ bannerPhoto?: { id: string } }>(index));
    return index.props.bannerPhoto?.id;
  }

  const initial = await readDocument("season-media");
  assert.deepEqual(initial.published, {});
  const existingMedia = await readDocument("media");
  await saveDraft("media", {
    items: existingMedia.published.items.map((item, index) => index === 0
      ? { ...item, name: "Изменение медиатеки вне сезонного оформления" }
      : item),
  }, existingMedia.revision, editor);
  const media = await readDocument("media");
  const upload = await prepareCmsImage(await sharp("public/art/territory/grove-1254.avif").png().toBuffer());
  await storeCmsImage(upload.filename, upload.bytes);
  const asset = { ...upload.asset, name: "Подложка", alt: "Дубовая роща", description: "Подложка комплекса" };
  const draft = {
    besedki: { summer: "house-oaks", spring: "gazebo-oaks" },
    "dop-uslugi": { summer: "house-oaks", winter: "oak-forest" },
    map: { summer: asset.id },
  };
  const related = { revision: media.revision, input: { items: [...media.draft.items, asset] } };
  const [inactive, author] = await db.insert(cmsSiteStaff).values([
    { login: "media-season-inactive", role: "admin", active: false, passwordHash: "disabled-test-fixture" },
    { login: "media-season-author", role: "blog_author", passwordHash: "disabled-test-fixture" },
  ]).returning({ id: cmsSiteStaff.id });
  for (const actor of [editor, inactive.id, author.id]) {
    await assert.rejects(saveDraft("season-media", draft, initial.revision, actor, related), /нет прав/);
    await assert.rejects(publishDraft("season-media", initial.revision, actor, related), /нет прав/);
    await assert.rejects(restorePublished("season-media", initial.revision, actor), /нет прав/);
  }
  await assert.rejects(saveDraft("season-media", { map: { summer: "house-oaks" } }, initial.revision, admin, related), /1254/);
  await assert.rejects(saveDraft("season-media", { map: { frost: "house-oaks" } }, initial.revision, admin, related), CmsError);
  await assert.rejects(saveDraft("season-media", { booking: { summer: "house-oaks" } }, initial.revision, admin, related), CmsError);
  await assert.rejects(saveDraft("season-media", { banya: { summer: "missing" } }, initial.revision, admin, related), /отсутствует/);

  const saved = await saveDraft("season-media", draft, initial.revision, admin, related);
  await assert.rejects(saveDraft("season-media", {}, initial.revision, admin), /другом окне/);
  await assert.rejects(publishDraft("season-media", saved.revision, admin, { revision: media.revision }), /другом окне/);
  assert.equal(await getSeasonMedia("besedki"), undefined);
  assert.equal(await extraBannerId(), "woodland-path");
  assert.equal(await getSeasonMedia("map"), undefined);

  const published = await publishDraft("season-media", saved.revision, admin);
  assert.equal((await getSeasonMedia("besedki"))?.id, "house-oaks");
  assert.equal(await extraBannerId(), "house-oaks");
  assert.equal((await getSeasonMedia("map"))?.id, asset.id);
  assert.equal(await getSeasonMedia("banya"), undefined);

  const winterDraft = await saveDraft("season", { mode: "manual", season: "winter" }, summer.revision, admin);
  const winter = await publishDraft("season", winterDraft.revision, admin);
  assert.equal(await extraBannerId(), "oak-forest");
  await restorePublished("season", winter.revision, admin);
  assert.equal((await getSeasonMedia("dop-uslugi"))?.id, "house-oaks");

  const resultingMedia = await readDocument("media");
  assert.deepEqual(resultingMedia.published.items, [...media.published.items, asset]);
  assert.deepEqual(resultingMedia.draft.items, [...media.draft.items, asset]);
  const replacement = await saveDraft("season-media", { besedki: { summer: "gazebo-oaks" } }, published.revision, admin);
  const replaced = await publishDraft("season-media", replacement.revision, admin);
  assert.equal((await getSeasonMedia("besedki"))?.id, "gazebo-oaks");
  assert.equal(await extraBannerId(), "woodland-path");
  assert.equal(await getSeasonMedia("map"), undefined);
  await restorePublished("season-media", replaced.revision, admin);
  assert.deepEqual(await readPublished("season-media"), draft);
  const audit = await db.select().from(cmsSiteContentAudit)
    .where(eq(cmsSiteContentAudit.documentKey, "season-media")).orderBy(cmsSiteContentAudit.revision);
  assert.deepEqual(audit.map(({ action }) => action), ["save", "publish", "save", "publish", "restore"]);
});
