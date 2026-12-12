import { describe, expect, it } from "vitest";
import { runChecks } from "../lib/checks";
import { decideVerdict } from "../lib/verdict";
import { DEMO_EXTRACTIONS } from "../lib/demo";
import { parseMoney, formatMoney } from "../lib/money";
import { listLedger, normaliseVendor, normaliseInvoiceNumber } from "../lib/ledger";
import type { Extraction } from "../lib/types";

const TODAY = "2026-12-10";
const ledger = listLedger();

function analyse(key: string) {
  const extraction = DEMO_EXTRACTIONS[key];
  const checks = runChecks({ extraction, ledger, today: TODAY });
  return { checks, ...decideVerdict(checks) };
}

const ids = (checks: ReturnType<typeof runChecks>, sev: string) =>
  checks.filter((c) => c.severity === sev).map((c) => c.id);

describe("money parsing", () => {
  it("handles the separators invoices actually use", () => {
    expect(parseMoney("£1,234.50")).toBe(123450);
    expect(parseMoney("1.234,50")).toBe(123450); // continental
    expect(parseMoney("GBP 1 234.50")).toBe(123450);
    expect(parseMoney("1,50")).toBe(150);
    expect(parseMoney("1,500")).toBe(150000);
    expect(parseMoney("(915.00)")).toBe(-91500); // credit
    expect(parseMoney("-915.00")).toBe(-91500);
    expect(parseMoney("not a number")).toBeNull();
    expect(parseMoney(null)).toBeNull();
  });

  it("never loses a penny to floating point", () => {
    const sum = [parseMoney("0.10"), parseMoney("0.20")].reduce((a, b) => a! + b!, 0);
    expect(sum).toBe(30);
    expect(formatMoney(30)).toBe("£0.30");
  });
});

describe("vendor and invoice matching", () => {
  it("treats Ltd, Limited and punctuation as the same supplier", () => {
    expect(normaliseVendor("Northgate Facilities Services Ltd")).toBe(
      normaliseVendor("NORTHGATE FACILITIES SERVICES LIMITED."),
    );
  });
  it("treats INV-1234, INV 1234 and inv1234 as the same reference", () => {
    expect(normaliseInvoiceNumber("INV-1234")).toBe(normaliseInvoiceNumber("inv 1234"));
  });
});

describe("01 clean invoice", () => {
  it("approves when everything balances and nothing matches a prior payment", () => {
    const { verdict, checks } = analyse("01-clean-riverside-it");
    expect(verdict).toBe("approve");
    expect(ids(checks, "block")).toEqual([]);
    expect(ids(checks, "review")).toEqual([]);
  });
});

describe("02 invoice already paid", () => {
  it("blocks on an exact duplicate", () => {
    const { verdict, checks } = analyse("02-duplicate-northgate");
    expect(verdict).toBe("block");
    expect(ids(checks, "block")).toContain("duplicate_exact");
  });
});

describe("03 arithmetic that does not hold", () => {
  // This invoice has two digits transposed in the subtotal (1,142.60 -> 1,124.60),
  // and the VAT and total were then calculated FROM the wrong subtotal. So
  // subtotal + VAT == total holds perfectly. The only thing that catches the
  // error is adding up the line items, which is why that check exists at all.
  it("passes the total check, because the invoice is self-consistent below the error", () => {
    const { checks } = analyse("03-bad-arithmetic-meridian");
    expect(checks.find((c) => c.id === "total_arithmetic")?.severity).toBe("pass");
    expect(checks.find((c) => c.id === "vat_rate")?.severity).toBe("pass");
  });

  it("is caught by the line items not reaching the subtotal", () => {
    const { verdict, checks } = analyse("03-bad-arithmetic-meridian");
    expect(ids(checks, "review")).toContain("line_items_sum");
    expect(verdict).toBe("review");
  });

  // Deliberately review and not block: suppliers legitimately show unitemised
  // discounts and per-line VAT rounding, so blocking on every line/subtotal gap
  // would train clerks to click through warnings. A gap between subtotal + VAT
  // and the stated total has no benign explanation, so that one blocks.
  it("quantifies the gap for the clerk rather than just flagging it", () => {
    const { checks } = analyse("03-bad-arithmetic-meridian");
    expect(checks.find((c) => c.id === "line_items_sum")?.detail).toContain("£18.00");
  });
});

