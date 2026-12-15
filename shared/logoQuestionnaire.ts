// Logo Studio step 2: the questionnaire (spec A2) and Claude's living brief (spec A3).
// The CRM screen comes first; the public Logo Maker (step 7) reuses these same questions and rules.
import { z } from "zod";
import { DEFAULT_INDUSTRIES, OTHER_GROUP } from "./industries";

export const YOU_PICK = "you_pick";

/** Industry choices: the CRM's starting industry types, then "Other" (typed). */
export const LOGO_INDUSTRIES: string[] = DEFAULT_INDUSTRIES.filter(r => r.group !== OTHER_GROUP).map(r => r.type);

export const LOGO_CUSTOMERS = [
  ["families", "Families"], ["homeowners", "Homeowners"], ["pet_owners", "Pet owners"], ["businesses", "Businesses"],
  ["young_professionals", "Young professionals"], ["seniors", "Seniors"], ["everyone", "Everyone"],
] as const;

export const LOGO_TYPES = [
  ["wordmark", "Wordmark", "Just the name, in a distinctive font."],
  ["icon_name", "Icon + name", "A small picture next to or above the name."],
  ["symbol", "Standalone symbol", "A picture that works on its own, without the name."],
  ["lettermark", "Lettermark", "The business's initials, designed as a mark."],
  ["badge", "Badge / emblem", "The name inside a shape, like a seal or patch."],
  ["mascot", "Mascot", "A friendly character that stands for the business."],
] as const;

export const LOGO_FEEL_WORDS = [
  "friendly", "trustworthy", "bold", "premium", "fun", "calm", "fast", "local", "classic", "modern", "caring", "tough",
] as const;

export const LOGO_ADVENTURE = [
  ["safe", "Play it safe"], ["balanced", "Balanced"], ["stand_out", "Stand out"],
] as const;

/** Swatches for "pick up to 3" and "colors to avoid". */
export const LOGO_COLORS = [
  ["navy", "Navy", "#1F3A5F"], ["blue", "Bright blue", "#2D7FF9"], ["teal", "Teal", "#14837B"],
  ["forest_green", "Forest green", "#2E6B3F"], ["lime", "Lime green", "#7CC242"], ["red", "Red", "#D63A2F"],
  ["orange", "Orange", "#F08A24"], ["yellow", "Sunny yellow", "#F5C518"], ["pink", "Pink", "#E86A9A"],
  ["purple", "Purple", "#6B4FA3"], ["brown", "Warm brown", "#8B5A2B"], ["cream", "Cream", "#F3E9D2"],
  ["gray", "Gray", "#7A7F87"], ["black", "Black", "#1B1B1B"],
] as const;

export const LOGO_LETTERING = [
  ["clean_sans", "Clean sans"], ["rounded", "Rounded / friendly"], ["bold", "Bold / strong"],
  ["serif", "Classic serif"], ["slab", "Slab (sturdy)"], ["script", "Script / handwritten"], ["hand_lettered", "Hand-lettered"],
] as const;

export const LOGO_CASE = [["upper", "UPPERCASE"], ["lower", "lowercase"], ["mixed", "Mixed Case"]] as const;
export const LOGO_SHAPES = [["soft", "Soft and rounded"], ["sharp", "Sharp and angular"], ["no_preference", "No preference"]] as const;
export const LOGO_DETAIL = [["simple", "Simple"], ["detailed", "More detailed"]] as const;

export const LOGO_USES = [
  ["website", "Website"], ["social", "Social profile picture"], ["cards", "Business cards"], ["sign", "Storefront sign"],
  ["vehicle", "Vehicle"], ["embroidery", "Shirts / embroidery"], ["packaging", "Packaging"], ["flyers", "Flyers"],
] as const;

