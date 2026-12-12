import type { Extraction } from "../types";

export class ExtractionError extends Error {
  constructor(
    message: string,
    readonly cause?: unknown,
  ) {
    super(message);
    this.name = "ExtractionError";
  }
}

export interface ExtractionResult {
  extraction: Extraction;
  usage: { input: number; output: number };
}

export const SUPPORTED_IMAGE = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;

export function isSupportedImage(mediaType: string): boolean {
  return (SUPPORTED_IMAGE as readonly string[]).includes(mediaType);
}
