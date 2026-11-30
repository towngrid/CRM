// Step 6a routes: the public unsubscribe page (/u/<token>) and admin outreach settings.
import type { Express, RequestHandler } from "express";
import { and, eq, gte, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import { emailSequenceLogs } from "@shared/schema";
import { dailyLimit } from "@shared/outreach";
import { isOutreachSendingEnabled } from "../appConfig";
import { gmailStatus, registerGmailRoutes } from "./gmail";
import {
  REASON_LABELS, emailFromToken, getOutreachSettings, listSuppressions, removeHandAdded, saveOutreachSettings, seedTownGridSequences, suppress,
  type SuppressionReason,
} from "./safety";

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

function page(title: string, body: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(title)}</title>
<style>body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f5f5f4;color:#1f2937;margin:0;padding:24px}
main{max-width:460px;margin:10vh auto;background:#fff;border-radius:12px;padding:28px;box-shadow:0 1px 3px rgba(0,0,0,.1)}
h1{font-size:20px;margin:0 0 12px}p{line-height:1.5}button{background:#4A5568;color:#fff;border:0;border-radius:8px;padding:12px 18px;font-size:16px;cursor:pointer}
.small{color:#6b7280;font-size:13px}</style></head><body><main>${body}</main></body></html>`;
}

/** "jo***@example.com": enough to recognise, without showing the full address. */
function masked(email: string): string {
  const [local, domain] = email.split("@");
  return `${local.slice(0, 2)}${"*".repeat(Math.max(1, local.length - 2))}@${domain}`;
}

export async function sentToday(now = new Date()): Promise<number> {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const [row] = await db.select({ count: sql<number>`count(*)::int` }).from(emailSequenceLogs)
    .where(gte(emailSequenceLogs.sentAt, start)); // sent today, whatever happened after (replied, bounced)
  return row?.count ?? 0;
}

export function registerOutreachRoutes(app: Express, isAdmin: RequestHandler) {
  seedTownGridSequences().catch(error => console.error("[Outreach] Could not add the placeholder emails:", error));
  registerGmailRoutes(app, isAdmin);

  // Public: the unsubscribe page. A click on the button (or a mail app's one-click unsubscribe)
  // adds the address to the never-email list. Opening the page alone changes nothing, so link
  // scanners can't unsubscribe someone by accident.
  app.get("/u/:token", (req, res) => {
    const email = emailFromToken(req.params.token);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    if (!email) return res.status(404).send(page("Link not valid", "<h1>This link isn't valid</h1><p>To stop TownGrid emails, reply STOP to any of them.</p>"));
    res.send(page("Unsubscribe", `<h1>Stop emails from TownGrid?</h1>
<p>Press the button and <b>${esc(masked(email))}</b> won't get any more emails from TownGrid.</p>
<form method="post"><button type="submit">Unsubscribe</button></form>
<p class="small">You can also reply STOP to any of our emails.</p>`));
  });

  app.post("/u/:token", async (req, res) => {
    const email = emailFromToken(req.params.token);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    if (!email) return res.status(404).send(page("Link not valid", "<h1>This link isn't valid</h1><p>To stop TownGrid emails, reply STOP to any of them.</p>"));
    try {
      await suppress(email, "unsubscribed", { note: "Unsubscribe link" });
      console.log("[Outreach] An address unsubscribed through the link.");
      res.send(page("Unsubscribed", `<h1>You're unsubscribed</h1><p><b>${esc(masked(email))}</b> won't get any more emails from TownGrid. Sorry for the bother.</p>`));
    } catch (error) {
      console.error("[Outreach] Unsubscribe failed:", error);
      res.status(500).send(page("Please try again", "<h1>Something went wrong</h1><p>Please try again, or reply STOP to any of our emails.</p>"));
    }
  });

  // Admin: settings and status
  app.get("/api/outreach/settings", isAdmin, async (_req, res) => {
    const settings = await getOutreachSettings();
    const sent = await sentToday();
    res.json({
      settings,
      sendingSwitchOn: isOutreachSendingEnabled(),
      todayLimit: dailyLimit(settings.rampStartDate, new Date(), settings.dailyCapMax),
      sentToday: sent,
      gmailConnected: (await gmailStatus()).connected,
      gmail: await gmailStatus(),
    });
  });

  const settingsInput = z.object({
    rampStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    paused: z.boolean().optional(),
    mailingAddress: z.string().trim().max(300).nullable().optional(),
    dailyCapMax: z.number().int().min(1).max(30).optional(),
  });
  app.put("/api/outreach/settings", isAdmin, async (req, res) => {
    const parsed = settingsInput.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Check the values (daily cap is 1 to 30)." });
    const patch: any = { ...parsed.data };
    if (parsed.data.paused === true) patch.pausedReason = "Paused by you.";
    if (parsed.data.paused === false) patch.pausedReason = null;
    res.json(await saveOutreachSettings(patch));
  });

  // Admin: the never-email list
  app.get("/api/outreach/suppressions", isAdmin, async (_req, res) => {
    const rows = await listSuppressions();
    res.json(rows.map(r => ({ ...r, reasonLabel: REASON_LABELS[r.reason as SuppressionReason] ?? r.reason })));
  });
  app.post("/api/outreach/suppressions", isAdmin, async (req, res) => {
    const parsed = z.object({ email: z.string().trim().email(), note: z.string().max(200).optional() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "That email address doesn't look right." });
    await suppress(parsed.data.email, "added_by_hand", { note: parsed.data.note ?? null });
    res.json({ ok: true });
  });
  app.delete("/api/outreach/suppressions/:id", isAdmin, async (req, res) => {
    const ok = await removeHandAdded(req.params.id);
    if (!ok) return res.status(400).json({ message: "Only addresses you added by hand can be removed. Unsubscribes, STOP replies and bounces are permanent." });
    res.json({ ok: true });
  });
}
