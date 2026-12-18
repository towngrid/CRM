// Step 7f: the client timeline (docs/STEP-7F-PLAN.md). Reads where things already live (coach history,
// Inbox, deal activity, checks, questionnaire) and its own rows (hand logs, checklist/status/account changes).
// Hand logs are the only lines that can be edited or deleted.
import type { Express, RequestHandler } from "express";
import { and, desc, eq, inArray, max, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "./db";
import { clientChecklist, clientSnapshots, clientTimeline, contacts, dealActivities, inboxMessages, type Client } from "@shared/schema";
import { CHECKLIST_STATUS_LABELS, type ChecklistStatus } from "@shared/clients";
import { COACH_KIND_LABELS, type CoachKind } from "@shared/coach";
import { redactCodes } from "@shared/redactCodes";
import type { TechProfile } from "@shared/techProfile";
import { isContact, logTitle, sortTimeline, type TimelineActor, type TimelineChannel, type TimelineDirection, type TimelineEntry } from "@shared/timeline";
import { loadClient, scopeFor } from "./clients";

type TimelineInsert = typeof clientTimeline.$inferInsert;

/** Saves one automatic or hand-made line; text always has code-like numbers hidden. Never throws. */
export async function logTimeline(row: TimelineInsert): Promise<void> {
  try {
    await db.insert(clientTimeline).values({ ...row, text: row.text ? redactCodes(row.text) : row.text });
  } catch (err) {
    console.error("[Timeline] couldn't save a line:", err);
  }
}

const iso = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString() : new Date(0).toISOString());
const short = (s: string | null | undefined, n = 400) => (s ? (s.length > n ? `${s.slice(0, n).trim()}…` : s) : null);

const DEAL_TYPES: Record<string, string> = {
  call: "Call (deal page)", email_note: "Email (deal page)", note: "Note (deal page)", site_visit: "Site visit",
  stage_change: "Pipeline stage changed", task_created: "Task added", task_completed: "Task done",
};

