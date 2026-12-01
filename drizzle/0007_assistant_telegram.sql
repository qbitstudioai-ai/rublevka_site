CREATE TABLE "assistant_telegram_updates" (
	"update_id" text PRIMARY KEY NOT NULL,
	"dialog_id" uuid,
	"message_id" uuid NOT NULL,
	"fingerprint" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "assistant_dialogs" ADD COLUMN "channel" text DEFAULT 'web' NOT NULL;--> statement-breakpoint
ALTER TABLE "assistant_dialogs" ADD COLUMN "telegram_chat_id" text;--> statement-breakpoint
ALTER TABLE "assistant_messages" ADD COLUMN "telegram_part" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "assistant_messages" ADD COLUMN "telegram_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "assistant_messages" ADD COLUMN "telegram_lease" uuid;--> statement-breakpoint
ALTER TABLE "assistant_messages" ADD COLUMN "telegram_available_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "assistant_messages" ADD COLUMN "telegram_failed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "assistant_messages" ADD COLUMN "telegram_text_fallback" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "assistant_settings" ADD COLUMN "telegram_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "assistant_settings" ADD COLUMN "telegram_greeting" text;--> statement-breakpoint
ALTER TABLE "assistant_settings" ADD COLUMN "telegram_unavailable" text;--> statement-breakpoint
ALTER TABLE "assistant_telegram_updates" ADD CONSTRAINT "assistant_telegram_updates_dialog_id_assistant_dialogs_id_fk" FOREIGN KEY ("dialog_id") REFERENCES "public"."assistant_dialogs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assistant_telegram_updates_expiry" ON "assistant_telegram_updates" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "assistant_dialogs_telegram_chat" ON "assistant_dialogs" USING btree ("telegram_chat_id");--> statement-breakpoint
ALTER TABLE "assistant_dialogs" ADD CONSTRAINT "assistant_dialogs_channel" CHECK (("assistant_dialogs"."channel" = 'web' AND "assistant_dialogs"."telegram_chat_id" IS NULL)
    OR ("assistant_dialogs"."channel" = 'telegram' AND ("assistant_dialogs"."telegram_chat_id" IS NOT NULL OR "assistant_dialogs"."closed")));
--> statement-breakpoint
ALTER TABLE "assistant_messages" ADD COLUMN "telegram_ack" uuid;--> statement-breakpoint
CREATE INDEX "assistant_messages_delivery" ON "assistant_messages" USING btree ("dialog_id","sequence") WHERE
    "assistant_messages"."source" <> 'guest' AND "assistant_messages"."status" = 'complete' AND "assistant_messages"."delivered_at" IS NULL AND NOT "assistant_messages"."telegram_failed";
--> statement-breakpoint
ALTER TABLE "assistant_messages" ADD COLUMN "telegram_started" boolean DEFAULT false NOT NULL;
