# Invoice Check

A tool for a council accounts team: upload a supplier invoice, see the extracted
fields, and know what is safe to approve.

Built for the "invoice that almost got paid" brief. The council's problem was
not speed — it was that a clerk retyped an invoice, a mistake slipped through,
and one invoice got paid twice. So the point of this tool is not to extract
fields quickly. It is to be clear about **which figures can be trusted and which
cannot**, and to make a double payment hard to commit.

---

## The idea in one paragraph

A language model reads the document and returns every field with a confidence
score. That alone is not trustworthy: a model can be 98% confident about a total
it misread. So every number that *can* be checked by arithmetic **is** checked by
arithmetic, in code, against the ledger of payments already made — and the
verdict leans on those checks rather than on the model's opinion of itself. The
clerk sees the document and the figures side by side, every field is editable,
and the tool never pays anything. It narrows what a person has to look at.

---

## What it does

Each upload produces one of three outcomes:

| | | |
| --- | --- | --- |
| **Safe to approve** | every field read clearly, arithmetic balances, no duplicate | approve enabled |
| **Needs a human look** | readable, but something could not be confirmed automatically | approve enabled, reasons listed |
| **Do not pay yet** | something would cost money if it went through as read | **approve disabled** |

Twelve checks run on every document:

**Arithmetic** — line items against the subtotal; subtotal + VAT against the
stated total; whether the implied VAT rate is a real UK rate. All money is
handled as integer pence, never floating point.

**Duplicates** — the same supplier and invoice number already paid (name
matching ignores `Ltd` vs `Limited` and punctuation); and the same supplier and
amount within 60 days under a *different* number, which is the re-issue case
that invoice-number matching misses entirely.

**Fraud** — if a known supplier's bank account differs from the one last used to
pay them, the invoice is blocked. Invoice redirection is how councils lose large
sums, and no amount of arithmetic checking catches it.

**Document sanity** — is it actually an invoice (a credit note is blocked, since
paying one sends money the wrong way); are the mandatory fields present; is the
date real, not in the future and not a year old; is it in GBP; has it been
amended by hand; is there a purchase order.

**Confidence** — any mandatory field the model read below 90% is surfaced for
confirmation, with the literal text it read from the page shown underneath.

---

## Running it

You need Node 18.17 or newer. Check with `node -v`.

```bash
git clone <your-repo-url>
cd invoice-checker
npm install
npm run dev
```

Open <http://localhost:3000>. It runs straight away with **no API key** — see
demo mode below.

### Reading real documents

Either provider works; the checks, the verdict and the interface are identical
whichever you pick.

