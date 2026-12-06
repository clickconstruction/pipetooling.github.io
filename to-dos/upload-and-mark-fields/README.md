---
name: "Documents: upload a document, mark the places someone fills in, and send it to be filled and signed"
number: 453
group: close
status: asked 2026-11-29 · read in the code and on prod the same day, in run 11 · designed and drawn the same day as a working mock-up · every pick taken by the person the same day, *Yes, every pick* · building as a train of five · all five PRs built (v2.8911, v2.8925, v2.8929, PR 4 as a migration in its own PR, #10335, and its client, v2.8933, and v2.8935) · not yet walked on the live site
summary: >
  A person uploads a document of their own, marks the places a recipient would fill in, and sends
  it off to be filled and signed. The engine is in the app already: the Form Studio draws an
  uploaded PDF's pages, places fields on them from a rail of kinds, and the signed copy is filled
  and kept. What is missing is the door. Today the upload sits three presses deep in the Contract
  library, shows for a dev and the controller, and on prod only a dev can store the file. The road
  from the file to a sent paper crosses four places. This card puts one press on Documents →
  Agreements, one window with four steps, and a list of what was uploaded with where each stands.
next: The live walk on ZZ Test rows, the seven steps under How to verify, once the push and the deploy are in.
size: M as a train of five (S · M · S · S · S), built; left: the live walk (S)
blocker: The push of migration 20261129164317, the database lane's, before the office's roles can keep a document.
opinion: build — the engine is there and is live, and this is a door, a window and a list on top of it
---

# Upload a document and mark what they fill in (#453)

The mock-up is [mockup.html](mockup.html), beside this card. It works: try each kind of file, press a
kind of field and press the page, send it, fill it in as the signer on the phone, and read the kept
copy. Each screen is drawn twice from one state, at a desk and on a phone. The same page is shared as
an Artifact: *Upload and Mark Mock-up* — https://claude.ai/artifact/AXHgkfo1HEcfrn6dmJmBPV

Every name, address and number on it is made up. The paper's words are grey bars. It is no picture of
the live app.

## The ask

2026-11-29, 15:42 UTC, in the asker's words:

> It's important to me that we offer the flow in documents where a user can upload a document and then
> use this tool to mark the places that if we were to send that document off someone could fill out I
> don't know exactly how the documents page should hold this and support this, but I think we should
> offer it

**The reading taken.** *This tool* is the Form Studio's page, rail and settings, which card #452 put
on main that morning. *A user* is someone in the office, not only a dev. *How the documents page should
hold this* is the question this card answers.

## What is true today

Read in the code on `main` at `a64493fbbb` and on prod, read only, at 15:50 UTC on 2026-11-29. Check
each again on the day.

- **The Form Studio is built on an uploaded PDF.** People → Contracts → Contract library → **Forms** →
  **+ New form from a PDF** (`src/components/contracts/formStudio/FormStudio.tsx`). It reads the file
  with pdf-lib, stores it in the private `contract-form-templates` bucket, and writes one
  `contract_form_templates` row. So the likely shape, a second door into what the studio has, is true.
  The door from a paper's words is the newer one.
- **The pages are drawn by pdf.js**, one canvas a page (`PdfPageCanvas.tsx`). A page of words and a
  scanned page draw the same way. Neither is read as text.
- **Fields are placed from a rail of kinds** (`FormKindRail`, `src/lib/forms/formKinds.ts`): a
  signature, initials, the date signed, the signer's own details, a text line, a tick box. A field is
  theirs or ours. Ours is the office section: filled in after they sign, by the four office roles
  (`complete-contract-form-office`).
- **To send it, the form is published** into a packet of the Contract Book with a name and an
  audience. Then **Send a paper** on Documents → Agreements finds it by name, picks who it is with,
  lists **What they will be asked** and fills in what we know ([`CONTRACT_FORMS.md`](../../docs/CONTRACT_FORMS.md)).
- **The signer fills the real page.** `/contract/accept` draws every page at the screen's width, with
  one field at a time under it on a phone (`ContractFormFill.tsx`). A form drawn from a paper's words
  shows those words as text. An uploaded PDF has no words to show, so on a phone its print is small.
- **The filled copy is kept.** `accept-contract` writes the answers onto the PDF, locks it, and files
  it as `contract-form-pdfs/<copy id>/signed.pdf`. The signer is emailed the same file. The paper is a
  line on Agreements, and its record opens the file and offers their details to our records.
- **Who may do it, on prod.** The Forms tab shows for a dev and the controller
  (`canUseContractFormStudio`). The table lets both write. The bucket's one policy is
  `Devs manage contract form templates`, which is `is_dev()` alone. So the controller sees the tab and
  is refused the upload and the open. This answers the first unchecked line of card #452.
- **No limit is set.** The two buckets have no size limit and no list of file kinds. The studio takes
  `application/pdf` alone and checks no size. A PDF that pdf-lib cannot read gets a hint written for a
  dev.
- **Who opens the signed file.** A dev, the controller, a pay-approved owner, and an estimator for an
  outside company's paper (`_shared/contractFormPdfGate.ts`). An assistant reads the line and is
  refused the file, because a form can hold a tax number.
- **On prod there are ten forms**, all published, the longest six pages. None is a draft.

## What is missing

1. **A door on Documents.** The upload is in a library window, on a tab named Forms.
2. **One road.** Today it is four places: the studio's list, its editor, its Publish panel, then
   Send a paper. The first asks for a revision and a paperwork type. The third asks for a packet and
   an audience.
3. **A place the uploads are listed.** Nothing on Documents says what was uploaded, what is still a
   draft and what is out.
4. **A check before it goes.** Nothing says *no signature is placed* or *nothing is marked*.
5. **The office's roles.** Only a dev can store the file.
6. **Other files.** A photo of a page is turned away. So is a Word file, with no way forward said.
7. **A limit said in words.** The signing fills the file on our server inside two seconds of work, so
   a file can be too big to sign, and nothing says so at the upload.
8. **Reading a page on a phone.** A page that is a picture cannot be shown as text.

## The design

**The door.** Documents → Agreements has two presses today, **Send a paper** and **Contract
library**. A third, **Upload a document**, sits beside them for whoever may act on Agreements. The
paper step of Send a paper says *Not here? Upload a document…* under its list.

**One window, four steps.** A strip across the top reads *Upload · Mark the places · Check · Send*.
**Save for later** closes it at any step and keeps a draft.

1. **Upload.** Drop a file or choose one. A PDF is read and the window says its pages. A photo, JPG or
   PNG, is made into a page in the browser. A PDF that has fields of its own says how many and offers
   **Use its fields**. A Word file is turned away: *In Word press File, then Save as, then PDF.* A file
   past the limit says its size, the limit and what to do. The name comes from the file's name and is
   changed where it sits. Nothing else is asked.
2. **Mark the places.** The Form Studio's editor, opened in place: the page in the middle, the kinds
   on the left, the pressed field's settings on the right. Press a kind, then press the page. Orange
   is theirs. Blue is ours, filled in after they sign. On a phone the kinds are a row over the page
   and the settings sit under it. The builder's extras, Import JSON, Merge into digits, Replace PDF,
   move under **More**.
3. **Check.** The window reads it back: the pages read, the places marked, how many they must fill and
   how many they can skip, and whether a signature is placed. **See it as they will** opens the
   signer's page in sample mode, where nothing is sent or kept. A document with no place marked cannot
   go. One with no signature on the page can, and the window says the signature is still taken and
   kept on the record.
4. **Send.** **Keep it and send…** keeps the document and hands it to today's Send a paper window at
   *Who is it with?* From there nothing is new: the party, the signer, **What they will be asked** with
   our values filled in ahead, and **Send email**.

**How Documents holds it.** A list on Agreements, **Documents you uploaded**, above the ledger. One
line a document: its name, its pages, its places, and where it stands, *Draft*, *Ready to send*,
*Out with 2*, *Signed by 3*. **Open** goes back to the marking. **Send to…** sends it to someone else.
Each copy sent is a line on the Agreements ledger, as a paper is today.

**Under it.** An uploaded document is a form: one `contract_form_templates` row with `doc_type`
`agreement`, its file in the templates bucket. Keeping it publishes it as one Book entry in a packet
named *Uploaded documents*, made the first time. That is why every door that exists keeps working with
no new send code. No new table.

**The signer's side.** The page they sign is the page that was uploaded. On a phone, **Read the page
larger** opens the page at twice the width to pan across, with the place being asked still lit. The
walk, the address block, *We filled this in*, **Check your answers** and the signature are as card
#452 built them.

**Afterwards.** The filled copy is `signed.pdf` on the copy's row, opened from the line's record by
**Open the filled PDF**. The signer has the same file by email. Their details are offered to our
records and nothing is saved until the office presses.

## What to question in this design

- **A list on Agreements makes the tab longer.** It folds shut when it holds nothing in draft.
- **Every upload is kept.** A one-off sits in the list after it is signed. The pick below lets it be
  archived off the list, never deleted while a copy is out.
- **A Word file is the likeliest thing someone has.** Turning it away with three presses to follow is
  honest, and it is a step the person did not want.
- **The words on a scanned page cannot be searched**, so **Find a file** will not find it by a clause.
- **A photo taken at an angle stays at an angle.** The app does not straighten it.

## The calls that are the owner's

**Picked by the person, 2026-11-29.** The managing session put the seven calls on a sheet with the picks
and the mock-up and asked *Take every pick on the sheet of six?* The answer: "Yes, every pick". Call 5
was asked on its own row, *May the office open a signed form's file, when it asks for no hidden number?*,
and its pick, yes, was taken with the rest. So each pick below stands as *picked by the person,
2026-11-29*. Call 5's build is the `nda-flow` thread's, as its gap G12, since
`open-contract-form-pdf` is on the NDA road. It is no longer a PR of this card.

1. **Where does the door sit?** Pick: on Agreements, as a third press. A tab of its own is one more
   tab on a page with twelve. The Document builder is a dev's.
2. **Who may upload and mark?** Pick: the office, who act on Agreements today: the owner, an
   assistant, the controller and a dev. It owes one migration. PR 1 ships for a dev first.
3. **Kept, or sent once?** Pick: every uploaded document is kept and can be sent again. A one-off is
   the same thing sent once, and can be archived off the list.
4. **Which files?** Pick: a PDF, and a photo as JPG or PNG. A Word file is turned away with how to
   save it as a PDF.
5. **Who opens the signed file?** Pick: the office, when the document asks for no hidden number. One
   that does keeps today's gate. It owes one function deploy.
6. **How big?** Pick: 10 MB and 25 pages, said in the upload's own words. The true ceiling is measured
   in PR 1 on a scanned file, and the limit is set under it.
7. **How does a signer read it on a phone?** Pick: the page itself, opened larger. Words pulled out of
   the file read better, and what they read could then differ from the page they sign.

## Honest limits

- **A value of ours that changes with each send is not built.** *Printed words* are the same on every
  copy. A value filled in ahead can be changed by the signer. A value the signer cannot change is a
  later step, in `accept-contract`.
- **Ours comes after theirs.** A field of ours is the office section. With one on the page, the
  signer's emailed copy waits for it. Whether the office step then sends it was not read.
- **One outside signer.** A second is not in card #452 and is not here.
- **A PDF behind a password, or one pdf-lib cannot read, is turned away.** The words say to print it
  to a PDF and upload that.
- **Marking on a phone was not tried.** The mock-up places a field by a tap. PR 2 tries the real
  editor by touch, and says so if sizing a field stays a desk job.
- **A sent copy does not change.** Marking a document again changes the next copy sent, not one out.

## Where it plugs in

| What | Exists | New |
|---|---|---|
| The door | `DocumentsAgreementsTab.tsx`, `AgreementsSendPaper.tsx` (`startOn`), `AgreementsContractLibrary.tsx` | **Upload a document**, and *Not here?* on the paper step |
| The upload | `createFormTemplate`, `readPdfFields`, `mergeDraftedFields`, `pdfLoadHint` | A kernel for the file: its kind, the limit, the name, the refusal's words, a photo made into a page |
| The marking | `FormStudioEditor.tsx`, `FormKindRail`, `FormBoxLayer`, `FormBoxInspector`, `formStudioState.ts` | A plain mode: the four steps, **More**, **Save for later** |
| The check | `askedBoxes`, `validateFormSchema`, `ContractFormFill` | A kernel that reads the schema back in words, and a sample mode |
| Keeping it | `publishFormTemplate`, `bookEntryForForm` | The packet *Uploaded documents*, made once |
| The list | `listFormTemplates`, the Agreements ledger's reads | A kernel for where a document stands, and its lines |
| The roles | `canActOnAgreements`, the table's policies, the bucket's policy | The office's four on the table and the bucket |
| The signer's page | `ContractAccept.tsx`, `ContractFormFill.tsx`, `PdfPageCanvas.tsx` | **Read the page larger** |
| The signed file | `open-contract-form-pdf`, `_shared/contractFormPdfGate.ts` | The office, for a form with no hidden number |

## The plan

Five PRs, smallest shippable first. Each carries its release note, its fragment, and the guide and
docs its change touches. *Owes* says what the PR needs on prod after its merge.

1. **The door and the upload (S). Built, v2.8911.** **Upload a document** on Agreements, the file kernel with its
   tests, a photo made into a page, the limit, and the editor opened in place on the new document.
   Shown to who can store a file today. The scanned file's signing time is measured here. Client only.
   *Owes:* nothing.
2. **One window, four steps (M). Built, v2.8925.** The strip, the editor's plain mode, the check kernel, **See it as
   they will**, and **Keep it and send…** into Send a paper. The guide *upload a document and mark
   what someone fills in* shipped with PR 1 and is amended here. Client only. *Owes:* nothing.
3. **Documents you uploaded (S). Built, v2.8929.** The list on Agreements, its state kernel, **Open**, **Send to…**
   and **Delete…** on a draft. **Archive** was left out: a retired form means nothing to the app today. Client only. *Owes:* nothing.
4. **The office is let in (S). Built: the migration in its own PR, #10335, and the press as v2.8933.** One migration: the table's insert, update and delete, and the
   bucket's policy, for the owner and an assistant beside the controller and a dev. The client works
   on either side of the push, since a refused store says its reason. *Owes:* one `supabase db push`.
5. **Read the page larger (S). Built, v2.8935.** On the signer's page, under 760 px. Client only. *Owes:* nothing.

Dropped from this train: **the office opens the signed file**, call 5's build. The person said yes to
it, and the `nda-flow` thread builds it as its gap G12.

**Drawn on the card and left out of the build, each a small step later:**

- ***Not here? Upload a document…*** under Send a paper's list. It was left out so the train changes nothing in the
  send's own window, where the `nda-flow` thread builds.
- **Archive** on a kept document. A retired form means nothing to the app today, so a kept document stays on the
  list. A draft nobody was sent has **Delete…**.
- **A HEIC photo.** It is turned away with *Save it as a JPG and upload that.*

**Not checked on prod, each for the first sitting:** the push's read-back by role, that a phone's camera roll hands
the picker a JPG, and the size at which a signer's phone draws 25 scanned pages without a wait.

Not in this train: a Word file made into a PDF, a value of ours locked at the send, a second outside
signer, and a tab of its own.

The `nda-flow` thread builds in the same folders. PRs 1 and 2 change `FormStudioEditor.tsx` by one
prop and add files under `src/components/documents/`. PR 5 changes `ContractFormFill.tsx`. No PR
changes the field model.

**Measured in PR 1.** A scanned file of 14 pages and 9.5 MB takes 15 to 30 ms of CPU to fill, lock and
save, and one of 25 pages and 17 MB about 50 ms, with pdf-lib in Node on a Mac. So the limit of 10 MB
and 25 pages stands well under what the signing can take. It was not timed on the edge itself.

## How to verify

On ZZ Test rows alone, nothing sent to a real address, every row named and taken back at the end.

1. **Upload.** On Documents → Agreements press **Upload a document** and choose a one-page made-up
   PDF. The window says one page. Name it *ZZ Test fill-in*. Choose a `.docx` and a file past the
   limit: each is turned away in words, and nothing is kept.
2. **Mark.** Press **Legal name** and press the page. Then **Mailing address**, **Signature** and
   **Date signed**. Make the address one they can skip. Remove the signature and open **Check**: it
   says no signature is placed. Put it back.
3. **Send.** Press **Keep it and send…**. Pick the ZZ Test supply house with a rep on file. Read
   **What they will be asked** and send to a sink address. The list reads *Out with 1*.
4. **Sign.** Open the link at 375 px. Press **Read the page larger** and pan. Walk the fields and
   sign. The list reads *Signed by 1* and the ledger's line reads *Signed*.
5. **Kept.** Open the record and press **Open the filled PDF**. Each answer sits in its place.
6. **Roles, after PR 4.** As an assistant's Sample account, the press shows and the upload stores. As
   an estimator, no press.
7. **Take back.** Take the paper back, archive the document, delete the form, and name what a session
   cannot delete.

## Run 24's walk on the live site (2026-12-06)

Walked whole by `walking-2` on the live build at v2.9415, the seven steps of *How to verify*, on ZZ Test names.

- Step 1, upload: passed. A Word file and an 11 MB PDF were each turned away in words ending *The app kept nothing.* A one-page PDF read *Read. 1 page.* **Mark the places** was dead until then.
- Step 2, mark: passed. Four places put down, the signature taken off and put back, and **Check it** said the right thing each time.
- Step 3, send: passed, though the email itself did not go. The window said *The email did not go. The paper is made and its link works.* The mail provider refuses an example.com address, so this step's sink address cannot be one.
- Step 4, sign: passed, signed out at 375 wide by a made link. No sideways scroll, **Read the page larger** pans in its own frame, the walk of two asks, **Check your answers**, signed.
- Step 5, kept: passed. Each answer sits where its box was marked. The record's press is named **Open signed PDF**; this card calls it *Open the filled PDF*.
- Step 6, roles: passed. The sample Assistant has the press and the upload stores. The sample Estimator has no press.
- Step 7, take back: as far as the app goes. A signed paper has no **Take back** and the kept document has no **Delete…**. Two ZZ Test rows stand that no press deletes, named in the walker's note.
- Finding 981: after the send window closed, the document's line still read *Ready to send* until a reload. Mended as v2.9416 and waiting to merge when this was written.

Nothing of the walk is left for a walker. The card is not retired here: finding 981's mend owes its look.

## Run 24's looks after the walk (2026-12-06)

- Finding 981's mend (v2.9416, #10944) passes on the live build, 21:57 to 21:59 UTC: a send window closed with nothing sent left the line as it was, and one closed after the paper was made read *Signed by 1 · Out with 1* with no reload. The editor's **Keep it and send…** opens the same window, so the one look covers both roads.
- That look met finding 984: after **Take back the paper** the same line went on reading *Out with 1* until a reload. Mended in v2.9419 (#10947).
- Finding 984's mend passes on the live build at 22:42 UTC: after **Take back the paper** the line read *Signed by 1* alone with no reload.
- By the walker's reads that was the card's last look: the seven steps, 981 and 984 have all passed. The card stays open only for the two questions below.

## Questions for the person (run 24)

**1. Should ‹ Close on the editor ask before it drops unsaved marks?**

With places marked and not saved, **‹ Close** closes without a word and the list then reads *0 places*. Seen by `walking-2`.

- **Ask first: Keep marking, or Close and lose the marks.** *The pick.* Marking a page is a few minutes' work, and nothing says it is gone.
- Leave it, if **Check it** and **Keep it** are meant as the only way the marks are kept.

**2. Whose documents does *Documents you uploaded* list?**

The list is headed *Documents you uploaded*, and the sample Assistant's list held the dev's document too.

- **Rename it to say it is the office's list, such as *Uploaded documents*.** *The pick.* One shared list is what the office needs, and the heading should say so.
- Keep the heading and list only the reader's own.

**Seen and left.** The upload window's name field has a placeholder and no label tied to it. The page jumps 49 px down while a kind is armed and back when it is placed.
