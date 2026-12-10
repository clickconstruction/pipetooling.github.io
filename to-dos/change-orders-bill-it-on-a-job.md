---
name: "Change orders: Bill it on the job window, and one read by the job's own column"
number: 511
summary: >
  What card #491's train left for the job window. A change order on a job says where its money
  stands on Bids, on its own page and on the Development page, with **Bill it** beside it. The job
  window's Bill tab, the place a person bills from, still stops at *On the job*. And the job window
  still finds a job's change orders three ways, though every change order now names its job in one
  typed column. Two small PRs, built one after the other.
size: M as a train of four (S · S · S · S)
ver: —
mockup: not required — the card on the Bill tab draws PR 8's row as Bids and the Development page do, and the second PR changes no screen
group: ready
status: written 2026-12-09 from what card #491's train left · PR 1 (v2.9584) and PR 2 (v2.9588) built the same day · the dev seat's read of the bills (v2.9619) and the Development page's read (v2.9620) built too · run 30's walk passed steps 1, 2, 3 and 6 and the bid's rows of step 5 on a ZZ Test job · PR 3 (v2.9653), a line wears its change order's number, built 2026-12-10 and not walked yet · PR 4 (v2.9663), a second Bill it adds to the ticks, built 2026-12-10 and not walked yet
next: The walk's rest on a ZZ Test job. Step 4 was never seen, since no bill was made. Steps 7 and 8 are new. A change order from the field's write-up was never in play in steps 5 and 6.
blocker: Nothing.
---

# Change orders: Bill it on the job window, and one read by the job's own column

Card #491 (`to-dos/change-orders-one-list/README.md`) put a contract's change orders in one list and drew it in four places. Its train of nine is on `main`. Two things it left are both about the job window, and neither is on its train. This card holds them so a later session can build them cold.

Read card #491 first for the record, the kernel and the calls the owner took. This card repeats none of it.

## The ask

The owner's words on 2026-12-08, for card #491: *for 491, I want all of the PRs build and the entire feature suite live and testes as swiftly as we can*. Card #491's second pass, which the owner took, says in point 1: *On the job: **Bill it**. Billed: a door to the bill.* That is built on three of the four places. On 2026-12-09 the owner asked for the rest to be kept on a card: *save it to a punchlist card so another session another time can knock it out*.

## What is there today

- **The shared row knows the bill.** Since v2.9557 `contractChangeOrders` takes `billing`, a record of where each change order's money stands, by its id. `changeOrderBilling.ts` is the kernel and `changeOrderBillingIo.ts` the read (`loadChangeOrderBilling`, `changeOrderIdsOnJob`). A row on a job then reads *not billed yet*, *1 of 3 lines on bill 2*, *on bill 2, not sent yet* or *Billed*. A row whose lines are on no bill moves up to *Needs you* with the press `bill_it`. A billed row carries `open_bill`.
- **Three places pass it.** Bids → Change Order (`BidChangeOrderTab.tsx`), the change order's page (`EstimateChangeOrderContract.tsx`) and, since v2.9579, the Development page (`siteChangeOrders.ts`, `readSiteChangeOrderBilling` in `fetchDevelopmentPage.ts`). Each sends **Bill it** to `useOpenJobOnBill`, which opens the job on its Bill tab with the lines on no bill ticked (`billItLineIds`).
- **The job window passes nothing.** `jobChangeOrders` in `src/lib/changeOrders/jobChangeOrders.ts` calls `contractChangeOrders` with no `billing`. So on the Bill tab's card *Change orders on this job* (`JobChangeOrdersCard` in `src/components/jobs/JobChangeOrders.tsx`, v2.9551) a change order on the job sits under Done as *On the job*, with no word about a bill and no press. Its status window's last step still says the app cannot tell.
- **The job's rows are read three ways.** `loadJobChangeOrders` in `jobChangeOrdersIo.ts` finds them by `job_ledger_id`, by the bid's `bid_id` and by the job the field's write-up named (`field_write_up.job.id`). Since v2.9554 every change order names its job in `estimates.contract_job_id`, filled by one trigger. The dev seat's `get_job` (v2.9564) already reads that column and hands the kernel a marker built from it (`jobChangeOrdersOut` in `supabase/functions/_shared/devMcpChangeOrders.ts`).

