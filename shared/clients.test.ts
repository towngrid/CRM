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

test("Seann's Dec 2 list changes", async () => {
  const { DEFAULT_CHECKLIST: L } = await import("./clients");
  assert.match(L[0].title, /^Setup questionnaire done/);
  assert.equal(L[0].who, "owner");
  assert.equal(L.find(i => i.title.startsWith("Apple Maps"))?.who, "owner");
  const fbCheck = L.findIndex(i => i.title.startsWith("Check: you're an admin on your Facebook Page"));
  const connect = L.findIndex(i => i.title.startsWith("Instagram and Facebook connected on our Upload-Post"));
  assert.ok(fbCheck >= 0 && connect === fbCheck + 1, "the owner's check comes right before the connect call");
  assert.equal(L[connect].who, "both");
  assert.match(L[connect].ownerStep ?? "", /never share passwords/);
  assert.ok(L.some(i => i.title === "Every Google review answered the way you would"));
  assert.equal(L.find(i => i.title.startsWith("Online payments (Stripe)"))?.planned, true);
  assert.equal(L.find(i => i.title === "Request or booking form working")?.siteMode, "towngrid_site");
  const keep = L.filter(i => i.siteMode === "keep_site").map(i => i.title);
  assert.equal(keep.length, 3);
  assert.ok(keep[0].includes("never their password"));
});

test("website path: items for the other path don't count; done or noted ones stay after a switch", async () => {
  const { onCurrentPath, keepAfterSwitch, nextUp: next } = await import("./clients");
  assert.equal(onCurrentPath(null, "keep_site"), true);
  assert.equal(onCurrentPath("towngrid_site", "towngrid_site"), true);
  assert.equal(onCurrentPath("towngrid_site", "keep_site"), false);
  assert.equal(keepAfterSwitch({ status: "todo" }), false);
  assert.equal(keepAfterSwitch({ status: "done" }), true);
  assert.equal(keepAfterSwitch({ status: "todo", proofNote: "domain bought" }), true);
  const n = next([{ id: "a", title: "Connect FB/IG", who: "both", status: "todo", sortOrder: 0 }]);
  assert.equal(n.owner?.id, "a");
  assert.equal(n.towngrid?.id, "a");
});

test("client numbers show as TG-0001 and can be typed several ways", async () => {
  const { clientNumberLabel, parseClientNumber } = await import("./clients");
  assert.equal(clientNumberLabel(1), "TG-0001");
  assert.equal(clientNumberLabel(23), "TG-0023");
  assert.equal(clientNumberLabel(12345), "TG-12345");
  for (const s of ["TG-0001", "tg-1", "TG1", "0001", "1", " tg 0001 "]) assert.equal(parseClientNumber(s), 1, s);
  assert.equal(parseClientNumber("Joe's Pizza"), null);
  assert.equal(parseClientNumber("TG-0000"), null);
});
