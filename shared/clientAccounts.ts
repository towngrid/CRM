// Step 7b: each client's online accounts and who owns them (docs/STEP-7-CLIENTS-SPEC.md).
// NO passwords, ever: passwords live in a password manager; this only says where.

export const ACCOUNT_PLATFORMS = [
  "Domain (web address)",
  "Website host",
  "Website editor login",
  "Google Business Profile",
  "Google Search Console",
  "Facebook Page",
  "Instagram",
  "TikTok",
  "Apple Business Connect",
  "Bing Places",
  "Yelp",
  "Nextdoor",
  "Stripe",
  "Upload-Post connection",
  "Other",
] as const;

/** "Add the usual accounts" creates these (empty details) for a new client. */
export const USUAL_ACCOUNTS: readonly string[] = [
  "Domain (web address)", "Website host", "Google Business Profile", "Facebook Page", "Instagram", "Yelp", "Apple Business Connect", "Bing Places",
];

export type AccountOwner = "business" | "someone_else" | "not_sure";
export const OWNER_LABELS: Record<AccountOwner, string> = {
  business: "The business",
  someone_else: "Someone else (to fix)",
  not_sure: "Not sure",
};

export type TownGridAccess = "none" | "manager" | "admin" | "editor" | "other";
export const ACCESS_LABELS: Record<TownGridAccess, string> = {
  none: "None",
  manager: "Manager",
  admin: "Admin",
  editor: "Editor",
  other: "Other",
};

export const PASSWORD_LOCATION_HINT = "Where the password is kept, never the password itself: e.g. \"1Password: TownGrid – Joe's Pizza\", \"Owner keeps it\" or \"Not stored yet\"";

export interface AccountLike {
  platform: string;
  accountName?: string | null;
  login?: string | null;
  owner: string;
  towngridAccess: string;
  accessRemovedAt?: string | Date | null;
}

/** Does TownGrid still have access that must be removed when the client leaves? */
export function stillHasAccess(a: AccountLike): boolean {
  return a.towngridAccess !== "none" && !a.accessRemovedAt;
}

/** Things to fix: accounts not owned by the business. */
export function ownershipProblems(accounts: readonly AccountLike[]): AccountLike[] {
  return accounts.filter(a => a.owner !== "business");
}

/** Leaving checklist status: done when TownGrid's access is gone everywhere and the business owns everything. */
export function leavingStatus(accounts: readonly AccountLike[]): { accessLeft: number; notOwned: number; done: boolean } {
  const accessLeft = accounts.filter(stillHasAccess).length;
  const notOwned = ownershipProblems(accounts).length;
  return { accessLeft, notOwned, done: accessLeft === 0 && notOwned === 0 };
}

/** The short written summary for a leaving owner (Seann copies it into an email). */
export function leavingSummary(business: string, accounts: readonly AccountLike[], ownerFirstName?: string | null): string {
  const name = (ownerFirstName ?? "").trim();
  const lines = accounts.map(a => {
    const label = a.accountName?.trim() ? `${a.platform}: ${a.accountName.trim()}` : a.platform;
    const owner = a.owner === "business" ? `in ${business}'s name` : a.owner === "someone_else" ? "NOT in your name yet (we'll help you fix this)" : "owner not confirmed (please check)";
    const access = a.towngridAccess === "none" || a.accessRemovedAt ? "TownGrid has no access" : "TownGrid access being removed";
    return `- ${label}: ${owner}; ${access}`;
  });
  return [
    name ? `Hi ${name},` : "Hi,",
    "",
    `Here's every online account we worked on for ${business}:`,
    "",
    ...lines,
    "",
    "Everything is in your name, and TownGrid no longer has access.",
    "",
    "Thank you for working with TownGrid. If you ever need a hand, just reply to this email.",
  ].join("\n");
}
