// Step 7a: clients and their first 30 days (docs/STEP-7-CLIENTS-SPEC.md, docs/FIRST-30-DAYS-CHECKLIST.md).
// The master checklist is edited in Settings → 30-day checklist; each client gets its own copy
// when its deal moves to Won. "Planned" items stay hidden until they're offered.

export type ChecklistWho = "towngrid" | "owner";
export type ChecklistStatus = "todo" | "waiting_owner" | "done" | "skipped";
export type ClientStatus = "active" | "paused" | "ended";

export const CHECKLIST_STATUS_LABELS: Record<ChecklistStatus, string> = {
  todo: "To do",
  waiting_owner: "Waiting on owner",
  done: "Done",
  skipped: "Skipped",
};

export const CLIENT_STATUS_LABELS: Record<ClientStatus, string> = {
  active: "Active",
  paused: "Paused",
  ended: "Ended",
};

export interface ChecklistTemplateItem {
  section: string;
  title: string;
  who: ChecklistWho;
  /** For owner items: what the small step is, in plain words. */
  ownerStep?: string;
  planned?: boolean;
}

/** The starting list: Seann's checklist (Dec 2) plus the additions he approved the same day. */
export const DEFAULT_CHECKLIST: readonly ChecklistTemplateItem[] = [
  // Getting set up
  { section: "Getting set up", title: "TownGrid added as a Manager on the Google profile", who: "owner", ownerStep: "Accept the manager invite from Google (one tap in an email)" },
  { section: "Getting set up", title: "Who owns each account written down (all in the business's name)", who: "towngrid" },
  { section: "Getting set up", title: "Photos collected: at least 10 photos and a few short videos", who: "owner", ownerStep: "Send photos and short videos from your phone" },
  { section: "Getting set up", title: "Owner editing login set up", who: "towngrid" },
  // Found on Google
  { section: "Found on Google", title: "Google Business Profile claimed and verified", who: "owner", ownerStep: "Google verifies the owner by video, phone or postcard; the owner types any code into Google themselves (never sends it to anyone)" },
  { section: "Found on Google", title: "Name, address, phone and hours correct", who: "towngrid" },
  { section: "Found on Google", title: "Every service listed, with the right categories", who: "towngrid" },
  { section: "Found on Google", title: "At least 10 real photos added", who: "towngrid" },
  { section: "Found on Google", title: "Website, Book and Order buttons go to the right pages", who: "towngrid" },
  { section: "Found on Google", title: "Duplicate or wrong Google listings reported and fixed", who: "towngrid" },
  // Found everywhere else
  { section: "Found everywhere else", title: "Apple Maps (Apple Business Connect): iPhones, Siri and Apple Maps", who: "owner", ownerStep: "Apple verifies the owner" },
  { section: "Found everywhere else", title: "Bing Places (also used by some AI search tools)", who: "towngrid" },
  { section: "Found everywhere else", title: "Yelp claimed, wrong details fixed", who: "owner", ownerStep: "Yelp verifies the owner" },
  { section: "Found everywhere else", title: "Nextdoor business page", who: "towngrid" },
  { section: "Found everywhere else", title: "Facebook page: right details and the right main button", who: "towngrid" },
  { section: "Found everywhere else", title: "Instagram: business profile, contact buttons, link in bio", who: "towngrid" },
  { section: "Found everywhere else", title: "Business name reserved on TikTok (in the business's name), and on Instagram or Facebook if missing", who: "towngrid" },
  { section: "Found everywhere else", title: "Wrong addresses, old phone numbers and \"closed\" flags cleaned up", who: "towngrid" },
  // Your website
  { section: "Your website", title: "Live on your own domain (domain in the business's name)", who: "towngrid" },
  { section: "Your website", title: "Tap-to-call, and a Call, Book or Order button on every page", who: "towngrid" },
  { section: "Your website", title: "Answers to what customers call about: services, areas served, hours, prices or free estimates", who: "towngrid" },
  { section: "Your website", title: "Privacy policy, refund policy and contact page (standard template, not legal advice)", who: "towngrid" },
  { section: "Your website", title: "Google Search Console set up (Google told the new site exists)", who: "towngrid" },
  // Your reputation
  { section: "Your reputation", title: "Every Google review answered in your voice", who: "towngrid" },
  { section: "Your reputation", title: "Counter card: \"Review us on Google\" and \"Follow us on Instagram\"", who: "towngrid", planned: true },
  { section: "Your reputation", title: "Review link you can text a customer after a job", who: "towngrid", planned: true },
  // Looking professional
  { section: "Looking professional", title: "Business email (info@yourbusiness.com)", who: "towngrid", planned: true },
  { section: "Looking professional", title: "Logo files ready for print and online (optional, $49)", who: "towngrid" },
  // Staying current
  { section: "Staying current", title: "Instagram and Facebook posts started, 3 a week", who: "towngrid" },
  { section: "Staying current", title: "Holiday hours: we text you before each holiday and update everywhere", who: "towngrid", planned: true },
  { section: "Staying current", title: "First monthly article", who: "towngrid" },
  { section: "Staying current", title: "First monthly report scheduled", who: "towngrid" },
];

export interface ProgressItem { status: string }

/** Done and skipped both count as finished; skipped items don't count against the total. */
export function checklistProgress(items: readonly ProgressItem[]): { done: number; total: number; percent: number } {
  const counted = items.filter(i => i.status !== "skipped");
  const done = counted.filter(i => i.status === "done").length;
  const total = counted.length;
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 };
}

export interface NextItem { id: string; title: string; who: string; status: string; sortOrder: number }

/** What's next for TownGrid and for the owner: the first open item of each, in list order. */
export function nextUp<T extends NextItem>(items: readonly T[]): { towngrid: T | null; owner: T | null } {
  const open = [...items].filter(i => i.status === "todo" || i.status === "waiting_owner").sort((a, b) => a.sortOrder - b.sortOrder);
  return {
    towngrid: open.find(i => i.who === "towngrid") ?? null,
    owner: open.find(i => i.who === "owner") ?? null,
  };
}

/** Day N of the first 30 (day 1 = the start date). */
export function clientDay(startedAt: Date | string, now = new Date()): number {
  const start = new Date(startedAt);
  const days = Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) / 86_400_000);
  return days + 1;
}