describe("04 ambiguous date", () => {
  it("asks for review rather than guessing between 4 May and 5 April", () => {
    const { verdict, checks } = analyse("04-ambiguous-date-harrow-lane");
    expect(verdict).toBe("review");
    expect(ids(checks, "review")).toContain("low_confidence");
    expect(ids(checks, "block")).toEqual([]);
  });
});

describe("04b the same invoice as a poor scan", () => {
  it("reaches the same values but with lower confidence", () => {
    const clean = DEMO_EXTRACTIONS["04-ambiguous-date-harrow-lane"];
    const scan = DEMO_EXTRACTIONS["04b-scanned-harrow-lane"];
    expect(scan.total_amount.value).toBe(clean.total_amount.value);
    expect(scan.invoice_number.value).toBe(clean.invoice_number.value);
    expect(scan.invoice_number.confidence).toBeLessThan(clean.invoice_number.confidence);
  });
  it("still refuses to auto-approve", () => {
    expect(analyse("04b-scanned-harrow-lane").verdict).toBe("review");
  });
});

describe("05 handwritten amendment and changed bank details", () => {
  it("blocks on the bank account not matching the one last paid", () => {
    const { verdict, checks } = analyse("05-handwritten-bank-change-brightwell");
    expect(verdict).toBe("block");
    expect(ids(checks, "block")).toContain("bank_details");
  });
  it("flags the handwriting separately", () => {
    const { checks } = analyse("05-handwritten-bank-change-brightwell");
    expect(ids(checks, "review")).toContain("handwriting");
  });
  it("notices the printed subtotal no longer matches the amended lines", () => {
    const { checks } = analyse("05-handwritten-bank-change-brightwell");
    expect(ids(checks, "review")).toContain("line_items_sum");
  });
});

describe("06 credit note in euros", () => {
  it("blocks because paying a credit note sends money the wrong way", () => {
    const { verdict, checks } = analyse("06-credit-note-eur-lindqvist");
    expect(verdict).toBe("block");
    expect(ids(checks, "block")).toContain("document_type");
  });
  it("flags the currency too", () => {
    expect(ids(analyse("06-credit-note-eur-lindqvist").checks, "review")).toContain("currency");
  });
});

describe("07 re-issued invoice with a new number", () => {
  it("blocks on amount and supplier matching a payment already made", () => {
    const { verdict, checks } = analyse("07-reissue-castlereagh");
    expect(verdict).toBe("block");
    expect(ids(checks, "block")).toContain("duplicate_similar");
  });
});

describe("the verdict is conservative", () => {
  it("one blocking check outranks any number of passes", () => {
    const { verdict } = decideVerdict([
      { id: "a", label: "A", severity: "pass", detail: "", fields: [] },
      { id: "b", label: "B", severity: "pass", detail: "", fields: [] },
      { id: "c", label: "C", severity: "block", detail: "bad", fields: [] },
    ]);
    expect(verdict).toBe("block");
  });

  it("a missing mandatory field cannot be approved", () => {
    const x = structuredClone(DEMO_EXTRACTIONS["01-clean-riverside-it"]) as Extraction;
    x.invoice_number = { value: null, confidence: 0.4, source_text: null };
    const checks = runChecks({ extraction: x, ledger, today: TODAY });
    expect(decideVerdict(checks).verdict).toBe("block");
  });

  it("a rounding difference of one penny is tolerated", () => {
    const x = structuredClone(DEMO_EXTRACTIONS["01-clean-riverside-it"]) as Extraction;
    x.total_amount = { ...x.total_amount, value: "4,662.01" };
    const checks = runChecks({ extraction: x, ledger, today: TODAY });
    expect(checks.find((c) => c.id === "total_arithmetic")?.severity).toBe("pass");
  });

  it("a difference of ten pounds is not", () => {
    const x = structuredClone(DEMO_EXTRACTIONS["01-clean-riverside-it"]) as Extraction;
    x.total_amount = { ...x.total_amount, value: "4,672.00" };
    const checks = runChecks({ extraction: x, ledger, today: TODAY });
    expect(checks.find((c) => c.id === "total_arithmetic")?.severity).toBe("block");
  });
});
