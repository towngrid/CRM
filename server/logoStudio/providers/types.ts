// One shape for every image model (spec B6): prompt, optional reference picture and settings in;
// file, model name and cost out. Swapping a model means a new adapter, nothing else.
import type { LogoModel } from "@shared/logoStudio";

export type ImageFile = { bytes: Buffer; mime: string };

export type GenerateRequest = {
  model: LogoModel;
  prompt: string;
  /** A picked concept (PNG) to build on. When set, the adapter edits instead of starting fresh. */
  reference?: ImageFile;
  /**
   * Recraft vector models can't edit a picture (spec B6): rounds 2+ send the pick here instead, as a
   * style reference (sent inline as a data URL, so no public link is needed).
   */
  styleReference?: ImageFile;
  /** "precise" once the feel is locked; Recraft's default is "flexible". */
  styleMatch?: "flexible" | "precise";
  /** Exact brand colors (#RRGGBB) to send as Recraft controls when the colors are locked. */
  colors?: string[];
  /** Ask for SVG when the model can give it on this kind of call; otherwise PNG. */
  wantSvg?: boolean;
  signal?: AbortSignal;
};

export type GenerateResult = {
  file: ImageFile;
  modelName: string;
  /** Dollars. From the provider's usage figures when it gives them, else the model's typed price. */
  cost: number;
  costSource: "usage" | "price_list";
  /** Plain-English notes for Seann (e.g. "SVG not available on edits, sent PNG"). */
  notes: string[];
};

export class ProviderError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = "ProviderError";
  }
}

export type ImageProvider = (req: GenerateRequest, apiKey: string) => Promise<GenerateResult>;
