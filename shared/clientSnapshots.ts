// Step 7c: before-and-after facts for a client (docs/STEP-7C-PLAN.md). Only measured facts; a fact
// that wasn't measured is null and never shown as a change. No promises, no estimates.

export interface SnapshotFacts {
  google: {
    claimed: boolean | null;
    rating: number | null;
    reviewCount: number | null;
    ownerRepliesOfNewest10: number | null;
    reviewsChecked: number | null;
    unansweredBadReview: boolean | null;
    newestUpdateDate: string | null;
    postsFound: number | null;
    ownerPhotoCount: number | null;
    newestReviewDate: string | null;
  };
  website: {
    url: string | null;
    loads: "yes" | "no" | "unknown" | null;
    phoneFriendly: "yes" | "no" | "unknown" | null;
    copyrightYear: number | null;
    googleButton: string | null; // ok, missing, social, ordering_site, dead
  };
  social: {
    facebook: boolean | null;
    instagram: boolean | null;
    linkedFromWebsite: boolean | null;
  };
}

const n = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const s = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);

/** Facts from a Business Search record (free): rating and reviews from the Maps result, plus Pass 1 and Pass 2. */
export function factsFromLead(lead: { rating?: number | null; reviewCount?: number | null; findings?: unknown }): SnapshotFacts {
  const f = (lead.findings ?? {}) as any;
  const w = f.website ?? {};
  const social = f.social ?? {};
  const p2 = f.pass2 ?? null;
  return {
    google: {
      claimed: p2 ? !p2.unclaimed : null,
      rating: n(lead.rating),
      reviewCount: n(lead.reviewCount),
      ownerRepliesOfNewest10: p2 ? n(p2.ownerRepliesOfNewest10) : null,
      reviewsChecked: p2 ? n(p2.reviewsChecked) : null,
      unansweredBadReview: p2 ? !!p2.unansweredBadReview : null,
      newestUpdateDate: p2 ? s(p2.newestUpdateDate) : null,
      postsFound: p2 ? n(p2.postsFound) : null,
      ownerPhotoCount: p2 ? n(p2.ownerPhotoCount) : null,
      newestReviewDate: p2 ? s(p2.newestReviewDate) : null,
    },
    website: {
      url: s(w.url),
      loads: w.url ? (w.loads ?? null) : null,
      phoneFriendly: w.url ? (w.phoneFriendly ?? null) : null,
      copyrightYear: n(w.copyrightYear),
      googleButton: s(w.googleButton),
    },
    social: {
      facebook: "facebookUrl" in social ? !!social.facebookUrl : null,
      instagram: "instagramUrl" in social ? !!social.instagramUrl : null,
      linkedFromWebsite: typeof social.notLinkedFromSite === "boolean" ? !social.notLinkedFromSite : null,
    },
  };
}

/** When a Business Search record's checks were made (Pass 2 date if it ran, else when it was checked). */
export function leadFactsDate(lead: { checkedAt?: Date | string | null; findings?: unknown }): Date | null {
  const p2 = ((lead.findings ?? {}) as any).pass2;
  const d = p2?.at ?? lead.checkedAt;
  return d ? new Date(d) : null;
}

export const BEFORE_MAX_AGE_DAYS = 60;

export type Direction = "better" | "worse" | "same" | "new";
export interface CompareRow { key: string; label: string; before: string; latest: string; direction: Direction }

const yesNo = (v: boolean | null) => (v == null ? null : v ? "Yes" : "No");
const date = (v: string | null) => (v ? new Date(v).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "None");

/**
 * Rows for the Before-and-after card: only facts measured in both snapshots. `better` means the
 * change is good for the client (e.g. more owner replies), never a promise of results.
 */
