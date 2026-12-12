// Google Nano Banana 3 through the Gemini API's Interactions endpoint (API key, paid tier).
// Docs checked Dec 12, 2026: aistudio.google.com/docs/image-generation. SVG ("svg_layering") is
// documented as one turn only and not yet proven, so it is only asked for on new pictures.
import { fromBase64, readJson } from "./http";
import { ProviderError, type GenerateRequest, type ImageProvider } from "./types";

const URL_INTERACTIONS = "https://generativelanguage.googleapis.com/v1beta/interactions";

export function geminiBody(req: GenerateRequest): Record<string, unknown> {
  const input: Record<string, unknown>[] = [{ type: "text", text: req.prompt }];
  if (req.reference) {
    input.push({ type: "image", mime_type: req.reference.mime, data: req.reference.bytes.toString("base64") });
  }
  const svg = !!req.wantSvg && req.model.output === "svg" && !req.reference;
  const body: Record<string, unknown> = { model: req.model.modelId, input };
  if (svg) {
    body.generation_config = { image_config: { task: "svg_layering" }, response_modalities: ["text", "image"] };
  } else {
    const format: Record<string, unknown> = { type: "image", mime_type: "image/png" };
    if (req.model.settings.aspectRatio) format.aspect_ratio = req.model.settings.aspectRatio;
    if (req.model.settings.imageSize) format.image_size = req.model.settings.imageSize;
    body.response_format = format;
  }
  return body;
}

type Found = { data: string; mime: string };

/**
 * Finds the pictures in an Interactions reply. Google documents steps[] → model_output →
 * content[] with type "image" (data + mime_type); the SDK also exposes output_image. Looks for
 * both, and prefers SVG over the PNG preview when both come back.
 */
export function geminiImages(json: any): Found[] {
  const found: Found[] = [];
  const seen = new Set<any>();
  const visit = (node: any, depth: number) => {
    if (!node || typeof node !== "object" || depth > 8 || seen.has(node)) return;
    seen.add(node);
    const mime = node.mime_type ?? node.mimeType;
    const data = node.data;
    if (typeof data === "string" && data.length > 32 && typeof mime === "string" && mime.startsWith("image/")) {
      found.push({ data, mime });
      return;
    }
    for (const value of Array.isArray(node) ? node : Object.values(node)) visit(value, depth + 1);
  };
  visit(json, 0);
  return found.sort((a, b) => Number(b.mime === "image/svg+xml") - Number(a.mime === "image/svg+xml"));
}

export const geminiProvider: ImageProvider = async (req, apiKey) => {
  const notes: string[] = [];
  if (req.reference && req.wantSvg && req.model.output === "svg") notes.push("Edits come back as PNG; Vectorize makes the SVG later.");
  const res = await fetch(URL_INTERACTIONS, {
    method: "POST",
    headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify(geminiBody(req)),
    signal: req.signal,
  });
  const json = await readJson("Google", res);
  const images = geminiImages(json);
  if (images.length === 0) {
    const reason = json?.status === "failed" || json?.error ? ` (${String(json?.error?.message ?? json?.status).slice(0, 200)})` : "";
    throw new ProviderError(`Google's reply had no picture in it${reason}. It may have refused the prompt.`);
  }
  const file = fromBase64(images[0].data, images[0].mime);
  if (req.wantSvg && req.model.output === "svg" && !req.reference && file.mime !== "image/svg+xml") {
    notes.push("Asked for SVG but Google sent a PNG.");
  }
  return { file, modelName: req.model.name, cost: req.model.pricePerImage, costSource: "price_list", notes };
};
