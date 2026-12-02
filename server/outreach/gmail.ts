// Step 6b: the Gmail connection for seann@towngrid.contact (cold email never comes from towngrid.net
// and never goes through Brevo). Seann connects once with Google's own sign-in; the CRM keeps an
// encrypted refresh token, sends through the Gmail API, and every 5 minutes reads new messages in
// the inbox to find replies, STOP replies and bounces to outreach emails.
//
// Google Cloud: an "Internal" OAuth app in the towngrid.contact Workspace; Railway variables
// GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET (set by Seann). Scopes: send + read only.
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import type { Express, RequestHandler } from "express";
import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import { contacts, emailSequenceLogs, gmailConnection, inboxMessages, type GmailConnection } from "@shared/schema";
import { bouncePauseReason, isStopReply, outreachFooter } from "@shared/outreach";
import { redactCodes } from "@shared/redactCodes";
import { getAdminAlertEmails, getAppUrl } from "../appConfig";
import { storage } from "../storage";
import { sendReplyNotificationEmail } from "../sendgrid";
import { getOutreachSettings, saveOutreachSettings, suppress, unsubscribeUrl } from "./safety";

export const GMAIL_DOMAIN = "towngrid.contact";
export const GMAIL_SCOPES = ["https://www.googleapis.com/auth/gmail.send", "https://www.googleapis.com/auth/gmail.readonly"];
const API = "https://gmail.googleapis.com/gmail/v1/users/me";
const CHECK_EVERY_MS = 5 * 60 * 1000;

function clientConfig(): { id: string; secret: string } | null {
  const id = process.env.GMAIL_CLIENT_ID?.trim(), secret = process.env.GMAIL_CLIENT_SECRET?.trim();
  return id && secret ? { id, secret } : null;
}
// Google sends Seann back to the address he started from (the Railway address or crm.towngrid.net),
// so his sign-in cookie is there. Both addresses must be listed as redirect URIs in Google Cloud.
export const EXTRA_CRM_HOSTS = ["crm.towngrid.net"];
export function redirectUriFor(host: string | undefined): string {
  const main = getAppUrl();
  const allowed = new Set([main ? new URL(main).host : "", ...EXTRA_CRM_HOSTS].filter(Boolean));
  const h = (host ?? "").toLowerCase();
  return allowed.has(h) ? `https://${h}/api/gmail/callback` : `${main}/api/gmail/callback`;
}

// ── Encryption of the refresh token (AES-256-GCM; key derived from SESSION_SECRET) ──
function tokenKey(): Buffer {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("SESSION_SECRET is not set.");
  return Buffer.from(hkdfSync("sha256", s, "towngrid-gmail", "refresh-token", 32));
}
export function encryptToken(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", tokenKey(), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}
export function decryptToken(stored: string): string {
  const [v, iv, tag, data] = stored.split(".");
  if (v !== "v1" || !iv || !tag || !data) throw new Error("Stored Gmail token is not readable.");
  const d = createDecipheriv("aes-256-gcm", tokenKey(), Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(data, "base64url")), d.final()]).toString("utf8");
}

// ── Building the email (RFC 5322), with one-click unsubscribe headers ────────
function encodeHeader(value: string): string {
  const clean = value.replace(/[\r\n]+/g, " ");
  return /^[\x20-\x7e]*$/.test(clean) ? clean : `=?UTF-8?B?${Buffer.from(clean, "utf8").toString("base64")}?=`;
}
const looksLikeHtml = (body: string) => /<\/?(p|div|br|strong|b|em|a|ul|li|span)\b/i.test(body);
const escHtml = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

