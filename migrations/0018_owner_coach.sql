CREATE TABLE "client_timeline" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" varchar NOT NULL,
	"kind" text NOT NULL,
	"coach_kind" text,
	"checklist_row_id" varchar,
	"message_key" text,
	"version" integer,
	"text" text,
	"meta" jsonb,
	"created_by" varchar,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "coach_messages" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"kind" text NOT NULL,
	"checklist_item_id" varchar,
	"versions" jsonb NOT NULL,
	"approved" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "coach_messages_key_unique" UNIQUE("key")
);
--> statement-breakpoint
ALTER TABLE "client_checklist" ADD COLUMN "waiting_since" timestamp;--> statement-breakpoint
ALTER TABLE "client_timeline" ADD CONSTRAINT "client_timeline_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coach_messages" ADD CONSTRAINT "coach_messages_checklist_item_id_checklist_items_id_fk" FOREIGN KEY ("checklist_item_id") REFERENCES "public"."checklist_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "client_timeline_client_idx" ON "client_timeline" USING btree ("client_id","created_at");