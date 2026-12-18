import { test } from "node:test";
import assert from "node:assert/strict";
import { keepUntilFor, kindForType, photoCounts, statusBlockers, storageKey, videoRetention, type PhotoRuleInput } from "./clientPhotos";

const p = (extra: Partial<PhotoRuleInput> = {}): PhotoRuleInput => ({
  status: "received", hasPeople: false, personOk: false, personApproved: false, source: "owner_took", sourceOk: false, editedKey: null, useOriginal: false, ...extra,
});
const DAY = 86_400_000;

test("file kinds", () => {
  assert.equal(kindForType("image/jpeg"), "photo");
  assert.equal(kindForType("video/quicktime"), "video");
  assert.equal(kindForType("application/pdf"), null);
});

test("people: the person's OK is needed before In use, and their approval of an edit before Approved", () => {
  assert.deepEqual(statusBlockers(p({ hasPeople: false }), "in_use"), []);
  assert.equal(statusBlockers(p({ hasPeople: null }), "in_use").length, 1);
  assert.match(statusBlockers(p({ hasPeople: true }), "in_use")[0], /say OK/);
  assert.deepEqual(statusBlockers(p({ hasPeople: true }), "approved"), []); // no edit yet
  assert.equal(statusBlockers(p({ hasPeople: true, editedKey: "k" }), "approved").length, 1);
  assert.deepEqual(statusBlockers(p({ hasPeople: true, editedKey: "k", useOriginal: true }), "approved"), []);
  assert.deepEqual(statusBlockers(p({ hasPeople: true, personOk: true, editedKey: "k", personApproved: true }), "in_use"), []);
  assert.deepEqual(statusBlockers(p({ hasPeople: true }), "received"), []);
});

test("existing photos need the owner's written OK before In use", () => {
  assert.equal(statusBlockers(p({ source: "existing" }), "in_use").length, 1);
  assert.deepEqual(statusBlockers(p({ source: "existing", sourceOk: true }), "in_use"), []);
});

test("videos: deleted at 90 days only once used; unused ones are held", () => {
  const added = new Date("2026-12-18T12:00:00Z");
  const v = (status: string, at: number, fileDeletedAt: Date | null = null) =>
    videoRetention({ kind: "video", status, keepUntil: keepUntilFor(added), fileDeletedAt }, new Date(added.getTime() + at * DAY));
  assert.equal(v("received", 10), "fine");
  assert.equal(v("received", 84), "heads_up");
  assert.equal(v("in_use", 84), "fine");
  assert.equal(v("received", 91), "held");
  assert.equal(v("approved", 91), "held");
  assert.equal(v("in_use", 91), "delete_now");
  assert.equal(v("not_using", 91), "delete_now");
  assert.equal(v("in_use", 91, new Date()), "deleted");
  assert.equal(videoRetention({ kind: "photo", status: "in_use", keepUntil: null, fileDeletedAt: null }), "kept");
});

test("counts and storage keys", () => {
  assert.equal(photoCounts([{ kind: "photo", status: "received" }, { kind: "photo", status: "not_using" }, { kind: "video", status: "in_use" }]).text, "1 of 10 photos · 1 of 2 videos received");
  assert.equal(storageKey("c1", "p1", "original", "IMG_1.JPG"), "clients/c1/p1/original.jpg");
  assert.equal(storageKey("c1", "p1", "preview", "IMG_1.JPG"), "clients/c1/p1/preview.webp");
  assert.equal(storageKey("c1", "p1", "original", "../../x"), "clients/c1/p1/original.bin");
});
