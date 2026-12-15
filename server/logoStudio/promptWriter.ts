// Logo Studio step 2: Claude writes one clean, focused prompt per concept from the living brief
// (spec A3). Round 1 = 2 concepts from each model that makes round 1 designs. No pictures are made
// here; rounds (build step 3) send these prompts to the image models.
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { briefAsText, type LivingBrief } from "@shared/logoQuestionnaire";
import { LOGO_PROVIDER_LABELS, type LogoModel } from "@shared/logoStudio";
import { claudeCostUsd } from "../claudeCost";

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
