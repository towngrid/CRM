// Which adapter serves which provider, and where its key lives. Keys are read from Railway
// variables at call time and never leave the server.
import { LOGO_PROVIDER_KEY_VARS, type LogoProvider } from "@shared/logoStudio";
import { geminiProvider } from "./gemini";
import { openAiProvider } from "./openai";
import { recraftProvider } from "./recraft";
import type { ImageProvider } from "./types";

export const PROVIDERS: Record<LogoProvider, ImageProvider> = {
  openai: openAiProvider,
  google: geminiProvider,
  recraft: recraftProvider,
};

export function providerKey(provider: LogoProvider): string | undefined {
  return process.env[LOGO_PROVIDER_KEY_VARS[provider]]?.trim() || undefined;
}

export { recraftVectorize } from "./recraft";
export * from "./types";
