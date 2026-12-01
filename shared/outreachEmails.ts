// The approved cold-email wording (docs/EMAIL-SEQUENCES.md) and the rules that fill it in.
// Get Seen: approved by Seann Dec 1, 2026. Ordering: still [[WRITE THIS]] (placeholders in outreach.ts).
//
// Tokens the CRM fills in (Seann can use them when editing in Outreach):
//   [Contact_Greeting]  "Hi Rekha," when the owner's first name is Supported, else "Hi The Metropolitan team,"
//   [Business_Name]     the business      [Town]  the contact's city
//   [Business_Type]     "pizzeria"         [Business_Types]  "pizzerias"   (from the contact's Industry)
//   [Finding]           the Research tab's "One thing to show the owner", as a phrase inside a sentence
//   [Finding_Sentence]  the same, starting with a capital letter
//   [Site_Word]         "website refresh" if they have a website, "sample website" if not
//   [Closing_Line]      depends on whether a sample site link is saved on the Research tab
//   [Video_Line]        email 2's video offer; left out until VIDEO_LINE_ON is switched on
//   [Sales_Person]      your name from Settings
// Email 1 holds one version per lead type, each starting with a line like "=== A: ... ===".
// If a value is missing, the email is held for Seann instead of sending (nobody gets "Hi ,").

export const GET_SEEN_SIGNATURE = "[Sales_Person]\nTownGrid · towngrid.net";

const ASK = "A quick reply from you and I'll send you what I found that might help new customers find you more easily. [Closing_Line]";
const YEARS = "I've run small businesses here on Long Island for over 20 years, so I know how little time there is for this stuff.";

export const EMAIL1_VERSIONS = {
  A: { label: "Starting from scratch (no website, no social)", text: [
    "[Contact_Greeting]",
    "",
    "I was looking up [Business_Types] in [Town] and found [Business_Name], but no website or social pages. A lot of owners skip that because they figure it costs a fortune and eats their evenings.",
    "",
    `${YEARS} Now I set up and keep up websites, Google profiles and social media for local owners, so customers can find them and get the right information.`,
    "",
    ASK,
  ] },
  B: { label: "No website, active on social", text: [
    "[Contact_Greeting]",
    "",
    "I came across [Business_Name]'s Facebook page while looking up [Business_Types] in [Town]. You clearly have customers who love you, but there's no website for Google to show people who search.",
    "",
    `${YEARS} Now I help local owners keep their website, Google profile and social media up to date, so customers find them and get the right information.`,
    "",
    ASK,
  ] },
  C: { label: "Website problems (old, broken, not phone-friendly)", text: [
    "[Contact_Greeting]",
    "",
    "I was looking up [Business_Types] in [Town] and opened [Business_Name]'s website on my phone. [Finding_Sentence].",
    "",
    `${YEARS} Now I help local owners keep their website, Google profile and social media up to date, so customers find them and get the right information.`,
    "",
    ASK,
  ] },
  D: { label: "Unclaimed Google profile", text: [
    "[Contact_Greeting]",
    "",
    "I was looking up [Business_Types] in [Town], and Google shows a listing for [Business_Name] that nobody has claimed. Until someone does, you can't answer your reviews, add photos, or catch it when strangers suggest changes to your hours or phone number.",
    "",
    `${YEARS} Now I help local owners claim their Google profile and keep it up to date, along with their website and social media.`,
    "",
    ASK,
  ] },
  E: { label: "Claimed but neglected Google profile (also the default)", text: [
    "[Contact_Greeting]",
    "",
    "I was looking up [Business_Types] in [Town] and pulled up [Business_Name] on Google. Your customers clearly like you, but [Finding].",
    "",
    `${YEARS} Now I help local owners keep their Google profile, website and social media up to date, so customers find them and get the right information.`,
    "",
    ASK,
  ] },
} as const;
export type Email1Version = keyof typeof EMAIL1_VERSIONS;

/**
 * Email 2's video offer (Seann, Dec 1). Switched off until the before-and-after video exists
 * (script: claude/VIDEO-SCRIPT.md); while off, [Video_Line] is left out. It asks for a reply,
 * never a link, so the email stays plain text; Seann sends the video link by hand.
 */
export const VIDEO_LINE_ON = false;
export const VIDEO_LINE = "Oh, and I made a short video showing what a business like yours looks like before and after TownGrid. Want to see it? Just reply \"Send it\" and I'll send it right over.";

export const CLOSING_SAMPLE_READY = "Oh, and I also put together a [Site_Word] for [Business_Name]. I can show you that too if you like.";
export const CLOSING_NO_SAMPLE = "Oh, and I can put together a free [Site_Word] for [Business_Name], so you can see what it could look like. Just say the word.";

