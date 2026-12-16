// Logo Studio step 2: Claude writes one clean, focused prompt per concept from the living brief
// (spec A3). Round 1 = 2 concepts from each model that makes round 1 designs. No pictures are made
// here; rounds (build step 3) send these prompts to the image models.
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { briefAsText, type LivingBrief } from "@shared/logoQuestionnaire";
import { LOGO_PROVIDER_LABELS, type LogoModel } from "@shared/logoStudio";
import { claudeCostUsd } from "../claudeCost";
import { ClaudeStepError, claudeJson } from "./claudeJson";

export const PROMPT_WRITER_MODEL = "claude-opus-5-5";
/** Held against the daily cap while Claude writes; the real cost replaces it. */
export const PROMPT_WRITER_ESTIMATE = 0.15;
export const ROUND1_CONCEPTS_PER_MODEL = 2;

/** Longest prompt each image service takes well (Recraft prompts work best short). */
const PROMPT_MAX: Record<LogoModel["provider"], number> = { openai: 1500, google: 1500, recraft: 900 };

const MODEL_NOTES: Record<LogoModel["provider"], string> = {
  openai: "GPT-Image: renders text well. Describe the layout precisely (where the name sits relative to any icon), the lettering style, and the exact colors.",
  google: "Nano Banana (Gemini image): renders text well. Keep one subject, centered, with the exact name in quotes and the colors by name and hex.",
  recraft: "Recraft vector model: returns an SVG. Keep the prompt short and concrete: subject, layout, lettering style, flat vector style, colors by name. Few colors, clean simple shapes.",
};

const SYSTEM = `You write prompts for AI image models that design logos for small local businesses (TownGrid's Logo Studio).

You get the customer's living brief. For each image model listed, write the number of prompts asked for. Each prompt must:
- Spell the business name exactly as given, in double quotes, and say it must be spelled exactly that way.
- Ask for a flat logo design on a plain white background: no mockups, no photos, no 3D, no gradients unless the brief asks, no extra words other than the name (and the tagline, if the brief has one).
- Follow the brief: logo type, feel, colors (and colors to avoid), lettering, shapes, things to avoid, and where it will be used.
- Never ask the model to copy or look like another brand, a competitor or a reference logo. Competitors and references only tell you what to steer away from or the general taste.
- Be one clean, focused instruction, not a list of everything in the brief. Image models get worse with long, stacked instructions.
- Stay under the length limit given for that model.

The prompts for the same model must take clearly different directions (for example icon-led vs lettering-led, or two different icon ideas), so the customer sees real variety across all the concepts. Where the brief says "not sure", choose what suits the business and say so in the direction.

For each prompt also write a short direction in plain English for Seann (one sentence, under 20 words), e.g. "Rounded lettering with a happy dog's head on the left".`;

const outputSchema = {
  type: "object",
  properties: {
    concepts: {
      type: "array",
      items: {
        type: "object",
        properties: {
          model_number: { type: "integer", description: "The number of the image model, as listed" },
          direction: { type: "string" },
          prompt: { type: "string" },
        },
        required: ["model_number", "direction", "prompt"],
        additionalProperties: false,
      },
    },
    notes: { type: "string", description: "One or two sentences for Seann: anything in the brief that was unclear or contradictory, or empty" },
  },
  required: ["concepts", "notes"],
  additionalProperties: false,
} as const;

const answerSchema = z.object({
  concepts: z.array(z.object({ model_number: z.number().int(), direction: z.string().trim().min(1), prompt: z.string().trim().min(20) })),
  notes: z.string().trim(),
});

export type WrittenPrompt = { modelId: string; modelName: string; provider: LogoModel["provider"]; direction: string; prompt: string };
export type PromptSet = {
  round: number;
  at: string;
  claudeModel: string;
  cost: number;
  seconds: number;
  prompts: WrittenPrompt[];
  notes: string;
};

export class PromptWriterError extends Error {}

/** The models that make round 1 designs: active and ticked for Round 1. */
export function round1Models(models: LogoModel[]): LogoModel[] {
  return models.filter(m => m.active && m.roundTypes.includes("round1"));
}

