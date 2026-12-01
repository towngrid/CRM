// Step 6a: the never-email list, unsubscribe links, and outreach settings.
import { createHmac, timingSafeEqual } from "node:crypto";
import { and, asc, eq, inArray, like, or, sql } from "drizzle-orm";
import { db } from "../db";
import { emailSequences, emailSuppressions, outreachSettings, users } from "@shared/schema";
import { OUTREACH_STRATEGY, OUTREACH_TRACKS, PLACEHOLDER, startingStep } from "@shared/outreach";
import { EARLIER_GET_SEEN_BODIES } from "@shared/outreachEmails";

export type SuppressionReason = "unsubscribed" | "replied_stop" | "bounced" | "added_by_hand";

export const REASON_LABELS: Record<SuppressionReason, string> = {
  unsubscribed: "Unsubscribed (link)",
  replied_stop: "Replied STOP",
  bounced: "Bounced",
  added_by_hand: "Added by you",
};

const norm = (email: string) => email.trim().toLowerCase();

export async function isSuppressed(email: string | null | undefined): Promise<boolean> {
  if (!email) return false;
  // Addresses are unique on the list, so at most one row comes back.
  const [row] = await db.select({ id: emailSuppressions.id }).from(emailSuppressions).where(eq(emailSuppressions.email, norm(email)));
  return !!row;
}

/** Adds an address to the never-email list (a second reason for the same address is ignored). */
export async function suppress(email: string, reason: SuppressionReason, opts: { contactId?: string | null; note?: string | null } = {}): Promise<void> {
  await db.insert(emailSuppressions)
    .values({ email: norm(email), reason, contactId: opts.contactId ?? null, note: opts.note ?? null })
    .onConflictDoNothing({ target: emailSuppressions.email });
}

export async function listSuppressions() {
  return db.select().from(emailSuppressions).orderBy(asc(emailSuppressions.createdAt));
}

/** Only addresses Seann added by hand can be taken off; unsubscribes, STOPs and bounces are permanent. */
export async function removeHandAdded(id: string): Promise<boolean> {
  const rows = await db.delete(emailSuppressions)
    .where(sql`${emailSuppressions.id} = ${id} and ${emailSuppressions.reason} = 'added_by_hand'`).returning();
  return rows.length > 0;
}

// ── Unsubscribe links: /u/<token>, signed so they can't be guessed or forged ──
function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("SESSION_SECRET is not set.");
  return `unsubscribe:${s}`;
}

export function unsubscribeToken(email: string): string {
  const e = Buffer.from(norm(email)).toString("base64url");
  const sig = createHmac("sha256", secret()).update(e).digest("base64url").slice(0, 22);
  return `${e}.${sig}`;
}

export function emailFromToken(token: string): string | null {
  const [e, sig] = token.split(".");
  if (!e || !sig) return null;
  const expected = createHmac("sha256", secret()).update(e).digest("base64url").slice(0, 22);
  const a = Buffer.from(sig), b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try { return Buffer.from(e, "base64url").toString("utf8"); } catch { return null; }
}

export function unsubscribeUrl(email: string, appUrl: string): string {
  return `${appUrl.replace(/\/+$/, "")}/u/${unsubscribeToken(email)}`;
}

// ── Settings (one row) ──────────────────────────────────────────────────────
export interface OutreachSettings {
  rampStartDate: string | null;
  paused: boolean;
  pausedReason: string | null;
  mailingAddress: string | null;
  dailyCapMax: number;
}

export async function getOutreachSettings(): Promise<OutreachSettings> {
  const [row] = await db.select().from(outreachSettings).where(eq(outreachSettings.key, "global"));
  return {
    rampStartDate: row?.rampStartDate ?? null,
    paused: row?.paused ?? false,
    pausedReason: row?.pausedReason ?? null,
    mailingAddress: row?.mailingAddress ?? null,
    dailyCapMax: row?.dailyCapMax ?? 30,
  };
}

export async function saveOutreachSettings(patch: Partial<OutreachSettings>): Promise<OutreachSettings> {
  const current = await getOutreachSettings();
  const next = { ...current, ...patch };
  await db.insert(outreachSettings).values({ key: "global", ...next, updatedAt: new Date() })
    .onConflictDoUpdate({ target: outreachSettings.key, set: { ...next, updatedAt: new Date() } });
  return next;
}

// ── Placeholder emails 1-5 for the Get Seen and Ordering tracks ──────────────
// Seann writes the real wording; anything still containing [[WRITE THIS]] can never be sent.

export async function seedTownGridSequences(): Promise<number> {
  const admins = await db.select({ id: users.id }).from(users).where(eq(users.role, "admin"));
  let added = 0;
  for (const admin of admins) {
    for (const track of OUTREACH_TRACKS) {
      for (let n = 1; n <= 5; n++) {
        const step = startingStep(track.value, n);
        const rows = await db.insert(emailSequences).values({
          userId: admin.id, strategy: OUTREACH_STRATEGY, sequenceTrack: track.value, sequenceNumber: n,
          subject: step.subject, body: step.body, daysAfterNoReply: step.daysAfterNoReply, isActive: "true",
        }).onConflictDoNothing().returning({ id: emailSequences.id });
        added += rows.length;
      }
    }
  }
  if (added) console.log(`[Outreach] Added ${added} starting emails for the Get Seen and Ordering tracks.`);

  // Dec 1: the approved Get Seen wording replaces the Get Seen emails that still hold placeholder
  // text or exactly an earlier approved version. Emails Seann has edited are never overwritten.
  let filled = 0;
  for (let n = 1; n <= 5; n++) {
    const step = startingStep("get_seen", n);
    const earlier = (EARLIER_GET_SEEN_BODIES[n] ?? []).filter(b => b !== step.body);
    const rows = await db.update(emailSequences)
      .set({ subject: step.subject, body: step.body, daysAfterNoReply: step.daysAfterNoReply, updatedAt: new Date() })
      .where(and(
        eq(emailSequences.strategy, OUTREACH_STRATEGY), eq(emailSequences.sequenceTrack, "get_seen"),
        eq(emailSequences.sequenceNumber, n),
        earlier.length
          ? or(like(emailSequences.body, `%${PLACEHOLDER}%`), inArray(emailSequences.body, earlier))
          : like(emailSequences.body, `%${PLACEHOLDER}%`),
      )).returning({ id: emailSequences.id });
    filled += rows.length;
  }
  if (filled) console.log(`[Outreach] Put the approved Get Seen wording into ${filled} email(s).`);
  return added + filled;
}
