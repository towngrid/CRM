// Setup questionnaire: your tech (Dec 3). Wording exactly as in docs/TECH-QUESTIONNAIRE.md
// (master copy: the TownGrid Business Reference doc). Answers are stored on the client
// (clients.tech_profile). Never ask for or store passwords, PINs or account numbers.

export const TECH_INTRO = "So we can work with the tools you already use, and never ask you to switch.";
export const TECH_FOOTER = "Never send us passwords. We'll show you how to give us access safely.";

export type TechQuestionKind = "single" | "multi" | "scale" | "text";
export interface TechQuestion {
  n: number;
  key: string;
  section: string;
  label: string;
  kind: TechQuestionKind;
  options?: readonly string[];
  /** Multi-choice "Other" that takes a few words. */
  otherText?: string;
}

export const TECH_QUESTIONS: readonly TechQuestion[] = [
  { n: 1, key: "email", section: "Your everyday tools", label: "Business email", kind: "single",
    options: ["Gmail", "Outlook/Hotmail", "Yahoo", "AOL", "Email at your own website name", "Not sure"] },
  { n: 2, key: "documents", section: "Your everyday tools", label: "Documents and spreadsheets", kind: "single",
    options: ["Google Docs and Sheets", "Microsoft Word and Excel", "Paper and pen", "Not sure"] },
  { n: 3, key: "device", section: "Your everyday tools", label: "What you mostly do business on", kind: "single",
    options: ["Phone", "Computer", "Tablet", "About equal"] },
  { n: 4, key: "aiTools", section: "Your everyday tools", label: "AI tools you've tried", kind: "multi",
    options: ["None yet", "ChatGPT", "Claude", "Google Gemini", "Meta AI", "Grok", "Microsoft Copilot", "Other"], otherText: "Other" },
  { n: 5, key: "comfort", section: "Your everyday tools", label: "How comfortable are you with tech?", kind: "scale",
    options: ["1 (keep it simple for me)", "2", "3", "4", "5 (I enjoy it)"] },
  { n: 6, key: "siteBuiltBy", section: "Your website and online accounts", label: "Who built your website?", kind: "single",
    options: ["I did", "A friend or family member", "A web designer or agency", "The website company (Wix, GoDaddy, Squarespace)", "No website", "Not sure"] },
  { n: 7, key: "siteHost", section: "Your website and online accounts", label: "Where is it hosted?", kind: "single",
    options: ["GoDaddy", "Wix", "Squarespace", "WordPress / Bluehost", "Shopify", "Not sure"] },
  { n: 8, key: "siteLogin", section: "Your website and online accounts", label: "Who has the login to your website?", kind: "single",
    options: ["Me", "An employee", "My web person", "Not sure"] },
  { n: 9, key: "domainOwner", section: "Your website and online accounts", label: "Who owns your web address (domain)?", kind: "single",
    options: ["Me", "My web person", "Not sure"] },
  { n: 10, key: "listingsManager", section: "Your website and online accounts", label: "Who set up and manages your Google listing, Facebook and Instagram?", kind: "single",
    options: ["Me", "An employee", "Someone else", "No one", "Not sure"] },
  { n: 11, key: "booking", section: "How you take customers and payments", label: "Booking or ordering", kind: "multi",
    options: ["Phone calls", "Walk-ins", "A booking app (Square, Vagaro, MoeGo, etc.)", "Online ordering", "Delivery apps", "Not sure"] },
  { n: 12, key: "payments", section: "How you take customers and payments", label: "Card payments", kind: "single",
    options: ["Square", "Clover", "Toast", "Stripe", "PayPal", "Cash or check only", "Other, not listed here", "Not sure"] },
  { n: 13, key: "ads", section: "Advertising", label: "Do you run ads online?", kind: "multi",
    options: ["Google Ads", "Facebook or Instagram ads", "Yelp ads", "Other", "No", "Not sure"] },
  { n: 14, key: "adSpend", section: "Advertising", label: "If yes, roughly how much a month?", kind: "single",
    options: ["Under $100", "$100–500", "Over $500", "Rather not say"] },
  { n: 15, key: "headache", section: "To finish", label: "What's your biggest tech headache right now?", kind: "text" },
  { n: 16, key: "wish", section: "To finish", label: "Is there anything you'd like to do online but don't know how?", kind: "text" },
];

export interface TechProfile {
  answers: Record<string, string | string[]>;
  /** Few words for 4 "Other". */
  aiToolsOther?: string;
  updatedAt?: string;
  updatedBy?: string;
  /** When the owner first sent it from the link, and when they last changed it (Seann, Dec 3). */
  ownerFirstSentAt?: string;
  ownerChangedAt?: string;
  ownerChanges?: number;
}

/** Questions 7–9 are skipped when 6 is "No website"; 14 only when 13 isn't "No". */
export function questionApplies(q: TechQuestion, answers: TechProfile["answers"]): boolean {
  if ([7, 8, 9].includes(q.n) && answers.siteBuiltBy === "No website") return false;
  if (q.n === 14) {
    const ads = answers.ads;
    const list = Array.isArray(ads) ? ads : ads ? [ads] : [];
    return list.length > 0 && !list.every(a => a === "No");
  }
  return true;
}

/** Answers that can block onboarding (questions 8–10), to sort out before the setup call. */
export const BLOCKING_ANSWERS = ["Not sure", "My web person", "An employee", "Someone else"] as const;

export function accessFlags(profile: TechProfile | null | undefined): { n: number; question: string; answer: string }[] {
  if (!profile) return [];
  const out: { n: number; question: string; answer: string }[] = [];
  for (const q of TECH_QUESTIONS.filter(q => [8, 9, 10].includes(q.n))) {
    if (!questionApplies(q, profile.answers)) continue;
    const a = profile.answers[q.key];
    if (typeof a === "string" && (BLOCKING_ANSWERS as readonly string[]).includes(a)) out.push({ n: q.n, question: q.label, answer: a });
  }
  return out;
}

/** Answers to 15 and 16, for the monthly "Client needs" review. */
export function clientNeeds(profile: TechProfile | null | undefined): { headache: string; wish: string } {
  const text = (k: string) => {
    const v = profile?.answers?.[k];
    return typeof v === "string" ? v.trim() : "";
  };
  return { headache: text("headache"), wish: text("wish") };
}

/** Keeps only known questions and allowed choices (text answers trimmed to 1,000 characters). */
export function cleanTechAnswers(input: Record<string, unknown>): TechProfile["answers"] {
  const out: TechProfile["answers"] = {};
  for (const q of TECH_QUESTIONS) {
    const v = input[q.key];
    if (v == null || v === "") continue;
    if (q.kind === "text") {
      if (typeof v === "string" && v.trim()) out[q.key] = v.trim().slice(0, 1000);
    } else if (q.kind === "multi") {
      const list = (Array.isArray(v) ? v : [v]).filter((x): x is string => typeof x === "string" && q.options!.includes(x));
      if (list.length) out[q.key] = Array.from(new Set(list));
    } else if (typeof v === "string" && q.options!.includes(v)) {
      out[q.key] = v;
    }
  }
  return out;
}