type Keys<T extends readonly (readonly [string, ...string[]])[]> = T[number][0];
const keys = <T extends readonly (readonly [string, ...string[]])[]>(list: T) => list.map(x => x[0]) as unknown as [Keys<T>, ...Keys<T>[]];
const withYouPick = <T extends readonly (readonly [string, ...string[]])[]>(list: T) =>
  z.enum([...keys(list), YOU_PICK] as unknown as [string, ...string[]]);

const text = (max: number) => z.string().trim().max(max);
const optionalText = (max: number) => text(max).optional().transform(v => (v ? v : undefined));

export const logoQuestionnaireSchema = z.object({
  // 1. About the business
  businessName: text(80).min(1, "Type the business name exactly as it should appear"),
  industry: text(80).optional(),          // one of LOGO_INDUSTRIES, or typed under "Other"
  customers: z.array(z.enum(keys(LOGO_CUSTOMERS))).max(2, "Pick up to 2 kinds of customers").default([]),
  // 2. Concept and structure
  logoType: withYouPick(LOGO_TYPES).default(YOU_PICK),
  tagline: optionalText(80),              // empty = "No, just the name"
  keepIdea: optionalText(120),
  // 3. Personality
  feelWords: z.array(z.enum(LOGO_FEEL_WORDS)).max(3, "Pick 3 words at most").default([]),
  adventure: withYouPick(LOGO_ADVENTURE).default("balanced"),
  // 4. Visual guardrails
  colors: z.array(z.enum(keys(LOGO_COLORS))).max(3, "Pick up to 3 colors").default([]), // empty = you pick
  colorsAvoid: z.array(z.enum(keys(LOGO_COLORS))).default([]),
  lettering: withYouPick(LOGO_LETTERING).default(YOU_PICK),
  letterCase: withYouPick(LOGO_CASE).default(YOU_PICK),
  shapes: withYouPick(LOGO_SHAPES).default(YOU_PICK),
  detail: withYouPick(LOGO_DETAIL).default(YOU_PICK),
  avoid: optionalText(300),
  // 5. Real-world use
  uses: z.array(z.enum(keys(LOGO_USES))).default([]),
  // 6. Optional extras
  competitors: z.array(text(120)).max(3).default([]).transform(list => list.filter(Boolean)),
  references: z.array(z.object({
    link: text(500).regex(/^https?:\/\/\S+$/i, "A reference link starts with http:// or https://"),
    likes: z.enum(["like", "dislike"]),
    note: optionalText(200),
  })).max(3).default([]),
}).superRefine((q, ctx) => {
  const both = q.colors.filter(c => q.colorsAvoid.includes(c));
  if (both.length) ctx.addIssue({ code: "custom", path: ["colorsAvoid"], message: "A color can't be both wanted and avoided" });
});

export type LogoQuestionnaire = z.infer<typeof logoQuestionnaireSchema>;

// ---------- The living brief ----------

/** What the lock-in check asks about after every pick from round 2 on (spec A3). */
export const LOCK_ITEMS = [
  ["colors", "Colors"], ["lettering", "Lettering"], ["icon", "Icon / symbol"], ["layout", "Layout"], ["feel", "Feel"],
] as const;
export type LockItem = Keys<typeof LOCK_ITEMS>;

export type LivingBrief = {
  version: 1;
  /** One line per topic, in plain words, built from the answers (no AI). */
  facts: { topic: string; text: string }[];
  /** What the customer has confirmed is right; filled in from round 2 (build step 3). */
  locked: Partial<Record<LockItem, string>>;
  /** Every pick, lock-in answer and comment so far, newest last (build step 3). */
  history: { at: string; round: number; what: string }[];
  /** Seann's own notes for client and prospect jobs (spec B3). */
  seannNotes?: string;
};

const label = (list: readonly (readonly [string, string, ...string[]])[], key: string) => list.find(x => x[0] === key)?.[1] ?? key;
const pickOrDefault = (list: readonly (readonly [string, string, ...string[]])[], key: string, youPick: string) =>
  key === YOU_PICK ? youPick : label(list, key);

