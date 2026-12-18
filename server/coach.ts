// Step 7d: the owner coach (docs/STEP-7D-PLAN.md). Nothing is sent from here: the client page shows the
// message, Seann copies and sends it himself, then clicks "I sent it", which saves it to the client's
// history (code-like numbers hidden) and marks the step "Waiting on owner".
import type { Express, RequestHandler } from "express";
import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "./db";
import { checklistItems, clientChecklist, clientSnapshots, clientTimeline, clients, coachMessages, contacts, type CoachMessage } from "@shared/schema";
import { onCurrentPath } from "@shared/clients";
import { compareSnapshots, type SnapshotFacts } from "@shared/clientSnapshots";
import { readResearch } from "@shared/research";
import { redactCodes } from "@shared/redactCodes";
import {
  COACH_KINDS, DEFAULT_COACH_MESSAGES, coachKey, coachOffers, fillCoach, heldReason, measuredFactsText, ownerCounts, pickVersion, wordWarnings,
  type CoachEvent, type CoachItem, type CoachKind, type CoachOffer,
} from "@shared/coach";
import { loadClient, scopeFor } from "./clients";
import { baseUrl, questionnaireToken } from "./questionnaireLink";

/** Fills the library the first time (only when it's empty), approved: Seann approved the wording Dec 18. */
export async function seedCoachMessages(): Promise<void> {
  const [any] = await db.select({ id: coachMessages.id }).from(coachMessages).limit(1);
  if (any) return;
  const templates = await db.select({ id: checklistItems.id, title: checklistItems.title }).from(checklistItems);
  const byTitle = new Map(templates.map(t => [t.title, t.id]));
  const rows = DEFAULT_COACH_MESSAGES.flatMap(m => {
    const itemId = m.itemTitle ? byTitle.get(m.itemTitle) : null;
    if (m.itemTitle && !itemId) return [];
    return [{ key: coachKey(m.kind, itemId), kind: m.kind, checklistItemId: itemId ?? null, versions: m.versions, approved: true }];
  });
  if (rows.length) await db.insert(coachMessages).values(rows).onConflictDoNothing();
  console.log(`[Coach] message library seeded (${rows.length} messages)`);
}

const versionsOf = (m: CoachMessage | undefined): string[] => (Array.isArray(m?.versions) ? (m!.versions as unknown[]).map(String).filter(v => v.trim()) : []);

interface Context {
  client: typeof clients.$inferSelect;
  items: (CoachItem & { templateId: string | null })[];
  events: (CoachEvent & { id: string; text: string | null; createdAt: Date })[];
  library: Map<string, CoachMessage>;
  firstName: string | null;
  business: string;
  measuredFacts: string | null;
}

async function loadContext(client: typeof clients.$inferSelect): Promise<Context> {
  const [contact] = await db.select().from(contacts).where(eq(contacts.id, client.contactId));
  const rows = await db.select({ item: clientChecklist, siteMode: checklistItems.siteMode }).from(clientChecklist)
    .leftJoin(checklistItems, eq(checklistItems.id, clientChecklist.templateId))
    .where(eq(clientChecklist.clientId, client.id)).orderBy(asc(clientChecklist.sortOrder));
  const items = rows.filter(r => onCurrentPath(r.siteMode, client.websiteMode)).map(r => r.item);
  const events = await db.select().from(clientTimeline)
    .where(and(eq(clientTimeline.clientId, client.id), eq(clientTimeline.kind, "coach"))).orderBy(asc(clientTimeline.createdAt));
  const library = new Map((await db.select().from(coachMessages).where(eq(coachMessages.active, true))).map(m => [m.key, m]));
  const research = readResearch(contact?.research);
  const firstName = contact?.firstName?.trim() || (research.ownerStatus === "Supported" ? research.ownerFirstName.trim() : "") || null;
  const business = contact?.company || [contact?.firstName, contact?.lastName].filter(Boolean).join(" ") || "";

  const snaps = await db.select().from(clientSnapshots).where(eq(clientSnapshots.clientId, client.id)).orderBy(asc(clientSnapshots.takenAt));
  const before = snaps.find(s => s.kind === "before");
  const latest = [...snaps].reverse().find(s => s.kind !== "before");
  const measuredFacts = before && latest ? measuredFactsText(compareSnapshots(before.facts as SnapshotFacts, latest.facts as SnapshotFacts)) : null;
  return { client, items, events, library, firstName, business, measuredFacts };
}

interface BuiltOffer extends CoachOffer {
  itemTitle: string | null;
  key: string;
  approved: boolean;
  missing: string | null; // no message in the library for this
  versions: { text: string; held: string | null }[];
  suggested: number;
}

