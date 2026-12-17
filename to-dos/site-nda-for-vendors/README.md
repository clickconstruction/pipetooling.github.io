---
name: "Site NDA for vendors: a paper names a job site, vendors sign before anything is sent, and the client is shown who signed"
number: 439
group: ready
status: asked 2026-11-24 · thought through with the owner the same day, each call settled as it came up · drawn as a canvas of sixteen artboards and reviewed as a whole · a door audit added eight doors to the plan · the word to build the whole train, testing along the way, with screenshots at several widths as each piece goes live · piece 1 built and seen live, v2.8520 · piece 2's list and answers built, v2.8529 · Fix the spelling and Open the job built, v2.8542, and seen live 2026-11-25 with nothing changed · the job form's question about an address at the same spot on the map built, v2.8640, which ends piece 2's build, seen live 2026-11-26 at desk width with no answer kept · piece 3's ground, four site columns on the paper's row, pushed 2026-11-26, v2.8642 · Send a paper names a site built, v2.8660, piece 3's first client part, seen live 2026-11-27 at desk width and at 375 px in dark, with nothing written · the site's papers on a job's Documents tab and on a company's own record built, v2.8665, not yet seen live · the Agreements view answers a paper's site, v2.8659, pushed 2026-11-26 · Find by site on the Agreements tab built, v2.8668, not yet seen live · the site's papers on the development's page built, v2.8669, not yet seen live · the box that prints the site's address built, v2.8676, piece 3's last part, its three functions deployed 2026-11-27, seen live the same day at desk width and at 375 px in dark, ticked and unticked with nothing sent, and the sample agreement page read with no word about a site · a paper's line says when it prints its address, v2.8691, and the Agreements view's fourth column was pushed 2026-11-27, the line not yet seen live since no paper names a site · piece 4's ground pushed 2026-11-27, v2.8692, and its first door built, the development's page, v2.8693, live and never turned on; its other two doors, a lone job's Documents tab and Send a paper, merged together on 2026-11-29 as #10031 (v2.8694 and v2.8701; #10027 was closed into it) · piece 5's list and Print built, v2.8710, and Download with the signed copies, v2.8715, neither seen live · 2026-11-28 in run 9 the whole flow was read in the code for every role, and five calls were answered, each under *Answered, 2026-11-28* · 2026-11-25 (UTC) in the managing session: the four calls pieces 3 to 6 stood on were answered, each as the card picks, and the scrub of older public files was chosen, their history too, which waits on its own plan and a yes at the time · an outside company is reminded to sign by email, up to three times, with a switch in the send window that starts on, v2.9035, its two functions deployed 2026-11-30 (`send-contract-for-signature` 89 and `remind-person-papers` 6) · a line says when a company paper's email did not go, v2.9077 (finding 645), client only · a link someone can send for a picked site: drawn on 2026-12-07 as link-mockup.html, its nine picks answered *Picks stand* the same day, built on 2026-12-08 as v2.9516 (migration `20261208170800_site_links`, pushed and read back) and v2.9517 (**Copy a link** on Agreements, read live), its look made the same day with six of seven steps passed, and finding 1053 mended as v2.9541 with its one step owed again · 2026-12-07: this note brought level with main, under *Where it stands, 2026-12-07*: the hold is built as a warning that does not hold, the code name is kept and goes in no send yet, and the looks owed are listed there · 2026-12-16: the warning stands in for the hold until the first real secret site, and PR #10515 may ship · a paper whose email did not go is left out of the proof packet, merged 2026-12-16 (v2.9084)
summary: >
  The company works for a client on a site whose details are secret. Vendors must sign the company's own
  NDA before anything about the site reaches them, and the client must be shown who signed. Today the app
  can send a vendor a paper and keep the signed copy. It cannot tie a paper to a site, it does not hold a
  send to a vendor who has not signed, and it has no proof to hand a client. This card adds a site to a
  paper, matched by address, with help for typing addresses the same way twice. The site's papers show on
  a job's Documents tab, on Documents → Agreements and on the development's page. Turning secrecy on for a
  site asks the company's own people to sign before a job there opens, and holds every send to an outside
  company until it signs. A packet, and later the client's own page, list everyone bound. Outside
  companies see a code name until they sign.
