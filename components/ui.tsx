import type { CheckSeverity, Verdict } from "@/lib/types";

export const severityStyles: Record<CheckSeverity, { dot: string; text: string; chip: string }> = {
  pass: { dot: "bg-[var(--color-pass)]", text: "text-[var(--color-pass)]", chip: "bg-green-50 text-green-800 ring-green-200" },
  review: { dot: "bg-[var(--color-review)]", text: "text-[var(--color-review)]", chip: "bg-amber-50 text-amber-900 ring-amber-200" },
  block: { dot: "bg-[var(--color-block)]", text: "text-[var(--color-block)]", chip: "bg-red-50 text-red-800 ring-red-200" },
};

export const verdictCopy: Record<Verdict, { title: string; sub: string; classes: string; icon: string }> = {
  approve: {
    title: "Safe to approve",
    sub: "Nothing here needs a second pair of eyes.",
    classes: "bg-green-50 border-green-300 text-green-900",
    icon: "✓",
  },
  review: {
    title: "Needs a human look",
    sub: "Readable, but some details could not be confirmed automatically.",
    classes: "bg-amber-50 border-amber-300 text-amber-950",
    icon: "!",
  },
  block: {
    title: "Do not pay yet",
    sub: "Something here would cost money if it went through as read.",
    classes: "bg-red-50 border-red-300 text-red-900",
    icon: "✕",
  },
};

export function ConfidencePill({ value }: { value: number }) {
  const pct = Math.round(value * 100);
  const tone =
    value >= 0.95
      ? "bg-green-50 text-green-800 ring-green-200"
      : value >= 0.9
        ? "bg-slate-100 text-slate-700 ring-slate-200"
        : value >= 0.7
          ? "bg-amber-50 text-amber-900 ring-amber-200"
          : "bg-red-50 text-red-800 ring-red-200";
  return (
    <span
      className={`tnum inline-flex shrink-0 items-center rounded px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${tone}`}
      title={`Model confidence ${pct}%. Below 90% is surfaced for confirmation.`}
    >
      {pct}%
    </span>
  );
}

export function Card({
  title,
  action,
  children,
  className = "",
}: {
  title?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-lg border border-[var(--color-line)] bg-white shadow-[0_1px_2px_rgba(16,21,28,0.04)] ${className}`}
    >
      {title && (
        <header className="flex items-center justify-between gap-3 border-b border-[var(--color-line)] px-4 py-2.5">
          <h2 className="text-[13px] font-semibold tracking-wide text-[var(--color-muted)] uppercase">
            {title}
          </h2>
          {action}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}
