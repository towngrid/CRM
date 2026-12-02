// Step 7a: clients and their 30-day checklist (docs/STEP-7-CLIENTS-SPEC.md).
// A deal moving to Won creates the client (storage.updateDeal calls ensureClientForDeal).
import type { Express, RequestHandler } from "express";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "./db";
import { checklistItems, clientChecklist, clients, contacts, deals, users } from "@shared/schema";
import { DEFAULT_CHECKLIST, checklistProgress, clientDay, nextUp } from "@shared/clients";

/** Fills the master checklist the first time (only when it's empty). */
export async function seedChecklist(): Promise<void> {
  const existing = await db.select({ id: checklistItems.id }).from(checklistItems).limit(1);
  if (existing.length) return;
  await db.insert(checklistItems).values(DEFAULT_CHECKLIST.map((item, i) => ({
    section: item.section, title: item.title, who: item.who, ownerStep: item.ownerStep ?? null,
    planned: !!item.planned, active: true, sortOrder: i,
  })));
  console.log(`[Clients] Added the ${DEFAULT_CHECKLIST.length}-item 30-day checklist.`);
}

/** Creates the client and its checklist copy for a won deal (does nothing if the business is already a client). */
export async function ensureClientForDeal(dealId: string): Promise<string | null> {
  const [deal] = await db.select().from(deals).where(eq(deals.id, dealId));
  if (!deal || deal.stage !== "won" || !deal.contactId) return null;
  return db.transaction(async tx => {
    const [existing] = await tx.select({ id: clients.id }).from(clients).where(eq(clients.contactId, deal.contactId!));
    if (existing) return existing.id;
    const [client] = await tx.insert(clients).values({
      userId: deal.userId, contactId: deal.contactId!, dealId: deal.id, startedAt: deal.wonDate ?? new Date(),
    }).onConflictDoNothing({ target: clients.contactId }).returning({ id: clients.id });
    if (!client) return null;
    const template = await tx.select().from(checklistItems)
      .where(and(eq(checklistItems.active, true), eq(checklistItems.planned, false)))
      .orderBy(asc(checklistItems.sortOrder));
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

// ── Routes ──────────────────────────────────────────────────────────────────
async function scopeFor(req: any): Promise<{ userId: string; admin: boolean }> {
  const userId = req.user.claims.sub as string;
  const [u] = await db.select({ role: users.role }).from(users).where(eq(users.id, userId));
  return { userId, admin: u?.role === "admin" };
}

async function loadClient(id: string, scope: { userId: string; admin: boolean }) {
  const [c] = await db.select().from(clients).where(eq(clients.id, id));
  if (!c || (!scope.admin && c.userId !== scope.userId)) return null;
  return c;
}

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
  who: z.enum(["towngrid", "owner"]),
  ownerStep: z.string().trim().max(300).nullable().optional(),
  planned: z.boolean(),
  active: z.boolean(),
})).max(200);

export function registerClientRoutes(app: Express, isAuthenticated: RequestHandler, isAdmin: RequestHandler) {
  seedChecklist().then(backfillClients).catch(err => console.error("[Clients] startup failed:", err));

  // List: one row per client with progress and what's next.
  app.get("/api/clients", isAuthenticated, async (req: any, res) => {
    const scope = await scopeFor(req);
    const rows = await db.select({ client: clients, contact: contacts, deal: deals }).from(clients)
      .innerJoin(contacts, eq(contacts.id, clients.contactId))
      .leftJoin(deals, eq(deals.id, clients.dealId))
      .where(scope.admin ? undefined : eq(clients.userId, scope.userId))
      .orderBy(desc(clients.startedAt));
    const ids = rows.map(r => r.client.id);
    const items = ids.length ? await db.select().from(clientChecklist).where(inArray(clientChecklist.clientId, ids)) : [];
    res.json(rows.map(({ client, contact, deal }) => {
      const mine = items.filter(i => i.clientId === client.id);
      const next = nextUp(mine);
      return {
        ...client,
        business: contact.company || [contact.firstName, contact.lastName].filter(Boolean).join(" ") || "(no name)",
        city: contact.city, industryType: contact.industryType, plan: deal?.plan ?? null,
        day: clientDay(client.startedAt),
        progress: checklistProgress(mine),
        waitingOnOwner: mine.filter(i => i.status === "waiting_owner").length,
        nextTowngrid: next.towngrid?.title ?? null,
        nextOwner: next.owner?.title ?? null,
      };
    }));
  });

  // One client: details and its checklist.
  app.get("/api/clients/:id", isAuthenticated, async (req: any, res) => {
    const client = await loadClient(req.params.id, await scopeFor(req));
    if (!client) return res.status(404).json({ message: "Client not found" });
    const [contact] = await db.select().from(contacts).where(eq(contacts.id, client.contactId));
    const [deal] = client.dealId ? await db.select().from(deals).where(eq(deals.id, client.dealId)) : [];
    const items = await db.select().from(clientChecklist).where(eq(clientChecklist.clientId, client.id)).orderBy(asc(clientChecklist.sortOrder));
    const next = nextUp(items);
    res.json({
      client, contact, deal: deal ?? null, items,
      day: clientDay(client.startedAt), progress: checklistProgress(items),
      nextTowngridId: next.towngrid?.id ?? null, nextOwnerId: next.owner?.id ?? null,
    });
  });

  // Pause, re-activate or end a client.
  app.patch("/api/clients/:id", isAuthenticated, async (req: any, res) => {
    const client = await loadClient(req.params.id, await scopeFor(req));
    if (!client) return res.status(404).json({ message: "Client not found" });
    const parsed = z.object({ status: z.enum(["active", "paused", "ended"]) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Pick Active, Paused or Ended." });
    const [updated] = await db.update(clients).set({
      status: parsed.data.status, endedAt: parsed.data.status === "ended" ? new Date() : null,
    }).where(eq(clients.id, client.id)).returning();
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
    const [row] = await db.update(clientChecklist).set(patch)
      .where(and(eq(clientChecklist.id, req.params.itemId), eq(clientChecklist.clientId, client.id))).returning();
    if (!row) return res.status(404).json({ message: "Checklist item not found" });
    res.json(row);
  });

  // Add a one-off item to one client's list.
  app.post("/api/clients/:id/items", isAuthenticated, async (req: any, res) => {
    const client = await loadClient(req.params.id, await scopeFor(req));
    if (!client) return res.status(404).json({ message: "Client not found" });
    const parsed = z.object({ title: z.string().trim().min(1).max(300), who: z.enum(["towngrid", "owner"]) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Type the item first." });
    const last = await db.select({ s: clientChecklist.sortOrder }).from(clientChecklist)
      .where(eq(clientChecklist.clientId, client.id)).orderBy(desc(clientChecklist.sortOrder)).limit(1);
    const [row] = await db.insert(clientChecklist).values({
      clientId: client.id, section: "Added for this client", title: parsed.data.title, who: parsed.data.who,
      sortOrder: (last[0]?.s ?? 0) + 1,
    }).returning();
    res.json(row);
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
        const values = { section: item.section, title: item.title, who: item.who, ownerStep: item.ownerStep || null, planned: item.planned, active: item.active, sortOrder: i };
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
