// Logo Studio build step 3: rounds (spec A3), the lock-in check, "How it was made" (B4) and the
// QA check (B5). A round runs in the background; the job page shows its progress. Every paid call
// is held against the daily cap first, one call at a time, so the cap can stop a round part-way.
// After round 5: the Final redraw (A3, added Dec 15), one fresh full-history design from each model.
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db } from "../db";
import { logoConcepts, logoEvents, logoJobs, logoRounds } from "@shared/schema";
import { LOCK_ITEMS, LOGO_COLORS, type LivingBrief, type LockItem, type LogoQuestionnaire } from "@shared/logoQuestionnaire";
import { LOGO_PROVIDER_KEY_VARS, RECRAFT_VECTORIZE_PRICE, type LogoModel } from "@shared/logoStudio";
import { holdSpend, listLogoModels, settleSpend } from "./routes";
import { PROVIDERS, ProviderError, providerKey, recraftVectorize, type ImageFile } from "./providers";
import { recraftCanEdit } from "./providers/recraft";
import { conceptKey, getFile, putFile, toPng } from "./files";
import { QA_ESTIMATE, runQa, type QaResult } from "./qa";
import { ClaudeStepError } from "./claudeJson";
import {
  PROMPT_WRITER_ESTIMATE, PROMPT_WRITER_MODEL, PromptWriterError, editModels, redrawModels, writeEditPrompts, writeRedrawPrompt,
  type EditFeedback, type PromptSet, type RoundHistory, type WrittenPrompt,
} from "./promptWriter";

export const LAST_ROUND = 5;
/** The Final redraw is stored as the round after the last one, with kind "redraw". */
export const REDRAW_ROUND = LAST_ROUND + 1;
const CALL_TIMEOUT_MS = 180_000;
/** What a QA check usually costs (the hold is QA_ESTIMATE). */
const QA_TYPICAL = 0.03;
const PROMPTS_TYPICAL = 0.06;

export type LockAnswer = { answer: "yes" | "not_yet"; whatsOff?: string };
export type LockIn = Partial<Record<LockItem, LockAnswer>>;

export type ConceptFiles = {
  raw?: string;      // exactly what the model sent back
  png?: string;      // 1024 px PNG on white: shown in the CRM, checked by QA, used as the reference for edits
  vector?: string;   // SVG: the model's own, or Recraft Vectorize's
  attempts?: { raw: string; png?: string; qa?: QaResult; notes?: string[] }[]; // a first try that failed QA
};

class RoundError extends Error {}

async function addEvent(jobId: string, kind: string, details?: unknown) {
  await db.insert(logoEvents).values({ jobId, kind, details: details ?? null });
}

async function addCost(jobId: string, roundId: string, conceptId: string | null, cost: number) {
  if (!(cost > 0)) return;
  await db.update(logoJobs).set({ aiCost: sql`${logoJobs.aiCost} + ${cost}`, updatedAt: new Date() }).where(eq(logoJobs.id, jobId));
  await db.update(logoRounds).set({ cost: sql`${logoRounds.cost} + ${cost}` }).where(eq(logoRounds.id, roundId));
  if (conceptId) await db.update(logoConcepts).set({ cost: sql`${logoConcepts.cost} + ${cost}` }).where(eq(logoConcepts.id, conceptId));
}

/** The job's exact colors (#RRGGBB) from the questionnaire, for Recraft's color controls. */
export function questionnaireHexes(q: LogoQuestionnaire): string[] {
  return (q.colors ?? []).map((k): string | undefined => LOGO_COLORS.find(c => c[0] === k)?.[2]).filter((h): h is string => !!h);
}

// ---------- Estimates ----------

export type Estimate = { typical: number; max: number };

export function estimateConcepts(models: LogoModel[], withPrompts: boolean): Estimate {
  let typical = withPrompts ? PROMPTS_TYPICAL : 0;
  let max = withPrompts ? PROMPT_WRITER_ESTIMATE : 0;
  for (const m of models) {
    const vec = m.output === "png_vectorize" ? RECRAFT_VECTORIZE_PRICE : 0;
    typical += m.pricePerImage + vec + QA_TYPICAL;
    max += 2 * (m.pricePerImage + QA_ESTIMATE) + vec; // a failed QA check means one remake
  }
  return { typical: round2(typical), max: round2(max) };
}
const round2 = (n: number) => Math.round(n * 100) / 100;