/** The message (all its versions) for one offer, filled in for this client. */
function buildOffer(ctx: Context, offer: CoachOffer, host: string | undefined): BuiltOffer {
  const item = offer.itemId ? ctx.items.find(i => i.id === offer.itemId) ?? null : null;
  const pick = (kind: CoachKind) => {
    const specific = item?.templateId ? ctx.library.get(coachKey(kind, item.templateId)) : undefined;
    return specific && versionsOf(specific).length ? specific : ctx.library.get(kind);
  };
  const { done, total } = ownerCounts(ctx.items);
  let link: string | null = null;
  const fill = (text: string, kind: CoachKind) => {
    if (text.includes("[Questionnaire_Link]") && !link) {
      const base = baseUrl(host);
      if (base && ctx.client.status !== "ended") link = `${base}/q/${questionnaireToken(ctx.client.id).token}`;
    }
    const step = !item ? null : kind === "done" ? item.title : item.ownerStep || item.title;
    return fillCoach(text, { firstName: ctx.firstName, business: ctx.business, step, questionnaireLink: link, doneCount: done, ownerTotal: total, measuredFacts: ctx.measuredFacts });
  };
  const used = (key: string) => ctx.events.filter(e => e.messageKey === key && e.version != null).map(e => e.version!);

  let kind: CoachKind = offer.kind;
  if (kind === "progress" && !ctx.measuredFacts) kind = "progress_none";

  if (kind === "welcome") {
    const welcome = ctx.library.get("welcome");
    const ask = pick("ask");
    const w = versionsOf(welcome), a = versionsOf(ask);
    const askVersion = pickVersion(a.length, used(ask?.key ?? "ask"));
    const versions = w.map(v => fill(`${v}\n\n${a[askVersion] ?? ""}`.trim(), "ask"));
    return {
      ...offer, itemTitle: item?.title ?? null, key: "welcome",
      approved: !!welcome?.approved && !!ask?.approved,
      missing: !w.length ? "the Welcome message" : !a.length ? "an Ask message" : null,
      versions: versions.map(text => ({ text, held: heldReason(text) })), suggested: pickVersion(w.length, used("welcome")),
    };
  }
  const msg = pick(kind);
  const vs = versionsOf(msg);
  const key = msg?.key ?? kind;
  const versions = vs.map(v => fill(v, kind));
  return {
    ...offer, kind, itemTitle: item?.title ?? null, key, approved: !!msg?.approved,
    missing: vs.length ? null : `a "${kind}" message`,
    versions: versions.map(text => ({ text, held: heldReason(text) })), suggested: pickVersion(vs.length, used(key)),
  };
}

function offersFor(ctx: Context): CoachOffer[] {
  if (ctx.client.status !== "active") return [];
  return coachOffers(ctx.items, ctx.events, ctx.client.startedAt);
}

const sentInput = z.object({
  kind: z.enum(COACH_KINDS as [CoachKind, ...CoachKind[]]),
  itemId: z.string().nullable(),
  version: z.number().int().min(0).max(20),
  skip: z.boolean().optional(),
  channel: z.enum(["text", "email"]).optional(), // 7f: how Seann sent it (default text)
});

const libraryInput = z.object({
  kind: z.enum(COACH_KINDS as [CoachKind, ...CoachKind[]]),
  checklistItemId: z.string().nullable().optional(),
  versions: z.array(z.string().trim().max(1200)).max(6),
  approved: z.boolean(),
  active: z.boolean().optional(),
});

