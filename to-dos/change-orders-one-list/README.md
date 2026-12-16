---
name: "Change orders: one record, one list, drawn in every place"
number: 491
group: ready
status: asked 2026-12-08 · a look across the app, a proposal and a mock-up the same day · the owner took all eight picks the same day · PRs 1 to 9 of nine built by 2026-12-09, each with its version in *The train* · the owner's call that a job takes more than one change order built too (v2.9561) · the walker's findings from the live site mended as they came (under *What the live walk asked*) · complete billing reads and Retry billing live in v2.9750 (#11361)
summary: >
  The change order in Estimates and the one Bids → Change Order makes are already one record, an
  `estimates` row. What does not overlap is the screens: the Bids tab is a form with no list, the
  estimate page names no bid and no job, a signed one disappears into the job's lines, and the
  Development page shows none. The plan keeps the record and adds one kernel and one card, drawn on
  the Bids tab, the estimate page, the job window and the Development page. A train of nine small
  PRs, six of which owe nothing on prod.
next: Use a test bid for the remaining walks of PRs 3, 8 and 9. Include an open line after 1,000 billed lines and an interrupted read. The owner’s separate choice about trade letters on job numbers remains open.
size: L as a train of nine (S · S · S · M · M · S · S · M · S)
blocker: Nothing. The eight calls and the two Google Doc picks are answered.
---

# Change orders: one record, one list, drawn in every place

A look across the app and a design, run 28, lane `design-co`, 2026-12-08. The mock-up is [`mockup.html`](mockup.html) beside this file. Every name and figure in both is made up.

## Where it stands

Designed and decided on 2026-12-08. The owner read the proposal and the mock-up and answered *Take all eight*, so every pick under *The calls, answered* stands. The same day the owner said *I like it, build it* and then *build and keep building*.

**PR 1 is built (v2.9544).** Bids → Change Order lists a bid's change orders above the form: the sum, the rows under what needs you, what waits on the customer and what is done, the path, one next press a row and the status window. **Create draft** keeps the person on the bid. What it leaves for later PRs, said in `docs/recent-features/v2.9544.md`:

- **Put on job** opened the change order's page with its Create job window up. One press with the job picked came with PR 3.
- The path stopped at *On the job*. *Billed* and **Bill it** came with PR 8.
- A declined row shows no day and no reason. The decline is kept on the estimate's events, which the list does not read yet.
- It was looked at in headless Chrome on a scratch page over made-up rows, never on the live site. The walk on a ZZ Test bid under *How to verify* is owed.

**PR 2 is built (v2.9546).** A change order's page in Estimates draws a *This contract* strip under its title: the bid, the job and the site as doors, the same sum as the Bids list read at that moment, a chip for each change order on the contract, **Copy & open Google Doc** on a draft and after, and on a draft **Add the final copy's link**. What it leaves, said in `docs/recent-features/v2.9546.md`:

- **Put on job** was not on the strip. It came with PR 3.
- The final copy's link is set on a draft alone, because its box sits in the draft's editor. A sent or signed change order shows the link it kept.
- The strip's sum shows to a person whose role can read the bid. The `canSeeSiteCosts` gate of call 5 is for the job window and the Development page, PRs 4 and 5.
- Looked at in headless Chrome over made-up rows, never on the live site. Step 2 of *How to verify* is owed.

**PR 3 is built (v2.9550), but for one piece.** A signed change order whose bid has exactly one job offers **Put on job JP…**: one press and one confirm, which says the lines that join the job and what its price moves by, put it on that job with no search. The press is on the row in Bids → Change Order and on the page's strip. A change order with no bid offers **Put it on a bid** on its strip, a search by the bid's name or number. What it leaves, said in `docs/recent-features/v2.9550.md`:

- **The *For* column on the Estimates list came after, as v2.9558.** A change order's row names its bid and its job as doors, and one on neither reads *not on a bid yet*. A plain estimate's cell is empty, and so is a bid's signed proposal's.
- **A sent or a declined change order cannot take a bid.** The database lets a person change a draft and a signed estimate alone. Of the seven rows with no bid, the one that is sent waits for its signature. Call 6's pick was a press by hand, so no server function was written for it.
- A bid with no job or with several gets no picked job. The press opens the window where a person picks.
- Looked at in headless Chrome over made-up rows. Neither press was pressed on the live site. Step 3 of *How to verify* is owed.

**PR 8 is built in two parts (v2.9555, the migration; v2.9557, the client).** A Specific Work line remembers the change order it came from (`jobs_ledger_fixtures.source_estimate_id`, set by `apply_estimate_to_job`). A change order on a job then says where its money stands: *not billed yet*, part on a bill, on a draft nobody sent, or *Billed on bill N*. One that is on the job and not on a sent bill moves up to *Needs you* with **Bill it**, which opens the job's Bill tab with its lines ticked. What it leaves, said in `docs/recent-features/v2.9557.md`:

- Nothing is filled backwards. A change order put on a job before the push reads *On the job* and says nothing about a bill.
- A change order made into a job of its own, or linked with no cost change, adds no remembered line.
- The Bill tab did not name the change order on its line until v2.9653 (card #511, PR 3): a line now wears **CO N**.

**The original one-per-job rule.** PR 8’s database test found that `estimates_job_ledger_id_unique` blocked a second change order and the first on a job created from an estimate. The owner's call, 2026-12-08: **lift the rule for change orders alone.** One small migration, stamped after PR 8's, holds a job to one plain estimate and frees change orders, and restates the combine of two jobs so an applied change order follows its job. It is built in the job window's lane.

The [change-order migration](../../docs/recent-features/v2.9561.md) shipped. Card #511 is retired. The remaining walks of PRs 3, 8 and 9 are still open.

**Billing reads shipped in [v2.9750](../../docs/recent-features/v2.9750.md) ([#11361](https://github.com/clickconstruction/pipetooling.github.io/pull/11361)).** Bids, This contract, Jobs and the development page read all pages. On a test order with 1,000 billed lines and one open line, check that **Bill it** selects only the remaining line. Use a controlled read failure to check **Billing unavailable** and **Retry billing**. The affected totals should stay hidden until the read completes. A successful read with no linked lines still says *On the job*.

## The ask

> right now we have change orders in /estimates/… and we have change orders in /bids?tab=change-order but they don't overlap and I would like them to better overlap and on job developments pages I would like to better see change orders.

*Job developments pages* is taken to mean the **Development page** (`/developments/:id`, `src/pages/DevelopmentPage.tsx`) and its small sibling the **Development window**, the page for a site's bids and jobs as one unit (`GLOSSARY.md`, *Development*).

## What is there today

Read from `origin/main` at `20d9b2001f`.

### Four things the app calls a change order

| What | Where it is kept | Who it is to | Rows on prod today |
|---|---|---|---|
| **The change order in Estimates** | `estimates` with `doc_kind = 'change_order'`, the narrative in `change_order_fields`, the money in its lines | our customer, on work we do | 8 (5 drafts, 1 sent, 2 signed) |
| **The Bids form** (Bids → Change Order) | nowhere on the database. It is kept on the device (`changeOrderFormDraft.ts`) until **Create draft** | the same customer | 0 of its own. It makes the row above |
| **The GC desk's change order** | `gc_change_orders`, numbered on a `gc_projects` row | the owner, on a job where we are the GC | 3 (2 signed, 1 declined) |
| **A filed paper** | a `plan_sets` row of kind `change_order` | nobody: it is a PDF someone filed | not counted |

So the two the ask names are already **one record**. The Bids form is a second door into Estimates: `bridgedChangeOrderRow` (`supabase/functions/_shared/changeOrderBridge.ts`) writes the same `estimates` row that **New change order** on `/estimates` writes, with `bid_id` set, and the dev seat's `plan_change_order` → `apply_change_order` writes it too. That fact from the digest holds against the code.

### Why they still do not overlap

The record is shared. Nothing a person sees is.

- **The Bids tab has no list.** It is a form. After **Create draft** the form empties (`BidChangeOrderTab.tsx:103`). The tab then shows no trace of the change order it made: no number, no status, no door to it. It reads the bid's change orders only to sum the signed ones (`changeOrderContractIo.ts` selects `status, total_cents` and nothing else).
- **The estimate page does not name its bid.** On a change order with a `bid_id` the one sign of the bid is the press **Publish to bid room** (`Estimates.tsx:1625`). No line names the bid and no door opens it. The contract summary is a frozen sentence in the internal notes (*Contract when drafted: …*), not a live figure.
- **The job it is for is kept three ways.** The Bids form keeps the bid (`bid_id`). The field's **Make change order** wizard keeps the job inside a JSON marker (`field_write_up`). `job_ledger_id` is set only at **Apply to job**, after the customer signs, and the Apply window asks the person to search for the job even when the bid already has one (`jobs_ledger.bid_id`).
- **Seven of the eight rows have no bid.** They were made in Estimates, so the Bids summary can never count them. One has a bid. One is on a job.
- **Different people, same record.** Estimates opens for the office, estimators, primaries and superintendents (`doors.ts:270`). The Bids tab opens for the dev, the master, the assistants, estimators, primaries and superintendents (`bidsTabAccess.ts:90`), close to the same people. No role gap explains the split. The screens do.

### What happens after the customer signs

Nothing by itself. Someone presses **Apply to job**. `apply_estimate_to_job` then adds the lines to the job's Specific Work, adds the net to `jobs_ledger.revenue`, sets `job_ledger_id` and writes one note. After that the change order cannot be told from the job's other lines. The job keeps no original price, no list of its change orders and no revised price. The days are not kept on the job at all.

### Every other place, in one line each

- **Job window:** the **Make change order** icon, and the note Apply writes. No list.
- **Development page:** nothing, but a door to the GC desk's change orders inside the Trips card.
- **Activity and History:** no kind for a change order. `whatChanged.ts` has seventeen kinds and none is one.
- **Pipeline:** the estimates banner reads a job's estimates but not their kind.
- **Bills:** a Specific Work line carries its bill (`jobs_ledger_fixtures.invoice_id`), but not the change order it came from. The G702's change order boxes are typed by hand. A stage named *Change order* is a name only.
- **The customer:** signs on the estimate's accept page or in the bid's room. The customer portal shows GC desk change orders only.
- **Lien desk:** reads what sent bills still owe, never a contract sum. Change orders do not feed it, and need not.
- **Search:** *change order* finds the Bids tab. Nothing finds a change order by its number or its job.
- **Dev seat:** makes one (`plan_change_order`). `get_bid` and `get_job` do not list them.
- **GC desk:** complete in itself (draft, sent, signed, declined, the portal, the pay application line, the trade's part). It links to no estimate and no bid.

One hazard found on the way, not part of this proposal: `JobFormSourceEstimateBanner.tsx:47` reads a job's estimate with `maybeSingle()`. A job with an estimate and an applied change order has two rows, so the read fails and the banner shows nothing. No real job is in that state today.

## The proposal

**A change order stays what it is: the row in Estimates. It gains one list, and the list is drawn in every place the contract is.**

1. **One kernel reads a contract's change orders.** Given a bid, a job or a development it returns the rows (number on the contract, estimate number, what changed, state, net, days, who signed and when) and the sum (original price, signed changes, revised price, and what is still waiting). It finds a job's rows by `job_ledger_id`, by the bid the job came from, and by the wizard's marker. No migration.
2. **One card draws them**, the same in four places:
   - **Bids → Change Order:** the list sits above the form. The form becomes *New change order* under it. A saved draft's row reads **Finish and send**, and a form kept on the device reads **Keep writing**.
   - **The estimate page:** a *This contract* strip under the title names the bid, the job and the development as doors, shows the sum live, and shows the sibling change orders as chips.
   - **The job window:** one money line (*Contract · change orders · now*) and a Change orders fold. A Specific Work line that came from one wears its number.
   - **The Development page:** a **Change orders** card with its place in the jump strip, a line on each piece, a count tile when one waits, and lines in What changed (sent, signed, declined, put on the job).
3. **The ends are tied.** A signed change order whose bid has a job offers **Put on job JP-…** in one press, with no search. A change order with no bid gets **Put it on a bid**. Later, one typed column replaces the three ways the job is kept.
4. **The states are the same words everywhere:** Draft, Sent, Signed, On the job, Billed, Declined. *Billed* is the only one that cannot be read today. It needs the Specific Work line to remember its change order.
5. **The GC desk keeps its own table.** It is a different contract with a different party, and it is finished. Its rows join the same list on a job and on a Development page, read only, each a door to the GC desk.

**What stays as it is:** the Estimates rails (draft, send, accept page, typed signature, the bid room), the Bids form with its cost lines and checklists, the GC desk, the customer portal, the Lien desk, the filed paper kind.

## The calls, answered

The owner took all eight picks on 2026-12-08, in the words *Take all eight*. Each line keeps the pick and what it costs.

1. **One record, a link, or one retired into the other?** *Pick: one record, the Estimates row, with two doors. Retire nothing.* The Bids form already writes it. Cost: none on the database. The other road, a table of its own, moves 8 rows and every reader for no gain.
2. **Do GC desk change orders join the list?** *Pick: yes, read only, as doors.* Cost: one PR, and the money shows only to the GC money team, as it does on the GC desk. Saying no costs nothing and leaves a site's page showing half its change orders when one of its jobs is a GC project.
3. **Where on the Development page?** *Pick: a card of its own, plus the line on each piece.* Cost: the jump strip grows by one. The other road folds them into Money, where a draft or a declined one has no row to sit on.
4. **Does a signed change order go on the job by itself?** *Pick: no. One press, **Put on job**, offered wherever the signed row is drawn, with the job already picked.* Cost: a signed one can still sit unapplied, so the list says *Signed, not on the job* in amber and the count tile counts it. Going automatic means the customer's signature on a public page moves a job's price with nobody looking.
5. **Who sees the dollars?** *Pick: whoever can see the site's money today (`canSeeSiteCosts`). Everyone else who can open the bid or the job sees the row, its state and its days, without the amount.* Cost: one gate, already written.
6. **The seven rows with no bid:** *Pick: no script. **Put it on a bid** on the estimate page, pressed by hand, 7 times at most.* Cost: one small press in PR 3.
7. **The Bids form: keep it long, or make it a starter?** *Pick: keep it.* It gained cost lines, days and terms two releases ago (v2.9502, v2.9503). Cost: none. A later card can ask whether the draft should be kept on the database from the first keystroke.
8. **A punch-list card?** *Pick: yes, one card with this proposal and the mock-up, one docs PR.* This card is it.

Two more calls came up while the train was built. The owner answered both on 2026-12-08 at 21:40 UTC, in the words *Picks stand*.

- **J1. Who sees the amounts on a job's change orders?** *Pick: everyone who opens the job's Bill tab, as built in v2.9551.* The Bill tab already shows them the job total and every line. The `canSeeSiteCosts` gate of call 5 stays the Development page's.
- **K1. May a job hold more than one change order?** *Pick: yes. Lift the one-per-job rule for change orders alone.* **Built, v2.9561:** a job still holds one estimate, a combine of two jobs carries the change orders, and it owes a migration push after PR 8's. What it leaves is in `docs/recent-features/v2.9561.md`.

## The Google Doc copy stays

Asked by the owner on 2026-12-08, after the picks:

> Oftentimes when in bids, we will want to be able to export to Google Docs to make the final copy of the change order just perfect to our exact letter and spacing.

**Decided: nothing in this train takes it away.** The Bids form keeps **Copy** and **Copy & open Google Doc** exactly as they are (`BidChangeOrderTab.tsx`, the document from `buildChangeOrderHtml`, the template picked by the bid's service type). The mock-up draws both presses on the proposed screen.

**What is thin today, and what was decided for it (the owner's word the same day: *Yes, both*):**

- The copy is offered only while the words are in the form. **Create draft** empties the form, and the draft's page in Estimates has no Google Doc press. So a change order that is already a draft, sent or signed cannot be copied out again. *Decided: every row of the list, and the change order's page in Estimates, offer the same **Copy & open Google Doc**, built from the saved change order.* Estimates already holds a builder with the same layout (`buildEstimateChangeOrderDocHtml`, `src/lib/estimateChangeOrder.ts`). Cost: part of PRs 1 and 2, nothing on prod.
- The finished Google Doc lives only in Drive. Nothing on the change order points at it. *Decided: the link to the final copy is kept on the change order, in the attached-document field the estimate page already has (`customer_attachment_url`, `EstimateSupportingDocumentFieldset.tsx`), and the row shows **Final copy** as a door.* Cost: one press in PR 2, nothing on prod.

One rule either way: **the app's lines are the money of record.** The Google Doc is the letter. A figure changed in the Doc and not in the app is not what the customer signs on the accept page, so the row's copy is always built from the saved lines.

## The second pass, taken

On 2026-12-08 the owner asked of the first mock-up: *Is this the best we can do visually? And is this the right flow?* The honest answer was no to both. The first pass was a ledger: it showed every change order and left the reader to work out the next act. [`second-pass.html`](second-pass.html) draws the answer beside the first pass. The owner took it the same day, in the words *I like your second pass*, and asked for one thing more, point 9.

1. **One next press on each row.** Draft: **Finish and send**. Sent: **Remind**. Signed: **Put on job**. On the job: **Bill it**. Billed: a door to the bill. Declined: **Write it again**. The row's name opens the change order.
2. **A path on each row** in place of a state chip: written, sent, signed, on the job, billed. Amber is our move, blue is the customer's, green is done.
3. **One drawing of the sum**, one fact a line with the values in a column. The first pass drew it three ways.
4. **What needs you comes first**: *Needs you*, then *Waiting on the customer*, then *Done* folded. On a site's card the job leads the row.
5. **The days show only when they change.** The column goes.
6. **On Bids the form sits behind + New change order** once a bid has a change order. A form typed and not yet saved shows as a row, *On this device*.
7. **Create draft keeps you on the bid.** Today it sends you to Estimates. The new row appears with **Finish and send**.
8. **A lighter Development page:** a piece keeps a small tag that jumps to the card, and the card's amber line is *Signed and not billed yet*.

9. **A press on the path opens a status window**, asked by the owner: *If a user was to click on the five bars across the page, would it pull up a modal of the status?* Yes. The window lists the five steps, each with its date and its person, and says in grey what each step ahead will do. The step it stands on carries the row's one press. The press target is the row's whole second line, since five bars are too small for a thumb. On a phone it is a sheet from the bottom. It opens in every place the row is drawn and never leaves the page.

Points 1 to 6 and 9 are how PRs 1 to 5 draw the card, 7 is a change in PR 1, and **Bill it** rides with PR 8. Not checked yet: how **Bill it** opens the job's Bill tab with the right lines picked.

## The train

Small PRs, each one screen. *Owes on prod* is what a person must run after the merge.

| # | What | Owes on prod |
|---|---|---|
| 1 | **Built, v2.9544.** The kernel `contractChangeOrders` and its read, with tests. **Bids → Change Order** draws the list above the form, and the form's **Copy** and **Copy & open Google Doc** stay as they are | nothing |
| 2 | **Built, v2.9546.** **The estimate page:** the *This contract* strip, the doors, the sibling chips, the live sum, **Copy & open Google Doc** on the page and on each row, and the **Final copy** link | nothing |
| 3 | **Built, v2.9550 and v2.9558.** **Tie the ends:** **Put on job** with the bid's job picked and **Put it on a bid**, and the Estimates list's *For* column in its own small PR | nothing |
| 4 | **Built, v2.9551.** **The job window:** on the Bill tab, the money line above Specific Work and the card *Change orders on this job* under it. A job's rows are read three ways until PR 7. What it leaves is in `docs/recent-features/v2.9551.md`. Since v2.9584 the card reads each row's bill, with **Bill it** and the door to the bill on the tab itself (card #511) | nothing |
| 5 | **Built, v2.9549 and v2.9579.** **The Development page and window:** the card, the jump strip, the piece line, the count tile, What changed. Since PR 8 a row on a job says where its money stands, **Bill it** opens the job's Bill tab from the site, and the amber line reads *Signed, not billed yet* | nothing |
| 6 | **Built, v2.9556.** **GC desk rows** in the list on a job and a Development page (call 2): a group *From the GC desk*, read only, each row a door, the price for the GC money team alone. The job window's line is PR 6b, built, v2.9569. What it leaves is in `docs/recent-features/v2.9556.md`. | nothing |
| 7 | **Built, v2.9554.** **One typed job column** (`estimates.contract_job_id`), filled by one trigger for the Bids form, the wizard, the dev seat and **Apply to job**, and the banner's `maybeSingle` mended. The job window's three reads became two by that column in v2.9588 (card #511) | a migration push, then one types PR |
| 8 | **Built, v2.9555 and v2.9557.** **Billed:** `jobs_ledger_fixtures.source_estimate_id`, set by `apply_estimate_to_job`. The state reads *Billed on bill N*, and **Bill it** opens the job's Bill tab with the lines ticked. The Bill tab's own line does not name the change order yet | a migration push that restates one function, then one types PR |
| 9 | **Built, v2.9564.** **Search and the dev seat:** *CO* and a number find a change order. `get_bid` and `get_job` list them | a `dev-mcp` deploy |

PRs 1 to 6 write nothing new on the database and can ship in a few days. PRs 7 to 9 are the ones that owe prod, and each can wait.

Each PR that changes a screen carries its help guide (`write-a-change-order` and `start-a-change-order-from-bids` are the homes), its release note and its `GLOSSARY.md` line, as the repo's rules ask.

## How to verify

Each PR is checked on a ZZ Test bid with a job, never on a real row.

1. Make a change order from Bids → Change Order on the ZZ Test bid. The list above the form shows it as a draft with **Finish and send** (PR 1). **Keep writing** is for a form kept on this device and not saved yet.
2. Open it in Estimates. The *This contract* strip names the bid, the job and the site, and the sum matches the Bids list (PR 2).
3. Send it to an `example.com` address and sign it on the accept page. The row reads *Signed, not on the job* in amber, and **Put on job** has the job picked (PR 3).
4. Press **Put on job**. The job window's money line and Change orders fold show it (PR 4), and the Development page's card, tile, piece line and What changed line show it (PR 5).
5. Decline a second one. It folds, and no sum counts it.
6. View as a Sample account that does not read the site's money. The rows show with no amounts.
7. Undo: delete the ZZ Test change orders in Estimates, and take the added lines off the ZZ Test job.

The list reads a job's change orders three ways until PR 7, so a test of PRs 1 to 6 makes one from the Bids form, one from **New change order** in Estimates and one from the field's **Make change order**, and checks that all three show on the job.

Two second looks are carried from the run of 2026-12-09. Both are on the live site and both only read:

- **Findings 1062 and 1063 (v2.9577).** At 1280 wide on Estimates the *For* column is about 220 px or more. A bid's door reads on one or two lines and *not on a bid yet* on one, with no sideways scroll. At a phone's width each *For* door on a card is 44 px tall.
- **Finding 1064 (v2.9581).** On Estimates the walker's empty change order on its ZZ Test bid is a row of the Unsent lane. **Clean up N empty drafts** counts one fewer than before, or is gone. The sweep is not pressed.
- **Finding 1065 (v2.9586).** On a ZZ Test draft change order with no customer, the page's **Delete draft** stands under the dimmed foot row at full strength. A press asks *Delete this draft?* and **Delete** removes the draft. With a customer picked the foot row holds one **Delete draft**, as before.

## What the look did not cover

- No live page was opened in a browser. Everything above is from the code and from counts through the dev seat.
- The GC desk's screens were not read line by line. Its tables, RPCs and files were.
- How the new card fits a real site's page was not measured. The mock-up is drawn at 1180 and 380 pixels with made-up rows.

## What the live walk asked

The walker passed steps 1 and 2 on the live site on 2026-12-08 and numbered two findings, 1054 and 1055. Both are mended in v2.9560. It also asked these three, which the person called on 2026-12-09 and v2.9624 builds:

- **The heading's count and the band's count differed by the device's form.** The heading counted saved change orders and *Needs you* counted a form kept on this device too, so a bid could read *1* beside *Needs you · 2*. **Built:** the heading counts every row its bands list, the device's form included.
- **The page's copy was shorter than the Bids form's.** The copy made on a change order's page had no Contract Summary, no Terms and no Date issued. **Built:** a saved change order's copy prints all three, in the form's own words, on its page and on its row in the list. The clipboard holds rich text alone, and it stays so (the call of 2026-12-09): the copy helper writes it so on purpose, since Google Docs took the plain text when both were there and the headings and the table were lost. The plain text half of this note is withdrawn.
- **A job's number read two ways.** The strip gave a job its trade's letters and the contract question after **Create Job** gave it the plain letter. **Built** for that flow (the call of 2026-12-09): the contract question and the contract window write the trade's letters (v2.9624), and so do the Job accounts question and the Submittals question that follow them (v2.9627). Those two read their job through a door that carries no trade, so they read the trade off the job's own row, and a person who may not read that row sees the number alone, never a guessed letter. About sixty other places in the app still write a plain *J*, and no sweep of them is built, because many write it on purpose. The app's written standard is this: the trade's letters on the ledger pages, and a plain *J* beside a trade pill and on search and schedule surfaces, where the pill already names the trade (the standard search row, the job pickers, the schedule's block titles). Only four of the forty-five files have the job's trade in hand, so a sweep is hand edits one by one, not a script. **The choice is the person's:** (A) keep the standard and give the trade's letters only to sentences, titles and toasts that name a job with no pill beside it, where the trade is on the row or one column away, or (B) give them to every place, search rows and schedule included, which undoes the shipped standard. The builder's pick is A.

The walker passed the *For* column on the live site on 2026-12-09 and numbered two more, 1062 and 1063: the column was squeezed to a few letters a line, and its door on a phone was 35 px tall. Both are mended in v2.9577.

The walker also found (finding 1064) that an empty change order on a bid was hidden from the Estimates list and counted in *Clean up N empty drafts*, whose press would have deleted it. Since v2.9581 an empty draft on a bid or a job shows in the list and no sweep takes it, and **Put it on a bid** keeps a fresh draft when its page is left.

The walker's clean-up found one more (finding 1065): on a draft with no customer the editor's *Select a customer to enable.* veil took the press on **Delete draft**, so the draft could not be deleted from its own page. Since v2.9586 that press stands outside the veil while no customer is picked.

The walker found (finding 1076) that the strip on a change order's page left *Contract* and *Now* blank with no word when the bid kept no agreed price and no bid value. The person's pick was that it stays blank and says why. Since v2.9621 a quiet line under the sum reads *The bid has no bid value yet.*, with **Open the bid**. The walker then found (finding 1082) that the press went to the Bid Board and showed the bid's row, and the bid's window did not open. Since v2.9634 the press opens the bid's own window.

**NOT SEEN on the live site:** the GC desk's change orders on a site (PR 6, v2.9556, what its walk left) and on the job window (PR 6b, v2.9569). Both looks need a GC project that bills a job. No press deletes a GC project, and the person ruled out making one for a walk (2026-12-09).
