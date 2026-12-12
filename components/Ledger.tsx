import type { LedgerEntry } from "@/lib/types";
import { formatMoney } from "@/lib/money";

export default function Ledger({ entries }: { entries: LedgerEntry[] }) {
  return (
    <div className="overflow-x-auto">
      <p className="mb-3 text-[12.5px] text-[var(--color-muted)]">
        Every upload is checked against this list. Approving an invoice adds it here, so the same
        invoice cannot be approved twice.
      </p>
      <table className="w-full text-[12.5px]">
        <thead>
          <tr className="border-b border-[var(--color-line)] text-left text-[11px] tracking-wide text-[var(--color-muted)] uppercase">
            <th className="py-1.5 pr-3 font-semibold">Supplier</th>
            <th className="py-1.5 pr-3 font-semibold">Invoice</th>
            <th className="py-1.5 pr-3 text-right font-semibold">Amount</th>
            <th className="py-1.5 font-semibold">Paid</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-line)]">
          {entries.map((e) => (
            <tr key={e.id}>
              <td className="py-1.5 pr-3">{e.vendorName}</td>
              <td className="tnum py-1.5 pr-3 text-[var(--color-muted)]">{e.invoiceNumber}</td>
              <td className="tnum py-1.5 pr-3 text-right">{formatMoney(e.totalMinor, e.currency)}</td>
              <td className="tnum py-1.5 text-[var(--color-muted)]">{e.paidOn}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
