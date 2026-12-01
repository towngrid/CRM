// TownGrid cold email rules (LEAD-FINDER-SPEC Step 6, part 6a). Pure code shared by the
// server, the screens and the tests. Sending itself stays off until ENABLE_OUTREACH_SENDING is "on"
// (after Seann's written SEAP approval), and never goes through Brevo.

import { GET_SEEN_EMAILS } from "./outreachEmails";

// ── Tracks ──────────────────────────────────────────────────────────────────
export type OutreachTrack = "get_seen" | "ordering";

export const OUTREACH_TRACKS: readonly { value: OutreachTrack; label: string; meaning: string }[] = [
  { value: "get_seen", label: "Get Seen", meaning: "Website, Google profile and social. Email 1 picks its opening by lead type; the price comes in email 3." },
  { value: "ordering", label: "Ordering", meaning: "Restaurants, pizzerias and food trucks: own online ordering instead of delivery-app commissions." },
];

export const OUTREACH_STRATEGY = "towngrid";

/** A contact's track follows its List (Get Seen or Ordering); no list = Get Seen. */
export function trackForContact(contact: { leadList?: string | null }): OutreachTrack {
  return contact.leadList === "ordering" ? "ordering" : "get_seen";
}

export function trackLabel(track: string | null | undefined): string {
  return OUTREACH_TRACKS.find(t => t.value === track)?.label ?? (track ? `Old track (${track})` : "—");
}

// ── Placeholder wording (Seann writes the real text) ────────────────────────
export const PLACEHOLDER = "[[WRITE THIS]]";

export function hasPlaceholder(...texts: (string | null | undefined)[]): boolean {
  return texts.some(t => (t ?? "").includes(PLACEHOLDER));
}

/** Days to wait after the previous email with no reply (email 1 is scheduled by hand). */
export const DEFAULT_STEP_DAYS = [0, 3, 4, 5, 8] as const; // days 0, 3, 7, 12, 20 (EMAIL-SEQUENCES.md)

/** The starting email n of a track: the approved Get Seen wording, or a placeholder until a track is written. */
export function startingStep(track: OutreachTrack, n: number): { subject: string; body: string; daysAfterNoReply: number | null } {
  if (track === "get_seen" && GET_SEEN_EMAILS[n - 1]) return { ...GET_SEEN_EMAILS[n - 1] };
  return placeholderStep(track, n);
}

export function placeholderStep(track: OutreachTrack, n: number): { subject: string; body: string; daysAfterNoReply: number | null } {
  const label = trackLabel(track);
  return {
    subject: `${PLACEHOLDER} ${label} email ${n} subject`,
    body: [
      "[Contact_Greeting]",
      "",
      `${PLACEHOLDER} ${label} email ${n}: Seann writes this text.${track === "get_seen" && n === 1 ? " (\"Starting from scratch\" leads: lead with the price.)" : ""}`,
      "",
      "[Sales_Person]",
      "TownGrid · towngrid.net",
    ].join("\n"),
    daysAfterNoReply: n === 1 ? null : DEFAULT_STEP_DAYS[n - 1],
  };
}

// ── Greeting (PRE-VISIT-RESEARCH.md) ────────────────────────────────────────
interface GreetingContact {
  company?: string | null;
  research?: unknown;
}

/** "Rekha" only when the owner's first name is Supported; otherwise "The Metropolitan team". */
export function outreachGreetingName(contact: GreetingContact): string {
  const r = (contact.research && typeof contact.research === "object" ? contact.research : {}) as { ownerStatus?: string; ownerFirstName?: string };
  const first = r.ownerFirstName?.trim();
  if (r.ownerStatus === "Supported" && first) return first;
  const company = contact.company?.trim();
  return company ? `${company} team` : "there";
}

