import { extractWithAnthropic } from "./providers/anthropic";
import { extractWithGemini } from "./providers/gemini";
import { ExtractionError, type ExtractionResult } from "./providers/shared";

export { ExtractionError };
export type { ExtractionResult };

export type Provider = "anthropic" | "gemini" | "none";

/**
 * Which model provider this deployment is using.
 *
 * Whichever key is present wins; if both are, EXTRACTION_PROVIDER decides, and
 * Anthropic is the default. With no key the app runs in demo mode.
 *
 * The two providers are interchangeable because they are both asked for JSON
 * conforming to the same schema, and both replies are re-validated with the
 * same zod schema before anything downstream sees them. Every check, the
 * verdict and the interface are provider-agnostic.
 */
export function activeProvider(): Provider {
  const explicit = process.env.EXTRACTION_PROVIDER?.toLowerCase();
  const hasAnthropic = Boolean(process.env.ANTHROPIC_API_KEY);
  const hasGemini = Boolean(process.env.GEMINI_API_KEY);

  if (explicit === "anthropic") return hasAnthropic ? "anthropic" : "none";
  if (explicit === "gemini") return hasGemini ? "gemini" : "none";

  if (hasAnthropic) return "anthropic";
  if (hasGemini) return "gemini";
  return "none";
}

export function hasApiKey(): boolean {
  return activeProvider() !== "none";
}

export async function extractInvoice(
  fileBuffer: Buffer,
  mediaType: string,
  fileName: string,
): Promise<ExtractionResult> {
  switch (activeProvider()) {
    case "anthropic":
      return extractWithAnthropic(fileBuffer, mediaType, fileName);
    case "gemini":
      return extractWithGemini(fileBuffer, mediaType, fileName);
    default:
      throw new ExtractionError("No model provider is configured.");
  }
}
