CREATE TABLE "email_suppressions" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"reason" text NOT NULL,
	"contact_id" varchar,
	"note" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "email_suppressions_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "outreach_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"ramp_start_date" text,
	"paused" boolean DEFAULT false NOT NULL,
	"paused_reason" text,
	"mailing_address" text,
	"daily_cap_max" integer DEFAULT 30 NOT NULL,
	"updated_at" timestamp DEFAULT now()
);
