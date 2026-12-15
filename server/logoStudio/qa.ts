// Spec B5: Claude checks every concept before it's shown. Name spelled exactly, locked items kept,
// readable small, works in one color, nothing from the avoid list, no lookalike of a known brand.
// It also describes the concept (colors, lettering, icon, layout, feel), which is what gets locked
// when the customer says "Yes" in the lock-in check.
import { z } from "zod";
import { LOCK_ITEMS, briefAsText, type LivingBrief, type LockItem } from "@shared/logoQuestionnaire";
import { claudeJson } from "./claudeJson";
import { oneColor, toPng } from "./files";
import type { ImageFile } from "./providers";

/** Held against the daily cap for one check; the real cost replaces it. */
export const QA_ESTIMATE = 0.05;

const SYSTEM = `You are the quality check for TownGrid's Logo Studio. You look at one AI-made logo concept for a small local business and check it against the customer's brief before the customer sees it.

You get four pictures of the same concept: 1) full size, 2) at 64 pixels, 3) at 32 pixels, 4) a one-color (black on white) version.

Be strict about facts and fair about taste:
- Name: read every letter. It must say the business name exactly (same words, same spelling; capital letters may follow the design). Any extra words or stray letters other than the brief's tagline count as wrong.
- Avoid list: the colors to avoid and anything under "Avoid" in the brief must not appear.
- Locked items: anything under LOCKED must still match. If nothing is locked, say so.
- Readable at 64 px: at that size the logo should still be recognisable and the main word readable.
- At 32 px: only judge whether the icon or the first letters still read; a full name is often too small there, which is normal.
- One color: the black-on-white version should still look like the same logo (no detail lost that the logo depends on).
- Lookalike: say yes only if it closely resembles a well-known brand's logo or uses a famous name or character.
Also describe the concept in short plain phrases (each under 15 words): its colors (with hex if you can judge them), its lettering, its icon or symbol, its layout and its feel. These descriptions are what the customer locks in, so be concrete.`;

const outputSchema = {
  type: "object",
  properties: {
    name_seen: { type: "string", description: "Every word and letter you can read in the logo, exactly as written" },
    name_exact: { type: "boolean" },
    avoid_ok: { type: "boolean" },
    locked_kept: { type: "boolean", description: "True when every locked item still matches, or nothing is locked" },
    readable_64: { type: "boolean" },
    readable_32: { type: "boolean" },
    one_color_ok: { type: "boolean" },
    lookalike: { type: "boolean" },
    problems: { type: "array", items: { type: "string" }, description: "Each problem in one short sentence; empty if none" },
    description: {
      type: "object",
      properties: {
        colors: { type: "string" }, lettering: { type: "string" }, icon: { type: "string" }, layout: { type: "string" }, feel: { type: "string" },
      },
      required: ["colors", "lettering", "icon", "layout", "feel"],
      additionalProperties: false,
    },
  },
  required: ["name_seen", "name_exact", "avoid_ok", "locked_kept", "readable_64", "readable_32", "one_color_ok", "lookalike", "problems", "description"],
  additionalProperties: false,
} as const;

const answerSchema = z.object({
  name_seen: z.string(),
  name_exact: z.boolean(),
  avoid_ok: z.boolean(),
  locked_kept: z.boolean(),
  readable_64: z.boolean(),
  readable_32: z.boolean(),
  one_color_ok: z.boolean(),
  lookalike: z.boolean(),
  problems: z.array(z.string()),
  description: z.object({ colors: z.string(), lettering: z.string(), icon: z.string(), layout: z.string(), feel: z.string() }),
});
export type QaAnswer = z.infer<typeof answerSchema>;

export type QaResult = {
  pass: boolean;
  /** The checks that failed (these cause a remake). */
  failed: string[];
  /** Shown to Seann but not a reason to remake. */
  warnings: string[];
  nameSeen: string;
  problems: string[];
  cost: number;
  seconds: number;
};

export const QA_CHECK_LABELS = {
  name_exact: "Name not spelled exactly right",
  avoid_ok: "Uses something from the avoid list",
  locked_kept: "Changed something that was locked",
  readable_64: "Not readable at 64 px",
  one_color_ok: "Doesn't work in one color",
  lookalike: "Looks like a known brand",
} as const;

/**
 * Which checks fail the concept. 32 px is only a warning: for an icon + name logo the full name is
 * rarely readable that small, and the spec's favicon uses the icon alone.
 */
export function qaVerdict(a: QaAnswer): { pass: boolean; failed: string[]; warnings: string[] } {
  const failed: string[] = [];
  if (!a.name_exact) failed.push(QA_CHECK_LABELS.name_exact);
  if (!a.avoid_ok) failed.push(QA_CHECK_LABELS.avoid_ok);
  if (!a.locked_kept) failed.push(QA_CHECK_LABELS.locked_kept);
  if (!a.readable_64) failed.push(QA_CHECK_LABELS.readable_64);
  if (!a.one_color_ok) failed.push(QA_CHECK_LABELS.one_color_ok);
  if (a.lookalike) failed.push(QA_CHECK_LABELS.lookalike);
  const warnings = a.readable_32 ? [] : ["Hard to read at 32 px (normal for a full name; the icon alone is used that small)"];
  return { pass: failed.length === 0, failed, warnings };
}

export async function runQa(png1024: ImageFile, brief: LivingBrief): Promise<{ result: QaResult; description: Record<LockItem, string> }> {
  const [small64, small32, mono] = await Promise.all([toPng(png1024, 64), toPng(png1024, 32), oneColor(png1024)]);
  const { value, cost, seconds } = await claudeJson({
    system: SYSTEM,
    content: [
      `THE BRIEF\n${briefAsText(brief)}`,
      "1) Full size:", png1024,
      "2) At 64 pixels:", small64,
      "3) At 32 pixels:", small32,
      "4) One color:", mono,
      "Check this concept.",
    ],
    schema: outputSchema,
    check: answerSchema,
    effort: "medium",
    what: "the QA check",
  });
  const verdict = qaVerdict(value);
  const description = Object.fromEntries(LOCK_ITEMS.map(([k]) => [k, value.description[k]])) as Record<LockItem, string>;
  return {
    result: { ...verdict, nameSeen: value.name_seen, problems: value.problems, cost, seconds },
    description,
  };
}