// ── Footer: every cold email ────────────────────────────────────────────────
export function outreachFooter(mailingAddress: string, unsubscribeUrl: string): string {
  return [
    "",
    "--",
    `TownGrid · ${mailingAddress.trim().replace(/\s*\n\s*/g, ", ")}`,
    `Not interested? Reply STOP or unsubscribe here: ${unsubscribeUrl}`,
  ].join("\n");
}

// ── Ramp-up (spec Step 6): ~5 a day week 1, 10 week 2, 20 week 3, then a hard cap ──
export function dailyLimit(rampStartDate: string | null | undefined, today: Date, capMax = 30): number {
  if (!rampStartDate) return 0; // not started: nothing sends
  const start = new Date(`${rampStartDate}T00:00:00`);
  const days = Math.floor((today.getTime() - start.getTime()) / 86_400_000);
  if (days < 0) return 0;
  const limit = days < 7 ? 5 : days < 14 ? 10 : days < 21 ? 20 : 30;
  return Math.min(limit, Math.max(0, capMax));
}

/** Pause when bounces pass 3% of the last sends (judged once at least 20 have gone out). */
export function bouncePauseReason(sent: number, bounced: number): string | null {
  if (sent < 20) return null;
  const rate = bounced / sent;
  return rate > 0.03 ? `Paused automatically: ${bounced} of the last ${sent} emails bounced (${(rate * 100).toFixed(1)}%, over 3%).` : null;
}

// ── Replies that mean "stop" ────────────────────────────────────────────────
/** True when the first written line of a reply asks to stop (quoted text below it is ignored). */
export function isStopReply(text: string | null | undefined): boolean {
  const first = (text ?? "").split(/\r?\n/).map(l => l.trim()).find(l => l && !l.startsWith(">")) ?? "";
  // "STOP" on its own (or "stop emailing me"), or a clear remove/unsubscribe request. "Stop by Tuesday" is not a STOP.
  return /^(please\s+)?stop(\s+(emailing|sending|contacting|messaging)(\s+(me|us))?)?\s*(please)?[\s.!]*$/i.test(first)
    || /^(please\s+)?(unsubscribe|remove (me|us)|take (me|us) off|do not (contact|email) (me|us)|don't (contact|email) (me|us))\b/i.test(first);
}

// ── Checks before any outreach email (all must pass) ────────────────────────
export interface SendCheck {
  sendingSwitchOn: boolean;
  paused: boolean;
  pausedReason?: string | null;
  mailingAddress: string | null | undefined;
  suppressed: boolean;
  sentToday: number;
  dailyLimit: number;
  subject: string;
  body: string;
  recipient: string | null | undefined;
}

/** null = OK to send; otherwise the plain-words reason it was held back. */
export function sendBlocker(c: SendCheck): string | null {
  if (!c.sendingSwitchOn) return "Sending is off (ENABLE_OUTREACH_SENDING is not \"on\").";
  if (c.paused) return c.pausedReason || "All sending is paused in Settings → Outreach.";
  if (!c.recipient) return "This contact has no email address.";
  if (c.suppressed) return "This address is on the never-email list (unsubscribed, replied STOP or bounced).";
  if (!c.mailingAddress?.trim()) return "TownGrid's mailing address isn't set (Settings → Outreach); every cold email must include it.";
  if (hasPlaceholder(c.subject, c.body)) return "This email still has placeholder wording ([[WRITE THIS]]). Write the real text first.";
  const missing = Array.from(new Set(`${c.subject}\n${c.body}`.match(/\[\[NEEDS [^\]]+\]\]/g) ?? []));
  if (missing.length) return `This email is missing ${missing.map(m => m.slice(8, -2).toLowerCase()).join(", ")}. Fill it in, then it can send.`;
  if (c.sentToday >= c.dailyLimit) return c.dailyLimit === 0
    ? "The ramp-up hasn't started (set the first sending day in Settings → Outreach)."
    : `Today's limit of ${c.dailyLimit} is reached (ramp-up); it continues tomorrow.`;
  return null;
}
