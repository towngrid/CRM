// Step 7c-1: before-and-after snapshots for clients (docs/STEP-7C-PLAN.md).
// The day-1 "before" comes free from the Business Search record when there is one. Fresh checks
// and "Find on Google" use SerpAPI credits and only run when Seann clicks (cost shown first).
// Search results only; the only page opened is the business's own website.
import type { Express, RequestHandler } from "express";
import { and, asc, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "./db";
import { businessLeads, clientSnapshots, clients, contacts, type Client } from "@shared/schema";
import { BEFORE_MAX_AGE_DAYS, checkDue, factsFromLead, leadFactsDate, type SnapshotFacts } from "@shared/clientSnapshots";
import { profileCheck } from "./businessSearch/pass2";
import { serpRequest, SerpBudgetStop } from "./businessSearch/serp";
import { checkWebsite } from "./businessSearch/website";
import { loadClient, scopeFor } from "./clients";

/** Credits a fresh check can use: place details, reviews, owner photos, sometimes the posts list. */
export const CHECK_CREDITS = { usual: 3, most: 4 } as const;
export const FIND_CREDITS = 1;

/** The Business Search record that became this client, if any. */
async function leadFor(contactId: string) {
  const [lead] = await db.select().from(businessLeads).where(eq(businessLeads.contactId, contactId)).orderBy(desc(businessLeads.approvedAt)).limit(1);
  return lead ?? null;
}

/** Saves the free "before" from Business Search (once) and links the Google listing. */
export async function beforeFromBusinessSearch(client: Client): Promise<boolean> {
  const lead = await leadFor(client.contactId);
  if (!lead) return false;
  if (!client.googlePlaceId && lead.googlePlaceId) {
    await db.update(clients).set({ googlePlaceId: lead.googlePlaceId }).where(eq(clients.id, client.id));
  }
  const [existing] = await db.select({ id: clientSnapshots.id }).from(clientSnapshots)
    .where(and(eq(clientSnapshots.clientId, client.id), eq(clientSnapshots.kind, "before")));
  if (existing) return false;
  const takenAt = leadFactsDate(lead) ?? lead.approvedAt ?? new Date();
  await db.insert(clientSnapshots).values({
    clientId: client.id, takenAt, kind: "before", source: "business_search", facts: factsFromLead(lead), creditsUsed: 0,
  });
  return true;
}

/** At startup and for new clients: every client gets its free "before" when Business Search has one. */
export async function backfillBefores(): Promise<void> {
  const all = await db.select().from(clients);
  let made = 0;
  for (const c of all) if (await beforeFromBusinessSearch(c).catch(() => false)) made++;
  if (made) console.log(`[Clients] Saved the free "before" for ${made} client(s) from Business Search.`);
}

/** A fresh check of the client's Google profile and website (costs credits). */
export async function freshCheck(client: Client): Promise<{ snapshotId: string; credits: number }> {
  if (!client.googlePlaceId) throw new Error("Link the Google listing first (Find on Google).");
  const [contact] = await db.select().from(contacts).where(eq(contacts.id, client.contactId));
  const counter = { credits: 0, cached: 0 };
  const { pass2, place } = await profileCheck({ placeId: client.googlePlaceId }, params => serpRequest(`client:${client.id}`, params, { fresh: true, counter }));
  const site = await checkWebsite(place.website ?? contact?.websiteUrl ?? null, place.website ? "google" : "search").catch(() => null);
  const w = site?.website;
  const onSite = site?.socialLinks ?? {};
  const facts: SnapshotFacts = {
    google: {
      claimed: !pass2.unclaimed, rating: place.rating, reviewCount: place.reviewCount,
      ownerRepliesOfNewest10: pass2.ownerRepliesOfNewest10, reviewsChecked: pass2.reviewsChecked,
      unansweredBadReview: pass2.unansweredBadReview, newestUpdateDate: pass2.newestUpdateDate,
      postsFound: pass2.postsFound, ownerPhotoCount: pass2.ownerPhotoCount, newestReviewDate: pass2.newestReviewDate,
    },
    website: {
      url: w?.url ?? null, loads: w?.url ? w.loads : null, phoneFriendly: w?.url ? w.phoneFriendly : null,
      copyrightYear: w?.copyrightYear ?? null, googleButton: place.website ? (w?.googleButton ?? null) : "missing",
    },
    // Social is only measured here when the website links to it (no extra searches).
    social: {
      facebook: (onSite as any).facebook ? true : null,
      instagram: (onSite as any).instagram ? true : null,
      linkedFromWebsite: w?.loads === "yes" ? !!((onSite as any).facebook || (onSite as any).instagram) : null,
    },
  };
  const [before] = await db.select({ id: clientSnapshots.id }).from(clientSnapshots)
    .where(and(eq(clientSnapshots.clientId, client.id), eq(clientSnapshots.kind, "before")));
  const [row] = await db.insert(clientSnapshots).values({
    clientId: client.id, takenAt: new Date(), kind: before ? "monthly" : "before", source: "fresh_check", facts, creditsUsed: counter.credits,
  }).returning({ id: clientSnapshots.id });
  console.log(`[Clients] Fresh check done (${counter.credits} credit(s)).`);
  return { snapshotId: row.id, credits: counter.credits };
}

const errorMessage = (e: unknown) => (e instanceof SerpBudgetStop ? e.message : e instanceof Error ? e.message : "The check didn't work.");

export function registerClientSnapshotRoutes(app: Express, isAuthenticated: RequestHandler) {
  backfillBefores().catch(err => console.error("[Clients] before backfill failed:", err));

  app.get("/api/clients/:id/snapshots", isAuthenticated, async (req: any, res) => {
    const client = await loadClient(req.params.id, await scopeFor(req));
    if (!client) return res.status(404).json({ message: "Client not found" });
    const snapshots = await db.select().from(clientSnapshots).where(eq(clientSnapshots.clientId, client.id)).orderBy(asc(clientSnapshots.takenAt));
    const before = snapshots.find(s => s.kind === "before") ?? null;
    const beforeAgeAtStart = before ? Math.round((new Date(client.startedAt).getTime() - new Date(before.takenAt).getTime()) / 86_400_000) : null;
    res.json({
      googlePlaceId: client.googlePlaceId, snapshots,
      beforeIsOld: beforeAgeAtStart != null && beforeAgeAtStart > BEFORE_MAX_AGE_DAYS, beforeAgeAtStart,
      due: checkDue(snapshots.length ? snapshots[snapshots.length - 1].takenAt : null),
      costs: { check: CHECK_CREDITS, find: FIND_CREDITS },
    });
  });

  // Find on Google (1 credit): candidates by business name and town, for Seann to pick.
  app.post("/api/clients/:id/find-google", isAuthenticated, async (req: any, res) => {
    const client = await loadClient(req.params.id, await scopeFor(req));
    if (!client) return res.status(404).json({ message: "Client not found" });
    const [contact] = await db.select().from(contacts).where(eq(contacts.id, client.contactId));
    const q = [contact?.company, contact?.city, contact?.state].filter(Boolean).join(" ").trim();
    if (!contact?.company || !contact.city) return res.status(400).json({ message: "Add the business name and city to the contact first." });
    try {
      const counter = { credits: 0, cached: 0 };
      const data = await serpRequest(`client:${client.id}`, { engine: "google_maps", type: "search", q, hl: "en", gl: "us" }, { counter });
      const list = Array.isArray(data?.local_results) ? data.local_results : data?.place_results ? [data.place_results] : [];
      res.json({
        credits: counter.credits,
        candidates: list.slice(0, 5).map((r: any) => ({
          placeId: r.place_id ?? null, title: r.title ?? "", address: r.address ?? "", rating: r.rating ?? null, reviews: r.reviews ?? null, website: r.website ?? null,
        })).filter((c: any) => c.placeId),
      });
    } catch (e) {
      res.status(400).json({ message: errorMessage(e) });
    }
  });

  app.put("/api/clients/:id/google-listing", isAuthenticated, async (req: any, res) => {
    const client = await loadClient(req.params.id, await scopeFor(req));
    if (!client) return res.status(404).json({ message: "Client not found" });
    const parsed = z.object({ placeId: z.string().trim().min(5).max(300) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Pick a listing." });
    await db.update(clients).set({ googlePlaceId: parsed.data.placeId }).where(eq(clients.id, client.id));
    res.json({ ok: true });
  });

  // One fresh check now (about 3 credits, at most 4).
  app.post("/api/clients/:id/check", isAuthenticated, async (req: any, res) => {
    const client = await loadClient(req.params.id, await scopeFor(req));
    if (!client) return res.status(404).json({ message: "Client not found" });
    try { res.json(await freshCheck(client)); }
    catch (e) { res.status(400).json({ message: errorMessage(e) }); }
  });

  // Monthly checks due: active clients with a linked listing whose newest snapshot is 30+ days old.
  app.get("/api/client-checks-due", isAuthenticated, async (req: any, res) => {
    const scope = await scopeFor(req);
    const list = await db.select({ client: clients, contact: contacts }).from(clients)
      .innerJoin(contacts, eq(contacts.id, clients.contactId))
      .where(and(eq(clients.status, "active"), isNotNull(clients.googlePlaceId), ...(scope.admin ? [] : [eq(clients.userId, scope.userId)])));
    const ids = list.map(r => r.client.id);
    const snaps = ids.length ? await db.select({ clientId: clientSnapshots.clientId, takenAt: clientSnapshots.takenAt }).from(clientSnapshots).where(inArray(clientSnapshots.clientId, ids)) : [];
    const due = list.filter(r => {
      const newest = snaps.filter(s => s.clientId === r.client.id).map(s => new Date(s.takenAt).getTime()).sort().pop();
      return checkDue(newest ? new Date(newest) : null);
    }).map(r => ({ id: r.client.id, business: r.contact.company ?? "(no name)" }));
    res.json({ due, estimate: { usual: due.length * CHECK_CREDITS.usual, most: due.length * CHECK_CREDITS.most } });
  });

  // Run the monthly checks Seann picked (at most 10 at a time).
  app.post("/api/client-checks", isAuthenticated, async (req: any, res) => {
    const scope = await scopeFor(req);
    const parsed = z.object({ clientIds: z.array(z.string()).min(1).max(10) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Pick 1 to 10 clients." });
    const results: { id: string; ok: boolean; credits: number; message?: string }[] = [];
    for (const id of parsed.data.clientIds) {
      const client = await loadClient(id, scope);
      if (!client) { results.push({ id, ok: false, credits: 0, message: "Client not found" }); continue; }
      try { const r = await freshCheck(client); results.push({ id, ok: true, credits: r.credits }); }
      catch (e) { results.push({ id, ok: false, credits: 0, message: errorMessage(e) }); if (e instanceof SerpBudgetStop) break; }
    }
    res.json({ results, credits: results.reduce((s, r) => s + r.credits, 0) });
  });
}
