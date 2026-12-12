// Small helpers the adapters share. Keys are only ever put in request headers, never in errors or logs.
import { ProviderError, type ImageFile } from "./types";

const MAX_ERROR_TEXT = 300;

/** Turns a provider's error reply into one short line Seann can read. Never includes the key. */
export function providerErrorText(provider: string, status: number, body: string): string {
  let detail = body;
  try {
    const json = JSON.parse(body);
    // Some providers send an empty message with only a code (Recraft: {"code": "...", "message": ""}).
    const pick = (v: unknown) => (typeof v === "string" ? v.trim() : v) || undefined;
    const found = pick(json?.error?.message) ?? pick(json?.message) ?? pick(json?.detail) ??
      pick(json?.error?.code) ?? pick(json?.code) ?? pick(typeof json?.error === "string" ? json.error : undefined);
    detail = found === undefined ? body : typeof found === "string" ? found : JSON.stringify(found);
  } catch { /* not JSON */ }
  detail = detail.replace(/\s+/g, " ").trim().slice(0, MAX_ERROR_TEXT);
  const hint = /billing|paid tier|free tier/i.test(detail) ? " (the account needs billing turned on)"
    : /not_enough_credits|insufficient|quota/i.test(detail) ? " (no credit left on the account)"
    : status === 401 ? " (the API key was refused: check the Railway variable)"
    : status === 403 ? " (access refused)"
    : status === 429 ? " (rate limit or no credit left on the account)"
    : status === 404 ? " (model id not found: check it on the Models page)"
    : "";
  return `${provider} said ${status}${hint}: ${detail || "no details"}`;
}

export async function readJson(provider: string, res: Response): Promise<any> {
  const text = await res.text();
  if (!res.ok) throw new ProviderError(providerErrorText(provider, res.status, text), res.status);
  try { return JSON.parse(text); } catch {
    throw new ProviderError(`${provider} sent a reply that wasn't JSON.`);
  }
}

/** Looks at the first bytes to tell SVG, PNG, JPEG and WEBP apart (providers don't always say). */
export function sniffMime(bytes: Buffer, fallback = "image/png"): string {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 12 && bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  const head = bytes.subarray(0, 512).toString("utf8").trimStart().toLowerCase();
  if (head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg"))) return "image/svg+xml";
  return fallback;
}

export function fromBase64(b64: string, fallbackMime?: string): ImageFile {
  const bytes = Buffer.from(b64.replace(/^data:[^;]+;base64,/, ""), "base64");
  if (bytes.length === 0) throw new ProviderError("The picture came back empty.");
  return { bytes, mime: sniffMime(bytes, fallbackMime) };
}

/**
 * Downloads a picture from a provider's short-lived link. Only https links on the provider's
 * own hosts are followed (Recraft's results), so a reply can't send us anywhere else.
 */
export async function downloadImage(url: string, allowedHostSuffixes: string[], signal?: AbortSignal): Promise<ImageFile> {
  let parsed: URL;
  try { parsed = new URL(url); } catch { throw new ProviderError("The picture link in the reply was not a valid address."); }
  const hostOk = parsed.protocol === "https:" &&
    allowedHostSuffixes.some(s => parsed.hostname === s || parsed.hostname.endsWith(`.${s}`));
  if (!hostOk) throw new ProviderError(`The picture link points to ${parsed.hostname}, which isn't the provider's own address. Not downloaded.`);
  const res = await fetch(parsed, { signal, redirect: "error" });
  if (!res.ok) throw new ProviderError(`Downloading the picture failed (${res.status}).`);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length === 0) throw new ProviderError("The downloaded picture was empty.");
  return { bytes, mime: sniffMime(bytes, res.headers.get("content-type") ?? undefined) };
}

export function fileBlob(file: ImageFile): Blob {
  return new Blob([new Uint8Array(file.bytes)], { type: file.mime });
}

export function extensionFor(mime: string): string {
  return mime === "image/svg+xml" ? "svg" : mime === "image/jpeg" ? "jpg" : mime === "image/webp" ? "webp" : "png";
}
