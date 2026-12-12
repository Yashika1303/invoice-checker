import type { CheckResult, Extraction, LedgerEntry } from "./types";
import { formatMoney, multiplyQty, parseMoney } from "./money";
import { normaliseInvoiceNumber, normaliseVendor } from "./ledger";

/**
 * Deterministic checks.
 *
 * Design principle: the model's own confidence score is an opinion, not
 * evidence. A model can be 0.98 confident about a total it misread. So every
 * number that CAN be checked by arithmetic IS checked by arithmetic, and the
 * verdict leans on those checks rather than on self-reported confidence.
 */

/** Rounding tolerance, in pence. Suppliers routinely round VAT per line. */
export const TOLERANCE_MINOR = 2;

/** Below this, a field is surfaced for human confirmation. */
export const CONFIDENCE_THRESHOLD = 0.9;

/** UK VAT rates in force. Anything else is unusual enough to flag. */
const PLAUSIBLE_VAT_RATES = [0, 5, 20];

/** Invoices older than this are likely a re-submission of something settled. */
const STALE_INVOICE_DAYS = 365;

/** Window in which a same-vendor, same-amount invoice looks like a re-issue. */
const FUZZY_DUPLICATE_WINDOW_DAYS = 60;

export const MANDATORY_FIELDS = [
  "vendor_name",
  "invoice_number",
  "invoice_date",
  "total_amount",
] as const;

function daysBetween(a: string, b: string): number {
  const ms = Date.parse(b) - Date.parse(a);
  return Math.round(ms / 86_400_000);
}

function isValidIsoDate(s: string | null): s is string {
  return !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
}

export interface CheckContext {
  extraction: Extraction;
  ledger: LedgerEntry[];
  /** Injected so tests are not time-dependent. */
  today?: string;
}

