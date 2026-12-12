import { z } from "zod";

/**
 * What the model is asked to return. Everything is nullable on purpose:
 * a missing field must come back as null, never as a guess. Each field
 * carries the model's own confidence AND the literal text it read, so a
 * clerk can see what it was looking at.
 */

export const ExtractedFieldSchema = z.object({
  value: z.string().nullable().describe("The value as read, or null if not present"),
  confidence: z.number().min(0).max(1).describe("0-1. Below 0.9 means a human should look."),
  source_text: z.string().nullable().describe("The exact text on the page this came from"),
});
export type ExtractedField = z.infer<typeof ExtractedFieldSchema>;

export const LineItemSchema = z.object({
  description: z.string(),
  quantity: z.number().nullable(),
  unit_price: z.string().nullable(),
  line_total: z.string().nullable(),
  confidence: z.number().min(0).max(1),
});
export type LineItem = z.infer<typeof LineItemSchema>;

export const ExtractionSchema = z.object({
  document_type: z
    .enum(["invoice", "credit_note", "statement", "purchase_order", "receipt", "other"])
    .describe("What this document actually is. Not every upload is an invoice."),
  vendor_name: ExtractedFieldSchema,
  vendor_address: ExtractedFieldSchema,
  vendor_vat_number: ExtractedFieldSchema,
  invoice_number: ExtractedFieldSchema,
  purchase_order_number: ExtractedFieldSchema,
  invoice_date: ExtractedFieldSchema.describe("ISO yyyy-mm-dd. See date policy in README."),
  due_date: ExtractedFieldSchema,
  currency: ExtractedFieldSchema.describe("ISO 4217 code, e.g. GBP"),
  subtotal: ExtractedFieldSchema,
  tax_amount: ExtractedFieldSchema,
  total_amount: ExtractedFieldSchema,
  bank_sort_code: ExtractedFieldSchema,
  bank_account_number: ExtractedFieldSchema,
  line_items: z.array(LineItemSchema),
  handwriting_or_amendments: z
    .boolean()
    .describe("True if any part of the document is handwritten or visibly altered"),
  legibility_notes: z.string().nullable().describe("Anything that made this hard to read"),
});
export type Extraction = z.infer<typeof ExtractionSchema>;

/** The outcome of one deterministic check run over an extraction. */
export type CheckSeverity = "pass" | "review" | "block";

export interface CheckResult {
  id: string;
  label: string;
  severity: CheckSeverity;
  detail: string;
  /** Field keys this check implicates, so the UI can highlight them. */
  fields: string[];
}

export type Verdict = "approve" | "review" | "block";

export interface AnalysedInvoice {
  id: string;
  fileName: string;
  extraction: Extraction;
  checks: CheckResult[];
  verdict: Verdict;
  verdictReason: string;
  /** Lowest confidence across the mandatory fields. */
  lowestConfidence: number;
  extractedAt: string;
  mode: "live" | "demo";
  /** Which model read it, so the clerk and the log know what produced the figures. */
  provider: "anthropic" | "gemini" | "demo";
}

/** A payment the council has already made. Used for duplicate detection. */
export interface LedgerEntry {
  id: string;
  vendorName: string;
  invoiceNumber: string;
  totalMinor: number;
  currency: string;
  invoiceDate: string | null;
  bankAccountNumber: string | null;
  bankSortCode: string | null;
  paidOn: string;
  note?: string;
}
