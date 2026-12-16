---
name: "Sign off a QR code: a Leader shows a code, the person across from them signs on their own phone, and the Leader sees it land"
number: 458
group: ready
status: asked 2026-11-30 (UTC), in run 14 · read in the code the same day · drawn as a canvas of sixteen artboards, critiqued and redrawn as D the same day · the person picked D the same day and said to build all of it, A0 first · step 1 built, v2.9051 · step 2 built, v2.9054, pushed and deployed 2026-11-30 · step 3 built, v2.9064 · step 4 built, v2.9071, with no screen of its own · step 5 built, v2.9073 · step 6 built, v2.9078 and v2.9082 · none of steps 1 to 3 has been pressed on the live site by a person yet · walked on ZZ Test rows on the live site 2026-12-07 by the walker of run 26, each a pass: **Show the signing link** and its window, the code a person shows on a job (v2.9071, v2.9073, v2.9078) and the printed code (v2.9112, v2.9126, v2.9136) · three faults the printed code's walk met mended the same day and their looks passed (findings 1014, 1015 and 1016: v2.9472, v2.9473, v2.9474)
summary: >
  A Leader standing with a sub or a vendor wants one press that puts a QR code on the screen. The other
  person scans it, says who they are, reads the paper and signs on their own phone. The Leader sees
  Waiting, Opened and Signed on the screen that shows the code, and is told the way they picked. Today
  the app sends a paper by email to someone the office typed in first, and a link alone can be made
  only for a paper that is already out. Nothing lets a walk-up signer type themselves in, nothing
  redraws when they sign, and a paper handed over as a link tells nobody. This card draws two shapes
  and a refined third. A is a code for one person the Leader named. B is a code anyone at the table can
  use. D is B made safe: one press from the job, a code that lives only while it is shown, a name that
  lands while the person still stands there, and a way to sign with no signal.
next: The press that emails a signed copy wants an inbox the owner names, and the printed code wants a real camera. One call on a full printed code's page waits on the person, under *Run 26's looks*. The walker's looks passed on 2026-12-07. The faults of a first scan are card #471.
ask: anyone · walk · Press Show the signing link on a ZZ Test paper that waits, scan the code with a phone, and watch the line.
size: L as a train of seven (S · S · M · M with a migration · M · M · S); left: the looks alone (S)
blocker: Nothing on prod. person-paper-pdf is deployed at version 11 and signing-code at version 5, moved on 2026-12-02 by cards #457 and #471. The look of the signed-copy press needs an inbox the owner names.
opinion: build — the person said to build all of D; the signing page, the proof, the copy and the lists all exist
ver: v2.9051 · 9054 · 9064 · 9071 · 9073 · 9078 · 9082 · 9112 · 9126 · 9136
---

# Sign off a QR code (#458)

The mock-up is [mockup.html](mockup.html), a static copy of the canvas, one artboard under the next.
The canvas itself is a private page: *Sign off a QR code* — https://claude.ai/artifact/FJsHpKD34TnkLgVkkwiqvd.
The static copy was rendered once, headless, at 1320 px wide. Every artboard's content fits its box and
every press on a phone artboard stands 44 px or more. The canvas page itself was not opened to check it.

Every name, company, address and number in the mock-up and in this card is made up. The codes are drawn
patterns and do not scan. A paper's own words are grey bars: no clause wording is in either file.

## The ask, in the person's words

> I have this idea that a leader can have a QR code option for an NDA or a secrecy agreement where they
> press a button in the app and a QR code shows up, and then when the person across from them scans that
> QR code, they are brought to a portal where they can fill out the contract and then the leader can see
> when they've submitted it on the same screen as where they presented the QR code or on another screen
> and maybe they also get a text message or an email letting them know (based on what they selected) if
> they were the person who created the QR code and someone signed the NDA. Can you help me mock this up
> and what this could look like and how we could add this in?

