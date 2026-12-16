// Logo Studio: logo jobs made from the CRM questionnaire, their living brief and Claude's round 1
// prompts (build step 2), and the rounds, picks and lock-in check (build step 3, rounds.ts).
import type { Express, RequestHandler } from "express";
import { desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import { logoConcepts, logoEvents, logoJobs, logoRounds } from "@shared/schema";
import { briefFromQuestionnaire, logoQuestionnaireSchema, type LivingBrief, type LogoQuestionnaire } from "@shared/logoQuestionnaire";
import { holdSpend, listLogoModels, settleSpend } from "./routes";
import { PROMPT_WRITER_ESTIMATE, PROMPT_WRITER_MODEL, PromptWriterError, editModels, redrawModels, round1Models, writeRound1Prompts, type PromptSet } from "./promptWriter";
import { LOCK_ITEMS } from "@shared/logoQuestionnaire";
import {
  LAST_ROUND, RoundError, approveConcept, estimateConcepts, estimateRedraw, pickConcept, redrawBlocker, retryRound, roundsForJob,
  startEditRound, startRedraw, startRound1, stopUnfinishedRounds,
} from "./rounds";
import { getFile } from "./files";
import { bakeoffForJob, registerBakeoffRoutes } from "./bakeoff";

export const LOGO_JOB_SOURCES = ["internal", "client", "prospect_demo"] as const;

const newJobSchema = z.object({
  questionnaire: z.unknown(),
  source: z.enum(LOGO_JOB_SOURCES).default("internal"),
  isTest: z.boolean().default(true),
});

function zodMessage(error: z.ZodError): string {
  const issue = error.errors[0];
  return issue?.message || "Some answers aren't valid";
}

async function addEvent(jobId: string, kind: string, details?: unknown) {
  await db.insert(logoEvents).values({ jobId, kind, details: details ?? null });
}

/** Round 1 prompt sets written so far for a job, newest first. */
async function promptSets(jobId: string): Promise<PromptSet[]> {
  const rows = await db.select().from(logoEvents)
    .where(sql`${logoEvents.jobId} = ${jobId} and ${logoEvents.kind} = 'prompts_written'`)
    .orderBy(desc(logoEvents.at));
  return rows.map(r => r.details as PromptSet);
}

async function roundsStarted(jobId: string): Promise<number> {
  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(logoRounds).where(eq(logoRounds.jobId, jobId));
  return count;
}

const lockAnswerSchema = z.object({ answer: z.enum(["yes", "not_yet"]), whatsOff: z.string().trim().max(500).optional() });
const pickSchema = z.object({
  conceptId: z.string().min(1),
  lockIn: z.object(Object.fromEntries(LOCK_ITEMS.map(([k]) => [k, lockAnswerSchema.optional()])) as Record<string, z.ZodOptional<typeof lockAnswerSchema>>).optional(),
  comment: z.string().trim().max(1000).optional().nullable(),
});

function roundErrorReply(res: any, error: unknown, what: string) {
  if (error instanceof RoundError) return res.status(409).json({ message: error.message });
  console.error(`[Logo Studio] ${what} error:`, error);
  return res.status(500).json({ message: `Could not ${what}` });
}

export function registerLogoJobRoutes(app: Express, isAdmin: RequestHandler, requireOn: RequestHandler) {
  stopUnfinishedRounds().catch(e => console.error("[Logo Studio] restart clean-up error:", e));
  registerBakeoffRoutes(app, isAdmin, requireOn);

  // Picture files, admins only. SVGs are served so they can't run anything.
  app.get("/api/logo-studio/files/*", isAdmin, requireOn, async (req, res) => {
    try {
      const key = String((req.params as any)[0] ?? "");
      if (!key.startsWith("jobs/")) return res.status(404).end();
      const file = await getFile(key);
      if (!file) return res.status(404).end();
      res.setHeader("Content-Type", file.mime);
      res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; img-src data:");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, max-age=86400");
      if (req.query.download) res.setHeader("Content-Disposition", `attachment; filename="${key.split("/").pop()}"`);
      res.send(file.bytes);
    } catch (error) {
      console.error("[Logo Studio] file error:", error);
      res.status(500).end();
    }
  });
  app.get("/api/logo-studio/jobs", isAdmin, requireOn, async (_req, res) => {
    try {
      const rows = await db.select({
        id: logoJobs.id, businessName: logoJobs.businessName, source: logoJobs.source, stage: logoJobs.stage,
        isTest: logoJobs.isTest, aiCost: logoJobs.aiCost, createdAt: logoJobs.createdAt, updatedAt: logoJobs.updatedAt,
      }).from(logoJobs).orderBy(desc(logoJobs.updatedAt)).limit(200);
      res.json(rows.map(r => ({ ...r, aiCost: Number(r.aiCost) })));
    } catch (error) {
      console.error("[Logo Studio] jobs list error:", error);
      res.status(500).json({ message: "Could not load the logo jobs" });
    }
  });

  app.post("/api/logo-studio/jobs", isAdmin, requireOn, async (req, res) => {
    const body = newJobSchema.safeParse(req.body);
    if (!body.success) return res.status(400).json({ message: zodMessage(body.error) });
    const q = logoQuestionnaireSchema.safeParse(body.data.questionnaire);
    if (!q.success) return res.status(400).json({ message: zodMessage(q.error) });
    try {
      const brief = briefFromQuestionnaire(q.data);
      const [job] = await db.insert(logoJobs).values({
        source: body.data.source, businessName: q.data.businessName, logoType: q.data.logoType,
        stage: "questionnaire", questionnaire: q.data, livingBrief: brief, isTest: body.data.isTest,
      }).returning({ id: logoJobs.id });
      await addEvent(job.id, "created", { source: body.data.source, isTest: body.data.isTest });
      res.json({ id: job.id });
    } catch (error) {
      console.error("[Logo Studio] job create error:", error);
      res.status(500).json({ message: "Could not save the logo job" });
    }
  });

  app.get("/api/logo-studio/jobs/:id", isAdmin, requireOn, async (req, res) => {
    try {
      const [job] = await db.select().from(logoJobs).where(eq(logoJobs.id, req.params.id));
      if (!job) return res.status(404).json({ message: "That logo job doesn't exist." });
      const events = await db.select({ at: logoEvents.at, kind: logoEvents.kind }).from(logoEvents)
        .where(eq(logoEvents.jobId, job.id)).orderBy(desc(logoEvents.at)).limit(100);
      const models = await listLogoModels();
      const sets = await promptSets(job.id);
      const round1Set = sets.find(s => s.round === 1);
      const byId = new Map(models.filter(m => m.active).map(m => [m.id, m]));
      const round1Planned = (round1Set?.prompts ?? []).map(p => byId.get(p.modelId)).filter((m): m is NonNullable<typeof m> => !!m);
      const edit = editModels(models);
      const rounds = await roundsForJob(job.id);
      const bakeoff = await bakeoffForJob(job.id);
      const redraw = redrawModels(models);
      res.json({
        job: { ...job, aiCost: Number(job.aiCost) },
        promptSets: sets,
        events,
        round1Models: round1Models(models).map(m => ({ id: m.id, name: m.name })),
        editModels: edit.map(m => ({ id: m.id, name: m.name })),
        promptEstimate: PROMPT_WRITER_ESTIMATE,
        round1Estimate: round1Planned.length ? estimateConcepts(round1Planned, false) : null,
        editEstimate: edit.length ? estimateConcepts(edit, true) : null,
        redrawModels: redraw.map(m => ({ id: m.id, name: m.name })),
        redrawEstimate: redraw.length ? estimateRedraw(redraw) : null,
        redrawBlocker: redrawBlocker(job.stage, rounds),
        lastRound: LAST_ROUND,
        rounds,
        bakeoff,
        canEditAnswers: rounds.length === 0,
      });
    } catch (error) {
      console.error("[Logo Studio] job load error:", error);
      res.status(500).json({ message: "Could not load the logo job" });
    }
  });

  // Change the answers (only before round 1 starts); the brief is rebuilt, Seann's notes kept.
  app.put("/api/logo-studio/jobs/:id/questionnaire", isAdmin, requireOn, async (req, res) => {
    const q = logoQuestionnaireSchema.safeParse(req.body?.questionnaire);
    if (!q.success) return res.status(400).json({ message: zodMessage(q.error) });
    try {
      const [job] = await db.select().from(logoJobs).where(eq(logoJobs.id, req.params.id));
      if (!job) return res.status(404).json({ message: "That logo job doesn't exist." });
      if ((await roundsStarted(job.id)) > 0) return res.status(409).json({ message: "Round 1 has started, so the answers can't change any more." });
      const brief = briefFromQuestionnaire(q.data, job.livingBrief as LivingBrief);
      await db.update(logoJobs).set({
        businessName: q.data.businessName, logoType: q.data.logoType, questionnaire: q.data, livingBrief: brief, updatedAt: new Date(),
      }).where(eq(logoJobs.id, job.id));
      await addEvent(job.id, "answers_changed");
      res.json({ ok: true });
    } catch (error) {
      console.error("[Logo Studio] answers save error:", error);
      res.status(500).json({ message: "Could not save the answers" });
    }
  });

  app.put("/api/logo-studio/jobs/:id/notes", isAdmin, requireOn, async (req, res) => {
    const notes = z.string().trim().max(2000).safeParse(req.body?.seannNotes ?? "");
    if (!notes.success) return res.status(400).json({ message: "Notes can be up to 2,000 characters" });
    try {
      const [job] = await db.select().from(logoJobs).where(eq(logoJobs.id, req.params.id));
      if (!job) return res.status(404).json({ message: "That logo job doesn't exist." });
      const brief = { ...(job.livingBrief as LivingBrief), seannNotes: notes.data || undefined };
      await db.update(logoJobs).set({ livingBrief: brief, updatedAt: new Date() }).where(eq(logoJobs.id, job.id));
      await addEvent(job.id, "notes_changed");
      res.json({ ok: true });
    } catch (error) {
      console.error("[Logo Studio] notes save error:", error);
      res.status(500).json({ message: "Could not save the notes" });
    }
  });

  // Claude writes the round 1 prompts (paid: about PROMPT_WRITER_ESTIMATE, held against the daily cap).
  app.post("/api/logo-studio/jobs/:id/write-prompts", isAdmin, requireOn, async (req, res) => {
    const [job] = await db.select().from(logoJobs).where(eq(logoJobs.id, req.params.id));
    if (!job) return res.status(404).json({ message: "That logo job doesn't exist." });
    const models = round1Models(await listLogoModels());
    if (!models.length) return res.status(400).json({ message: "No model is switched on for Round 1." });

    const hold = await holdSpend({ modelId: null, modelName: `Claude prompt writer (${PROMPT_WRITER_MODEL})`, purpose: "prompt", estimate: PROMPT_WRITER_ESTIMATE, jobId: job.id });
    if (typeof hold === "string") return res.status(429).json({ message: hold });
    const started = Date.now();
    try {
      const set = await writeRound1Prompts(job.businessName, job.livingBrief as LivingBrief, models);
      await settleSpend(hold, { cost: set.cost, seconds: set.seconds, ok: true });
      await db.update(logoJobs).set({ aiCost: sql`${logoJobs.aiCost} + ${set.cost}`, updatedAt: new Date() }).where(eq(logoJobs.id, job.id));
      await addEvent(job.id, "prompts_written", set);
      res.json(set);
    } catch (error) {
      const seconds = (Date.now() - started) / 1000;
      const cost = typeof (error as any)?.cost === "number" ? (error as any).cost : 0;
      const message = error instanceof PromptWriterError ? error.message : "The prompt writer failed before Claude answered.";
      if (!(error instanceof PromptWriterError)) console.error("[Logo Studio] prompt writer error:", error);
      await settleSpend(hold, { cost, seconds, ok: false, error: message });
      if (cost > 0) await db.update(logoJobs).set({ aiCost: sql`${logoJobs.aiCost} + ${cost}` }).where(eq(logoJobs.id, job.id));
      res.status(502).json({ message: cost > 0 ? `${message} It still cost $${cost.toFixed(3)}.` : message });
    }
  });

  // Make round 1 from the newest round 1 prompts (paid; the page shows the estimate first).
  app.post("/api/logo-studio/jobs/:id/rounds/1", isAdmin, requireOn, async (req, res) => {
    try {
      const set = (await promptSets(req.params.id)).find(s => s.round === 1);
      if (!set) return res.status(400).json({ message: "Write the round 1 prompts first." });
      res.json({ roundId: await startRound1(req.params.id, set) });
    } catch (error) { roundErrorReply(res, error, "start round 1"); }
  });

  // Make the next round, built on a picked concept (by default the newest pick). Paid.
  app.post("/api/logo-studio/jobs/:id/rounds/next", isAdmin, requireOn, async (req, res) => {
    try {
      let basis = typeof req.body?.basisConceptId === "string" ? req.body.basisConceptId as string : "";
      if (!basis) {
        const [latest] = await db.select({ pick: logoRounds.pickedConceptId }).from(logoRounds)
          .where(sql`${logoRounds.jobId} = ${req.params.id} and ${logoRounds.pickedConceptId} is not null`)
          .orderBy(desc(logoRounds.roundNumber)).limit(1);
        basis = latest?.pick ?? "";
      }
      if (!basis) return res.status(400).json({ message: "Pick a favorite first." });
      res.json({ roundId: await startEditRound(req.params.id, basis) });
    } catch (error) { roundErrorReply(res, error, "start the round"); }
  });

  // The Final redraw (spec A3): after round 5, one fresh full-history design from each model. Paid, one per job.
  app.post("/api/logo-studio/jobs/:id/redraw", isAdmin, requireOn, async (req, res) => {
    try { res.json({ roundId: await startRedraw(req.params.id) }); }
    catch (error) { roundErrorReply(res, error, "start the Final redraw"); }
  });

  app.post("/api/logo-studio/jobs/:id/rounds/:roundId/retry", isAdmin, requireOn, async (req, res) => {
    try { res.json({ concepts: await retryRound(req.params.id, req.params.roundId) }); }
    catch (error) { roundErrorReply(res, error, "make the concepts again"); }
  });

  app.post("/api/logo-studio/jobs/:id/rounds/:roundId/pick", isAdmin, requireOn, async (req, res) => {
    const body = pickSchema.safeParse(req.body);
    if (!body.success) return res.status(400).json({ message: zodMessage(body.error) });
    try { res.json(await pickConcept(req.params.id, req.params.roundId, body.data.conceptId, body.data.lockIn as any, body.data.comment ?? null)); }
    catch (error) { roundErrorReply(res, error, "save the pick"); }
  });

  app.post("/api/logo-studio/jobs/:id/approve", isAdmin, requireOn, async (req, res) => {
    const conceptId = typeof req.body?.conceptId === "string" ? req.body.conceptId : "";
    try { await approveConcept(req.params.id, conceptId); res.json({ ok: true }); }
    catch (error) { roundErrorReply(res, error, "approve the logo"); }
  });

  // Seann's "Hide from customer" (spec B4). A hidden concept can't be picked.
  app.patch("/api/logo-studio/jobs/:id/concepts/:conceptId", isAdmin, requireOn, async (req, res) => {
    if (typeof req.body?.hidden !== "boolean") return res.status(400).json({ message: "Nothing to change." });
    try {
      const [c] = await db.update(logoConcepts).set({ hidden: req.body.hidden })
        .where(sql`${logoConcepts.id} = ${req.params.conceptId} and ${logoConcepts.jobId} = ${req.params.id} and ${logoConcepts.picked} = false`)
        .returning({ id: logoConcepts.id });
      if (!c) return res.status(409).json({ message: "A picked concept can't be hidden." });
      await addEvent(req.params.id, req.body.hidden ? "concept_hidden" : "concept_shown", { conceptId: c.id });
      res.json({ ok: true });
    } catch (error) { roundErrorReply(res, error, "change the concept"); }
  });

  // Test jobs only: delete with everything attached (rounds, events; spend rows keep their cost).
  app.delete("/api/logo-studio/jobs/:id", isAdmin, requireOn, async (req, res) => {
    try {
      const [job] = await db.select({ id: logoJobs.id, isTest: logoJobs.isTest }).from(logoJobs).where(eq(logoJobs.id, req.params.id));
      if (!job) return res.status(404).json({ message: "That logo job doesn't exist." });
      if (!job.isTest) return res.status(409).json({ message: "Only test jobs can be deleted." });
      await db.delete(logoJobs).where(eq(logoJobs.id, job.id));
      res.json({ ok: true });
    } catch (error) {
      console.error("[Logo Studio] job delete error:", error);
      res.status(500).json({ message: "Could not delete the job" });
    }
  });
}

export type { LogoQuestionnaire };
