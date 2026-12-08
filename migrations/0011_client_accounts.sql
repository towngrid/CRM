CREATE TABLE "client_accounts" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" varchar NOT NULL,
	"platform" text NOT NULL,
	"account_name" text,
	"login" text,
	"owner" text DEFAULT 'not_sure' NOT NULL,
	"towngrid_access" text DEFAULT 'none' NOT NULL,
	"access_since" timestamp,
	"access_removed_at" timestamp,
	"two_step" text,
	"password_location" text,
	"notes" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "client_accounts" ADD CONSTRAINT "client_accounts_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "client_accounts_client_idx" ON "client_accounts" USING btree ("client_id");