function email1Body(): string {
  return (Object.keys(EMAIL1_VERSIONS) as Email1Version[])
    .map(v => [`=== ${v}: ${EMAIL1_VERSIONS[v].label} ===`, ...EMAIL1_VERSIONS[v].text, "", GET_SEEN_SIGNATURE].join("\n"))
    .join("\n\n");
}

/** The five approved Get Seen emails. Days = days after the previous email with no reply (day 0, 3, 7, 12, 20). */
export const GET_SEEN_EMAILS: readonly { subject: string; body: string; daysAfterNoReply: number | null }[] = [
  { subject: "[Business_Name] on Google", body: email1Body(), daysAfterNoReply: null },
  { subject: "Quick follow-up for [Business_Name]", daysAfterNoReply: 3, body: [
    "[Contact_Greeting]",
    "",
    "Just following up in case my last email got buried. Running a [Business_Type] keeps you busy, I know.",
    "",
    "The offer still stands: a quick reply and I'll send you what I found about how [Business_Name] shows up online, plus a [Site_Word] you can look at. No cost, just one business owner helping out another![Video_Line]",
    "",
    GET_SEEN_SIGNATURE,
  ].join("\n") },
  { subject: "What it costs, plainly", daysAfterNoReply: 4, body: [
    "[Contact_Greeting]",
    "",
    "You might be wondering what this costs, so here it is plainly: $129 a month, no contract, no setup fee. That covers:",
    "",
    "- Your new website, built and kept up to date (email or text me a change and it's done)",
    "- Your Google profile kept current, with every review answered the way you would answer",
    "- Instagram and Facebook posts three times a week",
    "- A new article every month about [Business_Type] services that people in [Town] search for",
    "- A short report each month so you can see how it's working",
    "",
    "You run [Business_Name]. I'll take care of the online side. Want me to start with that free [Site_Word]? I think you might like the new look.",
    "",
    GET_SEEN_SIGNATURE,
  ].join("\n") },
  { subject: "An honest answer about Google", daysAfterNoReply: 5, body: [
    "[Contact_Greeting]",
    "",
    "Owners often ask me, \"Can you get me to the top of Google?\" My honest answer: nobody can promise that, and I'd be careful of anyone who does.",
    "",
    "Here's what I can tell you. A BrightLocal survey found 61% of people start looking for a local business on Google. When they find [Business_Name], I make sure your website makes a great first impression: the right hours, real photos, answered reviews and an easy way to call, book or stop by. That's what turns a search into a customer.",
    "",
    "If that sounds useful, a quick reply is all it takes.",
    "",
    GET_SEEN_SIGNATURE,
  ].join("\n") },
  { subject: "Maybe now isn't the right time", daysAfterNoReply: 8, body: [
    "[Contact_Greeting]",
    "",
    "I haven't heard back, so maybe now isn't the right time, and I won't keep filling your inbox.",
    "",
    "When you're ready, I can show you that free [Site_Word] for [Business_Name]. And whenever it helps, I can keep your social posts scheduled and your online presence accurate and up to date.",
    "",
    "What I'm most excited about is how I've been able to make these services so affordable for small businesses like yours.",
    "",
    "Thanks,",
    GET_SEEN_SIGNATURE,
  ].join("\n") },
];

/**
 * Earlier approved texts, by email number. At startup an email still holding exactly one of these
 * (Seann hasn't edited it) is brought up to date; anything he changed is left alone.
 */
export const EARLIER_GET_SEEN_BODIES: Record<number, string[]> = {
  2: [GET_SEEN_EMAILS[1].body.replace("[Video_Line]", "")], // Dec 1, before the video line
};

// ── Filling in the values ───────────────────────────────────────────────────
/** Singular and plural wording for the starting industries ("pizzeria" / "pizzerias"). */
const INDUSTRY_NOUNS: Record<string, [string, string]> = {
  "pet groomers": ["pet groomer", "pet groomers"],
  "dog walkers": ["dog walker", "dog walkers"],
  "pet sitters": ["pet sitter", "pet sitters"],
  "boarding / daycare": ["pet boarding and daycare business", "pet boarding and daycare businesses"],
  "pizzerias": ["pizzeria", "pizzerias"],
  "restaurants": ["restaurant", "restaurants"],
  "food trucks": ["food truck", "food trucks"],
  "bakeries / cafés": ["bakery", "bakeries and cafés"],
  "delis": ["deli", "delis"],
  "landscapers": ["landscaper", "landscapers"],
  "cleaners": ["cleaning service", "cleaning services"],
  "handymen": ["handyman", "handymen"],
  "plumbers": ["plumber", "plumbers"],
  "electricians": ["electrician", "electricians"],
  "hvac": ["HVAC company", "HVAC companies"],
  "painters": ["painter", "painters"],
  "roofers": ["roofer", "roofers"],
  "pest control": ["pest control company", "pest control companies"],
  "pool services": ["pool service", "pool services"],
  "mobile detailers": ["mobile detailer", "mobile detailers"],
  "auto repair": ["auto repair shop", "auto repair shops"],
  "body shops": ["body shop", "body shops"],
  "towing": ["towing company", "towing companies"],
  "hair salons": ["hair salon", "hair salons"],
  "barbers": ["barbershop", "barbershops"],
  "nail salons": ["nail salon", "nail salons"],
  "spas": ["spa", "spas"],
  "gyms": ["gym", "gyms"],
  "trainers": ["personal trainer", "personal trainers"],
  "chiropractors": ["chiropractor", "chiropractors"],
  "dentists": ["dentist", "dentists"],
  "shops and boutiques": ["shop", "shops and boutiques"],
  "accountants": ["accountant", "accountants"],
  "insurance": ["insurance agency", "insurance agencies"],
  "real estate": ["real estate office", "real estate offices"],
  "lawyers": ["lawyer", "lawyers"],
};

