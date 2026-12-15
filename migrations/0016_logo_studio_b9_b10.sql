CREATE TABLE "logo_prompt_lessons" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" varchar,
	"job_id" varchar,
	"industry" text,
	"style" text,
	"lesson" text NOT NULL,
	"suggested_change" text,
	"status" text DEFAULT 'suggested' NOT NULL,
	"approved_at" timestamp,
	"approved_by" varchar,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "logo_sessions" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" varchar NOT NULL,
	"opened_at" timestamp DEFAULT now() NOT NULL,
	"opened_by" varchar,
	"opened_from" text,
	"closed_at" timestamp,
	"outcome" text,
	"outcome_note" text,
	"cost_cap" numeric(10, 2) DEFAULT '10.00' NOT NULL,
	"diagnosis" text,
	"chat" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"lesson" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "logo_concepts" ADD COLUMN "session_id" varchar;--> statement-breakpoint
ALTER TABLE "logo_concepts" ADD COLUMN "starred" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "logo_jobs" ADD COLUMN "browser_id" text;--> statement-breakpoint
ALTER TABLE "logo_jobs" ADD COLUMN "is_test" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "logo_jobs" ADD COLUMN "stripe_receipt_id" text;--> statement-breakpoint
ALTER TABLE "logo_jobs" ADD COLUMN "file_pack_key" text;--> statement-breakpoint
ALTER TABLE "logo_jobs" ADD COLUMN "refund_clock_paused_at" timestamp;--> statement-breakpoint
ALTER TABLE "logo_jobs" ADD COLUMN "refund_clock_paused_days" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "logo_rounds" ADD COLUMN "seann_note" text;--> statement-breakpoint
ALTER TABLE "logo_spend" ADD COLUMN "session_id" varchar;--> statement-breakpoint
ALTER TABLE "logo_prompt_lessons" ADD CONSTRAINT "logo_prompt_lessons_session_id_logo_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."logo_sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logo_prompt_lessons" ADD CONSTRAINT "logo_prompt_lessons_job_id_logo_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."logo_jobs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logo_prompt_lessons" ADD CONSTRAINT "logo_prompt_lessons_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logo_sessions" ADD CONSTRAINT "logo_sessions_job_id_logo_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."logo_jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logo_sessions" ADD CONSTRAINT "logo_sessions_opened_by_users_id_fk" FOREIGN KEY ("opened_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "logo_prompt_lessons_status_idx" ON "logo_prompt_lessons" USING btree ("status","active");--> statement-breakpoint
CREATE INDEX "logo_sessions_job_idx" ON "logo_sessions" USING btree ("job_id");--> statement-breakpoint
ALTER TABLE "logo_concepts" ADD CONSTRAINT "logo_concepts_session_id_logo_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."logo_sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logo_spend" ADD CONSTRAINT "logo_spend_session_id_logo_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."logo_sessions"("id") ON DELETE set null ON UPDATE no action;