// Logo Studio adapters with the network faked: what each one sends and how it reads replies.
// No real API is called and no key is used.
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { DEFAULT_LOGO_MODELS, type LogoModel } from "@shared/logoStudio";
import { openAiProvider, openAiUsageCost, openAiGenerationBody } from "./logoStudio/providers/openai";
import { geminiBody, geminiImages, geminiProvider } from "./logoStudio/providers/gemini";
import { recraftProvider, recraftVectorize } from "./logoStudio/providers/recraft";
import { downloadImage, providerErrorText, sniffMime } from "./logoStudio/providers/http";
import { ProviderError } from "./logoStudio/providers/types";

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 1)]);
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>');
const KEY = "test-key-not-real";

const model = (i: number, extra: Partial<LogoModel> = {}): LogoModel => ({ ...DEFAULT_LOGO_MODELS[i], id: `m${i}`, sortOrder: i, ...extra });
// These tests check the SVG paths, so they ask for SVG even where the starting list now says PNG + Vectorize.
const [openai, gemini, recraft] = [model(0, { output: "svg" }), model(1, { output: "svg" }), model(2)];

type Call = { url: string; init: RequestInit };
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });
function fakeFetch(replies: (Response | ((c: Call) => Response))[]): Call[] {
  const calls: Call[] = [];
  globalThis.fetch = (async (url: any, init: any = {}) => {
    const call = { url: String(url), init };
    calls.push(call);
    const next = replies.shift();
    if (!next) throw new Error("unexpected fetch");
    return typeof next === "function" ? next(call) : next;
  }) as typeof fetch;
  return calls;
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

test("sniffMime tells formats apart", () => {
  assert.equal(sniffMime(PNG), "image/png");
  assert.equal(sniffMime(SVG), "image/svg+xml");
  assert.equal(sniffMime(Buffer.from('<?xml version="1.0"?>\n<svg></svg>')), "image/svg+xml");
  assert.equal(sniffMime(Buffer.from([0xff, 0xd8, 0xff, 0x00])), "image/jpeg");
});

test("error text is short, readable and never echoes the key", () => {
  const text = providerErrorText("OpenAI", 401, JSON.stringify({ error: { message: "Incorrect API key provided" } }));
  assert.match(text, /OpenAI said 401 \(the API key was refused/);
  assert.ok(!text.includes(KEY));
  assert.ok(providerErrorText("X", 500, "y".repeat(5000)).length < 450);
});

test("OpenAI: without an SVG writer model it makes a PNG and says why", async () => {
  const calls = fakeFetch([json({ data: [{ b64_json: PNG.toString("base64") }] })]);
  const r = await openAiProvider({ model: openai, prompt: "a logo", wantSvg: true }, KEY);
  const body = JSON.parse(String(calls[0].init.body));
  assert.equal(body.output_format, "png");
  assert.equal(body.svg, undefined);
  assert.ok(r.notes.some(n => /SVG writer model/.test(n)));
});

test("OpenAI: new design asks for SVG on generations with the key only in the header", async () => {
  const calls = fakeFetch([json({ data: [{ b64_json: SVG.toString("base64") }], usage: { output_tokens: 1000, input_tokens: 100, input_tokens_details: { text_tokens: 100, image_tokens: 0 } } })]);
  const svgModel = { ...openai, settings: { ...openai.settings, svgModel: "writer-x", svgEffort: "high" } };
  const r = await openAiProvider({ model: svgModel, prompt: "a logo", wantSvg: true }, KEY);
  assert.equal(calls[0].url, "https://api.openai.com/v1/images/generations");
  const body = JSON.parse(String(calls[0].init.body));
  assert.deepEqual(body, { model: "gpt-image-2.6-flare", prompt: "a logo", n: 1, output_format: "svg", size: "1024x1024", quality: "medium",
    svg: { model: "writer-x", reasoning: { effort: "high" } } });
  assert.equal((calls[0].init.headers as any).Authorization, `Bearer ${KEY}`);
  assert.ok(!String(calls[0].init.body).includes(KEY));
  assert.equal(r.file.mime, "image/svg+xml");
  // usage would be $0.0305; SVG keeps the higher typed price.
  assert.equal(r.cost, openai.pricePerImage);
});

test("OpenAI: building on a pick uses edits, multipart, PNG out", async () => {
  const calls = fakeFetch([json({ data: [{ b64_json: PNG.toString("base64") }], usage: { output_tokens: 2000, input_tokens_details: { text_tokens: 50, image_tokens: 500 } } })]);
  const r = await openAiProvider({ model: openai, prompt: "make it blue", reference: { bytes: PNG, mime: "image/png" }, wantSvg: true }, KEY);
  assert.equal(calls[0].url, "https://api.openai.com/v1/images/edits");
  const form = calls[0].init.body as FormData;
  assert.equal(form.get("output_format"), "png");
  assert.equal(form.get("model"), "gpt-image-2.6-flare");
  assert.ok(form.get("image") instanceof Blob);
  assert.equal(r.file.mime, "image/png");
  assert.equal(r.costSource, "usage");
  assert.ok(Math.abs(r.cost - (50 * 5 + 500 * 8 + 2000 * 30) / 1e6) < 1e-9);
  assert.ok(r.notes.some(n => /PNG/.test(n)));
});

test("OpenAI: usage cost reading", () => {
  assert.equal(openAiUsageCost(undefined), null);
  assert.equal(openAiUsageCost({ input_tokens: 10 }), null);
  assert.ok(Math.abs(openAiUsageCost({ output_tokens: 1000, input_tokens: 100 })! - (100 * 5 + 1000 * 30) / 1e6) < 1e-12);
  assert.equal(openAiGenerationBody({ model: { ...openai, output: "png" }, prompt: "x", wantSvg: true }).output_format, "png");
});

test("OpenAI: refused key becomes a ProviderError", async () => {
  fakeFetch([json({ error: { message: "bad key" } }, 401)]);
  await assert.rejects(openAiProvider({ model: openai, prompt: "x" }, KEY), (e: any) => e instanceof ProviderError && /refused/.test(e.message));
});

test("Gemini: body, header, reference picture and reply reading", async () => {
  const body = geminiBody({ model: gemini, prompt: "a logo", reference: { bytes: PNG, mime: "image/png" } }) as any;
  assert.equal(body.model, "gemini-nano-banana-3");
  assert.deepEqual(body.input[0], { type: "text", text: "a logo" });
  assert.equal(body.input[1].type, "image");
  assert.equal(body.input[1].mime_type, "image/png");
  assert.equal(body.input[1].data, PNG.toString("base64"));
  assert.deepEqual(body.response_format, { type: "image", mime_type: "image/png", aspect_ratio: "1:1" });

  const svgBody = geminiBody({ model: { ...gemini, output: "svg" }, prompt: "x", wantSvg: true }) as any;
  assert.equal(svgBody.generation_config.image_config.task, "svg_layering");

  const reply = { steps: [{ type: "thinking" }, { type: "model_output", content: [
    { type: "text", text: "here" },
    { type: "image", mime_type: "image/png", data: PNG.toString("base64") },
  ] }] };
  const calls = fakeFetch([json(reply)]);
  const r = await geminiProvider({ model: gemini, prompt: "a logo" }, KEY);
  assert.equal(calls[0].url, "https://generativelanguage.googleapis.com/v1beta/interactions");
  assert.equal((calls[0].init.headers as any)["x-goog-api-key"], KEY);
  assert.equal(r.file.mime, "image/png");
  assert.equal(r.cost, gemini.pricePerImage);
});

test("Gemini: prefers the SVG over the PNG preview; no picture is an error", async () => {
  const found = geminiImages({ steps: [{ content: [
    { type: "image", mime_type: "image/png", data: PNG.toString("base64") },
    { type: "image", mime_type: "image/svg+xml", data: SVG.toString("base64") },
  ] }] });
  assert.equal(found[0].mime, "image/svg+xml");
  fakeFetch([json({ steps: [{ type: "model_output", content: [{ type: "text", text: "I can't make that" }] }] })]);
  await assert.rejects(geminiProvider({ model: gemini, prompt: "x" }, KEY), /no picture/);
});

test("Recraft: vector and Flash models refuse to edit a picture, before any call", async () => {
  const calls = fakeFetch([]);
  for (const m of [recraft, model(3), model(4)]) {
    await assert.rejects(
      recraftProvider({ model: m, prompt: "bluer", reference: { bytes: PNG, mime: "image/png" } }, KEY),
      (e: any) => e instanceof ProviderError && /can't edit a picture/.test(e.message) && /Nothing was charged/.test(e.message),
    );
  }
  assert.equal(calls.length, 0);
});

test("Recraft: starting list has V4.1 Vector, Pro Vector (final touch) and Flash V2 (round 1 only, off)", () => {
  const byId = Object.fromEntries(DEFAULT_LOGO_MODELS.map(m => [m.modelId, m]));
  assert.equal(byId.recraftv4_1_vector.pricePerImage, 0.08);
  assert.deepEqual(byId.recraftv4_1_pro_vector.roundTypes, ["final_touch"]);
  assert.equal(byId.recraftv4_1_pro_vector.pricePerImage, 0.3);
  assert.equal(byId.recraftv4_1_flash_v2.active, false);
  assert.deepEqual(byId.recraftv4_1_flash_v2.roundTypes, ["round1"]);
  assert.equal(byId.recraftv4_1_flash_v2.pricePerImage, 0.007);
});

test("Recraft: generation, credits as cost, image-to-image on the raster model", async () => {
  const calls = fakeFetch([
    json({ created: 1, credits: 80, data: [{ b64_json: SVG.toString("base64") }] }),
    json({ created: 1, credits: 35, data: [{ b64_json: PNG.toString("base64") }] }),
  ]);
  const r = await recraftProvider({ model: recraft, prompt: "a logo" }, KEY);
  assert.equal(calls[0].url, "https://external.api.recraft.ai/v1/images/generations");
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), { prompt: "a logo", model: "recraftv4_1_vector", n: 1, response_format: "b64_json", size: "1:1" });
  assert.equal(r.file.mime, "image/svg+xml");
  assert.equal(r.cost, 0.08);
  assert.equal(r.costSource, "usage");

  await recraftProvider({ model: { ...recraft, modelId: "recraftv4_1" }, prompt: "bluer", reference: { bytes: PNG, mime: "image/png" } }, KEY);
  assert.equal(calls[1].url, "https://external.api.recraft.ai/v1/images/imageToImage");
  const form = calls[1].init.body as FormData;
  assert.equal(form.get("strength"), "0.5");
  assert.equal(form.get("model"), "recraftv4_1");
});

