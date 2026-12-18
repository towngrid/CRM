// Step 7a: clients and their 30-day checklist (docs/STEP-7-CLIENTS-SPEC.md).
// A deal moving to Won creates the client (storage.updateDeal calls ensureClientForDeal).
// Website path (Seann, Dec 2): each client is on "TownGrid site" (default) or "Keep their site";
// list items can belong to one path. Switching paths swaps the items; old-path items that were done
// or have a note stay visible, marked, and don't count toward progress.
import type { Express, RequestHandler } from "express";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "./db";
import { checklistItems, clientAccounts, clientChecklist, clients, contacts, deals, users, type ClientChecklistRow } from "@shared/schema";
import { USUAL_ACCOUNTS } from "@shared/clientAccounts";
import { DEFAULT_CHECKLIST, checklistProgress, clientDay, keepAfterSwitch, nextUp, onCurrentPath } from "@shared/clients";
import { accessFlags, cleanTechAnswers, clientNeeds, type TechProfile } from "@shared/techProfile";
import { redactCodes } from "@shared/redactCodes";
import { CLIENT_STATUS_LABELS, WEBSITE_MODE_LABELS, type ChecklistStatus, type ClientStatus, type WebsiteMode } from "@shared/clients";
import { ACCESS_LABELS, type TownGridAccess } from "@shared/clientAccounts";
import { checklistLine, lastContactFor, logTimeline } from "./timeline";

/** Fills the master checklist the first time (only when it's empty). */
export async function seedChecklist(): Promise<void> {
  const existing = await db.select({ id: checklistItems.id }).from(checklistItems).limit(1);
  if (existing.length) return;
  await db.insert(checklistItems).values(DEFAULT_CHECKLIST.map((item, i) => ({
    section: item.section, title: item.title, who: item.who, ownerStep: item.ownerStep ?? null,
    planned: !!item.planned, active: true, sortOrder: i * 10, siteMode: item.siteMode ?? null,
  })));
  console.log(`[Clients] Added the ${DEFAULT_CHECKLIST.length}-item 30-day checklist.`);
}

/**
 * Seann's Dec 2 feedback, applied once to a list that was seeded before it (skipped when the
 * questionnaire item already exists). Items are matched by their exact starting title, so anything
 * Seann already reworded is left alone.
 */
export async function upgradeChecklistDec2(): Promise<void> {
  const QUESTIONNAIRE = DEFAULT_CHECKLIST[0].title;
  const rows = await db.select().from(checklistItems).orderBy(asc(checklistItems.sortOrder));
  if (!rows.length || rows.some(r => r.title === QUESTIONNAIRE)) return;
  await db.transaction(async tx => {
    // Room between items, then place each Dec 2 item by its position in the new default list.
    const byTitle = new Map(rows.map(r => [r.title, r]));
    for (const r of rows) await tx.update(checklistItems).set({ sortOrder: r.sortOrder * 10 + 1000 }).where(eq(checklistItems.id, r.id));
    let added = 0;
    for (const [i, item] of DEFAULT_CHECKLIST.entries()) {
      const oldTitle = item.title === "Every Google review answered the way you would" ? "Every Google review answered in your voice" : item.title;
      const existing = byTitle.get(oldTitle);
      if (existing) {
        await tx.update(checklistItems).set({ title: item.title, siteMode: item.siteMode ?? null, sortOrder: i * 10 }).where(eq(checklistItems.id, existing.id));
      } else {
        await tx.insert(checklistItems).values({
          section: item.section, title: item.title, who: item.who, ownerStep: item.ownerStep ?? null,
          planned: !!item.planned, active: true, sortOrder: i * 10, siteMode: item.siteMode ?? null,
        });
        added++;
      }
    }
  });
  console.log("[Clients] 30-day checklist updated with Seann's Dec 2 changes.");
}

/** Creates the client and its checklist copy for a won deal (does nothing if the business is already a client). */
export async function ensureClientForDeal(dealId: string): Promise<string | null> {
  const [deal] = await db.select().from(deals).where(eq(deals.id, dealId));
  if (!deal || deal.stage !== "won" || !deal.contactId) return null;
  const id = await createClientRecord(deal);
  // Step 7c: the free "before" from Business Search, saved right away (loaded here to avoid an import loop).
  if (id) {
    const [c] = await db.select().from(clients).where(eq(clients.id, id));
    if (c) await import("./clientSnapshots").then(m => m.beforeFromBusinessSearch(c)).catch(err => console.error("[Clients] before snapshot failed:", err));
  }
  return id;
}