## The train

| # | What | Owes on prod |
|---|---|---|
| 1 | **Built, v2.9584.** **Billed and Bill it on the job window.** The Bill tab's card reads each change order's bill, a row on no bill reads *not billed yet* under *Needs you* with **Bill it**, and a billed one reads *Billed* with the door to its bill. What it decided is in `docs/recent-features/v2.9584.md` | a `dev-mcp` deploy, since the kernel is copied to the edge. The dev seat's answer did not change then, which the walk caught as finding 1080: the seat still said *Done* for a row the tab drew under *Needs you*. v2.9619 gives the seat the tab's read of the bills |
| 2 | **Built, v2.9588.** **One read by the typed column.** The job window finds its change orders by `contract_job_id`, the kernel drops the wizard's marker, and the dev seat's copy follows. The Development page is left (*What is left*) | a `dev-mcp` deploy |
| 3 | **Built, v2.9653.** **A line wears its change order's number.** Card #491's second pass asked it of the job window, and its train left it. On the Bill tab a line a change order put on the job reads **CO N** on the money card and carries the door **CO N ›** under its words. What it decided is in `docs/recent-features/v2.9653.md` | nothing |
| 4 | **Built, v2.9663.** **A second Bill it adds to the ticks.** Run 30's walk saw **Bill it** on a second change order untick the lines of the first, and the owner said yes to the pick on 2026-12-10. Inside the job window the press now adds its lines to the ticks already there, a line ticked by hand stays ticked, and a pick from outside the window still replaces. What it decided is in `docs/recent-features/v2.9663.md` | nothing |

### PR 1, Billed and Bill it on the job window

- **The read.** `useJobChangeOrders` (`src/hooks/useJobChangeOrders.ts`) calls `loadChangeOrderBilling(changeOrderIdsOnJob(rows))` after its rows come, and hands the answer to `jobChangeOrders` as `billing`. The read answers null when it fails, and a null leaves every row as it reads today. It must not take the card down.
- **The kernel.** `jobChangeOrders` takes `billing` and passes it to `contractChangeOrders`. Its money (`JobChangeOrderMoney`, `jobMoneyLines`) counts a row in state `billed` as on the job: grep the file for `'on_job'` and give each test of it the new state. The Development page's kernel needed the same in three places (the signed count, History's signed line, the state's rank).
- **The press.** The person is already in the job's window, so **Bill it** opens no second window. It ticks the change order's lines on the Bill tab the person is on and lands there, as a pick from outside does: `pickedLineIdsToSeed` from `src/lib/jobs/billTabMoney.ts` and `landOnBillPicked` in `JobFormModal.tsx`. `JobChangeOrdersCard` gets one new prop for it, since the card does not own the tab's ticks. `open_bill` scrolls to the bill in the same tab, or does nothing more than land on the tab if a bill has no anchor to scroll to.
- **The money line above Specific Work** (`JobChangeOrdersMoneyLine`) may gain an amber line *On the job, not billed yet*. Pick: add it, since this is the screen a person bills from. It counts each change order's whole amount, as the Development page's line does, because a line's own amount is not read.
- **A job nobody can tell.** A change order put on its job before v2.9555 has no line that remembers it. Its billing reads *unknown*: no word about a bill, no press, in no amber line. Keep it so.
- **After a bill is saved** the card reads again (`read.reload`), so the row moves from *Needs you* to Done without a reload of the window.
- **Words and docs.** The guide `src/content/help/write-a-change-order.md` has the job window's section. The release note, the fragment and one `docs/GLOSSARY.md` line ride along. Card #491's `next` line and its row 4 are amended.
- **Tests.** `jobChangeOrders.test.ts` for the kernel, `JobChangeOrders.render.test.tsx` for the row and the press, `JobFormModal.changeOrders.render.test.tsx` for the ticks landing on the tab.