/** The Final redraw: Claude's prompt plus one drawing per model; a concept that fails QA is dropped, not made again. */
export function estimateRedraw(models: LogoModel[]): Estimate {
  let typical = PROMPTS_TYPICAL;
  let max = PROMPT_WRITER_ESTIMATE;
  for (const m of models) {
    const vec = m.output === "png_vectorize" ? RECRAFT_VECTORIZE_PRICE : 0;
    typical += m.pricePerImage + vec + QA_TYPICAL;
    max += m.pricePerImage + QA_ESTIMATE + vec;
  }
  return { typical: round2(typical), max: round2(max) };
}

// ---------- Making one concept ----------

type Plan = {
  conceptId: string;
  model: LogoModel;
  prompt: string;
  reference?: ImageFile;       // edit this picture (GPT-Image, Nano Banana)
  styleReference?: ImageFile;  // Recraft vector: the pick as a style reference
  styleMatch?: "flexible" | "precise";
  colors?: string[];
  maxAttempts?: number;        // 2 (one remake after a failed QA check); the Final redraw uses 1
};

async function paidCall<T>(opts: { jobId: string; modelId: string | null; modelName: string; purpose: string; estimate: number },
  run: (signal: AbortSignal) => Promise<{ value: T; cost: number }>): Promise<{ value: T; cost: number }> {
  const hold = await holdSpend({ modelId: opts.modelId, modelName: opts.modelName, purpose: opts.purpose, estimate: opts.estimate, jobId: opts.jobId });
  if (typeof hold === "string") throw new RoundError(hold);
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CALL_TIMEOUT_MS);
  try {
    const out = await run(controller.signal);
    await settleSpend(hold, { cost: out.cost, seconds: (Date.now() - started) / 1000, ok: true });
    return out;
  } catch (error) {
    const timedOut = controller.signal.aborted;
    const cost = timedOut ? opts.estimate : error instanceof ClaudeStepError ? error.cost : 0;
    const message = timedOut ? `No answer after ${CALL_TIMEOUT_MS / 1000} seconds; stopped waiting.`
      : error instanceof ProviderError || error instanceof ClaudeStepError || error instanceof RoundError ? error.message
      : "The call failed before the provider answered.";
    if (!(error instanceof ProviderError || error instanceof ClaudeStepError)) console.error(`[Logo Studio] ${opts.purpose} error:`, error);
    await settleSpend(hold, { cost, seconds: (Date.now() - started) / 1000, ok: false, error: message });
    throw Object.assign(new RoundError(message), { cost });
  } finally {
    clearTimeout(timer);
  }
}

