-- Short client numbers, shown as TG-0001 (Seann, Dec 7). Existing clients are numbered in the order
-- they were won; new clients get the next number automatically; numbers are never reused.
CREATE SEQUENCE IF NOT EXISTS "client_number_seq" START 1;--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN "client_number" integer;--> statement-breakpoint
UPDATE "clients" AS c SET "client_number" = s.n
  FROM (SELECT "id", row_number() OVER (ORDER BY "started_at", "created_at", "id") AS n FROM "clients") AS s
  WHERE c."id" = s."id";--> statement-breakpoint
SELECT setval('client_number_seq', COALESCE((SELECT max("client_number") FROM "clients"), 0) + 1, false);--> statement-breakpoint
ALTER TABLE "clients" ALTER COLUMN "client_number" SET DEFAULT nextval('client_number_seq');--> statement-breakpoint
ALTER TABLE "clients" ALTER COLUMN "client_number" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "clients" ADD CONSTRAINT "clients_client_number_unique" UNIQUE("client_number");--> statement-breakpoint
ALTER SEQUENCE "client_number_seq" OWNED BY "clients"."client_number";