export function compareSnapshots(before: SnapshotFacts, latest: SnapshotFacts): CompareRow[] {
  const rows: CompareRow[] = [];
  const add = (key: string, label: string, b: string | null, l: string | null, dir: (bv: any, lv: any) => Direction, bv: any, lv: any) => {
    if (b == null || l == null) return;
    rows.push({ key, label, before: b, latest: l, direction: b === l ? "same" : dir(bv, lv) });
  };
  const more = (bv: number, lv: number): Direction => (lv > bv ? "better" : lv < bv ? "worse" : "same");
  const boolGood = (bv: boolean, lv: boolean): Direction => (lv && !bv ? "better" : !lv && bv ? "worse" : "same");

  const g0 = before.google, g1 = latest.google;
  add("claimed", "Google profile claimed", yesNo(g0.claimed), yesNo(g1.claimed), boolGood, g0.claimed, g1.claimed);
  if (g0.ownerRepliesOfNewest10 != null && g1.ownerRepliesOfNewest10 != null) {
    add("replies", "Recent reviews answered by the owner",
      `${g0.ownerRepliesOfNewest10} of ${g0.reviewsChecked ?? 10}`, `${g1.ownerRepliesOfNewest10} of ${g1.reviewsChecked ?? 10}`,
      more, g0.ownerRepliesOfNewest10, g1.ownerRepliesOfNewest10);
  }
  if (g0.unansweredBadReview != null && g1.unansweredBadReview != null) {
    add("badReview", "Unanswered 1–2 star review among the newest", yesNo(g0.unansweredBadReview), yesNo(g1.unansweredBadReview),
      (bv: boolean, lv: boolean) => (bv && !lv ? "better" : !bv && lv ? "worse" : "same"), g0.unansweredBadReview, g1.unansweredBadReview);
  }
  add("photos", "Photos from the owner on Google", g0.ownerPhotoCount == null ? null : String(g0.ownerPhotoCount), g1.ownerPhotoCount == null ? null : String(g1.ownerPhotoCount), more, g0.ownerPhotoCount, g1.ownerPhotoCount);
  if (g0.postsFound != null && g1.postsFound != null) {
    add("updates", "Latest Google Update post", date(g0.newestUpdateDate), date(g1.newestUpdateDate),
      (bv: string | null, lv: string | null) => (lv && (!bv || lv > bv) ? "better" : "same"), g0.newestUpdateDate, g1.newestUpdateDate);
  }
  add("reviews", "Google reviews", g0.reviewCount == null ? null : String(g0.reviewCount), g1.reviewCount == null ? null : String(g1.reviewCount), more, g0.reviewCount, g1.reviewCount);
  add("rating", "Google rating", g0.rating == null ? null : g0.rating.toFixed(1), g1.rating == null ? null : g1.rating.toFixed(1), more, g0.rating, g1.rating);

  const w0 = before.website, w1 = latest.website;
  add("website", "Has a working website", w0.loads == null && !w0.url ? "No" : w0.loads === "yes" ? "Yes" : w0.url ? "Not working" : null,
    w1.loads == null && !w1.url ? "No" : w1.loads === "yes" ? "Yes" : w1.url ? "Not working" : null,
    (_b: any, _l: any) => (w1.loads === "yes" ? "better" : "worse"), null, null);
  if (w0.url && w1.url) add("phone", "Website works well on phones", w0.phoneFriendly === "yes" ? "Yes" : w0.phoneFriendly === "no" ? "No" : null, w1.phoneFriendly === "yes" ? "Yes" : w1.phoneFriendly === "no" ? "No" : null, boolGood, w0.phoneFriendly === "yes", w1.phoneFriendly === "yes");
  const btn = (v: string | null) => (v == null ? null : v === "ok" ? "Goes to the website" : v === "missing" ? "Missing" : v === "social" ? "Goes to Facebook/Instagram" : v === "ordering_site" ? "Goes to an ordering site" : "Broken");
  add("button", "Google's Website button", btn(w0.googleButton), btn(w1.googleButton), (_b: any, _l: any) => (w1.googleButton === "ok" ? "better" : "worse"), null, null);

  const s0 = before.social, s1 = latest.social;
  add("facebook", "Facebook page found", yesNo(s0.facebook), yesNo(s1.facebook), boolGood, s0.facebook, s1.facebook);
  add("instagram", "Instagram found", yesNo(s0.instagram), yesNo(s1.instagram), boolGood, s0.instagram, s1.instagram);
  add("linked", "Social linked from the website", yesNo(s0.linkedFromWebsite), yesNo(s1.linkedFromWebsite), boolGood, s0.linkedFromWebsite, s1.linkedFromWebsite);
  return rows;
}

/** A check is due when the newest snapshot is 30+ days old (or there is none). */
export function checkDue(newestTakenAt: Date | string | null, now = new Date()): boolean {
  if (!newestTakenAt) return true;
  return now.getTime() - new Date(newestTakenAt).getTime() >= 30 * 86_400_000;
}
