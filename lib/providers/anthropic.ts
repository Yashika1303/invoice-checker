import Anthropic from "@anthropic-ai/sdk";
import { ExtractionSchema, type Extraction } from "../types";
import { EXTRACTION_JSON_SCHEMA, SYSTEM_PROMPT } from "../prompt";
import { ExtractionError, type ExtractionResult } from "./shared";

const MODEL = process.env.EXTRACTION_MODEL ?? "claude-sonnet-5-5";

const SUPPORTED_IMAGE = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;
type SupportedImage = (typeof SUPPORTED_IMAGE)[number];

/**
 * Send one document to the model and get a validated Extraction back.
 *
 * PDFs go as a document block: the model reads the page images and any text
 * layer together, so a scanned PDF works without a separate OCR step.
 * Photos and scans go as an image block.
 *
 * The reply is constrained by a JSON schema, so a malformed response is a
 * transport problem rather than something to parse defensively. It is still
 * re-validated with zod on arrival, because trusting the shape of input is
 * how you end up with `undefined` in a payment file.
 */
export async function extractWithAnthropic(
  fileBuffer: Buffer,
  mediaType: string,
  fileName: string,
): Promise<ExtractionResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new ExtractionError("ANTHROPIC_API_KEY is not set.");

  const client = new Anthropic({ apiKey });
  const base64 = fileBuffer.toString("base64");

  let documentBlock: Anthropic.ContentBlockParam;
  if (mediaType === "application/pdf") {
    documentBlock = {
      type: "document",
      source: { type: "base64", media_type: "application/pdf", data: base64 },
    };
  } else if ((SUPPORTED_IMAGE as readonly string[]).includes(mediaType)) {
    documentBlock = {
      type: "image",
      source: { type: "base64", media_type: mediaType as SupportedImage, data: base64 },
    };
  } else {
    throw new ExtractionError(`${fileName} is a ${mediaType}. Upload a PDF, JPEG, PNG, GIF or WebP.`);
  }

  let response: Anthropic.Message;
  try {
    response = await client.messages.create({
      model: MODEL,
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      output_config: {
        format: { type: "json_schema", schema: EXTRACTION_JSON_SCHEMA },
      },
      messages: [
        {
          role: "user",
          content: [
            documentBlock,
            {
              type: "text",
              text: `Read this document (filename: ${fileName}) and return what it actually says.`,
            },
          ],
        },
      ],
    });
  } catch (err) {
    throw new ExtractionError(
      err instanceof Error
        ? `The model could not be reached: ${err.message}`
        : "The model could not be reached.",
      err,
    );
  }

  const text = response.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");

  if (!text.trim()) throw new ExtractionError("The model returned an empty response.");

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ExtractionError("The model's response was not valid JSON.");
  }

  const parsed = ExtractionSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ExtractionError(
      `The model's output did not match the expected shape: ${parsed.error.issues
        .slice(0, 3)
        .map((i) => `${i.path.join(".")} ${i.message}`)
        .join("; ")}`,
    );
  }

  return {
    extraction: parsed.data,
    usage: { input: response.usage.input_tokens, output: response.usage.output_tokens },
  };
}
