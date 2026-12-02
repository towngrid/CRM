// A made-up test business for trying things safely (Seann, Dec 2): Seq Test, the Research tab,
// Pipeline stages, and Clients (move its deal to Won). Created only when Seann clicks the button in
// Settings, never automatically, so deleting it keeps it deleted.
// Safety: every name starts with "TEST", the email is the admin's own address, the website is
// example.com (a domain reserved for examples), and the phone is a 555 fictional number.
import type { Express, RequestHandler } from "express";
import { and, eq } from "drizzle-orm";
import { db } from "./db";
import { contacts, deals, users } from "@shared/schema";
import { EMPTY_RESEARCH } from "@shared/research";
import { z } from "zod";
import { storage } from "./storage";

/** The test business's email for this admin (Seq Test may send there too). */
export async function testBusinessEmail(userId: string): Promise<string | null> {
  const [c] = await db.select({ email: contacts.email }).from(contacts)
    .where(and(eq(contacts.userId, userId), eq(contacts.company, TEST_BUSINESS), eq(contacts.leadSource, "TEST record")));
  return c?.email?.toLowerCase() ?? null;
}

export const TEST_BUSINESS = "TEST Sample Pizzeria";

export function registerTestCustomerRoutes(app: Express, isAdmin: RequestHandler) {
  async function find(userId: string) {
    const [contact] = await db.select().from(contacts).where(and(eq(contacts.userId, userId), eq(contacts.company, TEST_BUSINESS)));
    if (!contact) return null;
    const [deal] = await db.select().from(deals).where(eq(deals.contactId, contact.id));
    return { contactId: contact.id, dealId: deal?.id ?? null };
  }

  app.get("/api/admin/test-customer", isAdmin, async (req: any, res) => {
    res.json({ name: TEST_BUSINESS, existing: await find(req.user.claims.sub) });
  });

  app.post("/api/admin/test-customer", isAdmin, async (req: any, res) => {
    const userId = req.user.claims.sub as string;
    const existing = await find(userId);
    if (existing) return res.json({ name: TEST_BUSINESS, existing, created: false });
    const [me] = await db.select().from(users).where(eq(users.id, userId));
    if (!me?.email) return res.status(400).json({ message: "Your account has no email address." });
    // Seann may give his own personal email and cell for the test person (Dec 2). They're typed in
    // Settings and saved only in the database, never in the code.
    const input = z.object({
      email: z.string().trim().email().optional().or(z.literal("")),
      phone: z.string().trim().max(30).optional().or(z.literal("")),
    }).safeParse(req.body ?? {});
    if (!input.success) return res.status(400).json({ message: "That email address doesn't look right." });
    const email = input.data.email || me.email;
    const phone = input.data.phone || "(516) 555-0100";

    const [contact] = await db.insert(contacts).values({
      userId,
      firstName: "Sam",
      lastName: "Testowner",
      company: TEST_BUSINESS,
      email, // Seann's own address: a test can never reach a real business
      phone,
      address: "1 Test Street",
      city: "Glen Cove",
      state: "NY",
      zipCode: "11542",
      websiteUrl: "https://example.com",
      hasWebsite: "Yes",
      leadSource: "TEST record",
      leadList: "get_seen",
      leadType: "website_no_social",
      industryGroup: "Food",
      industryType: "Pizzerias",
      notes: "Made-up test business for trying the CRM. Not a real customer. Safe to change or delete.",
      research: {
        ...EMPTY_RESEARCH,
        identity: "Matched",
        stillOpen: "Open",
        inPerson: "Yes",
        ownerFirstName: "Sam",
        ownerRole: "owner",
        ownerStatus: "Supported",
        ownerSource: "TEST record",
        googleProfile: "4.4 stars, 38 reviews; claimed; owner replied to 0 of the newest 10 reviews; no Updates posts; 0 owner photos",
        bestPlan: "Get Seen",
        oneThing: "your Google profile has 10 recent reviews nobody has answered",
        oneThingSource: "TEST record",
        notes: "TEST record",
      },
    } as any).returning();

    const deal = await storage.createDeal({
      title: `${TEST_BUSINESS} (TEST)`,
      contactId: contact.id,
      stage: "new_lead_unqualified",
      plan: "Get Seen",
      description: "Test deal. Move it to Won to see the Clients page and the 30-day checklist.",
    } as any, userId);

    console.log("[Test customer] Created the test business.");
    res.json({ name: TEST_BUSINESS, existing: { contactId: contact.id, dealId: deal.id }, created: true });
  });
}
