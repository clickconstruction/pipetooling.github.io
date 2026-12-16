# Contract Forms — fill the real page

---
file: docs/CONTRACT_FORMS.md
type: Specialist
purpose: How a Contract Book entry becomes a fillable form (an uploaded PDF plus dev-placed entry boxes), the FormSchema reference, the agent workflow for drafting a form from a PDF, and the out-of-band storage setup.
audience: Developers, AI Agents
last_updated: 2026-12-07
key_sections:
  - name: "What a form is"
  - name: "FormSchema reference"
  - name: "Agent workflow: draft a form from a PDF"
  - name: "Enter from paper"
  - name: "Two-party forms: the office section"
  - name: "Forms Click authors itself"
  - name: "A form drawn per record: the signed hours statement"
  - name: "New revisions of a form"
  - name: "The Form Studio"
  - name: "The signer's page"
  - name: "Fill semantics"
  - name: "Storage (out-of-band)"
  - name: "Files"
---

## What a form is

A **form** is a Contract Book entry (`contract_template_documents`) whose `form_template_id` points at a `contract_form_templates` row: an uploaded PDF in the private `contract-form-templates` bucket plus a `schema jsonb` describing the entry boxes placed on it, by a dev or the controller in the Form Studio and, since v2.8930, by any of the office's four roles on a document uploaded from Documents → Agreements. Person copies (`person_contract_documents`) inherit `form_template_id` through the `set_form_template_on_write` trigger, so packets, quick send, "Sign now", and the compliance pills work as they do for prose entries. The signer fills the **real page**; on submit the answers are written into the PDF (by field name where the PDF has fields, drawn at coordinates where it does not), the result is flattened and filed in the private `contract-form-pdfs` bucket, and only the non-sensitive answers are stored on the row (`form_values`), with the last four of each sensitive answer in `form_hints`.

A trade partner company's copy (GC mode, the Board's B6-b-i, v2.5041) is the same kind of row, keyed to the company (`company_id`) and stored as `gc-company:<id>` with no person; `gc_company_paper` makes it from the Book entry, so a W-9's form and `doc_type` come through the same trigger. The signing page prefills a company's W-9 with the company's name, and its PDF downloads under that name.

