// The setup questionnaire for owners, by private link (Dec 3): owners never log in to the CRM.
// Seann copies a link from the client page and sends it; the owner fills in a plain page and the
// answers land in the client's tech profile. Links are signed (SESSION_SECRET), work for one
// client only and expire after 30 days. The page shows only the business name and the questions.
// No database change: the link carries the client and the expiry.
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Express, RequestHandler } from "express";
import { eq } from "drizzle-orm";
import { db } from "./db";
import { clients, contacts, users } from "@shared/schema";
import { TECH_FOOTER, TECH_INTRO, TECH_QUESTIONS, cleanTechAnswers, questionApplies, type TechProfile } from "@shared/techProfile";
import { redactCodes } from "@shared/redactCodes";
import { getAppUrl } from "./appConfig";

export const QUESTIONNAIRE_DAYS = 30;
const EXTRA_HOSTS = ["crm.towngrid.net"];

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("SESSION_SECRET is not set.");
  return `questionnaire:${s}`;
}

export function questionnaireToken(clientId: string, now = Date.now()): { token: string; expiresAt: Date } {
  const exp = Math.floor(now / 1000) + QUESTIONNAIRE_DAYS * 86400;
  const body = Buffer.from(JSON.stringify({ c: clientId, e: exp })).toString("base64url");
  const sig = createHmac("sha256", secret()).update(body).digest("base64url").slice(0, 32);
  return { token: `${body}.${sig}`, expiresAt: new Date(exp * 1000) };
}

/** The client id if the link is genuine and not expired; otherwise why not. */
export function readQuestionnaireToken(token: string, now = Date.now()): { clientId: string } | { error: "invalid" | "expired" } {
  const [body, sig] = String(token).split(".");
  if (!body || !sig) return { error: "invalid" };
  const expected = createHmac("sha256", secret()).update(body).digest("base64url").slice(0, 32);
  const a = Buffer.from(sig), b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { error: "invalid" };
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as { c?: string; e?: number };
    if (!p.c || !p.e) return { error: "invalid" };
    if (p.e * 1000 < now) return { error: "expired" };
    return { clientId: p.c };
  } catch { return { error: "invalid" }; }
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

