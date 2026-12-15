// What one Claude call cost, from its usage numbers. Shared by the email finder and Logo Studio.

// List prices per million tokens (input, output) for the model that answered; web search is $10 per 1,000.
export const CLAUDE_PRICES: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20], "claude-opus-5": [5, 25], "claude-opus-4-8": [5, 25],
  "claude-sonnet-5-5": [2, 10], "claude-sonnet-5": [2, 10], "claude-haiku-5-5": [0.1, 0.5],
};
export const WEB_SEARCH_USD = 0.01;

/** Dollars, rounded to 1/100 of a cent. Unknown models are priced like Opus 5 so we never under-count. */
export function claudeCostUsd(model: string, usage: any): number {
  const u = usage ?? {};
  const [inPrice, outPrice] = CLAUDE_PRICES[model] ?? [5, 25];
  const inputTokens = (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) * 1.25 + (u.cache_read_input_tokens ?? 0) * 0.1;
  const searches = u.server_tool_use?.web_search_requests ?? 0;
  return Math.round(((inputTokens * inPrice + (u.output_tokens ?? 0) * outPrice) / 1_000_000 + searches * WEB_SEARCH_USD) * 10000) / 10000;
}
