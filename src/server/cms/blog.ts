import { and, arrayContains, asc, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { z } from "zod";
import { blogExcerpt, blogPhotos, blogSlug, safeBlogLink, type BlogContent } from "@/content/blog";
import type { MediaAsset } from "@/content/media";
import { db } from "../events/db";
import { cmsBlogHistory, cmsBlogMedia, cmsBlogNotes, cmsBlogReadReceipts } from "./blog-schema";
import { CmsError } from "./model";
import { cmsImageName } from "./image";

const inline = z.strictObject({
  text: z.string().max(12000),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  href: z.string().max(2048).transform((value, ctx) => {
    const safe = safeBlogLink(value);
    if (!safe) {
      ctx.addIssue({ code: "custom", message: "Недопустимая ссылка." });
      return z.NEVER;
    }
    return safe;
  }).optional(),
});
const photo = z.strictObject({ id: z.uuid(), alt: z.string().trim().max(300), caption: z.string().trim().max(600) });
const lines = z.array(inline).max(150);
const block = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("paragraph"), text: lines }),
  z.strictObject({ kind: z.literal("heading"), text: lines }),
  z.strictObject({ kind: z.literal("list"), ordered: z.boolean(), items: z.array(lines).max(50) }),
  z.strictObject({ kind: z.literal("photo"), photo }),
]);
const contentSchema = z.strictObject({
  title: z.string().trim().max(240),
  blocks: z.array(block).max(300),
  cover: photo.nullable(), gallery: z.array(photo).max(30),
  announcement: z.string().trim().max(280),
  seoTitle: z.string().trim().max(160), seoDescription: z.string().trim().max(300),
  indexable: z.boolean(),
});
const commandSchema = z.object({
  id: z.uuid().optional(),
  revision: z.number().int().positive().optional(),
  command: z.enum(["save", "publish", "unpublish", "delete", "restore"]),
  content: z.unknown().optional(),
  historyId: z.uuid().optional(),
});
export type BlogCommand = "save" | "publish" | "unpublish" | "delete" | "restore";

const publicFields = {
  id: cmsBlogNotes.id,
  slug: sql<string>`${cmsBlogNotes.slug}`,
  content: sql<BlogContent>`${cmsBlogNotes.published}`,
  publishedAt: cmsBlogNotes.publishedAt,
  readCount: cmsBlogNotes.readCount,
};
const publicOnly = and(eq(cmsBlogNotes.visible, true), eq(cmsBlogNotes.deleted, false), isNotNull(cmsBlogNotes.published));
const order = [desc(cmsBlogNotes.publishedAt), desc(cmsBlogNotes.id)] as const;
type NoteRow = typeof cmsBlogNotes.$inferSelect;
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export function noteMutationResult(row: NoteRow) {
  return {
    id: row.id, revision: row.revision, slug: row.slug, visible: row.visible, deleted: row.deleted,
    publishedAt: row.publishedAt?.toISOString() ?? null,
  };
}

function parseContent(content: unknown, publishing: boolean): BlogContent {
  const result = contentSchema.safeParse(content);
  if (!result.success) throw new CmsError("Проверьте длину полей, фотографии и адреса ссылок.");
  if (JSON.stringify(result.data).length > 500_000) throw new CmsError("Записка превышает допустимый объём.");
  if (publishing && (!result.data.title || !blogExcerpt({ ...result.data, announcement: "" })))
    throw new CmsError("Добавьте заголовок и текст записки.");
  if (publishing && blogPhotos(result.data).some(({ alt }) => !alt))
    throw new CmsError("Добавьте альтернативный текст для каждой фотографии.");
  return result.data;
}

async function verifyMedia(tx: Transaction, content: BlogContent) {
  const ids = [...new Set(blogPhotos(content).map(({ id }) => id))];
  if (!ids.length) return ids;
  const matches = await tx.select({ id: cmsBlogMedia.id }).from(cmsBlogMedia).where(inArray(cmsBlogMedia.id, ids));
  if (matches.length !== ids.length) throw new CmsError("Часть фотографий отсутствует в медиатеке блога.");
  return ids;
}

