/**
 * A stand-in for the Anthropic API, used to prove the live code path works
 * without spending money or needing a key. It asserts that the request we send
 * is well formed, then replies with a schema-valid extraction.
 *
 *   node scripts/mock-api.mjs            # terminal 1
 *   ANTHROPIC_API_KEY=test \
 *   ANTHROPIC_BASE_URL=http://127.0.0.1:4010 npm start   # terminal 2
 */
import { createServer } from "node:http";

const PORT = 4010;

const REPLY = {
  document_type: "invoice",
  vendor_name: { value: "Riverside IT Solutions Ltd", confidence: 0.99, source_text: "Riverside IT Solutions Ltd" },
  vendor_address: { value: "Unit 7, Waterside Business Park, Reading, RG1 8LP", confidence: 0.98, source_text: null },
  vendor_vat_number: { value: "GB 418 7762 03", confidence: 0.97, source_text: "VAT Reg No: GB 418 7762 03" },
  invoice_number: { value: "INV-2026-0902", confidence: 0.99, source_text: "Invoice number INV-2026-0902" },
  purchase_order_number: { value: "PO-CC-44917", confidence: 0.98, source_text: null },
  invoice_date: { value: "2026-11-14", confidence: 0.99, source_text: "14 November 2026" },
  due_date: { value: "2026-12-14", confidence: 0.99, source_text: "14 December 2026" },
  currency: { value: "GBP", confidence: 0.99, source_text: "£" },
  subtotal: { value: "3,885.00", confidence: 0.99, source_text: null },
  tax_amount: { value: "777.00", confidence: 0.99, source_text: null },
  total_amount: { value: "4,662.00", confidence: 0.99, source_text: "Total due £4,662.00" },
  bank_sort_code: { value: "23-14-70", confidence: 0.98, source_text: null },
  bank_account_number: { value: "80254119", confidence: 0.98, source_text: null },
  line_items: [
    { description: "Managed helpdesk support - November 2026", quantity: 1, unit_price: "1,850.00", line_total: "1,850.00", confidence: 0.99 },
    { description: "Microsoft 365 E3 licences", quantity: 40, unit_price: "21.50", line_total: "860.00", confidence: 0.99 },
    { description: "Network switch replacement (Cisco CBS350)", quantity: 2, unit_price: "445.00", line_total: "890.00", confidence: 0.98 },
    { description: "On-site engineer visit", quantity: 3, unit_price: "95.00", line_total: "285.00", confidence: 0.99 },
  ],
  handwriting_or_amendments: false,
  legibility_notes: null,
};

const checks = [];
function assert(name, condition) {
  checks.push({ name, ok: Boolean(condition) });
}

createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    const payload = JSON.parse(body || "{}");
    const isGemini = Boolean(payload.contents);

    if (isGemini) return handleGemini(req, res, payload);

    const content = payload.messages?.[0]?.content ?? [];
    const doc = content.find((b) => b.type === "document" || b.type === "image");

    checks.length = 0;
    assert("POST to /v1/messages", req.url?.startsWith("/v1/messages"));
    assert(
      "an auth header is sent",
      Boolean(req.headers["x-api-key"] || req.headers["authorization"]),
    );
    assert("model named", typeof payload.model === "string" && payload.model.length > 0);
    assert("system prompt sent", typeof payload.system === "string" && payload.system.length > 500);
    assert("document or image block present", Boolean(doc));
    assert("document sent as base64", doc?.source?.type === "base64");
    assert("base64 payload non-trivial", (doc?.source?.data?.length ?? 0) > 1000);
    assert("json_schema output format requested", payload.output_config?.format?.type === "json_schema");
    assert("schema names total_amount", Boolean(payload.output_config?.format?.schema?.properties?.total_amount));
    assert("schema marks fields required", Array.isArray(payload.output_config?.format?.schema?.required));
    assert("max_tokens set", typeof payload.max_tokens === "number");

    console.log(`\n  Request from the app (${doc?.type ?? "no document"}, model ${payload.model}):`);
    for (const c of checks) console.log(`   ${c.ok ? "PASS" : "FAIL"}  ${c.name}`);
    const failed = checks.filter((c) => !c.ok).length;
    console.log(failed ? `   ${failed} ASSERTION(S) FAILED` : "   all assertions passed");

    res.writeHead(200, { "content-type": "application/json" });
    res.end(
      JSON.stringify({
        id: "msg_mock",
        type: "message",
        role: "assistant",
        model: payload.model,
        content: [{ type: "text", text: JSON.stringify(REPLY) }],
        stop_reason: "end_turn",
        usage: { input_tokens: 2310, output_tokens: 640 },
      }),
    );
  });
}).listen(PORT, "127.0.0.1", () =>
  console.log(
    `mock model API on http://127.0.0.1:${PORT}\n` +
      `  Anthropic: ANTHROPIC_API_KEY=test ANTHROPIC_BASE_URL=http://127.0.0.1:${PORT} npm start\n` +
      `  Gemini:    GEMINI_API_KEY=test GEMINI_BASE_URL=http://127.0.0.1:${PORT}/v1beta/models npm start`,
  ),
);

function handleGemini(req, res, payload) {
  const parts = payload.contents?.[0]?.parts ?? [];
  const inline = parts.find((p) => p.inline_data);
  const schema = payload.generationConfig?.responseSchema;

  checks.length = 0;
  assert("api key header sent", Boolean(req.headers["x-goog-api-key"]));
  assert("model in the URL path", /models\/[\w.-]+:generateContent/.test(req.url ?? ""));
  assert("system_instruction sent", (payload.system_instruction?.parts?.[0]?.text?.length ?? 0) > 500);
  assert("document sent as inline_data", Boolean(inline));
  assert("mime type declared", Boolean(inline?.inline_data?.mime_type));
  assert("base64 payload non-trivial", (inline?.inline_data?.data?.length ?? 0) > 1000);
  assert("responseMimeType is json", payload.generationConfig?.responseMimeType === "application/json");
  assert("responseSchema present", Boolean(schema));
  assert("schema uses OpenAPI casing", schema?.type === "OBJECT");
  assert("no additionalProperties (Gemini rejects it)", !("additionalProperties" in (schema ?? {})));
  assert(
    "nullable used instead of union types",
    schema?.properties?.legibility_notes?.nullable === true &&
      schema?.properties?.legibility_notes?.type === "STRING",
  );
  assert("nested field objects converted", schema?.properties?.total_amount?.properties?.value?.nullable === true);
  assert("required list preserved", Array.isArray(schema?.required) && schema.required.includes("total_amount"));

  console.log(`\n  Gemini request (${inline?.inline_data?.mime_type}, ${req.url?.split("/").pop()}):`);
  for (const c of checks) console.log(`   ${c.ok ? "PASS" : "FAIL"}  ${c.name}`);
  const failed = checks.filter((c) => !c.ok).length;
  console.log(failed ? `   ${failed} ASSERTION(S) FAILED` : "   all assertions passed");

  res.writeHead(200, { "content-type": "application/json" });
  res.end(
    JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify(REPLY) }] }, finishReason: "STOP" }],
      usageMetadata: { promptTokenCount: 2290, candidatesTokenCount: 655 },
    }),
  );
}
