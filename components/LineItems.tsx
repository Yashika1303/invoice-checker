import type { Extraction } from "@/lib/types";
import { formatMoney, multiplyQty, parseMoney } from "@/lib/money";
import { ConfidencePill } from "./ui";

export default function LineItems({ extraction }: { extraction: Extraction }) {
  const currency = extraction.currency.value ?? "GBP";
  const items = extraction.line_items;

  if (!items.length) {
    return <p className="text-[13px] text-[var(--color-muted)]">No line items were read from this document.</p>;
  }

  const totals = items.map((li) => {
    const stated = parseMoney(li.line_total);
    if (stated !== null) return stated;
    const unit = parseMoney(li.unit_price);
    return unit !== null && li.quantity !== null ? multiplyQty(unit, li.quantity) : null;
  });
  const sum = totals.every((t) => t !== null) ? (totals as number[]).reduce((a, b) => a + b, 0) : null;
  const subtotal = parseMoney(extraction.subtotal.value);
  const mismatch = sum !== null && subtotal !== null && Math.abs(sum - subtotal) > 2;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="border-b border-[var(--color-line)] text-left text-[11px] tracking-wide text-[var(--color-muted)] uppercase">
            <th className="py-1.5 pr-3 font-semibold">Description</th>
            <th className="py-1.5 pr-3 text-right font-semibold">Qty</th>
            <th className="py-1.5 pr-3 text-right font-semibold">Unit</th>
            <th className="py-1.5 pr-3 text-right font-semibold">Amount</th>
            <th className="py-1.5 text-right font-semibold">Conf.</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-line)]">
          {items.map((li, idx) => (
            <tr key={idx} className={li.confidence < 0.9 ? "bg-amber-50/60" : undefined}>
              <td className="py-2 pr-3 align-top">{li.description}</td>
              <td className="tnum py-2 pr-3 text-right align-top">{li.quantity ?? "—"}</td>
              <td className="tnum py-2 pr-3 text-right align-top">
                {formatMoney(parseMoney(li.unit_price), currency)}
              </td>
              <td className="tnum py-2 pr-3 text-right align-top font-medium">
                {formatMoney(totals[idx], currency)}
              </td>
              <td className="py-2 text-right align-top">
                <ConfidencePill value={li.confidence} />
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-[var(--color-ink)]/70">
            <td className="py-2 pr-3 text-[12px] text-[var(--color-muted)]" colSpan={3}>
              Line items add up to
            </td>
            <td className={`tnum py-2 pr-3 text-right font-semibold ${mismatch ? "text-[var(--color-block)]" : ""}`}>
              {formatMoney(sum, currency)}
            </td>
            <td />
          </tr>
          <tr>
            <td className="pr-3 text-[12px] text-[var(--color-muted)]" colSpan={3}>
              Subtotal printed on the invoice
            </td>
            <td className={`tnum pr-3 text-right font-semibold ${mismatch ? "text-[var(--color-block)]" : ""}`}>
              {formatMoney(subtotal, currency)}
            </td>
            <td />
          </tr>
        </tfoot>
      </table>
      {mismatch && sum !== null && subtotal !== null && (
        <p className="mt-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] text-red-900">
          These differ by {formatMoney(Math.abs(sum - subtotal), currency)}. The printed subtotal is
          what the supplier is asking for; the lines are what they itemised.
        </p>
      )}
    </div>
  );
}
