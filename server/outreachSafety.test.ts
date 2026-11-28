import assert from "node:assert/strict";
import { test } from "node:test";

process.env.SESSION_SECRET ??= "test-secret";

test("unsubscribe links are signed: they can't be guessed or edited", async () => {
  const { unsubscribeToken, emailFromToken, unsubscribeUrl } = await import("./outreach/safety");
  const t = unsubscribeToken("Owner@Example.com ");
  assert.equal(emailFromToken(t), "owner@example.com");
  const [e, sig] = t.split(".");
  const other = Buffer.from("someone@else.com").toString("base64url");
  assert.equal(emailFromToken(`${other}.${sig}`), null, "changing the address breaks the signature");
  assert.equal(emailFromToken(`${e}.AAAAAAAAAAAAAAAAAAAAAA`), null);
  assert.equal(emailFromToken("garbage"), null);
  assert.equal(unsubscribeUrl("a@b.com", "https://crm.example/"), `https://crm.example/u/${unsubscribeToken("a@b.com")}`);
});

test("the Brevo cold-email sender is gone", async () => {
  const sendgrid = await import("./sendgrid");
  assert.equal((sendgrid as any).sendSequenceEmail, undefined);
});