function page(title: string, body: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(title)}</title>
<style>
body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f5f5f4;color:#1f2937;margin:0;padding:16px}
main{max-width:640px;margin:0 auto;background:#fff;border-radius:12px;padding:24px;box-shadow:0 1px 3px rgba(0,0,0,.1)}
.brand{font-weight:800;font-size:20px;letter-spacing:-.02em;color:#1d4ed8;margin-bottom:16px}.brand span{color:#0f172a}
a.button{display:block;text-align:center;background:#2563eb;color:#fff;text-decoration:none;border-radius:8px;padding:14px 20px;font-size:16px;margin:8px 0}
h1{font-size:22px;margin:0 0 6px}h2{font-size:17px;margin:28px 0 8px;border-top:1px solid #e5e7eb;padding-top:18px}
fieldset{border:0;margin:0 0 18px;padding:0}legend{font-weight:600;margin-bottom:8px;line-height:1.4}
label.opt{display:flex;align-items:center;gap:10px;padding:10px 12px;border:1px solid #e5e7eb;border-radius:8px;margin:6px 0;cursor:pointer}
label.opt input{width:18px;height:18px}textarea,input[type=text]{width:100%;box-sizing:border-box;border:1px solid #d1d5db;border-radius:8px;padding:10px;font:inherit}
.muted{color:#6b7280;font-size:14px;line-height:1.5}button{background:#2563eb;color:#fff;border:0;border-radius:8px;padding:14px 20px;font-size:16px;width:100%;cursor:pointer;margin-top:8px}
.hide{display:none}
</style></head><body><main><img src="/towngrid-logo.png" alt="TownGrid" width="150" height="106" style="display:block;margin:0 auto 18px;height:auto">${body}</main></body></html>`;
}

/** Owner-facing wording (Seann, Dec 3). */
export const OWNER_INTRO = `${TECH_INTRO} No right or wrong answers, and "Not sure" is always fine. About 3 minutes.`;
export const heading = (firstName: string, business: string) =>
  firstName ? `A few quick questions, ${firstName}` : `A few quick questions for ${business}`;

function formHtml(firstName: string, business: string, profile: TechProfile | null): string {
  const prev = profile?.answers ?? {};
  const has = (k: string, o: string) => (Array.isArray(prev[k]) ? (prev[k] as string[]).includes(o) : prev[k] === o);
  let html = `<h1>${esc(heading(firstName, business))}</h1><p class="muted">${esc(OWNER_INTRO)}</p>
<form method="post" id="q">`;
  let section = "";
  for (const q of TECH_QUESTIONS) {
    if (q.section !== section) { section = q.section; html += `<h2>${esc(section)}</h2>`; }
    html += `<fieldset id="f-${q.key}" data-n="${q.n}"><legend>${q.n}. ${esc(q.label)}${q.kind === "multi" ? " <span class=\"muted\">(more than one is fine)</span>" : ""}</legend>`;
    if (q.kind === "text") {
      html += `<textarea name="${q.key}" rows="3" maxlength="1000">${esc(typeof prev[q.key] === "string" ? prev[q.key] as string : "")}</textarea>`;
    } else {
      const type = q.kind === "multi" ? "checkbox" : "radio";
      for (const o of q.options!) {
        html += `<label class="opt"><input type="${type}" name="${q.key}" value="${esc(o)}"${has(q.key, o) ? " checked" : ""}> ${esc(o)}</label>`;
      }
      if (q.otherText) html += `<input type="text" name="aiToolsOther" maxlength="100" placeholder="Other: which one?" value="${esc(profile?.aiToolsOther ?? "")}">`;
    }
    html += `</fieldset>`;
  }
  html += `<p class="muted">${esc(TECH_FOOTER)}</p><button type="submit">Send my answers</button></form>
<script>
(function(){
  var f=document.getElementById('q');
  function sync(){
    var noSite=!!f.querySelector('input[name="siteBuiltBy"][value="No website"]:checked');
    ['siteHost','siteLogin','domainOwner'].forEach(function(k){document.getElementById('f-'+k).classList.toggle('hide',noSite);});
    var ads=[].slice.call(f.querySelectorAll('input[name="ads"]:checked')).map(function(i){return i.value;});
    var noAds=ads.length===0||ads.every(function(v){return v==='No';});
    document.getElementById('f-adSpend').classList.toggle('hide',noAds);
  }
  f.addEventListener('change',sync);sync();
})();
</script>`;
  return html;
}

const invalidPage = () => page("Link not valid", "<h1>This link isn't valid</h1><p class=\"muted\">Please ask TownGrid for a new link.</p>");
const expiredPage = () => page("Link expired", "<h1>This link has expired</h1><p class=\"muted\">Links last 30 days. Please ask TownGrid for a new one.</p>");

async function loadForToken(token: string) {
  const t = readQuestionnaireToken(token);
  if ("error" in t) return t;
  const [row] = await db.select({ client: clients, contact: contacts }).from(clients)
    .innerJoin(contacts, eq(contacts.id, clients.contactId)).where(eq(clients.id, t.clientId));
  if (!row || row.client.status === "ended") return { error: "invalid" as const };
  const business = row.contact.company || "Your business";
  const research = (row.contact.research ?? {}) as { ownerFirstName?: string };
  const firstName = (row.contact.firstName || research.ownerFirstName || "").trim();
  return { client: row.client, business, firstName };
}

/** Thank-you screen (Seann, Dec 3). "Change my answers" reopens the form with their answers filled in. */
function thankYouHtml(firstName: string, token: string): string {
  return `<h1>${esc(firstName ? `Thanks, ${firstName}!` : "Thanks!")}</h1>
<p>Got it. I'll work with the tools you already have.</p>
<p><b>What's next:</b> I'll be in touch to set up a quick call.</p>
<p class="muted" style="margin-top:20px">Want to change an answer?</p>
<a class="button" href="/q/${esc(token)}">Change my answers</a>
<p class="muted">or just reply to my email.</p>
<p class="muted" style="margin-top:20px">Never send us passwords. I'll show you how to give access safely.</p>`;
}

/** Where links point: the address Seann is using, if it's one of the CRM's own, else the main one. */
export function baseUrl(host: string | undefined): string {
  const main = getAppUrl();
  const allowed = new Set([main ? new URL(main).host : "", ...EXTRA_HOSTS].filter(Boolean));
  return host && allowed.has(host.toLowerCase()) ? `https://${host.toLowerCase()}` : main;
}

export function registerQuestionnaireRoutes(app: Express, isAuthenticated: RequestHandler) {
  // Seann: make a link for one client (shown on the client page).
  app.post("/api/clients/:id/questionnaire-link", isAuthenticated, async (req: any, res) => {
    const userId = req.user.claims.sub as string;
    const [u] = await db.select({ role: users.role }).from(users).where(eq(users.id, userId));
    const [c] = await db.select().from(clients).where(eq(clients.id, req.params.id));
    if (!c || (u?.role !== "admin" && c.userId !== userId)) return res.status(404).json({ message: "Client not found" });
    if (c.status === "ended") return res.status(400).json({ message: "This client has ended; links don't work for ended clients." });
    const base = baseUrl(req.hostname);
    if (!base) return res.status(500).json({ message: "The CRM's web address isn't known." });
    const { token, expiresAt } = questionnaireToken(c.id);
    res.json({ url: `${base}/q/${token}`, expiresAt });
  });

  // The owner: the questionnaire page (no login).
  app.get("/q/:token", async (req, res) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    const r = await loadForToken(req.params.token).catch(() => ({ error: "invalid" as const }));
    if ("error" in r) return res.status(r.error === "expired" ? 410 : 404).send(r.error === "expired" ? expiredPage() : invalidPage());
    res.send(page(heading(r.firstName, r.business), formHtml(r.firstName, r.business, r.client.techProfile as TechProfile | null)));
  });

  app.post("/q/:token", async (req, res) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    const r = await loadForToken(req.params.token).catch(() => ({ error: "invalid" as const }));
    if ("error" in r) return res.status(r.error === "expired" ? 410 : 404).send(r.error === "expired" ? expiredPage() : invalidPage());
    try {
      const answers = cleanTechAnswers((req.body ?? {}) as Record<string, unknown>);
      // Drop answers to questions the skip rules hide (e.g. 7–9 when there's no website).
      for (const q of TECH_QUESTIONS) if (!questionApplies(q, answers)) delete answers[q.key];
      for (const k of ["headache", "wish"]) if (typeof answers[k] === "string") answers[k] = redactCodes(answers[k] as string);
      const other = typeof req.body?.aiToolsOther === "string" ? redactCodes(req.body.aiToolsOther.trim().slice(0, 100)) : "";
      // A resubmission replaces the answers and notes when they were changed (Seann, Dec 3).
      const before = r.client.techProfile as TechProfile | null;
      const now = new Date().toISOString();
      const ownerSentBefore = before?.updatedBy === "owner" || !!before?.ownerFirstSentAt;
      const profile: TechProfile = {
        answers,
        ...(other && Array.isArray(answers.aiTools) && answers.aiTools.includes("Other") ? { aiToolsOther: other } : {}),
        updatedAt: now, updatedBy: "owner",
        ownerFirstSentAt: before?.ownerFirstSentAt ?? (before?.updatedBy === "owner" ? before.updatedAt : undefined) ?? now,
        ...(ownerSentBefore ? { ownerChangedAt: now, ownerChanges: (before?.ownerChanges ?? 0) + 1 } : {}),
      };
      await db.update(clients).set({ techProfile: profile }).where(eq(clients.id, r.client.id));
      console.log(ownerSentBefore ? "[Questionnaire] An owner changed their tech answers." : "[Questionnaire] An owner sent their tech answers.");
      res.send(page(r.firstName ? `Thanks, ${r.firstName}!` : "Thanks!", thankYouHtml(r.firstName, req.params.token)));
    } catch (error) {
      console.error("[Questionnaire] Save failed:", error);
      res.status(500).send(page("Please try again", "<h1>Something went wrong</h1><p class=\"muted\">Please try again in a minute.</p>"));
    }
  });
}
