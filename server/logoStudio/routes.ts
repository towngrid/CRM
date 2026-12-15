// Logo Studio step 1 (docs/LOGO-STUDIO-STEP1-PLAN.md): the Models list, settings, the free key
// check and "Test this model". Admins only, and nothing answers unless ENABLE_LOGO_STUDIO is "on".
import type { Express, RequestHandler } from "express";
import { asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import { logoModels, logoSettings, logoSpend, type LogoModelRow } from "@shared/schema";
import {
  DEFAULT_DAILY_CAP, DEFAULT_LOGO_MODELS, LOGO_PROVIDERS, LOGO_PROVIDER_KEY_VARS, LOGO_REFERENCE_MAX_BYTES,
  LOGO_TEST_PROMPT_MAX, RECRAFT_VECTORIZE_PRICE, capAllows, capMessage, logoModelListSchema, logoSettingsSchema,
  logoStudioSwitchOn, type LogoModel, type LogoModelInput, type LogoSettings,
} from "@shared/logoStudio";
import { PROVIDERS, ProviderError, providerKey, recraftVectorize, type ImageFile } from "./providers";
import { fromBase64, sniffMime } from "./providers/http";
import { registerLogoJobRoutes } from "./jobs";

const CALL_TIMEOUT_MS = 180_000;

export function isLogoStudioEnabled(): boolean {
  return logoStudioSwitchOn(process.env.ENABLE_LOGO_STUDIO);
}

function toModel(row: LogoModelRow): LogoModel {
  return {
    id: row.id,
    name: row.name,
    provider: row.provider as LogoModel["provider"],
    modelId: row.modelId,
    pricePerImage: Number(row.pricePerImage),
    active: row.active,
    roundTypes: Array.isArray(row.roundTypes) ? row.roundTypes as LogoModel["roundTypes"] : [],
    output: row.output as LogoModel["output"],
    settings: (row.settings ?? {}) as LogoModel["settings"],
    sortOrder: row.sortOrder,
  };
}

function toRow(m: LogoModelInput, sortOrder: number) {
  return {
    name: m.name.trim(),
    provider: m.provider,
    modelId: m.modelId.trim(),
    pricePerImage: m.pricePerImage.toFixed(4),
    active: m.active,
    roundTypes: m.roundTypes,
    output: m.output,
    settings: m.settings,
    sortOrder,
    updatedAt: new Date(),
  };
}

/** Fills the Models list with the starting models the first time it's opened. */
async function seedModelsIfEmpty(): Promise<void> {
  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(logoModels);
  if (count > 0) return;
  await db.insert(logoModels).values(DEFAULT_LOGO_MODELS.map((m, i) => toRow(m, i)));
  console.log(`[Logo Studio] Added the ${DEFAULT_LOGO_MODELS.length} starting image models.`);
}

export async function listLogoModels(): Promise<LogoModel[]> {
  await seedModelsIfEmpty();
  const rows = await db.select().from(logoModels).orderBy(asc(logoModels.sortOrder));
  return rows.map(toModel);
}

export async function getLogoSettings(): Promise<LogoSettings> {
  await db.insert(logoSettings).values({ id: "global", dailyCap: DEFAULT_DAILY_CAP.toFixed(2) }).onConflictDoNothing();
  const [row] = await db.select().from(logoSettings).where(eq(logoSettings.id, "global"));
  return { dailyCap: Number(row.dailyCap), autoRefundUnhappy: row.autoRefundUnhappy, freeRounds: row.freeRounds };
}

/**
 * Dollars spent (or held for a call still running) since midnight New York time. Railway's
 * database clock is UTC, and `at` is stored without a time zone, so midnight is converted.
 */
export async function spentToday(): Promise<number> {
  const [{ total }] = await db.select({ total: sql<string>`coalesce(sum(${logoSpend.cost}), 0)` })
    .from(logoSpend)
    .where(sql`${logoSpend.at} >= ((date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York') at time zone 'UTC')`);
  return Number(total);
}

export type SpendHold = { id: string };

/**
 * Holds `estimate` against today's cap before a paid call, so two clicks at once can't both
 * slip under it. The row is then updated with the real cost, or zeroed if the call failed
 * before the provider charged anything we know of.
 */
export async function holdSpend(opts: { modelId: string | null; modelName: string; purpose: string; estimate: number; jobId?: string | null }): Promise<SpendHold | string> {
  return db.transaction(async (tx) => {
    // One Logo Studio spend check at a time (released at the end of this transaction).
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('logo_spend_cap'))`);
    const settings = await getLogoSettings();
    const [{ total }] = await tx.select({ total: sql<string>`coalesce(sum(${logoSpend.cost}), 0)` })
      .from(logoSpend)
      .where(sql`${logoSpend.at} >= ((date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York') at time zone 'UTC')`);
    const spent = Number(total);
    if (!capAllows(spent, opts.estimate, settings.dailyCap)) return capMessage(spent, opts.estimate, settings.dailyCap);
    const [row] = await tx.insert(logoSpend).values({
      modelId: opts.modelId, modelName: opts.modelName, purpose: opts.purpose, jobId: opts.jobId ?? null,
      cost: opts.estimate.toFixed(4), ok: false, error: "running",
    }).returning({ id: logoSpend.id });
    return { id: row.id };
  });
}

export async function settleSpend(hold: SpendHold, outcome: { cost: number; seconds: number; ok: boolean; error?: string }) {
  await db.update(logoSpend).set({
    cost: outcome.cost.toFixed(4), seconds: outcome.seconds, ok: outcome.ok, error: outcome.error ?? null,
  }).where(eq(logoSpend.id, hold.id));
}

function decodeReference(value: unknown): ImageFile | undefined | string {
  if (value == null || value === "") return undefined;
  if (typeof value !== "string") return "The reference picture wasn't readable.";
  let file: ImageFile;
  try { file = fromBase64(value); } catch { return "The reference picture wasn't readable."; }
  if (file.bytes.length > LOGO_REFERENCE_MAX_BYTES) return "The reference picture is over 8 MB. Use a smaller one.";
  file.mime = sniffMime(file.bytes, "");
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.mime)) return "The reference picture must be PNG, JPEG or WEBP.";
  return file;
}

