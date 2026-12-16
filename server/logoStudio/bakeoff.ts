// Logo Studio build step 4: the bake-off compares the three models only (Seann, Dec 15: no Artlist,
// no uploads). Seann gives every concept of the latest round 1-5 stars and a note, so a model that
// also got it right gets credit even when he could pick only one. No table change: scores are
// timeline events on the job (kind bakeoff_scored); the latest one per concept counts.
import type { Express, RequestHandler } from "express";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import { logoConcepts, logoEvents } from "@shared/schema";

export type BakeoffScore = { stars: number; note: string | null; at: string };
export type Bakeoff = { scores: Record<string, BakeoffScore> };

type EventRow = { details: unknown; at: Date };

/** The latest score for each concept. */
export function bakeoffFromEvents(rows: EventRow[]): Bakeoff {
  const scores: Record<string, BakeoffScore> = {};
  for (const r of rows) {
    const d = (r.details ?? {}) as any;
    if (typeof d.entry === "string") scores[d.entry] = { stars: d.stars, note: d.note ?? null, at: r.at.toISOString() };
  }
  return { scores };
}

export async function bakeoffForJob(jobId: string): Promise<Bakeoff> {
  const rows = await db.select({ details: logoEvents.details, at: logoEvents.at }).from(logoEvents)
    .where(and(eq(logoEvents.jobId, jobId), eq(logoEvents.kind, "bakeoff_scored")))
    .orderBy(asc(logoEvents.at));
  return bakeoffFromEvents(rows);
}

const scoreSchema = z.object({
  entry: z.string().min(1).max(80), // a concept id
  stars: z.number().int().min(1).max(5),
  note: z.string().trim().max(500).optional().nullable(),
});

export function registerBakeoffRoutes(app: Express, isAdmin: RequestHandler, requireOn: RequestHandler) {
  app.put("/api/logo-studio/jobs/:id/bakeoff-score", isAdmin, requireOn, async (req, res) => {
    const parsed = scoreSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Choose 1 to 5 stars." });
    try {
      const [concept] = await db.select({ id: logoConcepts.id }).from(logoConcepts)
        .where(and(eq(logoConcepts.id, parsed.data.entry), eq(logoConcepts.jobId, req.params.id)));
      if (!concept) return res.status(404).json({ message: "That concept isn't on this job." });
      await db.insert(logoEvents).values({ jobId: req.params.id, kind: "bakeoff_scored", details: { ...parsed.data, note: parsed.data.note || null } });
      res.json({ ok: true });
    } catch (error) {
      console.error("[Logo Studio] bake-off score error:", error);
      res.status(500).json({ message: "Could not save the score" });
    }
  });
}