export async function writeRound1Prompts(businessName: string, brief: LivingBrief, models: LogoModel[]): Promise<PromptSet> {
  if (!models.length) throw new PromptWriterError("No model is switched on for Round 1. Tick Round 1 on at least one model first.");
  if (!process.env.ANTHROPIC_API_KEY?.trim()) throw new PromptWriterError("The Railway variable ANTHROPIC_API_KEY isn't set on the crm service.");

  const modelList = models.map((m, i) =>
    `${i + 1}. ${m.name} (${LOGO_PROVIDER_LABELS[m.provider]}): ${ROUND1_CONCEPTS_PER_MODEL} prompts, each under ${PROMPT_MAX[m.provider]} characters. ${MODEL_NOTES[m.provider]}`,
  ).join("\n");
  const user = `LIVING BRIEF\n${briefAsText(brief)}\n\nIMAGE MODELS FOR ROUND 1 (new designs)\n${modelList}\n\nWrite ${ROUND1_CONCEPTS_PER_MODEL * models.length} prompts in all.`;

  const started = Date.now();
  const client = new Anthropic();
  let response: any;
  try {
    response = await client.beta.messages.create({
      model: PROMPT_WRITER_MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: { type: "json_schema", schema: outputSchema } },
      system: SYSTEM,
      messages: [{ role: "user", content: user }],
    } as any);
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) throw new PromptWriterError("Anthropic refused the key in ANTHROPIC_API_KEY.");
    if (error instanceof Anthropic.RateLimitError) throw new PromptWriterError("Anthropic is busy (rate limit). Try again in a minute; nothing was charged.");
    if (error instanceof Anthropic.APIError) throw new PromptWriterError(`Anthropic answered with an error (${error.status}). Nothing was charged.`);
    throw error;
  }
  const seconds = (Date.now() - started) / 1000;
  const cost = claudeCostUsd(response.model, response.usage);

  if (response.stop_reason === "refusal") throw Object.assign(new PromptWriterError("Claude declined to write these prompts."), { cost });
  if (response.stop_reason === "max_tokens") throw Object.assign(new PromptWriterError("Claude's answer was cut off before it finished."), { cost });
  const textOut = (response.content as any[]).filter(b => b.type === "text").map(b => b.text).join("");
  let parsed: z.infer<typeof answerSchema>;
  try {
    parsed = answerSchema.parse(JSON.parse(textOut));
  } catch {
    throw Object.assign(new PromptWriterError("Claude's answer wasn't in the expected shape."), { cost });
  }

  const prompts: WrittenPrompt[] = [];
  models.forEach((m, i) => {
    const mine = parsed.concepts.filter(c => c.model_number === i + 1).slice(0, ROUND1_CONCEPTS_PER_MODEL);
    for (const c of mine) {
      prompts.push({ modelId: m.id, modelName: m.name, provider: m.provider, direction: c.direction, prompt: withExactName(c.prompt, businessName, PROMPT_MAX[m.provider]) });
    }
  });
  const short = models.filter(m => prompts.filter(p => p.modelId === m.id).length < ROUND1_CONCEPTS_PER_MODEL);
  if (short.length) throw Object.assign(new PromptWriterError(`Claude wrote too few prompts for ${short.map(m => m.name).join(", ")}.`), { cost });

  return { round: 1, at: new Date().toISOString(), claudeModel: response.model, cost, seconds, prompts, notes: parsed.notes };
}

/** Every prompt must carry the name exactly; if Claude's doesn't, the spelling rule is added at the end. */
export function withExactName(prompt: string, businessName: string, max: number): string {
  const rule = ` The name must be spelled exactly: "${businessName}".`;
  if (prompt.includes(businessName)) return prompt.slice(0, max);
  return prompt.slice(0, Math.max(0, max - rule.length)).trimEnd() + rule;
}

// ---------- Rounds 2–5: one prompt per model, built on the customer's pick (spec A3) ----------

const EDIT_MODE_NOTES: Record<LogoModel["provider"], string> = {
  openai: "This prompt is sent together with the picked logo as the picture to EDIT. Say what to keep exactly and what to change; don't describe the whole logo again from scratch.",
  google: "This prompt is sent together with the picked logo as the picture to EDIT. Say what to keep exactly and what to change; don't describe the whole logo again from scratch.",
  recraft: "This model can't edit a picture: it gets the picked logo only as a STYLE reference and draws a new SVG. So describe the whole logo (layout, icon, lettering, colors) as it should now look, including the changes.",
};

const EDIT_SYSTEM = `You write prompts for AI image models in TownGrid's Logo Studio. The customer has picked a logo concept (the picture attached) and given feedback. Write one prompt per image model for the next round, built on that pick.

Rules:
- Everything LOCKED in the brief must stay exactly the same. Work only on what is still open and on the customer's feedback.
- Spell the business name exactly as given, in double quotes, and say it must be spelled exactly that way.
- Flat logo on a plain white background: no mockups, no photos, no 3D, no extra words.
- Never copy another brand or a reference logo.
- One clean, focused instruction per prompt, under the length limit given.
- The prompts for different models may try slightly different answers to the feedback, so the customer has a real choice, but all must stay close to the pick.
- For each prompt also write a short direction for Seann (one sentence, under 20 words) saying what changes.`;

