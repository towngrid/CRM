CREATE TABLE "client_photos" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" varchar NOT NULL,
	"kind" text NOT NULL,
	"file_name" text NOT NULL,
	"content_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"storage_key" text NOT NULL,
	"preview_key" text,
	"edited_key" text,
	"edited_preview_key" text,
	"edited_content_type" text,
	"status" text DEFAULT 'received' NOT NULL,
	"use_original" boolean DEFAULT false NOT NULL,
	"answer_note" text,
	"spot_type" text,
	"spot_name" text,
	"used_on" jsonb,
	"source" text DEFAULT 'owner_took' NOT NULL,
	"source_ok" boolean DEFAULT false NOT NULL,
	"has_people" boolean,
	"person_ok" boolean DEFAULT false NOT NULL,
	"person_approved" boolean DEFAULT false NOT NULL,
	"note" text,
	"sent_by" text DEFAULT 'seann' NOT NULL,
	"keep_until" timestamp,
	"file_deleted_at" timestamp,
	"created_by" varchar,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "client_photos" ADD CONSTRAINT "client_photos_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "client_photos_client_idx" ON "client_photos" USING btree ("client_id","created_at");