next: The person's calls first, each under *Where it stands, 2026-12-07*: the two picks never answered, counsel's read, and the scrub's plan. Then the build that is left: piece 6's real hold, before the first real secret site, with the estimator's page behind it, piece 7's code name in every send, and the client's own page. Then the looks owed, listed in the same section: a paper sent with a site and its box ticked and signed, **Secrecy on this site** on a ZZ Test development, the proof packet's four presses, the writes of piece 2 on a ZZ Test pair, v2.8640's question at phone width and in dark, v2.9426 and v2.9428 on Agreements, and a Sample helper on a site's link (v2.9541, finding 1053).
size: L as a train of seven pieces, about fifteen PRs (S to M · M · M · M · S to M · M to L · M)
ask: counsel · read · Read the vendor NDA's wording before it is sent to a real vendor.
blocker: None for the build: the four calls pieces 3 to 6 stood on were answered on 2026-11-25. An attorney's read of the vendor NDA's wording comes before it is sent to a real vendor.
opinion: build — the signing, the gate and the Contract Book already exist; this ties them to a place and adds the hold and the proof
---

# Site NDA for vendors (#439)

**Answered · 2026-12-16.** Call 1 of *Where it stands, 2026-12-07*: the warning stands for now, and the hold is built before secrecy is turned on for the first real site. PR #10515, the proof that leaves out a paper whose email did not go, may ship with a look once it is live. Both on the word of the person at the keyboard on 2026-12-16, *All as recommended*, to the decision list of that day.

The mock-up is [mockup.html](mockup.html), a static copy of the canvas, one artboard under the next.
The canvas itself is a private page: *Site NDA for vendors* — https://claude.ai/artifact/S8dZKCKk3rydaHo4H2ceDh.
The static copy was rendered once at 1400 px wide and every artboard's content fits its box. Nothing else
about it was checked in a browser.

## Made-up names only, and not legal advice

- The client, the site, the vendors and the code name behind this ask are private. **None of them goes in
  this card, a test, a fixture, a fragment, a release note, a commit, a PR or a picture.** Every name on
  the mock-up is made up, and every test and capture the build writes uses made-up names.
- The NDA's wording is the company's and an attorney's. No clause wording goes in the repo. The paper is a
  Contract Book paper with fixed words, entered through the app.
- Whether the client's own agreement lets the company share anything with a vendor, and on what terms, is
  for the client and an attorney. Nothing here answers that.

## The ask

2026-11-24, with the names left out on purpose. The company is doing work for a client on a very
secretive project. It needs a way in the app to coordinate with vendors about that project, with an NDA
signed first, and it must be able to show that NDA to the client.

Asked for along the way, the same day:

- The NDA names a job site. Whether that is a job or a development should not matter.
- Everything that matches the site shows the signed or pending NDA on the job window's Documents tab, on
  the Documents page and on the development's page.
- Sites match by address.
- While someone types an address on a new job or an edit, the form shows similar addresses already on
  file, so an address is not typed two ways.
- One pass over the addresses already on file, to see which jobs may share a place.
- Every new window has its door drawn with it.

## Settled, 2026-11-24

1. **The NDA is the company's own**, not the client's form. It is one-way: the vendor signs.
2. **Vendors** are supply houses plus the subs and trade companies the company brings to the site.
3. **The client gets a packet first**, a list plus the signed copies. Their own page comes after.
4. **The project's name is secret**, so an outside company sees a code name until it signs.
5. **Sites match by address.** The same cleaned address is a silent match. Close on the map but written
   differently shows as *looks like the same place*, answered once with **Same place** or **Not the
   same**. A development carries all its jobs.
6. **The paper may print the site's address.** That is counsel's call, so it is a box that starts
   unticked. Ticked, the signer reads the address before signing.
7. **Naming a site also requires the paper of the company's own people** on every job there, and each new
   one.
8. **The office and the estimator see the list.** The crew sees only their own paper.
9. **The list shows papers that exist.** A vendor with none appears when a send to them is held.
10. **One signature per site.**
11. **The office may turn secrecy on for a site**, the same roles that can require a paper on a job today.
12. **The door to *Addresses that look alike*** is the Pipeline's tools menu, under **Combine /
    Separate…**, with its count on the item and on the tools button.

Drawn and not objected to, each open to a flip:

- **Same place** records the match and changes no job's address. **Fix the spelling…** is a second press.
  Built on this pick in v2.8542, not yet answered.
- A sub counts as an outside company. *Our own people* means employees.
- No way around the hold is drawn. A held send goes by itself when the company signs.
- The hold reads the job or the bid a send is tagged to. A message with no job on it is not held.

## Answered, 2026-11-25

Four calls were put on 2026-11-25 (UTC) in the managing session, on question cards.
Each answer is quoted from that session's record of the user's answers, and each is the card's own pick.