const editOutputSchema = outputSchema;

export type EditFeedback = {
  round: number;
  pickDirection: string | null;
  pickPrompt: string;
  /** Lock-in answers given with this pick: "yes" or "not_yet", and what's off. */
  lockIn?: Partial<Record<string, { answer: "yes" | "not_yet"; whatsOff?: string }>>;
  comment?: string | null;
};

export function editModels(models: LogoModel[]): LogoModel[] {
  return models.filter(m => m.active && m.roundTypes.includes("edit") && !m.modelId.includes("flash"));
}

export async function writeEditPrompts(
  businessName: string, brief: LivingBrief, models: LogoModel[], pick: { bytes: Buffer; mime: string }, feedback: EditFeedback,
): Promise<PromptSet> {
  if (!models.length) throw new PromptWriterError("No model is switched on for rounds 2–5. Tick it on the Models page first.");
  const modelList = models.map((m, i) =>
    `${i + 1}. ${m.name} (${LOGO_PROVIDER_LABELS[m.provider]}): 1 prompt, under ${PROMPT_MAX[m.provider]} characters. ${EDIT_MODE_NOTES[m.provider]}`,
  ).join("\n");
  const lockLines = Object.entries(feedback.lockIn ?? {}).map(([k, v]) =>
    `- ${k}: ${v?.answer === "yes" ? "Yes, keep it" : `Not yet${v?.whatsOff ? ` (what's off: ${v.whatsOff})` : ""}`}`);
  const text = [
    `LIVING BRIEF\n${briefAsText(brief)}`,
    `THE PICK (attached), from round ${feedback.round - 1}: ${feedback.pickDirection ?? ""}\nIts prompt was: ${feedback.pickPrompt}`,
    lockLines.length ? `LOCK-IN CHECK ON THE PICK\n${lockLines.join("\n")}` : "No lock-in answers yet (that check starts after the round 2 pick).",
    feedback.comment ? `CUSTOMER'S COMMENT: ${feedback.comment}` : "No comment from the customer.",
    `IMAGE MODELS FOR ROUND ${feedback.round}\n${modelList}\n\nWrite ${models.length} prompts in all, one per model.`,
  ].join("\n\n");
  let out;
  try {
    out = await claudeJson({
      system: EDIT_SYSTEM,
      content: [text, pick],
      schema: editOutputSchema as unknown as Record<string, unknown>,
      check: answerSchema,
      effort: "medium",
      maxTokens: 16000,
      what: "writing the prompts",
    });
  } catch (error) {
    if (error instanceof ClaudeStepError) throw Object.assign(new PromptWriterError(error.message), { cost: error.cost });
    throw error;
  }
  const prompts: WrittenPrompt[] = [];
  models.forEach((m, i) => {
    const c = out.value.concepts.find(x => x.model_number === i + 1);
    if (c) prompts.push({ modelId: m.id, modelName: m.name, provider: m.provider, direction: c.direction, prompt: withExactName(c.prompt, businessName, PROMPT_MAX[m.provider]) });
  });
  const missing = models.filter(m => !prompts.some(p => p.modelId === m.id));
  if (missing.length) throw Object.assign(new PromptWriterError(`Claude wrote no prompt for ${missing.map(m => m.name).join(", ")}.`), { cost: out.cost });
  return { round: feedback.round, at: new Date().toISOString(), claudeModel: out.model, cost: out.cost, seconds: out.seconds, prompts, notes: out.value.notes };
}

// ---------- Final redraw (spec A3, added Dec 15): one fresh full-history prompt ----------

/** The longest prompt the redraw sends: it goes to every model, so Recraft's (shortest) limit applies. */
export const REDRAW_PROMPT_MAX = PROMPT_MAX.recraft;

