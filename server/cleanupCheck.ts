// Step 6c part B: a read-only admin check that counts what is in the old salon tables and the
// unused contact fields before they are removed. It only reads; it never changes anything.
import type { Express, RequestHandler } from "express";
import { sql } from "drizzle-orm";
import { db } from "./db";

export const OLD_SALON_TABLES = [
  "lead_discovery_config", "national_search_jobs", "lead_discovery_jobs", "lead_discovery_results",
  "salon_enrichment_batches", "salon_enrichment_rows", "salon_form_outreach",
] as const;
export const OLD_CONTACT_FIELDS = ["business_type", "uses_software", "current_software", "booking_software_url"] as const;

export function registerCleanupCheckRoute(app: Express, isAdmin: RequestHandler) {
  app.get("/api/admin/cleanup-check", isAdmin, async (_req, res) => {
    try {
      const tables: Record<string, number> = {};
      for (const t of OLD_SALON_TABLES) {
        const r = await db.execute(sql.raw(`select count(*)::int as n from "${t}"`));
        tables[t] = Number((r as any).rows?.[0]?.n ?? 0);
      }
      const [{ total }] = ((await db.execute(sql`select count(*)::int as total from contacts`)) as any).rows;
      const contactFields: Record<string, { withValue: number; values: Record<string, number> }> = {};
      for (const c of OLD_CONTACT_FIELDS) {
        const r = await db.execute(sql.raw(
          `select coalesce(nullif(trim("${c}"), ''), '(empty)') as v, count(*)::int as n from contacts group by 1 order by 2 desc limit 10`,
        ));
        const values: Record<string, number> = {};
        for (const row of (r as any).rows ?? []) values[row.v] = Number(row.n);
        contactFields[c] = { withValue: Object.entries(values).filter(([v]) => v !== "(empty)").reduce((s, [, n]) => s + n, 0), values };
      }
      res.json({ checkedAt: new Date().toISOString(), contactsInTotal: Number(total), tables, contactFields });
    } catch (error) {
      console.error("[Cleanup check] failed:", error);
      res.status(500).json({ message: "The check could not read the database." });
    }
  });
}
