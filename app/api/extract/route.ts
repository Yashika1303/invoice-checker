import { NextResponse } from "next/server";
import { activeProvider, extractInvoice, ExtractionError, hasApiKey } from "@/lib/extract";
import { lookupDemo, DEMO_FILE_NAMES } from "@/lib/demo";
import { listLedger } from "@/lib/ledger";
import { runChecks } from "@/lib/checks";
import { decideVerdict, lowestMandatoryConfidence } from "@/lib/verdict";
import type { AnalysedInvoice } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BYTES = 10 * 1024 * 1024;

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Could not read the upload." }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file was attached." }, { status: 400 });
  }
  if (file.size === 0) {
    return NextResponse.json({ error: `${file.name} is empty.` }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: `${file.name} is ${(file.size / 1e6).toFixed(1)}MB. The limit is 10MB.` },
      { status: 413 },
    );
  }

  const live = hasApiKey();
  const provider = activeProvider();

  try {
    let extraction;
    if (live) {
      const buffer = Buffer.from(await file.arrayBuffer());
      const mediaType = file.type || guessMediaType(file.name);
      ({ extraction } = await extractInvoice(buffer, mediaType, file.name));
    } else {
      const demo = lookupDemo(file.name);
      if (!demo) {
        return NextResponse.json(
          {
            error:
              "Running in demo mode with no API key, so only the sample invoices can be read. " +
              `Upload one of: ${DEMO_FILE_NAMES.join(", ")} — or set ANTHROPIC_API_KEY to read any document.`,
          },
          { status: 422 },
        );
      }
      extraction = demo;
    }

    const ledger = listLedger();
    const checks = runChecks({ extraction, ledger });
    const { verdict, reason } = decideVerdict(checks);

    const result: AnalysedInvoice = {
      id: `inv-${Date.now().toString(36)}`,
      fileName: file.name,
      extraction,
      checks,
      verdict,
      verdictReason: reason,
      lowestConfidence: lowestMandatoryConfidence(extraction),
      extractedAt: new Date().toISOString(),
      mode: live ? "live" : "demo",
      provider: provider === "none" ? "demo" : provider,
    };

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof ExtractionError) {
      return NextResponse.json({ error: err.message }, { status: 502 });
    }
    console.error("extract failed", err);
    return NextResponse.json({ error: "Something went wrong reading that file." }, { status: 500 });
  }
}

function guessMediaType(name: string): string {
  const ext = name.toLowerCase().split(".").pop();
  return (
    { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp" }[
      ext ?? ""
    ] ?? "application/octet-stream"
  );
}
