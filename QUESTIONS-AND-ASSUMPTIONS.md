# Questions I would ask the council, and what I assumed instead

The brief says the council is a real customer with real constraints. These are
the questions whose answers would actually change the build, roughly in the order
I would want them answered. Under each one is what the tool does today and how
hard it would be to change.

---

## 1. What counts as "approved", and who is accountable for it?

**Question.** When a clerk presses approve, what happens next — does a payment
leave, or does it go into a queue that someone else releases? Is the clerk the
last human who sees it?

**Why it matters.** This decides everything about how cautious the tool should
be. If approval releases money, the tool must refuse to approve anything it
cannot fully verify. If approval only drafts a payment for a supervisor, it can
afford to be more permissive and save everyone time.

**Assumed.** Approval is the last human check before a payment run. The tool is
therefore conservative: a single blocking problem disables the approve button
entirely, and near-misses are never rounded up into an approval. The clerk can
still send it for review, which is always available.

**Cost to change:** small. One rule in `lib/verdict.ts`.

---

## 2. Is there a purchase order system, and must every invoice match one?

**Question.** Do you raise POs for all spend, or only above a threshold? Can the
tool query the PO system to check the invoice against what was ordered?

**Why it matters.** A PO match is the single strongest control against paying
for something nobody ordered. Without it, the tool can only check that the
invoice is internally consistent — which it can be, while still being wrong.

**Assumed.** POs exist and are expected. A missing PO number is flagged for
review, not blocked, because I do not know your threshold. There is no
integration, so the PO number is extracted but not verified against anything.

**Cost to change:** medium. Extracting the number is done; checking it needs an
API or a nightly export from the finance system.

---

## 3. How do you want duplicates defined?

**Question.** Last month's double payment — was the same invoice number
submitted twice, or did the supplier re-issue it under a new number? How often
do suppliers legitimately bill the same amount twice (a monthly retainer, say)?

**Why it matters.** Exact duplicate matching on invoice number is easy and
catches almost nothing, because the common failure is a re-issued or re-scanned
invoice. Fuzzy matching on supplier plus amount catches far more but will fire
on a genuine recurring charge.

**Assumed.** Two rules. An exact match on supplier and invoice number blocks.
A match on supplier and amount within 60 days also blocks, on the grounds that a
false alarm costs a clerk two minutes and a missed duplicate costs the invoice
value. I have assumed you would rather be interrupted than overpay. **If you
have monthly retainers at identical amounts, this is the first setting to
revisit** — the window is one constant in `lib/checks.ts`.

**Cost to change:** small.

---

## 4. What is your tolerance for rounding, and do you accept short-paying?

**Question.** If an invoice's line items add up to £1,142.60 but the subtotal
says £1,124.60, do you pay what is asked, pay what is itemised, or query it?

**Why it matters.** This is not hypothetical — it is test invoice 03, and it is
the exact shape of a retyping error. Suppliers also round VAT per line, so small
gaps are routine and blocking on all of them would train clerks to click
through warnings.

**Assumed.** 2p of tolerance on all arithmetic. A gap between line items and the
subtotal is raised for review with the exact difference quoted. A gap between
subtotal + VAT and the stated total blocks, because that one has no innocent
explanation.

**Cost to change:** trivial. `TOLERANCE_MINOR` in `lib/checks.ts`.

---

## 5. What is your process when a supplier's bank details change?

**Question.** Do you have one today? Who is allowed to update a supplier's bank
record, and is it verified by a callback?

**Why it matters.** Invoice redirection fraud — a convincing invoice from a real
supplier with the fraudster's account number — is the way councils lose large
sums, and no amount of arithmetic checking catches it. It is a comparison
against history, not a property of the document.

**Assumed.** This is worth blocking on. If the supplier has been paid before and
the account number differs, the tool stops and tells the clerk to verify by
phoning a number they already hold, not one printed on the invoice. Test invoice
05 exercises this.

**Cost to change:** none needed, but it is only as good as the payment history
it compares against — see Known limits in the README.

---

