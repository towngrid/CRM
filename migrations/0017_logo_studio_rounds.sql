CREATE TABLE "logo_files" (
	"key" text PRIMARY KEY NOT NULL,
	"job_id" varchar,
	"mime" text NOT NULL,
	"size" integer NOT NULL,
	"data" "bytea" NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "logo_concepts" ADD COLUMN "direction" text;--> statement-breakpoint
ALTER TABLE "logo_concepts" ADD COLUMN "status" text DEFAULT 'ready' NOT NULL;--> statement-breakpoint
ALTER TABLE "logo_concepts" ADD COLUMN "error" text;--> statement-breakpoint
ALTER TABLE "logo_concepts" ADD COLUMN "settings" jsonb;--> statement-breakpoint
ALTER TABLE "logo_concepts" ADD COLUMN "description" jsonb;--> statement-breakpoint
ALTER TABLE "logo_rounds" ADD COLUMN "status" text DEFAULT 'done' NOT NULL;--> statement-breakpoint
ALTER TABLE "logo_rounds" ADD COLUMN "basis_concept_id" varchar;--> statement-breakpoint
ALTER TABLE "logo_rounds" ADD COLUMN "prompt_set" jsonb;--> statement-breakpoint
ALTER TABLE "logo_rounds" ADD COLUMN "cost" numeric(10, 4) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "logo_rounds" ADD COLUMN "finished_at" timestamp;--> statement-breakpoint
ALTER TABLE "logo_files" ADD CONSTRAINT "logo_files_job_id_logo_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."logo_jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "logo_files_job_idx" ON "logo_files" USING btree ("job_id");