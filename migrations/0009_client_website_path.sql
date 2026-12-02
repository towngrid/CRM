ALTER TABLE "checklist_items" ADD COLUMN "site_mode" text;--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN "website_mode" text DEFAULT 'towngrid_site' NOT NULL;