export async function buildTimeline(client: Client): Promise<{ entries: TimelineEntry[]; business: string }> {
  const start = new Date(client.startedAt).getTime();
  const before = (at: string) => new Date(at).getTime() < start;
  const [contact] = await db.select().from(contacts).where(eq(contacts.id, client.contactId));
  const business = contact?.company || [contact?.firstName, contact?.lastName].filter(Boolean).join(" ") || "(no name)";
  const entries: TimelineEntry[] = [];
  const push = (e: Omit<TimelineEntry, "beforeClient">) => entries.push({ ...e, beforeClient: before(e.at) });

  // 1. The timeline's own rows.
  const rows = await db.select().from(clientTimeline).where(eq(clientTimeline.clientId, client.id));
  const items = await db.select().from(clientChecklist).where(eq(clientChecklist.clientId, client.id));
  const itemTitle = (id: string | null) => items.find(i => i.id === id)?.title ?? null;
  const checklistLogged = new Set<string>();
  for (const r of rows) {
    const at = iso(r.happenedAt ?? r.createdAt);
    const actor = (r.actor as TimelineActor) || "seann";
    const meta = (r.meta ?? {}) as Record<string, unknown>;
    if (r.kind === "coach") {
      const label = COACH_KIND_LABELS[(r.coachKind ?? "ask") as CoachKind]?.replace(/ \(.*\)/, "") ?? "Coach message";
      const what = itemTitle(r.checklistRowId);
      const by = r.channel === "email" ? " by email" : r.channel === "text" ? " by text" : "";
      push({
        id: `coach:${r.id}`, source: "coach", at, actor, channel: (r.channel as TimelineChannel) ?? null, direction: "to_owner",
        title: meta.skipped ? `Coach message skipped (not sent): ${label}${what ? ` · ${what}` : ""}` : `Coach message${by}: ${label}${what ? ` · ${what}` : ""}`,
        text: r.text, editable: false,
      });
    } else if (r.kind === "log") {
      push({ id: `log:${r.id}`, source: "log", at, actor, channel: (r.channel as TimelineChannel) ?? "note", direction: (r.direction as TimelineDirection) ?? null, title: logTitle((r.channel as TimelineChannel) ?? "note", (r.direction as TimelineDirection) ?? null), text: r.text, editable: true });
    } else if (r.kind === "checklist") {
      if (r.checklistRowId && meta.status === "done") checklistLogged.add(r.checklistRowId);
      push({ id: `checklist:${r.id}`, source: "checklist", at, actor, channel: null, direction: null, title: r.text ?? "Checklist changed", text: null, editable: false });
    } else {
      push({ id: `${r.kind}:${r.id}`, source: r.kind === "account" ? "account" : r.kind === "photo" ? "photo" : "status", at, actor, channel: null, direction: null, title: r.text ?? r.kind, text: null, editable: false });
    }
  }

  // 2. Steps done before the timeline existed (no "done" line saved for them).
  for (const i of items) {
    if (i.status === "done" && i.doneAt && !checklistLogged.has(i.id)) {
      push({ id: `checklist-done:${i.id}`, source: "checklist", at: iso(i.doneAt), actor: "seann", channel: null, direction: null, title: `Checklist: ${i.title} → Done`, text: i.proofNote ? short(i.proofNote) : null, editable: false });
    }
  }

  // 3. Owner emails that reached the CRM Inbox (already saved with codes hidden).
  const inbox = await db.select().from(inboxMessages).where(eq(inboxMessages.contactId, client.contactId));
  for (const m of inbox) {
    push({ id: `inbox:${m.id}`, source: "inbox", at: iso(m.receivedAt), actor: "owner", channel: "email", direction: "from_owner", title: "Email from the owner", text: short([m.subject, m.bodyText].filter(Boolean).join(" · ")), editable: false });
  }

  // 4. The deal page's activity feed (calls, notes, visits, stage changes).
  const deal = await db.select().from(dealActivities).where(eq(dealActivities.contactId, client.contactId));
  for (const d of deal) {
    push({ id: `deal:${d.id}`, source: "deal", at: iso(d.createdAt), actor: "seann", channel: null, direction: null, title: DEAL_TYPES[d.activityType] ?? d.activityType.replace(/_/g, " "), text: short(d.notes ? redactCodes(d.notes) : null), editable: false });
  }

  // 5. Before-and-after checks.
  const snaps = await db.select().from(clientSnapshots).where(eq(clientSnapshots.clientId, client.id));
  for (const s of snaps) {
    const auto = s.source === "business_search";
    push({
      id: `check:${s.id}`, source: "check", at: iso(s.createdAt), actor: auto ? "towngrid" : "seann", channel: null, direction: null,
      title: s.kind === "before" ? (auto ? "\"Before\" saved from Business Search" : "\"Before\" check") : "Google and website check",
      text: s.creditsUsed ? `${s.creditsUsed} search credit${s.creditsUsed === 1 ? "" : "s"}` : null, editable: false,
    });
  }

  // 6. The owner's setup questionnaire.
  const tp = client.techProfile as TechProfile | null;
  if (tp?.ownerFirstSentAt) push({ id: "questionnaire:first", source: "questionnaire", at: iso(tp.ownerFirstSentAt), actor: "owner", channel: null, direction: "from_owner", title: "Owner filled in the setup questionnaire", text: null, editable: false });
  if (tp?.ownerChangedAt && tp.ownerChangedAt !== tp.ownerFirstSentAt) push({ id: "questionnaire:changed", source: "questionnaire", at: iso(tp.ownerChangedAt), actor: "owner", channel: null, direction: "from_owner", title: `Owner changed their questionnaire answers${tp.ownerChanges ? ` (${tp.ownerChanges} time${tp.ownerChanges === 1 ? "" : "s"})` : ""}`, text: null, editable: false });

  return { entries: sortTimeline(entries), business };
}

/** Newest time anyone talked with each client's owner (Clients list "Last contact"). */
export async function lastContactFor(list: Array<{ id: string; contactId: string; startedAt: Date }>): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!list.length) return out;
  const bump = (id: string, at: Date | string | null) => { if (!at) return; const v = iso(at); if (!out.has(id) || out.get(id)! < v) out.set(id, v); };
  const rows = await db.select({ clientId: clientTimeline.clientId, at: max(sql<Date>`coalesce(${clientTimeline.happenedAt}, ${clientTimeline.createdAt})`) })
    .from(clientTimeline)
    .where(and(inArray(clientTimeline.clientId, list.map(c => c.id)),
      sql`((${clientTimeline.kind} = 'coach' and coalesce((${clientTimeline.meta}->>'skipped')::boolean, false) = false) or (${clientTimeline.kind} = 'log' and ${clientTimeline.channel} <> 'note'))`))
    .groupBy(clientTimeline.clientId);
  for (const r of rows) bump(r.clientId, r.at);
  const byContact = new Map(list.map(c => [c.contactId, c]));
  const inbox = await db.select({ contactId: inboxMessages.contactId, at: max(inboxMessages.receivedAt) }).from(inboxMessages)
    .where(inArray(inboxMessages.contactId, list.map(c => c.contactId))).groupBy(inboxMessages.contactId);
  for (const r of inbox) { const c = r.contactId ? byContact.get(r.contactId) : null; if (c && r.at && new Date(r.at) >= c.startedAt) bump(c.id, r.at); }
  const dealRows = await db.select({ contactId: dealActivities.contactId, at: max(dealActivities.createdAt) }).from(dealActivities)
    .where(and(inArray(dealActivities.contactId, list.map(c => c.contactId)), inArray(dealActivities.activityType, ["call", "email_note", "site_visit"])))
    .groupBy(dealActivities.contactId);
  for (const r of dealRows) { const c = byContact.get(r.contactId); if (c && r.at && new Date(r.at) >= c.startedAt) bump(c.id, r.at); }
  return out;
}