### PR 2, one read by the typed column

- **Start from the branch.** `claude/co-491-pr7-types` on the remote holds one commit, *wip: the job's read moves to contract_job_id*, cut from PR 4's branch before most of the train merged. Rebase it on `main`, or rebuild it from the two rules below if the rebase fights.
- **The read becomes two.** `contract_job_id = job`, and the bid's rows whole. The bid's rows keep each row's number on its contract and show a row the column does not name yet.
- **The kernel's rule.** A row that names a job is that job's alone. A row that names none follows its bid. `fieldWriteUpJobId` and the marker leave `jobChangeOrders.ts`.
- **The dev seat follows in the same PR.** The kernel is copied to the edge, so run `npm run gen:edge-kernels` and commit what it writes. In `supabase/functions/_shared/devMcpChangeOrders.ts` pass `contract_job_id` as it is, drop `field_write_up` from `JOB_CHANGE_ORDER_SELECT` and drop the `fieldWriteUpJobId` import. Run `src/lib/edgeUploadGraph.test.ts` and `src/lib/gc/edgeKernels.test.ts` before the push: the first went red once on this kernel's imports.
- **It owes a deploy.** After the merge: `bash scripts/deploy-functions.sh dev-mcp`, then `npm run check:edge-drift`, and deploy what it names. Ask the owner for the yes in the run that ships it.
- **The Development page** reads the same three ways (`readSiteChangeOrders` in `fetchDevelopmentPage.ts`, `marker_job_id` in `siteChangeOrders.ts`). Move it in this PR too if it stays small, or say on this card that it is left.
- **Docs.** The `docs/GLOSSARY.md` sentence *read three ways until the typed job column lands* is amended, with card #491's row 7.

## What is left

Nothing to build, and the walk's rest (the `next` line above). The Development page's read moved to the typed column in v2.9620, a client PR that owed nothing on prod: `readSiteChangeOrders` in `fetchDevelopmentPage.ts` reads two ways, and `siteChangeOrders.ts` places a row by the job window's rule. PR 2 had left it because the typed column names a job for a row that only names its bid, and the site's kernel places a row by the job it names. Where each row lands, before and now, is the table in `docs/recent-features/v2.9620.md`. On prod that day no row landed differently.

## How to verify

1. On a ZZ Test job with a ZZ Test change order signed and put on the job since v2.9555, open the job and press **Bill**.
2. The card *Change orders on this job* lists it under *Needs you* as *On the job · not billed yet*, with **Bill it**.
3. Press **Bill it**. The change order's lines are ticked on the tab and nothing else opens. This is a look only until a bill is saved.
4. Save a bill on a ZZ Test job. The row reads *Billed* under Done, and its button reaches the bill.
5. For PR 2, open a ZZ Test job with change orders written three ways (on the bid, on the job, by the field's write-up). The card lists the same rows as before the PR. Then ask the dev seat `get_job` for that job: `change_orders` lists the same rows.
6. For the Development page, open a site that holds a ZZ Test job with change orders written those three ways. The look *Change orders* lists the same rows as before v2.9620, each led by the same job.
7. For PR 3, on the job of step 1, the line the change order put on the job reads **CO 1** beside its money words on the Bill tab's money card. Under its words in ① Line Items, **CO 1 ›** opens that change order and the job closes first. A line of the contract wears nothing.
8. For PR 4, on a ZZ Test job with two change orders not billed, press **Bill it** on each. Both sets of lines stay ticked, and the press reads **Bill the N picked** with their sum. A line ticked by hand before a **Bill it** stays ticked.

Run 30's walk (2026-12-09, job ZZ3001) passed steps 1, 2 and 3, step 5 for rows on the job's one bid, and step 6. Step 4 stopped at **Bill the N picked**, which writes a draft bill, so *on bill N, not sent yet*, *Billed* and the door to a bill are not seen on any screen yet.

## What this card does not cover

The three asks of the live walk on card #491 (*What the live walk asked*) each wait for the owner's call and stay on that card.