**Google Gemini — free, no card.** Get a key at
[aistudio.google.com](https://aistudio.google.com) → *Get API key*. Free-tier
limits are a few requests a minute, which is ample here.

```bash
cp .env.example .env.local
# put your key in as GEMINI_API_KEY
npm run gemini:models   # lists the models your key can actually call
npm run dev
```

**Anthropic Claude.** Get a key at
[console.anthropic.com](https://console.anthropic.com). There is no free tier
and the minimum top-up is $5, of which the verification run below spends a few
pence. Put it in `.env.local` as `ANTHROPIC_API_KEY`.

Restart the dev server after editing `.env.local` — env files are read only at
startup. The header badge will then say *Live extraction — Gemini* or
*— Claude* instead of *Demo mode*.

Other commands:

```bash
npm test             # 22 unit tests over the checking logic
npm run build        # production build
npm start            # run the production build
npm run verify       # push every test invoice through the API, print a results table
npm run mock-api     # a fake model API, to exercise the live path for free
npm run gemini:models  # list the Gemini models your key can use
```

### Demo mode

With no `ANTHROPIC_API_KEY` set, the app serves recorded extractions for the
eight sample documents instead of calling the model, and labels itself "Demo
mode" in the header. Anything else uploaded is refused rather than faked.

This exists so a reviewer can try the tool without a key or a bill, and so the
checking logic has a fixed input to be tested against. The recorded readings are
in `lib/demo.ts`.

---

## Test invoices

Eight documents in `test-invoices/`, each built to break something specific:

| File | Designed to catch |
| --- | --- |
| `01-clean-riverside-it.pdf` | the control — a false alarm here means the tool cries wolf |
| `02-duplicate-northgate.pdf` | already paid, same invoice number |
| `03-bad-arithmetic-meridian.pdf` | two digits transposed in the subtotal |
| `04-ambiguous-date-harrow-lane.pdf` | `04/05/2026` — 4 May or 5 April? |
| `04b-scanned-harrow-lane.jpg` | the same invoice as a skewed, grainy photocopy |
| `05-handwritten-bank-change-brightwell.pdf` | new bank account + a total amended by hand |
| `06-credit-note-eur-lindqvist.pdf` | a credit note in euros |
| `07-reissue-castlereagh.pdf` | same supplier and amount, new invoice number |

They are synthetic — invented suppliers, addresses and bank details, so nothing
real is exposed. Regenerate with:

```bash
pip install reportlab pillow pymupdf
python3 test-invoices/generate_invoices.py
```

See **[VERIFICATION_LOG.md](VERIFICATION_LOG.md)** for what the tool got wrong
and how I checked.

---

## Design choices worth defending

**The model is swappable; the checks are not.** The provider behind the
extraction is one env var. What makes the output trustworthy is the layer that
does not change: integer-pence arithmetic, the duplicate ledger, the bank-change
comparison. That is the part worth reviewing.

**Arithmetic over confidence.** The model's confidence score is an opinion, not
evidence. The checks that decide the verdict are the ones a calculator can
settle. Confidence is used only to surface fields for confirmation.

**Blocking is conservative, flagging is not.** A single blocking check disables
approval outright; near-misses are never rounded up. But the reverse matters
just as much — the clean control invoice raises *nothing*. A tool that flags
everything is a tool whose warnings get clicked through, and then it has made
things worse.

**Integer pence everywhere.** `0.1 + 0.2 !== 0.3`, and an accounts team will
find the penny. `lib/money.ts` parses `£1,234.50`, `1.234,50`, `GBP 1 234.50`
and `(915.00)` into integers and never converts back until display.

**Nulls, not guesses.** The prompt tells the model to return `null` for an
absent field and forbids it from completing a partial number or correcting a
total that looks wrong. A silently corrected subtotal would defeat the only
check that catches invoice 03.

**The clerk can change anything.** Every field is an editable input. Edited
values are visibly marked as a human's, because the distinction between "the
machine read this" and "a person typed this" is exactly what was lost in the
retyping process that caused the problem.

**Nothing is ever paid automatically.** Approval records the invoice in the
ledger so it cannot be approved twice. A person presses the button.

---

## How it is built

Next.js 15 with the App Router, React 19, TypeScript in strict mode, Tailwind 4.
One deployable unit — the API routes are the backend, so there is no second
service to host.

```
app/
  page.tsx                  the clerk's screen
  api/extract/route.ts      upload -> extract -> check -> verdict
  api/ledger/route.ts       payment history, and recording an approval
lib/
  prompt.ts                 the system prompt, the JSON schema, and the
                            converter that restates it in Gemini's dialect
  extract.ts                picks a provider from whichever key is set
  providers/
    anthropic.ts            the Claude call
    gemini.ts               the Gemini call, over plain fetch
    shared.ts               the error type and the shape both must return
  types.ts                  zod schemas, single source of truth for shape
  checks.ts                 the twelve deterministic checks
  verdict.ts                checks -> approve / review / block
  money.ts                  integer-pence parsing and formatting
  ledger.ts                 payment history and name normalisation
  demo.ts                   recorded extractions for demo mode
components/                 field list, line items, preview, ledger
tests/checks.test.ts        22 tests
scripts/
  run-verification.mjs      every test invoice -> a markdown results table
  mock-api.mjs              a fake Anthropic API, to test the live path for free
```

**Two providers, one schema.** Gemini's `responseSchema` is an OpenAPI 3.0
subset: no union types like `["string","null"]`, no `additionalProperties`, and
`nullable: true` instead. Rather than keep a second copy of the schema that
could drift, `toGeminiSchema()` converts the one in `lib/prompt.ts`. Both
replies are then validated by the same zod schema, so everything downstream —
checks, verdict, interface — is provider-agnostic and the test suite covers
both.

The model is asked for JSON conforming to a schema, and the reply is
re-validated with zod on arrival — trusting the shape of input is how you end up
with `undefined` in a payment file. PDFs are sent as document blocks, so a
scanned PDF works without a separate OCR step; images go as image blocks.

`@anthropic-ai/sdk` is **pinned exactly**, not with a caret. This SDK generation
removed `temperature` and moved structured output to `output_config.format`; a
floating version breaks the build. See finding 3 in the verification log.

---

## Deploying

Free on Vercel:

1. Push this repo to GitHub.
2. At [vercel.com/new](https://vercel.com/new), import the repo. It detects
   Next.js; no settings need changing.
3. Add an environment variable: `GEMINI_API_KEY` or `ANTHROPIC_API_KEY`. Skip
   this and the deployment runs in demo mode, which is a legitimate way to show
   the tool without putting a key behind a public URL.
4. Deploy.

---

## Known limits

Listed plainly, because a tool that handles money should be honest about where
it stops.

- **The payment ledger is in memory.** It resets when the server restarts, and
  on serverless hosting separate instances do not share it. The duplicate
  detection is therefore a working demonstration of the logic, not a production
  control. `lib/ledger.ts` is deliberately the small surface a Postgres table
  would expose, so swapping it is a one-file change. **This is the first thing
  to fix.**
- **No audit trail.** Nothing records who approved what, when, or which fields
  they edited. A council needs that; it needs a database and a retention policy.
- **One invoice per file.** A PDF containing several invoices is read as one
  document and would produce wrong figures rather than an error.
- **No purchase order verification.** The PO number is extracted but checked
  against nothing, so the tool cannot tell you whether anyone ordered this.
- **No supplier master data.** Bank-change detection compares against the last
  payment in the ledger, not against a verified supplier record.
- **Currency is flagged, never converted.** A converted figure would be a number
  no human authorised.
- **Only tested on synthetic invoices.** Real ones are worse.
- **The model is not deterministic.** The same document can read slightly
  differently twice. This is why the arithmetic checks exist, and why a field
  that changes between runs should be distrusted regardless of its confidence.
- **No screen-reader testing.** Keyboard navigation and contrast are reasonable;
  a council deployment would need a proper accessibility audit.
- **Gemini's free tier trains on your data.** Google may use free-tier prompts
  and responses to improve its products. That is fine for the synthetic
  invoices here and would not be acceptable for real supplier documents, which
  carry bank details. A council would need the paid tier, an enterprise
  agreement, or a different provider — see question 8 in
  [QUESTIONS-AND-ASSUMPTIONS.md](QUESTIONS-AND-ASSUMPTIONS.md).

---

## How AI was used to build this

The brief asks, so: I used Claude as a coding agent throughout — scaffolding the
Next.js app, drafting the check functions, generating the synthetic invoices,
and writing the first pass of these documents. I reviewed and changed what it
produced, and the judgement calls are mine: treating arithmetic as evidence and
confidence as opinion, blocking on bank-detail changes, keeping the line/subtotal
gap at review rather than block, and pinning the SDK version. The verification
log records where testing changed my mind — including one case where my own test
expectation was wrong and the code was right, and one real bug in credit-note
handling that only the test set surfaced.

---

## Further reading

- **[QUESTIONS-AND-ASSUMPTIONS.md](QUESTIONS-AND-ASSUMPTIONS.md)** — the ten
  questions I would ask the council, what I assumed instead, and what each
  assumption would cost to change.
- **[VERIFICATION_LOG.md](VERIFICATION_LOG.md)** — the test set, the results,
  the bugs found and what is still untested.
