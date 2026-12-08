import assert from "node:assert/strict";
import { test } from "node:test";
import { checkDue, compareSnapshots, factsFromLead, leadFactsDate, type SnapshotFacts } from "./clientSnapshots";

const lead = {
  rating: 4.4, reviewCount: 38, checkedAt: "2026-11-20T12:00:00Z",
  findings: {
    website: { url: "https://joes.example", loads: "yes", phoneFriendly: "no", copyrightYear: 2019, googleButton: "ok" },
    social: { facebookUrl: "https://facebook.com/joes", instagramUrl: null, notLinkedFromSite: true },
    pass2: { at: "2026-11-25T12:00:00Z", unclaimed: true, ownerRepliesOfNewest10: 0, reviewsChecked: 10, unansweredBadReview: true, newestUpdateDate: null, postsFound: 0, ownerPhotoCount: 0, newestReviewDate: "2026-11-01T00:00:00Z" },
  },
};

test("the free 'before' comes from the Business Search record, dated when it was checked", () => {
  const f = factsFromLead(lead);
  assert.equal(f.google.claimed, false);
  assert.equal(f.google.ownerRepliesOfNewest10, 0);
  assert.equal(f.website.phoneFriendly, "no");
  assert.equal(f.social.facebook, true);
  assert.equal(f.social.instagram, false);
  assert.equal(f.social.linkedFromWebsite, false);
  assert.equal(leadFactsDate(lead)?.toISOString(), "2026-11-25T12:00:00.000Z");
});

test("without a Google profile check, those facts are left unmeasured, not guessed", () => {
  const f = factsFromLead({ rating: 4, reviewCount: 9, findings: { website: {}, social: {} } });
  assert.equal(f.google.claimed, null);
  assert.equal(f.google.ownerRepliesOfNewest10, null);
});

test("before and after: only facts measured in both, with real improvements marked", () => {
  const before = factsFromLead(lead);
  const after: SnapshotFacts = {
    ...before,
    google: { ...before.google, claimed: true, ownerRepliesOfNewest10: 10, unansweredBadReview: false, ownerPhotoCount: 14, newestUpdateDate: "2026-12-20T00:00:00Z", postsFound: 2, reviewCount: 45 },
    website: { ...before.website, phoneFriendly: "yes" },
    social: { facebook: true, instagram: null, linkedFromWebsite: true },
  };
  const rows = compareSnapshots(before, after);
  const by = (k: string) => rows.find(r => r.key === k)!;
  assert.deepEqual([by("claimed").before, by("claimed").latest, by("claimed").direction], ["No", "Yes", "better"]);
  assert.deepEqual([by("replies").before, by("replies").latest, by("replies").direction], ["0 of 10", "10 of 10", "better"]);
  assert.equal(by("badReview").direction, "better");
  assert.equal(by("photos").latest, "14");
  assert.equal(by("phone").direction, "better");
  assert.equal(by("reviews").direction, "better");
  assert.ok(!rows.some(r => r.key === "instagram"), "Instagram wasn't measured in the latest check, so it isn't shown");
});

test("a check is due after 30 days", () => {
  const now = new Date("2026-12-31T12:00:00Z");
  assert.equal(checkDue(null, now), true);
  assert.equal(checkDue("2026-12-15T12:00:00Z", now), false);
  assert.equal(checkDue("2026-11-30T12:00:00Z", now), true);
});
