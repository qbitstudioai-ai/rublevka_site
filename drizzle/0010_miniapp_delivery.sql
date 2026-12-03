ALTER TABLE "assistant_telegram_updates" ADD COLUMN "miniapp_due" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "assistant_telegram_updates" ADD COLUMN "miniapp_delivery" jsonb;--> statement-breakpoint
CREATE INDEX "assistant_miniapp_delivery_due" ON "assistant_telegram_updates" USING btree ("miniapp_due") WHERE "assistant_telegram_updates"."miniapp_due" is not null;--> statement-breakpoint
CREATE INDEX "assistant_miniapp_receipt" ON "assistant_telegram_updates" USING btree ("dialog_id","message_id") WHERE "assistant_telegram_updates"."miniapp_delivery" is not null;