async function makeConcept(jobId: string, roundId: string, brief: LivingBrief, plan: Plan): Promise<void> {
  const { model, conceptId } = plan;
  const key = providerKey(model.provider);
  const files: ConceptFiles = { attempts: [] };
  const save = (patch: Partial<typeof logoConcepts.$inferInsert>) =>
    db.update(logoConcepts).set({ files, ...patch }).where(eq(logoConcepts.id, conceptId));
  if (!key) {
    await save({ status: "failed", error: `The Railway variable ${LOGO_PROVIDER_KEY_VARS[model.provider]} isn't set on the crm service.` });
    return;
  }

  try {
    const maxAttempts = plan.maxAttempts ?? 2;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const made = await paidCall({ jobId, modelId: model.id, modelName: model.name, purpose: "concept", estimate: model.pricePerImage }, async (signal) => {
        const r = await PROVIDERS[model.provider]({
          model, prompt: plan.prompt, reference: plan.reference, styleReference: plan.styleReference,
          styleMatch: plan.styleMatch, colors: plan.colors, wantSvg: model.output === "svg", signal,
        }, key);
        return { value: r, cost: r.cost };
      }).catch(async (e) => { await addCost(jobId, roundId, conceptId, (e as any).cost ?? 0); throw e; });
      await addCost(jobId, roundId, conceptId, made.cost);

      const raw = made.value.file;
      const rawKey = await putFile(conceptKey(jobId, conceptId, attempt === 1 ? "raw" : "raw-2", raw.mime), raw, jobId);
      const png = await toPng(raw, 1024);
      const pngKey = await putFile(conceptKey(jobId, conceptId, attempt === 1 ? "picture" : "picture-2", png.mime), png, jobId);

      let qa: QaResult | null = null;
      let description: Record<LockItem, string> | null = null;
      let qaError: string | null = null;
      try {
        const checked = await paidCall({ jobId, modelId: null, modelName: "Claude QA check", purpose: "qa", estimate: QA_ESTIMATE }, async () => {
          const r = await runQa(png, brief);
          return { value: r, cost: r.result.cost };
        });
        await addCost(jobId, roundId, conceptId, checked.cost);
        qa = checked.value.result;
        description = checked.value.description;
      } catch (e) {
        await addCost(jobId, roundId, conceptId, (e as any).cost ?? 0);
        qaError = (e as Error).message;
      }

      if (qa && !qa.pass && attempt < maxAttempts) {
        files.attempts!.push({ raw: rawKey, png: pngKey, qa, notes: made.value.notes });
        await save({ error: `First try failed the QA check (${qa.failed.join("; ")}); making it again.` });
        continue;
      }

      files.raw = rawKey;
      files.png = pngKey;
      const qaRecord = qa ?? { pass: false, failed: [], warnings: [`The QA check couldn't run: ${qaError}`], nameSeen: "", problems: [], cost: 0, seconds: 0 };
      if (qa && !qa.pass) {
        await save({ status: "dropped", qa: { ...qaRecord, notes: made.value.notes }, description, error: `Failed the QA check${maxAttempts > 1 ? " twice" : ""} (${qa.failed.join("; ")}). Not shown to the customer.` });
        return;
      }

      // Passed (or the check couldn't run, which is flagged): make the SVG.
      if (raw.mime === "image/svg+xml") {
        files.vector = rawKey;
      } else if (model.output === "png_vectorize") {
        const recraftKey = providerKey("recraft");
        if (recraftKey) {
          try {
            const vec = await paidCall({ jobId, modelId: null, modelName: "Recraft Vectorize", purpose: "vectorize", estimate: RECRAFT_VECTORIZE_PRICE }, async (signal) => {
              const r = await recraftVectorize(raw, recraftKey, signal);
              return { value: r, cost: r.cost };
            });
            await addCost(jobId, roundId, conceptId, vec.cost);
            files.vector = await putFile(conceptKey(jobId, conceptId, "vector", vec.value.file.mime), vec.value.file, jobId);
          } catch (e) {
            await addCost(jobId, roundId, conceptId, (e as any).cost ?? 0);
            made.value.notes.push(`Vectorize failed: ${(e as Error).message}`);
          }
        }
      }
      await save({ status: "ready", qa: { ...qaRecord, notes: made.value.notes }, description, error: null });
      return;
    }
  } catch (e) {
    await save({ status: "failed", error: (e as Error).message });
  }
}

async function runPlans(jobId: string, roundId: string, brief: LivingBrief, plans: Plan[]) {
  await Promise.all(plans.map(p => makeConcept(jobId, roundId, brief, p).catch(async (e) => {
    console.error("[Logo Studio] concept error:", e);
    await db.update(logoConcepts).set({ status: "failed", error: "Something went wrong making this concept." }).where(eq(logoConcepts.id, p.conceptId));
  })));
  const concepts = await db.select({ status: logoConcepts.status }).from(logoConcepts).where(eq(logoConcepts.roundId, roundId));
  const count = (s: string) => concepts.filter(c => c.status === s).length;
  await db.update(logoRounds).set({ status: "done", finishedAt: new Date() }).where(eq(logoRounds.id, roundId));
  const [round] = await db.select({ n: logoRounds.roundNumber, cost: logoRounds.cost }).from(logoRounds).where(eq(logoRounds.id, roundId));
  await addEvent(jobId, "round_done", { round: round?.n, ready: count("ready"), dropped: count("dropped"), failed: count("failed"), cost: Number(round?.cost ?? 0) });
}

async function insertConcepts(jobId: string, roundId: string, prompts: WrittenPrompt[], models: Map<string, LogoModel>, referenceId: string | null) {
  const rows = [];
  for (const p of prompts) {
    const m = models.get(p.modelId);
    if (!m) continue;
    const [row] = await db.insert(logoConcepts).values({
      roundId, jobId, modelId: m.id, modelName: m.name, prompt: p.prompt, direction: p.direction, status: "making",
      referenceConceptId: referenceId, settings: { modelId: m.modelId, provider: m.provider, output: m.output, settings: m.settings, price: m.pricePerImage },
    }).returning({ id: logoConcepts.id });
    rows.push({ id: row.id, model: m, prompt: p.prompt });
  }
  return rows;
}

