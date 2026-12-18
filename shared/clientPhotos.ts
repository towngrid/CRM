// Step 7e: rules for client photos and videos (docs/STEP-7E-PLAN.md, docs/PHOTOS-AND-VIDEO.md).

export type PhotoKind = "photo" | "video";
export type PhotoStatus = "received" | "cleaned_up" | "waiting_ok" | "try_again" | "approved" | "in_use" | "not_using";
export type SpotType = "spot" | "gallery" | "before_after" | "menu_item";
export type UsedOn = "website" | "google" | "social" | "other";
export type PhotoSource = "owner_took" | "existing";

export const PHOTO_STATUS_LABELS: Record<PhotoStatus, string> = {
  received: "Received", cleaned_up: "Cleaned up", waiting_ok: "Waiting for OK", try_again: "Try again",
  approved: "Approved", in_use: "In use", not_using: "Not using",
};
export const SPOT_TYPE_LABELS: Record<SpotType, string> = { spot: "Site spot", gallery: "Gallery", before_after: "Before and after", menu_item: "Menu item" };
export const USED_ON_LABELS: Record<UsedOn, string> = { website: "Website", google: "Google", social: "Facebook/Instagram", other: "Other" };
/** Common named spots (from docs/PHOTOS-AND-VIDEO.md); any other name can be typed. */
export const COMMON_SPOTS = ["Top of the page (hero)", "Come see us", "Our story", "Team", "Service", "Booking section background"];

export const MAX_PHOTO_BYTES = 25 * 1024 * 1024; // Dec 18
export const MAX_VIDEO_BYTES = 200 * 1024 * 1024; // Seann, Dec 18
export const MAX_FILES_PER_UPLOAD = 20;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "image/gif"];
export const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm", "video/x-m4v", "video/3gpp"];

/** What we ask every client for (PHOTOS-AND-VIDEO.md). */
export const PHOTOS_WANTED = 10;
export const VIDEOS_WANTED = 2;
export const SHOT_LIST = {
  photos: [
    "Outside: storefront or work vehicle, in daylight",
    "Inside: the shop, salon, kitchen or workspace",
    "People: the owner, and the team if they agree",
    "The work: the work in progress",
    "Results: finished products or results (most of the photos)",
    "Before and afters (groomers, cleaners, detailers, landscapers)",
  ],
  videos: ["A short walk-in through the front door", "The work being done", "The owner saying hello to the camera"],
  videoLength: "about 10 to 30 seconds each",
};

export const LIGHT_TOUCH_RULE = "Light touch only for people: fix the light, color, background and crop. Never change the face, body, skin, teeth, hair or age. The person in the photo approves it, not only the owner; their \"Try again\" or \"Use my original\" wins.";
export const HONESTY_RULE = "Edits make it look its best but must still show the real thing: same dish and portion, the actual groom, the actual yard. Before and afters are never changed. No AI-made people, dishes or results.";
export const SOURCE_RULE = "Photos from their old menu, website or social only with the owner's written OK, and only photos they own or took. Never photos from delivery apps, other businesses or stock sites.";

export function kindForType(contentType: string): PhotoKind | null {
  const t = contentType.toLowerCase();
  if (PHOTO_TYPES.includes(t)) return "photo";
  if (VIDEO_TYPES.includes(t)) return "video";
  return null;
}

export function maxBytes(kind: PhotoKind): number {
  return kind === "video" ? MAX_VIDEO_BYTES : MAX_PHOTO_BYTES;
}

export interface PhotoRuleInput {
  status: string; hasPeople: boolean | null; personOk: boolean; personApproved: boolean;
  source: string; sourceOk: boolean; editedKey: string | null; useOriginal: boolean;
}

/**
 * Why a photo can't be at this status yet (empty = allowed). Approved: with people in it, the person in it
 * approved the edited version (unless the original is used). In use: also say whether there are people, the
 * person agreed to be on the website, and for an existing photo the owner's written OK.
 */
export function statusBlockers(p: PhotoRuleInput, status: string = p.status): string[] {
  const out: string[] = [];
  if (status !== "approved" && status !== "in_use") return out;
  if (status === "in_use" && p.hasPeople == null) out.push("Say whether there are people in it");
  if (p.hasPeople) {
    if (status === "in_use" && !p.personOk) out.push("The person in it must say OK to be on the website");
    if (p.editedKey && !p.useOriginal && !p.personApproved) out.push("The person in it must approve the edited version, not only the owner (or choose their original)");
  }
  if (status === "in_use" && p.source === "existing" && !p.sourceOk) out.push("Tick that the owner gave written OK to use this photo");
  return out;
}

// ── Videos are deleted 90 days after they're added (Seann, Dec 18) ──
export const VIDEO_KEEP_DAYS = 90;
export const VIDEO_HEADS_UP_DAYS = 7;
export const KEEP_MORE_DAYS = 30;
const DAY = 86_400_000;

/** A video's job is done when it's In use or marked Not using. */
export const videoJobDone = (status: string) => status === "in_use" || status === "not_using";

export type VideoRetention = "kept" | "fine" | "heads_up" | "held" | "delete_now" | "deleted";
/**
 * fine: before day 83 · heads_up: within 7 days of its date and not used yet · held: past its date, not used
 * (never deleted without Seann) · delete_now: past its date and its job is done · deleted: the file is gone.
 */
export function videoRetention(v: { kind: string; status: string; keepUntil: Date | string | null; fileDeletedAt: Date | string | null }, now = new Date()): VideoRetention {
  if (v.kind !== "video" || !v.keepUntil) return "kept";
  if (v.fileDeletedAt) return "deleted";
  const left = new Date(v.keepUntil).getTime() - now.getTime();
  if (left <= 0) return videoJobDone(v.status) ? "delete_now" : "held";
  if (left <= VIDEO_HEADS_UP_DAYS * DAY && !videoJobDone(v.status)) return "heads_up";
  return "fine";
}

export function keepUntilFor(createdAt: Date): Date {
  return new Date(createdAt.getTime() + VIDEO_KEEP_DAYS * DAY);
}

/** "7 of 10 photos · 1 of 2 videos received" (the checklist counter; not-using files don't count). */
export function photoCounts(rows: Array<{ kind: string; status: string }>): { photos: number; videos: number; text: string } {
  const live = rows.filter(r => r.status !== "not_using");
  const photos = live.filter(r => r.kind === "photo").length;
  const videos = live.filter(r => r.kind === "video").length;
  return { photos, videos, text: `${photos} of ${PHOTOS_WANTED} photos · ${videos} of ${VIDEOS_WANTED} videos received` };
}

/** A safe storage key: clients/<client>/<id>/<kind>.<ext>. */
export function storageKey(clientId: string, photoId: string, part: "original" | "preview" | "edited" | "edited-preview", fileName: string): string {
  const ext = part.endsWith("preview") ? "webp" : ((fileName.match(/\.([a-z0-9]{1,5})$/i)?.[1] ?? "bin").toLowerCase());
  const stamp = part.startsWith("edited") ? `-${Date.now()}` : "";
  return `clients/${clientId}/${photoId}/${part}${stamp}.${ext}`;
}
