// Step 7d: the owner's to-do coach (docs/STEP-7D-PLAN.md, OK'd by Seann Dec 18).
// One owner step at a time, in a friendly coach voice. Nothing is sent from the CRM: Seann copies
// the message and sends it himself (texting waits for Quo, email waits for SEAP).
// Praise uses only facts measured on the client's own before-and-after card, or the checklist itself.

export type CoachKind = "welcome" | "ask" | "reminder" | "done" | "progress" | "progress_none";
export const COACH_KINDS: CoachKind[] = ["welcome", "ask", "reminder", "done", "progress", "progress_none"];

export const COACH_KIND_LABELS: Record<CoachKind, string> = {
  welcome: "Welcome (day 1, sent with the first ask)",
  ask: "Ask",
  reminder: "Gentle reminder",
  done: "Well done",
  progress: "Progress so far",
  progress_none: "Progress so far (nothing measured yet)",
};

/** Days an owner step waits before the gentle reminder is offered (Seann, Dec 18). */
export const REMINDER_DAYS = 4;
/** A progress message after every Nth owner step done (Seann, Dec 18), plus on these client days. */
export const PROGRESS_EVERY = 2;
export const PROGRESS_DAYS = [14, 30];

/** The fill-ins a message may use. */
export const COACH_TOKENS = ["[First_Name]", "[Business]", "[Step]", "[Questionnaire_Link]", "[Done_Count]", "[Owner_Total]", "[Measured_Facts]"] as const;

// ── The starting library (Seann approved the wording in docs/STEP-7D-PLAN.md, Dec 18) ──
export interface DefaultCoachMessage { kind: CoachKind; itemTitle?: string; versions: string[] }

const T = {
  questionnaire: "Setup questionnaire done (brand guide: services, towns, customers, voice, words to avoid)",
  manager: "TownGrid added as a Manager on the Google profile",
  photos: "Photos collected: at least 10 photos and a few short videos",
  fbCheck: "Check: you're an admin on your Facebook Page, and your Instagram is a business account",
  uploadPost: "Instagram and Facebook connected on our Upload-Post connect page (done together on the onboarding call, about 15 min)",
  gbp: "Google Business Profile claimed and verified",
  apple: "Apple Maps (Apple Business Connect): iPhones, Siri and Apple Maps",
  yelp: "Yelp claimed, wrong details fixed",
  editor: "Added as editor or blog writer on their site (never their password)",
};

export const DEFAULT_COACH_MESSAGES: DefaultCoachMessage[] = [
  { kind: "welcome", versions: [
    "Hi [First_Name], welcome to TownGrid! Over the next 30 days I'll handle most of the work. Now and then I'll send you one small thing to do, usually 2 minutes. Here's the first one:",
    "Hi [First_Name], so glad to have [Business] with us. I'll do the heavy lifting this month. Every so often I'll ask you for one quick thing, never more than one at a time. Here's the first:",
  ] },
  { kind: "ask", versions: ["Quick one when you have a couple of minutes: [Step]. Thanks, [First_Name]! – Seann"] },
  { kind: "ask", itemTitle: T.questionnaire, versions: [
    "Quick one when you have 5 minutes: tell me about [Business] (your services, towns and how you like to sound) here: [Questionnaire_Link] No logins, works on your phone. – Seann",
    "Hi [First_Name], first step: a short questionnaire so everything I write sounds like you: [Questionnaire_Link] About 5 minutes. – Seann",
  ] },
  { kind: "ask", itemTitle: T.manager, versions: [
    "Quick one: Google is sending you an email inviting TownGrid to help manage your profile. Just tap Accept. That's it! You stay the owner. – Seann",
    "Hi [First_Name], watch for an email from Google about TownGrid managing your Business Profile. One tap on Accept and I can get to work. You keep full ownership. – Seann",
  ] },
  { kind: "ask", itemTitle: T.photos, versions: [
    "When you have a minute, could you send me 10 or so photos from your phone: your work, your place, your team (with their OK)? A few short videos are great too. Real beats perfect. – Seann",
    "Hi [First_Name], photos are next. Snap 10 of [Business] as it really is: the work, the place, the people (if they're OK with it). Send them whenever it suits you. – Seann",
  ] },
  { kind: "ask", itemTitle: T.fbCheck, versions: [
    "Before our setup call, two quick checks: are you an admin on your Facebook Page, and is your Instagram set to a business account? If you're not sure, no problem, we'll look together. – Seann",
  ] },
  { kind: "ask", itemTitle: T.uploadPost, versions: [
    "On our call we'll connect your Facebook and Instagram so I can post for you. You'll log in yourself on your own screen, so you never need to share a password. About 15 minutes. – Seann",
  ] },
  { kind: "ask", itemTitle: T.gbp, versions: [
    "Quick one when you have 2 minutes: Google is going to send you a code to confirm you own your profile. When it arrives, type it into Google yourself. That's it! (Never send that code to anyone, including me.) – Seann",
    "Hi [First_Name], Google wants to confirm you're the owner, by video, phone or postcard. When the code comes, you enter it straight into Google. Please never send it to anyone, me included. – Seann",
  ] },
  { kind: "ask", itemTitle: T.apple, versions: [
    "Next up: Apple Maps (iPhones and Siri). Apple will check you're the owner, usually with a call or a code. Type any code into Apple yourself, and never send it to anyone, including me. – Seann",
  ] },
  { kind: "ask", itemTitle: T.yelp, versions: [
    "Quick one: Yelp wants to confirm you own [Business]'s page. If they send a code or call, handle it right there in Yelp, and never send the code to anyone, including me. – Seann",
  ] },
  { kind: "ask", itemTitle: T.editor, versions: [
    "Could you add TownGrid as an editor or blog writer on your website? I'll send you the exact steps for your site. This way you never have to share your password. – Seann",
  ] },
  { kind: "reminder", versions: [
    "No rush, just a gentle nudge on this one: [Step]. If anything's in the way, reply and I'll help. – Seann",
    "Hi [First_Name], still on your list when you get a chance: [Step]. Happy to walk you through it if that's easier. – Seann",
  ] },
  { kind: "done", versions: [
    "Done! Thanks, [First_Name]. That one's off your list. – Seann",
    "Nice work, that's checked off. I'll take it from here. – Seann",
    "Look at you go! [Step]: done. – Seann",
  ] },
  { kind: "done", itemTitle: T.gbp, versions: ["Look at you! Your Google profile is officially yours now. That's a big one. – Seann"] },
  { kind: "done", itemTitle: T.manager, versions: ["Got it, thank you! I can work on your Google profile now. Nothing else needed from you on this one. – Seann"] },
  { kind: "done", itemTitle: T.photos, versions: ["These are great, thank you. Real photos of [Business] make all the difference. I'll take it from here. – Seann"] },
  { kind: "progress", versions: [
    "You're [Done_Count] of [Owner_Total] into your first month. Since you started: [Measured_Facts]. – Seann",
    "Quick update, [First_Name]: [Done_Count] of your [Owner_Total] steps are done. Here's what's changed so far: [Measured_Facts]. – Seann",
  ] },
  { kind: "progress_none", versions: [
    "You're [Done_Count] of [Owner_Total] into your first month. Thanks for keeping things moving, [First_Name]. – Seann",
  ] },
];