## 6. How do the invoices actually arrive, and in what condition?

**Question.** Email attachments, post, a supplier portal? What share are clean
PDFs versus phone photographs of a crumpled page? Multi-page invoices? Several
invoices in one PDF? Non-English ones?

**Why it matters.** It decides whether this is a document-understanding problem
or an image-processing one, and how much of the volume the tool can take.

**Assumed.** Single-invoice PDFs and scans, English, mostly UK suppliers. Both
are supported and test invoice 04b is a deliberately poor photocopy. **Not
handled: a PDF containing several invoices**, which would currently be read as
one and get the figures wrong. I would want to know how common that is before
deciding whether to split pages automatically.

**Cost to change:** medium. Page splitting and a per-page pass.

---

## 7. Which date convention, and what do you do with an ambiguous one?

**Question.** Do you receive invoices from US or EU suppliers where 03/04/2026
might mean 4 March?

**Assumed.** UK reading, day first. Where the day is 12 or lower the format is
genuinely ambiguous, so the tool returns the UK reading but drops confidence
below the threshold, which surfaces it for confirmation rather than silently
picking one. Test invoice 04 exercises this.

**Cost to change:** trivial.

---

## 8. What should happen to the data, and for how long?

**Question.** Invoices contain supplier bank details and sometimes personal
data. Can documents be sent to a third-party model API at all? Does anything
need to stay within a UK region? What retention applies, and what must be
auditable?

**Why it matters.** A council has a DPA and procurement rules, and this is the
question most likely to stop the project rather than change it.

**Assumed.** Sending documents to a third-party model API is acceptable. The
tool supports two (Anthropic and Google) behind one interface precisely because
this is the answer most likely to constrain the choice — if the council has a
provider on a framework agreement, swapping to it is one file. Note that
Google's *free* tier may use submitted documents to improve its products, which
would not be acceptable for real supplier invoices; that tier is for running
this repo's synthetic samples. Nothing is stored to disk — the document lives in memory for the length of one request and
the extraction is held in the browser. This is almost certainly **not** what a
real deployment needs: you would want an audit trail of every extraction, every
edit a clerk made and every approval, which is a database and a retention
policy, not a code change.

**Cost to change:** medium, and it is the first thing I would build next.

---

## 9. What volume, and what is the budget per invoice?

**Question.** Hundreds a week — so roughly 20-40 a day? Is there a month-end
spike? What is an acceptable cost per document?

**Why it matters.** It decides the model, and whether to batch overnight.

**Assumed.** Volume is low enough that each upload can be processed
interactively on a mid-sized model. At a few hundred a week the model cost is in
the low tens of pounds a month, which I have assumed is not the binding
constraint. If it were, cheaper models and batching are both available.

---

## 10. What do clerks do today, and what would they actually trust?

**Question.** Can I watch someone process ten invoices? What do they check
first? What have they been burned by?

**Why it matters.** The honest answer to "what is safe to approve" comes from
the people who have been catching these errors by hand for years. I would
expect an afternoon of watching to change several of the checks above.

**Assumed.** A clerk wants to see the document and the extracted figures side by
side, wants to know *why* something is flagged rather than just that it is, and
wants to be able to correct a misread without leaving the screen. All three
shaped the interface. The field list is editable throughout, and edited values
are visibly marked as a human's, not the machine's.

---

## Assumptions I made without a question attached

- **Currency.** GBP is the default; anything else is flagged, never converted.
  A converted figure would be a number no human authorised.
- **VAT.** UK rates of 0%, 5% and 20%. An implied rate outside those is flagged.
- **Credit notes.** Blocked outright. Paying one sends money the wrong way, and
  I would rather it reaches a human than be quietly processed.
- **Confidence.** The model's self-reported score is treated as an opinion, not
  evidence. Every figure that can be checked by arithmetic is checked by
  arithmetic, and the verdict leans on those checks first.
- **Approval is not automation.** Nothing is ever approved without a person
  pressing a button. The tool narrows what they have to look at; it does not
  take the decision.
