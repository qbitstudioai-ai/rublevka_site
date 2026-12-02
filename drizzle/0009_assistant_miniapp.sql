CREATE TABLE "assistant_miniapp_sessions" (
	"proof" text PRIMARY KEY NOT NULL,
	"token_hash" text,
	"telegram_user_id" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "assistant_miniapp_sessions_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "assistant_telegram_updates" ADD COLUMN "miniapp_accepted" boolean;--> statement-breakpoint
CREATE INDEX "assistant_miniapp_sessions_expiry" ON "assistant_miniapp_sessions" USING btree ("expires_at");