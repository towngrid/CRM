import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_CHECKLIST, checklistProgress, clientDay, nextUp } from "./clients";

test("the starting checklist includes Seann's Dec 2 additions and hides planned items", () => {
  const titles = DEFAULT_CHECKLIST.map(i => i.title).join("\n");
  for (const must of ["Manager on the Google profile", "Who owns each account", "Photos collected", "Owner editing login", "Google Search Console", "Privacy policy"]) {
    assert.ok(titles.includes(must), must);
  }
  assert.ok(DEFAULT_CHECKLIST.filter(i => i.planned).length >= 4);
  assert.ok(DEFAULT_CHECKLIST.filter(i => i.who === "owner").every(i => i.ownerStep), "every owner item says what the owner does");
});

test("owners type verification codes in themselves; nothing asks them to send a code", () => {
  for (const i of DEFAULT_CHECKLIST) {
    assert.ok(!/send (it|the code|me|us)/i.test(i.ownerStep ?? ""), i.title);
  }
  const google = DEFAULT_CHECKLIST.find(i => i.title.startsWith("Google Business Profile claimed"));
  assert.match(google?.ownerStep ?? "", /types any code into Google themselves/);
});

test("progress: skipped items don't count against the total", () => {
  assert.deepEqual(checklistProgress([{ status: "done" }, { status: "todo" }, { status: "skipped" }, { status: "waiting_owner" }]), { done: 1, total: 3, percent: 33 });
  assert.deepEqual(checklistProgress([]), { done: 0, total: 0, percent: 0 });
});

test("next up: the first open item for TownGrid and for the owner, one at a time", () => {
  const items = [
    { id: "1", title: "Manager invite", who: "owner", status: "done", sortOrder: 0 },
    { id: "2", title: "Accounts list", who: "towngrid", status: "todo", sortOrder: 1 },
    { id: "3", title: "Photos", who: "owner", status: "waiting_owner", sortOrder: 2 },
    { id: "4", title: "Claim Google", who: "owner", status: "todo", sortOrder: 3 },
  ];
  const n = nextUp(items);
  assert.equal(n.towngrid?.id, "2");
  assert.equal(n.owner?.id, "3");
});

test("client day counts from day 1", () => {
  assert.equal(clientDay("2026-12-02T15:00:00", new Date("2026-12-02T20:00:00")), 1);
  assert.equal(clientDay("2026-12-02T15:00:00", new Date("2026-12-31T09:00:00")), 30);
});
