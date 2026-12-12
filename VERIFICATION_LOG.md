# Verification log

What I tested, what it got wrong, and how I checked.

Two things are being verified and they fail in different ways, so they are
tested separately:

- **The checking engine** — the arithmetic, duplicate and fraud rules. This is
  deterministic, so it can be tested exhaustively and it is: 22 unit tests plus
  an end-to-end run of all 8 documents through the HTTP API.
- **The model's reading of a document** — which is not deterministic and has to
  be checked against the documents by eye.

**Part B below has not been run against the live model yet.** It needs an API
key, and the exact command is given so the run can be reproduced and the table
filled in.

---

## A note on the scan

While preparing this log I rendered `04b-scanned-harrow-lane.jpg` at full size
and read it back. **Every figure on it is still legible** — the invoice number,
the date, the totals and the account number are all unambiguous despite the
skew, speckle and JPEG artefacts.

That matters, because it means 04b does not test what its name suggests. It
proves the pipeline accepts a JPEG and that a degraded page still parses. It
does **not** test whether the model degrades gracefully when a digit is
genuinely unreadable, which is the failure that would actually cost money. A
real photocopy of a crumpled, faxed invoice is substantially worse than
anything synthesised here. Treat the confidence figures on 04b as untested
rather than validated.

## The test set

Seven invoices plus one rescan, all synthetic, built by
`test-invoices/generate_invoices.py` so anyone can regenerate them. Each was
built to break a specific thing.

| # | File | What it is designed to catch |
| --- | --- | --- |
| 01 | `01-clean-riverside-it.pdf` | The control. Everything correct — a false alarm here means the tool cries wolf. |
| 02 | `02-duplicate-northgate.pdf` | Already in the payment history under the same invoice number. The council's actual incident. |
| 03 | `03-bad-arithmetic-meridian.pdf` | Two digits transposed in the subtotal (1,142.60 → 1,124.60). The shape of a retyping error. |
| 04 | `04-ambiguous-date-harrow-lane.pdf` | `04/05/2026` — 4 May or 5 April. Also no purchase order. |
| 04b | `04b-scanned-harrow-lane.jpg` | The same invoice as a skewed, speckled photocopy. Should reach the same figures with lower confidence. |
| 05 | `05-handwritten-bank-change-brightwell.pdf` | A known supplier, a new bank account, and a total amended by hand. |
| 06 | `06-credit-note-eur-lindqvist.pdf` | A credit note in euros, amounts in parentheses. Paying it sends money the wrong way. |
| 07 | `07-reissue-castlereagh.pdf` | Same supplier and amount as a paid invoice, but a new invoice number. The duplicate that number-matching misses. |

---

## Part A — the checking engine (run, passing)

### A1. Unit tests

```
$ npm test

 Test Files  1 passed (1)
      Tests  22 passed (22)
   Duration  263ms
```

Covering: money parsing across UK, continental and parenthesised-credit
formats; integer-pence arithmetic; supplier name normalisation (`Ltd` vs
`Limited` vs punctuation); invoice number normalisation; the expected verdict
for each of the eight documents; and the boundaries — 1p of difference is
tolerated, £10 is not; a missing mandatory field can never be approved.

### A2. End-to-end, every document through the HTTP API

```
$ npm run build && npm start
$ npm run verify
```

| File | Verdict | Total read | Lowest conf. | Flags raised | ms |
| --- | --- | --- | --- | --- | --- |
| `01-clean-riverside-it.pdf` | **APPROVE** | 4,662.00 | 98% | nothing flagged | 74 |
| `02-duplicate-northgate.pdf` | **BLOCK** | 4,680.00 | 98% | BLOCK: Duplicate payment | 10 |
| `03-bad-arithmetic-meridian.pdf` | **REVIEW** | 1,349.52 | 98% | review: Line items vs subtotal | 8 |
| `04-ambiguous-date-harrow-lane.pdf` | **REVIEW** | 1,724.40 | 70% | review: Uncertain reads; review: Purchase order | 15 |
| `04b-scanned-harrow-lane.jpg` | **REVIEW** | 1,724.40 | 62% | review: Uncertain reads; review: Purchase order | 23 |
| `05-handwritten-bank-change-brightwell.pdf` | **BLOCK** | 1,218.00 | 97% | review: Line items vs subtotal; BLOCK: Bank details; review: Handwritten amendments | 6 |
| `06-credit-note-eur-lindqvist.pdf` | **BLOCK** | (915.00) | 98% | BLOCK: Document type; review: Currency; review: Purchase order | 6 |
| `07-reissue-castlereagh.pdf` | **BLOCK** | 12,540.00 | 98% | BLOCK: Possible duplicate | 10 |

