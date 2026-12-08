// Step 7a: clients and their first 30 days (docs/STEP-7-CLIENTS-SPEC.md, docs/FIRST-30-DAYS-CHECKLIST.md).
// The master checklist is edited in Settings → 30-day checklist; each client gets its own copy
// when its deal moves to Won. "Planned" items stay hidden until they're offered.

export type ChecklistWho = "towngrid" | "owner" | "both";
/** Which website path a client is on (Seann, Dec 2): a TownGrid-built site, or keep their own site. */
export type WebsiteMode = "towngrid_site" | "keep_site";

export const WHO_LABELS: Record<ChecklistWho, string> = { towngrid: "TownGrid", owner: "Owner", both: "Owner + TownGrid" };
export const WEBSITE_MODE_LABELS: Record<WebsiteMode, string> = { towngrid_site: "TownGrid site", keep_site: "Keep their site" };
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
  /** Only for clients on this website path; leave out for every client. */
  siteMode?: WebsiteMode;
}

/** The starting list: Seann's checklist (Dec 2) plus the additions he approved the same day. */
export const DEFAULT_CHECKLIST: readonly ChecklistTemplateItem[] = [
  // Getting set up
  { section: "Getting set up", title: "Setup questionnaire done (brand guide: services, towns, customers, voice, words to avoid)", who: "owner", ownerStep: "Fill in the setup questionnaire" },
  { section: "Getting set up", title: "TownGrid added as a Manager on the Google profile", who: "owner", ownerStep: "Accept the manager invite from Google (one tap in an email)" },
  { section: "Getting set up", title: "Who owns each account written down (all in the business's name)", who: "towngrid" },
  { section: "Getting set up", title: "Photos collected: at least 10 photos and a few short videos", who: "owner", ownerStep: "Send photos and short videos from your phone" },
  { section: "Getting set up", title: "Check: you're an admin on your Facebook Page, and your Instagram is a business account", who: "owner", ownerStep: "Check both before the onboarding call" },
  { section: "Getting set up", title: "Instagram and Facebook connected on our Upload-Post connect page (done together on the onboarding call, about 15 min)", who: "both", ownerStep: "The owner logs in themselves on the call; never share passwords" },
  { section: "Getting set up", title: "Owner editing login set up", who: "towngrid", siteMode: "towngrid_site" },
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
  // Your website: TownGrid site path
  { section: "Your website", title: "Live on your own domain (domain in the business's name)", who: "towngrid", siteMode: "towngrid_site" },
  { section: "Your website", title: "Tap-to-call, and a Call, Book or Order button on every page", who: "towngrid", siteMode: "towngrid_site" },
  { section: "Your website", title: "Answers to what customers call about: services, areas served, hours, prices or free estimates", who: "towngrid", siteMode: "towngrid_site" },
  { section: "Your website", title: "Request or booking form working", who: "towngrid", siteMode: "towngrid_site" },
  { section: "Your website", title: "Online payments (Stripe) set up", who: "towngrid", siteMode: "towngrid_site", planned: true },
  { section: "Your website", title: "Privacy policy, refund policy and contact page (standard template, not legal advice)", who: "towngrid", siteMode: "towngrid_site" },
  { section: "Your website", title: "Google Search Console set up (Google told the new site exists)", who: "towngrid", siteMode: "towngrid_site" },
  // Your website: keep-their-site path (decided Dec 1, see the FAQ)
  { section: "Your website", title: "Added as editor or blog writer on their site (never their password)", who: "owner", ownerStep: "Add TownGrid as an editor or blog writer on your site", siteMode: "keep_site" },
  { section: "Your website", title: "Website check-up done (hours, phone, buttons, menu)", who: "towngrid", siteMode: "keep_site" },
  { section: "Your website", title: "Google's Website, Book and Order buttons point to the right pages of their site", who: "towngrid", siteMode: "keep_site" },
  // Your reputation
  { section: "Your reputation", title: "Every Google review answered the way you would", who: "towngrid" },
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
    towngrid: open.find(i => i.who === "towngrid" || i.who === "both") ?? null,
    owner: open.find(i => i.who === "owner" || i.who === "both") ?? null,
  };
}

/** An item belongs to the client's current path when it's for every client or for that path. */
export function onCurrentPath(itemSiteMode: string | null | undefined, clientMode: string): boolean {
  return !itemSiteMode || itemSiteMode === clientMode;
}

/** When a client switches paths, an old-path item stays (marked) only if it was done or has a note. */
export function keepAfterSwitch(item: { status: string; proofNote?: string | null; proofUrl?: string | null }): boolean {
  return item.status === "done" || !!item.proofNote?.trim() || !!item.proofUrl?.trim();
}

/** Day N of the first 30 (day 1 = the start date). */
export function clientDay(startedAt: Date | string, now = new Date()): number {
  const start = new Date(startedAt);
  const days = Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) / 86_400_000);
  return days + 1;
}

/** Client number as shown everywhere: 1 → "TG-0001" (Seann, Dec 7). */
export function clientNumberLabel(n: number | null | undefined): string {
  return n ? `TG-${String(n).padStart(4, "0")}` : "";
}

/** "TG-0001", "tg1", "0001" or "1" → 1; anything else → null. */
export function parseClientNumber(text: string): number | null {
  const m = text.trim().match(/^(?:tg[-\s]?)?0*(\d{1,7})$/i);
  return m ? Number(m[1]) || null : null;
}