const stageFor = (round: number) => (round === 1 ? "round_1" : round === 2 ? "round_2" : round > LAST_ROUND ? "final_redraw" : "rounds_3_5");

// ---------- Starting rounds ----------

async function runningRound(jobId: string) {
  const [r] = await db.select({ id: logoRounds.id }).from(logoRounds).where(and(eq(logoRounds.jobId, jobId), eq(logoRounds.status, "running")));
  return r;
}

/** Round 1: the newest prompt set Claude wrote, 2 concepts from each round 1 model. */
export async function startRound1(jobId: string, set: PromptSet): Promise<string> {
  const [job] = await db.select().from(logoJobs).where(eq(logoJobs.id, jobId));
  if (!job) throw new RoundError("That logo job doesn't exist.");
  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(logoRounds).where(eq(logoRounds.jobId, jobId));
  if (count > 0) throw new RoundError("Round 1 has already been made for this job.");
  const models = new Map((await listLogoModels()).filter(m => m.active).map(m => [m.id, m]));
  const usable = set.prompts.filter(p => models.has(p.modelId));
  if (!usable.length) throw new RoundError("None of the models these prompts were written for is switched on any more. Write the prompts again.");

  const [round] = await db.insert(logoRounds).values({ jobId, roundNumber: 1, kind: "round1", status: "running", promptSet: set }).returning({ id: logoRounds.id });
  const rows = await insertConcepts(jobId, round.id, usable, models, null);
  await db.update(logoJobs).set({ stage: stageFor(1), roundsUsed: 1, updatedAt: new Date() }).where(eq(logoJobs.id, jobId));
  await addEvent(jobId, "round_started", { round: 1, concepts: rows.length });
  const brief = job.livingBrief as LivingBrief;
  void runPlans(jobId, round.id, brief, rows.map(r => ({ conceptId: r.id, model: r.model, prompt: r.prompt })));
  return round.id;
}

/** Rounds 2–5: Claude writes one prompt per model from the brief and the pick; each model builds on it. */
export async function startEditRound(jobId: string, basisConceptId: string): Promise<string> {
  const [job] = await db.select().from(logoJobs).where(eq(logoJobs.id, jobId));
  if (!job) throw new RoundError("That logo job doesn't exist.");
  if (job.stage === "approved") throw new RoundError("This logo is already approved.");
  if (await runningRound(jobId)) throw new RoundError("A round is still being made. Wait for it to finish.");
  let rounds = await db.select().from(logoRounds).where(eq(logoRounds.jobId, jobId)).orderBy(desc(logoRounds.roundNumber));
  // A round that stopped before Claude wrote its prompts has no concepts: it's replaced, not kept.
  if (rounds[0] && rounds[0].kind === "edit" && rounds[0].status === "stopped" && !rounds[0].promptSet) {
    const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(logoConcepts).where(eq(logoConcepts.roundId, rounds[0].id));
    if (count === 0) {
      await db.delete(logoRounds).where(eq(logoRounds.id, rounds[0].id));
      rounds = rounds.slice(1);
    }
  }
  const next = (rounds[0]?.roundNumber ?? 0) + 1;
  if (next < 2) throw new RoundError("Make round 1 first.");
  if (next > LAST_ROUND) throw new RoundError(`All ${LAST_ROUND} rounds have been used.`);
  if (!rounds[0].pickedConceptId) throw new RoundError(`Pick a favorite from round ${rounds[0].roundNumber} first.`);

  const [basis] = await db.select().from(logoConcepts).where(and(eq(logoConcepts.id, basisConceptId), eq(logoConcepts.jobId, jobId)));
  if (!basis || !basis.picked) throw new RoundError("A new round can only build on a concept that was picked.");
  const basisRound = rounds.find(r => r.id === basis.roundId);
  const pngKey = (basis.files as ConceptFiles)?.png;
  const pick = pngKey ? await getFile(pngKey) : null;
  if (!pick) throw new RoundError("The picked concept's picture is missing.");

  const models = editModels(await listLogoModels());
  if (!models.length) throw new RoundError("No model is switched on for rounds 2–5. Tick it on the Models page first.");

  const [round] = await db.insert(logoRounds).values({ jobId, roundNumber: next, kind: "edit", status: "running", basisConceptId: basis.id }).returning({ id: logoRounds.id });
  await db.update(logoJobs).set({ stage: stageFor(next), roundsUsed: next, updatedAt: new Date() }).where(eq(logoJobs.id, jobId));
  await addEvent(jobId, "round_started", { round: next, basedOn: { round: basisRound?.roundNumber, concept: basis.modelName, direction: basis.direction } });

  const brief = job.livingBrief as LivingBrief;
  const feedback: EditFeedback = {
    round: next, pickDirection: basis.direction, pickPrompt: basis.prompt,
    lockIn: (basisRound?.lockIn ?? undefined) as EditFeedback["lockIn"], comment: basisRound?.comment,
  };
  void (async () => {
    let set: PromptSet;
    try {
      const written = await paidCall({ jobId, modelId: null, modelName: `Claude prompt writer (${PROMPT_WRITER_MODEL})`, purpose: "prompt", estimate: PROMPT_WRITER_ESTIMATE }, async () => {
        const s = await writeEditPrompts(job.businessName, brief, models, pick, feedback);
        return { value: s, cost: s.cost };
      });
      set = written.value;
      await addCost(jobId, round.id, null, set.cost);
    } catch (e) {
      await addCost(jobId, round.id, null, (e as any).cost ?? 0);
      const message = e instanceof PromptWriterError || e instanceof RoundError ? e.message : "Writing the prompts failed.";
      if (!(e instanceof PromptWriterError || e instanceof RoundError)) console.error("[Logo Studio] edit prompts error:", e);
      await db.update(logoRounds).set({ status: "stopped", finishedAt: new Date() }).where(eq(logoRounds.id, round.id));
      await addEvent(jobId, "round_stopped", { round: next, reason: message });
      return;
    }
    await db.update(logoRounds).set({ promptSet: set }).where(eq(logoRounds.id, round.id));
    await addEvent(jobId, "prompts_written", set);
    const byId = new Map(models.map(m => [m.id, m]));
    const rows = await insertConcepts(jobId, round.id, set.prompts, byId, basis.id);
    const locked = brief.locked ?? {};
    const colors = questionnaireHexes(job.questionnaire as LogoQuestionnaire); // Seann, Dec 15: exact brand colors to Recraft in every round from 2 on
    await runPlans(jobId, round.id, brief, rows.map(r => {
      const plan: Plan = { conceptId: r.id, model: r.model, prompt: r.prompt };
      if (r.model.provider === "recraft" && !recraftCanEdit(r.model.modelId)) {
        plan.styleReference = pick;
        plan.styleMatch = locked.feel ? "precise" : "flexible";
        if (colors.length) plan.colors = colors;
      } else {
        plan.reference = pick;
      }
      return plan;
    }));
  })().catch(e => console.error("[Logo Studio] edit round error:", e));
  return round.id;
}