/** Library key: general messages use the kind; a checklist item's own message adds its id. */
export function coachKey(kind: CoachKind, checklistItemId?: string | null): string {
  return checklistItemId && (kind === "ask" || kind === "done") ? `${kind}:${checklistItemId}` : kind;
}

// ── Word check (brand guide "words to avoid" and promise words) ──
const AVOID: Array<[RegExp, string]> = [
  [/\bSEO\b/i, "SEO (say: show up when people search Google)"],
  [/\balgorithm/i, "algorithm"],
  [/\bviral\b/i, "go viral"],
  [/\bguarantee/i, "guarantee"],
  [/\bdouble (your|the)\b/i, "double your… (a promised result)"],
  [/\bmore (customers|calls|sales|orders|business)\b/i, "a promised result (more customers, calls or sales)"],
  [/\bmost (businesses|owners)\b/i, "a general comparison (most businesses…)"],
  [/\b(doordash|uber ?eats|grubhub|seamless|slice|wix|squarespace|godaddy|yelp ads)\b/i, "a company named by name (use the general word)"],
  [/\bmarketing agency\b/i, "marketing agency (say: internet marketing service)"],
  [/!!/, "stacked exclamation points"],
];
// Yelp itself is a place the owner verifies; only "Yelp ads" is flagged. Unknown tokens are flagged too.
export function wordWarnings(text: string): string[] {
  const out = AVOID.filter(([re]) => re.test(text)).map(([, why]) => why);
  for (const m of text.match(/\[[A-Za-z_]+\]/g) ?? []) if (!(COACH_TOKENS as readonly string[]).includes(m)) out.push(`unknown fill-in ${m}`);
  return out;
}

// ── Filling in ──
export interface CoachFill {
  firstName: string | null;
  business: string;
  step?: string | null;
  questionnaireLink?: string | null;
  doneCount?: number;
  ownerTotal?: number;
  measuredFacts?: string | null;
}

/** Missing values become [[NEEDS …]] so the message is held, the same as cold emails. */
export function fillCoach(text: string, f: CoachFill): string {
  const need = (what: string) => `[[NEEDS ${what}]]`;
  return text
    .replaceAll("[First_Name]", f.firstName?.trim() || need("the owner's first name on the contact"))
    .replaceAll("[Business]", f.business.trim() || need("the business name"))
    .replaceAll("[Step]", f.step?.trim() || need("the step"))
    .replaceAll("[Questionnaire_Link]", f.questionnaireLink || need("the questionnaire link"))
    .replaceAll("[Done_Count]", f.doneCount == null ? need("the step count") : String(f.doneCount))
    .replaceAll("[Owner_Total]", f.ownerTotal == null ? need("the step count") : String(f.ownerTotal))
    .replaceAll("[Measured_Facts]", f.measuredFacts?.trim() || need("measured facts"));
}

