// Logo Studio: shared rules (docs/LOGO-STUDIO-SPEC.md). Step 1: the Models list, the switch,
// the daily spending cap and the "test this model" sample.
import { z } from "zod";

export const LOGO_PROVIDERS = ["openai", "google", "recraft"] as const;
export type LogoProvider = typeof LOGO_PROVIDERS[number];
export const LOGO_PROVIDER_LABELS: Record<LogoProvider, string> = {
  openai: "OpenAI",
  google: "Google",
  recraft: "Recraft",
};
/** The Railway variable each provider's key lives in (crm service). Never the value. */
export const LOGO_PROVIDER_KEY_VARS: Record<LogoProvider, string> = {
  openai: "OPENAI_API_KEY",
  google: "GEMINI_API_KEY",
  recraft: "RECRAFT_API_KEY",
};

export const LOGO_ROUND_TYPES = ["round1", "edit", "final_touch"] as const;
export type LogoRoundType = typeof LOGO_ROUND_TYPES[number];
export const LOGO_ROUND_TYPE_LABELS: Record<LogoRoundType, string> = {
  round1: "Round 1 (new designs)",
  edit: "Rounds 2–5 (changes to a pick)",
  final_touch: "Final touch (colors)",
};

export const LOGO_OUTPUTS = ["svg", "png", "png_vectorize"] as const;
export type LogoOutput = typeof LOGO_OUTPUTS[number];
/** How each output choice reads on the Models page. */
export const LOGO_OUTPUT_LABELS: Record<LogoOutput, string> = {
  svg: "SVG",
  png: "PNG only",
  png_vectorize: "PNG, then SVG with Recraft Vectorize",
};

export type LogoModelSettings = {
  size?: string;          // OpenAI / Recraft, e.g. 1024x1024
  quality?: string;       // OpenAI: low, medium, high, auto
  aspectRatio?: string;   // Google, e.g. 1:1
  imageSize?: string;     // Google, e.g. 2K
  strength?: number;      // Recraft image-to-image, 0-1 (0 = keep almost the same)
  svgModel?: string;      // OpenAI: the model that writes the SVG (svg.model). Empty = PNG instead.
  svgEffort?: string;     // OpenAI: svg.reasoning.effort
};

/** Recraft vector models take only these shapes, not pixel sizes (Recraft appendix, Dec 12, 2026). */
export const RECRAFT_RATIOS = ["1:1", "2:1", "1:2", "3:2", "2:3", "4:3", "3:4", "5:4", "4:5", "6:10", "14:10", "10:14", "16:9", "9:16"] as const;

/** "1024x1024" → "1:1" when that shape is one Recraft takes; ratios pass through; else undefined. */
export function recraftRatio(size: string | undefined): string | undefined {
  if (!size) return undefined;
  if ((RECRAFT_RATIOS as readonly string[]).includes(size)) return size;
  const m = /^(\d+)x(\d+)$/.exec(size);
  if (!m) return undefined;
  const [w, h] = [Number(m[1]), Number(m[2])];
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  const g = gcd(w, h);
  const ratio = `${w / g}:${h / g}`;
  return (RECRAFT_RATIOS as readonly string[]).includes(ratio) ? ratio : undefined;
}

export type LogoModel = {
  id: string;
  name: string;
  provider: LogoProvider;
  modelId: string;
  pricePerImage: number;
  active: boolean;
  roundTypes: LogoRoundType[];
  output: LogoOutput;
  settings: LogoModelSettings;
  sortOrder: number;
};

export type LogoModelInput = Omit<LogoModel, "id" | "sortOrder">;

/**
 * Starting list (checked Dec 12, 2026 against each provider's docs). OpenAI bills by tokens and
 * publishes no per-picture price for 2.6, so its prices are estimates: Seann edits them after
 * the first tests show the real cost.
 */
export const DEFAULT_LOGO_MODELS: LogoModelInput[] = [
  {
    name: "GPT-Image 2.6 Flare", provider: "openai", modelId: "gpt-image-2.6-flare",
    pricePerImage: 0.06, active: true, roundTypes: ["round1", "edit", "final_touch"], output: "png_vectorize",
    settings: { size: "1024x1024", quality: "medium" },
  },
  {
    name: "Nano Banana 3", provider: "google", modelId: "gemini-nano-banana-3",
    pricePerImage: 0.0504, active: true, roundTypes: ["round1", "edit", "final_touch"], output: "png_vectorize",
    settings: { aspectRatio: "1:1" },
  },
  {
    name: "Recraft V4.1 Vector", provider: "recraft", modelId: "recraftv4_1_vector",
    pricePerImage: 0.08, active: true, roundTypes: ["round1", "edit", "final_touch"], output: "svg",
    settings: { size: "1:1", strength: 0.5 },
  },
  {
    // Spec B6: finer detail at $0.30, for the final touch and Design Sessions only.
    name: "Recraft V4.1 Pro Vector", provider: "recraft", modelId: "recraftv4_1_pro_vector",
    pricePerImage: 0.3, active: true, roundTypes: ["final_touch"], output: "svg",
    settings: { size: "1:1" },
  },
  {
    // Spec B6: PNG only, no image-to-image, so round 1 only; off until the bake-off shows it's as good.
    name: "Recraft V4.1 Flash V2 (round 1 only)", provider: "recraft", modelId: "recraftv4_1_flash_v2",
    pricePerImage: 0.007, active: false, roundTypes: ["round1"], output: "png_vectorize",
    settings: { size: "1:1" },
  },
  {
    name: "GPT-Image 2.6 Sunburst (spare)", provider: "openai", modelId: "gpt-image-2.6-sunburst",
    pricePerImage: 0.1, active: false, roundTypes: ["round1", "edit", "final_touch"], output: "png_vectorize",
    settings: { size: "1024x1024", quality: "medium" },
  },
];