/** "Pizzerias" → { one: "pizzeria", many: "pizzerias" }; null for "Other" or blank. */
export function industryNouns(type: string | null | undefined): { one: string; many: string } | null {
  const t = (type ?? "").trim();
  if (!t || t.toLowerCase() === "other") return null;
  const known = INDUSTRY_NOUNS[t.toLowerCase()];
  if (known) return { one: known[0], many: known[1] };
  const many = t.toLowerCase();
  const one = many.endsWith("ies") ? `${many.slice(0, -3)}y` : many.endsWith("s") ? many.slice(0, -1) : many;
  return { one, many: many.endsWith("s") ? many : `${many}s` };
}

export interface EmailContact {
  company?: string | null;
  city?: string | null;
  industryType?: string | null;
  leadType?: string | null;
  hasWebsite?: string | null;
  websiteUrl?: string | null;
  research?: unknown;
}

interface ResearchBits { oneThing?: string; sampleSiteUrl?: string; googleProfile?: string }
const researchOf = (c: EmailContact): ResearchBits =>
  (c.research && typeof c.research === "object" ? c.research : {}) as ResearchBits;

export function hasWebsite(c: EmailContact): boolean {
  return !!c.websiteUrl?.trim() || c.hasWebsite === "Yes";
}

/** Which email 1 version a contact gets: A/B/C by lead type, else D when the Google profile is unclaimed, else E. */
export function email1Version(c: EmailContact): Email1Version {
  if (c.leadType === "starting_from_scratch") return "A";
  if (c.leadType === "social_no_website") return "B";
  if (c.leadType === "old_or_broken_website") return "C";
  if (/unclaimed/i.test(researchOf(c).googleProfile ?? "")) return "D";
  return "E";
}

/** Email 1 keeps one section per version; returns the chosen section (or the whole text if it has none). */
export function pickVersionSection(body: string, version: string): string {
  const parts = body.split(/^=== ([A-Z])\b[^\n]*===[ \t]*$/m);
  if (parts.length < 3) return body;
  for (let i = 1; i < parts.length; i += 2) {
    if (parts[i] === version) return parts[i + 1].replace(/^\s*\n/, "").replace(/\s+$/, "");
  }
  return "";
}

const cleanFinding = (s: string) => s.trim().replace(/[.!\s]+$/, "");

/**
 * Fills in the TownGrid tokens. Missing values are reported (and left visible as [[NEEDS ...]])
 * so the email is held for Seann instead of going out half-filled.
 */
export function fillOutreachTokens(text: string, c: EmailContact): { text: string; missing: string[] } {
  const missing = new Set<string>();
  const r = researchOf(c);
  const nouns = industryNouns(c.industryType);
  const finding = cleanFinding(r.oneThing ?? "");
  const site = hasWebsite(c) ? "website refresh" : "sample website";
  const need = (label: string) => { missing.add(label); return `[[NEEDS ${label.toUpperCase()}]]`; };
  const out = text
    .replace(/\[Video_Line\]/g, () => (VIDEO_LINE_ON ? `\n\n${VIDEO_LINE}` : ""))
    .replace(/\[Closing_Line\]/g, () => (r.sampleSiteUrl?.trim() ? CLOSING_SAMPLE_READY : CLOSING_NO_SAMPLE))
    .replace(/\[Site_Word\]/g, site)
    .replace(/\[Town\]/g, () => c.city?.trim() || need("town (contact's city)"))
    .replace(/\[Business_Types\]/g, () => nouns?.many ?? need("industry"))
    .replace(/\[Business_Type\]/g, () => nouns?.one ?? need("industry"))
    .replace(/\[Finding_Sentence\]/g, () => finding ? finding[0].toUpperCase() + finding.slice(1) : need("one thing to show (Research tab)"))
    .replace(/\[Finding\]/g, () => finding || need("one thing to show (Research tab)"));
  if (/\[Business_Name\]/.test(text) && !c.company?.trim()) missing.add("business name");
  return { text: out, missing: [...missing] };
}
