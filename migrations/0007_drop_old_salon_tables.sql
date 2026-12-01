-- Step 6c part B (Seann OK'd Dec 1): remove 4 empty ESyPet salon tables and 4 unused contact fields.
-- Kept: lead_discovery_config (Business Search's hourly search limit) and salon_enrichment_batches /
-- salon_enrichment_rows (where the contact "find the owner's name" feature saves its work).
-- Guard: stop (and fail the deploy, changing nothing) if any of these holds real data.
DO $$
DECLARE n integer;
BEGIN
  SELECT (SELECT count(*) FROM "lead_discovery_jobs") + (SELECT count(*) FROM "lead_discovery_results")
       + (SELECT count(*) FROM "national_search_jobs") + (SELECT count(*) FROM "salon_form_outreach") INTO n;
  IF n > 0 THEN
    RAISE EXCEPTION 'Step 6c stopped: % row(s) found in the old salon tables. Nothing was changed.', n;
  END IF;
  SELECT count(*) FROM "contacts"
   WHERE coalesce(trim("uses_software"), '') <> ''
      OR coalesce(trim("current_software"), '') <> ''
      OR coalesce(trim("booking_software_url"), '') <> ''
      OR coalesce(trim("business_type"), 'salon') NOT IN ('', 'salon') INTO n;
  IF n > 0 THEN
    RAISE EXCEPTION 'Step 6c stopped: % contact(s) have values in the old fields. Nothing was changed.', n;
  END IF;
END $$;--> statement-breakpoint
DROP TABLE "lead_discovery_results";--> statement-breakpoint
DROP TABLE "lead_discovery_jobs";--> statement-breakpoint
DROP TABLE "national_search_jobs";--> statement-breakpoint
DROP TABLE "salon_form_outreach";--> statement-breakpoint
ALTER TABLE "contacts" DROP COLUMN "uses_software";--> statement-breakpoint
ALTER TABLE "contacts" DROP COLUMN "current_software";--> statement-breakpoint
ALTER TABLE "contacts" DROP COLUMN "booking_software_url";--> statement-breakpoint
ALTER TABLE "contacts" DROP COLUMN "business_type";