async function allocateSlug(tx: Transaction, title: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('rublevka.cms.blog.slug'))`);
  const base = blogSlug(title);
  const rows = await tx.select({ slug: cmsBlogNotes.slug }).from(cmsBlogNotes)
    .where(sql`${cmsBlogNotes.slug} = ${base} or ${cmsBlogNotes.slug} like ${base + "-%"}`);
  const occupied = new Set(rows.map(({ slug }) => slug));
  let slug = base;
  for (let suffix = 2; occupied.has(slug); suffix += 1) slug = base + "-" + suffix;
  return slug;
}

export async function changeBlogNote(input: unknown, actorId: string) {
  const parsed = commandSchema.safeParse(input);
  if (!parsed.success) throw new CmsError("Обновите страницу редактора.");
  const { id, revision, command, content, historyId } = parsed.data;
  const supplied = command === "save" || command === "publish" ? parseContent(content, command === "publish") : undefined;

  return db.transaction(async (tx) => {
    if (!id) {
      if (!supplied || revision) throw new CmsError("Записка не найдена.");
      const media = await verifyMedia(tx, supplied);
      const publish = command === "publish";
      const [created] = await tx.insert(cmsBlogNotes).values({
        draft: supplied,
        ...(publish ? { published: supplied, publishedMedia: media, slug: await allocateSlug(tx, supplied.title), visible: true, publishedAt: new Date() } : {}),
      }).returning();
      await tx.insert(cmsBlogHistory).values({ noteId: created.id, actorId, revision: 1, snapshot: supplied, action: command });
      return noteMutationResult(created);
    }

    const [current] = await tx.select().from(cmsBlogNotes).where(eq(cmsBlogNotes.id, id)).for("update");
    if (!current || revision !== current.revision) throw new CmsError("Записка изменилась. Обновите страницу.");
    if (current.deleted && command !== "restore") throw new CmsError("Восстановите удалённую записку перед редактированием.");
    const values: Partial<NoteRow> = { revision: current.revision + 1, updatedAt: new Date() };
    if (supplied) {
      const media = await verifyMedia(tx, supplied);
      values.draft = supplied;
      if (command === "publish") {
        values.slug = current.slug ?? await allocateSlug(tx, supplied.title);
        values.publishedAt = current.publishedAt ?? new Date();
        values.published = supplied;
        values.publishedMedia = media;
        values.visible = true;
      }
    }
    if (command === "unpublish" || command === "delete") values.visible = false;
    if (command === "delete") values.deleted = true;
    if (command === "restore") {
      if (!historyId) throw new CmsError("Выберите редакцию для восстановления.");
      const [previous] = await tx.select({ snapshot: cmsBlogHistory.snapshot }).from(cmsBlogHistory)
        .where(and(eq(cmsBlogHistory.id, historyId), eq(cmsBlogHistory.noteId, id)));
      if (!previous) throw new CmsError("Редакция не найдена.");
      values.draft = previous.snapshot;
      values.deleted = false;
    }
    const [updated] = await tx.update(cmsBlogNotes).set(values).where(eq(cmsBlogNotes.id, id)).returning();
    await tx.insert(cmsBlogHistory).values({
      noteId: id, actorId, revision: updated.revision, snapshot: updated.draft, action: command,
    });
    return noteMutationResult(updated);
  });
}

export function listBlogNotes() {
  return db.select({
    id: cmsBlogNotes.id, title: sql<string>`${cmsBlogNotes.draft}->>'title'`,
    visible: cmsBlogNotes.visible, deleted: cmsBlogNotes.deleted, publishedAt: cmsBlogNotes.publishedAt,
  }).from(cmsBlogNotes).orderBy(desc(cmsBlogNotes.updatedAt), desc(cmsBlogNotes.id));
}

export async function readBlogNote(id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  const [record] = await db.select().from(cmsBlogNotes).where(eq(cmsBlogNotes.id, id));
  if (!record) return null;
  const history = await db.select({
    id: cmsBlogHistory.id, revision: cmsBlogHistory.revision, date: cmsBlogHistory.createdAt,
    action: cmsBlogHistory.action, title: sql<string>`${cmsBlogHistory.snapshot}->>'title'`,
  }).from(cmsBlogHistory).where(eq(cmsBlogHistory.noteId, id)).orderBy(desc(cmsBlogHistory.revision));
  return { ...noteMutationResult(record), draft: record.draft, history };
}

export async function recordBlogRead(slug: string, visitId: string) {
  return db.transaction(async (tx) => {
    const [note] = await tx.select({ id: cmsBlogNotes.id }).from(cmsBlogNotes)
      .where(and(publicOnly, eq(cmsBlogNotes.slug, slug))).for("update");
    if (!note) return false;

    const [receipt] = await tx.insert(cmsBlogReadReceipts).values({ noteId: note.id, visitId })
      .onConflictDoNothing().returning({ visitId: cmsBlogReadReceipts.visitId });
    if (!receipt) return false;

    await tx.update(cmsBlogNotes).set({ readCount: sql`${cmsBlogNotes.readCount} + 1` })
      .where(eq(cmsBlogNotes.id, note.id));
    return true;
  });
}

export async function publicBlogPage(page: number) {
  const pageSize = 10;
  const notes = await db.select(publicFields).from(cmsBlogNotes).where(publicOnly)
    .orderBy(...order).limit(pageSize + 1).offset((page - 1) * pageSize);
  return { notes: notes.slice(0, pageSize), more: notes.length > pageSize };
}

export async function publicBlogNote(slug: string) {
  if (!/^[a-z0-9-]{1,120}$/u.test(slug)) return null;
  const [note] = await db.select(publicFields).from(cmsBlogNotes).where(and(publicOnly, eq(cmsBlogNotes.slug, slug)));
  return note ?? null;
}

export async function publishedBlogContentDate(id: string) {
  // The history row's transaction timestamp may predate the first publication.
  const [row] = await db.select({
    modified: sql<Date | null>`(
      select greatest(created_at, ${cmsBlogNotes.publishedAt}) from (
        select revision, created_at, snapshot - array['seoTitle','seoDescription','indexable'] as content,
          lag(snapshot - array['seoTitle','seoDescription','indexable']) over (order by revision) as previous_content
        from ${cmsBlogHistory}
        where note_id = ${cmsBlogNotes}.id and action = 'publish'
      ) revisions
      where content is distinct from previous_content
        and content = ${cmsBlogNotes}.published - array['seoTitle','seoDescription','indexable']
      order by revision desc limit 1
    )`.mapWith(cmsBlogHistory.createdAt),
  }).from(cmsBlogNotes).where(and(publicOnly, eq(cmsBlogNotes.id, id)));
  return row?.modified ?? null;
}

export async function blogNeighbours(note: NonNullable<Awaited<ReturnType<typeof publicBlogNote>>>) {
  const fields = { slug: publicFields.slug, title: sql<string>`${cmsBlogNotes.published}->>'title'` };
  const key = sql`(${cmsBlogNotes.publishedAt}, ${cmsBlogNotes.id})`;
  const pivot = sql`(${note.publishedAt!.toISOString()}::timestamptz, ${note.id}::uuid)`;
  const [[older], [newer]] = await Promise.all([
    db.select(fields).from(cmsBlogNotes).where(and(publicOnly, sql`${key} < ${pivot}`)).orderBy(...order).limit(1),
    db.select(fields).from(cmsBlogNotes).where(and(publicOnly, sql`${key} > ${pivot}`))
      .orderBy(asc(cmsBlogNotes.publishedAt), asc(cmsBlogNotes.id)).limit(1),
  ]);
  return { older, newer };
}

export function indexableBlogNotes() {
  // Only saved publication snapshots establish a reliable change date.
  // Keep the first known change at or after the public publication date.
  const lastModified = sql<Date | null>`(
    select greatest(created_at, ${cmsBlogNotes.publishedAt})
    from (
      select revision, created_at, snapshot,
        lag(snapshot) over (order by revision) as previous_snapshot,
        first_value(snapshot) over (order by revision desc) as latest_snapshot
      from ${cmsBlogHistory}
      where note_id = ${cmsBlogNotes}.id and action = 'publish'
    ) publication
    where latest_snapshot = ${cmsBlogNotes}.published
      and snapshot is distinct from previous_snapshot
    order by revision desc
    limit 1
  )`.mapWith(cmsBlogHistory.createdAt);
  return db.select({ slug: publicFields.slug, lastModified })
    .from(cmsBlogNotes).where(and(publicOnly, sql`${cmsBlogNotes.published}->'indexable' = 'true'::jsonb`));
}

export async function blogMediaCatalog(ids: string[]) {
  if (!ids.length) return {};
  const rows = await db.select().from(cmsBlogMedia).where(inArray(cmsBlogMedia.id, [...new Set(ids)]));
  return Object.fromEntries(rows.map(({ id, asset, name }) => [id, { ...asset, id, src: "/cms-media/blog/" + name }]));
}

export async function privateBlogMedia(content: BlogContent) {
  const assets = await blogMediaCatalog(blogPhotos(content).map((photo) => photo.id));
  return Object.fromEntries(Object.entries(assets).map(([id, asset]) => [id, {
    ...asset, src: "/admin/site/blog/media/" + asset.src.split("/").at(-1),
  }]));
}

export async function registerBlogImage(name: string, asset: MediaAsset) {
  await db.insert(cmsBlogMedia).values({ name, asset }).onConflictDoNothing();
  const [row] = await db.select().from(cmsBlogMedia).where(eq(cmsBlogMedia.name, name));
  return { ...row.asset, id: row.id, src: "/admin/site/blog/media/" + name, name: "Фотография записки" };
}

export async function blogImageAllowed(name: string, publishedOnly: boolean) {
  if (!cmsImageName.test(name)) return false;
  const [media] = await db.select({ id: cmsBlogMedia.id }).from(cmsBlogMedia).where(eq(cmsBlogMedia.name, name));
  if (!media || !publishedOnly) return Boolean(media);
  const [note] = await db.select({ id: cmsBlogNotes.id }).from(cmsBlogNotes)
    .where(and(publicOnly, arrayContains(cmsBlogNotes.publishedMedia, [media.id]))).limit(1);
  return Boolean(note);
}
