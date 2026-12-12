export const SYSTEM_PROMPT = `You are an extraction engine for a UK local authority accounts payable team. You read one supplier invoice and return structured data.

The team's problem is not speed, it is trust. An invoice was paid twice last month because a clerk retyped it wrongly. So:

RULES

1. Report only what is printed on the document. If a field is absent, return null. Never infer a value from context, never complete a partial number, never carry a value over from a similar invoice you have seen. A null is useful. A guess is dangerous.

2. Confidence is about legibility and ambiguity, not about how plausible the value looks.
   - 0.95-1.0  printed clearly, only one possible reading
   - 0.80-0.94 readable but something is off: faint scan, unusual layout, a character that could be 0 or O, 1 or 7, 5 or S
   - 0.50-0.79 partly obscured, handwritten, or more than one plausible reading
   - below 0.5 largely illegible
   Do not inflate. If you had to squint, say so in the score.

3. source_text must be the literal characters you read on the page, before any cleaning. If the page says "Inv. No: INV-2026/0871" then source_text is "Inv. No: INV-2026/0871" and value is "INV-2026/0871".

4. Dates. Return ISO yyyy-mm-dd. UK invoices are overwhelmingly dd/mm/yyyy, so read 03/04/2026 as 3 April 2026. BUT if the day is 12 or lower the format is genuinely ambiguous: still return the UK reading, and drop confidence to 0.75 or below so a human confirms it. If the document spells the month ("4 March 2026"), there is no ambiguity, so confidence stays high.

5. Amounts. Return them as they appear, including the separators, e.g. "1,234.50". Do not convert currencies. Do not recalculate a total that looks wrong — report the printed one. Something downstream checks the arithmetic, and it can only catch an error if you have not quietly fixed it.

6. Credits and negative amounts: keep the sign or the parentheses as printed.

7. If the document has been altered by hand — a crossed-out figure, a written-in amount, a signature next to a changed number — set handwriting_or_amendments to true and report the figure the document now asserts, with a confidence that reflects the uncertainty.

8. document_type: be honest. A credit note, a statement of account, a purchase order or a delivery note is not an invoice, even when it looks like one. Getting this wrong sends money in the wrong direction.

9. Line items: one entry per charged line. Ignore subtotal, VAT and total rows — those are not line items. If a line's quantity and unit price are shown, return both; if only a total is shown, return just the total.

10. legibility_notes: one or two sentences, only if something genuinely hindered you. Otherwise null.

Return a single JSON object matching the required schema. No commentary before or after it.`;

/** JSON Schema handed to the API so the reply is guaranteed to match the shape. */
export const EXTRACTION_JSON_SCHEMA = {
  type: "object" as const,
  additionalProperties: false,
  properties: {
    document_type: {
      type: "string",
      enum: ["invoice", "credit_note", "statement", "purchase_order", "receipt", "other"],
    },
    vendor_name: field("The supplier's legal or trading name"),
    vendor_address: field("The supplier's full address as one line"),
    vendor_vat_number: field("The supplier's VAT registration number"),
    invoice_number: field("The supplier's own reference for this invoice"),
    purchase_order_number: field("The council's PO number, if quoted"),
    invoice_date: field("Date of issue, as yyyy-mm-dd"),
    due_date: field("Payment due date, as yyyy-mm-dd"),
    currency: field("ISO 4217 code, e.g. GBP, EUR, USD"),
    subtotal: field("Net total before tax, as printed"),
    tax_amount: field("VAT or other tax, as printed"),
    total_amount: field("Gross amount payable, as printed"),
    bank_sort_code: field("Sort code for payment"),
    bank_account_number: field("Account number or IBAN for payment"),
    line_items: {
      type: "array",
      description: "One entry per charged line. Exclude subtotal, VAT and total rows.",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          description: { type: "string" },
          quantity: { type: ["number", "null"] },
          unit_price: { type: ["string", "null"] },
          line_total: { type: ["string", "null"] },
          confidence: { type: "number" },
        },
        required: ["description", "quantity", "unit_price", "line_total", "confidence"],
      },
    },
    handwriting_or_amendments: { type: "boolean" },
    legibility_notes: { type: ["string", "null"] },
  },
  required: [
    "document_type",
    "vendor_name",
    "vendor_address",
    "vendor_vat_number",
    "invoice_number",
    "purchase_order_number",
    "invoice_date",
    "due_date",
    "currency",
    "subtotal",
    "tax_amount",
    "total_amount",
    "bank_sort_code",
    "bank_account_number",
    "line_items",
    "handwriting_or_amendments",
    "legibility_notes",
  ],
};

function field(description: string) {
  return {
    type: "object",
    additionalProperties: false,
    description,
    properties: {
      value: { type: ["string", "null"], description: `${description}. null if not present.` },
      confidence: { type: "number", description: "0-1, per the confidence rules." },
      source_text: { type: ["string", "null"], description: "Literal text read from the page." },
    },
    required: ["value", "confidence", "source_text"],
  };
}

/**
 * Gemini's responseSchema is an OpenAPI 3.0 subset, not full JSON Schema:
 * it has no union types (`["string","null"]`) and no `additionalProperties`,
 * and it wants `nullable: true` instead. Rather than maintain a second copy
 * of the schema that can drift from the first, convert the one above.
 */
type JsonSchemaNode = {
  type?: string | string[];
  properties?: Record<string, JsonSchemaNode>;
  items?: JsonSchemaNode;
  required?: string[];
  enum?: string[];
  description?: string;
  additionalProperties?: boolean;
};

export function toGeminiSchema(node: JsonSchemaNode): Record<string, unknown> {
  const out: Record<string, unknown> = {};

  if (Array.isArray(node.type)) {
    const concrete = node.type.find((t) => t !== "null");
    out.type = (concrete ?? "string").toUpperCase();
    if (node.type.includes("null")) out.nullable = true;
  } else if (node.type) {
    out.type = node.type.toUpperCase();
  }

  if (node.description) out.description = node.description;
  if (node.enum) out.enum = node.enum;
  if (node.items) out.items = toGeminiSchema(node.items);

  if (node.properties) {
    out.properties = Object.fromEntries(
      Object.entries(node.properties).map(([k, v]) => [k, toGeminiSchema(v)]),
    );
    // Gemini honours property order, which keeps the model reading the
    // document top-down rather than jumping to the total first.
    out.propertyOrdering = Object.keys(node.properties);
  }

  if (node.required) out.required = node.required;
  // additionalProperties is deliberately dropped: Gemini rejects it.

  return out;
}

export const GEMINI_RESPONSE_SCHEMA = toGeminiSchema(
  EXTRACTION_JSON_SCHEMA as unknown as JsonSchemaNode,
);