1. *The paper prints the site's address only when a box is ticked, and the box starts unticked. Is that right?* "Yes, as the card picks". That is settled 6. Whether the address may be printed at all is still counsel's.
2. *A sub counts as an outside company, so a sub signs the site NDA like any vendor. Is that right?* "Yes, a sub is an outside company".
3. *There is no way around the hold. Is that right?* "Yes, no way around it".
4. *A held send goes by itself when the company signs. Is that right?* "Yes, it goes by itself".

**What they free.** Pieces 3 to 6 of the train are no longer held on these four.
**What they leave open.** Counsel's read of the NDA's wording, before a real vendor is sent it. The pick on **Same place**, built in v2.8542 and not yet answered. The pick that the hold reads the job or the bid a send is tagged to, which was not asked.

**Older public files.** Asked the same day *Older public files name the project and the client the site NDA is for. Should they be scrubbed?*, the answer was "Scrub history too", quoted from that session's record of the user's answers. It was chosen and nothing was done: no file was changed, nothing was removed, and no plan is written. A rewrite of a public repo's history waits on its own plan, brought to the user first, and on a yes at the time.

## Answered, 2026-11-28

Five calls were put to the user on 2026-11-28 (UTC), in the session that manages run 9, after the whole flow was read in the code for every role.
Each answer is quoted from that session's relay of the user's words.

1. *The site's agreement. Pick: test with a hand-written paper in the Contract library now, and open a card to connect the builder later.* "Picks stand". No builder makes the paper a site asks for: the panel takes a paper written in the Contract library. The card is #451, and asked of it the same day, *Build the fixed-wording builder press now, as a window inside the secrecy panel?*, the answer was "Yes, build it now".
2. *Who signs in the test. Pick: a helper at phone width and a controller at a desk; all nine roles are read up to the signing card.* "Picks stand".
3. *The controller who signs. Pick: the ZZ Test Learner login is turned to Controller for one sitting and back.* "Picks stand". It settles the test's shape. Each write of the test is still asked by name.
4. *Should a secret site also take the jobs at its address? It needs a migration. Pick: yes, build it after the four client fixes.* "Picks stand". It is #10169, merged 2026-11-29 as v2.8805.
5. *Bids at a secret site stay open to every estimator.* Sized four ways, with *None of them stops plans going to a vendor in a quote request; that is the unbuilt "hold". Pick: A now, B and C together after the hold, D not at all.* "Picks stand".

**What the fifth settles.**

- **Bids stay open, by rule.** No bid is shut by a site's secrecy.
- **Each estimator who prices at a secret site is put on one job's team there**, so they are counted, told and sign. The office does this before the press.
- **After piece 6, the hold:** the estimator's page of a development shows a shut job by its number alone, and an estimator is asked with a prompt in place of a bid. One migration and its client.
- **Not wanted:** a fence in the database on a bid's own rows.

**What was read that day, in one line each.**

- An outside company's paper is tied to the address. Our own people's secrecy is tied to the development's list of jobs. Answer 4 makes the second follow the address too.
- The office is asked first and is held by a prompt at the job, not by the database.
- A login tied to no People file cannot sign. It has a door once #10165 is live.
- Nothing is emailed, texted or pushed when secrecy goes on.

## Answered, 2026-11-29

Three more calls, each quoted from the managing session's relay of the user's words. The second and third were put with pictures of the panel drawn both ways.

1. *Should we only show secrecy agreements in that panel, not every paper?* The user's own question, on seeing the live panel list every paper with words, lien waivers and a tax form among them. Shown the way to do it, a tick in the Contract library's own windows and no *Show every paper* link: "Yes, build it".
2. *Should a real site be refused a paper no attorney has read?* "no never refuse a paper no attorney has read".
3. *Should we lift the single-job rule too?* That is card #389's rule, which refuses a real job a paper built from settings at a revision no attorney has read. "yes lift it, replace with a warning".

**What they settle.**

- **A paper is known as a secrecy agreement by a tick.** **Secrecy agreement**, on **Add Contract** and on **Edit** in the Contract library, is v2.8810. A site's panel lists only ticked papers from v2.8811. A paper kept from the builder's window carries the tick by itself. A job's own **Add a paper** and **Send a paper** keep every paper.
- **No way to the rest from the panel.** The library opens in place, and the tick is there.
- **Day one.** No paper on the live site carries the tick, so the panel reads empty until the office ticks the real agreement.
- **Not asked:** a column and a refusal in the database. The tick is a help on the screen. The database would still take any paper of plain words from a hand-made call.
- **The panel says whether a paper was read, and never holds the press for it.** Green *Read by an attorney*, amber *Not yet read by an attorney*, on a real site and a test one alike.
- **The single-job rule goes, for a warning.** The warning is built, v2.8842: the settings page says in amber that no attorney has read the paper as it reads today, and holds no press. The database's refusal goes with its own migration, held until its push. A signer is shown no warning: the office picked the paper, and a signer can do nothing about its read.

