import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_COACH_MESSAGES, coachOffers, fillCoach, heldReason, measuredFactsText, pickVersion, wordWarnings, type CoachEvent, type CoachItem } from "./coach";
import { DEFAULT_CHECKLIST } from "./clients";

const day = 86_400_000;
const start = new Date("2026-12-01T12:00:00Z");
const at = (d: number) => new Date(start.getTime() + d * day);
const item = (id: string, sortOrder: number, extra: Partial<CoachItem> = {}): CoachItem => ({
  id, title: `Step ${id}`, who: "owner", ownerStep: null, status: "todo", sortOrder, templateId: null, doneAt: null, waitingSince: null, ...extra,
});
const ev = (coachKind: string, checklistRowId: string | null, d: number, meta: unknown = null): CoachEvent => ({ coachKind, checklistRowId, messageKey: coachKind, version: 0, meta, createdAt: at(d) });

test("first message is the welcome with the first owner step; TownGrid items are ignored", () => {
  const items = [item("t", 0, { who: "towngrid" }), item("a", 1), item("b", 2)];
  assert.deepEqual(coachOffers(items, [], start, at(0)).map(o => [o.kind, o.itemId]), [["welcome", "a"]]);
});

test("after the welcome, nothing until the reminder is due (4 days), then one reminder only", () => {
  const items = [item("a", 1, { status: "waiting_owner", waitingSince: at(0) }), item("b", 2)];
  const events = [ev("welcome", "a", 0)];
  assert.deepEqual(coachOffers(items, events, start, at(3)), []);
  assert.deepEqual(coachOffers(items, events, start, at(4)).map(o => o.kind), ["reminder"]);
  assert.deepEqual(coachOffers(items, [...events, ev("reminder", "a", 4)], start, at(6)), []);
});

test("done step that was asked gets a well-done, then the next ask", () => {
  const items = [item("a", 1, { status: "done", doneAt: at(2) }), item("b", 2)];
  const offers = coachOffers(items, [ev("welcome", "a", 0)], start, at(2));
  assert.deepEqual(offers.map(o => [o.kind, o.itemId]), [["done", "a"], ["ask", "b"]]);
});

test("steps done without being asked get no praise", () => {
  const items = [item("a", 1, { status: "done" }), item("b", 2)];
  assert.deepEqual(coachOffers(items, [], start, at(1)).map(o => o.kind), ["welcome"]);
});

test("progress after every 2nd owner step and on day 14; skipped steps don't count", () => {
  const items = [item("a", 1, { status: "done" }), item("b", 2, { status: "done" }), item("c", 3, { status: "skipped" }), item("d", 4, { status: "waiting_owner", waitingSince: at(5) })];
  const events = [ev("welcome", "a", 0), ev("done", "a", 1), ev("ask", "b", 1), ev("done", "b", 3), ev("ask", "d", 5)];
  assert.deepEqual(coachOffers(items, events, start, at(5)).map(o => o.kind), ["progress"]);
  const after = [...events, ev("progress", null, 5, { doneCount: 2 }), ev("reminder", "d", 9)];
  assert.deepEqual(coachOffers(items, after, start, at(8)), []);
  assert.deepEqual(coachOffers(items, after, start, at(12)), []);
  assert.ok(coachOffers(items, after, start, at(13)).some(o => o.kind === "progress" && o.why === "Day 14"));
});

test("fill-ins: missing values hold the message", () => {
  const t = fillCoach("Hi [First_Name], [Done_Count] of [Owner_Total] done at [Business].", { firstName: null, business: "Joe's", doneCount: 1, ownerTotal: 5 });
  assert.match(t, /\[\[NEEDS the owner's first name/);
  assert.equal(heldReason(t), "Needs the owner's first name on the contact");
  assert.equal(heldReason(fillCoach("Hi [First_Name]", { firstName: "Sam", business: "x" })), null);
});

test("measured facts list only what got better", () => {
  assert.equal(measuredFactsText([
    { label: "Google profile claimed", before: "No", latest: "Yes", direction: "better" },
    { label: "Google reviews", before: "10", latest: "9", direction: "worse" },
  ]), "Google profile claimed: No → Yes");
  assert.equal(measuredFactsText([{ label: "x", before: "1", latest: "1", direction: "same" }]), null);
});

test("versions: unused first, then the one used longest ago", () => {
  assert.equal(pickVersion(3, []), 0);
  assert.equal(pickVersion(3, [0]), 1);
  assert.equal(pickVersion(3, [0, 1, 2]), 0);
  assert.equal(pickVersion(3, [0, 1, 2, 0]), 1);
});

test("word check catches promises, jargon and unknown fill-ins; the approved library is clean", () => {
  assert.ok(wordWarnings("We'll get you more customers with SEO").length >= 2);
  assert.ok(wordWarnings("Hi [Owner]").some(w => w.includes("[Owner]")));
  for (const m of DEFAULT_COACH_MESSAGES) for (const v of m.versions) assert.deepEqual(wordWarnings(v), [], v);
});

test("every item-specific default message matches a checklist title exactly", () => {
  const titles = new Set(DEFAULT_CHECKLIST.map(i => i.title));
  for (const m of DEFAULT_COACH_MESSAGES) if (m.itemTitle) assert.ok(titles.has(m.itemTitle), m.itemTitle);
});

test("verification-step asks always tell the owner never to send the code", () => {
  for (const m of DEFAULT_COACH_MESSAGES.filter(m => m.kind === "ask" && /verif|Apple Maps|Yelp claimed/.test(m.itemTitle ?? ""))) {
    for (const v of m.versions) assert.match(v, /never send/i, v);
  }
});
