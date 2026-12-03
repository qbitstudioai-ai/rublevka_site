CREATE TABLE "assistant_contact_deliveries" (
	"sequence" bigserial PRIMARY KEY NOT NULL,
	"id" uuid NOT NULL,
	"lead_id" uuid NOT NULL,
	"contact" text NOT NULL,
	"body" text,
	"status" text DEFAULT 'queued' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"uncertain" boolean DEFAULT false NOT NULL,
	"due_at" timestamp with time zone,
	CONSTRAINT "assistant_contact_deliveries_id_unique" UNIQUE("id")
);
--> statement-breakpoint
ALTER TABLE "assistant_contact_deliveries" ADD CONSTRAINT "assistant_contact_deliveries_lead_id_assistant_lead_contacts_lead_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."assistant_lead_contacts"("lead_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assistant_contact_deliveries_lead_order" ON "assistant_contact_deliveries" USING btree ("lead_id","sequence");--> statement-breakpoint
CREATE INDEX "assistant_contact_deliveries_due" ON "assistant_contact_deliveries" USING btree ("due_at") WHERE "assistant_contact_deliveries"."due_at" is not null;