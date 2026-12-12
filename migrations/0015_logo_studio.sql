CREATE TABLE "logo_concepts" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"round_id" varchar NOT NULL,
	"job_id" varchar NOT NULL,
	"model_id" varchar,
	"model_name" text NOT NULL,
	"prompt" text NOT NULL,
	"reference_concept_id" varchar,
	"files" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"qa" jsonb,
	"picked" boolean DEFAULT false NOT NULL,
	"hidden" boolean DEFAULT false NOT NULL,
	"cost" numeric(10, 4) DEFAULT '0' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "logo_events" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" varchar NOT NULL,
	"at" timestamp DEFAULT now() NOT NULL,
	"kind" text NOT NULL,
	"details" jsonb
);
--> statement-breakpoint
CREATE TABLE "logo_feedback" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" varchar NOT NULL,
	"logo_stars" integer,
	"experience_stars" integer,
	"comment" text,
	"why_not_today" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "logo_jobs" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contact_id" varchar,
	"deal_id" varchar,
	"source" text NOT NULL,
	"business_name" text NOT NULL,
	"logo_type" text,
	"stage" text DEFAULT 'questionnaire' NOT NULL,
	"questionnaire" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"living_brief" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"locked_items" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"rounds_used" integer DEFAULT 0 NOT NULL,
	"payment_status" text DEFAULT 'free' NOT NULL,
	"paid_at" timestamp,
	"stripe_checkout_id" text,
	"stripe_payment_intent_id" text,
	"files_sent_at" timestamp,
	"refund_status" text,
	"logo_stars" integer,
	"experience_stars" integer,
	"needs_seann" boolean DEFAULT false NOT NULL,
	"needs_seann_reason" text,
	"expires_at" timestamp,
	"ai_cost" numeric(10, 4) DEFAULT '0' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "logo_models" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"provider" text NOT NULL,
	"model_id" text NOT NULL,
	"price_per_image" numeric(10, 4) DEFAULT '0' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"round_types" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"output" text DEFAULT 'png' NOT NULL,
	"settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "logo_rounds" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" varchar NOT NULL,
	"round_number" integer NOT NULL,
	"kind" text NOT NULL,
	"picked_concept_id" varchar,
	"lock_in" jsonb,
	"comment" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "logo_settings" (
	"id" varchar PRIMARY KEY NOT NULL,
	"daily_cap" numeric(10, 2) DEFAULT '10' NOT NULL,
	"auto_refund_unhappy" boolean DEFAULT false NOT NULL,
	"free_rounds" integer DEFAULT 2 NOT NULL,
	"extra" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "logo_spend" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"at" timestamp DEFAULT now() NOT NULL,
	"model_id" varchar,
	"model_name" text NOT NULL,
	"job_id" varchar,
	"purpose" text NOT NULL,
	"cost" numeric(10, 4) DEFAULT '0' NOT NULL,
	"seconds" real,
	"ok" boolean NOT NULL,
	"error" text
);
--> statement-breakpoint
ALTER TABLE "logo_concepts" ADD CONSTRAINT "logo_concepts_round_id_logo_rounds_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."logo_rounds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logo_concepts" ADD CONSTRAINT "logo_concepts_job_id_logo_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."logo_jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logo_concepts" ADD CONSTRAINT "logo_concepts_model_id_logo_models_id_fk" FOREIGN KEY ("model_id") REFERENCES "public"."logo_models"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logo_events" ADD CONSTRAINT "logo_events_job_id_logo_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."logo_jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logo_feedback" ADD CONSTRAINT "logo_feedback_job_id_logo_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."logo_jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logo_jobs" ADD CONSTRAINT "logo_jobs_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logo_jobs" ADD CONSTRAINT "logo_jobs_deal_id_deals_id_fk" FOREIGN KEY ("deal_id") REFERENCES "public"."deals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logo_rounds" ADD CONSTRAINT "logo_rounds_job_id_logo_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."logo_jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logo_spend" ADD CONSTRAINT "logo_spend_model_id_logo_models_id_fk" FOREIGN KEY ("model_id") REFERENCES "public"."logo_models"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logo_spend" ADD CONSTRAINT "logo_spend_job_id_logo_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."logo_jobs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "logo_concepts_round_idx" ON "logo_concepts" USING btree ("round_id");--> statement-breakpoint
CREATE INDEX "logo_concepts_job_idx" ON "logo_concepts" USING btree ("job_id");--> statement-breakpoint
CREATE INDEX "logo_events_job_idx" ON "logo_events" USING btree ("job_id","at");--> statement-breakpoint
CREATE INDEX "logo_feedback_job_idx" ON "logo_feedback" USING btree ("job_id");--> statement-breakpoint
CREATE INDEX "logo_jobs_stage_idx" ON "logo_jobs" USING btree ("stage");--> statement-breakpoint
CREATE INDEX "logo_jobs_contact_idx" ON "logo_jobs" USING btree ("contact_id");--> statement-breakpoint
CREATE INDEX "logo_rounds_job_idx" ON "logo_rounds" USING btree ("job_id","round_number");--> statement-breakpoint
CREATE INDEX "logo_spend_at_idx" ON "logo_spend" USING btree ("at");