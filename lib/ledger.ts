import type { LedgerEntry } from "./types";

/**
 * A stand-in for the council's payment history.
 *
 * KNOWN LIMIT: this is an in-memory store. On a serverless host it resets
 * whenever the function instance is recycled, and separate instances do not
 * share it. That is fine for a demo of the duplicate logic and wrong for
 * production — see README "Known limits". The interface below is deliberately
 * the small surface a real Postgres table would expose, so swapping it is a
 * one-file change.
 */

const SEED: LedgerEntry[] = [
  {
    id: "led-001",
    vendorName: "Northgate Facilities Services Ltd",
    invoiceNumber: "NFS-2026-0418",
    totalMinor: 468000,
    currency: "GBP",
    invoiceDate: "2026-10-02",
    bankAccountNumber: "41883027",
    bankSortCode: "20-45-77",
    paidOn: "2026-10-29",
    note: "Grounds maintenance, Q3",
  },
  {
    id: "led-002",
    vendorName: "Brightwell Print & Design",
    invoiceNumber: "BP-9921",
    totalMinor: 94260,
    currency: "GBP",
    invoiceDate: "2026-11-05",
    bankAccountNumber: "60114238",
    bankSortCode: "30-96-12",
    paidOn: "2026-11-27",
    note: "Electoral register leaflets",
  },
  {
    id: "led-003",
    vendorName: "Castlereagh Highways Ltd",
    invoiceNumber: "CH-2026-1187",
    totalMinor: 1254000,
    currency: "GBP",
    invoiceDate: "2026-09-18",
    bankAccountNumber: "77302518",
    bankSortCode: "40-22-09",
    paidOn: "2026-10-16",
    note: "Carriageway resurfacing, Phase 2",
  },
];

let entries: LedgerEntry[] = [...SEED];

export function listLedger(): LedgerEntry[] {
  return [...entries].sort((a, b) => b.paidOn.localeCompare(a.paidOn));
}

export function addLedgerEntry(entry: Omit<LedgerEntry, "id">): LedgerEntry {
  const created: LedgerEntry = { ...entry, id: `led-${Date.now().toString(36)}` };
  entries.push(created);
  return created;
}

export function resetLedger(): void {
  entries = [...SEED];
}

/** Normalise a vendor name so "Northgate Facilities Services Ltd." matches "NORTHGATE FACILITIES SERVICES LIMITED". */
export function normaliseVendor(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(limited|ltd|plc|llp|inc|co|company|services|group)\b/g, "")
    .replace(/[^a-z0-9]/g, "")
    .trim();
}

/** Normalise an invoice number so "INV 1234", "inv-1234" and "INV1234" match. */
export function normaliseInvoiceNumber(num: string): string {
  return num.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** Find the most recent prior payment to a vendor, for bank-detail comparison. */
export function findPriorPaymentToVendor(vendorName: string): LedgerEntry | null {
  const key = normaliseVendor(vendorName);
  if (!key) return null;
  const matches = entries
    .filter((e) => normaliseVendor(e.vendorName) === key)
    .sort((a, b) => b.paidOn.localeCompare(a.paidOn));
  return matches[0] ?? null;
}