/** Recraft Vectorize (PNG → SVG), standard version, per Recraft's pricing page Dec 12, 2026. */
export const RECRAFT_VECTORIZE_PRICE = 0.01;
export const DEFAULT_DAILY_CAP = 10;

export const SAMPLE_TEST_PROMPT =
  "A simple, modern logo for \"Fernbrook Dog Grooming\", a friendly local dog groomer. " +
  "Icon of a happy dog's head next to the name. Two colors: forest green and warm cream. " +
  "Clean rounded lettering, flat design, no gradients, plain white background. " +
  "The name must be spelled exactly: Fernbrook Dog Grooming.";

const settingsSchema = z.object({
  size: z.string().trim().regex(/^(auto|\d{3,4}x\d{3,4}|\d{1,2}:\d{1,2})$/, "Size looks like 1024x1024 or 1:1").optional(),
  svgModel: z.string().trim().max(80).regex(/^[A-Za-z0-9._:\-]*$/, "SVG writer model: letters, numbers, dots and dashes only").optional(),
  svgEffort: z.enum(["none", "minimal", "low", "medium", "high", "xhigh", "max"]).optional(),
  quality: z.enum(["low", "medium", "high", "xhigh", "max", "auto"]).optional(),
  aspectRatio: z.string().trim().regex(/^\d{1,2}:\d{1,2}$/, "Aspect ratio looks like 1:1").optional(),
  imageSize: z.enum(["1K", "2K", "4K", "8K"]).optional(),
  strength: z.number().min(0).max(1).optional(),
}).strict();

export const logoModelInputSchema = z.object({
  name: z.string().trim().min(1, "Every model needs a name").max(80),
  provider: z.enum(LOGO_PROVIDERS),
  modelId: z.string().trim().min(1, "Every model needs the provider's model id").max(80)
    .regex(/^[A-Za-z0-9._:\-]+$/, "Model ids use letters, numbers, dots, dashes and underscores only"),
  pricePerImage: z.number().nonnegative().max(5, "Price per picture over $5 looks wrong"),
  active: z.boolean(),
  roundTypes: z.array(z.enum(LOGO_ROUND_TYPES)).max(3).transform(list => Array.from(new Set(list))),
  output: z.enum(LOGO_OUTPUTS),
  settings: settingsSchema,
});
export const logoModelListSchema = z.array(logoModelInputSchema)
  .max(30)
  .superRefine((list, ctx) => {
    const seen = new Set<string>();
    list.forEach((m, i) => {
      const key = `${m.provider}:${m.modelId}`;
      if (seen.has(key)) ctx.addIssue({ code: "custom", path: [i, "modelId"], message: `${m.modelId} is listed twice` });
      seen.add(key);
    });
  });

export const logoSettingsSchema = z.object({
  dailyCap: z.number().min(0).max(500, "A daily cap over $500 looks wrong"),
  autoRefundUnhappy: z.boolean(),
  freeRounds: z.number().int().min(1).max(5),
});
export type LogoSettings = z.infer<typeof logoSettingsSchema>;

export const LOGO_TEST_PROMPT_MAX = 2000;
/** Reference pictures for edit tests: PNG/JPEG/WEBP, base64, up to about 8 MB. */
export const LOGO_REFERENCE_MAX_BYTES = 8 * 1024 * 1024;

/** ENABLE_LOGO_STUDIO is on only when it is exactly "on" (same rule as the CRM's other switches). */
export function logoStudioSwitchOn(value: string | undefined): boolean {
  return (value ?? "").trim().toLowerCase() === "on";
}

/** Can one more call of `cost` fit under the cap, given what was spent (or reserved) today? */
export function capAllows(spentToday: number, cost: number, cap: number): boolean {
  return spentToday + cost <= cap + 1e-9;
}

export function capMessage(spentToday: number, cost: number, cap: number): string {
  return `Today's Logo Studio spending cap is $${cap.toFixed(2)}. Spent so far today: $${spentToday.toFixed(2)}; ` +
    `this test would cost about $${cost.toFixed(2)}. Raise the cap in Logo Studio → Settings, or try again tomorrow.`;
}

export function formatCost(dollars: number): string {
  return dollars < 0.1 ? `$${dollars.toFixed(3)}` : `$${dollars.toFixed(2)}`;
}
