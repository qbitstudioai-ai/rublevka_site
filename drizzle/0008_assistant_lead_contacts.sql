CREATE TABLE "assistant_lead_contacts" (
	"lead_id" uuid PRIMARY KEY NOT NULL,
	"dialog_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"notice_message_id" uuid NOT NULL,
	"status" text DEFAULT 'waiting' NOT NULL,
	"phone_ciphertext" text,
	"notification_id" uuid,
	"requested_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "assistant_lead_contacts" ADD CONSTRAINT "assistant_lead_contacts_dialog_id_assistant_dialogs_id_fk" FOREIGN KEY ("dialog_id") REFERENCES "public"."assistant_dialogs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assistant_lead_contacts_expiry" ON "assistant_lead_contacts" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "assistant_lead_contacts_dialog" ON "assistant_lead_contacts" USING btree ("dialog_id");--> statement-breakpoint
CREATE UNIQUE INDEX "assistant_lead_contacts_current" ON "assistant_lead_contacts" USING btree ("dialog_id") WHERE "assistant_lead_contacts"."status" <> 'cancelled';
--> statement-breakpoint
ALTER TABLE "assistant_lead_contacts" ADD COLUMN "notice_published" boolean DEFAULT false NOT NULL;