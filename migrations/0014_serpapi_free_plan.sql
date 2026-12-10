-- TownGrid's own SerpAPI account on the Free plan (Seann, Dec 10): 250 searches a month.
-- The CRM stops at 225 so searches end cleanly with a message, never with SerpAPI errors.
-- December's counter is reset to 0: the searches counted so far were made with the old key,
-- which never counted against TownGrid's new account. Up to 50 searches an hour.
UPDATE "serp_usage" SET "monthly_quota" = 250, "hard_stop_at" = 225;--> statement-breakpoint
UPDATE "serp_usage" SET "used_credits" = 0 WHERE "month_year" = '2026-12';--> statement-breakpoint
UPDATE "lead_discovery_config" SET "max_serp_calls_per_hour" = 50 WHERE "max_serp_calls_per_hour" > 50;