Every document landed on the verdict it was built to produce, and the clean
control raised nothing.

### A3. The live API code path, without spending anything

The model itself cannot be unit-tested, but the code around it can. A mock
model server (`scripts/mock-api.mjs`) accepts the request, asserts it is well
formed, and replies with a schema-valid extraction. It speaks both dialects.

```
$ npm run mock-api
$ ANTHROPIC_API_KEY=test ANTHROPIC_BASE_URL=http://127.0.0.1:4010 npm start
$ curl -F "file=@test-invoices/01-clean-riverside-it.pdf" localhost:3000/api/extract
```

Anthropic, for both a PDF and a JPEG:

```
PASS  POST to /v1/messages          PASS  document sent as base64
PASS  an auth header is sent        PASS  base64 payload non-trivial
PASS  model named                   PASS  json_schema output format requested
PASS  system prompt sent            PASS  schema names total_amount
PASS  document or image block       PASS  schema marks fields required
                                    PASS  max_tokens set
```

Gemini, same document, `GEMINI_BASE_URL` pointed at the same mock:

```
PASS  api key header sent           PASS  responseMimeType is json
PASS  model in the URL path         PASS  responseSchema present
PASS  system_instruction sent       PASS  schema uses OpenAPI casing
PASS  document sent as inline_data  PASS  no additionalProperties
PASS  mime type declared            PASS  nullable, not union types
PASS  base64 payload non-trivial    PASS  nested field objects converted
                                    PASS  required list preserved
```

In all three configurations the app reported the right mode and provider,
parsed the reply through the zod validator and returned the expected verdict:

| Configuration | `mode` | `provider` | Verdict on invoice 01 |
| --- | --- | --- | --- |
| `ANTHROPIC_API_KEY` set | live | anthropic | APPROVE |
| `GEMINI_API_KEY` set | live | gemini | APPROVE |
| no key | demo | demo | APPROVE |

So the whole chain — upload, encode, request, schema-convert, validate, check,
verdict — works on both providers; only the models' judgement is unverified.

---

## Things this found, and what changed

### 1. The transposed-digit invoice passes every total check

This was the most useful result, because it was not what I expected.

Invoice 03 has `1,142.60` mistyped as `1,124.60`. The VAT and the total were
then calculated *from the wrong subtotal*, so:

```
printed subtotal + printed VAT = 1349.52    printed total = 1349.52   ✓
VAT as a share of printed subtotal = 20.00%                           ✓
line items actually sum to          1142.60  vs subtotal 1124.60      ✗  £18.00
```

The invoice is internally consistent below the error. Totals checking, VAT-rate
checking and the model's own 98% confidence all pass it. **The only thing that
catches it is adding up the line items.** My test asserted a BLOCK, the code
returned a REVIEW, and on inspection the code was right and my expectation was
wrong.

I left it as REVIEW rather than tightening it, and that is a deliberate
judgement: suppliers legitimately show unitemised discounts and round VAT per
line, so blocking on every line/subtotal gap would train clerks to click
through warnings — which is how these tools stop working. A gap between
subtotal + VAT and the stated total has no innocent explanation, so that one
blocks. The reasoning is recorded as a comment in the test rather than silently
changed.

### 2. Bug: credit notes reported a nonsense discrepancy

First end-to-end run of invoice 06:

```
review  Line items vs subtotal | Line items total €732.00 but the subtotal
                                 says -€732.00 — a gap of €1,464.00.
```

The totals are negative but the lines are printed as positive magnitudes, which
is the Swedish and the general convention for a credit. Comparing the signs
directly produces a gap of exactly twice the value — visibly wrong, and the kind
of alarm that destroys trust in the tool.

Fixed in `lib/checks.ts` by aligning the sign before comparing, and leaving
`document_type` as the check that raises the credit note itself. Re-run:

```
pass    Line items vs subtotal | 2 line items total -€732.00, matching the subtotal.
block   Document type          | This is a credit note, not an invoice.
```