Asked on 2026-11-30 (UTC), relayed by the managing session of run 14. The flow of that week is a secrecy
agreement signed by subs and vendors for one job site (cards #439, #389 and #456).

## What exists, read from `origin/main` at `7cb0177267`

### A signing link today

- **A paper must exist first.** A link belongs to one row of `person_contract_documents`. The office's
  window makes that row at **Send email** and not before (`materializeQuickSendRow`,
  `src/lib/contracts/personPaperSendIo.ts`): the library paper's words copied onto the row, filed under a
  roster name or under a party (`party_contact_id`, `party_name`), with the site's four columns when a
  site was named (`src/lib/addresses/paperSite.ts`).
- **Who makes it.** `send-contract-for-signature`, for the four roles of `canActOnAgreements`
  (`src/lib/documents/agreementsLedger.ts`): a dev, a Leader, an assistant and the controller. It has an
  `email` mode and a `link` mode. Both mint a new token, keep only its hash and set 14 days
  (`PERSON_PAPER_LINK_DAYS`). The raw token is never kept, so a link cannot be shown a second time:
  making it again ends the one before.
- **No link press for a new paper.** A new paper goes by **Send email** only, which needs an address. A
  link alone is offered in two places: on a waiting line of Documents → Signatures → Agreements
  (**Copy the signing link**, then **Make and copy the link**, `DocumentsAgreementsTab.tsx`), and in the
  send window's amber block when the email did not go (`ContractSendWindow.tsx`).
- **What ends a link.** The signature, the 14 days, a newer link, or **Take back**, which deletes an
  unsigned paper.
- **The signer's page** is `/contract/accept?t=…` (`src/pages/ContractAccept.tsx`,
  `ContractAcceptSignatureForm.tsx`, read by `get-contract-for-signer`). Opening it stamps
  `signer_last_viewed_at`. It shows who signs and for whom, the site's address only when the office ticked
  **Print the site's address on the paper**, the paper in prose or in clauses (English and Spanish) or as
  a form, a name box, type or draw, the e-sign consent and one submit. `&inperson=1` marks a signature
  made on the office's own device.
- **The proof kept** (`accept-contract`): the printed name, the drawn signature as an image when drawn,
  the moment of consent, the day signed, the network address and the browser's name on the row, and a row
  of `esign_consents` with the consent words as read and the method (`type`, `draw` or `in_person`).
- **After the signature** the signer is emailed their PDF at the address the send kept
  (`personPaperSignedCopy.ts`).

### The gap a QR opens

The person across the table may be on no list. **Someone not in any list** (`PaperPartyPicker.tsx`) asks
the office to type the name, the email and the company, and then emails. So today's road cannot make a
paper for someone not yet named, and cannot hand a new paper over without an email. A walk-up signer needs
a new kind of link: one that makes the paper when they type who they are. That is a new public page, two
or three functions and one migration. Shape A needs none of it. Shapes B and D do.

### How the person who made the code can be told

