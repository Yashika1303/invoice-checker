"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AnalysedInvoice, LedgerEntry } from "@/lib/types";
import { Card, severityStyles, verdictCopy } from "@/components/ui";
import FieldList from "@/components/FieldList";
import LineItems from "@/components/LineItems";
import DocumentPreview from "@/components/DocumentPreview";
import Ledger from "@/components/Ledger";

const SAMPLES = [
  { file: "01-clean-riverside-it.pdf", label: "Clean invoice" },
  { file: "02-duplicate-northgate.pdf", label: "Already paid" },
  { file: "03-bad-arithmetic-meridian.pdf", label: "Totals don't add up" },
  { file: "04b-scanned-harrow-lane.jpg", label: "Poor scan" },
  { file: "05-handwritten-bank-change-brightwell.pdf", label: "Amended by hand" },
  { file: "06-credit-note-eur-lindqvist.pdf", label: "Credit note, euros" },
  { file: "07-reissue-castlereagh.pdf", label: "Re-issued invoice" },
];

export default function Page() {
  const [result, setResult] = useState<AnalysedInvoice | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewName, setPreviewName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [decision, setDecision] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/ledger")
      .then((r) => r.json())
      .then((d) => setLedger(d.entries ?? []))
      .catch(() => undefined);
  }, []);

  const upload = useCallback(async (file: File) => {
    setBusy(true);
    setError(null);
    setResult(null);
    setDecision(null);
    setEdits({});
    setPreviewName(file.name);
    setPreviewUrl((old) => {
      if (old) URL.revokeObjectURL(old);
      return URL.createObjectURL(file);
    });

    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/extract", { method: "POST", body });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "The upload failed.");
      setResult(data as AnalysedInvoice);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The upload failed.");
    } finally {
      setBusy(false);
    }
  }, []);

  const loadSample = useCallback(
    async (fileName: string) => {
      try {
        setBusy(true);
        const res = await fetch(`/test-invoices/${fileName}`);
        if (!res.ok) throw new Error(`${fileName} is not in /public/test-invoices.`);
        const blob = await res.blob();
        await upload(new File([blob], fileName, { type: blob.type }));
      } catch (err) {
        setBusy(false);
        setError(err instanceof Error ? err.message : "Could not load that sample.");
      }
    },
    [upload],
  );

  async function approve() {
    if (!result) return;
    const merged = structuredClone(result.extraction);
    for (const [k, v] of Object.entries(edits)) {
      const field = merged[k as keyof typeof merged];
      if (field && typeof field === "object" && "value" in field) {
        (field as { value: string | null }).value = v || null;
      }
    }
    const res = await fetch("/api/ledger", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ extraction: merged, note: `Approved from ${result.fileName}` }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Could not record the approval.");
      return;
    }
    setLedger(data.entries);
    setDecision(
      `Approved and recorded. Re-uploading ${merged.invoice_number.value} will now be caught as a duplicate.`,
    );
  }

  const v = result ? verdictCopy[result.verdict] : null;

  return (
    <main className="mx-auto max-w-[1400px] px-5 py-6">
      <header className="mb-5 flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">Invoice Check</h1>
          <p className="text-[13px] text-[var(--color-muted)]">
            Reads a supplier invoice and shows what is safe to approve. Millbrook City Council,
            accounts payable.
          </p>
        </div>
        {result && (
          <span
            className={`rounded px-2 py-1 text-[11.5px] font-medium ring-1 ring-inset ${
              result.mode === "live"
                ? "bg-slate-100 text-slate-700 ring-slate-200"
                : "bg-indigo-50 text-indigo-800 ring-indigo-200"
            }`}
          >
            {result.mode === "live"
              ? `Live extraction — ${result.provider === "gemini" ? "Gemini" : "Claude"}`
              : "Demo mode — no API key set"}
          </span>
        )}
      </header>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        {/* ---------------------------------------------------------- left */}
        <div className="flex flex-col gap-5 lg:sticky lg:top-6 lg:self-start">
          <Card title="Upload an invoice">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const f = e.dataTransfer.files?.[0];
                if (f) void upload(f);
              }}
              onClick={() => inputRef.current?.click()}
              className={`cursor-pointer rounded border-2 border-dashed px-4 py-7 text-center transition-colors ${
                dragging
                  ? "border-[var(--color-brand)] bg-blue-50"
                  : "border-[var(--color-line)] hover:border-[var(--color-brand)]/50 hover:bg-slate-50"
              }`}
            >
              <p className="text-[13.5px] font-medium">Drop a PDF or a scan here</p>
              <p className="mt-1 text-[12px] text-[var(--color-muted)]">
                or click to choose a file · PDF, JPG, PNG · up to 10MB
              </p>
              <input
                ref={inputRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.gif,.webp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void upload(f);
                  e.target.value = "";
                }}
              />
            </div>

            <p className="mt-4 mb-2 text-[11px] font-semibold tracking-wide text-[var(--color-muted)] uppercase">
              Or try a sample
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLES.map((s) => (
                <button
                  key={s.file}
                  onClick={() => void loadSample(s.file)}
                  disabled={busy}
                  className="rounded border border-[var(--color-line)] bg-white px-2 py-1 text-[12px] hover:border-[var(--color-brand)] hover:text-[var(--color-brand)] disabled:opacity-50"
                >
                  {s.label}
                </button>
              ))}
            </div>
          </Card>

          <Card title="Document">
            <DocumentPreview url={previewUrl} name={previewName} />
          </Card>
        </div>

        {/* --------------------------------------------------------- right */}
        <div className="flex flex-col gap-5">
          {busy && (
            <Card>
              <p className="text-[13.5px] text-[var(--color-muted)]">Reading the document…</p>
            </Card>
          )}

          {error && (
            <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-[13.5px] text-red-900">
              {error}
            </div>
          )}

          {result && v && (
            <>
              <div className={`rounded-lg border px-4 py-3.5 ${v.classes}`}>
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/70 text-[13px] font-bold">
                    {v.icon}
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-[15px] font-semibold">{v.title}</h2>
                    <p className="mt-0.5 text-[13px] opacity-90">{v.sub}</p>
                    <p className="mt-2 text-[13px]">{result.verdictReason}</p>
                  </div>
                </div>
              </div>

              <Card
                title="What the tool checked"
                action={
                  <span className="text-[11.5px] text-[var(--color-muted)]">
                    {result.checks.filter((c) => c.severity === "pass").length} passed ·{" "}
                    {result.checks.filter((c) => c.severity === "review").length} to review ·{" "}
                    {result.checks.filter((c) => c.severity === "block").length} blocking
                  </span>
                }
              >
                <ul className="space-y-2">
                  {[...result.checks]
                    .sort(
                      (a, b) =>
                        ({ block: 0, review: 1, pass: 2 })[a.severity] -
                        ({ block: 0, review: 1, pass: 2 })[b.severity],
                    )
                    .map((c) => (
                      <li key={c.id} className="flex gap-2.5">
                        <span
                          className={`mt-[7px] h-2 w-2 shrink-0 rounded-full ${severityStyles[c.severity].dot}`}
                        />
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium">{c.label}</p>
                          <p className="text-[12.5px] text-[var(--color-muted)]">{c.detail}</p>
                        </div>
                      </li>
                    ))}
                </ul>
              </Card>

              <Card title="Extracted fields">
                <FieldList
                  extraction={result.extraction}
                  checks={result.checks}
                  edits={edits}
                  onEdit={(f, val) => setEdits((e) => ({ ...e, [f]: val }))}
                />
                {result.extraction.legibility_notes && (
                  <p className="mt-3 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-[12.5px] text-slate-700">
                    <span className="font-medium">Note from the reader: </span>
                    {result.extraction.legibility_notes}
                  </p>
                )}
              </Card>

              <Card title="Line items">
                <LineItems extraction={result.extraction} />
              </Card>

              <Card title="Decision">
                {decision ? (
                  <p className="rounded border border-green-300 bg-green-50 px-3 py-2 text-[13px] text-green-900">
                    {decision}
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => void approve()}
                      disabled={result.verdict === "block"}
                      className="rounded bg-[var(--color-brand)] px-3.5 py-2 text-[13px] font-medium text-white hover:bg-[#1a4066] disabled:cursor-not-allowed disabled:bg-slate-300"
                    >
                      Approve for payment
                    </button>
                    <button
                      onClick={() => setDecision("Sent to a supervisor for review. Nothing has been paid.")}
                      className="rounded border border-[var(--color-line)] px-3.5 py-2 text-[13px] font-medium hover:bg-slate-50"
                    >
                      Send for review
                    </button>
                    {result.verdict === "block" && (
                      <p className="text-[12.5px] text-[var(--color-muted)]">
                        Approval is disabled while a blocking check stands. Correct the field above
                        or send it for review.
                      </p>
                    )}
                  </div>
                )}
              </Card>
            </>
          )}

          <Card title="Payments already made">
            <Ledger entries={ledger} />
          </Card>
        </div>
      </div>

      <footer className="mt-8 border-t border-[var(--color-line)] pt-4 text-[12px] text-[var(--color-muted)]">
        A machine reading is a draft, not an authorisation. Every figure here can be edited, and the
        clerk who approves the payment is the one who checked it.
      </footer>
    </main>
  );
}