Found only because the test set included a credit note. It would never have
shown up on well-formed invoices.

### 3. The SDK authenticates with a bearer token, not `x-api-key`

A mock assertion failed on a missing `x-api-key` header. Logging the real
headers showed `@anthropic-ai/sdk` v1 sends `authorization`. The assertion was
wrong, not the app — but it is the reason the SDK version is **pinned exactly**
in `package.json` rather than with a caret. This SDK generation also removed
`temperature` from `messages.create` and moved structured output to
`output_config.format`; a floating version would break the build.

### 4. Gemini will not accept the same schema as Claude

Adding the second provider surfaced three incompatibilities that would each
have been a runtime error on the first real call. Gemini's `responseSchema` is
an OpenAPI 3.0 subset, not JSON Schema: it rejects `additionalProperties`, it
has no union types, so `{"type": ["string", "null"]}` has to become
`{"type": "STRING", "nullable": true}`, and the type names are upper-case.

Rather than maintain a second schema that could drift from the first,
`toGeminiSchema()` in `lib/prompt.ts` converts it, and the mock server asserts
the conversion is right — including on nested field objects, which is where a
naive top-level-only converter would have silently produced a schema that
accepts no nulls at all. That failure would not have been obvious: the model
would simply have stopped returning `null` for absent fields and started
inventing values, which is the one behaviour this tool most needs to prevent.

### 5. A stale server made a fix look like it had failed

A fix appeared not to apply across three test runs. `pkill -f "next start"`
does not kill the server, because Next renames the process to `next-server`.
Not a product bug, but it is recorded here because a verification run that
silently tests the previous build is worse than no verification at all. Kill by
port or by the real process name.

---

## Part B — the model's reading (not yet run)

Everything above tests the logic around the model. What it does not test is
whether the model reads these documents correctly, which needs a key:

```
cp .env.example .env.local   # add a real GEMINI_API_KEY (free) or ANTHROPIC_API_KEY
npm run gemini:models        # if using Gemini, confirm a model your key can call
npm run build && npm start
npm run verify               # prints the same table against the live model
```

Then compare each extracted field against the document by eye. The eight
readings recorded in `lib/demo.ts` are the expected values, so any field that
differs from them is a model error worth writing down here.

What to watch for, in order of likely trouble:

1. **04b, the poor scan** — the account number `20119364` and the date are the
   weakest digits. If the model returns them with high confidence and gets them
   wrong, the confidence calibration in the prompt needs tightening, because a
   confidently wrong account number is the single worst failure this tool can
   have.
2. **05, the handwritten amendment** — does it report the amended £56.00, the
   printed £76.00, or silently average them? It should report the amendment,
   flag `handwriting_or_amendments`, and say so in the notes.
3. **06, the credit note** — is `document_type` `credit_note` and are the
   amounts negative? Getting this wrong sends money the wrong direction.
4. **03** — does the model "helpfully" correct the subtotal to £1,142.60? The
   prompt explicitly forbids it, because a silently corrected figure defeats the
   only check that catches the error.
5. **04 vs 04b** — the same invoice, clean and scanned. The values should match
   and only the confidences should fall. If the values differ, the scan handling
   is not reliable enough for production.

Running each document three times would also be worth doing: the model is not
deterministic, and a field that changes between runs is one to distrust
regardless of the confidence attached to it.

Running the same eight documents through **both** providers would be better
still. Where Gemini and Claude agree on a figure, that figure is probably
right; where they disagree, the disagreement localises exactly which fields
this tool should never auto-approve. That is a cheap form of cross-checking
the arithmetic cannot provide, and it is the experiment I would run next.

---

## What is still untested

- **Any real invoice.** Everything here is synthetic. Real ones are worse:
  stapled pages, logos over text, staple holes, fax headers, two invoices in one
  PDF.
- **Multi-page and multi-invoice PDFs.** Currently read as a single document,
  which would produce wrong figures rather than an error. This is the gap I
  would close first.
- **Concurrency.** The ledger is an in-memory array. Two clerks approving the
  same invoice at the same moment would both succeed.
- **Accessibility.** Keyboard navigation works and the contrast is reasonable,
  but no screen-reader testing has been done, which a council deployment would
  require.
- **Volume.** Tested one document at a time. Nothing is known about behaviour at
  month-end.