export function buildMime(input: { from: string; fromName?: string; to: string; subject: string; body: string; unsubscribeUrl?: string }): string {
  // An HTML body gets an HTML footer: the plain-text footer (after "\n--\n") becomes lines with a real link.
  let contentType = "text/plain; charset=UTF-8";
  let body = input.body;
  if (looksLikeHtml(body)) {
    contentType = "text/html; charset=UTF-8";
    const cut = body.lastIndexOf("\n--\n");
    if (cut >= 0) {
      const footer = escHtml(body.slice(cut + 1)).replace(/(https?:\/\/[^\s)]+)/g, '<a href="$1">$1</a>').replace(/\n/g, "<br>");
      body = `${body.slice(0, cut)}<p style="color:#6b7280;font-size:12px">${footer}</p>`;
    }
  }
  const from = input.fromName ? `${encodeHeader(input.fromName).replace(/"/g, "")} <${input.from}>` : input.from;
  const headers = [
    `From: ${from}`,
    `To: ${input.to.replace(/[\r\n]/g, "")}`,
    `Subject: ${encodeHeader(input.subject)}`,
    "MIME-Version: 1.0",
    `Content-Type: ${contentType}`,
    "Content-Transfer-Encoding: base64",
    ...(input.unsubscribeUrl ? [`List-Unsubscribe: <${input.unsubscribeUrl}>`, "List-Unsubscribe-Post: List-Unsubscribe=One-Click"] : []),
  ];
  const b64 = Buffer.from(body, "utf8").toString("base64").replace(/.{76}/g, "$&\r\n");
  return `${headers.join("\r\n")}\r\n\r\n${b64}`;
}

// ── Reading a fetched message ───────────────────────────────────────────────
interface GmailPart { mimeType?: string; headers?: { name: string; value: string }[]; body?: { data?: string }; parts?: GmailPart[] }
export interface GmailMessage { id: string; threadId: string; labelIds?: string[]; snippet?: string; payload?: GmailPart }

export function header(msg: GmailMessage, name: string): string {
  return msg.payload?.headers?.find(h => h.name.toLowerCase() === name.toLowerCase())?.value ?? "";
}
export function addressOf(from: string): string {
  const m = from.match(/<([^>]+)>/);
  return (m ? m[1] : from).trim().toLowerCase();
}
export function bodies(msg: GmailMessage): { text: string; html: string } {
  let text = "", html = "";
  const walk = (p?: GmailPart) => {
    if (!p) return;
    const data = p.body?.data ? Buffer.from(p.body.data, "base64url").toString("utf8") : "";
    if (p.mimeType === "text/plain" && !text) text = data;
    else if (p.mimeType === "text/html" && !html) html = data;
    p.parts?.forEach(walk);
  };
  walk(msg.payload);
  return { text, html };
}
/** A delivery failure notice (Gmail threads these with the email that bounced). */
export function isBounce(msg: GmailMessage): boolean {
  const from = addressOf(header(msg, "From"));
  return /^(mailer-daemon|postmaster)@/.test(from) || !!header(msg, "X-Failed-Recipients") ||
    /multipart\/report/i.test(msg.payload?.mimeType ?? "") && /delivery-status/i.test(header(msg, "Content-Type"));
}

// ── Talking to Google ───────────────────────────────────────────────────────
let cachedAccess: { token: string; expires: number } | null = null;

async function tokenRequest(params: Record<string, string>): Promise<any> {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(params),
  });
  const json: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(json.error === "invalid_grant" ? "Gmail access was removed or expired. Connect Gmail again." : `Google sign-in failed (${json.error ?? r.status}).`);
  return json;
}

export async function getConnection(): Promise<GmailConnection | null> {
  const [row] = await db.select().from(gmailConnection).where(eq(gmailConnection.key, "global"));
  return row ?? null;
}

async function accessToken(): Promise<string> {
  if (cachedAccess && cachedAccess.expires > Date.now() + 60_000) return cachedAccess.token;
  const cfg = clientConfig();
  if (!cfg) throw new Error("GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET aren't set in Railway.");
  const conn = await getConnection();
  if (!conn) throw new Error("Gmail isn't connected.");
  const t = await tokenRequest({ client_id: cfg.id, client_secret: cfg.secret, refresh_token: decryptToken(conn.refreshTokenEncrypted), grant_type: "refresh_token" });
  cachedAccess = { token: t.access_token, expires: Date.now() + (t.expires_in ?? 3600) * 1000 };
  return cachedAccess.token;
}

