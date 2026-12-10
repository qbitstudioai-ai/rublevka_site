ALTER TYPE "public"."cms_site_staff_role" ADD VALUE 'blog_author';--> statement-breakpoint
CREATE TABLE "cms_blog_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"note_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"revision" integer NOT NULL,
	"snapshot" jsonb NOT NULL,
	"action" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cms_blog_media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"asset" jsonb NOT NULL,
	CONSTRAINT "cms_blog_media_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "cms_blog_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text,
	"draft" jsonb NOT NULL,
	"published" jsonb,
	"published_media" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"published_at" timestamp with time zone,
	"visible" boolean DEFAULT false NOT NULL,
	"deleted" boolean DEFAULT false NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cms_blog_notes_slug_unique" UNIQUE("slug"),
	CONSTRAINT "cms_blog_revision_positive" CHECK ("cms_blog_notes"."revision" > 0),
	CONSTRAINT "cms_blog_visible_snapshot" CHECK (not "cms_blog_notes"."visible" or (not "cms_blog_notes"."deleted" and "cms_blog_notes"."published" is not null and "cms_blog_notes"."slug" is not null and "cms_blog_notes"."published_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "cms_blog_history" ADD CONSTRAINT "cms_blog_history_note_id_cms_blog_notes_id_fk" FOREIGN KEY ("note_id") REFERENCES "public"."cms_blog_notes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms_blog_history" ADD CONSTRAINT "cms_blog_history_actor_id_cms_site_staff_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."cms_site_staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cms_blog_history_note_revision" ON "cms_blog_history" USING btree ("note_id","revision" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "cms_blog_public_order" ON "cms_blog_notes" USING btree ("published_at" DESC NULLS LAST,"id" DESC NULLS LAST) WHERE "cms_blog_notes"."visible" and not "cms_blog_notes"."deleted";--> statement-breakpoint
CREATE INDEX "cms_blog_published_media" ON "cms_blog_notes" USING gin ("published_media");
--> statement-breakpoint
INSERT INTO "cms_site_documents" ("key", "draft", "published")
SELECT 'blog', initial.content, initial.content
FROM (SELECT $blog${"title":"Записки Хозяйки","heading":"Записки Хозяйки","subtitle":"О жизни среди дубов, маленьких радостях и больших событиях","intro":"У каждого дня на Рублевке своя маленькая история. Здесь я делюсь своими мыслями, радостями, воспоминаниями и событиями, которые хочется сохранить. Возможно, в этих записках вы найдёте частичку собственной сказки.","signature":"С теплом, Хозяйка Рублевки","description":"Личный дневник о жизни среди дубов, маленьких радостях и больших событиях на Рублевке.","empty":"Здесь появятся первые записки Хозяйки.","photo":"","indexable":true}$blog$::jsonb AS content) AS initial
ON CONFLICT ("key") DO NOTHING;
