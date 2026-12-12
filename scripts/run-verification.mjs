/**
 * Runs every file in /test-invoices through the running app and prints a
 * markdown table for VERIFICATION_LOG.md.
 *
 *   npm run build && npm start          # terminal 1
 *   node scripts/run-verification.mjs   # terminal 2
 *
 * Works in demo mode and in live mode; the output says which it used.
 */
import { readdir, readFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "test-invoices");

const MIME = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png" };

const files = (await readdir(DIR)).filter((f) => /\.(pdf|jpe?g|png)$/i.test(f)).sort();
if (!files.length) {
  console.error("No test invoices found in", DIR);
  process.exit(1);
}

const rows = [];
for (const name of files) {
  const buf = await readFile(join(DIR, name));
  const ext = name.toLowerCase().split(".").pop();
  const form = new FormData();
  form.append("file", new Blob([buf], { type: MIME[ext] }), name);

  const started = Date.now();
  let res, data;
  try {
    res = await fetch(`${BASE}/api/extract`, { method: "POST", body: form });
    data = await res.json();
  } catch (err) {
    console.error(`${name}: could not reach ${BASE} — is the app running?`);
    process.exit(1);
  }
  const ms = Date.now() - started;

  if (!res.ok) {
    rows.push({ name, mode: "-", verdict: "ERROR", ms, flags: data.error?.slice(0, 80) ?? "" });
    continue;
  }

  const flags = data.checks
    .filter((c) => c.severity !== "pass")
    .map((c) => `${c.severity === "block" ? "BLOCK" : "review"}: ${c.label}`)
    .join("; ");

  rows.push({
    name,
    mode: data.mode,
    verdict: data.verdict.toUpperCase(),
    ms,
    total: data.extraction.total_amount.value ?? "—",
    conf: Math.round(data.lowestConfidence * 100) + "%",
    flags: flags || "nothing flagged",
  });
}

console.log(`\n| File | Verdict | Total read | Lowest conf. | Flags raised | ms |`);
console.log(`| --- | --- | --- | --- | --- | --- |`);
for (const r of rows) {
  console.log(
    `| \`${r.name}\` | **${r.verdict}** | ${r.total ?? "—"} | ${r.conf ?? "—"} | ${r.flags} | ${r.ms} |`,
  );
}
console.log(`\nMode: ${rows.find((r) => r.mode !== "-")?.mode ?? "unknown"} · ${rows.length} documents\n`);