| Way | Exists | May go with no press | Notes |
|---|---|---|---|
| The open screen | The hook exists (`useRealtimeChannel`). `person_contract_documents` is in no realtime publication and no screen listens to it. Agreements reads on mount and on **Retry**. | Yes | A read of one row every few seconds, while the window shows, needs no publication. |
| A push notice | `sendPushHonouringHours` (`supabase/functions/_shared/pushHoursSend.ts`) sends to named users, honours each person's quiet hours and writes `notification_history`. | Yes. `submit-portal-request` already pushes a teammate on an outside person's act. | No per-kind preference table exists. |
| An email | **Built for this.** `accept-contract` calls `sendPaperSignedNotice` (punch list #439): one short email to whoever pressed **Send email** on an outside company's paper. | Yes | It reads the sender from the kept copy of the *Please sign* email. A paper handed over as a link has no sender on file, so nobody is told. |
| A text through Quo | `sendText` (`_shared/quoLines.ts`) can text a teammate on the team line. | Behind `messages_texts_on_v1`, which is off. | Card #115 (*Tell the customer*) rules that nothing reaches a **customer** without a person's press, and holds every automatic send until the carrier approves the campaign. Its rule names customers, not teammates. A text to the signer is exactly what #115 holds. |
| A line under Needs you | Lines are worked out, never written (`src/lib/dashboardNeedsYou.ts`). | Yes | None exists for *a paper I sent was signed*. |

### Where a Leader stands

- **Documents → Signatures → Agreements** is a Leader's to open, at a desk and on a phone
  (`layoutRouteAccess.ts`, `phoneDock.ts`). **Send a paper** is there (`AgreementsSendPaper.tsx`).
- **The job's Documents tab** holds **Secrecy on this site**, **Outside companies on this site** with
  **Ask every outside company on this site…** (`SiteAskPress.tsx`, email only), and **Papers for this
  site** (`JobDocumentsSitePapers.tsx`). Two limits today: the ask card is drawn only on a lone job
  (a job in a development has it on the development's page), and **Papers for this site** hides until a
  paper exists.
- **Job Mode** is on by default for subs and field roles, not for a Leader, and shows only a person's own
  owed papers. Its **Hand the phone to the customer to sign** (`jobContractInPerson.ts`) covers the
  customer's job agreement alone. It is the precedent for signing on our own device.

The natural home is the site: the job's Documents tab and the development's page. The job already knows
its address, so the Leader types no site. Agreements is the second door, for a desk.

### Where a signed paper lands

A paper signed off a code is an ordinary row, so it shows as every paper does: its line on Agreements,
**Papers for this site** on the job and on the development, **The proof** (`SiteProof.tsx`) and its
packet. The app already draws codes with `qrcode.react` (`BillQrModal.tsx` with `payQr.ts`, the Materials
label windows, `PaintedMapShareSheet.tsx`).

## The design

The canvas has six rows. *Today* is one artboard. A and B are the two shapes. *The signer's own phone*
and *How the Leader is told* serve both. D is the refined cut.

### A · a code for one named person

- **A0.** On a waiting paper's line, **Copy the signing link** becomes **Show the signing link**. The
  window that follows shows the link, **Copy the link** and the same link drawn as a code. The line under
  the code reads *Waiting*, *Opened 2:14 PM* or *Signed by Lena Park* with the day and time.
- **A1.** The send window gets a second way on beside **Send email**: **Show a code to scan**. It makes
  the paper as **Send email** does and emails nobody. The email box may stay empty.
- **A2.** The code's own screen, for the one person the Leader named.

Strong on who signed: the Leader names them first and the paper says so. Weak on speed: seven presses and
two typed boxes before a code shows, and every person at a table is a new send window.

### B · a code anyone at the table can use

- **B1.** **Show a signing code** on the job's Documents tab, beside **Ask every outside company on this
  site…**.
- **B2.** Three picks: which paper, how to be told, how long the code works.
- **B3.** One code. Each person who scans it types who they are and gets a paper of their own. The list
  under the code fills in by itself.
- **B4.** Afterwards the papers read like any other, with one more fact: who showed the code.

Fast for a crew. Weak on who signed, since each name is what that person typed. A photo of the code works
for anyone until its time is up. A window of picks stands before the code.

### Is this the best we can do?

- **Presses to a code.** Today is nine and an email address. A1 is seven. B is two and a window of three
  picks. Every one of B's picks has an answer the app already knows. **D shows the code on one press**
  from the job's Documents tab. The paper starts on the secrecy paper the site already asks, else the one
  this Leader last showed, else the only library paper ticked **Secrecy agreement**. With none of those,
  the code screen asks **Which paper?** once. Each value is changed in place on the code screen
  (`ChangeableValue`), with no window before it.
- **No signal on the signer's phone.** A code is an address, and a phone with no signal loads nothing.
  **Sign on this phone** opens the same page on the Leader's phone, to hand over. The paper keeps it as
  signed in person, as `&inperson=1` does today. With no signal on either phone nothing digital works.
  That stays a paper copy the office files afterwards, and the card does not pretend otherwise. If the
  signal drops half way, today's page already re-sends the same signature on **Try again**.
- **A code photographed and used a week later.** In D a code lives only while its window is open, one hour
  at the most. Closing the window ends it, and so does **End the code**. The pick of how long it works is
  gone. A late scan lands on *This code has ended*, which names no paper and no site, makes nothing and
  keeps nothing. Someone who already typed who they are has a paper and a 14-day link of their own, so
  ending a code strands nobody half way. Every paper started off a code tells its maker, so a stranger is
  seen at once, and **Take it back** removes an unsigned one. One code makes 25 papers at most. A code
  that redraws every minute was weighed and left for later: it adds a clock both phones must agree on, and
  the short life already covers the case. A printed code for a trailer wall is the photographed code by
  design, and is not drawn.
- **How the Leader knows the right person signed.** The name, the company and the time land on the
  Leader's screen within seconds, while the person still stands there. The paper keeps who showed the
  code. One press, **I saw these 2 sign**, records the Leader as the witness for everyone on the list. It
  is never required. A typed company is matched to one on file only when the cleaned names are the same,
  on the server. The public page never lists or hints at a company we know.
- **What the paper says about the site.** The Leader never types it. A code shown from a job names that
  job's address as its site, in the four columns a sent paper uses. The print box stays off, so the signer
  reads nothing about the site, and the first page they land on names only our company, the Leader and the
  paper. From Agreements the site is the one value to name, with today's **Name a site…** window. A job
  with no address has a dead press that says why.
- **44 px.** Every press on a phone artboard measures 44 px or more in the rendered copy: the buttons, the
  ×, the tick rows and each value that can be changed.
- **What else gave way.** The signer's copy goes by email, so the first page asks for an email or a mobile
  number and says plainly that nobody texts them. A person who scans the same code twice gets the paper
  they started, never a second one. Only a paper of words goes off a code at first. A form, and a job's
  paper built from settings that was not kept as a paper, wait.

### D · the refined cut

- **D1, the phone.** Job → Documents → **Show a signing code**, and the code is on the screen. Above it
  three lines: **Paper** and **Tell me**, each changed in place, and **Site**, worked out. Under it the
  list, newest on top, with **Take it back** on an unsigned line and **I saw these 2 sign** at its foot.
  Then **Sign on this phone** and **End the code**.
- **D2, the signer.** The first page says who is showing the code and what they ask. It asks a full name,
  a company that may stay empty, and an email or a mobile number. Then come today's signing page and
  today's thank-you, unchanged. The second phone on that artboard is **Sign on this phone**: the same page
  under a band that says whose phone it is.
- **D3, the desk.** **Show a signing code** beside **Send a paper** on Agreements. The window is the
  phone's in two columns, and **Site** is a value to name.
- **The notice** (row N). On the screen that shows the code, always. A push notice by default. An email as
  a pick, which is today's signed notice once a code keeps who showed it. A text as a pick that shows grey
  until the company's texts are on. A Needs you line later, for a Leader who walked off.

### The calls

Each is the person's. The pick after it is this thread's.

**Answered 2026-11-30 (UTC), typed by the person in the design thread:** "D, and build all of D A0 first". That settles call 1. Calls 2 to 8 were not answered one by one. Each is built as D draws it, which is the pick written here, and each stays the person's to change.

1. **Which shape?** A, B or D. *Pick: D, with A0 as tonight's first step.*
2. **May a walk-up type themselves in**, with the Leader standing there as the check? *Pick: yes.*
3. **How long does a code work?** *Pick: while its window is open, an hour at the most, and never a
   printed standing code.*
4. **What must the signer give to be reached?** *Pick: an email or a mobile number, one of the two. The
   copy goes to the email. Nobody texts the signer, by card #115's rule.*
5. **How is the Leader told when they pick nothing?** *Pick: on the screen and by push. Email and text are
   picks, and text shows grey until the owner turns the company's texts on.*
6. **I saw them sign.** Keep the press? *Pick: yes, one press for the whole list, never required.*
7. **Does the signer read the site's address?** *Pick: no, as every paper starts today.*
8. **Who may show a code, and where?** *Pick: the four roles that send a paper today, a Leader among
   them. On the job's Documents tab, on the development's page and on Agreements.*

**Asked again in run 15 (2026-11-30), with twelve more the build needs.** Calls 2 to 8 went to the person as one
sheet with these, each with the pick the build followed until they answered.

**Answered 2026-11-30 (UTC), by the person in run 15's managing session.** Five in their own words, and yes to
every other pick, call 21 among them.

- **Call 3:** "A code should work while the window is open, but I think it would be a good idea to also have the
  ability to make a longer code that could be printed where we set a specific expiration date and on the print it
  shows the expiration date." So a code has two kinds, and *never a printed standing code* is overturned.
- **Call 9:** "if we make a code with an expiration date, we should also specify the limit of how many papers a
  code may make." The 25 stands for a window's code.
- **Call 10:** "in theory, any paper including forms and papers with blanks can also go off a code. We want codes
  to cover any kind of agreement and maybe we need to improve our agreements tab to handle PDFs where we have
  specified where the entry fields are to accommodate this other type." Forms and links go off a code since step
  4. A paper with a blank goes once the signer's page fills blanks. PDFs with placed entry fields are their own
  piece.
- **Call 12:** "There may be situations where two people need to sign 2 papers on the same device, one after the
  other, and we should accommodate that". So a person on a code is their name with their email or mobile.
- **Call 15:** "it's fine so long as we as the office can easily find that paperwork later and send it off to that
  person".
- **Every other call:** "For the other picks, I I recommend your suggestions, yes will work." And later, of every
  sheet, call 21 among them: "Yes, every pick on all the sheets".

9. **How many papers may one code make?** *Pick: 25.*
10. **Which papers go off a code?** *Pick: a library paper of words only. A form, a job's paper built from
    settings and a paper the send holds for a blank are refused.*
11. **When is a typed company filed under one on file?** *Pick: only when the cleaned names are equal and one
    company has that name. The page never hints, and the person is not added to that company's people.*
12. **The same person scans the same code twice.** *Pick: they get the paper they started, on a fresh link. Same
    means the same email or mobile on that code.*
13. **A walk-up's paper after its code ends.** *Pick: it keeps its own 14-day link.*
14. **What does the first public page name?** *Pick: our company, the Leader's name and the paper's name.*
15. **A signer who gives a mobile and no email gets no copy by email.** *Pick: allow it, and say so on the page.*
16. **Is the Leader told when a paper is started, before a signature?** *Pick: on the code's screen only.*
17. **Which paper does a code open on?** *Pick: the secrecy paper the site asks, else the Leader's last, else the
    only one ticked Secrecy agreement, else Which paper? once.*
18. **Where does the witness show?** *Pick: on the paper's row, its line and The proof. Not on the signed PDF.*
19. **Sign on this phone.** *Pick: the same page on the Leader's phone, kept as signed in person.*
20. **The job's card and the Needs you line.** *Pick: the press shows on every job with an address, a job in a
    development too. One Needs you line for a Leader who walked off.*
21. **May the Leader who showed a code take back an unsigned paper off it?** The owner's answer of 2026-11-24
    holds **Take back** to a dev and the controller. *Pick: keep that rule, and tell a Leader who can.*

**Asked in run 16 (2026-12-01), nine more for the printed code of calls 3 and 9.** **Answered the same day by the person in run 16's managing session:** "Yes, every pick on every sheet".

22. **Where is the press for a printed code?** *Pick: a section **Printed signing codes** under **Signing code** on a job's Documents tab and on a development's page, and a press beside **Show a signing code** on Agreements. The same four roles.*
23. **When does a printed code end?** *Pick: its maker picks a day and the code works through the end of that day, company time. It starts 30 days out and may be up to 90.*
24. **How many papers may a printed code make?** *Pick: its maker sets it, from 1 to 500, starting on 25.*
25. **What does the sheet show?** *Pick: one Letter page with our company, the paper's name, the code, the day it works through and the maker's name as who to ask. No site, no job, no limit.*
26. **May a sheet be drawn again later?** *Pick: no. The token is kept nowhere, so the sheet prints only while its window is open, and a lost sheet is ended and made again.*
27. **Which printed codes are listed?** *Pick: every one that still works, anyone's, with its paper, its site, its day, papers made of its limit and its maker. A site's section holds that site's codes, Agreements all of them.*
28. **Who may end a printed code?** *Pick: any of the four roles. Ending deletes nothing, and everyone who typed in keeps their own link.*
29. **Is the maker told of every signature off a printed code?** *Pick: yes, by push and email as for any code, until step 7's picks.*
30. **May one site have two printed codes?** *Pick: yes, and the window says how many it already has.*

## The plan

Seven PRs, smallest first. Each is alone and leaves the app whole.

| # | What | Size | Owes on prod |
|---|---|---|---|
| 1 | **The link as a code.** On a waiting line of Agreements the press reads **Show the signing link**. Its window shows the link, **Copy the link** and the link as a code (`qrcode.react`, the props of `payQr.ts` made general). The window reads the one row every few seconds while it shows and says *Waiting*, *Opened* or *Signed by …*. The same code shows in the send window's amber block. A kernel for the three states with its tests, a render smoke, the two help guides, a release note. | S | Nothing. Client only. |
| 2 | **Whoever made a link is kept and told.** Two columns on `person_contract_documents` for who made the link and when. `send-contract-for-signature` writes them in link mode. The signed notice falls back to them when no email was kept, and the same person gets a push (`sendPushHonouringHours`, a new kind). | S | A migration to push. Deploys of `send-contract-for-signature` and `accept-contract`. A types PR. |
| 3 | **A code for one named person from the send window** (A1, A2). **Show a code to scan** beside **Send email**, with the email box allowed empty. To check first: whether the typed-party road (`preparePartyPaper`) can keep a signer with no address. | M | Nothing if that road allows it, else one function deploy. |
| 4 | **The signing code's ground.** *(built, v2.9071)* A table for a code: its hashed token, the library paper, the site's columns, who showed it, how they are told, when it ends and its cap. A column on the paper for the code it came off, and two for the witness. Functions to make a code, to open one from the public page and to end one. The public open makes the party's paper and mints its ordinary signing link. A pure kernel with tests holds the rules: who may make one, when one has ended, the match of a typed company, one paper per person per code. | M | A migration with the four fence calls. Three functions to deploy, each with its docs section. A types PR. |
| 5 | **The public page.** *(built, v2.9073)* A new signed-out route for the scan: who is asking, the three boxes, English and Spanish, *This code has ended*. It hands on to today's `/contract/accept`. | M | Nothing past step 4. Merge after step 4 is pushed and deployed. |
| 6 | **The Leader's side.** *(built, v2.9078 and v2.9082)* **Show a signing code** on the job's Documents tab, on the development's page and on Agreements. The code window of D1 and D3 with its list, **Take it back**, **I saw these N sign**, **Sign on this phone** and **End the code**. The ask card shows on every job with an address. A help guide, the glossary and the access doc. | M | Nothing past step 4. |
| 7 | **The picks and the reminder.** How a Leader is told, kept for each person. The text pick, grey until texts are on. The Needs you line. | S | One function deploy. A setting or a small migration, to be sized when it is built. |
| 8 | **The printed code.** *(built, v2.9112, v2.9126 and v2.9136)* A press that makes a code with a last day and a limit on papers, a sheet that shows the code, the paper's name and the day, and a list of the printed codes that still work, each with **End**. Added by the owner's answers to calls 3 and 9. | M | Nothing for the press, the sheet and the list. One deploy of `signing-code` for call 28. |

Later, each its own card when asked for: a code that redraws every minute, a code for the crew on a job's
own required papers (the roster already has **Copy 3 signing links**), a form off a code.

### The first step, said plainly

Step 1 could be built in an evening. It is a client change with a kernel, a smoke and two guides.

- **What it gives tomorrow.** The Leader sends the paper to a named person as today, or finds one that
  waits. On its line they press **Show the signing link** and turn the phone round. The other person scans
  it and signs on their own phone. The Leader's window says *Opened* and then *Signed by …* without a
  press. The paper lands on Agreements, on the site and in the proof as every paper does.
- **What it does not give.** A signer who is on no list: the Leader still types them first, and the first
  send still needs an email address. A notice: a push or an email comes only with step 2, and until then a
  Leader is emailed only for a paper that first went by email. Showing the code makes a new link, so a
  link emailed before stops working, as the confirm already says. The one-press road from the job is
  steps 4 to 6.

## How it sits beside the other NDA cards

- **#439** (a site's NDA for vendors) owns the site on a paper, **Papers for this site**, **The proof**
  and the hold on a send. A code adds a way to sign and uses all four as they are.
- **#389** and **#456** own a job's paper built from settings. Such a paper is the job's own. It goes off
  a code only once its words are kept as a paper, which is today's rule for sending it to a company.
- **#115** owns every text to an outside person. This card sends none.
- Whatever the send window refuses today, a code refuses in the same words: a paper with no words, a
  caller in training mode, a digital twin, an archived account.

## How to verify, on ZZ Test rows

A session makes these rows itself and deletes what it can (`AGENTS.md`, *ZZ test rows need no approval*).
Nothing leaves the building: the only address used is a test inbox.

**Step 1.**

1. Have a ZZ Test supply house with one person on file whose email is a test inbox. The house had no one
   on file when #439's walk stopped, so add the person first.
2. Send a library paper to that person from **Send a paper**. One email goes, to the test inbox.
3. On the paper's line press **Show the signing link**. See the code, the link and *Waiting*.
4. Open the link in a second browser, signed out. Within a few seconds the window reads *Opened* with the
   time. This much needs no signature.
5. Press **Take back** on the line. The paper and its link are gone.
6. Once only, sign a second ZZ Test paper to see *Signed by …*. A signed paper is kept and has no
   **Delete**, so name that row in the report.
7. Look at 375 px and at a desk's width, light and dark. Measure the presses at 44 px on the phone.

**Steps 4 to 6.** A ZZ Test job with a made-up address, on a ZZ Test customer. Show a code from its
Documents tab. Scan it from a signed-out browser and type a ZZ Test name, a ZZ Test company and the test
inbox. See the line land, press **Take it back**, and see the link die. Close the window and scan again:
*This code has ended*. Sign once on **Sign on this phone** and read the kept method as in person. Check
that a typed company equal to the ZZ Test supply house files under it, and that any other reads **Not on
a list**. Read the nine roles: only the four that send a paper see the press.

## Where it stands

**Steps 1 to 3 are built.**

- **Step 1, v2.9051.** On a waiting paper's line of Agreements, **Show the signing link** opens the **Signing link** window: the link as a code, the link in a box, **Copy the link**, and a line that reads *Waiting*, *Opened* and *Signed by …* from the paper's row every four seconds. The Send window's amber block draws its link as a code too. Client only.
- **Step 2, v2.9054.** The paper keeps who made its link by hand, and that person gets a push and an email when it is signed. Its migration was pushed and `send-contract-for-signature` and `accept-contract` were deployed on 2026-11-30, 09:04 to 09:06 UTC.
- **Step 3, v2.9064.** The Send window's **Show a code to scan**, beside **Send email**, makes a new paper and shows its code with nothing emailed. Client only. It was built as a client change, so the one function deploy the plan allowed for was not needed: the window writes who signs on the row before it asks for the link. Someone on no list still needs an email typed.

**Picked while the owner slept** (2026-11-30): calls 2 to 8 stand as D draws them. Whoever is told gets both the push and the email until step 7 builds the picks. The push names no site. A press outside the Signing link window does not close it.

**Looked at, and not.** Steps 1 and 3 were looked at on a harness: the real window bundled over a stubbed read, at 375 px and a desk's width, light and dark. Nothing was pressed on the live site by a person. Step 2's push and email need a ZZ Test paper signed off a link. The walks are under *How to verify*.

- **Step 4, v2.9071.** The ground under the code anyone at the table can use, with no screen of its own. A table for a code, five columns on a paper, and two functions: `signing-code` makes, ends and witnesses a code for the four roles that send a paper, and `signing-code-open` is the public one a scan reads and posts to. It was built as two functions where the plan said three: making and ending share one, since both are the same caller's. A walk-up's paper is an ordinary party's paper that is already out, with whoever showed the code kept as its link's maker, so step 2's notice reaches them with no change to the signing road. Its migration was pushed and both functions were deployed on 2026-11-30, 21:50 UTC, and the code passed its first run on the live site at 23:00 UTC, from a job.

**Built in run 15 on the picks of calls 2 to 20, then changed to the person's answers before anything was pushed.** Their answers to calls 3, 9, 10 and 12 are in step 4's table and kernel: a code has a kind, `window` or `print`; a printed code carries the end and the limit its maker sets; a form and a link go off a code; and a person on a code is their name with their email or mobile.

- **Step 5, v2.9073.** The page a scan opens, `/contract/code`, with no login. It says who is showing the code and which paper they ask for, takes a full name, a company that may stay empty and an email or a mobile number, and hands on to today's signing page. English or Spanish. A code that does not work reads *This code has ended* and names nothing. Opened on our own phone it says whose phone it is and the signature is kept as in person. Client only.

- **Step 6, first half, v2.9078.** **Show a signing code** on a job's Documents tab, and the **Signing code** window: the code with no pick before it, **Paper**, **Site** and **Tell me** as values on their own lines, the list that fills in by itself, **I saw these N sign**, **Sign on this phone** and **End the code**. The site is the job's own address, in a development or not. **Take it back** follows the owner's rule of 2026-11-24 and shows for a dev and the controller alone, which is call 21. Client only.

- **Step 6, second half, v2.9082.** The same press on a development's page, where the papers name the development, and beside **Send a paper** on Agreements, where it asks **Which site is the code for?** first. Client only.

- **Finding 698, v2.9096.** A signed paper keeps its link, so the link opened again reads **Thank you** where it read *This link no longer works*. A signature sent twice lands on **Thank you** too. One function, `accept-contract`, deployed on 2026-12-01 at 02:43 UTC; the signing road was walked on it at once and passed.

- **Step 7a, v2.9116.** **Tell me** on the Signing code window is a value changed in place: *Here and by push* at the start, or by push and by email, by email alone, or here only. The pick is kept on the code's own row, a new code opens on the pick of the code that person showed last, and a push that finds no device is replaced by the email. A text is drawn grey and is not sent. A link made by hand with no code is still told both ways. No migration. Deployed on 2026-12-01: `signing-code` version 2 at 06:00 UTC and `accept-contract` version 79 at 06:00 UTC.

**Answered 2026-12-01 (UTC), by the person in run 16's managing session:** "Yes, every pick on every sheet". The picks of step 7 that this settles: a person's pick is kept on the code's own row and the next code opens on it; the push can be turned off; the text pick is grey and step 7 sends no text; a link made by hand with no code keeps the push and the email; the email goes in the push's place when no device takes it; a pick changed while the code shows holds for every signature after it; and the Needs you line is one line a code, only when something happened after the code ended, leaving three days after.

- **Step 7b, v2.9123.** A **Signing code** line under Needs you for whoever showed a code and walked off. It says who signed after the code ended, stays three days and opens Agreements. Needs you holds one line a kind, so several codes are added up into one line. Client only.

**Answered 2026-12-01 (UTC), call N1, by the person in run 16's managing session:** "Needs you: one line per kind as built". So one line for all of a person's codes stands, where the pick above said one line a code.

**Answered 2026-12-02 (UTC), by the person in run 18's managing session,** three small calls carried since run 16:

- **Finding 761, what the number beside the Needs you line counts.** With one person signed after the code closed and one more started, the number read 1 while the line counted two people. The pick put to them was *people, so it matches the line's words*. Their answer: "1 your pick". Not built yet.
- **Whether printing a code sheet files a sent copy.** Their answer: "3 no but if someone fills one out it then counts". So **Print the sheet** files nothing. The desk's reading of the second half: a paper someone signs off the printed code is on record as a signed paper, as today. Whether it must also show under Sent copies is not checked.
- **The look of Email the signed copy… (F15) and the thank-you's copy line (F722).** The pick was to leave both looks at the refused send. They chose the other way, an inbox of their own, "so we can test end to end". The address is theirs to type in the walking thread, and it is written in no note and no card.

- **Call 15, v2.9129.** **Email the signed copy…** on a signed agreement's record, for the four roles that send a paper. It opens **Email it to** on the address the paper kept, shows **Mobile they gave** when a walk-up gave one, and says when a copy last went. **Email the copy** sends the signature's own email and PDF to that address and changes nothing else on the paper. The press is on the record a signed line opens, so every list that opens one has it. One function, `person-paper-pdf`, deployed on 2026-12-01 at 07:19 UTC as version 10. The signing road was walked on it at once and passed. The mail service refuses an `example.com` address, so a send that lands needs an inbox the person names.

- **Step 8, first half, v2.9112.** **Printed signing codes** on a job's Documents tab and on a development's page. **Make a code to print** opens the **Code to print** window: the paper, the site, the last day and the limit as values on their own lines, **Make the code**, then the sheet and **Print the sheet**. The section lists the printed codes that still work for the site, each with **End** for whoever made it. Client only. Left: the press on Agreements with every site's codes, and **End** for any of the four roles, which owes a deploy of `signing-code`.
- **Step 8, second part, v2.9126.** **Printed signing codes** stands at the foot of Documents → Agreements too, for the four roles: every site's printed codes that still work, each line naming its site and each of the maker's own with **End**, and **Make a code to print**, which asks which site first. Client only. Left: **End** for any of the four roles (call 28), which owes a few lines in `signing-code` and one deploy.
- **Step 8, last part, v2.9136.** **End** is on every line of **Printed signing codes**: any of the four roles ends any printed code (call 28), and the confirm names the maker of someone else's. `signing-code`'s `end` ends the caller's own code first, then a code to print for a caller who may send a paper. A window's code stays its maker's alone. `signing-code` was deployed on 2026-12-01 at 07:48 UTC as version 3, and a short walk on it passed.

## Run 24's look at step 3 (2026-12-06)

**Show a code to scan** from the Send window (v2.9064) passed on the live build at v2.9413, walked by `walking-2` on a ZZ Test paper for a typed ZZ Test signer, with nothing emailed. The window drew the code, *Waiting* and **Copy the link**. The link opened signed out at 375 turned the window to *Opened* inside seven seconds. **Take back**'s confirm named the paper and the signer, the line went, and the link then read *This link no longer works.* Nothing was signed. One row stands that no press deletes: the contact the window made for the typed signer, a ZZ Test name, listed in the walker's note.

## Run 26's looks (2026-12-07)

Made by the browser walker of run 26 on the live site, on a ZZ Test job, a ZZ Test supply house's rep and a ZZ Test form, under View as the sample controller where a role was needed.

- **Show the signing link: a pass.** The press asks before it makes a new link. The window draws the code and *Waiting*. Within seconds of the link being opened, signed out at 375 wide, the window read *Opened* with the rep's name and the line read *viewed, not signed*. **Take back** asked first, and the link stopped working.
- **The code a person shows on a job (v2.9071, v2.9073, v2.9078): a pass on every line walked.**
- **The printed code (v2.9112, v2.9126, v2.9136): a pass.** A walk-up took a paper off a printed code, and the list, the take-back and **End** each read right.
- **Three faults that walk met, each mended and passed the same day.** **Code to print** named a paper a code cannot carry where no paper was picked (finding 1014, v2.9472). *Printed signing codes* did not read again by itself (finding 1015, v2.9473; a real tab switch was not seen, since a headless browser never hides a tab). A full code's page told a stranger to ask *the person who showed it*, where a printed sheet has nobody showing it (finding 1016, v2.9474, which names the maker).
- **Asked of the person, not answered yet.** Should a full printed code's page say *full* when it opens, keeping the name box for someone already mid-paper? The mend's pick is yes. It costs a change to the function that opens a code, and one deploy.
- **Still not seen by anyone:** the press that emails a signed copy, and a scan by a real camera.

## Run 27: a full code's page says full as it opens

A person who scanned a full code typed a name before the page said the code was full. The person's answer on 2026-12-07: the pick stands. Built as v2.9493: the first page's read carries `full`, and the page says so as it opens. The name box stays, with one line for someone mid-paper: *Type your name the same way to get back to your paper.* An ended code names nobody, as before. `signing-code-open` was deployed after its merge (#11039, version 5 on prod, 2026-12-08 UTC). It owes one look: a ZZ Test code at its limit, opened fresh, and opened again by a name that already started a paper.

