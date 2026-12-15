// One Claude call that must answer in a given JSON shape (structured outputs), with its real cost.
// Shared by the QA check and the rounds 2+ prompt writer.
import Anthropic from "@anthropic-ai/sdk";
import type { z } from "zod";
import { claudeCostUsd } from "../claudeCost";
import type { ImageFile } from "./providers";

export const LOGO_CLAUDE_MODEL = "claude-opus-5-5";

export class ClaudeStepError extends Error {
  constructor(message: string, readonly cost = 0) {
    super(message);
    this.name = "ClaudeStepError";
  }
}

export type ClaudeContent = string | ImageFile;

export async function claudeJson<T>(opts: {
  system: string;
  content: ClaudeContent[];
  schema: Record<string, unknown>;
  check: z.ZodType<T>;
  effort?: "low" | "medium" | "high";
  maxTokens?: number;
  what: string; // "the QA check", for messages
}): Promise<{ value: T; cost: number; seconds: number; model: string }> {
  if (!process.env.ANTHROPIC_API_KEY?.trim()) throw new ClaudeStepError("The Railway variable ANTHROPIC_API_KEY isn't set on the crm service.");
  const content = opts.content.map(c => typeof c === "string"
    ? { type: "text", text: c }
    : { type: "image", source: { type: "base64", media_type: c.mime, data: c.bytes.toString("base64") } });
  const started = Date.now();
  const client = new Anthropic();
  let response: any;
  try {
    response = await client.beta.messages.create({
      model: LOGO_CLAUDE_MODEL,
      max_tokens: opts.maxTokens ?? 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: opts.effort ?? "medium", format: { type: "json_schema", schema: opts.schema } },
      system: opts.system,
      messages: [{ role: "user", content }],
    } as any);
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) throw new ClaudeStepError("Anthropic refused the key in ANTHROPIC_API_KEY.");
    if (error instanceof Anthropic.RateLimitError) throw new ClaudeStepError(`Anthropic was busy (rate limit) during ${opts.what}. Nothing was charged.`);
    if (error instanceof Anthropic.APIError) throw new ClaudeStepError(`Anthropic answered with an error (${error.status}) during ${opts.what}. Nothing was charged.`);
    throw error;
  }
  const seconds = (Date.now() - started) / 1000;
  const cost = claudeCostUsd(response.model, response.usage);
  if (response.stop_reason === "refusal") throw new ClaudeStepError(`Claude declined ${opts.what}.`, cost);
  if (response.stop_reason === "max_tokens") throw new ClaudeStepError(`Claude's answer for ${opts.what} was cut off.`, cost);
  const text = (response.content as any[]).filter(b => b.type === "text").map(b => b.text).join("");
  try {
    return { value: opts.check.parse(JSON.parse(text)), cost, seconds, model: response.model };
  } catch {
    throw new ClaudeStepError(`Claude's answer for ${opts.what} wasn't in the expected shape.`, cost);
  }
}