const logInput = z.object({
  channel: z.enum(["call", "text", "email", "in_person", "note"]),
  direction: z.enum(["from_owner", "to_owner"]).nullable().optional(),
  happenedAt: z.string().datetime({ offset: true }).nullable().optional(),
  text: z.string().trim().min(1, "Type a short summary.").max(4000),
});

function when(v: string | null | undefined): Date | null | "future" {
  if (!v) return null;
  const d = new Date(v);
  return d.getTime() > Date.now() + 5 * 60_000 ? "future" : d;
}

export function registerTimelineRoutes(app: Express, isAuthenticated: RequestHandler) {
  app.get("/api/clients/:id/timeline", isAuthenticated, async (req: any, res) => {
    const client = await loadClient(req.params.id, await scopeFor(req));
    if (!client) return res.status(404).json({ message: "Client not found" });
    const t = await buildTimeline(client);
    res.json({ ...t, startedAt: client.startedAt, contactCount: t.entries.filter(e => !e.beforeClient && isContact(e)).length });
  });

  app.post("/api/clients/:id/timeline", isAuthenticated, async (req: any, res) => {
    const scope = await scopeFor(req);
    const client = await loadClient(req.params.id, scope);
    if (!client) return res.status(404).json({ message: "Client not found" });
    const parsed = logInput.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0]?.message ?? "Check the values." });
    const at = when(parsed.data.happenedAt);
    if (at === "future") return res.status(400).json({ message: "That time is in the future." });
    const channel = parsed.data.channel;
    const [row] = await db.insert(clientTimeline).values({
      clientId: client.id, kind: "log", actor: "seann", channel, direction: channel === "note" ? null : parsed.data.direction ?? "to_owner",
      happenedAt: at ?? new Date(), text: redactCodes(parsed.data.text), createdBy: scope.userId,
    }).returning();
    res.json(row);
  });

  app.patch("/api/clients/:id/timeline/:rowId", isAuthenticated, async (req: any, res) => {
    const client = await loadClient(req.params.id, await scopeFor(req));
    if (!client) return res.status(404).json({ message: "Client not found" });
    const parsed = logInput.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0]?.message ?? "Check the values." });
    const set: Record<string, unknown> = {};
    if (parsed.data.channel) { set.channel = parsed.data.channel; if (parsed.data.channel === "note") set.direction = null; }
    if (parsed.data.direction !== undefined && parsed.data.channel !== "note") set.direction = parsed.data.direction;
    if (parsed.data.text !== undefined) set.text = redactCodes(parsed.data.text);
    if (parsed.data.happenedAt !== undefined) {
      const at = when(parsed.data.happenedAt);
      if (at === "future") return res.status(400).json({ message: "That time is in the future." });
      if (at) set.happenedAt = at;
    }
    // Only hand logs can change; automatic lines stay as they happened.
    const [row] = await db.update(clientTimeline).set(set)
      .where(and(eq(clientTimeline.id, req.params.rowId), eq(clientTimeline.clientId, client.id), eq(clientTimeline.kind, "log"))).returning();
    if (!row) return res.status(404).json({ message: "Only lines you logged by hand can be changed." });
    res.json(row);
  });

  app.delete("/api/clients/:id/timeline/:rowId", isAuthenticated, async (req: any, res) => {
    const client = await loadClient(req.params.id, await scopeFor(req));
    if (!client) return res.status(404).json({ message: "Client not found" });
    const gone = await db.delete(clientTimeline)
      .where(and(eq(clientTimeline.id, req.params.rowId), eq(clientTimeline.clientId, client.id), eq(clientTimeline.kind, "log"))).returning({ id: clientTimeline.id });
    if (!gone.length) return res.status(404).json({ message: "Only lines you logged by hand can be deleted." });
    res.json({ ok: true });
  });
}

/** "Checklist: Photos collected → Waiting on owner". */
export function checklistLine(title: string, status: ChecklistStatus): string {
  return `Checklist: ${title} → ${CHECKLIST_STATUS_LABELS[status] ?? status}`;
}