async function createClientRecord(deal: typeof deals.$inferSelect): Promise<string | null> {
  return db.transaction(async tx => {
    const [existing] = await tx.select({ id: clients.id }).from(clients).where(eq(clients.contactId, deal.contactId!));
    if (existing) return existing.id;
    const [client] = await tx.insert(clients).values({
      userId: deal.userId, contactId: deal.contactId!, dealId: deal.id, startedAt: deal.wonDate ?? new Date(),
    }).onConflictDoNothing({ target: clients.contactId }).returning({ id: clients.id, websiteMode: clients.websiteMode });
    if (!client) return null;
    const template = (await tx.select().from(checklistItems)
      .where(and(eq(checklistItems.active, true), eq(checklistItems.planned, false)))
      .orderBy(asc(checklistItems.sortOrder))).filter(t => onCurrentPath(t.siteMode, client.websiteMode));
    if (template.length) {
      await tx.insert(clientChecklist).values(template.map(t => ({
        clientId: client.id, templateId: t.id, section: t.section, title: t.title, who: t.who,
        ownerStep: t.ownerStep, sortOrder: t.sortOrder,
      })));
    }
    console.log("[Clients] New client created from a won deal.");
    return client.id;
  });
}

/** At startup: any won deal whose business isn't a client yet becomes one. */
export async function backfillClients(): Promise<void> {
  const won = await db.select({ id: deals.id }).from(deals)
    .leftJoin(clients, eq(clients.contactId, deals.contactId))
    .where(and(eq(deals.stage, "won"), isNull(clients.id)));
  for (const d of won) await ensureClientForDeal(d.id).catch(err => console.error("[Clients] backfill failed:", err));
}

/** A client's items with their path, marked when they belong to a previous website path. */
type PathItem = ClientChecklistRow & { siteMode: string | null; previousPath: boolean };
async function itemsWithPath(clientIds: string[], modes: Map<string, string>): Promise<PathItem[]> {
  if (!clientIds.length) return [];
  const rows = await db.select({ item: clientChecklist, siteMode: checklistItems.siteMode }).from(clientChecklist)
    .leftJoin(checklistItems, eq(checklistItems.id, clientChecklist.templateId))
    .where(inArray(clientChecklist.clientId, clientIds))
    .orderBy(asc(clientChecklist.sortOrder));
  return rows.map(r => ({ ...r.item, siteMode: r.siteMode ?? null, previousPath: !onCurrentPath(r.siteMode, modes.get(r.item.clientId) ?? "towngrid_site") }));
}

// ── Routes ──────────────────────────────────────────────────────────────────
export async function scopeFor(req: any): Promise<{ userId: string; admin: boolean }> {
  const userId = req.user.claims.sub as string;
  const [u] = await db.select({ role: users.role }).from(users).where(eq(users.id, userId));
  return { userId, admin: u?.role === "admin" };
}

export async function loadClient(id: string, scope: { userId: string; admin: boolean }) {
  const [c] = await db.select().from(clients).where(eq(clients.id, id));
  if (!c || (!scope.admin && c.userId !== scope.userId)) return null;
  return c;
}

const WHO = z.enum(["towngrid", "owner", "both"]);