function picturePayload(file: ImageFile) {
  return { mime: file.mime, base64: file.bytes.toString("base64"), bytes: file.bytes.length };
}

const testSchema = z.object({
  prompt: z.string().trim().min(5, "Type a prompt of at least a few words").max(LOGO_TEST_PROMPT_MAX),
  reference: z.string().optional().nullable(),
  wantSvg: z.boolean().optional(),
});

export function registerLogoStudioRoutes(app: Express, isAdmin: RequestHandler) {
  // Lets the menu know whether to show Logo Studio. Says nothing else when the switch is off.
  app.get("/api/logo-studio/status", isAdmin, (_req, res) => {
    if (!isLogoStudioEnabled()) return res.json({ enabled: false });
    res.json({
      enabled: true,
      keys: LOGO_PROVIDERS.map(p => ({ provider: p, variable: LOGO_PROVIDER_KEY_VARS[p], set: !!providerKey(p) })),
    });
  });

  const requireOn: RequestHandler = (_req, res, next) => {
    if (!isLogoStudioEnabled()) return res.status(404).json({ message: "Logo Studio is off (ENABLE_LOGO_STUDIO is not \"on\")." });
    next();
  };
  registerLogoJobRoutes(app, isAdmin, requireOn);

  app.get("/api/logo-studio/models", isAdmin, requireOn, async (_req, res) => {
    try {
      res.json(await listLogoModels());
    } catch (error) {
      console.error("[Logo Studio] models list error:", error);
      res.status(500).json({ message: "Could not load the models" });
    }
  });

  // Replaces the whole list in the order given; rows keep their ids when the client sends them,
  // so spend records stay linked.
  app.put("/api/logo-studio/models", isAdmin, requireOn, async (req, res) => {
    const list = Array.isArray(req.body?.models) ? req.body.models : null;
    const parsed = logoModelListSchema.safeParse(list?.map((m: any) => { const { id: _id, sortOrder: _s, ...rest } = m ?? {}; return rest; }));
    if (!list || !parsed.success) {
      return res.status(400).json({ message: parsed.success ? "Invalid model list" : parsed.error.errors[0]?.message || "Invalid model list" });
    }
    try {
      const existing = new Set((await db.select({ id: logoModels.id }).from(logoModels)).map(r => r.id));
      await db.transaction(async (tx) => {
        const keep: string[] = [];
        for (let i = 0; i < parsed.data.length; i++) {
          const id = typeof list[i]?.id === "string" && existing.has(list[i].id) ? list[i].id as string : null;
          if (id) {
            await tx.update(logoModels).set(toRow(parsed.data[i], i)).where(eq(logoModels.id, id));
            keep.push(id);
          } else {
            const [row] = await tx.insert(logoModels).values(toRow(parsed.data[i], i)).returning({ id: logoModels.id });
            keep.push(row.id);
          }
        }
        for (const id of Array.from(existing)) {
          if (!keep.includes(id)) await tx.delete(logoModels).where(eq(logoModels.id, id));
        }
      });
      res.json(await listLogoModels());
    } catch (error) {
      console.error("[Logo Studio] models save error:", error);
      res.status(500).json({ message: "Could not save the models" });
    }
  });

  app.get("/api/logo-studio/settings", isAdmin, requireOn, async (_req, res) => {
    try {
      res.json({ ...(await getLogoSettings()), spentToday: await spentToday() });
    } catch (error) {
      console.error("[Logo Studio] settings error:", error);
      res.status(500).json({ message: "Could not load the settings" });
    }
  });

  app.put("/api/logo-studio/settings", isAdmin, requireOn, async (req, res) => {
    const parsed = logoSettingsSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid settings" });
    try {
      await getLogoSettings();
      await db.update(logoSettings).set({
        dailyCap: parsed.data.dailyCap.toFixed(2),
        autoRefundUnhappy: parsed.data.autoRefundUnhappy,
        freeRounds: parsed.data.freeRounds,
        updatedAt: new Date(),
      }).where(eq(logoSettings.id, "global"));
      res.json({ ...(await getLogoSettings()), spentToday: await spentToday() });
    } catch (error) {
      console.error("[Logo Studio] settings save error:", error);
      res.status(500).json({ message: "Could not save the settings" });
    }
  });

  // "Test this model": one paid picture, shown on screen, not saved to any job.
  app.post("/api/logo-studio/models/:id/test", isAdmin, requireOn, async (req, res) => {
    const parsed = testSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid test" });
    const reference = decodeReference(parsed.data.reference);
    if (typeof reference === "string") return res.status(400).json({ message: reference });

    const [row] = await db.select().from(logoModels).where(eq(logoModels.id, req.params.id));
    if (!row) return res.status(404).json({ message: "That model isn't on the list any more." });
    const model = toModel(row);
    const key = providerKey(model.provider);
    if (!key) return res.status(400).json({ message: `The Railway variable ${LOGO_PROVIDER_KEY_VARS[model.provider]} isn't set on the crm service.` });

    const hold = await holdSpend({ modelId: model.id, modelName: model.name, purpose: "test", estimate: model.pricePerImage });
    if (typeof hold === "string") return res.status(429).json({ message: hold });

    const started = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CALL_TIMEOUT_MS);
    try {
      const result = await PROVIDERS[model.provider]({
        model, prompt: parsed.data.prompt, reference, wantSvg: parsed.data.wantSvg ?? model.output === "svg", signal: controller.signal,
      }, key);
      const seconds = (Date.now() - started) / 1000;
      await settleSpend(hold, { cost: result.cost, seconds, ok: true });
      res.json({
        picture: picturePayload(result.file),
        modelName: result.modelName, cost: result.cost, costSource: result.costSource,
        seconds, notes: result.notes, edit: !!reference,
      });
    } catch (error) {
      const seconds = (Date.now() - started) / 1000;
      const message = controller.signal.aborted ? `No answer after ${CALL_TIMEOUT_MS / 1000} seconds; stopped waiting.`
        : error instanceof ProviderError ? error.message : "The call failed before the provider answered.";
      if (!(error instanceof ProviderError)) console.error("[Logo Studio] test error:", error);
      // A refused call is not billed; a timeout might have been, so it keeps the estimate.
      await settleSpend(hold, { cost: controller.signal.aborted ? model.pricePerImage : 0, seconds, ok: false, error: message });
      res.status(502).json({ message });
    } finally {
      clearTimeout(timer);
    }
  });

  // Turns a test picture into SVG with Recraft Vectorize ($0.01), to check the edit → SVG path.
  app.post("/api/logo-studio/vectorize-test", isAdmin, requireOn, async (req, res) => {
    const picture = decodeReference(req.body?.picture);
    if (picture === undefined) return res.status(400).json({ message: "No picture to vectorize." });
    if (typeof picture === "string") return res.status(400).json({ message: picture });
    const key = providerKey("recraft");
    if (!key) return res.status(400).json({ message: `The Railway variable ${LOGO_PROVIDER_KEY_VARS.recraft} isn't set on the crm service.` });

    const hold = await holdSpend({ modelId: null, modelName: "Recraft Vectorize", purpose: "vectorize", estimate: RECRAFT_VECTORIZE_PRICE });
    if (typeof hold === "string") return res.status(429).json({ message: hold });
    const started = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CALL_TIMEOUT_MS);
    try {
      const result = await recraftVectorize(picture, key, controller.signal);
      const seconds = (Date.now() - started) / 1000;
      await settleSpend(hold, { cost: result.cost, seconds, ok: true });
      res.json({ picture: picturePayload(result.file), modelName: "Recraft Vectorize", cost: result.cost, costSource: result.costSource, seconds, notes: result.notes });
    } catch (error) {
      const seconds = (Date.now() - started) / 1000;
      const message = controller.signal.aborted ? `No answer after ${CALL_TIMEOUT_MS / 1000} seconds; stopped waiting.`
        : error instanceof ProviderError ? error.message : "The call failed before Recraft answered.";
      if (!(error instanceof ProviderError)) console.error("[Logo Studio] vectorize error:", error);
      await settleSpend(hold, { cost: controller.signal.aborted ? RECRAFT_VECTORIZE_PRICE : 0, seconds, ok: false, error: message });
      res.status(502).json({ message });
    } finally {
      clearTimeout(timer);
    }
  });

  // The last 20 paid calls, newest first, for the Models page.
  app.get("/api/logo-studio/spend", isAdmin, requireOn, async (_req, res) => {
    try {
      const rows = await db.select().from(logoSpend).orderBy(sql`${logoSpend.at} desc`).limit(20);
      res.json(rows.map(r => ({ at: r.at, modelName: r.modelName, purpose: r.purpose, cost: Number(r.cost), seconds: r.seconds, ok: r.ok, error: r.error })));
    } catch (error) {
      console.error("[Logo Studio] spend list error:", error);
      res.status(500).json({ message: "Could not load spending" });
    }
  });
}
