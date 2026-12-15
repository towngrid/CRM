// Recraft: vector or raster generation, image-to-image for building on a pick, and Vectorize
// (PNG → SVG, $0.01). Docs checked Dec 12, 2026: recraft.ai/docs/api-reference.
import { RECRAFT_VECTORIZE_PRICE, recraftRatio } from "@shared/logoStudio";
import { downloadImage, fileBlob, fromBase64, readJson } from "./http";
import { ProviderError, type GenerateRequest, type GenerateResult, type ImageFile, type ImageProvider } from "./types";

const BASE = "https://external.api.recraft.ai/v1";
/** Recraft's result links are on its own hosts; nothing else is downloaded. */
const RESULT_HOSTS = ["recraft.ai"];

export function recraftGenerationBody(req: GenerateRequest): Record<string, unknown> {
  const body: Record<string, unknown> = {
    prompt: req.prompt,
    model: req.model.modelId,
    n: 1,
    response_format: "b64_json",
  };
  // Vector models take only shapes like "1:1"; pixel sizes are refused. Raster models take either.
  const size = req.model.modelId.endsWith("_vector") ? recraftRatio(req.model.settings.size) : req.model.settings.size;
  if (size) body.size = size;
  if (req.styleReference) {
    // Recraft docs (styles, Dec 15, 2026): PNG/JPG/WEBP, URLs or data URLs, every V4.1 model but Flash V2.
    body.style_reference_urls = [`data:${req.styleReference.mime};base64,${req.styleReference.bytes.toString("base64")}`];
    if (req.styleMatch) body.style_match = req.styleMatch;
  }
  const rgb = (req.colors ?? []).map(hexToRgb).filter((c): c is [number, number, number] => !!c).slice(0, 10);
  if (rgb.length) body.controls = { colors: rgb.map(c => ({ rgb: c })), background_color: { rgb: [255, 255, 255] } };
  return body;
}

export function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Recraft credits → dollars ($1 = 1,000 API units), or null when the reply has none. */
export function recraftCreditsCost(credits: unknown): number | null {
  const n = Number(credits);
  return Number.isFinite(n) && n > 0 ? n / 1000 : null;
}

async function pictureFrom(entry: any, signal?: AbortSignal): Promise<ImageFile> {
  if (typeof entry?.b64_json === "string" && entry.b64_json) return fromBase64(entry.b64_json);
  if (typeof entry?.url === "string" && entry.url) return downloadImage(entry.url, RESULT_HOSTS, signal);
  throw new ProviderError("Recraft's reply had no picture in it.");
}

/**
 * Spec B6: Recraft's image-to-image works only on the raster model. Vector models (and Flash,
 * which has none) can't edit a picked image; rounds 2+ send the pick as a style reference instead
 * (built in step 3, once picks are saved in storage with a link). Refused before any call, so free.
 */
export function recraftCanEdit(modelId: string): boolean {
  return !modelId.endsWith("_vector") && !modelId.includes("flash");
}

export const recraftProvider: ImageProvider = async (req, apiKey) => {
  const notes: string[] = [];
  let res: Response;
  if (req.styleReference && req.model.modelId.includes("flash")) {
    throw new ProviderError(`${req.model.name} can't take a style reference, so it can't work on rounds 2–5. Nothing was charged.`);
  }
  if (req.reference && !recraftCanEdit(req.model.modelId)) {
    throw new ProviderError(
      `${req.model.name} can't edit a picture (Recraft only allows that on its raster model). ` +
      "In rounds 2–5 it gets the pick as a style reference instead. Nothing was charged.",
    );
  }
  if (req.reference) {
    const form = new FormData();
    form.append("prompt", req.prompt);
    form.append("model", req.model.modelId);
    form.append("n", "1");
    form.append("strength", String(req.model.settings.strength ?? 0.5));
    form.append("response_format", "b64_json");
    form.append("image", fileBlob(req.reference), "reference.png");
    res = await fetch(`${BASE}/images/imageToImage`, {
      method: "POST", headers: { Authorization: `Bearer ${apiKey}` }, body: form, signal: req.signal,
    });
  } else {
    res = await fetch(`${BASE}/images/generations`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(recraftGenerationBody(req)),
      signal: req.signal,
    });
  }
  const json = await readJson("Recraft", res);
  const file = await pictureFrom(json?.data?.[0], req.signal);
  const credits = recraftCreditsCost(json?.credits);
  return {
    file,
    modelName: req.model.name,
    cost: credits ?? req.model.pricePerImage,
    costSource: credits == null ? "price_list" : "usage",
    notes,
  };
};

/** PNG/JPEG/WEBP → SVG with Recraft Vectorize (standard version). */
export async function recraftVectorize(input: ImageFile, apiKey: string, signal?: AbortSignal): Promise<Omit<GenerateResult, "modelName">> {
  const form = new FormData();
  form.append("file", fileBlob(input), "picture.png");
  form.append("response_format", "b64_json");
  const res = await fetch(`${BASE}/images/vectorize`, {
    method: "POST", headers: { Authorization: `Bearer ${apiKey}` }, body: form, signal,
  });
  const json = await readJson("Recraft Vectorize", res);
  // Vectorize answers with one `image` object, not a `data` list.
  const file = await pictureFrom(json?.image ?? json?.data?.[0], signal);
  const credits = recraftCreditsCost(json?.credits);
  return {
    file,
    cost: credits ?? RECRAFT_VECTORIZE_PRICE,
    costSource: credits == null ? "price_list" : "usage",
    notes: file.mime === "image/svg+xml" ? [] : ["Vectorize did not return an SVG."],
  };
}
