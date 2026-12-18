// Step 7f: everything that happened with a client in one list (docs/STEP-7F-PLAN.md, OK'd Dec 18).
// The timeline reads the places things already live (coach history, Inbox, deal activity, checks,
// questionnaire) plus its own rows (hand logs, checklist/status/account changes).

export type TimelineActor = "seann" | "owner" | "towngrid" | "assistant";
export type TimelineChannel = "call" | "text" | "email" | "in_person" | "note";
export type TimelineDirection = "from_owner" | "to_owner";
export type TimelineSource = "log" | "coach" | "checklist" | "status" | "account" | "inbox" | "deal" | "check" | "questionnaire" | "photo";
export type TimelineFilter = "all" | "talking" | "checklist" | "checks";

export const ACTOR_LABELS: Record<TimelineActor, string> = { seann: "Seann", owner: "Owner", towngrid: "TownGrid (automatic)", assistant: "Assistant" };
export const CHANNEL_LABELS: Record<TimelineChannel, string> = { call: "Call", text: "Text", email: "Email", in_person: "In person", note: "Note" };
export const DIRECTION_LABELS: Record<TimelineDirection, string> = { from_owner: "from the owner", to_owner: "to the owner" };
export const FILTER_LABELS: Record<TimelineFilter, string> = { all: "Everything", talking: "Talking with the owner", checklist: "Checklist", checks: "Checks" };

export interface TimelineEntry {
  id: string; // source-prefixed, e.g. "log:<uuid>"
  source: TimelineSource;
  at: string; // ISO
  actor: TimelineActor;
  channel: TimelineChannel | null;
  direction: TimelineDirection | null;
  title: string; // short line: "Call from the owner", "Checklist: Photos collected → Done"
  text: string | null;
  editable: boolean; // only Seann's own hand logs
  beforeClient: boolean; // happened before the client's start date
}

/** "Call to the owner", "Text from the owner", "Note". */
export function logTitle(channel: TimelineChannel | null, direction: TimelineDirection | null): string {
  const c = CHANNEL_LABELS[channel ?? "note"] ?? "Note";
  return channel && channel !== "note" && direction ? `${c} ${DIRECTION_LABELS[direction]}` : c;
}

export function inFilter(e: TimelineEntry, f: TimelineFilter): boolean {
  if (f === "all") return true;
  if (f === "checklist") return e.source === "checklist";
  if (f === "checks") return e.source === "check" || e.source === "questionnaire";
  return isContact(e);
}

/** Talking with the owner: calls, texts, emails, visits, coach messages, owner emails in the Inbox. Notes don't count. */
export function isContact(e: Pick<TimelineEntry, "source" | "channel" | "title">): boolean {
  if (e.source === "coach" || e.source === "inbox") return true;
  if (e.source === "log") return !!e.channel && e.channel !== "note";
  if (e.source === "deal") return /^(Call|Email|Site visit)/.test(e.title);
  return false;
}

/** Newest first; ties keep a stable order by id. */
export function sortTimeline(entries: TimelineEntry[]): TimelineEntry[] {
  return [...entries].sort((a, b) => (b.at === a.at ? a.id.localeCompare(b.id) : b.at.localeCompare(a.at)));
}

/** The whole timeline as plain text (Copy as text; also what the 7g assistant will read). */
export function timelineAsText(business: string, entries: TimelineEntry[]): string {
  const line = (e: TimelineEntry) =>
    `${e.at.slice(0, 16).replace("T", " ")} · ${ACTOR_LABELS[e.actor]} · ${e.title}${e.text ? `: ${e.text.replace(/\s+/g, " ").trim()}` : ""}`;
  const now = sortTimeline(entries).filter(e => !e.beforeClient);
  const before = sortTimeline(entries).filter(e => e.beforeClient);
  return [
    `Timeline for ${business} (newest first)`,
    ...now.map(line),
    ...(before.length ? ["", "Before they were a client:", ...before.map(line)] : []),
  ].join("\n");
}