export function runChecks({ extraction: x, ledger, today }: CheckContext): CheckResult[] {
  const now = today ?? new Date().toISOString().slice(0, 10);
  const results: CheckResult[] = [];
  const currency = x.currency.value ?? "GBP";

  // ---------------------------------------------------------------- 1. Is it even an invoice?
  if (x.document_type !== "invoice") {
    results.push({
      id: "document_type",
      label: "Document type",
      severity: x.document_type === "credit_note" ? "block" : "review",
      detail:
        x.document_type === "credit_note"
          ? "This is a credit note, not an invoice. Paying it would send money the wrong way."
          : `This looks like a ${x.document_type.replace("_", " ")}, not an invoice. Confirm before processing.`,
      fields: [],
    });
  } else {
    results.push({
      id: "document_type",
      label: "Document type",
      severity: "pass",
      detail: "Identified as an invoice.",
      fields: [],
    });
  }

  // ---------------------------------------------------------------- 2. Mandatory fields present
  const missing = MANDATORY_FIELDS.filter((f) => !x[f].value);
  results.push({
    id: "mandatory_fields",
    label: "Required fields",
    severity: missing.length ? "block" : "pass",
    detail: missing.length
      ? `Missing: ${missing.map((f) => f.replace(/_/g, " ")).join(", ")}. Cannot raise a payment without these.`
      : "Vendor, invoice number, date and total are all present.",
    fields: missing as unknown as string[],
  });

  // ---------------------------------------------------------------- 3. Line items add up to the subtotal
  const subtotal = parseMoney(x.subtotal.value);
  const tax = parseMoney(x.tax_amount.value);
  const total = parseMoney(x.total_amount.value);

  const lineTotals = x.line_items.map((li) => {
    const stated = parseMoney(li.line_total);
    if (stated !== null) return stated;
    const unit = parseMoney(li.unit_price);
    if (unit !== null && li.quantity !== null) return multiplyQty(unit, li.quantity);
    return null;
  });
  const allLinesReadable = lineTotals.length > 0 && lineTotals.every((t) => t !== null);
  let lineSum = allLinesReadable ? (lineTotals as number[]).reduce((a, b) => a + b, 0) : null;

  // On a credit note the totals are negative but the lines are usually printed
  // as positive magnitudes ("Shipping credit  €48.00" under a total of
  // "(€915.00)"). Comparing those signs directly produces a meaningless gap of
  // twice the value, so align the sign before comparing and let the
  // document_type check be the thing that raises the credit note itself.
  if (lineSum !== null && subtotal !== null && subtotal < 0 && lineSum > 0) {
    lineSum = -lineSum;
  }

  if (lineSum !== null && subtotal !== null) {
    const diff = Math.abs(lineSum - subtotal);
    results.push({
      id: "line_items_sum",
      label: "Line items vs subtotal",
      severity: diff <= TOLERANCE_MINOR ? "pass" : "review",
      detail:
        diff <= TOLERANCE_MINOR
          ? `${x.line_items.length} line items total ${formatMoney(lineSum, currency)}, matching the subtotal.`
          : `Line items total ${formatMoney(lineSum, currency)} but the subtotal says ${formatMoney(subtotal, currency)} — a gap of ${formatMoney(diff, currency)}.`,
      fields: diff <= TOLERANCE_MINOR ? [] : ["subtotal", "line_items"],
    });
  } else {
    results.push({
      id: "line_items_sum",
      label: "Line items vs subtotal",
      severity: "review",
      detail: !x.line_items.length
        ? "No line items were read, so the subtotal cannot be checked against them."
        : "Some line amounts could not be read, so the subtotal cannot be checked against them.",
      fields: ["line_items"],
    });
  }

  // ---------------------------------------------------------------- 4. Subtotal + tax = total
  if (subtotal !== null && total !== null) {
    const expected = subtotal + (tax ?? 0);
    const diff = Math.abs(expected - total);
    results.push({
      id: "total_arithmetic",
      label: "Subtotal + VAT vs total",
      severity: diff <= TOLERANCE_MINOR ? "pass" : "block",
      detail:
        diff <= TOLERANCE_MINOR
          ? `${formatMoney(subtotal, currency)} + ${formatMoney(tax ?? 0, currency)} = ${formatMoney(total, currency)}.`
          : `${formatMoney(subtotal, currency)} + ${formatMoney(tax ?? 0, currency)} should be ${formatMoney(expected, currency)}, but the invoice total says ${formatMoney(total, currency)}. Out by ${formatMoney(diff, currency)}.`,
      fields: diff <= TOLERANCE_MINOR ? [] : ["subtotal", "tax_amount", "total_amount"],
    });
  } else {
    results.push({
      id: "total_arithmetic",
      label: "Subtotal + VAT vs total",
      severity: "review",
      detail: "Subtotal or total could not be read as a number, so the arithmetic cannot be verified.",
      fields: ["subtotal", "total_amount"],
    });
  }

  // ---------------------------------------------------------------- 5. VAT rate plausible
  if (subtotal !== null && tax !== null && subtotal > 0) {
    const rate = (tax / subtotal) * 100;
    const nearest = PLAUSIBLE_VAT_RATES.reduce((best, r) =>
      Math.abs(r - rate) < Math.abs(best - rate) ? r : best,
    );
    const ok = Math.abs(nearest - rate) < 0.6;
    results.push({
      id: "vat_rate",
      label: "VAT rate",
      severity: ok ? "pass" : "review",
      detail: ok
        ? `VAT works out at ${rate.toFixed(1)}%, consistent with the ${nearest}% rate.`
        : `VAT works out at ${rate.toFixed(1)}%, which is not a standard UK rate (0%, 5% or 20%). Check whether some lines are zero-rated.`,
      fields: ok ? [] : ["tax_amount"],
    });
  }

  // ---------------------------------------------------------------- 6. Dates
  const invDate = x.invoice_date.value;
  const dueDate = x.due_date.value;

  if (isValidIsoDate(invDate)) {
    const age = daysBetween(invDate, now);
    if (age < 0) {
      results.push({
        id: "date_future",
        label: "Invoice date",
        severity: "review",
        detail: `The invoice is dated ${invDate}, which is in the future. Likely a typo or a misread year.`,
        fields: ["invoice_date"],
      });
    } else if (age > STALE_INVOICE_DAYS) {
      results.push({
        id: "date_stale",
        label: "Invoice date",
        severity: "review",
        detail: `The invoice is ${age} days old. Confirm it has not already been settled outside this system.`,
        fields: ["invoice_date"],
      });
    } else {
      results.push({
        id: "date_sane",
        label: "Invoice date",
        severity: "pass",
        detail: `Dated ${invDate}, ${age} days ago.`,
        fields: [],
      });
    }

    if (isValidIsoDate(dueDate) && daysBetween(invDate, dueDate) < 0) {
      results.push({
        id: "date_order",
        label: "Due date",
        severity: "review",
        detail: `The due date (${dueDate}) is before the invoice date (${invDate}).`,
        fields: ["due_date", "invoice_date"],
      });
    }
  } else if (invDate) {
    results.push({
      id: "date_format",
      label: "Invoice date",
      severity: "review",
      detail: `"${invDate}" is not an unambiguous date. UK and US formats disagree about 03/04/2026 — confirm against the document.`,
      fields: ["invoice_date"],
    });
  }

  // ---------------------------------------------------------------- 7. Currency
  if (currency !== "GBP") {
    results.push({
      id: "currency",
      label: "Currency",
      severity: "review",
      detail: `Invoiced in ${currency}, not GBP. Needs the treasury rate applied before payment.`,
      fields: ["currency", "total_amount"],
    });
  }

  // ---------------------------------------------------------------- 8. Duplicate payment (the expensive one)
  const vendor = x.vendor_name.value;
  const invNum = x.invoice_number.value;

  let duplicateFound = false;

  if (vendor && invNum) {
    const exact = ledger.find(
      (e) =>
        normaliseVendor(e.vendorName) === normaliseVendor(vendor) &&
        normaliseInvoiceNumber(e.invoiceNumber) === normaliseInvoiceNumber(invNum),
    );
    if (exact) {
      duplicateFound = true;
      results.push({
        id: "duplicate_exact",
        label: "Duplicate payment",
        severity: "block",
        detail: `Invoice ${exact.invoiceNumber} from ${exact.vendorName} was already paid on ${exact.paidOn} for ${formatMoney(exact.totalMinor, exact.currency)}. Paying again would be a double payment.`,
        fields: ["invoice_number", "vendor_name"],
      });
    }
  }

  // Re-issued invoice: new number, same vendor, same amount, close in time.
  if (!duplicateFound && vendor && total !== null) {
    const near = ledger.find((e) => {
      if (normaliseVendor(e.vendorName) !== normaliseVendor(vendor)) return false;
      if (Math.abs(e.totalMinor - total) > TOLERANCE_MINOR) return false;
      if (!isValidIsoDate(invDate) || !e.invoiceDate) return true;
      return Math.abs(daysBetween(e.invoiceDate, invDate)) <= FUZZY_DUPLICATE_WINDOW_DAYS;
    });
    if (near) {
      duplicateFound = true;
      results.push({
        id: "duplicate_similar",
        label: "Possible duplicate",
        severity: "block",
        detail: `A payment of the same amount (${formatMoney(near.totalMinor, near.currency)}) was made to ${near.vendorName} on ${near.paidOn} against invoice ${near.invoiceNumber}. The invoice number differs, so this may be a re-issue of work already paid for.`,
        fields: ["total_amount", "vendor_name", "invoice_number"],
      });
    }
  }

  if (!duplicateFound) {
    results.push({
      id: "duplicate_check",
      label: "Duplicate payment",
      severity: "pass",
      detail: `No matching payment found in ${ledger.length} prior records.`,
      fields: [],
    });
  }

  // ---------------------------------------------------------------- 9. Bank details changed (invoice redirection fraud)
  if (vendor) {
    const prior = ledger.find((e) => normaliseVendor(e.vendorName) === normaliseVendor(vendor));
    const newAcct = x.bank_account_number.value?.replace(/\D/g, "") ?? null;
    const newSort = x.bank_sort_code.value?.replace(/\D/g, "") ?? null;
    if (prior && newAcct && prior.bankAccountNumber) {
      const priorAcct = prior.bankAccountNumber.replace(/\D/g, "");
      const priorSort = prior.bankSortCode?.replace(/\D/g, "") ?? null;
      const changed = newAcct !== priorAcct || (newSort && priorSort && newSort !== priorSort);
      results.push({
        id: "bank_details",
        label: "Bank details",
        severity: changed ? "block" : "pass",
        detail: changed
          ? `The bank account on this invoice does not match the account last used to pay ${prior.vendorName} (paid ${prior.paidOn}). Changed bank details are the most common form of invoice redirection fraud. Verify by phoning the supplier on a number you already hold — never a number printed on this invoice.`
          : "Bank details match the account previously used for this supplier.",
        fields: changed ? ["bank_account_number", "bank_sort_code"] : [],
      });
    }
  }

  // ---------------------------------------------------------------- 10. Handwriting / amendments
  if (x.handwriting_or_amendments) {
    results.push({
      id: "handwriting",
      label: "Handwritten amendments",
      severity: "review",
      detail:
        "The document contains handwriting or visible alterations. A machine reading of an amended figure is not reliable evidence of what was agreed.",
      fields: [],
    });
  }

  // ---------------------------------------------------------------- 11. Low confidence on anything that matters
  const lowFields = MANDATORY_FIELDS.filter(
    (f) => x[f].value !== null && x[f].confidence < CONFIDENCE_THRESHOLD,
  );
  if (lowFields.length) {
    results.push({
      id: "low_confidence",
      label: "Uncertain reads",
      severity: "review",
      detail: `The model was unsure about: ${lowFields
        .map((f) => `${f.replace(/_/g, " ")} (${Math.round(x[f].confidence * 100)}%)`)
        .join(", ")}. Confirm against the document.`,
      fields: lowFields as unknown as string[],
    });
  }

  // ---------------------------------------------------------------- 12. Purchase order present
  if (!x.purchase_order_number.value) {
    results.push({
      id: "po_missing",
      label: "Purchase order",
      severity: "review",
      detail:
        "No purchase order number found. Assumed the council requires a PO to match before payment — see Questions & Assumptions.",
      fields: ["purchase_order_number"],
    });
  }

  return results;
}
