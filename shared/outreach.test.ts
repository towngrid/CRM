import assert from "node:assert/strict";
import { test } from "node:test";
import {
  PLACEHOLDER, bouncePauseReason, dailyLimit, hasPlaceholder, isStopReply, outreachFooter, outreachGreetingName,
  placeholderStep, sendBlocker, trackForContact, trackLabel, type SendCheck,
} from "./outreach";

test("tracks follow the contact's List", () => {
  assert.equal(trackForContact({ leadList: "ordering" }), "ordering");
  assert.equal(trackForContact({ leadList: "get_seen" }), "get_seen");
  assert.equal(trackForContact({ leadList: null }), "get_seen");
  assert.equal(trackLabel("ordering"), "Ordering");
  assert.equal(trackLabel("salon_no_software"), "Old track (salon_no_software)");
});

test("placeholder emails can never be sent", () => {
  const step = placeholderStep("get_seen", 1);
  assert.ok(hasPlaceholder(step.subject, step.body));
  assert.match(step.body, /lead with the price/);
  assert.equal(step.daysAfterNoReply, null, "email 1 is scheduled by hand");
  assert.equal(placeholderStep("ordering", 3).daysAfterNoReply, 4);
});

test("greeting: first name only when Supported", () => {
  assert.equal(outreachGreetingName({ company: "The Metropolitan", research: { ownerFirstName: "Rekha", ownerStatus: "Supported" } }), "Rekha");
  assert.equal(outreachGreetingName({ company: "The Metropolitan", research: { ownerFirstName: "Rekha", ownerStatus: "Suggested" } }), "The Metropolitan team");
  assert.equal(outreachGreetingName({ company: "The Metropolitan", research: null }), "The Metropolitan team");
});

test("every email ends with the mailing address, unsubscribe link and STOP", () => {
  const f = outreachFooter("PO Box 12\nGlen Cove, NY 11542", "https://crm.example/u/abc");
  assert.match(f, /TownGrid · PO Box 12, Glen Cove, NY 11542/);
  assert.match(f, /Unsubscribe: https:\/\/crm\.example\/u\/abc \(or reply STOP\)/);
  assert.match(f, /towngrid\.net/);
});

test("ramp-up: 5, 10, 20, then 30 a day; nothing before it starts", () => {
  const day = (d: string) => new Date(`${d}T12:00:00`);
  assert.equal(dailyLimit(null, day("2026-12-20")), 0);
  assert.equal(dailyLimit("2026-12-20", day("2026-12-19")), 0);
  assert.equal(dailyLimit("2026-12-20", day("2026-12-20")), 5);
  assert.equal(dailyLimit("2026-12-20", day("2026-12-27")), 10);
  assert.equal(dailyLimit("2026-12-20", day("2027-01-03")), 20);
  assert.equal(dailyLimit("2026-12-20", day("2027-02-01")), 30);
  assert.equal(dailyLimit("2026-12-20", day("2027-02-01"), 12), 12, "Seann's lower cap wins");
});

test("auto-pause when bounces pass 3%", () => {
  assert.equal(bouncePauseReason(10, 2), null, "too few sends to judge");
  assert.equal(bouncePauseReason(50, 1), null);
  assert.match(bouncePauseReason(50, 2) ?? "", /4\.0%/);
});

test("STOP replies", () => {
  assert.ok(isStopReply("STOP"));
  assert.ok(isStopReply("Please remove me from your list"));
  assert.ok(isStopReply("\n\nunsubscribe\n> On Tue you wrote:"));
  assert.ok(!isStopReply("Can you stop by Tuesday?"), "'stop by' isn't a STOP");
  assert.ok(!isStopReply("Stop by tomorrow, we're open till 9"), "'stop by' isn't a STOP");
  assert.ok(isStopReply("Stop emailing me."));
  assert.ok(!isStopReply("Thanks, call me\n> STOP"), "quoted text is ignored");
});

test("nothing sends unless every rule passes", () => {
  const ok: SendCheck = {
    sendingSwitchOn: true, paused: false, mailingAddress: "PO Box 12, Glen Cove, NY", suppressed: false,
    sentToday: 0, dailyLimit: 5, subject: "Quick question", body: "Hi there", recipient: "a@b.com",
  };
  assert.equal(sendBlocker(ok), null);
  assert.match(sendBlocker({ ...ok, sendingSwitchOn: false }) ?? "", /Sending is off/);
  assert.match(sendBlocker({ ...ok, paused: true }) ?? "", /paused/);
  assert.match(sendBlocker({ ...ok, suppressed: true }) ?? "", /never-email/);
  assert.match(sendBlocker({ ...ok, mailingAddress: "" }) ?? "", /mailing address/);
  assert.match(sendBlocker({ ...ok, body: `Hi ${PLACEHOLDER}` }) ?? "", /placeholder/);
  assert.match(sendBlocker({ ...ok, sentToday: 5 }) ?? "", /limit of 5/);
  assert.match(sendBlocker({ ...ok, dailyLimit: 0 }) ?? "", /ramp-up hasn't started/);
});