const itemPatch = z.object({
  status: z.enum(["todo", "waiting_owner", "done", "skipped"]).optional(),
  proofNote: z.string().max(2000).nullable().optional(),
  proofUrl: z.string().trim().max(1000).nullable().optional()
    .refine(v => !v || /^https?:\/\//i.test(v), "The proof link must start with http:// or https://"),
});

const templateInput = z.array(z.object({
  id: z.string().optional(),
  section: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(300),
  who: WHO,
  ownerStep: z.string().trim().max(300).nullable().optional(),
  planned: z.boolean(),
  active: z.boolean(),
  siteMode: z.enum(["towngrid_site", "keep_site"]).nullable().optional(),
})).max(200);

export function registerClientRoutes(app: Express, isAuthenticated: RequestHandler, isAdmin: RequestHandler) {
  seedChecklist().then(upgradeChecklistDec2).then(backfillClients).catch(err => console.error("[Clients] startup failed:", err));

  // List: one row per client with progress and what's next (current website path only).
  app.get("/api/clients", isAuthenticated, async (req: any, res) => {
    const scope = await scopeFor(req);
    const rows = await db.select({ client: clients, contact: contacts, deal: deals }).from(clients)
      .innerJoin(contacts, eq(contacts.id, clients.contactId))
      .leftJoin(deals, eq(deals.id, clients.dealId))
      .where(scope.admin ? undefined : eq(clients.userId, scope.userId))
      .orderBy(desc(clients.startedAt));
    const modes = new Map(rows.map(r => [r.client.id, r.client.websiteMode]));
    const items = await itemsWithPath(rows.map(r => r.client.id), modes);
    const lastContact = await lastContactFor(rows.map(r => r.client)).catch(() => new Map<string, string>());
    res.json(rows.map(({ client, contact, deal }) => {
      const mine = items.filter(i => i.clientId === client.id && !i.previousPath);
      const next = nextUp(mine);
      return {
        ...client,
        business: contact.company || [contact.firstName, contact.lastName].filter(Boolean).join(" ") || "(no name)",
        city: contact.city, industryType: contact.industryType, plan: deal?.plan ?? null,
        day: clientDay(client.startedAt),
        progress: checklistProgress(mine),
        waitingOnOwner: mine.filter(i => i.status === "waiting_owner").length,
        accessFlags: accessFlags(client.techProfile as TechProfile | null).length,
        techDone: !!client.techProfile,
        nextTowngrid: next.towngrid?.title ?? null,
        nextOwner: next.owner?.title ?? null,
        lastContactAt: lastContact.get(client.id) ?? null,
      };
    }));
  });

  // One client: details and its checklist.
  app.get("/api/clients/:id", isAuthenticated, async (req: any, res) => {
    const client = await loadClient(req.params.id, await scopeFor(req));
    if (!client) return res.status(404).json({ message: "Client not found" });
    const [contact] = await db.select().from(contacts).where(eq(contacts.id, client.contactId));
    const [deal] = client.dealId ? await db.select().from(deals).where(eq(deals.id, client.dealId)) : [];
    const items = await itemsWithPath([client.id], new Map([[client.id, client.websiteMode]]));
    const current = items.filter(i => !i.previousPath);
    const next = nextUp(current);
    res.json({
      client, contact, deal: deal ?? null, items,
      day: clientDay(client.startedAt), progress: checklistProgress(current),
      nextTowngridId: next.towngrid?.id ?? null, nextOwnerId: next.owner?.id ?? null,
    });
  });

  // Pause, re-activate or end a client, or switch its website path.
  app.patch("/api/clients/:id", isAuthenticated, async (req: any, res) => {
    const client = await loadClient(req.params.id, await scopeFor(req));
    if (!client) return res.status(404).json({ message: "Client not found" });
    const parsed = z.object({
      status: z.enum(["active", "paused", "ended"]).optional(),
      websiteMode: z.enum(["towngrid_site", "keep_site"]).optional(),
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Check the values." });
    const { status, websiteMode } = parsed.data;

    await db.transaction(async tx => {
      if (status) await tx.update(clients).set({ status, endedAt: status === "ended" ? new Date() : null }).where(eq(clients.id, client.id));
      if (websiteMode && websiteMode !== client.websiteMode) {
        await tx.update(clients).set({ websiteMode }).where(eq(clients.id, client.id));
        const rows = await tx.select({ item: clientChecklist, siteMode: checklistItems.siteMode }).from(clientChecklist)
          .leftJoin(checklistItems, eq(checklistItems.id, clientChecklist.templateId))
          .where(eq(clientChecklist.clientId, client.id));
        // Old-path items: untouched ones go; done ones or ones with a note stay, marked "previous website path".
        const drop = rows.filter(r => !onCurrentPath(r.siteMode, websiteMode) && !keepAfterSwitch(r.item)).map(r => r.item.id);
        if (drop.length) await tx.delete(clientChecklist).where(inArray(clientChecklist.id, drop));
        // New-path items the client doesn't have yet.
        const have = new Set(rows.map(r => r.item.templateId).filter(Boolean));
        const add = (await tx.select().from(checklistItems)
          .where(and(eq(checklistItems.active, true), eq(checklistItems.planned, false), eq(checklistItems.siteMode, websiteMode))))
          .filter(t => !have.has(t.id));
        if (add.length) {
          await tx.insert(clientChecklist).values(add.map(t => ({
            clientId: client.id, templateId: t.id, section: t.section, title: t.title, who: t.who, ownerStep: t.ownerStep, sortOrder: t.sortOrder,
          })));
        }
      }
    });
    const userId = req.user.claims.sub as string;
    if (status && status !== client.status) await logTimeline({ clientId: client.id, kind: "status", actor: "seann", text: `Client status: ${CLIENT_STATUS_LABELS[client.status as ClientStatus] ?? client.status} → ${CLIENT_STATUS_LABELS[status]}`, createdBy: userId });
    if (websiteMode && websiteMode !== client.websiteMode) await logTimeline({ clientId: client.id, kind: "status", actor: "seann", text: `Website path: ${WEBSITE_MODE_LABELS[client.websiteMode as WebsiteMode] ?? client.websiteMode} → ${WEBSITE_MODE_LABELS[websiteMode]}`, createdBy: userId });
    const [updated] = await db.select().from(clients).where(eq(clients.id, client.id));
    res.json(updated);
  });

  // Tick off a checklist item (with an optional note or proof link).
  app.patch("/api/clients/:id/items/:itemId", isAuthenticated, async (req: any, res) => {
    const scope = await scopeFor(req);
    const client = await loadClient(req.params.id, scope);
    if (!client) return res.status(404).json({ message: "Client not found" });
    const parsed = itemPatch.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0]?.message ?? "Check the values." });
    const patch: Record<string, unknown> = { ...parsed.data, updatedAt: new Date() };
    if (parsed.data.status === "done") { patch.doneAt = new Date(); patch.doneBy = scope.userId; }
    else if (parsed.data.status) { patch.doneAt = null; patch.doneBy = null; }
    const [cur] = await db.select({ status: clientChecklist.status }).from(clientChecklist)
      .where(and(eq(clientChecklist.id, req.params.itemId), eq(clientChecklist.clientId, client.id)));
    // 7d: the reminder clock starts when a step is set to "Waiting on owner" by hand too.
    if (parsed.data.status === "waiting_owner") {
      if (cur && cur.status !== "waiting_owner") patch.waitingSince = new Date();
    } else if (parsed.data.status === "todo") patch.waitingSince = null;
    if (cur?.status === "done" && parsed.data.status === "done") { delete patch.doneAt; delete patch.doneBy; }
    const [row] = await db.update(clientChecklist).set(patch)
      .where(and(eq(clientChecklist.id, req.params.itemId), eq(clientChecklist.clientId, client.id))).returning();
    if (!row) return res.status(404).json({ message: "Checklist item not found" });
    // 7f: the timeline records every status change and who made it.
    if (parsed.data.status && cur && cur.status !== parsed.data.status) {
      await logTimeline({ clientId: client.id, kind: "checklist", actor: "seann", checklistRowId: row.id, text: checklistLine(row.title, parsed.data.status as ChecklistStatus), meta: { status: parsed.data.status, from: cur.status }, createdBy: scope.userId });
    }
    res.json(row);
  });

  // Add a one-off item to one client's list.
  app.post("/api/clients/:id/items", isAuthenticated, async (req: any, res) => {
    const client = await loadClient(req.params.id, await scopeFor(req));
    if (!client) return res.status(404).json({ message: "Client not found" });
    const parsed = z.object({ title: z.string().trim().min(1).max(300), who: WHO }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Type the item first." });
    const last = await db.select({ s: clientChecklist.sortOrder }).from(clientChecklist)
      .where(eq(clientChecklist.clientId, client.id)).orderBy(desc(clientChecklist.sortOrder)).limit(1);
    const [row] = await db.insert(clientChecklist).values({
      clientId: client.id, section: "Added for this client", title: parsed.data.title, who: parsed.data.who,
      sortOrder: (last[0]?.s ?? 0) + 1,
    }).returning();
    res.json(row);
  });

  // Setup questionnaire: your tech (Dec 3). Only known questions and allowed choices are kept;
  // code-like numbers are hidden from the free-text answers. Never passwords.
  app.put("/api/clients/:id/tech", isAuthenticated, async (req: any, res) => {
    const scope = await scopeFor(req);
    const client = await loadClient(req.params.id, scope);
    if (!client) return res.status(404).json({ message: "Client not found" });
    const raw = (req.body?.answers && typeof req.body.answers === "object") ? req.body.answers : {};
    const answers = cleanTechAnswers(raw);
    for (const k of ["headache", "wish"]) if (typeof answers[k] === "string") answers[k] = redactCodes(answers[k] as string);
    const other = typeof req.body?.aiToolsOther === "string" ? redactCodes(req.body.aiToolsOther.trim().slice(0, 100)) : "";
    const before = client.techProfile as TechProfile | null;
    const profile: TechProfile = {
      answers, ...(other && Array.isArray(answers.aiTools) && answers.aiTools.includes("Other") ? { aiToolsOther: other } : {}),
      updatedAt: new Date().toISOString(), updatedBy: scope.userId,
      // Keep the record of when the owner sent and changed it.
      ...(before?.ownerFirstSentAt ? { ownerFirstSentAt: before.ownerFirstSentAt } : before?.updatedBy === "owner" ? { ownerFirstSentAt: before.updatedAt } : {}),
      ...(before?.ownerChangedAt ? { ownerChangedAt: before.ownerChangedAt, ownerChanges: before.ownerChanges } : {}),
    };
    const [updated] = await db.update(clients).set({ techProfile: profile }).where(eq(clients.id, client.id)).returning();
    res.json(updated);
  });

  // "Client needs": answers to 15 and 16 from every client, newest first, for the monthly review.
  app.get("/api/client-needs", isAuthenticated, async (req: any, res) => {
    const scope = await scopeFor(req);
    const rows = await db.select({ client: clients, contact: contacts }).from(clients)
      .innerJoin(contacts, eq(contacts.id, clients.contactId))
      .where(scope.admin ? undefined : eq(clients.userId, scope.userId));
    const needs = rows.map(({ client, contact }) => {
      const profile = client.techProfile as TechProfile | null;
      return {
        clientId: client.id,
        business: contact.company || [contact.firstName, contact.lastName].filter(Boolean).join(" ") || "(no name)",
        status: client.status,
        answeredAt: profile?.updatedAt ?? null,
        ...clientNeeds(profile),
      };
    }).filter(n => n.headache || n.wish)
      .sort((a, b) => String(b.answeredAt ?? "").localeCompare(String(a.answeredAt ?? "")));
    res.json(needs);
  });

  // ── Step 7b: the client's accounts (no passwords, ever) ─────────────────────
  const accountInput = z.object({
    platform: z.string().trim().min(1).max(80),
    accountName: z.string().trim().max(200).nullable().optional(),
    login: z.string().trim().max(200).nullable().optional(),
    owner: z.enum(["business", "someone_else", "not_sure"]).optional(),
    towngridAccess: z.enum(["none", "manager", "admin", "editor", "other"]).optional(),
    accessSince: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    twoStep: z.string().trim().max(200).nullable().optional(),
    passwordLocation: z.string().trim().max(200).nullable().optional(),
    notes: z.string().max(2000).nullable().optional(),
  });
  const toRow = (d: z.infer<typeof accountInput>) => ({
    ...d,
    accessSince: d.accessSince === undefined ? undefined : d.accessSince ? new Date(`${d.accessSince}T12:00:00`) : null,
    notes: d.notes === undefined ? undefined : d.notes ? redactCodes(d.notes) : null,
    updatedAt: new Date(),
  });

  app.get("/api/clients/:id/accounts", isAuthenticated, async (req: any, res) => {
    const client = await loadClient(req.params.id, await scopeFor(req));
    if (!client) return res.status(404).json({ message: "Client not found" });
    res.json(await db.select().from(clientAccounts).where(eq(clientAccounts.clientId, client.id)).orderBy(asc(clientAccounts.sortOrder), asc(clientAccounts.createdAt)));
  });

  app.post("/api/clients/:id/accounts", isAuthenticated, async (req: any, res) => {
    const client = await loadClient(req.params.id, await scopeFor(req));
    if (!client) return res.status(404).json({ message: "Client not found" });
    const existing = await db.select({ platform: clientAccounts.platform, sortOrder: clientAccounts.sortOrder }).from(clientAccounts).where(eq(clientAccounts.clientId, client.id));
    let next = existing.reduce((m, r) => Math.max(m, r.sortOrder), 0) + 1;
    if (req.body?.usual === true) {
      // "Add the usual accounts": one empty row per usual platform the client doesn't have yet.
      const have = new Set(existing.map(r => r.platform));
      const add = USUAL_ACCOUNTS.filter(p => !have.has(p));
      if (add.length) await db.insert(clientAccounts).values(add.map(platform => ({ clientId: client.id, platform, sortOrder: next++ })));
      if (add.length) await logTimeline({ clientId: client.id, kind: "account", actor: "seann", text: `Accounts added: ${add.join(", ")}`, createdBy: req.user.claims.sub });
      return res.json({ added: add.length });
    }
    const parsed = accountInput.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Pick the platform first." });
    const [row] = await db.insert(clientAccounts).values({ ...toRow(parsed.data), clientId: client.id, platform: parsed.data.platform, sortOrder: next } as any).returning();
    await logTimeline({ clientId: client.id, kind: "account", actor: "seann", text: `Account added: ${row.platform}`, createdBy: req.user.claims.sub });
    res.json(row);
  });

  app.patch("/api/clients/:id/accounts/:accountId", isAuthenticated, async (req: any, res) => {
    const client = await loadClient(req.params.id, await scopeFor(req));
    if (!client) return res.status(404).json({ message: "Client not found" });
    const parsed = accountInput.partial().extend({ accessRemoved: z.boolean().optional() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Check the values." });
    const { accessRemoved, ...rest } = parsed.data;
    const set: Record<string, unknown> = toRow(rest as any);
    for (const k of Object.keys(set)) if (set[k] === undefined) delete set[k];
    if (accessRemoved !== undefined) set.accessRemovedAt = accessRemoved ? new Date() : null;
    const [prev] = await db.select().from(clientAccounts).where(and(eq(clientAccounts.id, req.params.accountId), eq(clientAccounts.clientId, client.id)));
    const [row] = await db.update(clientAccounts).set(set)
      .where(and(eq(clientAccounts.id, req.params.accountId), eq(clientAccounts.clientId, client.id))).returning();
    if (!row) return res.status(404).json({ message: "Account not found" });
    // 7f: TownGrid's access changing is part of the client's story.
    const acc = (v: string | null | undefined) => ACCESS_LABELS[(v ?? "none") as TownGridAccess] ?? v;
    if (prev && rest.towngridAccess !== undefined && rest.towngridAccess !== prev.towngridAccess) {
      await logTimeline({ clientId: client.id, kind: "account", actor: "seann", text: `Account: ${row.platform} · TownGrid access ${acc(prev.towngridAccess)} → ${acc(row.towngridAccess)}`, createdBy: req.user.claims.sub });
    }
    if (prev && accessRemoved !== undefined && !!prev.accessRemovedAt !== accessRemoved) {
      await logTimeline({ clientId: client.id, kind: "account", actor: "seann", text: `Account: ${row.platform} · TownGrid's access ${accessRemoved ? "removed" : "marked as not removed"}`, createdBy: req.user.claims.sub });
    }
    res.json(row);
  });

  app.delete("/api/clients/:id/accounts/:accountId", isAuthenticated, async (req: any, res) => {
    const client = await loadClient(req.params.id, await scopeFor(req));
    if (!client) return res.status(404).json({ message: "Client not found" });
    const gone = await db.delete(clientAccounts).where(and(eq(clientAccounts.id, req.params.accountId), eq(clientAccounts.clientId, client.id))).returning({ platform: clientAccounts.platform });
    if (gone.length) await logTimeline({ clientId: client.id, kind: "account", actor: "seann", text: `Account removed from the list: ${gone[0].platform}`, createdBy: req.user.claims.sub });
    res.json({ ok: true });
  });

  // The master checklist (Settings).
  app.get("/api/checklist-items", isAuthenticated, async (_req, res) => {
    res.json(await db.select().from(checklistItems).orderBy(asc(checklistItems.sortOrder)));
  });

  // Saves the master list in the order given. Items left out are switched off, never deleted,
  // so existing clients' copies keep their link. Existing clients keep their own list.
  app.put("/api/admin/checklist-items", isAdmin, async (req, res) => {
    const parsed = templateInput.safeParse(req.body?.items);
    if (!parsed.success) return res.status(400).json({ message: "Every item needs a section and a title." });
    await db.transaction(async tx => {
      const keep = new Set<string>();
      for (const [i, item] of parsed.data.entries()) {
        const values = {
          section: item.section, title: item.title, who: item.who, ownerStep: item.ownerStep || null,
          planned: item.planned, active: item.active, sortOrder: i * 10, siteMode: item.siteMode ?? null,
        };
        if (item.id) {
          const [u] = await tx.update(checklistItems).set(values).where(eq(checklistItems.id, item.id)).returning({ id: checklistItems.id });
          if (u) { keep.add(u.id); continue; }
        }
        const [n] = await tx.insert(checklistItems).values(values).returning({ id: checklistItems.id });
        keep.add(n.id);
      }
      const all = await tx.select({ id: checklistItems.id }).from(checklistItems);
      const gone = all.map(r => r.id).filter(id => !keep.has(id));
      if (gone.length) await tx.update(checklistItems).set({ active: false }).where(inArray(checklistItems.id, gone));
    });
    res.json(await db.select().from(checklistItems).orderBy(asc(checklistItems.sortOrder)));
  });
}
