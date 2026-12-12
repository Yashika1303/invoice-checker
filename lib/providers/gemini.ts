import { ExtractionSchema } from "../types";
import { GEMINI_RESPONSE_SCHEMA, SYSTEM_PROMPT } from "../prompt";
import { ExtractionError, isSupportedImage, type ExtractionResult } from "./shared";

/**
 * Google Gemini, via the AI Studio free tier.
 *
 * This exists because the Claude API has no free tier: a key needs a minimum
 * $5 top-up, while an AI Studio key is free and needs no card. The council
 * would make this choice on procurement grounds rather than cost, but for
 * anyone running this project it removes the only barrier to trying it.
 *
 * Note for a real deployment: on Gemini's free tier, prompts and responses
 * may be used to improve Google's products. That is fine for the synthetic
 * invoices in this repo and almost certainly not acceptable for real supplier
 * invoices, which carry bank details. See README, "Known limits".
 *
 * Called over plain fetch rather than through an SDK: one dependency fewer,
 * and the request is there in the open to read.
 */

const MODEL = process.env.GEMINI_MODEL ?? "gemini-3.8-flash";
const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";

interface GeminiResponse {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
    finishReason?: string;
  }>;
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  error?: { message?: string; status?: string };
}

export async function extractWithGemini(
  fileBuffer: Buffer,
  mediaType: string,
  fileName: string,
): Promise<ExtractionResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new ExtractionError("GEMINI_API_KEY is not set.");

  if (mediaType !== "application/pdf" && !isSupportedImage(mediaType)) {
    throw new ExtractionError(`${fileName} is a ${mediaType}. Upload a PDF, JPEG, PNG, GIF or WebP.`);
  }

  const base = process.env.GEMINI_BASE_URL ?? ENDPOINT;
  const body = {
    system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [
      {
        role: "user",
        parts: [
          { inline_data: { mime_type: mediaType, data: fileBuffer.toString("base64") } },
          { text: `Read this document (filename: ${fileName}) and return what it actually says.` },
        ],
      },
    ],
    generationConfig: {
      temperature: 0, // Same document in, same reading out.
      responseMimeType: "application/json",
      responseSchema: GEMINI_RESPONSE_SCHEMA,
      maxOutputTokens: 8192,
    },
  };

  let res: Response;
  try {
    res = await fetch(`${base}/${MODEL}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify(body),
    });
  } catch (err) {
    throw new ExtractionError(
      err instanceof Error ? `Gemini could not be reached: ${err.message}` : "Gemini could not be reached.",
      err,
    );
  }

  const data = (await res.json()) as GeminiResponse;

  if (!res.ok) {
    const detail = data.error?.message ?? `HTTP ${res.status}`;
    // The most common first-run failure is a model name the key cannot use.
    const hint = /not found|not supported|NOT_FOUND/i.test(detail)
      ? ` Run \`npm run gemini:models\` to list the models your key can actually use, then set GEMINI_MODEL in .env.local.`
      : "";
    throw new ExtractionError(`Gemini rejected the request: ${detail}.${hint}`);
  }

  const finish = data.candidates?.[0]?.finishReason;
  if (finish && finish !== "STOP") {
    throw new ExtractionError(
      `Gemini stopped early (${finish}). For MAX_TOKENS, raise maxOutputTokens; for SAFETY, the document tripped a content filter.`,
    );
  }

  const text = (data.candidates?.[0]?.content?.parts ?? [])
    .map((p) => p.text ?? "")
    .join("")
    .trim();

  if (!text) throw new ExtractionError("Gemini returned an empty response.");

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ExtractionError("Gemini's response was not valid JSON.");
  }

  const parsed = ExtractionSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ExtractionError(
      `Gemini's output did not match the expected shape: ${parsed.error.issues
        .slice(0, 3)
        .map((i) => `${i.path.join(".")} ${i.message}`)
        .join("; ")}`,
    );
  }

  return {
    extraction: parsed.data,
    usage: {
      input: data.usageMetadata?.promptTokenCount ?? 0,
      output: data.usageMetadata?.candidatesTokenCount ?? 0,
    },
  };
}