/** What the Final redraw can't start for yet, or null when it can (spec A3). */
export function redrawBlocker(stage: string, rounds: { roundNumber: number; kind: string; status: string; pickedConceptId: string | null }[]): string | null {
  if (stage === "approved") return "This logo is already approved.";
  if (rounds.some(r => r.status === "running")) return "A round is still being made. Wait for it to finish.";
  if (rounds.some(r => r.kind === "redraw")) return "The Final redraw has already been made for this job (one per job).";
  const last = rounds.reduce<typeof rounds[number] | undefined>((a, r) => (!a || r.roundNumber > a.roundNumber ? r : a), undefined);
  if (!last || last.roundNumber < LAST_ROUND) return `The Final redraw comes after round ${LAST_ROUND}.`;
  if (!last.pickedConceptId) return `Pick a favorite from round ${LAST_ROUND} first: the redraws are shown next to it.`;
  return null;
}

/** The Final redraw: Claude writes one prompt from the whole job; every model draws it fresh (no picture sent). */
export async function startRedraw(jobId: string): Promise<string> {
  const [job] = await db.select().from(logoJobs).where(eq(logoJobs.id, jobId));
  if (!job) throw new RoundError("That logo job doesn't exist.");
  let rounds = await db.select().from(logoRounds).where(eq(logoRounds.jobId, jobId)).orderBy(asc(logoRounds.roundNumber));
  // A redraw stopped (by a restart) before Claude wrote its prompt drew nothing: it doesn't use up the free redraw.
  const stale = rounds.find(r => r.kind === "redraw" && r.status === "stopped" && !r.promptSet);
  if (stale) {
    const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(logoConcepts).where(eq(logoConcepts.roundId, stale.id));
    if (count === 0) {
      await db.delete(logoRounds).where(eq(logoRounds.id, stale.id));
      rounds = rounds.filter(r => r.id !== stale.id);
    }
  }
  const blocker = redrawBlocker(job.stage, rounds);
  if (blocker) throw new RoundError(blocker);
  const models = redrawModels(await listLogoModels());
  if (!models.length) throw new RoundError("No model is switched on for rounds 2–5. Tick it on the Models page first.");

  const concepts = await db.select().from(logoConcepts).where(eq(logoConcepts.jobId, jobId));
  const byId = new Map(concepts.map(c => [c.id, c]));
  const current = byId.get(rounds[rounds.length - 1].pickedConceptId!);
  const pngKey = (current?.files as ConceptFiles)?.png;
  const pick = pngKey ? await getFile(pngKey) : null;
  if (!current || !pick) throw new RoundError("The current pick's picture is missing.");
  const history: RoundHistory[] = rounds.filter(r => r.pickedConceptId).map(r => {
    const c = byId.get(r.pickedConceptId!);
    const next = rounds.find(x => x.basisConceptId === r.pickedConceptId);
    return {
      round: r.roundNumber, pickModel: c?.modelName ?? "?", pickDirection: c?.direction ?? null,
      lockIn: r.lockIn as RoundHistory["lockIn"], comment: r.comment, claudeNote: (next?.promptSet as PromptSet | null)?.notes || null,
    };
  });

  const [round] = await db.insert(logoRounds).values({ jobId, roundNumber: REDRAW_ROUND, kind: "redraw", status: "running", basisConceptId: current.id }).returning({ id: logoRounds.id });
  await db.update(logoJobs).set({ stage: stageFor(REDRAW_ROUND), updatedAt: new Date() }).where(eq(logoJobs.id, jobId));
  await addEvent(jobId, "redraw_started", { models: models.map(m => m.name) });
  const brief = job.livingBrief as LivingBrief;
  void (async () => {
    let set: PromptSet;
    try {
      const written = await paidCall({ jobId, modelId: null, modelName: `Claude prompt writer (${PROMPT_WRITER_MODEL})`, purpose: "prompt", estimate: PROMPT_WRITER_ESTIMATE }, async () => {
        const s = await writeRedrawPrompt(job.businessName, brief, models, pick, history, REDRAW_ROUND);
        return { value: s, cost: s.cost };
      });
      set = written.value;
      await addCost(jobId, round.id, null, set.cost);
    } catch (e) {
      await addCost(jobId, round.id, null, (e as any).cost ?? 0);
      const message = e instanceof PromptWriterError || e instanceof RoundError ? e.message : "Writing the redraw prompt failed.";
      if (!(e instanceof PromptWriterError || e instanceof RoundError)) console.error("[Logo Studio] redraw prompt error:", e);
      // Nothing was drawn: remove the round so the one free redraw can be tried again.
      await db.delete(logoRounds).where(eq(logoRounds.id, round.id));
      await db.update(logoJobs).set({ stage: stageFor(LAST_ROUND), updatedAt: new Date() }).where(eq(logoJobs.id, jobId));
      await addEvent(jobId, "round_stopped", { round: "Final redraw", reason: message });
      return;
    }
    await db.update(logoRounds).set({ promptSet: set }).where(eq(logoRounds.id, round.id));
    await addEvent(jobId, "prompts_written", set);
    const rows = await insertConcepts(jobId, round.id, set.prompts, new Map(models.map(m => [m.id, m])), null);
    const colors = questionnaireHexes(job.questionnaire as LogoQuestionnaire);
    await runPlans(jobId, round.id, brief, rows.map(r => ({
      conceptId: r.id, model: r.model, prompt: r.prompt, maxAttempts: 1,
      ...(r.model.provider === "recraft" && colors.length ? { colors } : {}),
    })));
  })().catch(e => console.error("[Logo Studio] redraw error:", e));
  return round.id;
}