## What the one pass found

Read only, 2026-11-24, over 934 jobs. The table has real addresses and is kept outside the repo.

- 205 addresses are shared by two or more jobs. These match silently.
- 24 pairs are the same house number, a street written alike and the same spot on the map.
- 5 more are written alike where the map says apart.
- 22 pairs sit within 40 m and are written differently.
- 35 jobs have no street number and 7 are blank.

## What exists today

Read in the code on 2026-11-24. Check each again on the day.

- **Sending a paper to an outside party.** Documents → Agreements → **Send a paper** goes to a customer, a
  supply house, a trade company or a typed name (card #403). The signer gets a copy by email, a plain
  paper makes a PDF, and reminders go by email. The paper's row is `person_contract_documents`, which
  already has `job_id`, `party_contact_id`, `party_name` and `signing_for`. The send window does not ask
  for a job.
- **A company's papers already list** on the supply house form and the Customer page
  (`src/components/contracts/PartyPapers.tsx`, `src/lib/contracts/partyPapers.ts`).
- **The gate.** A job can require papers of everyone on it (`job_required_papers`, card #389). It is set
  one job at a time.
- **Addresses.** `jobs_ledger.job_address` is free text, and `bids.address` too. A development has a name
  and a city and no address (`developments`). `address_geocodes` keeps a map point for each cleaned
  address. `src/lib/developments/notInIt.ts` has `normalizeAddressKey`, the cleaning rule this card
  reuses. `src/lib/duplicateJobAddressGroups.ts` finds jobs at one exact address for **Combine /
  Separate…**.
- **The job form's address box** suggests addresses from Google only
  (`src/components/jobs/JobAddressSuggestions.tsx`, `src/lib/addressAutocomplete.ts`), nudges a missing
  comma and drops a pin.
- **Nothing holds a send.** No window checks a vendor's papers before it sends.

## The train

One PR at a time, each with its release note, fragment and guide, each tested, each seen live at phone
and desk width before the next is cut.

| # | Piece | What a person can do after it | Size | Touches |
|---|---|---|---|---|
| 1 | Addresses already on file (built, v2.8520) | On a new job or an edit, the address box lists addresses on file above Google's, with how many jobs are there. Leaving the box with an address close to one on file asks once. | S to M | One kernel for *same address*, the job form's box |
| 2 | The site match (the list, v2.8529; the fix, v2.8542; the job form's question, v2.8640) | **Addresses that look alike** from the Pipeline's tools menu: pairs to answer, **Fix the spelling…**, and jobs with no street number. Answers are kept. The job form asks **Is this the same place?** about a new address at a spot on file. | M | A table of answers, the window, the tools menu, the job form's box |
| 3 | A paper names a site (the columns, v2.8642; the send, v2.8660; the job's tab and a company's record, v2.8665; the view, v2.8659; Find by site on Agreements, v2.8668; the development's page, v2.8669; the box that prints the address, v2.8676; a line that says so, v2.8691) | **Send a paper** asks which site. The site's papers show on a job's Documents tab, on Agreements with a site filter, on the development's page and on a company's own record. A box prints the site's address for the signer. | M | A site on the paper's row, four lists, the signer's page |
| 4 | Secrecy on a site (the ground, #10019; the development's page, v2.8693; a lone job's Documents tab, v2.8694; Send a paper, v2.8701) | **Turn on secrecy for this site** from three doors. The company's own people sign before a job there opens. **Turn it off…** too. | M | A site's settings, the gate across a site's jobs |
| 5 | The proof (the list and Print, v2.8710; Download with the signed copies, v2.8715; a signed form's copy, v2.8914; the client's copy, v2.9011; **Send to the client**, v2.9021; the client's own page not built) | **Make the packet** opens a window to look, then **Download**, **Print** and **Send to the client**. Later the client's own page shows the list, with a sample on What customers see. | S to M | A print, the customer portal |
| 6 | The hold (a first cut that warns and does not hold, v2.8832; the hold itself not built) | A send about a site's job or bid waits for a company that has not signed, says why, and offers **Send the NDA**. It goes by itself when they sign. A Needs you line and a notice tell the office. | M to L | Every window that sends to an outside company |
| 7 | The code name (kept on the site and as a blank in a paper's words; in no email, subject line or page yet) | Until a company signs, its emails, subject lines and pages carry the code name and nothing of the site. | M | The sends and the pages a vendor reads |

### The sends the hold must cover

Drawn for two: a quote request and a message. Read from the code, the rest are quote requests on a bid
(`RfqComposeModal`, `RfqNudge`, `RfqDeskModal`), a supply house's job account (`SupplyHouseShareModal`), a
bid's pricing package and room link (`PackageAndSendBidPricingModal`, `BidRoomPanel`), a submittal's room
link, asks to trade companies (`gc-trade-email`), sub papers (`SubPapersWindowConnected`), emailed
reports, and a purchase order printed for a supply house (`MaterialsPurchaseOrdersTab`). **A quote request
belongs to a bid, so the site match covers bids as well as jobs.** A Drive folder shared outside the app
is beyond any hold.

## Every door

The mock-up's first artboard lists each screen and where it opens from. Drawn: the Pipeline's tools menu
to the list of look-alikes, three doors to turning secrecy on, **Turn it off…**, **Take it back** on a
held send, and the links between the job, Agreements and the site's page. Still to add, each in its
piece: the **Fix the spelling…** window and **Open the job** on a no-number row (piece 2), a company's own
record with the site on each line and **Send the NDA**, the site picker on Agreements and the whole block
in a lone job's Documents tab (pieces 3 and 4), the packet's window and the sample on What customers see
(piece 5), and a Needs you line, a notice when a company signs, a chip in the development page's header
and the held state at every other send (piece 6).

## How to verify

- **Every piece.** Kernels first, each pure with its tests. Made-up names in every test, fixture and
  capture. A live look after the deploy at 375 px and 1200 px, in light and in dark where the screen has
  a dark side, with the captures kept for the owner.
- **Piece 1.** Seen live on 2026-11-24 at 375 px and 1200 px, as a dev, on a ZZ Test job's Edit tab, with
  the cursor in the address box and nothing typed. The row under **Already on file** shows above Google's
  with its count, and the line under the box says how many jobs and bids are there. Do not type there: the
  Edit tab saves the address by itself a moment after a keystroke, and leaving the box with an address the
  map does not hold looks it up and keeps the answer.
  The question about an address one letter off was seen live on 2026-11-24 at both widths, on the New Job
  form with a made-up address, so no job was written. The form was closed with **Discard**. Leaving the box
  kept one map-cache row under the made-up spelling, which nothing in the app removes.
- **Piece 2.** The answers' table was pushed on 2026-11-24. Seen live the same day at 375 px and 1200 px,
  as a dev, answering nothing: the count on the Pipeline's tools button, the item under **Combine /
  Separate…** with the same count, and the window with its line of counts and four tabs. Differing words are
  marked, a shared zip code is not, and nothing runs off the screen. **Same place**, **Not the same**,
  **Undo** and **Fix the spelling…** were not pressed live: each writes on a real pair.
  **Fix the spelling…** and **Open the job** (v2.8542) were seen live on 2026-11-25, as a dev, on three
  pairs, with no answer pressed and no address changed. The small window opens over the list with the
  two spellings and the first picked. Every job or bid written the other way is listed and ticked. The
  button counts its own ticks, **Change 1 address** to **Change 3 addresses**, and is dead as **Change
  addresses** with none ticked. A pair that differs by a unit carries the amber line that points at
  **Cancel** and **Not the same**. Escape closes the small window alone and the list stays.
  Under **No street number**, each row's press is 44 px high and reads **Open the job** or the job's
  number. It opens the job over the list on its Edit tab with a blue ring on the Job Address box and
  nothing focused. Escape closes the job alone.
  Not seen: **Same place**, **Not the same** and **Change N addresses** pressed, a row that fails, the
  toast with both counts, and a pair leaving the list after a fix. Those need a ZZ Test pair made for
  the look, and that is a write on its own yes.
  The job form's question (v2.8640) was seen live on 2026-11-26, 18:10 to 18:13 UTC, as a dev, at desk width, on the New
  Job form with the ZZ Test jobs' street line and a made-up unit. The amber box **Is this the same place?** shows after
  the box is left, with the count and the address on file in bold, both spellings with the differing words marked, and
  three presses 44 px high. It goes while the cursor is in the box and comes back after. **Same place, use that
  spelling** took the address on file and wrote nothing. The form was closed with **Discard**. The look kept one
  map-cache row under the made-up spelling, which was cleared from Settings the same sitting.
  Not seen: **Same place, keep mine** and **Not the same** pressed, since each writes one answer and neither has a yes;
  375 px and dark; and **Create Job** live beside the question, since the name was blank.
  The dropdown lists an address on file while its street line is typed, and no longer once a unit it does not have is
  typed. That is piece 1's rule and the look read it so.
- **Piece 3, the send (v2.8660).** Not seen live. To read it without a write: Documents → Agreements, **Send a paper**, a paper, a supply house, then in the email window **Name a site…**, an address on file, and close every window with nothing sent. Nothing is written before **Send email**. A send that names a site is a write and an email, so it waits on its own yes, a ZZ Test supply house with a sink address and a ZZ Test paper.
- **A trade company in Who is it with? (v2.8998).** Not seen live. To read it without a write: Documents → Agreements, **Send a paper**, a paper, then the chip **Trade companies**. Each trade company lists with its main contact and its people. Pick one, read the email window, and close it with nothing sent. Nothing is written before **Send email**.
- **Send to the client (v2.9021).** Not seen live, and it waits on a deploy of `send-site-proof-email`. It emails a real address, so the look needs a person on file at a ZZ Test customer whose address is a test inbox, and the person's own yes. To read it with nothing sent: **Make the packet**, **Send to the client…**, pick the person, read the three lines of the confirm, press **Cancel**.
- **The proof packet's copy for a client (v2.9011).** Not seen live, and it waits on a deploy of `person-paper-pdf`. Then: a development's page, **Make the packet**, the download button, on a ZZ Test development with a signed paper and a signed form. The paper's page says how it was signed and no network address. The list says how the form was signed. Each page reads its number in the packet at the top right. The same paper opened from Documents → Agreements still shows the address. The download leaves one more Sent copies row, which reads *for* the client.
- **Piece 3, the two lists (v2.8665).** Not seen live. Both read only. Until a paper names a site on prod, a job's Documents tab shows no **Papers for this site** and no company's line says a site, so the look reads that nothing changed. The lists themselves are read after the ZZ Test send of v2.8660's look.
- **Piece 3, Find by site (v2.8668).** Not seen live. It reads only: **Find by site…** on Documents → Agreements, an address on file, and the list is asked for that site's papers. Until a paper names a site on prod the list comes back empty with **Clear the filters**, which is the right answer and reads so.
- **Piece 3, the development's page (v2.8669).** Not seen live. It reads only. Until a paper names a site on prod, no development's page shows **Papers for this site**, and the look reads that the page is as it was.
- **Piece 3, the box that prints the address (v2.8676).** Not seen live. Read on a scratch page in the worktree at 375 px and 1200 px, in light and in dark, with every request answered from the page: the box under a named site, off, ticked and held, and the signer's page with and without the line. Until `get-contract-for-signer` is deployed the box is dead and says the signer's page cannot show an address yet, which is the right answer and reads so. After the three deploys the box can be read live without a write: name a site, tick the box, read the words under it, and close every window with nothing sent. A signer's page that shows the line needs a ZZ Test paper sent with the box ticked, which is a write and an email on its own yes.
- **Piece 3, the line that says a paper prints its address (v2.8691).** Not seen live. A company's own list was read on a scratch page in the worktree at 375 px and 1200 px, before and after. Until a paper is sent with the box ticked, no line on prod says *printed on the paper*, and every list reads as it did. On Documents → Agreements the words wait for the push of `20261127050501_agreements_on_file_site_print.sql`: before it the list reads again without the column and says nothing of a print.
- **Pieces 3 to 7.** ZZ Test jobs, a ZZ Test supply house with a sink address, and a ZZ Test paper only.
  Nothing goes to a real vendor before an attorney has read the wording.

## Run 24's looks at piece 3 (2026-12-06)

- **Papers for this site** on a ZZ Test development's page (v2.8669) and on a ZZ Test job's Documents tab (v2.8665): seen on a phone on the live build, both pass.
- Agreements' **Find by site**: seen on a phone, and it showed finding 972, the list of the site before standing under a new site's line. Mended in the code as v2.9403 and waiting to merge when this was written. Seen in a headless browser with the read held: the site's line, **Clear the site**, *Loading…*, no list and no count.
- At desk width on the live build (client v2.9415), 21:41 to 21:46 UTC, all reads: **Papers for this site** on the ZZ Test development's page (v2.8669) and on a ZZ Test job's Documents tab (v2.8665) pass, a row a company, no sideways scroll.
- v2.8665's other half, a company's own record: the Edit Supply House window's Papers list reads each paper's site, and *printed on the paper* where the box was ticked. It passes at 1280 and at 375.
- That look met finding 983: on a phone a supply house's **Edit** opened its window under the house's own screen. Mended in v2.9418 (#10946), and the mend passes on the live build at 375 wide: the window is on top, a field takes a press and **Cancel** closes it.
- v2.8640's question at phone width is named and not made: it leaves a map-cache row with no press to clear it.
- These are the phone looks that could be made. They are not known to be the card's last looks.

## Run 24's questions, answered

The owner answered on 2026-12-07: build the picks.

1. **A site pick lives through the page's Retry.** Built in v2.9428 (#10958). The pick is kept in the browser tab's own storage and not in the page's address: a site's address can be under a secrecy paper, and an address in a link travels. A link someone can send for a site's papers was the owner's question then, and is built as v2.9516 and v2.9517.
   It was drawn first in [link-mockup.html](link-mockup.html), on the owner's word of 2026-12-07, *Mock up the link*.
   The link carries an id made by chance for the site and never its address, and opens only for a signed-in person who may already read that site.
   The drawing shows the press **Copy a link** on the site's line, the link itself, and what each reader sees: one who may read the site, one signed in who may not, one not signed in, and a site under a secrecy paper.
   The drawing left nine calls open, each with a pick.
   The person answered the nine calls on 2026-12-07 with *Picks stand*.
   The table and its two functions are v2.9516 (`20261208170800_site_links`, #11066), pushed to prod and read back on 2026-12-08 at 17:31 UTC.
   The press **Copy a link**, the id in the page's address and each reader's words are v2.9517 (#11068), read live on 2026-12-08 at 18:12 UTC.
2. **A site with no paper says so.** Built in v2.9426 (#10956): *No paper is on file for this site.* with **Clear the site**.

Both owe one look on the live build.

**Run 24's live looks on piece 3 (2026-12-06).** Finding 972's mend (v2.9403) passed on the live build with every read held, and with a second site picked over a first: none of the first site's rows drew. Finding 978, a lost signal on the list drawing a save's words with no Retry, is mended as v2.9414 and was waiting to merge when this was written. Two things seen and left: while a second site's place is read the line still names the first site over *Loading…*, with no rows drawn. And on the iPhone Simulator the sheet's last row, **Find by site…**, sits 12 px above the screen's edge, where Safari's own strip takes the tap; in a browser at phone width it opens at one press. Room under the sheet's last row would make it safer.

**Finding 978's look (2026-12-06).** Passed on the live build at v2.9414, by `walking-2` at 20:30 UTC. With the list's read dropped: one line, *No connection, so this could not load. Nothing was lost. It loads again when the signal is back.*, with **Retry**, in light and dark. **Retry** read the site's agreements. A refusal read its reason with no Retry.

**Finding 978's other half (2026-12-06).** With no site picked and the list's own read dropped at the page's load, the same words and **Retry** draw, and **Retry** reads the whole list. Passed on the live build at v2.9415.

## Where it stands, 2026-12-07

Read on 2026-12-07 from the fragments that name this card and from the code on main, after the owner asked what closes the card.
It is not a full audit: no fragment was read past its title, no look was made, and the deploys named below were not read on prod.
The link's lines were brought level on 2026-12-08, after v2.9517 read live and the walker's look was made.

**Built since the train's table was last filled, by what a person can do.**

- **Secrecy on a site.** The panel opens the Contract library (v2.8800), names the jobs outside the development (v2.8803) and takes the jobs at the site's address (v2.8805, v2.8886). Only a paper ticked **Secrecy agreement** can be picked (v2.8810, v2.8811), and **Build one from settings** is always there (v2.8830). The panel says whether an attorney has read the paper and holds no press for it (v2.8842, v2.8844, v2.8903). A development's page and window say when secrecy is on (v2.8847, v2.8900). A job's Development pick asks before a job leaves a secret site (v2.8802).
- **Our own people, held at a job.** A login with no People file gets a door (v2.8801). A job that waits on a paper shows as locked (v2.8812), on the Dashboard, in Search, in Job Mode and on the Schedule (v2.8846, v2.8866, v2.8874, v2.8877), with **Check again** (v2.8879).
- **Outside companies on a site.** **Ask every outside company on this site…** (v2.8813, v2.8817) names who it emails before it sends (v2.8947), asks nobody who signed and lists everyone bound (v2.9026), and sends a form with what is known filled in (v2.9443, card #452). A sub's own paper can name its site (v2.8827). A paper sent from **Send a paper** counts (v2.8907), and a company that signed for a development is not asked again for an address in it (v2.8980). **Who is it with?** finds a trade company and its people (v2.8998, v2.9028, v2.9033). An outside company is reminded to sign (v2.9035), the sender is emailed when it signs (v2.8965), and a line says when an email did not go (v2.8921, v2.9015, v2.9077).
- **The proof.** A signed form's copy is in the packet (v2.8914), a signed paper's name opens its copy (v2.8916), a client's copy leaves the signer's network address off (v2.9011), and **Send to the client** is built (v2.9021). A job in no development has the packet and the ask on its Documents tab (v2.8962).
- **The lists.** A paper for a development says its site (v2.8937). **Find by site…** also finds the papers of the address's development (v2.8961), no longer stands a site over every paper's list (v2.9403), offers **Retry** on a lost signal (v2.9414), says when a site has no paper (v2.9426) and keeps its pick through a page loaded again (v2.9428). The Document builder's **Which job?** opens its site's secrecy papers (v2.9057). A picked site has **Copy a link** (v2.9516, v2.9517, and v2.9541, which gave a helper and a subcontractor the refusal's words): the link carries an id made by chance and never the address, opens the site for a signed-in reader who has the Agreements tab, shows nothing of a secret site to a reader who owes its paper, and reads the same for every id to a login without the tab.

**Built, and not what was settled.**

- **The hold is a warning.** `siteHold.ts` is the hold's first cut, on the person's call of 2026-11-29: a send that would tell a supply house about a secret site says so first and offers **Send the NDA…**, and the send still goes if it is pressed (v2.8832). The answers of 2026-11-25 were *no way around it* and *it goes by itself*. Nothing waits and nothing goes by itself yet.

**Not built.**

- **Piece 6, the hold itself:** a send to a company that has not signed waits, says why, and goes when it signs, with a Needs you line and a notice, at every send under *The sends the hold must cover*.
- **Behind the hold,** from the answer of 2026-11-28: the estimator's page of a development shows a shut job by its number alone, and an estimator is asked with a prompt in place of a bid. One migration and its client.
- **Piece 7, the code name** in the emails, subject lines and pages an outside company reads before it signs. Today the code name is one of a site's details and a blank a paper's words can hold.
- **The client's own page** with the list of everyone bound, and its sample on What customers see.

**The person's calls.**

1. Whether the warning stands in for the hold, or the hold is built as answered on 2026-11-25.
2. Two picks never answered: **Same place** changes no job's address (built in v2.8542), and the hold reads the job or the bid a send is tagged to.
3. Counsel's read of the vendor NDA's wording, before it goes to a real vendor.
4. The scrub of older public files, history included: chosen on 2026-11-25, no plan written. It waits on its own plan and a yes at the time, and can be a card of its own.

**Looks owed.** Run 26's notes hold no look on this card.
The link's look was made by the walker on 2026-12-08, on the address of its own ZZ Test bid: six of seven steps passed, the signed-out step in a fresh headless browser, and the step for a login without the tab gave finding 1053: a Sample helper landed on the Dashboard with no word, where a Sample superintendent read *This link is not for your login*. It is mended as v2.9541, and that one step is owed again on the live build. The secret site's words and the hold with **Open my paper** were not walked, since no secrecy is set for a walk. The look's first press kept one row for that ZZ Test address, and no door in the app deletes it.

- One paper sent with a site and the box ticked, opened and signed. It needs a rep on the ZZ Test supply house, or an ask that names typing a signer. It is also the first sight of v2.8691's line.
- **Secrecy on this site** on a ZZ Test development: the seven sittings on the sheet kept outside the repo.
- The proof packet: the list and **Print** (v2.8710), **Download** with the signed copies (v2.8715), the client's copy (v2.9011) and **Send to the client** (v2.9021). The last two wait on deploys of `person-paper-pdf` and `send-site-proof-email`, which this read did not check on prod: read `npm run check:edge-drift` first.
- Piece 2's writes on a ZZ Test pair made for them: **Same place**, **Not the same** and **Change N addresses**.
- v2.8640's question at phone width and in dark. It leaves a map-cache row no press clears.
- v2.9426 and v2.9428 on Agreements, one look each.
- Seen and left on 2026-12-06: the line names the first site over *Loading…* while a second site is read, and on an iPhone the sheet's last row, **Find by site…**, sits 12 px above the screen's edge.