const REDRAW_SYSTEM = `You write the Final redraw prompt in TownGrid's Logo Studio. The customer has been through every round and isn't sure yet. You get the whole job: the brief, everything locked, every pick, every lock-in answer and comment, Claude's notes from each round, and the current pick (attached).

Write ONE prompt that each image model will draw FRESH (no picture is sent to them), so it must describe the whole logo as the customer now wants it:
- Everything locked stays exactly as locked; everything the customer asked for in their comments and "what's off" answers is included.
- Say plainly what the models kept getting wrong and make sure the prompt prevents it (e.g. a color that kept drifting, a detail that kept getting lost).
- Spell the business name exactly as given, in double quotes, and say it must be spelled exactly that way.
- Flat logo on a plain white background: no mockups, no photos, no 3D, no extra words.
- Never copy another brand or a reference logo.
- One clean, focused description, under the length limit given. Concrete: layout, icon, lettering, colors by name and hex.

Also write a short direction for Seann (one sentence, under 20 words), and in kept_going_wrong one or two plain sentences on what went wrong across the rounds (or empty).`;

const redrawOutputSchema = {
  type: "object",
  properties: {
    direction: { type: "string" },
    prompt: { type: "string" },
    kept_going_wrong: { type: "string" },
  },
  required: ["direction", "prompt", "kept_going_wrong"],
  additionalProperties: false,
} as const;

const redrawAnswerSchema = z.object({ direction: z.string().trim().min(1), prompt: z.string().trim().min(20), kept_going_wrong: z.string().trim() });

export type RoundHistory = {
  round: number;
  pickDirection: string | null;
  pickModel: string;
  lockIn?: Partial<Record<string, { answer: "yes" | "not_yet"; whatsOff?: string }>> | null;
  comment?: string | null;
  claudeNote?: string | null;
};

export function redrawHistoryText(history: RoundHistory[]): string {
  return history.map(h => {
    const lines = [`Round ${h.round}: picked ${h.pickModel}${h.pickDirection ? ` (${h.pickDirection.replace(/[.\s]+$/, "")})` : ""}.`];
    const lock = Object.entries(h.lockIn ?? {}).map(([k, v]) => `${k}: ${v?.answer === "yes" ? "yes" : `not yet${v?.whatsOff ? ` (what's off: ${v.whatsOff})` : ""}`}`);
    if (lock.length) lines.push(`  Lock-in check: ${lock.join("; ")}.`);
    if (h.comment) lines.push(`  Comment: "${h.comment}"`);
    if (h.claudeNote) lines.push(`  Claude's note when writing the next prompts: ${h.claudeNote}`);
    return lines.join("\n");
  }).join("\n");
}

export async function writeRedrawPrompt(
  businessName: string, brief: LivingBrief, models: LogoModel[], pick: { bytes: Buffer; mime: string }, history: RoundHistory[], round: number,
): Promise<PromptSet> {
  if (!models.length) throw new PromptWriterError("No model is switched on for the Final redraw.");
  const text = [
    `LIVING BRIEF\n${briefAsText(brief)}`,
    `EVERY ROUND\n${redrawHistoryText(history)}`,
    `THE CURRENT PICK is attached (round ${history[history.length - 1]?.round ?? "?"}).`,
    `The prompt goes to: ${models.map(m => m.name).join(", ")}. Keep it under ${REDRAW_PROMPT_MAX} characters.`,
  ].join("\n\n");
  let out;
  try {
    out = await claudeJson({
      system: REDRAW_SYSTEM,
      content: [text, pick],
      schema: redrawOutputSchema as unknown as Record<string, unknown>,
      check: redrawAnswerSchema,
      effort: "medium",
      maxTokens: 16000,
      what: "writing the redraw prompt",
    });
  } catch (error) {
    if (error instanceof ClaudeStepError) throw Object.assign(new PromptWriterError(error.message), { cost: error.cost });
    throw error;
  }
  const prompt = withExactName(out.value.prompt, businessName, REDRAW_PROMPT_MAX);
  return {
    round, at: new Date().toISOString(), claudeModel: out.model, cost: out.cost, seconds: out.seconds,
    prompts: models.map(m => ({ modelId: m.id, modelName: m.name, provider: m.provider, direction: out.value.direction, prompt })),
    notes: out.value.kept_going_wrong ? `What kept going wrong: ${out.value.kept_going_wrong}` : "",
  };
}

/**
 * The Final redraw's models: the rounds 2-5 models, with Recraft drawn by V4.1 Pro Vector
 * (recraftv4_1_pro_vector) when that row is switched on (spec A3).
 */
export function redrawModels(models: LogoModel[]): LogoModel[] {
  const edit = editModels(models);
  const pro = models.find(m => m.active && m.provider === "recraft" && m.modelId === "recraftv4_1_pro_vector");
  if (!pro) return edit;
  const out = edit.filter(m => m.provider !== "recraft");
  return edit.some(m => m.provider === "recraft") ? [...out, pro] : out;
}