/** Makes again the concepts of a round that failed or were stopped (same prompts). Paid. */
export async function retryRound(jobId: string, roundId: string): Promise<number> {
  const [round] = await db.select().from(logoRounds).where(and(eq(logoRounds.id, roundId), eq(logoRounds.jobId, jobId)));
  if (!round) throw new RoundError("That round doesn't exist.");
  if (round.status === "running") throw new RoundError("This round is still being made.");
  const [job] = await db.select().from(logoJobs).where(eq(logoJobs.id, jobId));
  const concepts = (await db.select().from(logoConcepts).where(eq(logoConcepts.roundId, roundId)))
    .filter(c => c.status === "failed" || c.status === "stopped");
  if (!concepts.length) throw new RoundError(round.promptSet ? "Nothing in this round needs making again." : "This round stopped before its prompts were written. Make the round again instead.");
  const models = new Map((await listLogoModels()).map(m => [m.id, m]));
  let pick: ImageFile | null = null;
  const isRedraw = round.kind === "redraw";
  if (round.basisConceptId && !isRedraw) {
    const [basis] = await db.select().from(logoConcepts).where(eq(logoConcepts.id, round.basisConceptId));
    const key = (basis?.files as ConceptFiles)?.png;
    pick = key ? await getFile(key) : null;
  }
  const brief = job.livingBrief as LivingBrief;
  const colors = questionnaireHexes(job.questionnaire as LogoQuestionnaire);
  const plans: Plan[] = [];
  for (const c of concepts) {
    const m = c.modelId ? models.get(c.modelId) : undefined;
    if (!m || !m.active) continue;
    await db.update(logoConcepts).set({ status: "making", error: null }).where(eq(logoConcepts.id, c.id));
    const plan: Plan = { conceptId: c.id, model: m, prompt: c.prompt };
    if (isRedraw) {
      plan.maxAttempts = 1;
      if (m.provider === "recraft" && colors.length) plan.colors = colors;
    } else if (pick) {
      if (m.provider === "recraft" && !recraftCanEdit(m.modelId)) {
        plan.styleReference = pick; plan.styleMatch = brief.locked?.feel ? "precise" : "flexible";
        if (colors.length) plan.colors = colors;
      } else plan.reference = pick;
    }
    plans.push(plan);
  }
  if (!plans.length) throw new RoundError("The models for these concepts are switched off.");
  await db.update(logoRounds).set({ status: "running", finishedAt: null }).where(eq(logoRounds.id, roundId));
  await addEvent(jobId, "round_retry", { round: round.roundNumber, concepts: plans.length });
  void runPlans(jobId, roundId, brief, plans);
  return plans.length;
}

