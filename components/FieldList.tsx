"use client";

import { useMemo } from "react";
import type { CheckResult, Extraction } from "@/lib/types";
import { ConfidencePill } from "./ui";

const LABELS: Array<[keyof Extraction, string]> = [
  ["vendor_name", "Vendor"],
  ["vendor_address", "Vendor address"],
  ["vendor_vat_number", "VAT number"],
  ["invoice_number", "Invoice number"],
  ["purchase_order_number", "Purchase order"],
  ["invoice_date", "Invoice date"],
  ["due_date", "Due date"],
  ["currency", "Currency"],
  ["subtotal", "Subtotal"],
  ["tax_amount", "VAT"],
  ["total_amount", "Total"],
  ["bank_sort_code", "Sort code"],
  ["bank_account_number", "Account number"],
];

/**
 * Every value is editable. The clerk is the one accountable for the payment,
 * so the machine's reading is a draft, not a decision. Edited fields are
 * marked so the difference between "the model read this" and "a person typed
 * this" stays visible.
 */
export default function FieldList({
  extraction,
  checks,
  edits,
  onEdit,
}: {
  extraction: Extraction;
  checks: CheckResult[];
  edits: Record<string, string>;
  onEdit: (field: string, value: string) => void;
}) {
  const flagged = useMemo(() => {
    const map = new Map<string, "review" | "block">();
    for (const c of checks) {
      if (c.severity === "pass") continue;
      for (const f of c.fields) {
        if (c.severity === "block" || !map.has(f)) map.set(f, c.severity);
      }
    }
    return map;
  }, [checks]);

  return (
    <dl className="divide-y divide-[var(--color-line)]">
      {LABELS.map(([key, label]) => {
        const field = extraction[key] as Extraction["vendor_name"];
        const edited = key in edits;
        const shown = edited ? edits[key] : (field.value ?? "");
        const flag = flagged.get(key);

        return (
          <div
            key={key}
            className={`grid grid-cols-[132px_1fr_auto] items-start gap-3 px-1 py-2 ${
              flag === "block" ? "bg-red-50/60" : flag === "review" ? "bg-amber-50/50" : ""
            }`}
          >
            <dt className="pt-1.5 text-[13px] text-[var(--color-muted)]">{label}</dt>
            <dd className="min-w-0">
              <input
                value={shown}
                onChange={(e) => onEdit(key, e.target.value)}
                placeholder={field.value === null ? "not on the document" : ""}
                aria-label={label}
                className={`tnum w-full rounded border bg-white px-2 py-1 text-[13.5px] outline-none focus:border-[var(--color-brand)] focus:ring-2 focus:ring-[var(--color-brand)]/15 ${
                  edited ? "border-[var(--color-brand)]" : "border-[var(--color-line)]"
                } ${field.value === null ? "placeholder:text-slate-400 placeholder:italic" : ""}`}
              />
              {field.source_text && field.source_text !== field.value && (
                <p className="mt-1 truncate text-[11.5px] text-slate-500" title={field.source_text}>
                  read as: “{field.source_text}”
                </p>
              )}
              {edited && (
                <p className="mt-1 text-[11.5px] font-medium text-[var(--color-brand)]">
                  changed by you{field.value ? ` — was “${field.value}”` : ""}
                </p>
              )}
            </dd>
            <div className="pt-1.5">
              <ConfidencePill value={field.confidence} />
            </div>
          </div>
        );
      })}
    </dl>
  );
}
