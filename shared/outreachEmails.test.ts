import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_STEP_DAYS, hasPlaceholder, sendBlocker, startingStep, type SendCheck } from "./outreach";
import { GET_SEEN_EMAILS, email1Version, fillOutreachTokens, industryNouns, pickVersionSection } from "./outreachEmails";

const metropolitan = {
  company: "The Metropolitan", city: "Glen Cove", industryType: "Restaurants", leadType: "already_online",
  websiteUrl: "https://metropolitan.example", hasWebsite: "Yes",
  research: { oneThing: "your Google profile has 6 reviews nobody has answered", googleProfile: "4.5 stars, 300 reviews; claimed" },
};

test("Get Seen is the approved wording, with no placeholders; Ordering is still placeholders", () => {
  assert.equal(GET_SEEN_EMAILS.length, 5);
  for (let n = 1; n <= 5; n++) assert.ok(!hasPlaceholder(startingStep("get_seen", n).subject, startingStep("get_seen", n).body), `email ${n}`);
  assert.ok(hasPlaceholder(startingStep("ordering", 1).body));
  assert.equal(startingStep("get_seen", 1).subject, "[Business_Name] on Google");
  assert.equal(startingStep("get_seen", 3).subject, "What it costs, plainly");
});

test("timing: days 0, 3, 7, 12, 20", () => {
  const gaps = GET_SEEN_EMAILS.map(e => e.daysAfterNoReply ?? 0);
  assert.deepEqual(gaps, [0, 3, 4, 5, 8]);
  assert.deepEqual([...DEFAULT_STEP_DAYS], [0, 3, 4, 5, 8]);
  let day = 0;
  assert.deepEqual(gaps.map(g => (day += g)), [0, 3, 7, 12, 20]);
});

test("no price in email 1; the price is in email 3; no phone number anywhere", () => {
  assert.ok(!/\$\d/.test(GET_SEEN_EMAILS[0].body));
  assert.match(GET_SEEN_EMAILS[2].body, /\$129 a month, no contract, no setup fee/);
  for (const e of GET_SEEN_EMAILS) assert.ok(!/\d{3}[-.\s]\d{3}[-.\s]\d{4}/.test(e.body));
});

test("email 1 version by lead type: A, B, C; then D for an unclaimed profile; otherwise E", () => {
  assert.equal(email1Version({ leadType: "starting_from_scratch" }), "A");
  assert.equal(email1Version({ leadType: "social_no_website" }), "B");
  assert.equal(email1Version({ leadType: "old_or_broken_website" }), "C");
  assert.equal(email1Version({ leadType: "already_online", research: { googleProfile: "profile UNCLAIMED; 12 owner photos" } }), "D");
  assert.equal(email1Version(metropolitan), "E");
  assert.equal(email1Version({ leadType: null }), "E");
});

test("each version section is picked out of email 1", () => {
  const body = GET_SEEN_EMAILS[0].body;
  for (const v of ["A", "B", "C", "D", "E"]) {
    const part = pickVersionSection(body, v);
    assert.match(part, /^\[Contact_Greeting\]/, v);
    assert.ok(!part.includes("==="), v);
    assert.match(part, /TownGrid · towngrid\.net$/, v);
  }
  assert.match(pickVersionSection(body, "D"), /nobody has claimed/);
  assert.equal(pickVersionSection("plain text", "A"), "plain text");
});

test("site word and closing line follow the website and the saved sample link", () => {
  const e = pickVersionSection(GET_SEEN_EMAILS[0].body, "E");
  const noSample = fillOutreachTokens(e, metropolitan);
  assert.deepEqual(noSample.missing, []);
  assert.match(noSample.text, /I was looking up restaurants in Glen Cove and pulled up \[Business_Name\] on Google\. Your customers clearly like you, but your Google profile has 6 reviews nobody has answered\./);
  assert.match(noSample.text, /I can put together a free website refresh for \[Business_Name\], so you can see what it could look like\. Just say the word\./);
  const withSample = fillOutreachTokens(e, { ...metropolitan, research: { ...metropolitan.research, sampleSiteUrl: "https://sample.example" } });
  assert.match(withSample.text, /I also put together a website refresh for \[Business_Name\]\. I can show you that too if you like\./);
  const noSite = fillOutreachTokens("[Site_Word]", { ...metropolitan, websiteUrl: null, hasWebsite: "No" });
  assert.equal(noSite.text, "sample website");
});

test("version C starts the finding with a capital and doesn't double the period", () => {
  const c = fillOutreachTokens(pickVersionSection(GET_SEEN_EMAILS[0].body, "C"),
    { ...metropolitan, leadType: "old_or_broken_website", research: { oneThing: "the menu page doesn't load on a phone." } });
  assert.match(c.text, /on my phone\. The menu page doesn't load on a phone\.\n/);
});

test("industry wording: singular and plural", () => {
  assert.deepEqual(industryNouns("Pizzerias"), { one: "pizzeria", many: "pizzerias" });
  assert.deepEqual(industryNouns("Bakeries / cafés"), { one: "bakery", many: "bakeries and cafés" });
  assert.deepEqual(industryNouns("Handymen"), { one: "handyman", many: "handymen" });
  assert.deepEqual(industryNouns("Florists"), { one: "florist", many: "florists" });
  assert.equal(industryNouns("Other"), null);
  assert.equal(industryNouns(""), null);
});

test("a missing value holds the email instead of sending it half-filled", () => {
  const r = fillOutreachTokens(pickVersionSection(GET_SEEN_EMAILS[0].body, "E"), { company: "Joe's", city: "", industryType: null, research: {} });
  assert.deepEqual(r.missing.sort(), ["industry", "one thing to show (Research tab)", "town (contact's city)"]);
  const check: SendCheck = {
    sendingSwitchOn: true, paused: false, mailingAddress: "PO Box 1", suppressed: false,
    sentToday: 0, dailyLimit: 5, subject: "Joe's on Google", body: r.text, recipient: "joe@example.com",
  };
  assert.match(sendBlocker(check) ?? "", /missing/);
});

test("email 2's video line stays out while it's switched off; the earlier email 2 is recognised for updating", async () => {
  const { VIDEO_LINE_ON, EARLIER_GET_SEEN_BODIES } = await import("./outreachEmails");
  const two = fillOutreachTokens(GET_SEEN_EMAILS[1].body, metropolitan).text;
  assert.equal(VIDEO_LINE_ON, false);
  assert.ok(!two.includes("video"));
  assert.ok(two.includes("helping out another!\n\n[Sales_Person]"));
  assert.equal(EARLIER_GET_SEEN_BODIES[2][0], GET_SEEN_EMAILS[1].body.replace("[Video_Line]", ""));
});
