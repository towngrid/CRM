// OpenAI GPT-Image 2.6 (Flare, Sunburst). New pictures: POST /v1/images/generations (SVG when the
// model row says svg). Building on a pick: POST /v1/images/edits, PNG out (spec A3).
// Docs checked Dec 12, 2026: developers.openai.com/api/docs/guides/image-generation.
import { fileBlob, fromBase64, readJson } from "./http";
import { ProviderError, type GenerateRequest, type GenerateResult, type ImageProvider } from "./types";

const BASE = "https://api.openai.com/v1";
// Per-million-token prices for both 2.6 models (openai.com pricing page, Dec 12, 2026).
const PRICE_PER_M = { textIn: 5, imageIn: 8, imageOut: 30 };

/** Dollars from the reply's `usage`, or null when it gives none we understand. */
export function openAiUsageCost(usage: any): number | null {
  if (!usage || typeof usage !== "object") return null;
  const out = Number(usage.output_tokens);
  if (!Number.isFinite(out)) return null;
  const details = usage.input_tokens_details ?? {};
  const textIn = Number(details.text_tokens);
  const imageIn = Number(details.image_tokens);
  const totalIn = Number(usage.input_tokens);
  const inCost = Number.isFinite(textIn) || Number.isFinite(imageIn)
    ? ((Number.isFinite(textIn) ? textIn : 0) * PRICE_PER_M.textIn + (Number.isFinite(imageIn) ? imageIn : 0) * PRICE_PER_M.imageIn)
    : (Number.isFinite(totalIn) ? totalIn * PRICE_PER_M.textIn : 0);
  return (inCost + out * PRICE_PER_M.imageOut) / 1_000_000;
}

export function openAiGenerationBody(req: GenerateRequest): Record<string, unknown> {
  const s = req.model.settings;
  const svg = openAiSvgReady(req);
  const body: Record<string, unknown> = {
    model: req.model.modelId,
    prompt: req.prompt,
    n: 1,
    output_format: svg ? "svg" : "png",
  };
  if (s.size) body.size = s.size;
  if (s.quality) body.quality = s.quality;
  // OpenAI needs a second model to write the SVG (svg.model); it publishes no list of allowed ones.
  if (svg) body.svg = { model: s.svgModel, ...(s.svgEffort ? { reasoning: { effort: s.svgEffort } } : {}) };
  return body;
}

/** SVG only when it's wanted, the row says svg, and an SVG writer model is filled in. */
export function openAiSvgReady(req: GenerateRequest): boolean {
  return !!req.wantSvg && req.model.output === "svg" && !!req.model.settings.svgModel?.trim();
}

export const openAiProvider: ImageProvider = async (req, apiKey) => {
  const notes: string[] = [];
  let res: Response;
  if (req.reference) {
    if (req.wantSvg && req.model.output === "svg") notes.push("Edits come back as PNG (spec A3); Vectorize makes the SVG later.");
    const form = new FormData();
    form.append("model", req.model.modelId);
    form.append("prompt", req.prompt);
    form.append("n", "1");
    form.append("output_format", "png");
    if (req.model.settings.size) form.append("size", req.model.settings.size);
    if (req.model.settings.quality) form.append("quality", req.model.settings.quality);
    form.append("image", fileBlob(req.reference), req.reference.mime === "image/png" ? "reference.png" : "reference");
    res = await fetch(`${BASE}/images/edits`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      signal: req.signal,
    });
  } else {
    if (req.wantSvg && req.model.output === "svg" && !openAiSvgReady(req)) {
      notes.push("Made a PNG: OpenAI needs an \"SVG writer model\" filled in on the Models page before it makes SVG.");
    }
    res = await fetch(`${BASE}/images/generations`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(openAiGenerationBody(req)),
      signal: req.signal,
    });
  }
  const json = await readJson("OpenAI", res);
  const b64 = json?.data?.[0]?.b64_json;
  if (typeof b64 !== "string" || !b64) throw new ProviderError("OpenAI's reply had no picture in it.");
  const file = fromBase64(b64, "image/png");

  const usageCost = openAiUsageCost(json?.usage);
  const svgOut = file.mime === "image/svg+xml";
  if (svgOut) notes.push("SVG also bills the SVG-writing step, which the reply's usage may not include; cost uses the higher of usage and your typed price.");
  const cost = usageCost == null ? req.model.pricePerImage
    : svgOut ? Math.max(usageCost, req.model.pricePerImage) : usageCost;
  return {
    file,
    modelName: req.model.name,
    cost,
    costSource: usageCost == null || (svgOut && usageCost < req.model.pricePerImage) ? "price_list" : "usage",
    notes,
  };
};
