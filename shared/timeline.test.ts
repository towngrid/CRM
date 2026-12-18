import { test } from "node:test";
import assert from "node:assert/strict";
import { inFilter, isContact, logTitle, sortTimeline, timelineAsText, type TimelineEntry } from "./timeline";

const e = (id: string, at: string, extra: Partial<TimelineEntry> = {}): TimelineEntry => ({
  id, source: "log", at, actor: "seann", channel: "call", direction: "to_owner", title: "Call to the owner", text: null, editable: true, beforeClient: false, ...extra,
});

test("log titles", () => {
  assert.equal(logTitle("call", "from_owner"), "Call from the owner");
  assert.equal(logTitle("in_person", "to_owner"), "In person to the owner");
  assert.equal(logTitle("note", "to_owner"), "Note");
});

test("talking with the owner: calls, texts, coach and Inbox count; notes and checklist don't", () => {
  assert.ok(isContact(e("1", "2026-12-18T10:00:00Z")));
  assert.ok(!isContact(e("2", "2026-12-18T10:00:00Z", { channel: "note" })));
  assert.ok(isContact(e("3", "x", { source: "coach", channel: null })));
  assert.ok(isContact(e("4", "x", { source: "inbox" })));
  assert.ok(isContact(e("5", "x", { source: "deal", title: "Call (deal page)" })));
  assert.ok(!isContact(e("6", "x", { source: "deal", title: "Note (deal page)" })));
  assert.ok(!isContact(e("7", "x", { source: "checklist", channel: null })));
});

test("filters", () => {
  const check = e("c", "x", { source: "check", channel: null });
  const q = e("q", "x", { source: "questionnaire", channel: null });
  const cl = e("k", "x", { source: "checklist", channel: null });
  assert.ok(inFilter(check, "checks") && inFilter(q, "checks") && !inFilter(cl, "checks"));
  assert.ok(inFilter(cl, "checklist") && !inFilter(check, "checklist"));
  assert.ok([check, q, cl].every(x => inFilter(x, "all")));
});

test("newest first, and the text copy puts before-client lines last", () => {
  const list = [e("a", "2026-12-01T10:00:00.000Z"), e("b", "2026-12-10T10:00:00.000Z", { text: "Asked about the\npostcard" }), e("c", "2026-11-20T10:00:00.000Z", { beforeClient: true, title: "Site visit", source: "deal" })];
  assert.deepEqual(sortTimeline(list).map(x => x.id), ["b", "a", "c"]);
  const text = timelineAsText("Joe's", list);
  assert.match(text, /^Timeline for Joe's/);
  assert.ok(text.indexOf("2026-12-10") < text.indexOf("2026-12-01"));
  assert.ok(text.indexOf("Before they were a client") < text.indexOf("Site visit"));
  assert.match(text, /Asked about the postcard/);
});
