import { sql } from "drizzle-orm";
import { bigint, boolean, check, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import type { BlogContent } from "@/content/blog";
import type { MediaAsset } from "@/content/media";
import { cmsSiteStaff } from "./auth-schema";

export const cmsBlogNotes = pgTable("cms_blog_notes", {
  id: uuid().primaryKey().defaultRandom(),
  slug: text().unique(),
  draft: jsonb().$type<BlogContent>().notNull(),
  published: jsonb().$type<BlogContent>(),
  publishedMedia: uuid("published_media").array().notNull().default(sql`'{}'::uuid[]`),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  visible: boolean().notNull().default(false),
  deleted: boolean().notNull().default(false),
  revision: integer().notNull().default(1),
  readCount: bigint("read_count", { mode: "number" }).notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("cms_blog_public_order").on(table.publishedAt.desc(), table.id.desc()).where(sql`${table.visible} and not ${table.deleted}`),
  index("cms_blog_published_media").using("gin", table.publishedMedia),
  check("cms_blog_read_count_nonnegative", sql`${table.readCount} >= 0`),
  check("cms_blog_revision_positive", sql`${table.revision} > 0`),
  check("cms_blog_visible_snapshot", sql`not ${table.visible} or (not ${table.deleted} and ${table.published} is not null and ${table.slug} is not null and ${table.publishedAt} is not null)`),
]);

export const cmsBlogReadReceipts = pgTable("cms_blog_read_receipts", {
  noteId: uuid("note_id").notNull().references(() => cmsBlogNotes.id, { onDelete: "cascade" }),
  visitId: uuid("visit_id").notNull(),
}, (table) => [primaryKey({ columns: [table.noteId, table.visitId] })]);

export const cmsBlogHistory = pgTable("cms_blog_history", {
  id: uuid().primaryKey().defaultRandom(),
  noteId: uuid("note_id").notNull().references(() => cmsBlogNotes.id),
  actorId: uuid("actor_id").notNull().references(() => cmsSiteStaff.id),
  revision: integer().notNull(),
  snapshot: jsonb().$type<BlogContent>().notNull(),
  action: text().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index("cms_blog_history_note_revision").on(table.noteId, table.revision.desc())]);

export const cmsBlogMedia = pgTable("cms_blog_media", {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull().unique(),
  asset: jsonb().$type<MediaAsset>().notNull(),
});