// ---------- Picks and the lock-in check ----------

/** Lock-in answers: from round 2 on, every item not yet locked needs Yes or Not yet. */
export function checkLockIn(roundNumber: number, locked: LivingBrief["locked"], lockIn: LockIn | undefined): string | null {
  if (roundNumber < 2) return null;
  for (const [k, name] of LOCK_ITEMS) {
    if (locked[k]) continue;
    const a = lockIn?.[k];
    if (!a || (a.answer !== "yes" && a.answer !== "not_yet")) return `Answer the lock-in check for ${name}.`;
  }
  return null;
}

/** The brief after a pick: Yes answers lock that item with Claude's description of the pick. */
export function briefAfterPick(brief: LivingBrief, opts: {
  round: number; modelName: string; direction: string | null; description: Partial<Record<LockItem, string>> | null; lockIn?: LockIn; comment?: string | null;
}): LivingBrief {
  const locked = { ...(brief.locked ?? {}) };
  const yes: string[] = [];
  const notYet: string[] = [];
  for (const [k, name] of LOCK_ITEMS) {
    const a = opts.lockIn?.[k];
    if (!a || locked[k]) continue;
    if (a.answer === "yes") {
      locked[k] = opts.description?.[k] || `as in the round ${opts.round} pick`;
      yes.push(name);
    } else {
      notYet.push(a.whatsOff ? `${name} (what's off: ${a.whatsOff})` : name);
    }
  }
  const parts = [`Picked ${opts.modelName}${opts.direction ? `: ${opts.direction.replace(/[.\s]+$/, "")}` : ""}.`];
  if (yes.length) parts.push(`Locked: ${yes.join(", ")}.`);
  if (notYet.length) parts.push(`Not yet: ${notYet.join("; ")}.`);
  if (opts.comment) parts.push(`Comment: "${opts.comment}"`);
  return { ...brief, locked, history: [...(brief.history ?? []), { at: new Date().toISOString(), round: opts.round, what: parts.join(" ") }] };
}

