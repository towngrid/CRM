import test from "node:test";
import assert from "node:assert/strict";
import { isOutreachSendingEnabled } from "./appConfig";
import { sendBlocker } from "@shared/outreach";

function withSwitch(value: string | undefined, fn: () => unknown) {
  const old = process.env.ENABLE_OUTREACH_SENDING;
  if (value === undefined) delete process.env.ENABLE_OUTREACH_SENDING;
  else process.env.ENABLE_OUTREACH_SENDING = value;
  try { return fn(); } finally {
    if (old === undefined) delete process.env.ENABLE_OUTREACH_SENDING;
    else process.env.ENABLE_OUTREACH_SENDING = old;
  }
}

test("outreach sending is off unless the switch is exactly on", () => {
  for (const value of [undefined, "", "off", "OFF", "true", "1", "yes"]) {
    withSwitch(value, () => assert.equal(isOutreachSendingEnabled(), false, `value ${value}`));
  }
  withSwitch("on", () => assert.equal(isOutreachSendingEnabled(), true));
  withSwitch(" On ", () => assert.equal(isOutreachSendingEnabled(), true));
});

test("cold emails are held back while the switch is off, whatever else is ready (Step 6a)", () => {
  const ready = {
    sendingSwitchOn: false, paused: false, mailingAddress: "PO Box 12, Glen Cove, NY", suppressed: false,
    sentToday: 0, dailyLimit: 30, subject: "Hello", body: "Hi there", recipient: "someone@example.com",
  };
  assert.match(sendBlocker(ready) ?? "", /Sending is off/);
  assert.equal(sendBlocker({ ...ready, sendingSwitchOn: true }), null);
});

test("there is no Brevo path for cold email any more", async () => {
  const sendgrid = await import("./sendgrid");
  assert.equal((sendgrid as any).sendSequenceEmail, undefined);
});
