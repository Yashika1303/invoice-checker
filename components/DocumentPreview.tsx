"use client";

export default function DocumentPreview({ url, name }: { url: string | null; name: string | null }) {
  if (!url) {
    return (
      <div className="flex h-full min-h-[420px] items-center justify-center rounded border border-dashed border-[var(--color-line)] bg-[var(--color-canvas)]">
        <p className="text-[13px] text-[var(--color-muted)]">The uploaded document appears here.</p>
      </div>
    );
  }

  const isPdf = name?.toLowerCase().endsWith(".pdf");

  return (
    <div className="h-full min-h-[420px] overflow-hidden rounded border border-[var(--color-line)] bg-[var(--color-canvas)]">
      {isPdf ? (
        <object data={url} type="application/pdf" className="h-[72vh] w-full">
          <div className="p-4 text-[13px]">
            Your browser will not display the PDF inline.{" "}
            <a href={url} target="_blank" rel="noreferrer" className="text-[var(--color-brand)] underline">
              Open it in a new tab
            </a>{" "}
            to check the figures against the document.
          </div>
        </object>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={name ?? "Uploaded invoice"} className="h-[72vh] w-full object-contain" />
      )}
    </div>
  );
}