export function registerCoachRoutes(app: Express, isAuthenticated: RequestHandler, isAdmin: RequestHandler) {
  // After the checklist is seeded (registerClientRoutes starts that first); retry once if it wasn't ready.
  setTimeout(() => seedCoachMessages().catch(err => console.error("[Coach] seeding failed:", err)), 5000);

  // What the coach offers for this client now, plus what's waiting and the coach history.
  app.get("/api/clients/:id/coach", isAuthenticated, async (req: any, res) => {
    const client = await loadClient(req.params.id, await scopeFor(req));
    if (!client) return res.status(404).json({ message: "Client not found" });
    const ctx = await loadContext(client);
    const offers = offersFor(ctx).map(o => buildOffer(ctx, o, req.hostname));
    const waiting = ctx.items.filter(i => (i.who === "owner" || i.who === "both") && i.status === "waiting_owner")
      .map(i => ({ id: i.id, title: i.title, since: i.waitingSince }));
    res.json({
      active: client.status === "active", status: client.status,
      offers, waiting, counts: ownerCounts(ctx.items),
      history: ctx.events.slice(-30).reverse().map(e => ({
        id: e.id, coachKind: e.coachKind, text: e.text, createdAt: e.createdAt, skipped: !!(e.meta as any)?.skipped,
        itemTitle: ctx.items.find(i => i.id === e.checklistRowId)?.title ?? null,
      })),
    });
  });

  // "I sent it" (or "Skip this one"): saves the message to the history. The text is rebuilt here, never taken from the browser.
  app.post("/api/clients/:id/coach/sent", isAuthenticated, async (req: any, res) => {
    const scope = await scopeFor(req);
    const client = await loadClient(req.params.id, scope);
    if (!client) return res.status(404).json({ message: "Client not found" });
    const parsed = sentInput.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Check the values." });
    const { kind, itemId, version, skip, channel } = parsed.data;
    const ctx = await loadContext(client);
    const offer = offersFor(ctx).find(o => (o.kind === kind || (o.kind === "progress" && kind === "progress_none")) && o.itemId === itemId);
    if (!offer) return res.status(409).json({ message: "This message isn't due any more. The page will refresh." });
    const built = buildOffer(ctx, offer, req.hostname);
    const chosen = built.versions[version];
    if (!skip) {
      if (!built.approved) return res.status(400).json({ message: "This message isn't approved yet (Settings → Coach messages)." });
      if (!chosen) return res.status(400).json({ message: "That version doesn't exist." });
      if (chosen.held) return res.status(400).json({ message: `${chosen.held}. Fix it first; nothing was saved.` });
    }
    const coachKind = built.kind === "progress_none" ? "progress" : built.kind;
    const doneCount = ownerCounts(ctx.items).done;
    await db.transaction(async tx => {
      await tx.insert(clientTimeline).values({
        clientId: client.id, kind: "coach", coachKind, checklistRowId: itemId, messageKey: built.key,
        version: skip ? null : version, text: skip ? null : redactCodes(chosen!.text),
        meta: { ...(coachKind === "progress" ? { doneCount } : {}), ...(skip ? { skipped: true } : {}) },
        actor: "seann", channel: skip ? null : channel ?? "text", direction: "to_owner", happenedAt: new Date(),
        createdBy: scope.userId,
      });
      // An ask that was sent: the step now waits on the owner (the reminder clock starts).
      if (!skip && (coachKind === "ask" || coachKind === "welcome") && itemId) {
        await tx.update(clientChecklist).set({ status: "waiting_owner", waitingSince: new Date(), updatedAt: new Date() })
          .where(and(eq(clientChecklist.id, itemId), eq(clientChecklist.clientId, client.id), inArray(clientChecklist.status, ["todo", "waiting_owner"])));
      }
    });
    res.json({ ok: true });
  });

  // ── Settings → Coach messages ──
  app.get("/api/admin/coach-messages", isAdmin, async (_req, res) => {
    const rows = await db.select().from(coachMessages);
    const ownerItems = (await db.select().from(checklistItems).where(eq(checklistItems.active, true)).orderBy(asc(checklistItems.sortOrder)))
      .filter(i => (i.who === "owner" || i.who === "both") && !i.planned)
      .map(i => ({ id: i.id, title: i.title, ownerStep: i.ownerStep, who: i.who }));
    res.json({
      messages: rows.map(m => ({ ...m, warnings: [...new Set(versionsOf(m).flatMap(wordWarnings))] })),
      ownerItems,
    });
  });

  app.put("/api/admin/coach-messages", isAdmin, async (req, res) => {
    const parsed = libraryInput.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Check the message (each version up to 1,200 characters, at most 6)." });
    const { kind, versions, approved, active } = parsed.data;
    const itemId = (kind === "ask" || kind === "done") ? parsed.data.checklistItemId ?? null : null;
    if (itemId) {
      const [t] = await db.select({ id: checklistItems.id }).from(checklistItems).where(eq(checklistItems.id, itemId));
      if (!t) return res.status(400).json({ message: "That checklist item no longer exists." });
    }
    const clean = versions.map(v => v.trim()).filter(Boolean);
    const key = coachKey(kind, itemId);
    const [row] = await db.insert(coachMessages)
      .values({ key, kind, checklistItemId: itemId, versions: clean, approved: clean.length ? approved : false, active: active ?? true })
      .onConflictDoUpdate({ target: coachMessages.key, set: { versions: clean, approved: clean.length ? approved : false, active: active ?? true, updatedAt: new Date() } })
      .returning();
    res.json({ ...row, warnings: [...new Set(clean.flatMap(wordWarnings))] });
  });
}