async function gmail(path: string, init: RequestInit = {}, token?: string): Promise<any> {
  const r = await fetch(`${API}${path}`, {
    ...init, headers: { Authorization: `Bearer ${token ?? await accessToken()}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  const json: any = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err: any = new Error(`Gmail said no (${r.status}): ${json.error?.message ?? "no details"}`);
    err.status = r.status;
    throw err;
  }
  return json;
}

// ── Sending ─────────────────────────────────────────────────────────────────
export interface SendInput { to: string; subject: string; body: string; unsubscribeUrl?: string; fromName?: string }
export interface SendResult { success: boolean; messageId?: string; threadId?: string; error?: string }

/** Sends one email from the connected towngrid.contact mailbox. The caller checks every outreach rule first. */
export async function sendThroughGmail(email: SendInput): Promise<SendResult> {
  try {
    const conn = await getConnection();
    if (!conn) return { success: false, error: "Gmail isn't connected yet (Settings → Outreach → Connect Gmail), so nothing was sent." };
    if (!conn.email.toLowerCase().endsWith(`@${GMAIL_DOMAIN}`)) return { success: false, error: `Outreach only sends from @${GMAIL_DOMAIN}.` };
    const raw = Buffer.from(buildMime({ from: conn.email, ...email }), "utf8").toString("base64url");
    const sent = await gmail("/messages/send", { method: "POST", body: JSON.stringify({ raw }) });
    return { success: true, messageId: sent.id, threadId: sent.threadId };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/** Remembers a test email's conversation so a reply to it shows in the Inbox (last 20 kept). */
export async function rememberTestThread(threadId: string | undefined): Promise<void> {
  if (!threadId) return;
  const conn = await getConnection();
  if (!conn) return;
  await db.update(gmailConnection).set({ testThreadIds: [...(conn.testThreadIds ?? []), threadId].slice(-20) })
    .where(eq(gmailConnection.key, "global"));
}

/** Test emails may only go to Seann's own addresses: ADMIN_ALERT_EMAILS plus the signed-in admin's own. */
export function testRecipientAllowed(to: string, admin: { email?: string | null; workEmail?: string | null } | undefined): boolean {
  const allowed = new Set([...getAdminAlertEmails(), admin?.email, admin?.workEmail].filter(Boolean).map(e => String(e).toLowerCase()));
  return allowed.has(to.trim().toLowerCase());
}

// ── Reading replies, STOPs and bounces ──────────────────────────────────────
let checking = false;

async function newInboxMessages(conn: GmailConnection): Promise<{ ids: { id: string; threadId: string }[]; historyId: string }> {
  const found = new Map<string, string>();
  if (conn.lastHistoryId) {
    try {
      let pageToken: string | undefined;
      let latest = conn.lastHistoryId;
      do {
        const q = new URLSearchParams({ startHistoryId: conn.lastHistoryId, historyTypes: "messageAdded", maxResults: "500" });
        if (pageToken) q.set("pageToken", pageToken);
        const h = await gmail(`/history?${q}`);
        for (const rec of h.history ?? []) {
          for (const added of rec.messagesAdded ?? []) {
            const m = added.message;
            if (m?.id && !(m.labelIds ?? []).includes("SENT") && !(m.labelIds ?? []).includes("DRAFT")) found.set(m.id, m.threadId);
          }
        }
        latest = h.historyId ?? latest;
        pageToken = h.nextPageToken;
      } while (pageToken);
      return { ids: [...found].map(([id, threadId]) => ({ id, threadId })), historyId: latest };
    } catch (error: any) {
      if (error?.status !== 404) throw error; // 404: the starting point is too old; fall back to the last week
    }
  }
  const profile = await gmail("/profile");
  const list = await gmail(`/messages?${new URLSearchParams({ q: "newer_than:7d -in:sent -in:drafts", maxResults: "200" })}`);
  for (const m of list.messages ?? []) found.set(m.id, m.threadId);
  return { ids: [...found].map(([id, threadId]) => ({ id, threadId })), historyId: String(profile.historyId) };
}

/** Looks for new replies and bounces. Returns how many were saved to the Inbox. */
export async function checkReplies(): Promise<{ saved: number; error?: string }> {
  if (checking) return { saved: 0 };
  const conn = await getConnection();
  if (!conn || !clientConfig()) return { saved: 0 };
  checking = true;
  let saved = 0;
  try {
    const { ids, historyId } = await newInboxMessages(conn);
    if (ids.length) {
      const already = new Set((await db.select({ id: inboxMessages.gmailMessageId }).from(inboxMessages)
        .where(inArray(inboxMessages.gmailMessageId, ids.map(m => m.id)))).map(r => r.id));
      const threadIds = Array.from(new Set(ids.map(m => m.threadId)));
      const logs = await db.select().from(emailSequenceLogs).where(inArray(emailSequenceLogs.gmailThreadId, threadIds));
      const logByThread = new Map(logs.map(l => [l.gmailThreadId!, l]));
      const testThreads = new Set(conn.testThreadIds ?? []);
      for (const m of ids) {
        if (already.has(m.id)) continue;
        const log = logByThread.get(m.threadId);
        const isTest = testThreads.has(m.threadId);
        if (!log && !isTest) continue; // not an answer to an outreach or test email: left alone, never saved
        const msg: GmailMessage = await gmail(`/messages/${m.id}?format=full`);
        if ((msg.labelIds ?? []).includes("SENT")) continue;
        if (await handleMessage(msg, log ?? null, conn)) saved++;
      }
    }
    await db.update(gmailConnection).set({ lastHistoryId: historyId, lastCheckedAt: new Date(), lastError: null }).where(eq(gmailConnection.key, "global"));
    return { saved };
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error);
    console.error("[Gmail] Reply check failed:", text);
    await db.update(gmailConnection).set({ lastCheckedAt: new Date(), lastError: text.slice(0, 300) }).where(eq(gmailConnection.key, "global")).catch(() => {});
    return { saved, error: text };
  } finally {
    checking = false;
  }
}

type LogRow = typeof emailSequenceLogs.$inferSelect;

async function handleMessage(msg: GmailMessage, log: LogRow | null, conn: GmailConnection): Promise<boolean> {
  const from = header(msg, "From");
  const subject = header(msg, "Subject") || "(no subject)";
  const { text, html } = bodies(msg);
  const contact = log ? (await db.select().from(contacts).where(eq(contacts.id, log.contactId)))[0] : undefined;
  const ownerId = contact?.userId ?? log?.userId ?? conn.connectedByUserId;
  if (!ownerId) return false;
  const bounce = isBounce(msg);

  const inserted = await db.insert(inboxMessages).values({
    userId: ownerId, contactId: contact?.id ?? null, emailSequenceLogId: log?.id ?? null,
    // Verification codes are hidden before anything is saved (Seann, Dec 2).
    from: bounce ? `Bounce: ${from}` : from, subject: redactCodes(subject),
    bodyText: redactCodes(text || msg.snippet || ""), bodyHtml: html ? redactCodes(html) : null, isRead: "false",
    receivedAt: new Date(Number((msg as any).internalDate) || Date.now()), gmailMessageId: msg.id, gmailThreadId: msg.threadId,
  }).onConflictDoNothing({ target: inboxMessages.gmailMessageId }).returning({ id: inboxMessages.id });
  if (!inserted.length) return false;

  if (!log) {
    console.log("[Gmail] Reply to a test email saved to the Inbox.");
    return true;
  }
  // Any reply or bounce stops the rest of this contact's emails.
  const pending = await db.select({ id: emailSequenceLogs.id }).from(emailSequenceLogs)
    .where(and(eq(emailSequenceLogs.contactId, log.contactId), eq(emailSequenceLogs.status, "pending")));
  for (const p of pending) await storage.deleteEmailSequenceLog(p.id, null);

  if (bounce) {
    await db.update(emailSequenceLogs).set({ status: "bounced", errorMessage: "Bounced (address doesn't accept email)." }).where(eq(emailSequenceLogs.id, log.id));
    const failed = header(msg, "X-Failed-Recipients").split(",")[0]?.trim() || contact?.email;
    if (failed) await suppress(failed, "bounced", { contactId: contact?.id ?? null, note: "Gmail delivery failure" });
    await maybePauseForBounces();
    console.log(`[Gmail] Bounce recorded; ${pending.length} later email(s) cancelled.`);
    return true;
  }
  await db.update(emailSequenceLogs).set({ status: "replied", emailResponseReceived: "true" }).where(eq(emailSequenceLogs.id, log.id));
  if (isStopReply(text || msg.snippet) && contact?.email) await suppress(contact.email, "replied_stop", { contactId: contact.id, note: "Replied STOP" });
  console.log(`[Gmail] Reply saved to the Inbox; ${pending.length} later email(s) cancelled.`);
  const salesperson = await storage.getUser(ownerId);
  if (salesperson && contact) {
    sendReplyNotificationEmail({ salesperson, contactName: contact.company || `${contact.firstName ?? ""} ${contact.lastName ?? ""}`.trim() })
      .catch(err => console.error("[Gmail] Reply alert failed:", err));
  }
  return true;
}

/** Spec Step 6: pause everything when more than 3% of the last 20+ emails bounced. */
async function maybePauseForBounces(): Promise<void> {
  const recent = await db.select({ status: emailSequenceLogs.status }).from(emailSequenceLogs)
    .where(isNotNull(emailSequenceLogs.sentAt)).orderBy(sql`${emailSequenceLogs.sentAt} desc`).limit(200);
  const bounced = recent.filter(r => r.status === "bounced").length;
  const reason = bouncePauseReason(recent.length, bounced);
  const settings = await getOutreachSettings();
  if (reason && !settings.paused) {
    await saveOutreachSettings({ paused: true, pausedReason: reason });
    console.log(`[Gmail] ${reason}`);
  }
}

// ── Routes ──────────────────────────────────────────────────────────────────
export async function gmailStatus() {
  const conn = await getConnection();
  return {
    clientConfigured: !!clientConfig(),
    connected: !!conn,
    email: conn?.email ?? null,
    connectedAt: conn?.connectedAt ?? null,
    lastCheckedAt: conn?.lastCheckedAt ?? null,
    lastError: conn?.lastError ?? null,
    testRecipients: getAdminAlertEmails(),
  };
}

export function registerGmailRoutes(app: Express, isAdmin: RequestHandler) {
  // Step 1: send Seann to Google's own sign-in page.
  app.get("/api/gmail/connect", isAdmin, (req: any, res) => {
    const cfg = clientConfig();
    if (!cfg) return res.status(400).send("GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET aren't set in Railway yet.");
    if (!getAppUrl()) return res.status(400).send("The CRM's web address isn't known.");
    const state = randomBytes(24).toString("base64url");
    const redirectUri = redirectUriFor(req.hostname);
    req.session.gmailState = state;
    req.session.gmailRedirectUri = redirectUri;
    const q = new URLSearchParams({
      client_id: cfg.id, redirect_uri: redirectUri, response_type: "code", scope: GMAIL_SCOPES.join(" "),
      access_type: "offline", prompt: "consent", include_granted_scopes: "true", state, hd: GMAIL_DOMAIN, login_hint: `seann@${GMAIL_DOMAIN}`,
    });
    req.session.save(() => res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${q}`));
  });

  // Step 2: Google sends Seann back here with a one-time code.
  app.get("/api/gmail/callback", isAdmin, async (req: any, res) => {
    const back = (status: string) => res.redirect(`/settings?gmail=${encodeURIComponent(status)}#outreach`);
    try {
      const expected = req.session.gmailState;
      const redirectUri = req.session.gmailRedirectUri ?? redirectUriFor(req.hostname);
      delete req.session.gmailState;
      delete req.session.gmailRedirectUri;
      if (req.query.error) return back(req.query.error === "access_denied" ? "cancelled" : "failed");
      if (!expected || req.query.state !== expected || typeof req.query.code !== "string") return back("failed");
      const cfg = clientConfig();
      if (!cfg) return back("not-configured");
      const t = await tokenRequest({ client_id: cfg.id, client_secret: cfg.secret, code: req.query.code, redirect_uri: redirectUri, grant_type: "authorization_code" });
      if (!t.refresh_token) return back("no-refresh-token");
      const granted = String(t.scope ?? "").split(" ");
      if (!GMAIL_SCOPES.every(s => granted.includes(s))) return back("missing-permission");
      const profile = await gmail("/profile", {}, t.access_token);
      const email = String(profile.emailAddress ?? "").toLowerCase();
      if (!email.endsWith(`@${GMAIL_DOMAIN}`)) return back("wrong-account");
      const values = {
        key: "global", email, refreshTokenEncrypted: encryptToken(t.refresh_token), scopes: granted.join(" "),
        connectedByUserId: req.user?.claims?.sub ?? null, connectedAt: new Date(), lastHistoryId: String(profile.historyId),
        lastCheckedAt: null, lastError: null, testThreadIds: [] as string[],
      };
      await db.insert(gmailConnection).values(values).onConflictDoUpdate({ target: gmailConnection.key, set: values });
      cachedAccess = { token: t.access_token, expires: Date.now() + (t.expires_in ?? 3600) * 1000 };
      console.log("[Gmail] Connected.");
      back("connected");
    } catch (error) {
      console.error("[Gmail] Connect failed:", error instanceof Error ? error.message : error);
      back("failed");
    }
  });

  app.get("/api/gmail/status", isAdmin, async (_req, res) => res.json(await gmailStatus()));

  app.post("/api/gmail/disconnect", isAdmin, async (_req, res) => {
    const conn = await getConnection();
    if (conn) {
      try {
        await fetch("https://oauth2.googleapis.com/revoke", {
          method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ token: decryptToken(conn.refreshTokenEncrypted) }),
        });
      } catch { /* removed here either way */ }
      await db.delete(gmailConnection).where(eq(gmailConnection.key, "global"));
    }
    cachedAccess = null;
    res.json({ ok: true });
  });

  // A test email to Seann's own addresses only (allowed while outreach sending is off).
  app.post("/api/gmail/test-send", isAdmin, async (req: any, res) => {
    const parsed = z.object({ to: z.string().trim().email() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "That email address doesn't look right." });
    const to = parsed.data.to.toLowerCase();
    const me = await storage.getUser(req.user?.claims?.sub);
    const allowed = new Set([...getAdminAlertEmails(), me?.email?.toLowerCase()].filter(Boolean) as string[]);
    if (!allowed.has(to)) return res.status(400).json({ message: `Test emails go only to your own addresses: ${[...allowed].join(", ")}.` });
    const conn = await getConnection();
    if (!conn) return res.status(400).json({ message: "Connect Gmail first." });
    const settings = await getOutreachSettings();
    const link = getAppUrl() ? unsubscribeUrl(to, getAppUrl()) : undefined;
    const body = [
      "Hi Seann,",
      "",
      "This is a test email from the TownGrid CRM, sent through Gmail from " + conn.email + ".",
      "Reply to it with anything (from this address, not from " + conn.email + "). Your reply should show up in the CRM's Inbox within 5 minutes.",
    ].join("\n") + (settings.mailingAddress && link ? outreachFooter(settings.mailingAddress, link) : "");
    const result = await sendThroughGmail({ to, subject: "TownGrid CRM test email", body, fromName: "TownGrid" });
    if (!result.success) return res.status(500).json({ message: result.error });
    await db.update(gmailConnection).set({ testThreadIds: [...(conn.testThreadIds ?? []), result.threadId!].slice(-20) }).where(eq(gmailConnection.key, "global"));
    console.log("[Gmail] Test email sent to an admin address.");
    res.json({ ok: true });
  });

  app.post("/api/gmail/check-replies", isAdmin, async (_req, res) => res.json(await checkReplies()));

  // Background reply check every 5 minutes (reading only; it never sends).
  setTimeout(() => {
    checkReplies().catch(() => {});
    setInterval(() => { checkReplies().catch(() => {}); }, CHECK_EVERY_MS);
  }, 30_000);
}
