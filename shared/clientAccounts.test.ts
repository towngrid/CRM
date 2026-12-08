import assert from "node:assert/strict";
import { test } from "node:test";
import { ACCOUNT_PLATFORMS, USUAL_ACCOUNTS, leavingStatus, leavingSummary, stillHasAccess } from "./clientAccounts";
import { clientAccounts } from "./schema";

test("the accounts table has no password field", () => {
  const columns = Object.keys(clientAccounts).concat(Object.values((clientAccounts as any)[Symbol.for("drizzle:Columns")] ?? {}).map((c: any) => c.name));
  assert.ok(!columns.some(c => /^password$|password_value|secret|pin$/i.test(c)), columns.join(","));
  assert.ok(columns.some(c => /password_location|passwordLocation/.test(c)), "only where the password is kept");
});

test("the usual accounts are real platforms", () => {
  for (const p of USUAL_ACCOUNTS) assert.ok((ACCOUNT_PLATFORMS as readonly string[]).includes(p), p);
});

test("leaving: done only when TownGrid has no access and the business owns everything", () => {
  const a = { platform: "Google Business Profile", owner: "business", towngridAccess: "manager" };
  const b = { platform: "Domain (web address)", owner: "someone_else", towngridAccess: "none" };
  assert.equal(stillHasAccess(a), true);
  assert.equal(stillHasAccess({ ...a, accessRemovedAt: new Date() }), false);
  assert.deepEqual(leavingStatus([a, b]), { accessLeft: 1, notOwned: 1, done: false });
  assert.deepEqual(leavingStatus([{ ...a, accessRemovedAt: new Date() }, { ...b, owner: "business" }]), { accessLeft: 0, notOwned: 0, done: true });
});

test("the owner summary lists every account and says the business owns them", () => {
  const s = leavingSummary("Joe's Pizza", [
    { platform: "Google Business Profile", accountName: "Joe's Pizza Glen Cove", owner: "business", towngridAccess: "manager", accessRemovedAt: new Date() },
    { platform: "Instagram", owner: "business", towngridAccess: "none" },
  ], "Joe");
  assert.match(s, /^Hi Joe,/);
  assert.match(s, /Google Business Profile: Joe's Pizza Glen Cove: in Joe's Pizza's name; TownGrid has no access/);
  assert.match(s, /Everything is in your name, and TownGrid no longer has access\./);
  assert.ok(!/password/i.test(s));
});
