import { NextResponse } from "next/server";
import { addLedgerEntry, listLedger } from "@/lib/ledger";
import { parseMoney } from "@/lib/money";
import type { Extraction } from "@/lib/types";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({ entries: listLedger() });
}

/**
 * Record an approval. In a real deployment this is where the payment run
 * would be raised; here it just writes to the ledger so that the next upload
 * of the same invoice is caught as a duplicate.
 */
export async function POST(request: Request) {
  const body = (await request.json()) as { extraction?: Extraction; note?: string };
  const x = body.extraction;
  if (!x?.vendor_name.value || !x.invoice_number.value) {
    return NextResponse.json(
      { error: "An approval needs at least a vendor and an invoice number." },
      { status: 400 },
    );
  }

  const total = parseMoney(x.total_amount.value);
  if (total === null) {
    return NextResponse.json({ error: "The total could not be read as an amount." }, { status: 400 });
  }

  const entry = addLedgerEntry({
    vendorName: x.vendor_name.value,
    invoiceNumber: x.invoice_number.value,
    totalMinor: total,
    currency: x.currency.value ?? "GBP",
    invoiceDate: x.invoice_date.value,
    bankAccountNumber: x.bank_account_number.value,
    bankSortCode: x.bank_sort_code.value,
    paidOn: new Date().toISOString().slice(0, 10),
    note: body.note ?? "Approved in this session",
  });

  return NextResponse.json({ entry, entries: listLedger() });
}
