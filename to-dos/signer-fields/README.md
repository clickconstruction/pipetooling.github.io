---
name: "Fields a signer fills in: a paper's builder places them, and an outside signer's details land on the paper and are offered to our records"
number: 452
group: close
status: asked 2026-11-29 · read in the code the same day, in run 10 · designed and drawn the same day as a working mock-up · the owner's word the same day, on seeing it, *pretty good in concept* and *you should build it All, and let me know when it is live* · the picks stand as the defaults he built on · built the same night as six PRs · on main the same morning: v2.8868 as #10261 at 07:37 UTC, and v2.8885, v2.8887, v2.8890, v2.8892 and v2.8895 together inside #10282 at 10:38 UTC · its one migration, 20261129061600, pushed by the database lane at 10:40 UTC and read back · the other doors built 2026-12-07 as v2.9439 (a roster person's own form) and v2.9443 (a site's ask), and the match for someone on no list the same day as v2.9441 · the four steps at the head of *How to verify* walked on the live site 2026-12-06 in run 24, all a pass · v2.9439 and v2.9441 seen on the live site 2026-12-07 by the walker of run 26, both a pass, and the four faults those looks met mended and passed the same day (v2.9455, v2.9456, v2.9457, v2.9458) · v2.9443's look not made, since the only ZZ Test development's ask window lists real supply houses · 2026-12-16: the three calls of run 26 answered, each at its pick
summary: >
  The owner likes how a document tool he uses lets the builder of a contract place its signature
  fields, and wants ours to work that way and go further: the builder also places fields the
  outside signer fills in about themselves, a legal name, a title, a mailing address, a phone, for
  a company or a person who has no account with us. Today no builder of a worded paper has a field
  of any kind. The signing page adds one fixed signature block under every paper. The one place a
  field can be placed is the Form Studio, on an uploaded PDF, by a dev or the controller. This card
  is one field layer for both: the same kinds, the same settings and the same walk for the signer,
  set in the sentences of a worded paper and drawn at a spot on a PDF. What the signer writes lands
  on the signed copy and is offered to our records, never saved over them.
next: Make a second ZZ Test development whose only company is the ZZ Test supply house, and look at v2.9443, a site's ask, there. Then what is left under *Where it stands*.
size: L, built; left: the live walk
blocker: None. An attorney's read of the paper's words comes before a real paper is sent, as for any paper.
opinion: build — most of the engine exists in the Form Studio and the signing page, and the part the owner asked for, an outside signer's own details, is small on top of it
---

# Fields a signer fills in (#452)

**Answered · 2026-12-16.** The three calls under *Run 26's looks* stand at their picks, on the word of the person at the keyboard on 2026-12-16, *All as recommended*, to the decision list of that day: a second ZZ Test development is made for the look, and both screens stay as built.

The mock-up is [mockup.html](mockup.html), beside this card. It works: the builder's kinds, spots and
settings, and the signer's walk on a phone and at a desk, all run from the page. The same page is
shared as an Artifact: *Signer Fields Mock-up* — https://claude.ai/artifact/GG1d89kMLzvV2zAbHo9LCF

Every name, address and number on it is made up. No clause wording is on it. It copies no other
product's name, logo or screens. It takes a pattern: the paper in the middle, kinds of field beside
it, a field coloured by the party it belongs to, and a signer walked through one field at a time.

## Where it stands

**Live now:** all of it, on main since 10:38 UTC on 2026-11-29. #10261 landed alone. The other five landed together inside #10282, since a stacked PR cannot ride the merge queue behind the one below it and one at a time was five queue rounds.

| PR | What a person can do |
|---|---|
| #10261 | In the Form Studio, press a kind of field and press where it goes. The kinds include the signer's own details: a legal name, a company, a title, a mailing address, a phone, an email and a number kept hidden. A box takes the colour of whose it is. |
| #10269 | A signer fills an address as six short lines, gets the right keyboard for a phone and an email, sees *We filled this in* on a value we sent, and reads **Check your answers** before signing. A wrong shape holds the signing. |
| #10273 | **Send a paper** lists **What they will be asked** for a form and fills in what we know of the company and the signer. The office changes a value where it sits. |
| #10277 | A signed form's record shows **Their details and our records**: each answer beside what we have, as *new*, *same*, *differs* or *stays on the paper*, with one counted press that adds what is new. |
| #10280 | **+ New form from a paper's words** turns a paper in the Contract library into a form with the other side's fields placed. The signer reads its words as text on a phone. |
| #10282 | The send keeps what a form opened with, and the signed record says beside each answer *as we sent it*, *they changed it* or *they typed it*. Its one column, `form_sent_values`, is migration `20261129061600`. The client works on either side of its push. |

With all six on main the ask is whole: write an NDA in the Contract library, make it a form with the other side's fields, send it with what we know filled in, they read it, fill it one field at a time and sign, and the office adds what is new to their record.

**What changed from the design below, and why.**

- **A paper of words gets its fields by being drawn onto pages**, not by fields set inside its sentences. The design picked fields in the words. Reading the code showed that road needs new signing code in two functions and a migration, and that the app already draws forms and their boxes together for the forms it authors itself. So the words are drawn onto letter pages with a rule and a box for each thing asked. It needs nothing on prod and it is the pattern of the tool the owner likes. The signer's phone gets the words as text above the page, which was the reason to prefer fields in the words. A field inside a sentence can still be built over this.
- **Two details have no home that the design gave them.** A supply house rep's role is one of three jobs the app routes mail by, never a title. A customer's own row keeps no phone. The card on the signed record says *stays on the paper* for the first and sends the second to the person on file.
- **The eleven PRs became six**, since the signer's page, the send and the offer needed nothing new on prod, and only the last one owes a push.

**Left to do.**

1. **The live walk.** The four steps at the head of *How to verify*, on ZZ Test rows and a sink address.
2. ~~**The other doors that send a paper.**~~ **Built 2026-12-07.** A roster person's first send of a form shows **What they will be asked**, on People → Contracts and in **Send a paper** (v2.9439): the roster's own lines say so, and the rest can be filled in ahead. A site's **Ask every outside company on this site…** sends a form with what the company's record says filled in (v2.9443). Its window shows no list: nothing is typed there, and the fill is what the record knows.
3. ~~**Someone on no list.**~~ **Built 2026-12-07 as v2.9441.** The card on the signed record looks for them on file by the email they wrote, then by the phone, names up to three matches, and ties the paper to one on a press. **Add to a list** stays beside it. Left unbuilt and said in the fragment: a company that only looks alike by name is not offered, and the details go to the record by the card's own **Add** press after the tie, not with it.
4. **Not checked on prod, each to read in the first sitting:** that the controller's role may upload to the form templates bucket, and which of the office's roles each record's own policy lets write an address, a phone, an email and a title.
5. **Not in this card:** our own signature (card #412), a second outside signer, a field inside a sentence, and a tax number, which stays on the W-9.

## The ask

2026-11-29, about 06:05 UTC, in the owner's words:

> I would like to upgrade documents in the app such that just like when a person is building the signature fields for a contract using Dock U seal, which I'm a huge fan of the UI of, They can also add that person's information and address and whatnot to a contract they are signing with us, if they are a foerign entity that does not have an account. Can you help me come up with what this w could work like, what this could look like, and would you mind sharing it with me?

**The reading taken.** *A foreign entity that does not have an account* is read as any company or
person outside ours who has no sign-in: a vendor, a supply house, a trade company, a GC, an owner. It
is not read as a company in another country. The design allows for that reading too: the address block
has a Country line, and the Number field has no fixed shape. Call 1 below asks which was meant.

## What is true today

Read in the code on `main` at `f1dc0b4e9b` on 2026-11-29. Check each again on the day. The `nda-439`
thread walked the same road with pictures that day; its note is outside the repo, and its findings
that matter here are folded in.

- **No builder of a worded paper has a field.** A paper written by hand (**Add Contract**), a kept
  paper and a paper built from settings are words alone. The signing page adds its own block under
  every paper: **Your name**, **Type** or **Draw**, two boxes to tick, **Submit signature**
  (`src/pages/ContractAccept.tsx`, `ContractAcceptSignatureForm.tsx`).
- **The Form Studio already places boxes on a PDF.** People → Contracts → Contract library →
  **Forms**, for a dev and the controller ([`CONTRACT_FORMS.md`](../../docs/CONTRACT_FORMS.md)). A box
  has a type (`text`, `digits`, `checkbox`, `signature`, `date`, `constant`), a label in English and
  Spanish, a help line, *required*, *sensitive*, a prefill from the roster and a party: the signer, or
  the office, who completes its half afterwards. The schema is `FormSchema` in
  `supabase/functions/_shared/formSchema.ts`.
- **The signer's page already walks a form on a phone.** Under 760 px `ContractFormFill` shows one
  box at a time with Back, Next and a count (`lensSequence`, `fillProgress` in
  `src/lib/forms/formFillState.ts`). At a desk it shows inputs over the whole page.
- **A sensitive answer is never kept in a row.** It is masked once typed, written into the signed
  PDF, and only its last four are kept (`form_hints`). The W-9's tax numbers work this way.
- **A paper is with a party and signed by a signer, and they are two things**
  (`src/lib/contracts/paperParty.ts`). The party is a record: a customer, a supply house, a trade
  company, or someone on no list yet. The signer is a name, a title and an email kept on the paper,
  with the business they sign for in words. **Send a paper** takes **Someone not in any list**, and a
  line tagged *Not on a list* carries **Add to a list** (v2.7998).
- **What a signature records:** the typed name, the exact time, the IP address and the browser the
  signing came from, whether it was typed or drawn, and the consent words the page showed
  (`accept-contract`, the `esign_consents` table).
- **What does not exist:** a field in a worded paper, a field kind that means *the signer's address*,
  a prefill from an outside party's record, a way for an answer to reach a record, our own signature
  on a paper (card #412), a second outside signer, and a press that shows the builder what the signer
  will meet.

## How it works

**One field layer, two ways to place it.** A field is one record whatever paper it is on: its kind,
whose it is, what the signer reads, a help line, must or may, what we fill in ahead, and whether the
answer is offered to our records. In a paper of words it sits in a sentence and moves with the words.
On an uploaded PDF it is a box drawn at a spot. The kinds, the settings and the signer's walk are the
same in both.

**Who places fields, and where.** Whoever writes a paper in the Contract library today: a dev, the
owner, an assistant and the controller. The paper's Add and Edit windows get a **Fields** view: the
paper in the middle, the kinds on the left, the pressed field's settings on the right. Press a kind,
then press a spot in the paper. The Form Studio keeps its own window and its two roles, and gets the
same kinds and colours. The worded paper comes first because that is where an NDA is written. On a
phone the builder lists the fields and changes their settings; drawing a box on a PDF page stays a
desk job.

**The kinds.**

| Group | Kind | What the signer does |
|---|---|---|
| Signing | Signature | Types or draws it. Always the last step. |
| Signing | Initials | Types two or three letters beside a clause. |
| Signing | Date signed | Nothing. The page fills in the day. |
| About the signer | Legal name | Types the name on their tax papers. |
| About the signer | Company | Types the name they trade under. |
| About the signer | Title | Types their job at the company. |
| About the signer | Mailing address | Fills one block: street, suite, city, state, ZIP, country. |
| About the signer | Phone | Types digits, set out as a phone number. |
| About the signer | Email | Types an address, checked for its shape. |
| About the signer | Number | Types a licence or registration number. Shown as dots, kept in the PDF alone. |
| Anything else | Text | Types one line. |
| Anything else | Tick box | Ticks it. |
| In one press | Signer's block | A signature, a name, a title and the date, set at the foot. |

**Whose a field is.** Every field belongs to one party, and takes that party's colour. **Us**: filled
before the paper goes, read by the signer and not changed. **Outside signer**: no account, signs from
a link. **A second signer** is drawn and is not in the first build. A party that owns no field is
asked nothing.

**Must or may.** A field is one the signer must fill, or one they can skip. The signer's page says
*can skip* on the field and its Next press reads **Skip** while it is empty.

**Filled in ahead.** A field can start with a value we know: from the record the paper is with (its
name, its address, its phone), from what the office typed in the send window (the signer's name, title
and email), or from words the office types for this one send. The send window lists what they will be
asked and shows each value underlined, to change in place before it goes. The signer's page says *We
filled this in. Change it if it is wrong.* The signer can always change it. A Number is never filled
in ahead.

**What the signer sees.** A link, no sign-in, a light page, English and Spanish where the paper has
both. On a phone: the paper on top with the current blank lit, and a card under it with the question,
its help line, the input, **Back** and **Next**, and a count such as *3 of 7* with a bar. The address
is one step with its six lines on one card. After the last field comes **Check and sign**: every
answer in a list with **Change** beside it, the two consent boxes the page has today, and **Sign and
send**. Then *Thank you*, and the signed copy by email as a PDF. At a desk the paper stays whole on
the left and the list of fields sits on the right with a tick beside each one done; a press on any
blank jumps to it. A paper that asks three things or fewer shows them on one card with the signature
and skips the walk.

**What is recorded.** As today: the typed name, the exact time, typed or drawn, the IP address and
the browser, and the consent's words. New: every answer, and beside it whether it is *as we sent it*,
*they changed it* or *they typed it*, which needs what we sent kept beside what came back.

**Where the answers go.** Onto the signed copy first: a worded paper is frozen with the answers set
into its sentences, and a PDF has them written into its boxes, as a form's are today. Then the signed
record shows a card, **Their details and our records**, with one row a detail: what they wrote, what
we have, and one of four words.

- *new*: we had nothing. Ready to add.
- *same*: nothing to do.
- *differs*: held until someone presses **Keep ours** or **Use theirs**.
- *stays on the paper*: we have no place for it. A legal name is one, since a record keeps one name.

One press, **Add N new details**, adds what is ready and says what it held. Nothing reaches a record
before that press.

**The match rule.** A paper is sent to a record, so most of the time there is no guess: the paper's
party is the record. For **Someone not in any list** the app looks for the signer's email, exact and
without regard to capitals, then their phone by its last ten digits. A match by either is named and
waits for a yes, as the send window does today for a typed address it knows. A company name that only
looks alike, with *LLC*, *Inc* and punctuation set aside, is shown as a maybe and is never picked for
the office. With no match the card offers **Add to a list**, and the details come with the new
record. A Number is never used to match, since it is not kept.

**A paper of words and an uploaded PDF.** In a worded paper a field is a marker in the body, placed
where the caret is, and the signed copy reads as one sentence with the answer in it. On a PDF a field
is a box with a place and a size on a page, and the answer is drawn there. A worded paper is never
turned into page pictures to place boxes on: a changed clause would leave every box below it on the
wrong line, and a phone would have to zoom.

**Secrecy on a site (#439) and the papers a job asks for.** A site's **Ask every outside company on
this site…** sends each company the paper ticked **Secrecy agreement**. With fields on it, each
company's signer fills in their own details as they sign, and the proof packet can name each company
by the legal name it signed under. No field is filled from the site, so a link that goes astray tells
nothing about the place, and the code name rule is untouched. A Number never reaches the packet. When
our own people meet **Read and sign** for a job, their name and email are known, so the walk asks
them only what is still empty.

## The options, and the pick of each

**1. Where a field sits on a paper of words.** *In the words* (the pick) or *on a picture of the
page*. In the words, a changed clause moves the field with it, the paper reads right on a phone, in
print and in Spanish, and the signed copy reads as plain sentences. On a picture of the page it feels
most like the tool the owner likes, and it breaks on the first edit. An uploaded PDF keeps boxes by
position, because its pages do not move.

**2. How the signer fills it in.** *One field at a time* (the pick) or *one long form*. One at a time
fits a phone with the keyboard up, says how much is left, and keeps the paper in view. One long form
is quick at a desk and a long scroll on a phone. At a desk the pick gives both: the walk, and a press
on any blank.

**3. What happens to their answers.** *Offered, and the office says yes* (the pick) or *saved by
itself when they sign*. A stranger's typing should never change a real record by itself, and anyone
holding the link could otherwise change where our mail to a company goes.

**What to question in this design.**

- Two ways to place is one more thing to learn. One way alone fails either the worded paper or the PDF.
- A blank inside a clause makes each signer's paper read a little differently. The signed copy must
  freeze the words with the answers in them, and an attorney should read where blanks may sit.
- The walk adds presses on a short paper, so three fields or fewer skip it.
- Nothing proves the signer may sign for the company. The tick box records that they said so.

## The calls that are the owner's

**The owner's word, 2026-11-29, on seeing the mock-up:** "I think what you propose is pretty good in
concept. We should continuously ask ourselves is this the best we can do? and you should build it All,
and let me know when it is live." He answered no call one by one, so each pick below is the default
the train was built on (*picked on the default, run 10*). Two are truly his and can still be turned:
call 2, whether a contract may ask for a tax number, built as no, and call 3, whether an answer reaches
a record without the office saying yes, built as never. Call 4 was built the other way round, the PDF
road first, for the reason under *Where it stands*.

1. **Does *foreign entity* mean any outside company, or one in another country?** Pick: any outside
   company or person. The address block takes a country either way.
2. **May a contract ask for a tax number at all?** Pick: no. A W-9 already asks for it and keeps it
   out of our records. The Number field stays for a licence or a registration number.
3. **Do their answers reach a record by themselves, or after the office says yes?** Pick: after the
   office says yes, one press for all that is new.
4. **Which builder gets fields first?** Pick: a paper of words in the Contract library. The PDF road
   gets the new kinds earlier in the train only because its engine is already there.
5. **Do we keep a legal name beside our own name for a company?** Pick: not yet. It stays on the
   paper and on its line. A column for it is a small step later.
6. **Who may place fields?** Pick: whoever writes a paper in the Contract library today. No new role.
7. **A second outside signer, and our own signature?** Pick: after this train. Our signature is card
   #412 (`to-dos/company-signs-a-paper/README.md`), and a second signer rides on what it builds.

## Honest limits

- **Our own company does not sign.** A field of ours is words we fill in, never our signature, until
  card #412 is built.
- **A paper built from settings is last.** It cannot be emailed to an outside person today; its words
  are kept as a plain paper first (card #451). Fields come to the hand-written and the kept paper, and
  a built paper gets them by being kept.
- **Spanish is uneven.** A field's label and help carry Spanish, as a form's do. A hand-written or
  kept paper is English alone today, so its words stay English around a Spanish label.
- **Three records have no place for some details.** No table keeps a legal name beside the name we
  use. A customer's person has no title. Those details stay on the paper and are said so on the card.
- **An address is not checked.** The page checks that the lines are filled, not that the place exists.
- **A field in a sentence can lose its place.** Delete the sentence and the field has nowhere to sit.
  The builder says so before Save: *1 field has no place in the paper.*
- **A paper already out does not change.** A sent copy keeps the fields it was sent with.
- **The IP address is what the signing function sees**, as today. Behind a company's network it is
  the network's.

## Where it plugs in

| What | Exists | New |
|---|---|---|
| The field's record | `FormSchema` and `FormBox` in `supabase/functions/_shared/formSchema.ts`, with `party`, `required`, `sensitive`, `prefill`, `labelEs` | An optional `detail` on a box (the kinds under *About the signer*), the address as a set of boxes the walk shows as one step, prefill sources for an outside party |
| Placing on a PDF | `src/components/contracts/formStudio/` (`FormStudioEditor`, `FormBoxLayer`, `FormBoxInspector`), `src/lib/forms/formStudioState.ts` | The kinds as a rail by group, a box coloured by its party, the settings in plain words |
| Placing in words | Nothing. A body is `book_body_html` with `book_body_format` on a Contract Book entry (`ContractBookModal.tsx`) | A marker in the body, a `fields` list on the entry, and the kernel that reads them (`paperFields`) |
| The signer's page | `src/pages/ContractAccept.tsx`, `ContractFormFill`, `FormFillOverlay`, `lensSequence`, `ContractAcceptSignatureForm` | Blanks in a worded paper, the address as one step, *We filled this in*, **Check and sign**, the desk's list, the three-or-fewer rule |
| The send window | `ContractSendWindow.tsx`, `AgreementsSendPaper.tsx`, `paperPartyPick.ts`; an office surface can seed `form_values` on the unsent row (v2.3062) | **What they will be asked**, with each value to change in place |
| The functions | `send-contract-for-signature`, `get-contract-for-signer`, `accept-contract`, `_shared/personPaperPdf.ts`, `_shared/fillFormPdf.ts` | Prefill from a party, what we sent kept beside what came back, a worded paper frozen with its answers, the PDF printing them |
| The signed record | `PersonContractSignedRecordModal.tsx`, `src/lib/forms/formRecord.ts`, `form_values`, `form_hints` | **Their answers** with the three words, and **Their details and our records** |
| The match and the write | `findPartyContacts`, `addressLookUpVerdict` (`paperPartyPick.ts`), **Add to a list** (`paperPartyList.ts`, `PaperPartyAddToList.tsx`), `batchWords` | The offer kernel: a verdict a detail, the press's count, the write under each table's own policy |
| A site and a job | `SiteAskWindow.tsx`, `siteProof.ts`, `jobPapers.ts` | The legal name as signed on the proof, and the walk that asks our own people only what is empty |

## The plan

**As drawn before the build.** The five PRs under *Where it stands* are what was built. This list is
kept for the reasoning, and steps 3, 4, 6 and 8 were not needed.

A train of eleven, smallest shippable first. Each PR carries its release note, its fragment, and the
guide, glossary and edge docs its change touches. *Owes* says what the PR needs on prod after its
merge; a PR that owes a push or a deploy is armed only when the person who does it is at hand.

1. **The kinds, as a kernel (S).** `detail` on a box, the address set, the prefill sources for an
   outside party, and the three words for an answer (*as we sent it*, *they changed it*, *they typed
   it*). Pure, with tests. *Owes:* a redeploy of the functions that bundle `formSchema.ts`, so the
   drift check reads them level. No behaviour changes.
2. **The Form Studio's rail and colours (M).** The kinds by group, a box in its party's colour, the
   address placed as one block, the settings in plain words, **Who fills it**. Client only. *Owes:*
   nothing.
3. **The ground (S).** One migration, additive: what we sent kept on the copy, a worded paper's
   fields on the Book entry and on the copy as sent, and the entry's save function taking a fields
   list that defaults to nothing. No new table. *Owes:* `supabase db push`, then the types.
4. **The functions for a form (M).** The send keeps what we sent. The signer's function answers a
   party's prefill. The accept keeps both. *Owes:* a deploy of `send-contract-for-signature`,
   `get-contract-for-signer` and `accept-contract`.
5. **The signer's page for a form (M).** The address as one step, *We filled this in*, **Check and
   sign**, the desk's list, the three-or-fewer rule. Client only. *Owes:* nothing. **After this PR an
   NDA uploaded as a PDF can carry the outside signer's details end to end.**
6. **Fields in words, as a kernel (M).** The marker, the fields of a body, the body with its answers
   set in, a field with no place. Shared with the functions. Pure, with tests. *Owes:* nothing yet.
7. **The Fields view on a paper's Add and Edit windows (M).** The paper, the rail, the settings,
   **Who fills it**, and **See what the signer sees** in sample mode, where nothing is signed. Client
   only. *Owes:* nothing.
8. **The signer's page for a worded paper (M).** The blanks in the words and the same walk. The
   accept checks the answers, freezes the words with them in, and keeps the answers; the PDF prints
   them. *Owes:* a deploy of the three functions and of each one that bundles `personPaperPdf.ts`.
9. **The send window's ask (S).** **What they will be asked**, each value changed in place. Client
   only. *Owes:* nothing.
10. **The signed record (M).** **Their answers**, and **Their details and our records** with the
    match, the four words and the counted press. Client only if each table's policy lets the office
    write the detail; a detail it cannot write is held with that reason. *Owes:* nothing, or one
    small migration found on the day.
11. **A site and a job (S).** The proof names a company by the legal name it signed under. Our own
    people are asked only what is empty. Client only. *Owes:* nothing.

Not in this train: a second outside signer, our own signature (#412), and fields in a paper built
from settings before it is kept.

## How to verify

On ZZ Test rows alone, with the person's yes for each write, and nothing sent to a real address.
Each PR's fragment under `docs/recent-features/` ends in its own *Verify after merge*. The whole road
in one sitting, once the five are live:

- In the Form Studio press **+ New form from a paper's words**, pick a ZZ Test paper of words, type a
  made-up company name and make the form. Every field sits on its rule. Publish it into a ZZ Test packet.
- From Documents → Agreements press **Send a paper**, pick the form and the ZZ Test supply house with a
  rep on file. Read **What they will be asked**, change the legal name in place, and send to a sink address.
- Open the link at 375 px. The words read as text. Walk the fields: the legal name says *We filled this
  in*, the address is six lines. Leave the email without an @ and press **Sign and submit**: it holds.
  Fix it, read **Check your answers**, sign.
- Open the signed record as the office. Read **Their details and our records**, press the counted
  press, and read the supply house's address. Open it as an estimator: no card.

The recipes below were written before the build, for the design as drawn.

1. **A PDF (after PR 5).** In the Form Studio make a form from a one-page sample PDF. Place a legal
   name, a mailing address, a phone that can be skipped, a signature and a date signed, all the
   outside signer's. Publish it. Send it from Documents → Agreements to **Someone not in any list**
   with a test address. Open the link on a phone at 375 px: one field at a time, the address as one
   step, the count, **Check and sign**. Sign. Read the record: every answer, the IP address, typed or
   drawn. Open the PDF and read each answer in its box.
2. **A paper of words (after PR 8).** In the Contract library add a paper with the sentence *This
   agreement is between us and*, a legal name field, and a signer's block. Press **See what the
   signer sees**. Send it to the ZZ Test supply house with a rep on file. Check the send window's
   list and change one value in place. Sign at a desk by pressing a blank out of order. Read the
   signed copy: the sentence reads whole with the answer in it.
3. **The offer (after PR 10).** On that signed record, read **Their details and our records**: one
   *new*, one *differs*, one *same*. Press **Add 1 detail** and read the supply house's record.
   Press **Keep ours** on the one that differs and read that nothing changed.
4. **Not on a list.** Send the same paper to a typed address the app does not know. Sign. The card
   offers **Add to a list**, and the new record has the address they typed.
5. **A field with no place.** Delete the sentence that holds a field and press Save. The builder
   says the field has no place, and saves nothing.
6. **Dark, and a phone.** The builder and the record in dark at 375 px. The signer's page stays light.

## Run 24's walk (2026-12-06)

The browser walker walked the four steps at the head of *How to verify* on the live build (client v2.9415), 21:17 to 21:40 UTC, on ZZ Test rows. All four pass.

1. A form made from a paper's words, six fields each on its rule, published.
2. **Send a paper**: *What they will be asked · 6*, the legal name changed in place, the send to an example.com address. The mail service refused the address and the window said the paper is made and its link works.
3. The link at 375 wide: the words read as text with no sideways scroll, *We filled this in* on the legal name, the address as six lines, an email with no @ held **Sign and submit** with its reason, **Check your answers** read right, signed.
4. The signed record as the dev and as the sample Assistant: *Their details and our records*, **Add 1 detail** pressed and read on Materials, then cleared again. As the sample Estimator: the answers, no card, no press.

Finding 982 came out of the walk: deleting a form made its signed paper's record read *No document content was stored*, with the signed PDF and the answers still on the paper's row. Mended in v2.9417 (#10945): the record keeps its **Open signed PDF** press and says the answers are in the PDF, and the Delete form window counts the signed papers made from the form before the delete. 
The mend passes on the live build, 22:41 to 22:45 UTC. The record of the paper whose form was deleted reads **Open signed PDF** and the new words, and the PDF that opens holds all five answers. The Delete form window read *1 signed paper was made from it* on one ZZ Test form and *2 signed papers were made from it* on another.
The walker did not read whether this card's older numbered looks were all made in earlier runs, so this is not called the card's last look.

## Run 24's questions, answered

The owner answered on 2026-12-07: build the picks.

1. **A deleted form's answers.** Left as it is: the record lists none and the PDF holds them.
2. **A form with signed papers may be deleted.** Left as it is: the window counts the signed papers first.
3. **The press reads *Add 1 detail*.** The live words stand, and the step in *How to verify* now says them.
4. **No line names what was added.** Left as it is.
5. **A bad email counts as filled until the press.** Left as it is: **Sign and submit** holds it with its reason.
6. **The Delete form window named a library document thought deleted.** Read on 2026-12-07 and it is not a fault. The library entry of that name was made again at 21:57 UTC on 2026-12-06, when the uploaded document was sent, so the window named a document that was there.

## Run 26's looks (2026-12-07)

Made by the browser walker of run 26 on the live site, on ZZ Test rows. The mail service refuses an `example.com` address now, so each send made its paper and its link and no email.

- **v2.9439, a roster person's own form: a pass.** The send window drew **What they will be asked**, **Fill it in** took a typed legal name, and the link opened with what was filled.
- **v2.9441, the match for someone on no list: a pass.** The signed record's card named the ZZ Test rep, and nothing was tied until the press.
- **v2.9443, a site's ask: not made.** On the only ZZ Test development the ask window lists real supply houses, two of them ticked with a rep's own address, and no ZZ Test company. One press there would email real reps a secrecy paper. Nothing was ticked and nothing was sent.
- **Four faults the looks met, each mended and passed the same day.** A desk never said *We filled this in* on a plain line (finding 996, v2.9458). The phone line said the roster fills it when the roster holds no phone (finding 997, v2.9457). The Form Studio's Republish window opened on the wrong audience (finding 998, v2.9455). The line on Agreements kept *Not on a list* after the tie (finding 999, v2.9456).

**Asked of the person, not answered yet.**

1. Where may a site's ask be tried? The walker's pick: it makes a second ZZ Test development whose only company is the ZZ Test supply house, and three ZZ Test rows stay.
2. A form signed at a desk now says *We filled this in* under each such line in **Check your answers** (v2.9458). Should the page itself mark the line too? The mend's pick: what is built stands.
3. A roster line the roster cannot fill now reads *Nothing on the roster. They type it.* (v2.9457). May the office fill it before the send? The mend's pick: what is built stands.
