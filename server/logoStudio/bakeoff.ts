// Logo Studio build step 4: the bake-off. Seann uploads logos from other tools (Artlist, a logo
// maker) to a job and scores them next to the Studio's own pick. No table change: the pictures go in
// logo_files (as a 1024 px PNG on white, made by sharp, so nothing uploaded is ever served as-is) and
// the labels and scores are timeline events on the job.
import { randomUUID } from "crypto";
import type { Express, RequestHandler } from "express";
import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import { logoConcepts, logoEvents, logoFiles, logoJobs } from "@shared/schema";
import { putFile, toPng } from "./files";

export const OUTSIDE_SOURCES = ["artlist", "logo_maker", "other"] as const;
export type OutsideSource = (typeof OUTSIDE_SOURCES)[number];
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];

export type OutsideResult = { id: string; key: string; source: OutsideSource; label: string; note: string | null; at: string };
export type BakeoffScore = { stars: number; note: string | null; at: string };

/** "data:image/png;base64,..." → bytes and type, or an error message for Seann. */
export function parseImageDataUrl(dataUrl: string): { bytes: Buffer; mime: string } | string {
  const m = /^data:([\w/+.-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl);
  if (!m) return "That file couldn't be read. Choose a PNG, JPG, WEBP or SVG picture.";
  const mime = m[1].toLowerCase();
  if (!IMAGE_TYPES.includes(mime)) return "Only PNG, JPG, WEBP or SVG pictures can be added.";
  const bytes = Buffer.from(m[2], "base64");
  if (!bytes.length) return "That file is empty.";
  if (bytes.length > MAX_UPLOAD_BYTES) return "That picture is over 10 MB. Save a smaller copy and try again.";
  return { bytes, mime };
}

type EventRow = { kind: string; details: unknown; at: Date };

/** The outside results still on the job (added and not removed), oldest first, and the latest score for each entry. */
export function bakeoffFromEvents(rows: EventRow[]): { outside: OutsideResult[]; scores: Record<string, BakeoffScore> } {
  const outside = new Map<string, OutsideResult>();
  const scores: Record<string, BakeoffScore> = {};
  for (const r of rows) {
    const d = (r.details ?? {}) as any;
    if (r.kind === "outside_added") outside.set(d.id, { id: d.id, key: d.key, source: d.source, label: d.label, note: d.note ?? null, at: r.at.toISOString() });
    else if (r.kind === "outside_removed") { outside.delete(d.id); delete scores[d.id]; }
    else if (r.kind === "bakeoff_scored") scores[d.entry] = { stars: d.stars, note: d.note ?? null, at: r.at.toISOString() };
  }
  return { outside: [...outside.values()], scores };
}

export async function bakeoffForJob(jobId: string) {
  const rows = await db.select({ kind: logoEvents.kind, details: logoEvents.details, at: logoEvents.at }).from(logoEvents)
    .where(and(eq(logoEvents.jobId, jobId), sql`${logoEvents.kind} in ('outside_added', 'outside_removed', 'bakeoff_scored')`))
    .orderBy(asc(logoEvents.at));
  return bakeoffFromEvents(rows);
}

const addSchema = z.object({
  source: z.enum(OUTSIDE_SOURCES),
  label: z.string().trim().min(1, "Give it a name, e.g. \"Artlist, try 2\".").max(80),
  note: z.string().trim().max(500).optional().nullable(),
  dataUrl: z.string().min(1, "Choose a picture first."),
});
const scoreSchema = z.object({
  entry: z.string().min(1).max(80), // a Studio concept id or an outside result id
  stars: z.number().int().min(1).max(5),
  note: z.string().trim().max(500).optional().nullable(),
});

export function registerBakeoffRoutes(app: Express, isAdmin: RequestHandler, requireOn: RequestHandler) {
  const jobExists = async (id: string) => !!(await db.select({ id: logoJobs.id }).from(logoJobs).where(eq(logoJobs.id, id)))[0];

  app.post("/api/logo-studio/jobs/:id/outside", isAdmin, requireOn, async (req, res) => {
    const parsed = addSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.errors[0]?.message ?? "Not valid" });
    const image = parseImageDataUrl(parsed.data.dataUrl);
    if (typeof image === "string") return res.status(400).json({ message: image });
    try {
      if (!(await jobExists(req.params.id))) return res.status(404).json({ message: "That logo job doesn't exist." });
      let png;
      try { png = await toPng(image, 1024); }
      catch { return res.status(400).json({ message: "That picture couldn't be opened. Try saving it as a PNG." }); }
      const id = randomUUID();
      const key = await putFile(`jobs/${req.params.id}/outside/${id}.png`, png, req.params.id);
      await db.insert(logoEvents).values({
        jobId: req.params.id, kind: "outside_added",
        details: { id, key, source: parsed.data.source, label: parsed.data.label, note: parsed.data.note || null },
      });
      res.json({ id, key });
    } catch (error) {
      console.error("[Logo Studio] outside upload error:", error);
      res.status(500).json({ message: "Could not add the picture" });
    }
  });

  app.delete("/api/logo-studio/jobs/:id/outside/:outsideId", isAdmin, requireOn, async (req, res) => {
    try {
      const { outside } = await bakeoffForJob(req.params.id);
      const item = outside.find(o => o.id === req.params.outsideId);
      if (!item) return res.status(404).json({ message: "That picture isn't on this job." });
      await db.delete(logoFiles).where(eq(logoFiles.key, item.key));
      await db.insert(logoEvents).values({ jobId: req.params.id, kind: "outside_removed", details: { id: item.id, label: item.label } });
      res.json({ ok: true });
    } catch (error) {
      console.error("[Logo Studio] outside remove error:", error);
      res.status(500).json({ message: "Could not remove the picture" });
    }
  });

  app.put("/api/logo-studio/jobs/:id/bakeoff-score", isAdmin, requireOn, async (req, res) => {
    const parsed = scoreSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Choose 1 to 5 stars." });
    try {
      if (!(await jobExists(req.params.id))) return res.status(404).json({ message: "That logo job doesn't exist." });
      const [concept] = await db.select({ id: logoConcepts.id }).from(logoConcepts)
        .where(and(eq(logoConcepts.id, parsed.data.entry), eq(logoConcepts.jobId, req.params.id)));
      if (!concept) {
        const { outside } = await bakeoffForJob(req.params.id);
        if (!outside.some(o => o.id === parsed.data.entry)) return res.status(404).json({ message: "That picture isn't on this job." });
      }
      await db.insert(logoEvents).values({ jobId: req.params.id, kind: "bakeoff_scored", details: { ...parsed.data, note: parsed.data.note || null } });
      res.json({ ok: true });
    } catch (error) {
      console.error("[Logo Studio] bake-off score error:", error);
      res.status(500).json({ message: "Could not save the score" });
    }
  });
}