A Contract Book entry may instead be built from **clauses** (Messages cut 4c, v2.5285): no form and no body, its live `contract_clauses` numbered for everyone and then per trade as that trade's exhibit, assembled per company by `contract_paper_clauses()` (`assemblePaper`'s server copy). Such a copy reads as its clauses on the signing page (`get-contract-for-signer`'s `clause_paper`), signs only at the revision the page showed (`accept-contract`, else `409 paper_changed`), and keeps `paper_revision` and `clause_versions` on `person_contract_documents`, frozen by a trigger (v2.5294; migration `20261012150000_contract_clauses.sql`; [`GLOSSARY.md`](./GLOSSARY.md) → *Contracts and clauses*).

Plan and status: [`CONTRACT_FORMS_PLAN.md`](./CONTRACT_FORMS_PLAN.md).

## FormSchema reference

Source of truth: [`supabase/functions/_shared/formSchema.ts`](../supabase/functions/_shared/formSchema.ts) (types + pure functions; re-exported to the app by `src/lib/forms/formSchema.ts`).

```jsonc
{
  "version": 1,
  "pages": [{ "width": 611.98, "height": 791.97 }],     // PDF points, one per page
  "boxes": [
    {
      "key": "name",                 // [a-z0-9_]+, unique; values are keyed by it
      "type": "text",                // text | digits | checkbox | signature | date | constant
      "page": 1,                     // 1-based
      "rect": { "x": 58.6, "y": 660, "w": 517.4, "h": 14 },  // origin bottom-left (pdf-lib)
      "order": 10,                   // tab / lens order
      "label": "Your name as on your tax return",
      "labelEs": "Su nombre como aparece en su declaración",
      "help": "…", "helpEs": "…",
      "required": true,
      "sensitive": false,            // true → masked, never stored on the row, only in the PDF
      "advanced": false,             // true → the lens skips it unless "Rarely needed" is opened
      "bind": "topmostSubform[0].Page1[0].f1_01[0]",   // fill the PDF's own field; omit to draw at rect
      "maxLength": 80, "fontSize": 10, "align": "left",
      "prefill": "person_name",      // person_name | person_email | person_phone
      "sample": "Misses Taunya Rachelle",              // studio / preview only
      "party": "signer",             // signer (default) | office — office boxes are completed from the record afterwards (v2.2802)
      "detail": "legal_name",        // what the answer is about (v2.8868): legal_name | company | signer_name | title | address | phone | email | number | initials
      "ahead": "none"                // omit to fill it ahead from what the office knows of the party; "none" leaves it for the signer
    },
    { "key": "ssn", "type": "digits", "mask": "###-##-####",
      "bindSegments": ["…f1_11[0]", "…f1_12[0]", "…f1_13[0]"],  // one PDF field per mask segment
      "sensitive": true, "oneOf": "tin", "…": "…" },
    { "key": "cls_individual", "type": "checkbox", "group": "classification", "bind": "…c1_1[0]", "…": "…" },
    { "key": "requester", "type": "constant", "text": "Click Plumbing and Electrical\n12925 FM 20…", "bind": "…f1_09[0]", "…": "…" },
    { "key": "signature", "type": "signature", "rect": { "…": "…" }, "…": "…" },   // always drawn: typed (cursive) or PNG
    { "key": "date", "type": "date", "dateMode": "today", "…": "…" }               // today (company calendar) or typed
  ],
  "groups": [{ "key": "classification", "label": "Federal tax classification", "exactlyOne": true, "required": true }],
  "oneOfs": [{ "key": "tin", "label": "Taxpayer number", "required": true }]
}
```

Functions:

| Function | What it answers |
|---|---|
| `validateFormSchema(schema)` | Structural problems a save/import must refuse (bad keys, boxes off-page, digits without mask, unknown group…). |
| `validateFormValues(schema, values)` | Can this submission be signed? Required, digit counts, exactly-one groups, one-of sets, unknown keys. |
| `applyPrefill(schema, values, person)` | Roster prefill into empty boxes only. |
| `askedBoxes(schema)` | What the signer is actually asked (no constants, no auto dates), in order. |
| `splitFormValuesForStorage(schema, values)` | `{ values, hints }` — sensitive answers removed, last four kept. |
| `buildFillPlan(schema, values, ctx)` | `FillOp[]`: `setText` / `check` by bind, `drawText` / `drawImage` at rect. |
| `draftSchemaFromPdfFields(fields, pages)` | First-pass schema from a PDF's own fields (text → bound text box; sibling checkboxes → one exactly-one group). |
| `pdfRectToScreen` / `screenRectToPdf` | Studio and overlay geometry at a given px-per-point scale. |

**What a box is about** (v2.8868, punch list #452). `detail` and `ahead` ride on a box as two more properties, read by [`src/lib/forms/formDetails.ts`](../src/lib/forms/formDetails.ts) and by nothing in the schema kernel, which validates, fills and files such a box as the text box it is. `detailOf` / `aheadOf` read them, `composeAddress` / `splitAddress` keep a mailing address as the one line a record keeps, `detailProblem` checks an email's, a phone's and an address's shape, `seedDetailValues` fills the signer's empty boxes from what the office knows (`PartyFacts`), and `answerSource` says whether an answer is as it was sent, changed or typed.

Executor: [`supabase/functions/_shared/fillFormPdf.ts`](../supabase/functions/_shared/fillFormPdf.ts) — `readPdfFields(lib, bytes)` and `fillFormPdf(lib, bytes, plan, { cursiveFontBytes, fontkit, flatten, debugBoxes })`. pdf-lib is passed in (Deno imports it from esm.sh, the browser and vitest from node_modules).

## Agent workflow: draft a form from a PDF

Given "help me draft this form", an agent can produce the signer's exact page without opening the app:

```bash
# 1. What does the PDF already know?
npm run forms:inspect -- ~/Desktop/W9.pdf

# 2. First-pass schema from its fields (placeholders for labels)
npm run forms:draft -- ~/Desktop/W9.pdf --out /tmp/w9.json

# 3. Edit /tmp/w9.json: real labels (+ labelEs / help), required, sensitive,
#    promote digit fields to one masked `digits` box with bindSegments,
#    add `signature` / `date` / `constant` boxes for lines with no field,
#    set `sample` values so the preview reads like a real submission.

# 4. Look at it (PNG needs poppler's pdftoppm; --boxes outlines every rect)
npm run forms:preview -- ~/Desktop/W9.pdf /tmp/w9.json --out /tmp/w9-preview.pdf --png --boxes

# 5. Hand the PNG to the owner; when it is right, import /tmp/w9.json in the
#    Form Studio (Contract library → Forms), nudge boxes if needed, publish.
```

The IRS W-9 fixture used by the tests lives at `src/test/fixtures/fw9-2024-03.pdf` (a US government work).

**PDFs that will not load.** Some official PDFs ship with a broken cross-reference table — the Texas DWC-83 fails in pdf-lib with "Expected instance of PDFDict, but got instance of undefined". Re-save the file first (`pdftocairo -pdf in.pdf out.pdf`, or Print to PDF) and use that copy as the template; pdf.js renders the broken original but the fill executor cannot. Fields are usually lost in the re-save, so every box is then drawn at coordinates: `pdftotext -bbox-layout -f 1 -l N in.pdf out.html` gives each label's position (top-left origin; PDF y = page height − y), and the value area sits just below the label inside its table cell. The studio says the same when a PDF fails to load.

**The shipped W-9 schema** is checked in at [`docs/forms/w9-2024-03.schema.json`](./forms/w9-2024-03.schema.json): 22 boxes — name (prefilled from the roster), business name, the seven-way classification group (LLC letter and Other under *rarely needed*), 3b, the exempt / FATCA codes and account numbers as *rarely needed*, address and city / state / ZIP, the requester block as a constant, SSN and EIN as one masked `digits` box each in a required one-of set (both sensitive, each segment bound to its IRS field), the signature and date drawn on the Sign Here line (x 131 / 400, y 196). To re-create the form: Form Studio → New form from the IRS PDF (import fields off) → Import JSON → paste this file → Publish into the Subs packet as **W-9** with paperwork type W-9. Re-run `forms:preview` on it after any IRS revision to check the binds still resolve (`skipped` must stay empty).

## Enter from paper (v2.2801)

A sub hands the office a hand-filled form. **People → Contracts → person → + Add document → Enter from paper** opens `ContractFormPaperEntryModal`: the form's pages with the signer's overlay (`FormFillOverlay`, desktop scale, no lens, `signature={null}`), a scan attachment (photo / PDF ≤ 8 MB), "signed by (printed)" + "date on the paper", and the attestation checkbox. Filing posts to `contract-form-paper-entry` (`prepare` → schema + 15-minute template URL; `file` → fill + flatten with **no signature drawn**, upload `<id>/signed.pdf` + `<id>/source.<ext>` to `contract-form-pdfs`, insert the signed row with `form_source = 'paper'`, `form_scan_storage_path`, `form_keyed_by_user_id`). **Skip the boxes, just file the scan** files the scan alone (a `note` records it). Missing required boxes never block; `missingRequired` (`src/lib/forms/formPaperEntry.ts`) lists them on the record. The record modal shows the paper facts and two doors, **Open the filled PDF** / **Open the paper scan**, both through `open-contract-form-pdf` (`which`).

## Two-party forms: the office section (v2.2802)

Some forms are signed by one person and completed by another (the I-9: employee Section 1, employer Section 2). Each box has a `party` — `signer` (default) or `office`. `schemaForParty(schema, party)` returns the half one party sees (groups / one-of sets pruned), and every kernel function works on it unchanged:

- **Signing** (`accept-contract`) and **Enter from paper** validate and fill the signer's half. When `hasOfficeBoxes(schema)`, the PDF is filed **unflattened** with the filled fields read-only (`fillFormPdf(..., { flatten: false, readOnlyFilled: true })`).
- **The record** shows an *Office section* line; **Complete the office section** opens `ContractFormOfficeModal` — the filed PDF with only the office boxes over it — and posts to `complete-contract-form-office`, which fills the office boxes (`FillContext.office = { signature, todayLabel }` drives office signature and date boxes), flattens, overwrites `<id>/signed.pdf`, and stores `office_values` + who / when. One-shot.
- In the **studio**, the inspector's **Whose it is** select sets the party (**Filled by** before v2.8868); office boxes are hatch-shaded on the layer. `forms:preview` previews both parties (Sample Signer / Office Signer).

**The office flow (v2.2803).** `formParties.ts` (shared with Deno): `partyRegions(schema, party)` (one padded rect per page — the signing page hatches the office's, the office modal shades the signer's as locked), `officeSectionPending(row, twoPartyTemplateIds)`, `officeQueue(rows, ids)` (oldest signature first), `twoPartyTemplateIdSet(templates)`, `OFFICE_ATTESTATION`. People → Contracts loads the referenced templates' schemas once, shows the **Office sections to complete** strip (Complete → office modal), counts pending sections into *Needs attention*, and chips the row; the Person Desk paperwork line says `· office section pending`. `?tab=contracts&doc=<id>` opens a signed paper's record (the thank-you page's day-one hand-off). Since v2.7924 a paper that is not signed opens its person's line instead, with that paper's row marked (`contractsDocLanding`, `src/lib/contractsDocLink.ts`). The office modal requires the attestation (`attested: true` → `office_attested_at`).

The shipped I-9 schema is `docs/forms/i9-2025-01.schema.json` (Section 1 = signer, Section 2 = office; the employer's business name and address are constants — edit them in the studio if the entity changes).

**The shipped DWC-83 schema** is `docs/forms/dwc083-2021-10.schema.json` (Texas DWC Form 083 Rev. 10/21, the joint agreement between a hiring contractor and an independent contractor). Two-party the other way round from the I-9: the **sub** signs Part 3 (name, federal tax ID as sensitive text, address, email, the item-19 affirmation group, signature + date on page 3); the **office** completes Parts 1–2 (agreement-type group, the employer-employee items under *rarely needed*, Click's name and address as constants, Click's EIN and email, the item-12 affirmation group, signature + date on page 2). No fillable fields in the PDF — all boxes are drawn; the template is the `pdftocairo` re-save. Published into the Subs packet as **DWC-83 Workers' comp agreement**.

## Forms Click authors itself (v2.2805)

Not every form is somebody else's PDF. `npm run forms:author` (`scripts/forms/author/`) builds Click's own forms from source: `lib.ts` is a small page model on pdf-lib (letterhead, title, wrapped paragraphs, labelled field rows, inline checkbox rows, signature blocks) that records every box it draws into a `FormSchema`, so the PDF and the schema are produced together and cannot disagree. `company.ts` holds the company block (name, tagline, address) printed on each; change it, re-run, re-upload in the studio. Outputs are committed under `docs/forms/authored/` so the exact PDF a person signed is always re-creatable.

**A paper of words, made into a form (v2.8892, punch list #452).** The same idea runs in the browser for a paper in the Contract library: Form Studio → **+ New form from a paper's words** ([`FormFromWordsPanel.tsx`](../src/components/contracts/formStudio/FormFromWordsPanel.tsx)) picks an entry that has words of its own (`listWordedPapers`), and `buildPaperForm` ([`src/lib/forms/paperToForm.ts`](../src/lib/forms/paperToForm.ts)) draws its paragraphs (`paperParagraphs`, the reading the signed copy's PDF uses) onto letter pages with pdf-lib under our name and the title, a line that says who it is between with a rule each for their legal name and address, and a signer's block that never splits across a page, recording a box on every rule through `placeKind`, so the PDF and the schema are made together. The template is created as any upload is (`createFormTemplate`, `doc_type` `agreement`) and opens in the editor with its fields placed. The schema carries the words it was drawn from as one more top-level property, `words: { title, company, paragraphs }` (`paperWordsOf`), which the signer's page shows as text; **Replace PDF…** takes them off (`withoutPaperWords`). The library's paper is not changed and nothing ties the two afterwards.

Shipped sources: **Direct Deposit Authorization** (`directDeposit.ts`; routing and account numbers sensitive) and the **four Texas statutory lien waivers** (`lienWaivers.ts`; Tex. Prop. Code § 53.284(b)–(e) verbatim, each statutory blank a box with its caption under the underline; `paragraphWithBlanks` wraps text around unbreakable blanks; on the unconditional forms the notice is bold at the page's largest type size, per (c)(1) / (e)(1)). They are written for a **subcontractor signing to Click** (maker of check and person contracted with = constants; payee and company name prefill from the roster). Published through the studio's normal import: the Direct Deposit Authorization on 2026-09-06, the four lien waivers on 2026-09-07 into a **Lien waivers** packet (audience sub, no assignees). A waiver is sent from the sub's pay row — Jobs → Sub labor → **Lien waiver…** ([`LienWaiverSendModal`](../src/components/jobs/LienWaiverSendModal.tsx), kernel [`lienWaiverPick.ts`](../src/lib/subWorkOrders/lienWaiverPick.ts), v2.3062) picks the § 53.284 form from whether the money has landed and whether the payment is final, warns on the unconditional pair, and seeds the sub's boxes by writing `form_values` on the unsent row; guide `send-a-lien-waiver.md`.

## A form drawn per record: the signed hours statement (v2.6411)

The forms above are one template, many signers. The **signed hours statement** (punch list #212, [`GLOSSARY.md`](./GLOSSARY.md) → *Signed hours statement*) is the other way round: every statement is its own paper, drawn from its row's snapshot, so every statement gets its own template. `hours-statement-signing` (`prepare`) draws it with pdf-lib — [`_shared/hoursStatementPdf.ts`](../supabase/functions/_shared/hoursStatementPdf.ts), the paper `buildHoursStatementHtml` prints, recording a `FormSchema` as it draws, as `scripts/forms/author/lib.ts` does — uploads the PDF to `contract-form-templates/hours-statements/<statement id>/statement.pdf`, writes one `contract_form_templates` row (`doc_type = 'hours_statement'`, `status = 'published'`, the record id as `revision_label`) and one `person_contract_documents` copy (`doc_type = 'hours_statement'`, the worker's roster row, the office's stated days as `form_values` seeds), and ties the `hours_statements` row to the copy (`contract_document_id`). From there nothing is special: `send-contract-for-signature` mints the link (by email, or `mode: 'link'` alone for a text, the clipboard or the device in hand with `?inperson=1`), `get-contract-for-signer` serves the schema and the template, the signer fills the real page on `/contract/accept`, `accept-contract` flattens into `contract-form-pdfs/<copy id>/signed.pdf` and — the one addition — marks the statement signed with the days typed into the stated boxes, and `open-contract-form-pdf` opens it (for a dev or the controller alone since v2.6450, [ACCESS_CONTROL.md](./ACCESS_CONTROL.md)). The paper path is `file_scan` on the same function: the office keys the days the worker wrote, attaches the scan, and the copy is filed `form_source = 'paper'` as *Enter from paper* files one. Since v2.6629 the PDF follows the print's full-width layout and its charged basis (the shape's helpers live in the kernel `_shared/hoursStatement.ts`, which both drawers read), so the paper a worker signs is the paper the office printed; the box keys are unchanged.

The boxes ([`_shared/hoursStatementForm.ts`](../supabase/functions/_shared/hoursStatementForm.ts)): `stated_<n>_day` · `stated_<n>_hours` · `stated_<n>_note` per stated row (every day the office stated, then three blank rows; a day in any shape the worker types, `parseStatedDay`), `printed_name` (required, prefilled from the roster), `signature`, `signed_on` (today). The Form Studio leaves these templates out of its list (`listFormTemplates` filters the kind); a person's Paperwork names the chip *Signed hours statement*. Migration `20261102230000_hours_statement_doc_type.sql` widens the two `doc_type` checks to the kind.

## New revisions of a form

When the IRS (or anyone) issues a new PDF: open the form in the studio, **Replace PDF…** (boxes are kept; pages re-measured), then **Import PDF fields** (adds only fields no box binds yet), fix labels, **Preview filled PDF**, republish. Person copies already signed are untouched; new copies use the new PDF. From the terminal, `npm run forms:preview -- new.pdf docs/forms/<schema>.json --out /tmp/p.pdf` prints any binds the new PDF no longer has as `skipped` — that list must be empty before republishing.

## The Form Studio (a dev and the controller)

People → Contracts → Contract library → **Forms** (`src/components/contracts/formStudio/`). `FormStudio` lists `contract_form_templates` and creates one from an uploaded PDF (`readPdfFields` → optional `mergeDraftedFields` → `createFormTemplate`, which uploads to the private bucket and inserts the row). Since v2.8620 a form a job requires or once required draws a dead **Delete** with the reason, because `job_required_papers.form_template_id` is `ON DELETE RESTRICT` and a paper taken off its job keeps its row (`readFormHolds` in `formTemplateRepo.ts`, `lib/forms/formDeleteHold.ts`). `FormStudioEditor` renders the page (`PdfPageCanvas`, pdf.js) under `FormBoxLayer` (drag / resize / multi-select) beside `FormBoxInspector`; every schema change goes through `src/lib/forms/formStudioState.ts`. Since v2.8868 (punch list #452) the left rail, `FormKindRail`, lists the kinds of field by group (`FIELD_KIND_GROUPS` in [`src/lib/forms/formKinds.ts`](../src/lib/forms/formKinds.ts)): a pressed kind is armed and the next press on the page places it there for the party picked under **Placing for** (`placeKind`), a box is drawn in the colour of whose it is (`boxOwner`, orange the signer's and blue ours), the inspector's **What it is about** sets a text box's `detail` and, since v2.8887, **Fill in ahead** its `ahead`, and the page opens at the largest zoom that shows its width. Toolbar: Import PDF fields, Merge → digits, Import / Export JSON (the same `FormSchema` the scripts produce), Replace PDF, Preview filled PDF (client-side `fillFormPdf`), Save, Publish (packet + document name + audience → one Book entry per template via `publishFormTemplate`). Since v2.9455 **Republish** opens on the entry's own four values, its audience and version date among them (`publishStartOf` in `src/lib/forms/formPublishStart.ts`), where it opened on *sub* with no date. The editor keeps unsaved edits (schema, name, revision, doc type, keyed by the template) across the app's auto-reload through `src/lib/reloadDraft.ts` (v2.3742). Guide: `build-a-fillable-form.md`.

**A second door, on Documents (v2.8911, punch list #453).** Documents → Agreements → **Upload a document** ([`UploadDocument.tsx`](../src/components/documents/UploadDocument.tsx)) makes a form from a file of the office's own without the library: `readUpload` ([`uploadFileIo.ts`](../src/lib/documents/uploadFileIo.ts)) takes a PDF, or a photo that `photoToJpeg` draws the right way up and `photoToPdf` makes into one letter page, `readUploadedPdf` ([`uploadPdf.ts`](../src/lib/documents/uploadPdf.ts)) reads its pages and its own fields and refuses a locked file, and [`uploadFile.ts`](../src/lib/documents/uploadFile.ts) holds the limits (10 MB, 25 pages) and every refusal's words. The template is created as any upload is (`createFormTemplate`, `doc_type` `agreement`, no revision label) and `FormStudioEditor` opens over the page with `backLabel` **‹ Close**. The office's four roles have it since v2.8933 (`canUploadDocuments`), a dev alone before that, since the templates' bucket then stored a file for a dev alone. Since v2.8925 the editor opens there in its **plain mode** (`plain` on `FormStudioEditor`: no revision, paperwork type or **Publish…**, the builder's extras under **More**, **Save for later**, and a press that saves and hands the form on), as the second of four steps: **Check it** reads the schema back in words (`documentCheck` in [`uploadedDocument.ts`](../src/lib/documents/uploadedDocument.ts)), **See it as they will** mounts `ContractFormFill` on the document's own bytes with nothing sent, and **Keep it and send…** publishes the form as one Book entry in the packet *Uploaded documents* with the audience `sub` (`keepUploadedDocument` in `uploadedDocumentIo.ts`) and hands its name to Send a paper's `startOn`. Since v2.8929 a form made through that door carries one more top-level property on its schema, `upload: { file, kind }` (`withUploadMark` / `uploadMarkOf`), beside `pages` and `boxes` as `words` is: the tab's list **Uploaded documents** ([`UploadedDocumentsList.tsx`](../src/components/documents/UploadedDocumentsList.tsx) over `uploadedLines`) holds the agreement forms that carry it and are not retired, counts each one's copies by `form_template_id`, and reads its state from the same `documentCheck`. Guide: `upload-a-document-and-mark-what-someone-fills-in.md`.

## The signer's page (fill on the document)

`/contract/accept?t=…` (`src/pages/ContractAccept.tsx`) asks `get-contract-for-signer`; a form row comes back with `form: { schema, templateUrl, person, todayLabel }` and renders `ContractFormFill` (`src/components/contracts/formFill/`) instead of the prose body: every page via `PdfPageCanvas` at a fit-to-width scale, `FormFillOverlay` inputs at the boxes' rects, a phone lens under 760 px (`lensSequence`, Back / Next, progress, rarely-needed expander), and since v2.8935 (punch list #453) **Read the page larger** under the pages at that width, which draws them at `largePageScale` of the fit inside a frame that pans, an English / Español toggle (`labelEs` / `helpEs` + `fillString`). Values are prefilled from the roster (`applyPrefill`) over the non-sensitive `form_values` an office surface wrote on the unsent row (returned as `form.values`, v2.3062 — how the lien-waiver picker seeds the sub's boxes; the signer may change any of them), validated client-side (`validateFormValues` → `errorsByBox`), and posted to `accept-contract` as `formValues` with the signature; the function validates again, fills, flattens, files, and stores only non-sensitive values. Since v2.8895 (punch list #452) the send keeps what a form opened with a second time, in `person_contract_documents.form_sent_values`, which no signing writes over (`writeSeedValues`, a step of its own whose failure is swallowed), and the signed record marks each answer *as we sent it*, *they changed it* or *they typed it* against it (`readSentValues`, which never throws, and `factSentWords` in [`formRecord.ts`](../src/lib/forms/formRecord.ts)); migration `20261129061600_person_paper_form_sent_values.sql`. Since v2.8892 (punch list #452) a form drawn from a paper's words shows them as text above the page, open under 760 px and behind **Read the words** at a desk (`paperWordsOf`). Since v2.8890 (punch list #452) a signed form's record offers what the signer wrote about themselves to the record the paper was sent to: **Their details and our records** ([`PaperDetailsOffer.tsx`](../src/components/contracts/PaperDetailsOffer.tsx)) sets each answered `detail` beside the company's or the person's own column and says *new*, *same*, *differs* or *stays on the paper* (`offerRows` in [`formOffer.ts`](../src/lib/forms/formOffer.ts)); one counted press adds every new line and each differing line where the office pressed **Use theirs** (`offerWrites`, `offerPress` over `batchWords`), each as one column written through its table's own policies with a refusal named and the rest going on (`writeOffer` in [`formOfferIo.ts`](../src/lib/forms/formOfferIo.ts)); a legal name, a company name and the signer's name are never written, a supply house rep and a customer's person keep no title, and a sensitive answer is not in the stored answers at all. Since v2.8887 (punch list #452) **Send a paper** fills a form in ahead for an outside party: its window draws **What they will be asked** ([`PaperAskList.tsx`](../src/components/contracts/PaperAskList.tsx), `askLines` in [`formAsk.ts`](../src/lib/forms/formAsk.ts)), one line a question with what the paper opens with, from the party's record and the signer typed in the window (`askValues` over `knownDetails`), each value changed where it sits, and at **Send email** the values are written to the unsent row's `form_values` after the row is made and before the email goes (`writeSeedValues` in [`formSeedIo.ts`](../src/lib/forms/formSeedIo.ts), through the window's `seedRow`), which is how this page opens them. A value the row already holds stays, a signed paper is never touched, and a fill that fails never holds the send. Since v2.8885 (punch list #452) a box with a `detail` is asked as what it is ([`formDetails.ts`](../src/lib/forms/formDetails.ts)): a mailing address is a block of six lines with the browser's own address fill, the lens's step on a phone and a block that opens beside its box at a desk, kept as the one line `composeAddress` writes; a phone and an email get their own keyboard and fill (`detailInputHints`), and a phone is set out on leaving it; a value still as the page opened it, from the office or the roster, says *We filled this in*; **Check your answers** under the page lists every answer and every line still needed with **Change** beside each (`reviewRows`), and since v2.9458 says *We filled this in* under a row whose value is still as the page opened, so a desk says it for every such line; and the signing is held on an answer whose shape is wrong, an email with no @ or half an address, as on an empty required box (`fillErrors`). A paper drawn as words is not this component, and two things on it stop at a form: since v2.9279 its box is [`PaperReadBox`](../src/components/contracts/PaperReadBox.tsx) with **Full screen** (`lib/contracts/paperFullWindow.ts`), and since v2.9281 a name in square brackets nobody fills is drawn as a ruled line there (`ContractBodyDisplay`'s `ruleBlanks` over `supabase/functions/_shared/paperRuledBlanks.ts`); a form has neither. The signature form carries the ESIGN / Texas UETA consent line (v2.3118, `src/lib/esignConsent.ts`; *this form* / *este formulario*), and the words the signer saw are stored on `esign_consents` with the signed row. Kernel: `src/lib/forms/formFillState.ts`. Guide: `fill-and-sign-a-form-on-my-phone.md`.

## Fill semantics

- **Order** (v2.2802): field ops (`setText` / `check`) first, then **flatten**, then draw ops. Drawing after flattening means a field's flattened appearance can never cover drawn text (the I-9's State dropdown did exactly that before).
- **Bound** box (`bind`): the PDF's own field is set, so it renders with the form's native appearance and lands exactly. **Dropdowns** (combo boxes) are filled by selecting the option that matches the text (case-insensitive).
- **Tolerance** (v2.2802): a field op that fails — unknown name, `maxLength` overflow, an option the dropdown lacks — is never fatal. Bound ops carry `page` / `rect` / `align`, so the text is drawn at the box instead, and the case is reported in `skipped` as `name (reason)`. A schema drafted against another revision degrades visibly instead of crashing a signing. Single-bound `digits` boxes write the **formatted** string, so a comb field with `maxLength` (the I-9's 9-cell SSN) needs a mask without separators (`#########`).
- **Unbound** box: text is drawn at the rect with auto-shrink to fit the width (min 5 pt), aligned per `align`; checkboxes draw an `X`; signatures draw the typed name in Great Vibes (fallback Times Italic) or the PNG, scaled to fit and vertically centred.
- **Flatten** (default): after filling, fields become page content. Tests pass `flatten: false` to read values back; the two-party signer stage passes `flatten: false, readOnlyFilled: true`.
- **Dates**: `dateMode: 'today'` uses the company calendar label passed in `ctx.todayLabel` (office boxes: `ctx.office.todayLabel`); the kernel never reads the clock.

## Storage (out-of-band)

Buckets and their `storage.objects` policies are created out-of-band, like every other bucket here (done 2026-09-04 through the management API's `database/query` endpoint), and recorded below.

Since v2.8930 (punch list #453) the templates' bucket has four more policies, made by migration `20261129164317_office_marks_agreement_forms.sql` and not out-of-band: the owner, an assistant, the controller and a dev read every template and store a new one, and replace or remove a file unless a form of a paperwork type other than *agreement* stands on it. The table's own three new policies let the owner and an assistant write an agreement form and delete a draft one. Until then the dev's policy below was the only one, so the controller saw the Forms tab and was refused the upload ([`docs/migrations/20261129164317_office_marks_agreement_forms.md`](./migrations/20261129164317_office_marks_agreement_forms.md)).

```sql
insert into storage.buckets (id, name, public) values ('contract-form-templates', 'contract-form-templates', false) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('contract-form-pdfs', 'contract-form-pdfs', false) on conflict (id) do nothing;

-- Templates: devs upload/replace/delete; nobody reads client-side (the signer page gets a signed URL from the function).
drop policy if exists "Devs manage contract form templates" on storage.objects;
create policy "Devs manage contract form templates" on storage.objects
  for all to authenticated
  using (bucket_id = 'contract-form-templates' and public.is_dev())
  with check (bucket_id = 'contract-form-templates' and public.is_dev());

-- Signed PDFs: no client policies at all — service role only (accept-contract writes, open-contract-form-pdf mints links).
```

## Files

| File | Role |
|---|---|
| `supabase/functions/_shared/formSchema.ts` | Kernel (types, validation, fill plan, drafting, geometry) |
| `supabase/functions/_shared/fillFormPdf.ts` | pdf-lib executor + field reader |
| `src/lib/forms/formSchema.ts`, `src/lib/forms/fillFormPdf.ts` | App re-exports |
| `src/lib/forms/*.test.ts` | Kernel tests + real-PDF fill tests |
| `scripts/forms/{inspect,draft,preview}.ts` | Agent workflow (vite-node) |
| `public/fonts/GreatVibes-Regular.ttf` (+ OFL) | Typed-signature face embedded in PDFs; excluded from the SW precache |
| `supabase/migrations/20260904220000_contract_form_templates.sql` | Schema (PR 1) |
| `supabase/migrations/20260904230000_contract_form_templates_doc_type.sql` | Form doc type → person copies (PR 2) |
| `src/components/contracts/formStudio/*` | Form Studio (PR 2) |
| `src/components/contracts/formFill/*`, `src/lib/forms/formFillState.ts` | Signer's fill-on-the-document mode (PR 3) |
| `src/lib/forms/formRecord.ts`, `PersonContractSignedRecordModal.tsx`, `supabase/functions/open-contract-form-pdf/` | Staff record + gated, logged PDF open (PR 4) |
| `src/lib/forms/formStudioState.ts`, `src/lib/forms/formTemplateRepo.ts` | Studio kernel + data access (PR 2) |
| `src/lib/forms/formDetails.ts`, `src/lib/forms/formKinds.ts`, `src/components/contracts/formStudio/FormKindRail.tsx` | What a box is about, the rail's kinds and the rail (v2.8868, punch list #452) |
| `src/lib/forms/formAsk.ts`, `src/lib/forms/formAskDoors.ts`, `src/lib/forms/formSeedIo.ts`, `src/components/contracts/PaperAskList.tsx`, `src/components/documents/usePaperAsk.tsx`, `src/lib/addresses/siteAskIo.ts` | What a form will ask, filled in ahead at the send (v2.8887), at a roster person's door, where a box with a roster prefill stays the roster's (v2.9439) and says so when the person's row holds nothing for it (`rosterHoldsOf`, v2.9457), and at a site's ask, where each company's copy is filled from its own record and its signer (v2.9443) |
| `src/lib/forms/formOffer.ts`, `src/lib/forms/formOfferIo.ts`, `src/components/contracts/PaperDetailsOffer.tsx` | A signer's details offered to our records (v2.8890), a tie told to the list behind the window through `onTied` (v2.9456) |
| `src/lib/forms/formOfferMatch.ts`, `src/lib/forms/formOfferMatchIo.ts` | Someone on no list found on file by their email or phone, and tied on a press (v2.9441) |
| `src/lib/forms/paperToForm.ts`, `src/lib/forms/paperToFormIo.ts`, `src/components/contracts/formStudio/FormFromWordsPanel.tsx` | A paper of words drawn into a form (v2.8892) |
| `src/lib/documents/uploadFile.ts`, `uploadPdf.ts`, `uploadFileIo.ts`, `src/components/documents/UploadDocument.tsx` | A document of the office's own, uploaded from Documents → Agreements (v2.8911, punch list #453) |
| `supabase/functions/contract-form-paper-entry/`, `src/lib/forms/formPaperEntry.ts`, `ContractFormPaperEntryModal.tsx`, migration `20260905010500_contract_form_paper_entry.sql` | Enter from paper (PR 6) |
| `supabase/functions/_shared/formParties.ts`, `supabase/functions/complete-contract-form-office/`, `ContractFormOfficeModal.tsx`, migrations `20260905013000_contract_form_office_section.sql` + `20260905020000_contract_form_office_attested.sql` | Two-party forms + the office flow (PR 7–8) |
| `scripts/forms/author/`, `docs/forms/authored/` | Forms Click authors itself (PR 10) |
| `src/lib/subWorkOrders/lienWaiverPick.ts`, `src/components/jobs/LienWaiverSendModal.tsx` | The pay-row lien-waiver picker that seeds a form's boxes (v2.3062) |
| `supabase/functions/_shared/hoursStatementPdf.ts`, `_shared/hoursStatementForm.ts`, `supabase/functions/hours-statement-signing/`, `src/components/jobs/HoursStatementSendSheet.tsx`, `HoursStatementScanSheet.tsx`, migration `20261102230000_hours_statement_doc_type.sql` | A form drawn per record: the signed hours statement (v2.6411, punch list #212) |
