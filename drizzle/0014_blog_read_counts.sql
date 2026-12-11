CREATE TABLE "cms_blog_read_receipts" (
	"note_id" uuid NOT NULL,
	"visit_id" uuid NOT NULL,
	CONSTRAINT "cms_blog_read_receipts_note_id_visit_id_pk" PRIMARY KEY("note_id","visit_id")
);
--> statement-breakpoint
ALTER TABLE "cms_blog_notes" ADD COLUMN "read_count" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "cms_blog_read_receipts" ADD CONSTRAINT "cms_blog_read_receipts_note_id_cms_blog_notes_id_fk" FOREIGN KEY ("note_id") REFERENCES "public"."cms_blog_notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms_blog_notes" ADD CONSTRAINT "cms_blog_read_count_nonnegative" CHECK ("cms_blog_notes"."read_count" >= 0);