export function heldReason(text: string): string | null {
  const m = text.match(/\[\[NEEDS ([^\]]+)\]\]/);
  return m ? `Needs ${m[1]}` : null;
}

/** "Google profile claimed: No → Yes; Owner photos on Google: 0 → 14" from the before-and-after rows that got better. */
export function measuredFactsText(rows: Array<{ label: string; before: string; latest: string; direction: string }>): string | null {
  const better = rows.filter(r => r.direction === "better");
  return better.length ? better.map(r => `${r.label}: ${r.before} → ${r.latest}`).join("; ") : null;
}

/** Which version to offer: the first this client hasn't had for this key; when all were used, the one used longest ago. */
export function pickVersion(count: number, usedInOrder: number[]): number {
  if (count <= 1) return 0;
  for (let i = 0; i < count; i++) if (!usedInOrder.includes(i)) return i;
  let best = 0, bestAt = Infinity;
  for (let i = 0; i < count; i++) { const at = usedInOrder.lastIndexOf(i); if (at < bestAt) { bestAt = at; best = i; } }
  return best;
}

// ── What the coach offers now ──
export interface CoachItem { id: string; title: string; who: string; ownerStep: string | null; status: string; sortOrder: number; templateId: string | null; doneAt: Date | string | null; waitingSince: Date | string | null }
export interface CoachEvent { coachKind: string | null; checklistRowId: string | null; messageKey: string | null; version: number | null; meta: unknown; createdAt: Date | string }
export interface CoachOffer { kind: CoachKind; itemId: string | null; why: string }

const ms = (d: Date | string) => new Date(d).getTime();
const isOwner = (i: CoachItem) => i.who === "owner" || i.who === "both";

/** Owner steps done and in total (current path only; skipped items don't count). */
export function ownerCounts(items: CoachItem[]): { done: number; total: number } {
  const mine = items.filter(i => isOwner(i) && i.status !== "skipped");
  return { done: mine.filter(i => i.status === "done").length, total: mine.length };
}

/**
 * The messages due now, in the order to send them: well done (for steps the coach asked about),
 * progress so far, then the current step's ask or a gentle reminder. Skipped messages count as handled.
 */
export function coachOffers(items: CoachItem[], events: CoachEvent[], clientStartedAt: Date | string, now = new Date()): CoachOffer[] {
  const offers: CoachOffer[] = [];
  const has = (kind: string, rowId: string | null, after?: number) =>
    events.some(e => e.coachKind === kind && (rowId === null || e.checklistRowId === rowId) && (after == null || ms(e.createdAt) >= after));
  const asked = (rowId: string) => events.some(e => (e.coachKind === "ask" || e.coachKind === "welcome") && e.checklistRowId === rowId);

  for (const i of items.filter(isOwner).sort((a, b) => a.sortOrder - b.sortOrder)) {
    if (i.status === "done" && asked(i.id) && !has("done", i.id)) offers.push({ kind: "done", itemId: i.id, why: "Marked done" });
  }

  const { done } = ownerCounts(items);
  const progressEvents = events.filter(e => e.coachKind === "progress").sort((a, b) => ms(a.createdAt) - ms(b.createdAt));
  const last = progressEvents[progressEvents.length - 1];
  const lastCount = Number((last?.meta as { doneCount?: number } | null)?.doneCount ?? 0);
  const start = ms(clientStartedAt);
  const day = Math.floor((now.getTime() - start) / 86_400_000) + 1;
  const dayDue = PROGRESS_DAYS.find(d => day >= d && !progressEvents.some(e => ms(e.createdAt) >= start + (d - 1) * 86_400_000));
  if (done > 0 && done >= lastCount + PROGRESS_EVERY) offers.push({ kind: "progress", itemId: null, why: `${done} owner steps done` });
  else if (dayDue && done > 0) offers.push({ kind: "progress", itemId: null, why: `Day ${dayDue}` });

  const current = items.filter(i => isOwner(i) && (i.status === "todo" || i.status === "waiting_owner")).sort((a, b) => a.sortOrder - b.sortOrder)[0];
  if (current) {
    const welcomed = events.some(e => e.coachKind === "welcome");
    if (!asked(current.id)) offers.push({ kind: welcomed ? "ask" : "welcome", itemId: current.id, why: welcomed ? "Next owner step" : "First message" });
    else if (current.status === "waiting_owner" && current.waitingSince) {
      const since = ms(current.waitingSince);
      if (now.getTime() - since >= REMINDER_DAYS * 86_400_000 && !has("reminder", current.id, since)) {
        offers.push({ kind: "reminder", itemId: current.id, why: `Waiting ${Math.floor((now.getTime() - since) / 86_400_000)} days` });
      }
    }
  }
  return offers;
}
