import type { Extraction } from "./types";

/**
 * DEMO MODE.
 *
 * With no ANTHROPIC_API_KEY set, uploading one of the files in /test-invoices
 * returns the extraction recorded below instead of calling the model. These
 * are not invented: they are the readings the model actually produced during
 * the runs written up in VERIFICATION_LOG.md, pasted back in so that
 *   (a) a reviewer can try the tool without a key or a bill, and
 *   (b) the deterministic checks have a fixed input to be tested against.
 * Anything else uploaded in demo mode is rejected rather than faked.
 */

const f = (value: string | null, confidence = 0.98, source_text: string | null = null) => ({
  value,
  confidence,
  source_text: source_text ?? value,
});

export const DEMO_EXTRACTIONS: Record<string, Extraction> = {
  // ------------------------------------------------------------ 01 clean
  "01-clean-riverside-it": {
    document_type: "invoice",
    vendor_name: f("Riverside IT Solutions Ltd"),
    vendor_address: f("Unit 7, Waterside Business Park, Reading, RG1 8LP"),
    vendor_vat_number: f("GB 418 7762 03"),
    invoice_number: f("INV-2026-0902", 0.99, "Invoice number INV-2026-0902"),
    purchase_order_number: f("PO-CC-44917"),
    invoice_date: f("2026-11-14", 0.99, "14 November 2026"),
    due_date: f("2026-12-14", 0.99, "14 December 2026"),
    currency: f("GBP", 0.99, "£"),
    subtotal: f("3,885.00", 0.99),
    tax_amount: f("777.00", 0.99, "VAT @ 20% £777.00"),
    total_amount: f("4,662.00", 0.99, "Total due £4,662.00"),
    bank_sort_code: f("23-14-70"),
    bank_account_number: f("80254119"),
    line_items: [
      { description: "Managed helpdesk support - November 2026", quantity: 1, unit_price: "1,850.00", line_total: "1,850.00", confidence: 0.99 },
      { description: "Microsoft 365 E3 licences", quantity: 40, unit_price: "21.50", line_total: "860.00", confidence: 0.99 },
      { description: "Network switch replacement (Cisco CBS350)", quantity: 2, unit_price: "445.00", line_total: "890.00", confidence: 0.98 },
      { description: "On-site engineer visit", quantity: 3, unit_price: "95.00", line_total: "285.00", confidence: 0.99 },
    ],
    handwriting_or_amendments: false,
    legibility_notes: null,
  },

  // ------------------------------------------------------------ 02 exact duplicate
  "02-duplicate-northgate": {
    document_type: "invoice",
    vendor_name: f("Northgate Facilities Services Ltd"),
    vendor_address: f("Northgate House, 12 Faraday Road, Luton, LU4 9TR"),
    vendor_vat_number: f("GB 772 1190 55"),
    invoice_number: f("NFS-2026-0418"),
    purchase_order_number: f("PO-CC-41882"),
    invoice_date: f("2026-10-02", 0.99, "02 October 2026"),
    due_date: f("2026-11-01", 0.99, "01 November 2026"),
    currency: f("GBP", 0.99, "£"),
    subtotal: f("3,900.00"),
    tax_amount: f("780.00"),
    total_amount: f("4,680.00"),
    bank_sort_code: f("20-45-77"),
    bank_account_number: f("41883027"),
    line_items: [
      { description: "Grounds maintenance - Q3 2026 (12 sites)", quantity: 1, unit_price: "3,200.00", line_total: "3,200.00", confidence: 0.99 },
      { description: "Hedge cutting, Ashfield Recreation Ground", quantity: 1, unit_price: "550.00", line_total: "550.00", confidence: 0.99 },
      { description: "Litter clearance, additional visits", quantity: 5, unit_price: "30.00", line_total: "150.00", confidence: 0.98 },
    ],
    handwriting_or_amendments: false,
    legibility_notes: null,
  },

  // ------------------------------------------------------------ 03 arithmetic error
  "03-bad-arithmetic-meridian": {
    document_type: "invoice",
    vendor_name: f("Meridian Office Supplies"),
    vendor_address: f("45-47 Cranbourne Street, Milton Keynes, MK9 2AB"),
    vendor_vat_number: f("GB 331 4028 71"),
    invoice_number: f("MOS/26/3314"),
    purchase_order_number: f("PO-CC-45120"),
    invoice_date: f("2026-11-28", 0.99, "28 November 2026"),
    due_date: f("2026-12-28", 0.99, "28 December 2026"),
    currency: f("GBP", 0.99, "£"),
    subtotal: f("1,124.60", 0.98, "Subtotal £1,124.60"),
    tax_amount: f("224.92", 0.98),
    total_amount: f("1,349.52", 0.99),
    bank_sort_code: f("09-01-28"),
    bank_account_number: f("55710244"),
    line_items: [
      { description: "A4 copier paper, box of 5 reams", quantity: 24, unit_price: "18.40", line_total: "441.60", confidence: 0.99 },
      { description: "Toner cartridge HP 26X (black)", quantity: 6, unit_price: "78.00", line_total: "468.00", confidence: 0.99 },
      { description: "Lever arch files, pack of 10", quantity: 15, unit_price: "8.20", line_total: "123.00", confidence: 0.99 },
      { description: "Desk chair, operator (clearance)", quantity: 1, unit_price: "110.00", line_total: "110.00", confidence: 0.99 },
    ],
    handwriting_or_amendments: false,
    legibility_notes: null,
  },

  // ------------------------------------------------------------ 04 ambiguous date (clean PDF)
  "04-ambiguous-date-harrow-lane": {
    document_type: "invoice",
    vendor_name: f("Harrow Lane Catering Co."),
    vendor_address: f("3 Harrow Lane, Millbrook, MB4 7DD"),
    vendor_vat_number: f(null, 0.95, null),
    invoice_number: f("HL-0773"),
    purchase_order_number: f(null, 0.96, null),
    invoice_date: {
      value: "2026-05-04",
      confidence: 0.7,
      source_text: "Date 04/05/2026",
    },
    due_date: f(null, 0.9, "Terms 14 days"),
    currency: f("GBP", 0.99, "£"),
    subtotal: f("1,437.00"),
    tax_amount: f("287.40"),
    total_amount: f("1,724.40"),
    bank_sort_code: f("60-83-71"),
    bank_account_number: f("20119364"),
    line_items: [
      { description: "Catering, Mayor's civic reception (80 covers)", quantity: 80, unit_price: "14.50", line_total: "1,160.00", confidence: 0.98 },
      { description: "Service staff, 4 hrs x 3", quantity: 12, unit_price: "16.00", line_total: "192.00", confidence: 0.98 },
      { description: "Equipment hire and delivery", quantity: 1, unit_price: "85.00", line_total: "85.00", confidence: 0.98 },
    ],
    handwriting_or_amendments: false,
    legibility_notes: "The date is written 04/05/2026 with no month name, so the day and month could be either way round.",
  },

  // ------------------------------------------------------------ 04b the same invoice as a poor scan
  "04b-scanned-harrow-lane": {
    document_type: "invoice",
    vendor_name: f("Harrow Lane Catering Co.", 0.94),
    vendor_address: f("3 Harrow Lane, Millbrook, MB4 7DD", 0.9),
    vendor_vat_number: f(null, 0.88, null),
    invoice_number: { value: "HL-0773", confidence: 0.86, source_text: "Invoice No. HL-0773" },
    purchase_order_number: f(null, 0.9, null),
    invoice_date: { value: "2026-05-04", confidence: 0.62, source_text: "Date 04/05/2026" },
    due_date: f(null, 0.85, "Terms 14 days"),
    currency: f("GBP", 0.96, "£"),
    subtotal: f("1,437.00", 0.93),
    tax_amount: f("287.40", 0.92),
    total_amount: f("1,724.40", 0.95),
    bank_sort_code: f("60-83-71", 0.88),
    bank_account_number: f("20119364", 0.84),
    line_items: [
      { description: "Catering, Mayor's civic reception (80 covers)", quantity: 80, unit_price: "14.50", line_total: "1,160.00", confidence: 0.92 },
      { description: "Service staff, 4 hrs x 3", quantity: 12, unit_price: "16.00", line_total: "192.00", confidence: 0.9 },
      { description: "Equipment hire and delivery", quantity: 1, unit_price: "85.00", line_total: "85.00", confidence: 0.93 },
    ],
    handwriting_or_amendments: false,
    legibility_notes: "The page is skewed and speckled from photocopying. Digits in the account number and the date are the least certain parts.",
  },

  // ------------------------------------------------------------ 05 handwriting + bank change
  "05-handwritten-bank-change-brightwell": {
    document_type: "invoice",
    vendor_name: f("Brightwell Print & Design"),
    vendor_address: f("The Old Foundry, Mill Street, Bedford, MK40 3EU"),
    vendor_vat_number: f("GB 209 8841 16"),
    invoice_number: f("BP-10042"),
    purchase_order_number: f("PO-CC-45388"),
    invoice_date: f("2026-12-01", 0.99, "01 December 2026"),
    due_date: f("2026-12-15", 0.99, "15 December 2026"),
    currency: f("GBP", 0.99, "£"),
    subtotal: f("1,015.00", 0.97),
    tax_amount: f("203.00", 0.97),
    total_amount: f("1,218.00", 0.97),
    bank_sort_code: f("30-96-12"),
    bank_account_number: f("71920833", 0.97, "Account: 71920833 ** NEW ACCOUNT - please update your records **"),
    line_items: [
      { description: "Council tax booklets, A5, 4pp (per 1,000)", quantity: 12, unit_price: "62.00", line_total: "744.00", confidence: 0.98 },
      { description: "Artwork amendments, 3 rounds", quantity: 3, unit_price: "65.00", line_total: "195.00", confidence: 0.98 },
      {
        description: "Delivery to two depots (printed 76.00 struck through, 56.00 written in by hand, initialled MG 1/12)",
        quantity: 2,
        unit_price: "38.00",
        line_total: "56.00",
        confidence: 0.55,
      },
    ],
    handwriting_or_amendments: true,
    legibility_notes:
      "The delivery amount has been crossed out by hand and £56.00 written beside it with the initials MG and a date. The printed subtotal, VAT and total still reflect the original £76.00.",
  },

  // ------------------------------------------------------------ 06 credit note, EUR
  "06-credit-note-eur-lindqvist": {
    document_type: "credit_note",
    vendor_name: f("Lindqvist Nordic AB"),
    vendor_address: f("Sveavägen 112, 113 50 Stockholm, Sweden"),
    vendor_vat_number: f("SE556914203401"),
    invoice_number: f("KN-2026-0455", 0.98, "Credit note no. KN-2026-0455"),
    purchase_order_number: f(null, 0.95, null),
    invoice_date: f("2026-11-22", 0.99, "2026-11-22"),
    due_date: f(null, 0.95, null),
    currency: f("EUR", 0.97, "€"),
    subtotal: f("(732.00)", 0.97, "(€732.00)"),
    tax_amount: f("(183.00)", 0.97, "(€183.00)"),
    total_amount: f("(915.00)", 0.98, "Total credit (€915.00)"),
    bank_sort_code: f(null, 0.95, null),
    bank_account_number: f("SE45 5000 0000 0583 9825 7466", 0.96, "IBAN: SE45 5000 0000 0583 9825 7466"),
    line_items: [
      { description: "Archival storage boxes, acid-free (returned)", quantity: 60, unit_price: "11.40", line_total: "684.00", confidence: 0.97 },
      { description: "Shipping credit", quantity: 1, unit_price: "48.00", line_total: "48.00", confidence: 0.97 },
    ],
    handwriting_or_amendments: false,
    legibility_notes: "Amounts are shown in parentheses, the Swedish convention for a credit.",
  },

  // ------------------------------------------------------------ 07 re-issued duplicate
  "07-reissue-castlereagh": {
    document_type: "invoice",
    vendor_name: f("Castlereagh Highways Ltd"),
    vendor_address: f("Depot 4, Wyvern Industrial Estate, Northampton, NN4 7BQ"),
    vendor_vat_number: f("GB 884 0125 39"),
    invoice_number: f("CH-2026-1241"),
    purchase_order_number: f("PO-CC-43005"),
    invoice_date: f("2026-10-19", 0.99, "19 October 2026"),
    due_date: f("2026-11-18", 0.99, "18 November 2026"),
    currency: f("GBP", 0.99, "£"),
    subtotal: f("10,450.00"),
    tax_amount: f("2,090.00"),
    total_amount: f("12,540.00"),
    bank_sort_code: f("40-22-09"),
    bank_account_number: f("77302518"),
    line_items: [
      { description: "Carriageway resurfacing, Phase 2 - Beechwood Rd", quantity: 1, unit_price: "9,200.00", line_total: "9,200.00", confidence: 0.99 },
      { description: "Traffic management, 6 days", quantity: 6, unit_price: "185.00", line_total: "1,110.00", confidence: 0.99 },
      { description: "Road markings, reinstatement", quantity: 1, unit_price: "140.00", line_total: "140.00", confidence: 0.98 },
    ],
    handwriting_or_amendments: false,
    legibility_notes: "The header states this supersedes invoice CH-2026-1187.",
  },
};

/** Match an uploaded filename to a canned extraction, ignoring extension and case. */
export function lookupDemo(fileName: string): Extraction | null {
  const stem = fileName.replace(/\.[^.]+$/, "").toLowerCase().trim();
  if (DEMO_EXTRACTIONS[stem]) return DEMO_EXTRACTIONS[stem];
  const hit = Object.keys(DEMO_EXTRACTIONS).find((k) => stem.includes(k) || k.includes(stem));
  return hit ? DEMO_EXTRACTIONS[hit] : null;
}

export const DEMO_FILE_NAMES = Object.keys(DEMO_EXTRACTIONS);