export async function pickConcept(jobId: string, roundId: string, conceptId: string, lockIn: LockIn | undefined, comment: string | null) {
  const [job] = await db.select().from(logoJobs).where(eq(logoJobs.id, jobId));
  const [round] = await db.select().from(logoRounds).where(and(eq(logoRounds.id, roundId), eq(logoRounds.jobId, jobId)));
  if (!job || !round) throw new RoundError("That round doesn't exist.");
  if (round.status === "running") throw new RoundError("This round is still being made.");
  if (round.pickedConceptId) throw new RoundError("A favorite was already picked in this round.");
  const [later] = await db.select({ id: logoRounds.id }).from(logoRounds).where(and(eq(logoRounds.jobId, jobId), sql`${logoRounds.roundNumber} > ${round.roundNumber}`));
  if (later) throw new RoundError("A later round already exists.");
  const [concept] = await db.select().from(logoConcepts).where(and(eq(logoConcepts.id, conceptId), eq(logoConcepts.roundId, roundId)));
  if (!concept || concept.status !== "ready" || concept.hidden) throw new RoundError("Only a finished concept that is shown can be picked.");
  const brief = job.livingBrief as LivingBrief;
  const isRedraw = round.kind === "redraw"; // choosing a redraw needs no lock-in check (it goes on to the final touch)
  if (!isRedraw) {
    const problem = checkLockIn(round.roundNumber, brief.locked ?? {}, lockIn);
    if (problem) throw new RoundError(problem);
  }

  const next = briefAfterPick(brief, {
    round: round.roundNumber, modelName: concept.modelName, direction: concept.direction,
    description: concept.description as Partial<Record<LockItem, string>> | null, lockIn: round.roundNumber >= 2 && !isRedraw ? lockIn : undefined, comment,
  });
  await db.update(logoConcepts).set({ picked: true }).where(eq(logoConcepts.id, conceptId));
  await db.update(logoRounds).set({ pickedConceptId: conceptId, lockIn: round.roundNumber >= 2 && !isRedraw ? (lockIn ?? null) : null, comment: comment || null }).where(eq(logoRounds.id, roundId));
  await db.update(logoJobs).set({ livingBrief: next, lockedItems: next.locked, updatedAt: new Date() }).where(eq(logoJobs.id, jobId));
  await addEvent(jobId, "picked", { round: round.roundNumber, concept: concept.modelName, direction: concept.direction, lockIn, comment });
  const allLocked = LOCK_ITEMS.every(([k]) => next.locked[k]);
  return { allLocked };
}

/** "Yes, that's it": the picked concept becomes the final logo (the file pack is build step 6). */
export async function approveConcept(jobId: string, conceptId: string) {
  const [concept] = await db.select().from(logoConcepts).where(and(eq(logoConcepts.id, conceptId), eq(logoConcepts.jobId, jobId)));
  if (!concept || !concept.picked) throw new RoundError("Only a picked concept can be approved.");
  if (await runningRound(jobId)) throw new RoundError("A round is still being made.");
  await db.update(logoJobs).set({ stage: "approved", updatedAt: new Date() }).where(eq(logoJobs.id, jobId));
  await addEvent(jobId, "approved", { concept: concept.modelName, direction: concept.direction, conceptId });
}

/** After a restart (a deploy), rounds that were being made can't finish: mark them stopped. */
export async function stopUnfinishedRounds() {
  const stoppedConcepts = await db.update(logoConcepts).set({ status: "stopped", error: "Stopped by a CRM restart before it finished. Use \"Make the unfinished ones again\"." })
    .where(eq(logoConcepts.status, "making")).returning({ id: logoConcepts.id });
  const stoppedRounds = await db.update(logoRounds).set({ status: "stopped", finishedAt: new Date() })
    .where(eq(logoRounds.status, "running")).returning({ id: logoRounds.id, jobId: logoRounds.jobId, n: logoRounds.roundNumber });
  for (const r of stoppedRounds) await addEvent(r.jobId, "round_stopped", { round: r.n, reason: "CRM restarted" });
  if (stoppedConcepts.length || stoppedRounds.length) console.log(`[Logo Studio] Marked ${stoppedRounds.length} round(s) and ${stoppedConcepts.length} concept(s) stopped after a restart.`);
}

export async function roundsForJob(jobId: string) {
  const rounds = await db.select().from(logoRounds).where(eq(logoRounds.jobId, jobId)).orderBy(asc(logoRounds.roundNumber));
  const concepts = await db.select().from(logoConcepts).where(eq(logoConcepts.jobId, jobId)).orderBy(asc(logoConcepts.createdAt));
  return rounds.map(r => ({
    ...r,
    cost: Number(r.cost),
    concepts: concepts.filter(c => c.roundId === r.id).map(c => ({ ...c, cost: Number(c.cost) })),
  }));
}

export { RoundError };