test("Recraft: pixel sizes become shapes for vector models (the row saved before Dec 12 says 1024x1024)", async () => {
  const calls = fakeFetch([json({ credits: 80, data: [{ b64_json: SVG.toString("base64") }] }), json({ credits: 35, data: [{ b64_json: PNG.toString("base64") }] })]);
  await recraftProvider({ model: { ...recraft, settings: { size: "1024x1024" } }, prompt: "x" }, KEY);
  assert.equal(JSON.parse(String(calls[0].init.body)).size, "1:1");
  await recraftProvider({ model: { ...recraft, modelId: "recraftv4_1", settings: { size: "1024x1024" } }, prompt: "x" }, KEY);
  assert.equal(JSON.parse(String(calls[1].init.body)).size, "1024x1024");
});

test("error text: empty message falls back to the code; billing gets its own hint", () => {
  assert.match(providerErrorText("Recraft", 400, JSON.stringify({ code: "invalid_request_parameter", message: "" })), /invalid_request_parameter/);
  const google = providerErrorText("Google", 403, JSON.stringify({ error: { message: "The Gemini API free tier is not available for this project. Please set up billing" } }));
  assert.match(google, /needs billing turned on/);
  assert.ok(!/key was refused/.test(google));
});

test("Recraft: vectorize reads the single `image` object and downloads only from Recraft", async () => {
  const calls = fakeFetch([
    json({ created: 1, credits: 10, image: { image_id: "x", url: "https://img.recraft.ai/abc.svg" } }),
    new Response(SVG, { status: 200, headers: { "content-type": "image/svg+xml" } }),
  ]);
  const r = await recraftVectorize({ bytes: PNG, mime: "image/png" }, KEY);
  assert.equal(calls[0].url, "https://external.api.recraft.ai/v1/images/vectorize");
  assert.ok((calls[0].init.body as FormData).get("file") instanceof Blob);
  assert.equal(calls[1].url, "https://img.recraft.ai/abc.svg");
  assert.equal(r.file.mime, "image/svg+xml");
  assert.equal(r.cost, 0.01);

  await assert.rejects(downloadImage("https://evil.example/recraft.ai.svg", ["recraft.ai"]), /isn't the provider's own address/);
  await assert.rejects(downloadImage("http://img.recraft.ai/a.svg", ["recraft.ai"]), /isn't the provider's own address/);
});