/** The brief at the start of a job: the questionnaire answers turned into plain facts. */
export function briefFromQuestionnaire(q: LogoQuestionnaire, previous?: LivingBrief): LivingBrief {
  const facts: { topic: string; text: string }[] = [];
  const add = (topic: string, value: string | undefined | null) => { if (value) facts.push({ topic, text: value }); };
  const colorText = (k: string) => { const c = LOGO_COLORS.find(x => x[0] === k); return c ? `${c[1]} (${c[2]})` : k; };

  add("Business name", `"${q.businessName}" — spelled exactly like this`);
  add("Industry", q.industry);
  add("Customers", q.customers.length ? q.customers.map(c => label(LOGO_CUSTOMERS, c)).join(", ") : undefined);
  const type = LOGO_TYPES.find(t => t[0] === q.logoType);
  add("Logo type", type ? `${type[1]}: ${type[2]}` : "Not sure; choose what suits the business");
  add("Tagline", q.tagline ? `"${q.tagline}" (also make a version without it for small sizes)` : "None, just the name");
  add("Never lose", q.keepIdea);
  add("Feel at a glance", q.feelWords.length ? q.feelWords.join(", ") : undefined);
  add("How adventurous", pickOrDefault(LOGO_ADVENTURE, q.adventure, "Balanced"));
  add("Colors", q.colors.length ? q.colors.map(colorText).join(", ") : "Not sure; choose colors that suit the business");
  add("Colors to avoid", q.colorsAvoid.length ? q.colorsAvoid.map(colorText).join(", ") : undefined);
  add("Lettering", [pickOrDefault(LOGO_LETTERING, q.lettering, "Not sure"), q.letterCase === YOU_PICK ? null : label(LOGO_CASE, q.letterCase)].filter(Boolean).join(", "));
  add("Shapes", [pickOrDefault(LOGO_SHAPES, q.shapes, "No preference"), q.detail === YOU_PICK ? null : label(LOGO_DETAIL, q.detail)].filter(Boolean).join(", "));
  add("Avoid", q.avoid);
  if (q.uses.length) {
    const hard = q.uses.filter(u => u === "embroidery" || u === "vehicle");
    add("Where it'll be used", q.uses.map(u => label(LOGO_USES, u)).join(", ") +
      (hard.length ? ". Because of embroidery or vehicle use: few colors and bold, simple shapes." : ""));
  }
  add("Competitors (look different from them, never copy)", q.competitors.length ? q.competitors.join("; ") : undefined);
  for (const r of q.references) {
    add(r.likes === "like" ? "A logo they like (for taste only, never copy)" : "A logo they dislike", `${r.link}${r.note ? `: ${r.note}` : ""}`);
  }

  return {
    version: 1,
    facts,
    locked: previous?.locked ?? {},
    history: previous?.history ?? [],
    seannNotes: previous?.seannNotes,
  };
}

/** The brief as plain text, for Claude's prompt writer and the "Copy file for Claude" button. */
export function briefAsText(brief: LivingBrief): string {
  const lines = brief.facts.map(f => `- ${f.topic}: ${f.text}`);
  const locked = LOCK_ITEMS.filter(([k]) => brief.locked[k]).map(([k, name]) => `- ${name}: ${brief.locked[k]}`);
  const open = LOCK_ITEMS.filter(([k]) => !brief.locked[k]).map(([, name]) => name);
  return [
    "ANSWERS",
    ...lines,
    "",
    "LOCKED (keep exactly the same)",
    ...(locked.length ? locked : ["- nothing yet"]),
    "",
    `STILL OPEN: ${open.join(", ") || "nothing"}`,
    ...(brief.history.length ? ["", "HISTORY", ...brief.history.map(h => `- Round ${h.round}: ${h.what}`)] : []),
    ...(brief.seannNotes ? ["", `NOTES FROM SEANN: ${brief.seannNotes}`] : []),
  ].join("\n");
}
