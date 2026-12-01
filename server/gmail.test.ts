import assert from "node:assert/strict";
import { test } from "node:test";

process.env.SESSION_SECRET ??= "test-session-secret";
process.env.APP_URL ??= "https://crm-production-59a974cd.up.railway.app";
const { addressOf, bodies, buildMime, decryptToken, encryptToken, isBounce, redirectUriFor, GMAIL_SCOPES } = await import("./outreach/gmail");

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64url");
const decodeBody = (mime: string) => Buffer.from(mime.split("\r\n\r\n")[1].replace(/\r\n/g, ""), "base64").toString("utf8");

test("the Gmail token is stored encrypted and reads back", () => {
  const stored = encryptToken("1//refresh-token-value");
  assert.ok(!stored.includes("refresh-token-value"));
  assert.equal(decryptToken(stored), "1//refresh-token-value");
  assert.notEqual(encryptToken("same"), encryptToken("same"), "a fresh random IV each time");
  const [v, iv, tag, data] = stored.split(".");
  assert.throws(() => decryptToken([v, iv, tag, data.slice(0, -2) + "AA"].join(".")), "tampering is caught");
});

test("only send and read permissions are asked for", () => {
  assert.deepEqual(GMAIL_SCOPES, ["https://www.googleapis.com/auth/gmail.send", "https://www.googleapis.com/auth/gmail.readonly"]);
});

test("the email carries one-click unsubscribe headers and the exact text", () => {
  const body = "Hi Plado team,\n\nA quick question.\n\n--\nTownGrid · PO Box 1, Glen Cove, NY\nUnsubscribe: https://crm.example/u/abc (or reply STOP).";
  const mime = buildMime({ from: "seann@towngrid.contact", fromName: "Seann at TownGrid", to: "owner@plado.example", subject: "Café question", body, unsubscribeUrl: "https://crm.example/u/abc" });
  const head = mime.split("\r\n\r\n")[0];
  assert.match(head, /^From: Seann at TownGrid <seann@towngrid\.contact>$/m);
  assert.match(head, /^To: owner@plado\.example$/m);
  assert.match(head, /^Subject: =\?UTF-8\?B\?/m, "non-ASCII subjects are encoded");
  assert.match(head, /^List-Unsubscribe: <https:\/\/crm\.example\/u\/abc>$/m);
  assert.match(head, /^List-Unsubscribe-Post: List-Unsubscribe=One-Click$/m);
  assert.match(head, /^Content-Type: text\/plain; charset=UTF-8$/m);
  assert.equal(decodeBody(mime), body);
});

test("an HTML body gets an HTML footer with a working link", () => {
  const body = "<p>Hi Plado team,</p>\n--\nUnsubscribe: https://crm.example/u/abc (or reply STOP).";
  const mime = buildMime({ from: "seann@towngrid.contact", to: "a@b.example", subject: "Hi", body });
  assert.match(mime, /Content-Type: text\/html/);
  assert.match(decodeBody(mime), /<a href="https:\/\/crm\.example\/u\/abc">/);
});

test("no header injection through the subject or address", () => {
  const mime = buildMime({ from: "seann@towngrid.contact", to: "a@b.example\r\nBcc: x@y.example", subject: "Hi\r\nBcc: x@y.example", body: "x" });
  assert.ok(!/^Bcc:/m.test(mime.split("\r\n\r\n")[0]));
});

test("reading replies and spotting bounces", () => {
  const reply = {
    id: "m1", threadId: "t1",
    payload: { mimeType: "multipart/alternative", headers: [{ name: "From", value: "Rekha <Rekha@Metropolitan.example>" }], parts: [
      { mimeType: "text/plain", body: { data: b64("STOP\n> On Tue you wrote:") } },
      { mimeType: "text/html", body: { data: b64("<p>STOP</p>") } },
    ] },
  };
  assert.equal(addressOf("Rekha <Rekha@Metropolitan.example>"), "rekha@metropolitan.example");
  assert.deepEqual(bodies(reply), { text: "STOP\n> On Tue you wrote:", html: "<p>STOP</p>" });
  assert.equal(isBounce(reply), false);
  assert.equal(isBounce({ id: "m2", threadId: "t1", payload: { headers: [{ name: "From", value: "Mail Delivery Subsystem <mailer-daemon@googlemail.com>" }] } }), true);
  assert.equal(isBounce({ id: "m3", threadId: "t1", payload: { headers: [{ name: "From", value: "x@y.example" }, { name: "X-Failed-Recipients", value: "gone@old.example" }] } }), true);
});

test("Google sends Seann back to the address he started from, and only to the CRM's own addresses", () => {
  assert.equal(redirectUriFor("crm.towngrid.net"), "https://crm.towngrid.net/api/gmail/callback");
  assert.equal(redirectUriFor("crm-production-59a974cd.up.railway.app"), "https://crm-production-59a974cd.up.railway.app/api/gmail/callback");
  assert.equal(redirectUriFor("evil.example"), "https://crm-production-59a974cd.up.railway.app/api/gmail/callback");
});

test("Sequence Test and test emails only go to Seann's own addresses", async () => {
  const { testRecipientAllowed } = await import("./outreach/gmail");
  const admin = { email: "seann@towngrid.net", workEmail: "seann@towngrid.contact" };
  assert.equal(testRecipientAllowed("Seann@TownGrid.net", admin), true);
  assert.equal(testRecipientAllowed("seann@towngrid.contact", admin), true);
  assert.equal(testRecipientAllowed("owner@plado.example", admin), false);
});
