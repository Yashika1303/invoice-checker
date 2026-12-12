/**
 * Lists the Gemini models your key can actually use, so you can set
 * GEMINI_MODEL to one that exists rather than guessing from a blog post.
 *
 *   GEMINI_API_KEY=... node scripts/list-gemini-models.mjs
 *
 * It reads .env.local if you have one, so usually just:  npm run gemini:models
 */
import { readFile } from "node:fs/promises";

let key = process.env.GEMINI_API_KEY;
if (!key) {
  try {
    const env = await readFile(new URL("../.env.local", import.meta.url), "utf8");
    key = env.match(/^\s*GEMINI_API_KEY\s*=\s*(.+)$/m)?.[1]?.trim().replace(/^["']|["']$/g, "");
  } catch {
    /* no .env.local, fall through */
  }
}

if (!key) {
  console.error("No GEMINI_API_KEY found, in the environment or in .env.local.");
  console.error("Get a free one at https://aistudio.google.com — no card needed.");
  process.exit(1);
}

const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models", {
  headers: { "x-goog-api-key": key },
});
const data = await res.json();

if (!res.ok) {
  console.error(`Google rejected the request: ${data?.error?.message ?? res.status}`);
  process.exit(1);
}

const usable = (data.models ?? [])
  .filter((m) => (m.supportedGenerationMethods ?? []).includes("generateContent"))
  .map((m) => m.name.replace(/^models\//, ""))
  .filter((n) => !/embedding|aqa|imagen|veo|tts/i.test(n))
  .sort();

console.log("\nModels your key can call with generateContent:\n");
for (const n of usable) console.log("  " + n);
console.log(
  `\nPick a vision-capable flash model and put it in .env.local, e.g.\n  GEMINI_MODEL=${usable.find((n) => /flash/.test(n) && !/lite|live|image/.test(n)) ?? usable[0] ?? "gemini-3.8-flash"}\n`,
);
