# Lien Desk Architecture Map

---
file: docs/LIEN_DESK_ARCHITECTURE.md
type: Architecture Map / Decomposition
purpose: Step-0 map for the decomposition of src/components/jobs/LienDesk.tsx (LienDeskModal.tsx until v2.6781; 3,019 lines at the map's anchor) per PAGE_DECOMPOSITION_PLAYBOOK.md — the Texas Chapter 53 Lien desk (§ 53.056 monthly notices, § 53.052 affidavits, § 53.057 retainage notices, the lien Timeline, the Calendar) that the page src/pages/LienDeskPage.tsx mounts (the Pipeline board until v2.6780). Inventories every region (state, memos, effects, handlers, writes, extracted Lien* children, lien kernels, test coverage) so extraction can proceed without re-reading the file; lists the large neighbouring Lien* modals without mapping them.
covers:
  - src/components/jobs/LienDesk.tsx
mapped_at: bc5f56a52b
audience: Developers, AI Agents
last_updated: 2026-12-17
---

The run and the two delivery functions check signed unconditional final waivers and closeout holds before new notice dispatches.
A combined paper carries the block from each job.
The run flags duplicate tracking across recipients.
[Verified job closeout](./dev-mcp/README.md#verified-job-closeout) checks paid status and proof before setting one unsent item aside.

> **Line numbers are as of `bc5f56a52b`** (the `mapped_at` commit), where the file is 3,019 lines.
> The map was re-drawn whole on 2026-11-17, after thirteen cuts took the file from 5,371 lines to 3,019 in one day.
> The map before it was anchored to a 2,251-line file at `f423bd6e5`.
> Its region dossiers, with their notes by version, are this file as it stood at `bc5f56a52b`.
> Regenerate the fact sheet with `npm run map -- src/components/jobs/LienDesk.tsx`.
> The file is one of the busiest components (113 commits in the 90 days to the anchor), so re-check a range before a move.
> The dated notes below say what each version added.
> The regions under them say where each thing lives now.

## What this surface is

A recorded affidavit wins over stale drafts in buildLienAffidavitQueue, and affidavitDeadlineWords uses the clerk and service dates.
LienPaperReview compares the actual paper with lien_paper_check before approval and fresh output, while the filing and service recorders stay independent.
The reviewer checks actual scans, resolves the scope and explains differences, with a new review after a material change.
The lien_paper_events history keeps the comparison and per-filing changes to envelope evidence.

ReviewIssue opens the same history by job ID from desktop next actions, the phone job screen and all three paper panes (v2.9766).
A grouped run requires a job selection.


> **v2.7503 (a take-back clears the signature, the owner's *I like the idea of wiping the signature when it is sent back* of 2026-11-16):** `takeBackLienDeskItems` writes `LIEN_DESK_SIGNATURE_CLEAR` with the print stamp, and a signed row keeps `fields.signatureCleared` beside `fields.runTakenBack`.
> Until then the write changed `fields` and left the columns, so the signature went stale by its hash without a word.
> `runTakeBackConfirm` takes `signed` (`runSignedCount`) and says the signatures come off;
> `runNoticesTakenBack` nulls `signature` in the window;
> the desk's *Back to Approved · to print* asks first on a signed notice (`takeBackNoticeConfirm`).
> The hash rule is unchanged.
> The four records written into a sent notice's `fields` (promise, owner's call, GC's okay, courtesy) changed the hash the same way until v2.7565.
> **v2.7565 (a record on a mailed notice leaves its signature standing, punch list #370):** `lienFieldsHash` leaves the desk's four record keys out at the top level of `fields` (`LIEN_FIELDS_RECORD_KEYS` in [`_shared/lienFieldsHash.ts`](../supabase/functions/_shared/lienFieldsHash.ts)), so a promise, the owner's call, the GC's okay or a courtesy record written after the mailing is no change to the paper.
> It is a list of record keys, never of printed keys, so a key it does not name still voids a signature.
> `runTakenBack`, `signatureCleared` and `redrawn` stay inside the hash, since each is written with the clear.
> `lienFieldsHash.records.test.ts` holds the list to the four writers' own output.

> The [notice review tools](dev-mcp/README.md#reviewing-a-lien-notice) and both run builders use lienDestinations for notice-specific envelopes.
> The signed draft holds noticeRecipients and the printed snapshot retains the effective addresses.

> **v2.7517 / v2.7520 (a notice whose stored paper and bills have parted, the owner's report of 2026-11-16 of a packet that stated two amounts):** a desk item keeps the paper as drafted in `fields.notice` and the run prints it whole, while the pay page, the divider and the invoices read the bills as they stand.
> [`lienNoticeParted.ts`](../src/lib/jobs/lienNoticeParted.ts) is the one rule: `lienNoticeParted(paper, now, source)` sets the stored money beside what the desk would draw today (the claim, the retainage inside it, the split by month), with `lienNoticePartedWords`, `lienNoticePartedHold` and `runNoticePrintRefusal`, the answer every print route asks.
> `buildLienDeskRun` and `buildLienRetainageRun` set `RunNotice.parted`;
> `runEnvelopeHold` holds the envelope, `runNoticeProblems` holds the checklist row, and `combineNoticesByProperty` carries the hold from any job on the paper.
> A notice already printed is exempt from the money hold.
> Since v2.9770 the [owner review](migrations/20261215064406_lien_owner_review.md) holds even a signed or printed notice until its owner and parcel are reviewed and any outdated paper is taken back.
> `useLienOwnerReview` is the one confirm behind the timeline, the gate and the owner pane, and `ownerGatePrompt` in `lienOwnerPrompt.ts` words the gate by what is missing: the owner mailing address, the parcel ID, the review itself or the site address (v2.9807).
> `lienRecordFieldGaps` counts the parcel ID as the record's fifth field since v2.9807.
> The way back is v2.7520: `LienDesk.tsx` draws a band over a parted paper past a draft (`data-lien-desk-parted`, `lienNoticePartedBand` in [`lienNoticeRedraw.ts`](../src/lib/jobs/lienNoticeRedraw.ts)) and **Redraw from the bills ▸** (`data-lien-desk-redraw`, `canRedrawItem`: awaiting, approved or held, not printed), which asks (`lienNoticeRedrawConfirm`), then `redrawLienDeskItem` in `lienDeskIo.ts` writes `fieldsRedrawn` (today's paper and `fields.redrawn`) with `LIEN_DESK_SIGNATURE_CLEAR`;
> the status stands.
> The desk's signing presses sign what the pane shows (`fieldsToSign` over `lienNoticeSignFields`, the row rewritten first when its hash differs), and the notice's date is today's until the paper is signed, printed or sent (`paperDateStands`).
> The run window, the phone's approval card and Put a GC on notice still sign the stored row.

> **v2.7509 / v2.7535 (retainage a GC holds that nobody recorded, fix A of the retainage clock check):** the § 53.057 clock runs only from `jobs_ledger.lien_retainage_held`, so [`retainageSuggested.ts`](../src/lib/ar/retainageSuggested.ts) reads the signs of retainage with no figure on the job (`retainageShareHeld`: a bill paid at exactly 90% or 95%;
> `noteSaysRetainage`;
> `retainageUnrecordedRows`) and `loadRetainageUnrecorded` / `recordRetainageHeld` in `lib/ar/retainageHeldIo.ts` read and write.
> `useLienDeskData` makes the read with the desk's first reads (`retainageUnrecorded`, `retainageUnrecordedFailure`, never in light mode).
> [`LienRetainageUnrecorded.tsx`](../src/components/jobs/LienRetainageUnrecorded.tsx) draws the rows above the retainage piles (*Looks held · not on the job*), hidden while a pile or the find box narrows the list;
> `buildLienNextUp` adds a row a job (`retainage-unrecorded:<job>`, action `record_retainage`, target `retainage_unrecorded`, which opens the Retainage list and rings the job), `lienBoardRetainageLine` ends on their count, and the Retainage tab's count adds them.
> Edit Job's `JobFormLienContractRow` offers the same figure through `useJobRetainage`.
> Since v2.9741 the monthly notice pane edits the job's whole retainage held in place (`NoticeRetainage.tsx`), with a preview of what falls inside the claim, and locks it when the figure comes from a pay application.
> The affidavit pane draws the owner's call by line through `ownerCallParts` (v2.9741).

> **v2.7502 (Sign it again, the owner's *Yes, build it* of 2026-11-16):** [`lienSignAgain.ts`](../src/lib/jobs/lienSignAgain.ts) is the kernel behind the Ready footer's link *Sign it again…* (`data-lien-desk-sign-again`): `signAgainOffered` (the lien office or a leader;
> approved, unprinted, live, signed as it stands;
> not beside the leader's own *Not me*), the confirm's and the toast's words, and the line the notice keeps (`fields.signatureCleared`, the latest clear, with the cleared signature's day, signer, mode and storage path).
> `clearLienSignatureToSignAgain` in `lienDeskSignIo.ts` reads the row and writes `LIEN_DESK_SIGNATURE_CLEAR` plus that line, filtered on what it read, so a notice that printed or went meanwhile is refused with words.
> Nothing else is new: the re-read finds the notice unsigned and `readyBoxed` draws the signing line.
> The retainage pane and the run window do not offer it yet.

> **v2.7558 (a notice printed from its Lien window comes out as the run prints it, the owner's ask of 2026-11-16):** the notice tab's Print in [`LienFilingTabs.tsx`](../src/components/jobs/LienFilingTabs.tsx) prints through [`lienNoticeOneOff.ts`](../src/lib/jobs/lienNoticeOneOff.ts): the redrawn help sheet once, then for each envelope the run's divider and that copy's pages (the owner's carries the pay page, the contractor's as `runPayPageBlocks` decides;
> no cover letter, which the window never prints).
> No signature prints from the window, so the sheet keeps the ink step and the press's line says so.
> *Just this one* on the desk opens the run window since v2.7512, whose front page is *Today's mail*: the two routes keep different front pages on purpose.
> The recording step's photo is v2.7557.

> **v2.7508 (a notice that already went, applied to a job;
> the owner's ask of 2026-11-16):** the footers' *Already mailed?
> Record it* mounts [`LienNoticeAlreadyWent.tsx`](../src/components/jobs/LienNoticeAlreadyWent.tsx) in place of the by-hand pane.
> It reads the notices on record at the job's property under its original contractor (`loadLienApplyContext` in [`lienNoticeApplyIo.ts`](../src/lib/jobs/lienNoticeApplyIo.ts): the job's saved property record and any other with the same parcel, or the same street and owner).
> With none, or on *It is not on this list.
> Record it now ›*, it draws `LienNoticeByHandPane` as before.
> With one or more it draws [`LienNoticeApplyPane.tsx`](../src/components/jobs/LienNoticeApplyPane.tsx): pick the paper, tick the month, read the checks, type a reason when warned.
> The rules are pure in [`lienNoticeApply.ts`](../src/lib/jobs/lienNoticeApply.ts): `lienRecordedPapers` groups filing rows into papers by the owner's send day and mail number (a packet id is not enough, one paper recorded in two sittings holds two), `lienApplyChecks` gives the refusals and the warnings, `lienApplyPayload` is the one `job_lien_filings` insert with `applied_from`.
> `applyLienNoticePaper` writes it and sets the waiting desk item aside (`voided_at`, `fields.setAsideNoticed`), never *sent*: the items guard lets only a master or dev put a status back to approved, and a set-aside item keeps its approval and signature for the undo.
> `undoLienNoticeApply` runs from `LienFilingTabs.tsx`'s *Undo* on an applied row.
> No reader of a job's notices changed: the month check, the affidavit's notice paragraph and its gate read filing rows.
> Since v2.8027 (Grace's yes of 2026-11-20) a missed notice with no month still due hands the step its closed months to tick (`lienApplyMonthsOffered` in `lienNoticeApply.ts`), where it handed none and the step's Apply could only refuse.
> Since v2.8115 (the owner's answers of 2026-11-20 to the audit of punch list #361) that step opens with no paper picked and no month ticked on such a notice (`lienApplyStartsBlank`, handed down as `apply.startBlank`), where the closed months arrived ticked and one typed reason cleared the warnings for all of them.
> A draft, awaiting, ready, printed or held notice still opens it with its own months ticked and a lone paper picked.
> With no month to apply, `LienNoticeAlreadyWent` is the by-hand record at once: handed no month it does not read the property's papers, and when every month offered already has a notice on the job the read ends on the by-hand record.
> The step tells the desk when it has its final pane (`onReady`, once per read and at mount when none is made), and `byHandPane` lands the pane on its last section again, since the watch on the footer's growth stops after 4 s and a read held longer grew the step past the window.

> **v2.7490 (the title bar's run door is retired, punch list #362, the owner's *Retire it everywhere* of 2026-11-16):** `LienDesk.tsx` draws no `data-lien-desk-run` on a computer;
> the meter, the small words and `runHiddenByView` / `lastRunWidth` went with it, and [`lienDeskTitleBar.ts`](../src/lib/jobs/lienDeskTitleBar.ts) has no `run` part (the line needs about 1,039 px for all five tools, 284 less).
> The run opens from the Board's notices' print on To do (`openWholeRun`), By paper's *Approved · to print* pile head and a notice's footer, and By date's mail numbers on a printed notice;
> By job has no door.
> A phone keeps the run as the first row of More.
> `runDoorPill`, `runDoorTail` and `lienRunPill` lost their last caller with it and are deleted, with their tests.

> **v2.7489 (the run window says which paper it holds, and shows the property's street beside a job's name;
> the office's two reports of 2026-11-16):** `lienRunWhatWords` in [`lienRunWords.ts`](../src/lib/jobs/lienRunWords.ts) words the head's line (`run-what`): the monthly notices (§ 53.056) approved and not yet mailed, a job whose notice already went is not here, lien affidavits are not here either;
> the **?** adds where the affidavits print.
> [`lienRunStreet.ts`](../src/lib/jobs/lienRunStreet.ts) `lienRunStreetBeside(jobName, address)` gives the street of the property record the job points at (`customer_address_id`) when the name does not say it;
> `buildLienDeskRun` and `buildLienRetainageRun` put it on `RunNotice.street` beside `propertyId`, and the checklist's row and the envelope card's copy line draw it.
> The line that counts a property's other jobs is v2.7559: [`lienRunEnvelopeProperty.ts`](../src/lib/jobs/lienRunEnvelopeProperty.ts) builds the desk's jobs by property record (`lienRunProperties`) and words one line an envelope (`lienRunEnvelopePropertyLine`) with the whole-property view's lines and tally;
> `LienDeskRunModal` draws it on each envelope card (`run-property-<n>`) and its press opens the property card over the run through `onOpenProperty` ([`recent-features/v2.7559.md`](./recent-features/v2.7559.md)).
> Fragment: [`recent-features/v2.7489.md`](./recent-features/v2.7489.md).

> **v2.7481 (un-print one notice from its own row;
> the office's ask of 2026-11-16):** in `LienDeskRunModal` a ticked Printed is a press on every row the run could take back (`unprint` on `LienRunChecklist`, `run-check-unprint-<id>`).
> It opens a confirm (`runTakeBackOneConfirm` in [`lienRunTakeBack.ts`](../src/lib/jobs/lienRunTakeBack.ts), `run-take-back-one-confirm`) and `takeBackThese([id])` calls the host's `onTakeBack` for that id alone: no new write.
> A row marked by hand gets a one-press undo strip (`run-marked-undo`, `runMarkedPrintedWords`) until a number is typed on it.
> Both wait on `stamping`, the desk's printed stamps still in flight, so an undo pressed at once does not find the row unprinted.
> More ▾ → *Take back…* is still the whole run.
> Fragment: [`recent-features/v2.7481.md`](./recent-features/v2.7481.md).

> **v2.7477 (the run window's one count, three steps and one press;
> punch list #362, the owner's go of 2026-11-16 on `to-dos/lien-to-do-one-run/run-window.html`):** [`lienRunParts.ts`](../src/lib/jobs/lienRunParts.ts) `lienRunParts(rows, envelopes, { leaderName, together })` puts every notice in one part (`held` · `wait` · `ready` · `owe` · `record`) and gives the step the run is on, the journey's three nodes, the count line, the envelope counts and the one press;
> `lienRunSubLine` is the second line and `LIEN_RUN_GROUPS` the row groups.
> `LienDeskRunModal` reads it everywhere a number shows, and its two presses take what the count says: `printPacket('ready')` prints the ready notices whole and *Record N mailings* takes the `record` part.
> To make that true the window stacks the envelopes by part (`stackOf`: what prints now, what printed, what is stopped), so a stopped notice shares no envelope with a ready one and a number typed after a print reaches only what printed;
> `runPacketHtml` takes the stopped envelopes as `alsoHeld` so page 1 still lists them in red.
> `LienRunJourney` draws the three nodes, `LienRunChecklist` draws its rows in groups under heads that fold, and the foot is two lines, More and `run-press`;
> Combine, the Docsmit door, *Mark N printed* and *Mark N signed* sit under More.
> Gone with their callers: `runJourney.ts`, `runFootAction.ts`, `lienRunFootWords`, `lienRunChecklistWords`, `runRecordSplit`, `runRecordWords`, the lanes strip.
> The liens' lane is drawn and not built.
> Fragment: [`recent-features/v2.7477.md`](./recent-features/v2.7477.md).

> **v2.7470 (a print at the foot of each Board column, punch list #362, the owner's *Yes, build this* of 2026-11-16):** [`lienBoardPrints.ts`](../src/lib/jobs/lienBoardPrints.ts) `lienBoardNoticePrint` / `lienBoardAffidavitPrint` turn the desk's counts (the run door's and By paper's print plan's) into a press with its count, the line for what it leaves out with its door, and a short form.
> `LienBoard` takes them as `prints` and since v2.7708 (punch list #383, the owner's *Build B but with the action button in the same line as the title of the card*) draws each on the title line of the bin it empties (`side.bin`, `LienBoardBinPress` with its `lines`), nothing between the tiles and the columns (one band there from v2.7483;
> at each column's foot in v2.7470), a phone's two in one row under its tiles and, since v2.8346, under its flow (over its folded bins until then), where the third tile only reads;
> since v2.7847 that row is a grid of equal columns, a column a press, where a wrapping flex row dropped the second press under the first on a 375 px phone;
> `lienBoardMailNumbersPress` hands *Approved · to mail* the run's door while notices still wait to print, and the desk's `boardBinPress` map carries it with the liens' copies and the leader's press;
> since v2.7712 an approved notice with no signature stands in a bin of its own, *Approved · to sign* (`to_sign`, `noticeStageOf` over `lienItemUnsigned`, two stages left), whose press is the office's reminder or the leader's `lienBoardSignDoor`, so the print bin and the third tile count what the print takes and the notices' print has no line;
> since v2.7853 the leader's door counts his own notices alone (`lienBoardSignSplit` over `lienViewerLeadsJob`, the rule `lienBoardForLeader` approves by), `lienBoardSignDoor` words the press, the line for what waits on another leader and the chip over By paper's list, the door narrows that list through `calendarJobFilter`'s `words`, and a leader with none of his own, a master or a dev, reads the office's reminder;
> since v2.7714 `Bin` draws a blue left edge where its press is live and not `quiet` (`data-act`, with the kernel's `lit` and `lienBoardLitBin` gone), folds an empty bin to one line (`data-folded`), and drew Missed `inline` on the column's heading line until v2.7796 (`data-lien-board-heading`, where Held stood too until v2.7783), and `lienBoardSendDoor` words the affidavits' *To send* press;
> since v2.7796 the `missed` stage is each column's closed end (`LienBoardBin.closed` in the place of `beside`, with `Bin`'s `inline` gone, `data-lien-board-closed`, named by `lienBoardStageWords` from `LIEN_CLOSED_BIN_WORDS`), drawn after the flow with no arrow and a dashed chip (`data-closed`, amber with `lateNotice`), `pileFor` puts an affidavit not filed past its day in `missed` whatever its status, and a notice in pile `missed` has a chip only while `lienNoticeWindowClosed` says a closed month is unrecorded;
> since v2.7801 a closed chip's destination is `{ kind: 'closed' }`, `LienDesk` holds `closedWalk` and builds each paper with `closedPaperFor` (`lienClosedFacts` over the desk's two entries and the job row), `boardBinPress` hands both closed bins `lienClosedAnswerPress`, and `LienClosedWindow` writes through `lienClosedEndIo.ts` alone: `keepCollectingLienClosed` (`set_job_lien_path_answer`), `letLienClosedJobGo` (the Collections flag when needed, `set_job_uncollectible`, then Stripe's mark as `confirmUncollectible` does) and `recordLienMonthsClosed` (`noteLienWindowMissed` with a blank notice);
> since v2.7817 `useLienDeskData` reads `list_lien_closed_days` beside `list_lien_affidavit_windows`, in light mode too and answering no rows when the function is missing, and `withLienClosedDays` (`lienClosedDays.ts`) hands `buildLienAffidavitQueue` one list, so a lien day more than seven days past with no filing and no answer keeps its `missed` entry and its chip in the closed bin;
> since v2.9393 `useLienDeskData` also reads `list_lien_filed_days` (not in light mode, and no rows when the function is missing) into `filedDays`, and `lienFilingDayByJob` (`lienFiledDays.ts`) fills a filed lien's last day to file from it where `affidavitRows` has none, so `lienFlowOf` has a suit day for a lien whose filing day is more than seven days past ([`20261206071500`](./migrations/20261206071500_lien_filed_days.md));
> since v2.9413 (finding 975) `useLienDeskData` reads its jobs, their filings and the rest of the desk's detail for `lienDeskJobIds` (`lienFiledDays.ts`), the jobs of its four lists and then every job `filedDays` names, so a lien recorded by hand on a job on none of the lists shows its copies owed on the Board and in To do, and the filed-lien read still adds no row to any list;
> `LienDoNowBar` shows the short pair while pinned.
> Since v2.7896 (the owner's pick of 2026-11-18) `Tile` writes its door's words at the top right of a tile that is a press, from [`lienBoardTileDoor.ts`](../src/lib/jobs/lienBoardTileDoor.ts): `lienBoardTileDoorWords` names the `leader` and `run` doors and nothing for a tile that only reads, and `lienBoardTilePicked` tells the leader's pick by its name, so the second tile reads *Show every row ›* and carries `aria-pressed` while it is on.
> In `LienDesk` the notices' press is `openWholeRun` (no GC), the affidavits' is `printReadyAffidavits` in place, *See them ›* opens By paper at the approved notices or, for the papers on the earlier form, at the affidavits in Ready to file (at the held affidavits until v2.7783).
> Since v2.7779 the affidavits' print says what it prints with only when that is not the usual stack (`lienBoardStackNote` over `LienBoardPrintStack`, `LIEN_BOARD_USUAL_STACK`: the help sheet and the notice records, no copies), and the line's press sets the three ticks of By paper's print bar back to it in place (`onBoardPrintNote`).
> Until then every Ready to file bin read *Prints with the help sheet and the notice records* with *Change ›*, a door to the affidavits list.
> Since v2.7897 (the owner's pick of 2026-11-18) the day tile's `lineDestination` is `{ kind: 'late' }` when its line reads *N are past their day* (`lienBoardChipLate`, the rule `tiles` counts by), `Tile` draws either line as one button holding the red sentence and *Show them ›* (`data-lien-board-tile-line-press`, `LIEN_BOARD_DAY_LINE_DOOR`), and `useLienDeskBoard` holds `boardLate` beside `boardRisk` and narrows the list with `lienBoardLatePick` ([`lienBoardDayLine.ts`](../src/lib/jobs/lienBoardDayLine.ts)).
> Since v2.7908 (the owner's yes of 2026-11-19) `lienBoardRiskPick` and `lienBoardLatePick` name their line (`LienBoardPick.line`), `lienBoardDayLinePicked` matches it to the tile's `lineDestination`, and `Tile` then draws the line's door as *Show every row ›* with `aria-pressed` (`lienBoardDayLineDoorWords`).
> Since v2.7783 (the owner's pick of 2026-11-18) the Board has no Held bin: `buildChips` gives a held chip `held` and the bin of the stage it is stopped at (`lienBoardHeldBin`: a gate-held affidavit in `affidavit:ready`, a leader's hold in `awaiting`), its `stage` still `held`, so the tiles and the stages left are unchanged.
> `Chip` draws it with a dashed edge and a hold mark in its day's colour, `Bin` counts what can move (`lienBoardBinCount`) so the count is the press's number, and `lienBoardAffidavitPrint` has no line for a held paper, only for one in Ready to file on the earlier form.
> Since v2.7898 (the owner's pick of 2026-11-18) `LienBoard` takes `onRetainage` and draws the Retainage line as a row (`data-lien-board-retainage-row`): the words in their own span, then *Open ›* from [`lienBoardRetainageDoor.ts`](../src/lib/jobs/lienBoardRetainageDoor.ts), which the desk answers with `openRetainageList` (the Retainage kind, no pile, the find box cleared).
> Since v2.7852 the affidavits' *To send for Master approval* keeps the same rule: a paper the batch send leaves (`lienAffidavitSendReady` in `lienAffidavitSendReady.ts`, the send plan's own test) has `unread` on its chip, a dashed edge and a ○ mark (`data-unread`, `data-lien-board-unread-mark`), stands after the ones the send takes and before any held one, and is left out of the count.
> `lienBoardForLeader` leaves a held chip out of the leader's batch, and `lienBoardRowStage` and the chip's card say *Ready to file · held* (`lienBoardHeldWords`).
> Since v2.7845 (the owner's ask of 2026-11-18) a folded bin's name and count are quiet: `Bin` spreads `LIEN_BOARD_QUIET_HEAD` (`var(--text-muted)`, weight 600) onto both from the same `folded` flag that draws the dashed edge, so the edge and the grey name cannot disagree, and an empty bin with a live press is not folded and keeps its name at full strength.
> Since v2.7893 (the owner's pick of 2026-11-18) `column` draws both headings in `LIEN_BOARD_COLUMN_HEAD_COLOR` (`var(--text-muted)`), blue and red until then, so no heading on the Board is red.

> **v2.7461 (what was mailed, kept with the notice;
> the owner's ask of 2026-11-16, one file per notice):** [`lienMailedCopies.ts`](../src/lib/jobs/lienMailedCopies.ts) is the kernel: the list as stored (`parseLienMailedCopies`, `lienMailedCopiesWith`), the file a row takes (`lienMailedCopyProblem`, `LIEN_MAILED_COPY_ACCEPT`), its name in Drive (`lienMailedCopyName`), the record's saved copy (`lienMailedCopyDocument`) and the words.
> [`lienMailedCopiesIo.ts`](../src/lib/jobs/lienMailedCopiesIo.ts) `addLienMailedCopy` puts the file in the job's folder (`putJobFolderFile(jobId, 'sent', …)`), reads the notice's list fresh and writes it whole to `job_lien_desk_items.mailed_copies` (migration 20261117001500, v2.7460).
> `RunNotice.mailedCopies` and `LienRunRow.mailedCopies` carry the list;
> `LienRunChecklist` hands each row to [`LienRunMailedCopies.tsx`](../src/components/jobs/LienRunMailedCopies.tsx) (its own file since v2.7525), which draws the files and, on a printed paper row, the press (`mailedCopies` prop, `MailedCopyPress`);
> `LienDeskRunModal` validates, uploads and tells the desk (`addCopy`, the `addMailedCopy` prop for tests);
> `recordLienDeskRun` hands each filing `lienMailedCopyDocument(n.mailedCopies, typed)`, so the Lien window's *Saved copy* shows it.
> A combined notice keeps its files on the lead job.
> Since v2.7525 `buildLienRetainageRun` reads the column too, so a § 53.057 notice's row has the press and its file is named *Retainage notice as mailed* (`lienMailedCopyName`'s `paper`), and a listed file has **Take off**: the row asks first (`lienMailedCopyTakeOffAsk`), then `removeLienMailedCopy` reads the list fresh and writes it without that file (`lienMailedCopiesWithout`, told apart by `lienMailedCopyKey`).
> Since v2.7699 the file then goes to Drive's trash: `removeCopy` awaits the list's write, then asks `drive-link`'s `trash` through `takeFileToTrash` (`jobFolderTrashIo.ts`), which never throws and answers where the file is now.

> The function trashes only a file in the job's Sent by us folder that no row of `job_lien_filings` or `job_lien_desk_items` for that job still names (`_shared/driveTrash.ts`, `lienRowsUse`), so a file that is also a record's saved copy stays.

> The line under the row says where the file is (`fileTakenOffWords`), offers the trash a second try where one can help, and **Put it back** untrashes the file and lists it again (`restoreLienMailedCopy`).

> Nothing is deleted from Drive: the service account may trash a file and may not delete it.

> Since v2.7743 a receipt takes the same door: [`LienReceiptPhotoPress.tsx`](../src/components/jobs/LienReceiptPhotoPress.tsx) awaits its caller's write (`onTakeOff` and `onSaved` may answer a promise), then asks `takeFileToTrash` and draws the same line under the press, with **Put it back** and **Try again**.

> **Replace** sends the file it took the place of to the trash once the record names the new one, and offers no **Put it back**.

> A caller that writes the record at once answers its write's promise and rejects when the write did not land, so the file stays: `LienServeWindow` (`setReceipt` over `keepCopy`), `LienFilingMailProof` (`setReceipt`) and the Lien window's service step for a receipt the filing already holds (`setServiceReceipt` in `LienFilingTabs`, through `keepLienCopyProof`).

> A caller that only holds the link in its form answers nothing, because no record names the file yet: the run's checklist (`receiptFor`) and the Lien window's § 53.056 sends.

> A receipt link that is not a Drive file's (`driveFileIdOfUrl`) is only forgotten, and the clerk's stamped page is left alone.

> **To do through a selected day (v2.9825).**
> The Board and Get it right share the open paper test in `lienBoard.ts`.
> The desk passes the same cutoff to the Board, checklist, action rows and `LienDailyPanel`.
> `lienDaily.ts` keeps proof separate from eligibility.
> `useLienDailyReviews` checks affidavit forms.
> `useLienPacketDownload` compares a fresh plan and final item versions before saving the stack without calling the print or filing paths.
> `LienTodoSearch` searches permitted jobs and saved copies independently of that period.

> **v2.7456 (To do follows the Board, punch list #362 step 4, the owner's pick of 2026-11-16):** [`lienNextUpByBin.ts`](../src/lib/jobs/lienNextUpByBin.ts) `groupLienNextUpByBin` puts the rows `groupLienNextUp` orders into one group a bin (`lienBoardRowBin` in `lienBoard.ts`: the bin's key, name and place), the notices' column first, each head with its papers and what they owe.
> Since v2.9430 (punch list #479) `totalOf` there counted a job's open amount once within one total, by the job's id, in the list by bin, which the desk no longer drew and v2.9437 took out.
> Since v2.9435 the rule stands where To do reads it: `lienRowsOwed` in [`lienNextUpViews.ts`](../src/lib/jobs/lienNextUpViews.ts) counts a job once within one total, a stack counting each of its jobs and a job under two heads whole under each, and a section's head and a stack's own row in `LienDeskNextUp` both read it, so the two never disagree and the count of papers is unchanged.
> `lienBinFolds` names the folds the desk has a press for (the ready affidavits under the print door's words, the ones to send under the batch send's), each a row keyed `fold:<bin>:<action>` whose press is `{ open: 'affidavit_pile', pile }`, a new `LienNextUpTarget` that `actOnNextUp` opens as the Affidavits list at that pile.
> A bin whose papers all wait on the leader names him and carries the reminder press;
> everything not due inside the week is one group, **Later**, folded while something needs someone now.
> `LienDeskNextUp` takes the Board's rules as `byBin` on a computer and on phone To do.
> On phone To do, `phoneReadyAffidavits` applies only the `affidavit:ready` / `file_affidavit` rule to the office's eligible print jobs and keeps the original rows for expansion (v2.9790).
> Its print button opens the Ready to file list with the stack's job IDs, even after a job was open.
> `useLienDeskAffidavits` uses the same IDs for the print count and papers, rechecking holds and keeping the daily plan’s eligible jobs and Board pick when the search changes.
> The stack carries the first due day and each job's balance once, and Date keeps its individual phone rows.
> The leader's groups and Reminders are `groupLienNextUp`'s, unchanged.
> Since v2.7899 (the owner's pick of 2026-11-18) the head over the bins' groups reads [`lienNextUpNowWords.ts`](../src/lib/jobs/lienNextUpNowWords.ts): `lienNextUpNowWords` sums the parts' `papers` into *27 papers* and the Later group's into *12 more under Later* (`data-lien-next-up-now-later`), and the tab's `lienNextUpCount` is left as it is, rows the viewer can move.

> **v2.7448 (one name for each step from approval to mailing, and one count of what waits on the leader;
> the owner's ask of 2026-11-16):** [`lienRunWords.ts`](../src/lib/jobs/lienRunWords.ts) holds the two step names (`LIEN_RUN_STEP`: *Approved · to print* for the `ready` pile, *Approved · to mail* for `printed`), the two presses (`LIEN_RUN_ACT`: *Print and mail*, *Enter mail numbers*), `lienRunActFor`, `lienRunActLabel` (*Print and mail 15*, *Enter mail numbers · 4*), `lienRunWindowTitle` and the sentences a toast ends on (*It now waits to print.*).
> Every door to the run reads them: `runDoorWords` (now `{ act, label, count }`) and `lienRunPill` for the title bar and a phone's More, the pile head, the two notice footers, the retainage pane, By date (`lienCalendarBuckets`, `lienMarkCards`), `lienNextAct`, `lienActWords`, `lienNoticeFootHead`, the legend and `BUTTON` in `lienNextUp.ts`.
> The Board draws the two piles as two bins (`to_print`, `in_mail`) and its third tile reads `LIEN_RUN_TILE_LABEL`.
> **The leader's count:** `lienItemUnsigned` (`lienNoticeSignature.ts`) is the one rule for an approved notice with no signature;
> the Board marks its chip `unsigned`, `lienBoardLeaderWaits` sums *to approve* (the awaiting chips of both columns) and *to sign*, the second tile shows the sum with `lienLeaderWaitWords` under it, its press is `{ kind: 'leader' }` → `lienBoardLeaderPick` (a `papers` pick, `boardLeader` in `LienDesk.tsx`), and `runDoorPill` says the same count as *N for Sam to sign*.
> Remind acted on the approvals alone, under the head *Waiting on Sam to approve* (`groupLienNextUp`), until v2.7491 put the approved notices that wait on his signature in the same press.
> Inside the run window *Print the packet* and *Record N mailings* keep their words.

> **v2.7330 (the Board's kernel, the owner's ask of 2026-11-15, PR 1 of 4):** [`lienBoard.ts`](../src/lib/jobs/lienBoard.ts) `buildLienBoard` over the desk's book (`queue.entries`, `affidavits.entries`, `retainage.entries`) → two columns of bins (`LIEN_BOARD_NOTICE_STAGES` needs_owner · to_send · awaiting · to_print · in_mail · sent, held · missed beside — `to_print` since v2.7448, when the `ready` pile left `in_mail` for a bin of its own;
> `LIEN_BOARD_AFFIDAVIT_STAGES` needs_property · needs_notice · to_send · awaiting · ready · filed, held · missed;
> `needs_notice` since v2.7457, the pile `affidavitWaitsOnNoticeAlone` gives a paper not yet sent whose one closed gate is the notice), each chip with its day, `stepsLeft`, `urgency` (`day` · `week` · `waiting` · `later`), `atRisk` (the stages left outrun `lienBoardWorkingDaysLeft`), its `destination` (the desk's door for the stage: property at a focus, paper by tab, run by item, Lien window) and `pairKey` (a job in Needs the owner and Needs the property facts for the one reason, or since v2.7457 an affidavit in Waiting on its notice beside that notice, `LienBoardPair.reason` `owner` · `notice`);
> four tiles (`by_day`, `waiting`, `in_mail`, `unpaid`), the lit bin, the arrows (`lienBoardArrows`, the cross from Sent to Waiting on its notice), `lienBoardRetainageLine`, `lienBoardDots` for the Dashboard and `lienBoardForLeader` (his two Awaiting bins, one `batchWords` press).
> Since v2.7371 (punch list #362, step 2) the at-risk rule is shared with the list: `lienBoardRiskPapers` (`kind:jobId` → `stepsLeft` of the open at-risk chips), `lienBoardRowRisk` for a To do row, `lienBoardRiskPhrase` for the tile's line and the list's head, and `lienBoardRiskPick`, the day tile's red line as a pick (`lineDestination: { kind: 'risk' }`, `LienBoardPick.papers` / `.words`);
> `groupLienNextUp(rows, { risk, riskLabel, amount })` draws *Needs you now* in parts (`risk`, `waiting`, `now` as *On track*, each `part`;
> `lienNextUpNowHead`), and [`lienLeaderReminder.ts`](../src/lib/jobs/lienLeaderReminder.ts) plans and words the waiting head's press (`remindLeader` in `LienDesk.tsx`, over `tellLeaderOfLienApproval` and `tellLeaderOfLienAffidavits`).
> Since v2.7478 a retainage notice is one of the plan's notices (`LIEN_REMINDER_HOLDS.retainage` is gone, the retainage pane's send tells the leader through `tellLeaderOfLienApproval`, and `notify-lien-approval` words it with `lienRetainageApprovalPush`);
> since v2.7491 an approved, unsigned monthly notice joins as kind `signature` (`plan.signatures`, one call of `tellLeaderOfLienSignatures`, the function's `{ kind: 'signature' }` under `lienSignatureAskable`, and the Board's notice print line carries the same press);
> the hash that says *unsigned* is `supabase/functions/_shared/lienFieldsHash.ts` (`lienRowUnsigned`), which `lienNoticeSignature.ts` re-exports so the function and the desk hold one rule.
> Since v2.7495 every reminder also texts the leader the link (`lienReminderText` in `_shared/lienApprovalPush.ts`, the answer's `text_sent` / `text_said`, read by `lienReminderTextOf` in `lienLeaderTold.ts`);
> a send for approval is not texted, and a text never fails the call.
> Since v2.7372 (step 3) a computer's row is two lines (`data-layout="two-line"`): `lienBoardRowStage` gives the row its bin's name, `LienNextUpRow.detail` the one thing to know (a notice's months, `lienGateHoldWords` for an affidavit's missing fact from `gateAct`, `lienWaitedWords` for an approval), and [`lienRowWords.ts`](../src/lib/jobs/lienRowWords.ts) composes them (`lienRowLine`), words the affidavit's notice (`lienAffidavitNoticeTag` over `lienAffidavitOwnerSends`, and since v2.7457 over [`lienAffidavitNoticeStanding.ts`](../src/lib/jobs/lienAffidavitNoticeStanding.ts): where a notice not yet on record stands, read from the notice's own pile, with every string the To do row, the chip's door, the pane's gate row, band, hold line and gates head say for it, and the notices pile the row's press opens;
> since v2.7527 `lienActFor` takes the standing too, so the Pipeline's lien line, the AR chip and the Lien window's header name the notice's own next step (`lienAffidavitNoticeStandingOnDesk` for a reader that holds only the notice's pile)) and decides the day a head carries (`lienHeadDay`);
> the bin's name opens the step card (`data-lien-next-up-stage`), a row with no bin keeps `LienStepMark`;
> since v2.9131 (punch list #460) a computer's row of one job ends that line with the door to its job's Lien window (`data-lien-next-up-window`, *Lien window ›*): [`lienRowWindowDoor.ts`](../src/lib/jobs/lienRowWindowDoor.ts) gives the door and its paper, `LienDeskNextUp`'s `onOpenLienWindow` takes it, and `LienDesk.tsx` opens the window by the paper as the off-list card does, a run, a fold and a phone's row having none;
> since v2.9245 (finding 848) the kernel's comment and the guide say which paper each kind of row opens on, a notice's tab, an affidavit's, and for a retainage row the window's first tab, the Demand letter, since the window has no tab for a retainage notice;
> since v2.9276 (punch list #486, the owner's picks of 2026-12-03) the window has a **Retainage** tab, third after Notice and on every job: [`lienRetainageTab.ts`](../src/lib/jobs/lienRetainageTab.ts) (`buildLienRetainageTab`) answers its standing line, its facts, what comes next and its doors from the job's contract day, its `retainage_53_057` filing and the desk's pile, and `LienRetainageTab` draws them and writes nothing;
> On a phone the Retainage tab opens the same `LienStopPaperWindow` as the desktop timeline, outside the collapsible header so folding it cannot hide the mailed copy (v2.9796).
> Each opening of a job owns its filing records and open stop, even when the same modal returns to an earlier job.
> Only the latest request for that opening may supply records or raise a read warning, and every returned row must match the job.
> Retainage waits for a confirmed read before showing a mailing status.
> With a contract end date the window also waits for that read before drawing its path or naming the next step.
> Only the modal supplies the tab’s mailed date to `buildLienTimelineFromWindow`, so the path marks the notice sent and the other callers keep their previous behavior.
> A failed first read explains how to retry.
> Empty and void-only results still count as confirmed.
> A failed refresh keeps the current opening's confirmed rows (finding 817).
> Since v2.9295 (finding 874) the tab and the path's retainage stop count from `retainageContractFacts`, the day our contract ended and the retainage held as the window's own read of the job has them once it lands, since Edit Job writes both straight to the job and an opener's row can be a save behind.
> Since v2.9361 (finding 892) who the job contracted with follows the same rule: `gcCustomerId` in `LienInstrumentsModal` is the GC on the window's own read of the job, and `isSub`, the strip's notice step, the work months, the tabs' job, the original contractor's name and address and the read of the GC's customer row and email all count from it, never from the opener's row.
> Since v2.9304 (finding 878) the Pipeline reads its light copy of the desk's lists again when a reload of the jobs moved a fact those lists are built on: `lienDeskFactsOf` and `lienDeskFactsMoved` in [`lienDeskFacts.ts`](../src/lib/jobs/lienDeskFacts.ts), one effect in `JobsStagesTab`, so a row's lien chip follows a save in Edit Job whoever opened it.
> Since v2.9298 (finding 873) the tab draws its desk door only while the desk's Retainage list holds the job: the window calls `lien_retainage_standing(job, 180)`, which asks `list_lien_retainage_windows` for that one job and says why a job is off it, and `retainageDeskStanding` takes the desk's own row as a yes and anything short of a yes as a no.
> Since v2.9462 (finding 1002) `retainageDeskStanding` takes a third word, that the desk leaves this job out for this viewer, and then there is no desk door whatever the database says: `LienInstrumentsModal` says it for a ZZ test job while the viewer hides them (`useZzTestJobsHidden`, `isZzTestJob`), and since v2.9466 does not ask the database where such a job stands.
> Off the list the office's doors go to Edit Job through the window's `onOpenEditJob(jobId, 'lien-contract' | 'gc')`, which `JobsStagesTab` and `LienDeskPage` answer after closing the window, and `LIEN_RETAINAGE_TAB_LANDING` names each door's landing.
> Since v2.9305 (finding 879) `JobFormLienContractRow` tells Edit Job of each write that landed (`onSaved`, handed through `JobFormEditFactRows` as `onLienContractSaved`), so the opener's `onSaved` runs for a save on *Our contract on this job* as it does for every other row, and the Lien window's return hears it.
> Each opener arms `useLienWindowReturn` at the door, and once Edit Job has closed after a save the window opens again on the Retainage tab ([`lienWindowReturn.ts`](../src/lib/jobs/lienWindowReturn.ts)).
> Since v2.9411 (finding 977) a close with nothing saved keeps the wait, marked `closed`, until Edit Job opens again or `LIEN_WINDOW_RETURN_LATE_SAVE_MS` (ten seconds) runs out, and a save's word that lands on it opens the window (`lienWindowReturnLateSave`), so a figure saved by the press that closes Edit Job still brings the Lien window back.
> a retainage row's door reaches it through `LienDesk`'s `onOpenLienRetainage`, which `LienDeskPage` answers with `initialTab: 'retainage'` and `deskRetainagePile`, and the path's retainage stop offers **Open the Retainage tab ›**;
> since v2.9356 (finding 882) a release row's door is `paper: 'release'` with `lienId`, the row's own filed lien (`LienNextUpRow.lienId`, Payoffs' `affidavitId`), and reaches the window through `LienDesk`'s `onOpenLienRelease`, which `LienDeskPage` answers with `initialTab: 'release_record'` and `releaseLienId`, where it opened the affidavit's tab and named no lien;
> since v2.9363 (finding 891) a `suit` row, the *Lien in place* row that says counsel is due, has `paper: 'affidavit'`, where it fell to the notice's tab;
> since v2.9134 (punch list #460) a computer's row under a section by act draws its sentence there (`data-lien-next-up-why`, `ValueSentence` over `LienNextUpRow.why`) in place of the stage's word and the one fact: `lienRowLine` takes `sentence` and hands back `why`, the door to the step card follows the sentence as *Steps* with the stage in its `aria-label`, a stack's fold drops `data-lien-next-up-run-sub`, and `lienRowWhy` takes `waitedDays` and `evidence` so the days an approval has waited and what the job shows of unrecorded retainage stay on the row;
> since v2.9137 a phone's row under a section by act says the same sentence in its words column (`data-lien-next-up-sub` holding `data-lien-next-up-due` then `data-lien-next-up-why`), in place of `sub` with the day after it;
> since v2.9335 (punch list #460, call 11) a row's chip says its paper in plain words (`data-lien-next-up-paper=<paper>`): [`lienRowPaperWords.ts`](../src/lib/jobs/lienRowPaperWords.ts) (7 tests) gives the paper from the row's `kind` and `action` (*Monthly notice*, *Reminder on a notice*, *Lien affidavit*, *Retainage*, *Retainage notice*, *Release of a lien*, *Lien in place*), a run and a fold say theirs as a row of one does, a reminder's chip is violet, a computer's chip column is `LIEN_ROW_PAPER_WIDTH_PX` (152, from 84), and a phone's row that says its sentence leaves its dots off so the chip and the money share its last line (`data-lien-next-up-meta`, which wraps);
> since v2.9343 (punch list #460, call 2) the band *Start here* leads To do's sections on a computer and a phone (`data-lien-next-up-section="start"`, a phone's `data-lien-phone-group="start"`): `lienStartHere` in [`lienNextUpViews.ts`](../src/lib/jobs/lienNextUpViews.ts) lifts the rows this viewer can move whose last day is today or has passed (`lienRowStartsHere`), today's first, and hands back the `rest` the sections are grouped from, so no row is drawn twice and the band with the heads outside *Waiting on someone else* still adds to the tab's number;
> a stack is lifted as one row, after the desk's folds, and `lienPhoneStartGroup` is the band as a phone's first group;
> since v2.9346 (punch list #460, call 8) a computer's row that says its sentence has no dots before it, and every such row but a fold ends its sentence with the *Steps* door to its card (`data-lien-next-up-stage`), named for its stage where it has a bin and for its paper where it has none;
> since v2.9337 (punch list #460, calls 1 and 10) the same list is drawn by the day at the top of **Date**: `LienDesk.tsx` builds the list once (`nextUpList`) and hands `LienDeskCalendarTab` the `byDate` view in its `top` slot (`data-lien-date-to-do`), `LienDeskNextUp` lifts *Start here* as To do does and groups the `rest` by `groupLienNextUpByDay` (`data-lien-next-up-day`), `lienDayCountWords` words a day's head and `lienPhoneDayGroups` gives a phone's groups under the band;
> a held affidavit's press opens `LienPaperPropertyWindow` at the chip's focus (`actOnNextUp`), and *On track* carries the door to the affidavits' batch print (`trackPress`;
> since v2.7398 its words are `lienAffidavitPrintDoorWords` in `lienAffidavitBatch.ts`, the print button's own words and a ›, *Print N for notarization ›*, drawn for the office on a computer with two or more ready).
> Since v2.7381 a chip pointed at or focused shows a card before any press: `LienBoard` takes `cardFor(chip)` and draws `ChipCard` (`data-lien-board-chip-card`, `role="tooltip"`, `pointer-events: none`) in the Board's own box at `lienBoardCardPlace` (under the chip, over it when there is no room under, beside it when neither side holds it;
> since v2.7425 by the card's measured height and by what can show it, the screen cut by the frame that scrolls To do), gone on leave, blur or any scroll, never on a phone;
> the words are [`lienBoardChipCard.ts`](../src/lib/jobs/lienBoardChipCard.ts) over the chip, the Board and the job's name, address, customer and GC from `data.jobsById` / `gcsById` (`chipCardFor` in `LienDesk.tsx`), with the To do row's `detail`;
> since v2.7419 a chip that is `atRisk` names its stages left on the card (`lienBoardStagesLeft(chip, leader)`, an ordered list under the risk line), and `stepsLeft` is that list's length, so the count and the names are one fact.
> The bin names are `LIEN_BOARD_WORDS`: *To send* landed with v2.7327, and the mail bin reads *In the run* since v2.7328 (*In the mail* in PR 1).
> Since v2.7434 the two read *To send for Master approval* and *Approved · to mail*, on the Board and on the By paper piles, where *Awaiting approval* reads *Awaiting Master approval* and *Ready to send* reads *Approved · to print* for notices and *Approved · to mail* for retainage;
> the tile over the columns keeps *in the run*.
> **v2.7332 (PR 2)** draws it: [`LienBoard.tsx`](../src/components/jobs/LienBoard.tsx) at the top of To do in `LienMonthBar`'s and `LienStepRail`'s place (`LienMonthBar.tsx` deleted;
> `LienStepRail` / `LienStepBrief` stayed in `LienDeskSteps.tsx` with no caller until v2.7451 took them out, with the notice timeline, the phone fold and the rails' counters), the arrows one SVG over the grid from the bins' measured boxes (`lienBoardArrowPaths`, the crossing one up the gutter between the measured columns, none when stacked under 760 px), a bin's head the press that narrows `nextUpRowsShown` through `boardPick` (`lienBoardPick` / `lienBoardRowInPick`, in `monthZone`'s place), the **⏱ Lien desk** title a press (`data-lien-desk-title`;
> since v2.7465 the first tab on a computer, the title's own row on a phone) that sets `kind` to `next` and brings `[data-lien-board]` into view.
> `LienDeskNextUp` lost `ready`, `printed`, `onOpenRun`, `reminders`, `onOpenReminder`, `timelineFor`;
> the desk's `reminders` memo and `timelineFor` went with them.
> **v2.7333 (PR 3)** makes them zooms: `zoomTo(chip)` in `LienDesk.tsx` opens each `destination` through the desk's doors (`setPaneFix`, the run, `onOpenLienAffidavit`, the panes;
> a paper through the page's `onZoomAddress` as a pushed entry, `state.fromBoard`, so Back returns to To do), `zoomJob` / `zoomFor` over `lienBoardChipFor` + `lienBoardDoorWords` put the same press on the To do rows' numbers (`LienDeskNextUp` `zoomFor`, `lien-next-up-zoom-<job>`), the notice and affidavit list rows (`listLabel`, `data-lien-list-zoom`) and the calendar's numbers (`onZoomJob` → `numberDoor`).
> **v2.7334 (PR 4)**: `useNeedsYouInputs` builds the Board over its light read for the office roles, and since v2.8339 (punch list #423) returns `lienDeskCard` (`lib/dashboard/lienDeskCard.ts`, three tiles and the day tile's red line) for `DashboardLienDeskCard`, a card beside the Needs you card (`data-lien-desk-card`, → `/lien-desk`), where until then `DashboardNeedsYouCard` drew `lienBoardStrip` as four dots above its heading;
> Since v2.8372 the leader the Board's second tile names is one rule, `lienBoardLeaderUserId` (the master most of the desk's papers wait on, a tie to the one met first), read by the desk's `boardLeaderName` and by `useNeedsYouInputs`, which reads that one person's row (`useLienDeskLeaderName`, named by `lienDeskLeaderNameOf` as the desk's list names him) so the office's Dashboard card says the same name;
> `lienBoardForLeader(board, { leads })` sorts what waits on the leader into the affidavits the press approves and the held (`needs your signature` for a notice, `is past its day`), `lienBoardLeaderBinPress` words the press for his *Awaiting Master approval* bin of affidavits, which `LienDesk.tsx` hands as a bin press (`data-lien-board-approve`), and `approveTheLot` asks, approves one by one through `approveLienDeskItem` and re-reads.
> His own two bins, their switch and `boardMine` are retired since v2.7708: every viewer reads every bin.
> Since v2.7435 the leader's Dashboard line `lien-notice-approve` is a card, *Lien notices · your signature*: [`lienLeaderSignCard.ts`](../src/lib/jobs/lienLeaderSignCard.ts) `buildLienLeaderSignCard` over the awaiting notices not in a prepared run (`lienDeskEntryInRun`), handed on as `lienLeaderSign` and drawn by `LienLeaderSignCardView`, red and first in Needs you while a window is within 7 days or closed unsent;
> for its money `useLienDeskData` reads `billed_open` in light mode too, for the notices that wait on the leader and no other.
> Since v2.7443 (public property, Taunya's ask of 2026-11-16): `publicJobIds` marks a chip on a property that reads as public and is unanswered (`publicMark`, ⊘, urgency *later*, no *!*), and `LienBoard` takes `over` (the desk's amber line, `LienPublicBoardLineView`, whose *Review them ›* opens `LienPublicPropertyWindow` per property) and `underAffidavits` (the bin *Public jobs · bond claim*, `LienPublicBinView`, from the read's `publicJobs`, whose door back opens `LienPublicPutBackWindow`).
> Since v2.7833 (punch list #390, part 1) both boxes in `underAffidavits`, `LienPublicBinView` and `LienOffPathBinView`, open folded: `LienBinFoldHeader` draws the header as one press (`data-lien-bin-fold`, `aria-expanded`, 44 px tall on a phone) over the words of [`lienBinFold.ts`](../src/lib/jobs/lienBinFold.ts) (`lienBinFoldLine`: *2 jobs · $9,400 unpaid* and the rows' chips counted, *1 to get the bond*, drawn folded only), each view holds its own `open` in component state, and the rows mount only while open, so a test or a walk presses the header before it reads `[data-lien-public-bin-row]` or `[data-lien-off-path-bin-row]`.

> **v2.7465 (the title is the first tab, the owner's pick of 2026-11-16, "A, title is the tab"):** the title and To do opened the same page, so on a computer the title bar has no title of its own.
> [`lienDeskTitleBar.ts`](../src/lib/jobs/lienDeskTitleBar.ts) `lienDeskFirstTab({ isMobile, count })` words the first tab: *Lien desk · 32 to do* and `titled` on a computer (the name alone until the book is in, *0 to do* with nothing waiting), *To do · 32* on a phone.
> `LienDesk.tsx` draws a titled tab with the clock mark in an `aria-hidden` span, 0.9rem at 700 on the other tabs' 1.17rem line (so the row keeps `headDoor`'s height), filled when To do is the view and `var(--text-base)` on `var(--surface)` when it is not, `data-lien-desk-title` beside `data-lien-desk-view="next"`, the desk's hint (`LIEN_DESK_HINT`) as its `title`, and the title's press (`setKind('next')` and `boardBring`).
> The `h2` stays for a screen reader and the outline as `.lienDeskOutlineHeading` (`data-lien-desk-heading="outline"`): clipped, out of the flow, so it takes no column gap, with no press in it.
> A phone draws the `h2` with its `lienDeskTitleDoor` press, More and the four tabs as before.
> The measured line has no `title` part: `LienDeskTitleLineParts` and `LIEN_DESK_TITLE_LINE_PARTS` dropped it, `views` is 383 (the tab row with a three-figure count, measured 2026-11-16;
> 290 and a 100 px title until then), and `readLienDeskTitleLine` uses the heading only to tell a bar with no way back.
> The reader now counts the way back's own 8 px margin toward the views with the button (`back` is 98, not 90): read without it the line came up 8 px short, and in an 8 px band of windows the presses fell to a line by themselves.
> The line is 21 px shorter: with the margin counted on both sides of the change and the run's door gone (v2.7490), everything fits from 1,038 px (1,060 with the title beside the views) and the presses from 829 (851).

> **v2.7497 (a filed lien's copies on the Board and the list, punch list #366 step 2):** `LIEN_BOARD_WORDS.filed` is *Filed · copies to mail* and a new stage `served` follows it.
> Since v2.9141 the Board's bin after *Filed · copies to mail* reads *Lien in place* (`LIEN_BOARD_WORDS.served`, the stage key still `served`), on the owner's words of 2026-12-01, and the statute's word *served* stays on the Lien window's § 53.055 step and a filing's line.
> The same version draws the flow past the filing from every lien on record: [`lienInPlace.ts`](../src/lib/jobs/lienInPlace.ts) `lienFlowOf` sorts Payoffs' rows (`lienPayoffPlaces`) by Payoffs' own stop (`lienPayoffStep`) into in place, paid, released and lapsed, with each lien's suit day from `suitDeadlineFor` over the job's filing deadline in `data.affidavitRows`, and no day where that does not read.
> Since v2.9145 (finding 765) the line under *Lien in place* writes the next suit day with its year when that is not this year, *Next suit day Dec 15, 2027* (`suitDayWords` in `lienInPlace.ts`, read by `lienFlowOf`).
> Since v2.9180 (finding 776) the card a chip shows names the year of any day that is not this year too (`dayYear` in [`lienBoardChipCard.ts`](../src/lib/jobs/lienBoardChipCard.ts)).
> Since v2.9156 that line ends with counsel's count when it is none too, *· counsel is due on none* (finding 766), and a paid lien with a written request on its Payoffs row (`askedYmd`) carries `releaseDueYmd` and `releaseDaysLeft` from `releaseDue` in `lienPayoffCard.ts`: `paidLienNote` writes the chip's words, the chip takes the day with `releaseDay`, its card says *Release due*, and `toRelease` counts by Payoffs' stop `release`, never by the chip's words.
> Since v2.9159 `lienFlowOf` takes `keepAll` and answers `releasedAll` and `releasedDoor` (`LIEN_RELEASED_DOOR_WORDS`), `buildLienBoard` puts the door on the released bin as `footDoor`, `LienBoard` draws it at the end of the bin's line (`data-lien-board-bin-foot-door`, `onFootDoor`) and keeps a bin with a door open when it holds no chip, and `LienDeskPage` holds `releasedAll` and hands `LienDesk` `onToggleReleasedAll`.
> Since v2.9201 a lien past its suit day is answered (punch list #472 step 7): the answer is `fields.lapsedAnswer` on the affidavit row, `{ answer, by, name, at }` with `answer` one of `suit_filed`, `released` and `let_lapse` (`lienLapsedAnswer.ts`, no migration).
> `lienFlowOf` reads it: an answered lien leaves `lapsed` and stands in `lapsedAnswered` for good since v2.9270 (ninety days from its answer before, the builder's rule), the newest answer first, with `lapsedFoot` and `lapsedDoor` for the line under the closed end.
> A lapsed chip's destination is `{ kind: 'lapsed', jobId, affidavitId }`, and `LienDesk` holds `lapsedWalk` and draws `LienLapsedWindow`, which walks liens by affidavit as `LienClosedWindow` walks papers by job.
> `keepLapsedAnswer` (`lienLapsedAnswerIo.ts`) reads the row's `fields` fresh before it writes, so a fact kept on the lien in between is not taken off, and refuses a row that is gone, voided or not an affidavit.
> Since v2.9467 (finding 1008) a lien past its suit day is not asked for its copies: `lapsedLienIdsOf` in `lienInPlace.ts` names the liens past their suit day, answered or not, and `LienDesk` leaves them out of To do's serve rows and the copies window's list (`serveDue`, `serveJobs`).
> Since v2.9475 (finding 1017) the flow carries `lapsedLienIds`, every such lien by its id, taken before the closed end folds its lines to one a job, so both liens of one job leave.
> `buildLienTimeline` leads such an unpaid lien with *The year to sue has run — talk to counsel.*, served or not, and draws no mailing press.
> The Stages tab, Accounts Receivable's chips and the Dashboard read their own serve rows, do not know the suit day, and still ask.
> `lienBoardBinsShown` draws a closed end that holds no chip while its line has a door, and `LienBoard` takes `footDoorKeys`, the bins whose door the caller can open.
> `LienDeskPage.tsx` reads Payoffs' facts once, for the strip (`LienPayoffs`'s `read`) and for the Board (`liens` through `LienDesk` and `useLienDeskBoard` to `LienBoardInput.liens`).
> `buildLienBoard` then draws `affidavit:served` from those liens (a paper the desk marked filed that Payoffs does not list keeps its chip), adds the bins `affidavit:paid` and `affidavit:released` with their arrows and the closed end `affidavit:lapsed`, gives a chip its `note` and `suitDay` and a bin its `foot`, and leaves the tiles' counts alone;
> with `liens` absent none of the three is drawn.
> Since v2.9142 each of the three bins has one press: `lienFlowPresses` in `lienInPlace.ts` names it with its count (*Someone paid ›*, *Make N release ›* over `toRelease`, *Mail N copy ›* over `copiesToMail`), `LienDesk.tsx` puts it on the bin through `boardBinPress` (`data-lien-board-payoffs`), and every one calls `onOpenPayoffs`, which raises `LienPayoffs`'s `openSignal` on the page.
> Since v2.9246 (finding 823) a pick's `gcIds` holds only the GCs whose approved notices, still to sign or to print, are among its chips (`lienRunRowGcIds`), so a GC's run row, which names no job, is listed with a pressed bin or the red line only when one of the run's own notices is picked, and a pressed *Sent* no longer lists a *Print and mail* stack beside its sent notices.
> Since v2.9163 `lienFlowOf` also answers `owed`, one entry a lien those two counts hold and one a paid lien at the bank, and `buildLienNextUp` makes each a To do row of kind `release` (`make_release`, `mail_release_copy`, and `await_bank` with no press), whose target `payoffs` calls `onOpenPayoffs` and whose bin is the flow's own (`lienBoardRowBin`).
> Since v2.9173 `lienBoardPick` answers `papers`, the bin's own papers by `kind:jobId`, and `lienBoardRowInPick` keeps a row whose own paper is one of them, so a pressed bin narrows To do by paper and a retainage row, which stands in no bin, is listed by none.
> Since v2.9207 `lienFlowOf` answers `counsel` too (punch list #472 step 8): each lien in place inside the ninety days before its suit day with no `fields.counselCalled` on its affidavit row (`lienCounselCalled.ts`, `{ ymd, by, name, at }`, no migration).
> `buildLienNextUp` makes each a To do row of a kind of its own, `suit`, with the action `call_counsel` and the target `{ open: 'counsel', affidavitId }`, which `LienDesk` answers with `LienCounselWindow`.
> `keepCounselCalled` writes through `patchAffidavitFields` (`lienLapsedAnswerIo.ts`), the one fresh-read write a stated fact on a filed lien goes through.
> The line under *Lien in place* counts the liens with no call and says the called ones beside it, *counsel is due on 2 · called on 1*.
> Since v2.9271 (step 8's rule, the owner's word of 2026-12-03) `lienFlowOf` answers `counselCalled`, those called liens with their call, and `inPlaceDoor`, which the `served` bin carries as its `footDoor`.
> `LienDesk` answers that door with `LienCounselCalledWindow`, where **Take the call back** is `keepCounselCalled(id, null)` on one lien and the lien is back in `counsel`.
> Since v2.9244 (punch list #483, the owner's *Yes, third column* of 2026-12-02) a wide Board draws three columns: `lienBoardColumns` in `lienBoard.ts` puts the bins of `LIEN_BOARD_RECORD_STAGES` (`served`, `paid`, `released` and the closed end `lapsed`) in a column `record`, *Liens on record*, and leaves the affidavit column ending at *Filed · copies to mail*.
> A bin keeps its key there (`affidavit:served` and the rest), so `lienBoardPick`, the presses and every door read it as before, and `board.affidavits` is unchanged.
> `LienBoard` draws three from a grid as wide as `LIEN_BOARD_THREE_COLUMNS_FROM_PX`, 1,100 px, measured with the arrows, and two under it with those bins under the filing as before (`data-lien-board-columns`, `data-lien-board-column="record"`).
> Under `LIEN_BOARD_STACK_UNDER_PX` it stacks as before.
> `lienBoardArrowPaths` draws a down arrow whose next bin stands in the column to the right as a crossing one along the gutter between the two, so *Filed · copies to mail* crosses into *Lien in place* as *Sent* crosses into *Waiting on its notice*.
> Two bins of a flow stand `LIEN_BOARD_BIN_GAP_PX` apart, 12 px (22 px until then), in every layout.
> Since v2.9275 (punch list #483 step 2, finding 863, the owner's picks of 2026-12-03) a computer's Board folds to its tiles: `LienBoard` takes `foldFor`, the login, and draws **Fold ▴** (`data-lien-board-fold`) at the end of the last column head's line, or the first head's where the columns stack.
> Folded, the grid (`data-folded`) holds one line (`data-lien-board-folded`) from `lienBoardFoldedLine` in [`lienBoardFold.ts`](../src/lib/jobs/lienBoardFold.ts) with **Show the flow ▾** (`data-lien-board-unfold`), and the tiles and the desk's lines stay.
> `readLienBoardFolded` and `writeLienBoardFolded` keep the fold in the device's store, one entry a login, and the Board starts open.
> A phone's Board and a Board with no `foldFor` never fold.
> `buildLienBoard` takes `serve` (every filed affidavit whose copies are not mailed, from `lienServeJobsFromDesk`): a filed entry listed there stays in `filed` and races its serve-by day, one that is not moves to `served`, and a lien listed with no affidavit on the desk still gets a chip.
> Neither bin counts in the tiles.
> `lienBoardRowBin` gives `serve:` rows that bin;
> `lienBinFolds` folds two or more into one row (`serve_copies`, a new `LienNextUpTarget`);
> the row's line and its red day are [`lienServeClock.ts`](../src/lib/jobs/lienServeClock.ts) (`lienServeRowWords`).
> `LienBoard` takes `binPress`, a press inside a bin under its chips, and the desk hands it the copies' press by stage, *Print N liens' copies ›* or *Enter mail numbers · N ›* (`lienServeStageDoorWords` since v2.7798, *Mail N liens' copies ›* before it), which opens `LienServeWindow`.

> **v2.7446 (an open paper fits its pane, the owner's ask of 2026-11-16):** the three panes (`[data-lien-desk-pane]`, `[data-lien-affidavit-pane]`, `[data-lien-retainage-pane]`) are one-column grids whose column is `minmax(0, 1fr)` on every screen, and so is each section body (`[data-lien-pane-body]`) and `.lienDeskFooterSlot`.
> **The rule: a grid a paper is drawn in never has an `auto` column.**
> An `auto` column is as wide as its widest item's min-content, and a bar's one line of words (a page label, a head's fact, the approved chip) is min-content however much `min-width: 0` and `overflow: hidden` its children carry;
> the pay codes page's bar held the notice pane to 707 px in a 656 px pane.
> What cannot narrow slides inside its own frame: the months grid in a card wider than 560 px, and each paper frame (`overflow-x: auto`).
> What can, gives way by its own width and not the window's, since the pane is the window less the 320 px list: the page bar's muted words then its name (`.lienPageLabelMore`, `.lienPageLabelName`), a head's fact with its whole words in a `title` (`lienPaneHeadFactWords`), the supply houses card's table to stacked rows under 600 px of card (`lienSuppliersStacked`, read with a `ResizeObserver` as the timeline reads its own), the months grid to stacked rows under 560 px of card (`.lienLedgerGrid`, whose layout lives in the CSS;
> inline it would beat the container rule).
> **v2.7989 (Months on this job is one card, the ledger, punch list #361):** [`LienDeskMonths.tsx`](../src/components/jobs/LienDeskMonths.tsx) draws one card on one rhythm, every part a row on the card's hairline (`.lienLedger*` in `index.css`): the last day of work as its first row (`LienLastWorkDayLine` `flat`, no box of its own), one lead line (`data-lien-ledger-lead`) where the paragraph was, the grid, the missed line, the money (`data-lien-ledger-money`), then the quiet rows.
> The grid is still a table, so every row shares the head's column widths, and only the head of this notice's column and its ticked cells are tinted.
> A missed month is `data-missed` on its row: the red tint and a red bar at its left edge.
> A closed month a paper names reads its window off the row's own cells since v2.8063 (`lienGridNoticedWords` in `lienMonthGrid.ts`, this notice's cell left out): *named in time* when an earlier paper's cell is `named`, *named after the window — information* when every paper naming it is `info`, and *a notice names it* when no loaded paper does.
> Since v2.8064 the lead line asks *Tick a month to put it on this notice.* only with a column for this notice and a row whose tick is not locked (`canTick`), and the desk hands the grid the Sent pile's own item as `thisItem`, so `buildLienMonthGrid` drops the column on a paper that went;
> the table carries `data-this`.
> The money is one block: `LienClaimBox`'s read view is the total line (`.lienLedgerClaim`, the figure at the card's right edge), `LienDeskMonths` hands it the foot of the column through `claimNode(foot)` (`data-lien-grid-foot`, the months the notice names and their count), and `LienClaimBills` draws the bills under it on the same edge.
> The `tfoot` of v2.7430 and its second total (`data-lien-grid-total`) are gone, so the figure is said once.
> Since **v2.8234** (Taunya's pick of 2026-11-21, from three mock-ups) the head of this notice's column also carries the claim, small under the name (`.lienLedgerThisName`, `data-lien-grid-head-figure`, the card's `claim` prop), so the column stays as wide as the name.
> Since **v2.8537** (punch list #415, Grace's pick answered by Diane on 2026-11-24) every amount on the card shows its cents through `Money` / `MoneyText`, as do the claim in the Months title row and on the strip's Claim chip: the claim read through `formatUsdNoCents`, which rounds, over bills that showed cents.
> Beside the name the figure widened the column, cut the window's words at 730 px and ran off a phone's card.
> Under 560 px of card a row is its own grid: the month over its window, an earlier paper as a mark with its letter (`.lienLedgerMarkLetter`), and the tick in a 6.5rem column at the right edge, or one column with `data-this='no'` (v2.8064).
> There the noted line (`.lienLedgerNoted`, one line at a desk and no inline style) wraps inside the month's column (v2.8074), and every press on the card is 44 px tall (v2.8119): a press of words keeps its line through `margin-block: calc((1lh - 44px) / 2)`, a press with an edge is that tall itself, and a quiet row holding a press has 13 px over and under (`LienDeskMonths.thumbPresses.test.ts`).
> Since v2.8116 (the owner's pick of 2026-11-20) the column of this notice is pinned to the frame's right edge in a wider card (`position: sticky; right: 0`), so earlier papers slide under it, and the frame carries `data-slides` while the grid is wider than it, which draws the column's edge.
> Since v2.8125 the column of this notice is drawn only where a month can be ticked or one is ticked already (`thisShown` in `LienDeskMonths`), so a missed notice with nothing due has none, as a sent notice has none since v2.8064.
> The empty card goes through `EmptyState`.
> Since **v2.8535** (punch list #415) the empty card says what gives the job a month (`LIEN_MONTHS_EMPTY`, `lienMonthGrid.ts`), and the office's press there, *Set the last day of work ›*, opens `LienLastWorkDayWindow` as the path's LAST WORK stop does.
> Since v2.8580 its words for a reader with no press name the creation month too, the readers' stand-in for a job with no hours, bill or last day, and say a month whose window closed long ago is not listed.
> `LienDeskMonths.render.test.tsx` holds the order, the words, the hooks and the doors.
> A width observer fires only when a frame is drawn, so a measurement in a hidden browser pane reloads at each width.

> **v2.7386 (every signature line on the desk is its footer's box, Taunya's go of 2026-11-15):** v2.7382's `frame` now goes to the other four places `LienDesk.tsx` draws a line on a computer.
> **The draft** (`draftBoxed`: a leader, not blocked, the pad or his code, and the kernel's press is `approve`): `draftSignLine(frame)` with the footer's state words as the call, the why and *Saving…* / *✓ Saved* as the note, the green press, and `foot.menus` (`LienFootMenu`, its menu placed by `lienFootMenuPlace` inside every box that cuts it and the screen since v2.7421), the offer switch and *Already mailed?
> Record it ›* in the strip;
> with his typed name there is still no box and the old row draws.
> **The office's *Leader here* line** (`data-lien-desk-office-sign`): the call is *His code or his hand here*, the note *The record names your screen.*, the press *Sign and approve ▸*;
> the awaiting row stays under the box.
> **Ready, unsigned** (`readyBoxed`): the call is *Your signature on …* or *Malachi's signature on …*, the press is *Sign ▸* (`data-lien-desk-sign` for a leader, `data-lien-desk-office-sign-press` for the office), and `readyRow` (the chip, the links, *Send the run*) is handed over whole as the strip.
> **Held** (a leader): the call is *Your call on …*, the press *Release the hold, sign and approve ▸*, `heldRow` the strip.
> A row handed over whole is `.lienSignFrameStrip > .lienFootRow` (full width, a wrapped press stays right), and a long press takes two lines beside the code.
> The phone's approve screen (`signLine(true)`) is the one line still drawn without a frame.

> **v2.7382 (the leader's footer is one box, Taunya's ask of 2026-11-15):** the awaiting footer a leader sees on a computer (not `simpleApprove`, not a hold being confirmed) was a 470 px signature box over a wrapping row of six presses, about 420 px tall.
> `signLine(false, frame)` now hands [`LienNoticeSignLine`](../src/components/jobs/LienNoticeSignLine.tsx) a `frame` (`LienNoticeSignLineFrame`: `call`, `note`, `press`, `strip`) and the line draws the whole footer inside its dashed box: the paper on the left, *Your call on …* with the signed day, the code field (label above it, six digits wide) beside the one green press, and the two Holds, *Back to the office*, *Offer a discount* and *Already mailed?
> Record it ›* as `.lienFootLink`s in a strip after *Not yet*.
> The way between modes (*Draw instead*, *Code instead*, *Clear*) sits on the paper's corner.
> The layout is CSS only, `.lienSignFrame*` in `index.css`, a container query on the box's own width (`lien-sign-frame`): one column, the press beside the code from 380 px, the call as a title line over paper and press from 580 px, a flex row of three from 962 px (the call keeps its line and the paper gives way), and no wider than 1,112 px.
> `data-lien-desk-next` wraps the box, so the offer switch is still inside it and the offer's details still open above it.
> Without `frame` the line is drawn as before: the phone's approve screen, the office's *Leader here* line, the draft's pad and the Ready footer are untouched.

> **v2.7318 (the scrolled strip says less and every chip is a press, the owner's word of 2026-11-15 on JP372):** the strip that pins to a notice pane's top past `STRIP_COLLAPSE_PX` repeated the footer and the Next band in `<span>`s that did nothing.
> [`lienStripChips.ts`](../src/lib/jobs/lienStripChips.ts) words it: one red chip per blocking gate in `lienGateShortWords`' words (*Owner of record missing ›*) and no *Can't go out yet*, one green *Ready to go out ›* with none, an amber chip for a check, the next step only when it is another paper or nothing blocks (a blocked notice's own step repeats the red chip), the months and the claim as quiet presses, a sent notice's *Sent Oct 14 ›* back to the top, every chip ending in ›.
> Since **v2.8167** a sent notice's months chip reads the months the notice named, `lienSentGatesFold`'s `months` (*Jul + Aug ›*, or *No month named ›* when the record keeps none), and `lienPaneSections` takes the same words as `sentMonths` for the Months on this job head, because the pane's own months belong to a draft and are empty on a paper that went.
> `LienDesk.tsx` draws them as `<button class="lienStripChip" data-lien-strip-chip={key} data-tone>` and `pressStripChip(act)` wires each to the door the gate box has: `gate:owner` → `setPaneFix` (the property window at the owner) for the office, `gate:gc` → Edit Job, `gate:kind` / `gate:billed` → `pickGate`, `months` → the grid, `claim` → the claim box, `wording` → the envelope line, `next` → `goToSection('path')`, `ready` → the footer's primary, `top` → the gates.
> `data-lien-desk-strip` / `data-lien-desk-strip-next` / `data-lien-strip-sent` keep their places.
> Since **v2.8538** (punch list #415) the strip's shapes are a kernel, `lienStripStyle` / `lienStripChipFit` / `lienStripLabelStyle` (`lienDeskPaneStyles.ts`): it wraps at a desk, where a chip too long for it wraps inside its own shape, and on a phone it is one line 44 px tall that slides sideways, every press under a 44 px touch area (`.lienDeskStrip[data-phone]` in `index.css`).

> **v2.7327 (the draft step goes, the owner's call of 2026-11-15, PR B of two):** a lien paper is drawn from the job and the record when its pane opens, so no press drafts it.
> `draftTouch` counts the changes — a month ticked, the cover box, a wording or pay-line edit committed on the paper or sent from the preview window, a claim correction saved or cleared, and in [`LienDeskAffidavitPane`](../src/components/jobs/LienDeskAffidavitPane.tsx) the months set by hand or cleared — and an effect writes the row through `ensureDraft(true)` `LIEN_DRAFT_AUTOSAVE_MS` (800 ms, `lienDeskIo.ts`) after the last one, then re-reads through `onChanged`: never on open (the count resets on every job change), only for the office on a row still `drafted` or not yet made.
> The state line reads *Saving…* then *✓ Saved* (`data-lien-desk-saved`, `data-lien-affidavit-saved`), a failure is a toast through `formatErrorMessage`, and a forward press saves first: `ensureDraft` awaits a save in flight and updates the row it made (`draftIdRef`), so no second row is made.
> *Save draft* left the notice footer (the preview window keeps its own, which saves at once).
> The pile key stays `to_draft` and its label was *To send* in `LIEN_DESK_PILES`, `LIEN_AFFIDAVIT_PILES` and `LIEN_RETAINAGE_PILES` until v2.7434 made it *To send for Master approval*;
> the row still reads `drafted` in `job_lien_desk_items` until it moves on, and `approval_mode`, the signature payload and `saveLienDeskDraft` are unchanged.
> The dev seat's `_shared/devMcpAffidavitDraft.ts` says *To send* in its refusal, its dry run and its `next` line.

> **v2.7324 (one press per draft footer, the owner's call of 2026-11-15, PR A of two):** [`lienFooterMenu.ts`](../src/lib/jobs/lienFooterMenu.ts) `lienFooter({ role, paper, leaderName, blocked, route, sign, pen })` answers a draft footer whole: the one `primary` (`approve` · `ask` · `run`, its label from `lienLeaderPressWords` and the line beside it), the `menus` (`okayed`, *He already okayed it ▾*: the word row and, on a notice with months, the pen row;
> `sign`, *Sign another way ▾*: a leader's other ways on this screen, `type` and `draw` on his own sign-in, `draw` and `code` on someone else's when his code is set) and the quiet `links` (`by_hand` on a notice for the office;
> `save` too until v2.7327).
> Blocked, it answers no primary and no menus, and the host draws *Go to gate N ▴* as before.
> [`LienFootMenu.tsx`](../src/components/jobs/LienFootMenu.tsx) is the menu press and its popover above it (`data-lien-foot-menu=<key>`, rows `data-lien-foot-menu-row=<key>`;
> the arrow keys walk the rows, Escape is captured on `window`, a mousedown outside closes it), and a row runs the host's `onPick(key)`: `pickDoor` in `LienDesk.tsx` opens the word row (`setWordOpen`), runs the pen pane after `ensureDraft`, or sets the sign line's way (`setSignWay`, `signRef.current.setMode`).
> The notice's draft footer draws the signing line only when the way is not `type` (`draftSignLine`;
> [`LienNoticeSignLine`](../src/components/jobs/LienNoticeSignLine.tsx) took `initialMode`, `ownToggle`, `onModeChange` and `setMode` on its handle).
> `LienDeskAffidavitPane` and `LienDeskRetainagePane` lost their amber word press for the same menus beside one press.
> The awaiting footer, the phone card and the Ready footer keep their own lines and doors (their box is v2.7382 and v2.7386, above).

> **v2.7321 (the next step is a press, the owner's word of 2026-11-15):** [`lienNextAct.ts`](../src/lib/jobs/lienNextAct.ts) `lienNextActFor(facts)` turns the timeline's next step into a named act (`LienNextActDoor`: `gate:owner` · `gate:legal` · `gate:homestead` · `gate:contractor` · `gate:notice` · `footer` · `retainage` · `serve` · `release` · `legal_desk`) with the press's label, or `none` with whose move it is;
> `buildLienTimeline` carries it as `next.act`.
> `LienTimelineStrip`'s verdict band is one row: the tone's mark (`data-lien-timeline-mark`), the words, and at the right the act's press (`data-lien-timeline-act`) when the host hands `onAct`, else a quiet *Waiting on …* tag (`data-lien-timeline-waiting-tag`);
> *Next on the path* is drawn to nobody and read by a screen reader (the mini row keeps the old label line).
> The notice pane here and `LienDeskAffidavitPane` wire `onAct` to doors they already hold: the property window at the owner, the legal description or the homestead question (`setPaneFix` / `onFixProperty`;
> Edit Job for a role without the window), the GC's customer record, Monthly notices, the Retainage tab (the pane's `onShowRetainage`), the Lien window's affidavit tab for the copy and the release, the Legal desk.
> `footer` runs the footer's main press when it is one clear press and otherwise brings the footer up (`bringLienFooterUp` in [`lienFooterFocus.ts`](../src/components/jobs/lienFooterFocus.ts));
> each pane hands the strip its own `act` in the viewer's words (the leader's *Sign and approve ›*, the office's *Waiting on <leader>* tag with no press, *Go to gate N ›* for a send the gates hold).
> Since v2.8475 the band's *Waiting on* line names the leader a paper sent for approval waits on (`lienApprovalWait.ts`: `lienApprovalWaitWords` for the path, `lienLeaderWords` for the act table, `lienApproverFor` for whose approval it is), handed to both builders as `approver`.
> The retainage pane draws no strip;
> the History tab, the Lien window, the Legal desk's packet tab and the law firm's page hand no `onAct` and draw the band with no press.

> **v2.7335 (each affidavit row shows its five gates as marks, the owner's ask of 2026-11-15):** [`lienGateMarks.ts`](../src/lib/jobs/lienGateMarks.ts) `lienGateMarks(gates, isSub)` folds an entry's `gates` to five marks in the pane's order (`LIEN_GATE_MARK_SLOTS`: owner · legal · contractor · notice · homestead), each `ok`, `open` or `skipped` (a job contracted with the owner keeps five, its contractor and notice slots hollow), with the tooltip's words;
> `lienGateMarksSummary` is the strip's title and aria-label;
> `lienGateRowParts(pile, phone)` draws the strip in `needs_property` and `to_draft` only (`LIEN_GATE_STRIP_PILES`) and the *missing …* words where the strip is not drawn, and on a phone always.
> [`LienGateMarkStrip.tsx`](../src/components/jobs/LienGateMarkStrip.tsx) is the drawing (`data-lien-gate-marks`, one `data-lien-gate-mark=<slot>` with `data-state` each), on the affidavit list row's chip line after *last work*;
> it is not a press, since the row is the button.
> What the spike left, a row press that lands on its open gate, is built in v2.8472 (punch list #364).
> [`lienGateLanding.ts`](../src/lib/jobs/lienGateLanding.ts) `lienGateLanding(rows)` answers the gate a row press lands on: the first not clear, in the pane's order, which is the order of the marks, with `focus` false for a row that has no door.
> `lienGateLandingScrollTop(view)` answers how far the pane scrolls: null when the row is already clear of the pinned heads, else the scroll that lands the gates section under its own head, else the row itself under the head when the section is taller than the pane.
> The list row's press says so (`onPick(jobId, 'row')` in `LienDeskAffidavitList.tsx`, `'row-keys'` when Enter or the space bar made it, v2.8509), the desk keeps one ask per press (`useLienGateAsk`), and the pane answers it once (`useLienGateLanding` in [`useLienGateLanding.ts`](../src/components/jobs/useLienGateLanding.ts)), so a pane the Board or the address opens lands nowhere.
> `landOnLienGate` scrolls the pane's own box and never the page, puts the keyboard on the row with `preventScroll`, and lights it with the app's landing light (`lightLanded` in [`landOn.ts`](../src/lib/landOn.ts), `[data-landed]`).
> While the light holds, a `ResizeObserver` on the pane's sections places the row again, because the job's path re-lays itself a frame or two after the pane opens.
> Under reduced motion the pane jumps with no glide and the light stands still.
> A pane the landing has moved is followed while it settles (`moved` on `lienGateLandingScrollTop`, v2.8509), so a jump ends where a glide does.
> A pane the landing left alone stays left alone.
> A gate landed on by a tap or a mouse press takes the keyboard wearing `data-quiet-focus`, which keeps the ring and the underline off it until it loses the keyboard or a key is pressed on it (v2.8509): Safari matched `:focus-visible` on the first scripted focus after a page load and left the ring on the gate.
> 12 cases in `lienGateLanding.test.ts`, 13 in `useLienGateLanding.test.ts` and one render smoke in `LienDesk.render.test.tsx`.

> **v2.7378 · v2.7392 (the phone train's leftovers, punch list #352):** phone only, every branch behind `isMobile`.
> The notary's print box over the Affidavits list folds behind one 44 px bar (`data-lien-affidavit-print-fold`, its words `lienPhonePrintBoxFold` in [`lienPhonePane.ts`](../src/lib/jobs/lienPhonePane.ts), opening folded;
> what it folds stays mounted and is hidden by `index.css`, so a tick or a typed county is kept).
> [`useLienPaneHeads`](../src/components/jobs/useLienPaneHeads.tsx) starts the job window's press pad on a phone's open paper (`watchSmallPresses` from `jobWindowPressPad.ts`, following the pane's element): a press under 40 px is marked `data-press-pad` and `index.css` draws the pad as a `::after` under `[data-lien-pane-phone]`.
> `LienDeskTimelineTab` takes `phone`: the By job grid's two pickers and *Print the grid* are 44 px there and its bar no longer pins.
> v2.7392: the Steps · Windows switch clips its overflow, so the pad gained it nothing;
> `[data-lien-pane-phone] [data-lien-timeline-switch] button` is 40 px tall instead.
> A press whose parent clips is still marked and gains nothing, and a tick box or a native picker carries no pad.

> **v2.7315 · v2.7317 · v2.7319 · v2.7322 (the owner's layout asks of 2026-11-15, the look only):** the find box is a quiet line (`LienDeskFindBox`, `data-lien-find-quiet`, `.lienFind` in `index.css`: a hairline under it, 47 px on a computer, the `/` key shown on hover or focus);
> Steps · Windows sits at the right of the job's title line on a computer (`LienTimelineViewSwitch` beside `LienJobHeading`, `switchOutside` on the strip, here and in `LienDeskAffidavitPane`;
> a phone keeps the corner switch);
> *Set the months by hand ›* and *Change ›* / *Clear ›* are link text (`LienAffidavitMonthsByHandEditor`);
> the title bar's lines sit 6 px apart (`LIEN_DESK_TITLE_BAR_ROW_GAP_PX` in `lienDeskTitleBar.ts`: the bar's row gap 0, `margin-block: 3px` on its children in `index.css`;
> the measured widths and `chrome` unchanged).

> **v2.7314 (the footer is the pane's own bottom bar, the owner's ask of 2026-11-15):** [`lienDeskFooterHome.ts`](../src/lib/jobs/lienDeskFooterHome.ts) `lienDeskFooterHome(oneColumn)` says where the strip sits — on a computer `pane`, and `LienDesk.tsx` wraps the pane with `paneFooter` (the affidavit slot, the retainage slot, or the notice footer, `data-lien-desk-footer`) in a `data-lien-desk-pane-column` grid (`minmax(0, 1fr) auto`), so the list column runs to the desk's bottom and the pane scrolls over its pinned footer;
> on a phone or the stacked layout `desk`, the strip under the fold bar as v2.7238 left it.
> The v2.3753 portal is unchanged: the panes still render into `footerEl`;
> only the slot element moved.
> Since **v2.7422** (Taunya's ask of 2026-11-15) a monthly notice's footer is not that bar on a computer: it is the pane's last section, `sign`, under the one blue head (`lienNoticeFootHead`, `LienPaneSection.foot` in [`lienPaneSections.ts`](../src/lib/jobs/lienPaneSections.ts)), portalled into `data-lien-pane-body="sign"`, so the paper has the whole pane and the reader scrolls through it to sign.
> The affidavit's and the retainage notice's footers are still the bar.
> Since **v2.8170** a notice in the Missed pile draws the draft's footer, and its head reads *Sign and send*, while `lienMissedNoticeStillGoes` (`lienPaneSections.ts`) holds: a month is still due, or `lateUntil` is set, the affidavit's last day while every window closed unsent (v2.4708).
> Since **v2.8454** (punch list #415) `lateUntil` is `lienLateNoticeUntil` (`lienPaneSections.ts`) under the same rule, and its day is the path's own, `LienTimeline.affidavitDay`: the affidavit windows' list holds a job only within thirty days of its day, and read alone it called the lien right gone for a day or two over a path that said to send the notice late.
> Past both, the footer keeps *The window closed on … with no notice — the lien right on that work is gone* under *Window closed · Nothing to sign*.
> A closed notice stop's note is `lienClosedNoticeStopNote` (`lienStopPaper.ts`) in the three stop windows: *A late notice can still go, and the affidavit can follow it* while the timeline's next step is `late_notice`, else that the lien right on that work is gone.

> **v2.7780 (the owner-records door leaves the title bar for the call window, the owner's ask of 2026-11-18):** *An owner asked for records ›* is the last row of `LienCallScriptModal`, the window ☎ opens (`onOwnerRecords`, words `CALL_SCRIPT_RECORDS_ASK` and `CALL_SCRIPT_RECORDS_DOOR` in `lienCallScript.ts`), and `onOpenOwnerRecords` is handed the job under the reader so the packet opens on its property.
> The bar's tools are the four presses alone: `lienDeskTitleLineFit` answers `all` or `none`, `LienDeskTitleLineParts` and `LienDeskTitleBarLayout` have no door, `lienDeskTitleBarLayout` takes no `recordsDoor`, and off By paper a bar that holds the presses is one line.
> The longest title line needed 829 px of window until v2.7784 and needs 762 since, where the door on it would have needed 1,038.
> A phone keeps the door as a row of More.

> **v2.7784 (the view tabs read Date, Paper and Job on a computer, the owner's ask of 2026-11-18 and his pick of three drawn, *Build A*):** [`lienDeskTitleBar.ts`](../src/lib/jobs/lienDeskTitleBar.ts) `lienDeskViewTab(view, { isMobile })` words the three tabs after the title: `words` *Date*, *Paper* and *Job* on a computer, `name` the view's own name (`LIEN_DESK_VIEW_NAMES`: *By date*, *By paper*, *By job*) and `hint` the name and what the view holds.
> `LienDeskViewTabs` draws the words, carries the name as the tab's `aria-label` where the two differ and the hint as its `title`, so a test, a screen reader and a guide still find the tab by *By paper*.
> A phone's tabs read the names whole, with no label.
> `.lienDeskKindTab` in `index.css` is `2px 8px` where it was `2px 10px`, on the view tabs and on By paper's three (a window from 641 to 1,131 px keeps its 7, to 1,279 since v2.7874).
> Measured on the live desk at 1,440 px: the views 305 px with a two-figure count where they were 373 (316 at three figures, `LIEN_DESK_TITLE_LINE_PARTS.views`), the paper tabs 411 where they were 423 (`LIEN_DESK_PILE_LINE_PARTS.papers`).

> **v2.7789 (By paper's paper tabs ride the title line when it has room, the owner's ask of 2026-11-18):** [`lienDeskTitleBar.ts`](../src/lib/jobs/lienDeskTitleBar.ts) `lienDeskPapersFit(width, parts, papers)` answers `title_line` when the measured line holds the way back, the views, the paper tabs and the four presses with a gap between each pair (`lienDeskTitleLineWithPapersNeeds`), and `second_line` otherwise or when the papers have no width.
> `useLienDeskTitleBarFit` returns it as `papersFit`, read from the same two readers (`readLienDeskTitleLine` for the line, `readLienDeskPileLine` for the papers' width, the same on either line), and runs again on it, since the tab row is drawn anew when it changes lines.
> `lienDeskTitleBarLayout` takes `papersFit` and `piles` (whether the view draws pile chips) and answers `papers`: `title_line`, `second_line`, or null off By paper.
> With the papers up the second line is what is left: the piles on Lien affidavits and Retainage notices, and no second line at all where the view has none (until v2.7806 *Put a GC on notice…* sat alone at its right on Monthly notices).
> `lienDeskPileLineFit` takes the papers' place as a third argument and measures the pile line without them once they are up.
> `LienDesk.tsx` draws `paperTabs` in one of two places, after the views or after the header break, so the order on the page is the order a keyboard walks;
> `LienDeskPaperTabs` marks its row `data-lien-desk-paper-kinds="title_line"` or `"second_line"`.
> A phone is never measured and keeps the papers as its second row.
> Measured on the live desk: the papers are up from 1,176 px of window with two-figure counts, and also from 1,100 to 1,131, where `index.css` draws the bar tighter;
> from 1,132 to 1,175 and under 1,100 they lead the second line.
> Since v2.7874 that band is closed: the tighter bar runs to 1,279 px, so the papers are up from about 1,100 px of window to any width.

> **v2.7806 (Put a GC on notice leaves the title bar for the job's own notice, the owner's words of 2026-11-18, *"I don't think I wanna see it in the header"*, and his pick of three places drawn, *"Build 2"*):** [`lienDeskGcPicker.ts`](../src/lib/jobs/lienDeskGcPicker.ts) `lienGcNoticePress({ office, handed, isMobile, gcId, gcName })` answers the press for a job's GC, or null for a reader who is not the office, a desk handed no run window, a job with no GC and a phone.
> `LienDeskNoticePane` draws it in the job's heading, after *· GC <name>* and before the address (`data-lien-gc-notice-press`, words *⚠ Put on notice…*, accessible name *Put <GC> on notice…*, hint `LIEN_GC_NOTICE_HINT`), and its press calls `onPutGcOnNotice(gcId)` from the pane's context with no picker between.
> A heading with no press keeps its one muted span.
> `LienDesk.tsx` draws `LienDeskGcPicker` on a phone alone, as the sheet More's *Put a GC on notice…* row opens;
> the component has no door of its own and takes no `isMobile` or `onToggle`.
> `lienDeskTitleBarLayout` takes no `gcNotice`: on a computer the second line's right span is the tool row, drawn only where the title line has no room for it, so `pileBreak` comes only there and Monthly notices with the papers up is one line.
> `useLienDeskTitleBarFit` takes no `gcNoticeShown`, and `LIEN_DESK_PILE_LINE_PARTS` has no `gcDoor` or `rightGap`, its `right` the four presses (231).
> The other doors to the run are unchanged: the Pipeline's tools menu with the board filtered to one GC, the GC's row in Customer review, and `?gcnotice=<customer id>`.

> **v2.7874 (no window puts the paper tabs back under as it widens, the owner's *please take care of* of 2026-11-18):** the tighter bar of `index.css` (an 8 px column gap, 7 px of side padding on a tab, Share as its icon) runs from 641 to 1,279 px of window where it ran to 1,131, and [`lienDeskTitleBar.ts`](../src/lib/jobs/lienDeskTitleBar.ts) names the edge `LIEN_DESK_TIGHT_BAR_MAX_PX`.
> From 1,132 to 1,175 px the roomier bar's title line had no room for the paper tabs while the tighter bar just under it did, so a window that widened put them back on the second line.
> `LIEN_DESK_TITLE_LINE_WIDEST` holds each bar's longest title line, measured at 1,279 and 1,280 px with three-figure counts on every tab: the tighter bar needs 1,064 px of its 1,191 px line and the roomier one 1,139 of its 1,192.
> `lienDeskTitleBar.test.ts` reads `index.css` for the rule at that width and proves both bars hold the papers at the edge between them.
> The papers' place is still decided by `lienDeskPapersFit` on the measured line and by nothing else.
> A window from 1,132 to 1,279 px now shows Share as its icon on every view of the desk, its word still the button's name.

> **v2.7311 (the owner-records door ends the pile line, the owner's ask of 2026-11-15):** on a computer *An owner asked for records ›* is the right end of the second line on every view, whatever the title line has room for — on By paper the paper tabs and the piles at the left, *Put a GC on notice…* and the door in the `data-lien-desk-right` span at the right;
> off By paper the door alone in that span (the owner's answer when asked: yes, every view).
> A desk with no door keeps the one-line shape of v2.7213.
> [`lienDeskTitleBar.ts`](../src/lib/jobs/lienDeskTitleBar.ts) measures that line too: `readLienDeskPileLine(bar)` reads the paper tabs, the new `data-lien-desk-piles` span (Affidavits' and Retainage's chips, one span on a computer) and the right span;
> `lienDeskPileLineFit(width, parts)` answers `one_line` or `right_below`;
> `lienDeskTitleBarLayout` takes `pileFit` and answers `pileBreak`, and the bar draws a `data-lien-desk-pile-break` before the span, so a line that cannot hold the piles and the span together puts the span under the piles as one piece, right-aligned (the 768 px tablet), never a press at a time.
> The door wears `headDoor`, the presses' height.
> `LIEN_DESK_PILE_LINE_PARTS` keeps the widths measured 2026-11-15.
> A phone is untouched.

> **v2.7277 (the presses move up when the title line has room, the owner's screenshot of 2026-11-14 at about 1,290 px):** [`lienDeskTitleBar.ts`](../src/lib/jobs/lienDeskTitleBar.ts) `lienDeskTitleLineFit(width, parts)` says which tools a title line holds at its end — `all` five, the four `presses` with the owner-records door to slide under them, or `none` — from the parts as drawn: `readLienDeskTitleLine(bar)` reads the bar's content width, the way back, the views (the title too until v2.7465, when it became the first of them), the run pill, the door and the `data-lien-desk-presses` span off the DOM (null while the bar has no width, so a jsdom render keeps the two lines).
> `LienDesk.tsx` reads it in a layout effect on mount and on a `ResizeObserver` over the bar, the views and the run pill;
> Affidavits hides the pill without taking the run away, so the line keeps its last width there and no view moves the door.
> `lienDeskTitleBarLayout` takes `fit` and `recordsDoor` and answers `door: 'with_tools' | 'second_line'` beside `tools`, `breakLine` and `rightSpan`: with the presses alone up, the break is always there and the right span holds the door, pushed right under Share.
> The 1,540 px viewport rule of v2.7213 is gone: it was the longest line the desk can draw (the run as *Send the run · 24 · 12 sealed · 8 ready · 4 wait on Grace*), and the same arithmetic for the presses alone, 1,320, sat above the owner's window.
> `LIEN_DESK_TITLE_LINE_PARTS` keeps the longest line's widths, with the door (199) and the presses (231).
> No CSS changed;
> a phone is untouched.

> **v2.7254 (By date reads as three levels, the owner's mock-up of 2026-11-14):** `LienDeskCalendarTab` and its kernels;
> the parent's props are unchanged.
> **A bucket is a band**: `BucketBar` draws `BUCKET_TONE`'s tint with a 4 px `rail` (Overdue red, This month amber, Next month blue, Later grey), the bucket's `datePill` in a pill, its `summary`, then the job count and the money (`data-testid="lien-cal-bar"`, `lien-cal-band-date`, `lien-cal-band-count`);
> `bucketOf` in [`lienCalendarBuckets.ts`](../src/lib/jobs/lienCalendarBuckets.ts) writes the facts in three parts, so `facts` is unchanged and `datePill` and `summary` are its pieces.
> **A group is one line**: `GroupLine` (`.lienCalGroupLine`) draws `lienGroupLine(g)` (name, then `sub`), a hairline, the group's word and its total, and it wraps before it cuts a word;
> `GroupHeader` and `GroupTrack` are gone, so a GC has no lane, no folded flags and no hover card of its own, and its pay date is the press on the line (*Record what they said ›* / *They said Dec 14 ›*, the same aria-labels the dot had).
> The direct heading is `LIEN_DIRECT_GROUP_NAME`, *Direct to owner*.
> **Later is a list**: `START_FOLDED` folds Overdue and Later on the first view and whenever All is picked, on every width;
> opened, `LaterList` draws [`lienBilledAge.ts`](../src/lib/jobs/lienBilledAge.ts) `lienLaterLines(bucket, todayYmd)`, one line a job (Job with the GC or *direct*, Billed with a meter, Lien by, Open), oldest bill first, an overdue guest under the job that hosts it.
> `lienBilledOnYmd` reads the oldest open billed bill by the desk's `billedReferenceYmd`, else the job's `last_bill_date`;
> `buildLienCalendarRows` puts it on the row as `billedOnYmd`.
> `lienBilledAge` is muted under 30 days, amber from 30, red from 60, and its meter is full at 90.
> A phone's Later is the same lines through `PhoneJobRow`.
> A Later line has no pay dot, no pen and no kind bracket: it opens the Lien window, and the toolbar's *N kinds not set ›* still counts it.
> **No hours is a chip**: `NoHoursChip` (`.lienCalNoHours`, `lienNoHoursChip`) beside the job's name carries the tick's own `markTitle` and its door to the last day of work;
> the hollow tick stays on the lane without words.
> The work tick's dated label inherits the family alone now (`font: 'inherit'` after its size had drawn it at the row's size in a box that ran past the row).
> The key loses *Jobs on one date*.
> No date, bucket rule or paper changed.

> **v2.7196 (To do scrolls as one page on a phone, punch list #352 PR 0):** the To do view's box takes its style from [`lienDoNowFrame.ts`](../src/lib/jobs/lienDoNowFrame.ts): `pinned` (the grid `auto auto minmax(0, 1fr)`, the list its own scroller) and `one-page` (the box scrolls, `LienDeskNextUp` gets `scrolls={false}`), so exactly one thing scrolls.
> It is `one-page` when `oneColumn`, and since v2.7367 (punch list #362, step 1) on a computer wherever the Board leaves the list under `LIEN_DO_NOW_MIN_LIST_PX` (320): [`useLienDoNowRoom`](../src/components/jobs/useLienDoNowRoom.ts) measures the frame, the Board and the bar, `lienDoNowListRoom` is what is left, and a screen tall enough for both kept `pinned` until v2.9152.
> Since v2.9152 (punch list #462, step 1) `lienDoNowFrame` answers `one-page` on every screen, so nothing in To do is locked at the top on a tall window;
> `PINNED` (`LIEN_DO_NOW_PINNED_FRAME`), the room and `useLienDoNowRoom` stay unused by the frame until that card's step 3.
> There the find box sits in [`LienDoNowBar`](../src/components/jobs/LienDoNowBar.tsx) (`data-lien-do-now-bar`, `data-pins`, `data-stuck`), sticky at the top of the frame: stuck (`lienDoNowBarStuck`) it draws the Board's counts from [`lienDoNowBar.ts`](../src/lib/jobs/lienDoNowBar.ts) with the tiles' presses (`openBoardTile`), or the pick's words with *Show every row*, and *↑ The Board*;
> a pressed bin scrolls the frame to `lienDoNowListTop`, the Board's bottom edge, unless the list's start is on screen with 320 px or more under it (`lienDoNowListInView`, `lienDoNowPressBringsList`, v2.9152).
> A pressed bin (`pickBoardBins`;
> `pickMonthZone` over `setMonthZone` until the Board took the month bar's place in v2.7332) brings, one-page where the bar does not pin, the first `[data-lien-next-up-group]` to the top (`LIEN_DO_NOW_ROWS_SELECTOR`).
> `LienDeskPage` reads its top edge through [`useTopEdge`](../src/hooks/useTopEdge.ts), which reads again when anything above the page changes.

> **v2.7395 (a signature on a notice is the full name, Taunya's ask of 2026-11-15):** `lienSignatureName` in [`lienSigner.ts`](../src/lib/jobs/lienSigner.ts) is the one rule (a leader's `users.notes` up to the first comma, else his account name;
> a dev's account name;
> `LienSignerUser` gains `role`), and `lienSignaturePrintedName` in `lienDeskSignIo.ts` reads the signer's own row at the moment of signing, so `signLienDeskItem` and `recordLienPenSignature` write that name whatever they were handed (the name handed over is the fallback).
> `LienDeskPage` loads each user's `role` and passes `signatureNameFor` (`lienSignatureNameFor`);
> `LienDesk.tsx` reads it for `signerName`, the grey name on every signing line, and for the run builders' `leaderFor`.
> The words around the line keep the short name.
> `sign_lien_desk_item_with_code` stamps the same name since migration `20261116110000`.
> Tests: `lienSigner.test.ts` (6), `lienDeskSignIo.test.ts` (5).

> **v2.7328 · v2.7331 · v2.7337 · v2.7353 · v2.7359 (the run is a checklist, the owner's ask of 2026-11-15, and Taunya's two picks on it):** region J's `LienDeskRunModal` draws [`LienRunChecklist.tsx`](../src/components/jobs/LienRunChecklist.tsx) in place of the run train's live checklist (`runChecklist.ts` is read by no screen now).
> `lienRunChecklistRows` in [`lienRunChecklist.ts`](../src/lib/jobs/lienRunChecklist.ts) builds one row a `RunNotice` from facts already on the item: `printed` (`printed_at` with `RunNotice.printedBy`, or the print in this sitting), `signed` (`typed` · `pen` · `not_needed`), `mailed` (every paper envelope numbered), `waitsOn`, the pile row's `line` (`lienRunRowLine`) and `held`;
> `lienRunBatchPlans` gives the three counted presses at the foot (`run-mark-printed`, `run-mark-signed`, `run-record`, the held rows under them in `run-held-list`), and Record takes only a row that printed with every paper envelope numbered.
> Since v2.7695 a row draws four numbered steps, Printed, Signed, In the envelope and Mailed (`LIEN_RUN_STEP_WORDS`), with the file press of `LienRunMailedCopies` in the third and a **Next:** line under the row's name (`lienRunRowNext`).
> Each envelope's number box has the receipt press under it (`receipts`, `LienReceiptPhotoPress`): the link rides on `RunRecipient.receiptUrl` with the envelope, as its number does, and `recordLienDeskRun` writes it with the send as `receipt_url`.
> The envelope cards sit under an *Envelopes and copies* fold.
> **Print the sheet** under More (`run-print-sheet`, `lienRunSheetHtml`, never filed) carries a code a row that opens `?run=<item id>&mail=1` (`lienDeskRoute.ts`;
> `LienDeskPage` consumes it once and hands `LienDesk` `openRun`, which sets `focusMailItemId`).
> On the desk the `printed` pile read **In the run** until v2.7434 and reads **Approved · to mail** since (`LIEN_DESK_PILES`), its rows carry `lienRunRowLine`, and the title-bar pill is `lienRunPill` (`runMeter`).
> v2.7331: on `isMobile` the modal hands the checklist `besideBox`, [`LienRunScanPress.tsx`](../src/components/jobs/LienRunScanPress.tsx) (`run-scan`) beside each Mailed box, over `lienRunScan.ts` (`trackingFromScan`;
> the browser's `BarcodeDetector`, else `@zxing/browser` by dynamic import).
> v2.7337: `lienRunNothingToClaim` holds a notice whose job owes $0 now from all three presses, ahead of an address hold.
> v2.7353: [`lienRunClosePaid.ts`](../src/lib/jobs/lienRunClosePaid.ts) `runPaidNotices` splits the paid notices into the ones a close takes and the ones it leaves (a retainage notice, a copy out through Docsmit);
> the checklist folds them under the list, and `LienDesk.tsx` and `GcOnNoticeModal.tsx` pass `onClosePaid` → `closePaidLienDeskItems` in `lienDeskIo.ts` (`voided_at` and `fields.runClosedPaid`, one write a notice, a failed one named in `failed`).
> v2.7359: the trigger of migration `20261115233000` writes the job's `lien_notice_closed_paid` line (`jobActivityEvent.ts`, a grey *Lien notice* tag under Billing).
> Tests: `lienRunChecklist.test.ts` (17), `lienRunScan.test.ts` (4), `lienRunClosePaid.test.ts` (12), `lienDeskIo.closePaid.test.ts` (4), `LienDeskRunModal.render.test.tsx`.

> **v2.7313 (every gate row on the affidavit pane opens its record, the owner's ask of 2026-11-15):** [`lienGateRow.ts`](../src/lib/jobs/lienGateRow.ts) `lienGateRow(gate, facts, doors)` answers, for each gate key (`owner`, `public_owner`, `legal`, `contractor`, `notice`, `homestead`, `homestead_answer`), the fact after the label, the home it opens (`property_owner` · `property_legal` · `property_homestead` → `onFixProperty`, else Edit Job;
> `contractor` → `onFixContractor`;
> `notices` → `onShowNotices`) and the words at the row's end (a failed gate's named door, *Change ›* on a passed one, *See it ›* on the notice).
> `LienDeskAffidavitPane.tsx` draws each row as one `button.lienGateRow` (`data-lien-gate-row`, `data-lien-gate-ok`;
> `.lienGateRow` / `.lienGateDoor` in `index.css`).
> The Lien window's copy of the list (`LienFilingTabs.tsx`) has no keys and no doors.
> `LienDesk.tsx` did not change.
> 5 cases in `lienGateRow.test.ts`.

> **v2.7297 · v2.7308 (the pen door on a draft, and presses that say whose okay it is):** v2.7297: the notice's draft footer offers **He signed the paper…** to the roles that may record the leader's word (`canSendLienOnWord`) when the notice is not blocked and names a month;
> the press saves the draft (`ensureDraft`), keeps the saved row as `penDraft` so `LienPenSignaturePane` has a row to bind to before the desk re-reads, and the pane's `onRecorded` on a draft or an awaiting notice approves it through `sendLienDeskItemOnWord` with `penWordApproval` (`lienPenRecord.ts`: the note, channel `in_person`), since the guard holds a `leader` approval to a master or dev.
> v2.7308: [`lienLeaderPress.ts`](../src/lib/jobs/lienLeaderPress.ts) `lienLeaderPressWords(leaderName, paper)` words the three presses for an affidavit, a notice or a retainage notice after the job's master by first name (*I approve it ▸* / *Sign and approve ▸*, *Malachi said to file it…* / *send it…*, *Ask Malachi to approve ▸*;
> *the leader* with no master).
> Since v2.7324 both are read through `lienFooter` in `lienFooterMenu.ts`: one primary press a footer, the word row and the pen row under *He already okayed it ▾*.
> Tests: `lienLeaderPress.test.ts` (4), `lienPenRecord.test.ts` (6).

> **v2.7268 · v2.7269 (the batch presses take what the find shows, and a notice still owed says why, punch list #353):** v2.7268: in `LienDesk.tsx` `affShown` is the visible rows' job ids while a find is typed and `affBatchEntries` (`lienAffidavitShownEntries`) what the print plan, the send plan, the print papers and the help sheet read, so a paper the find hides is neither printed nor listed as held;
> the held-only toggle still reads every paper, and a pile picked with no find narrows the list, not the presses.
> v2.7269: [`lienNoticeOwed.ts`](../src/lib/jobs/lienNoticeOwed.ts) words a `to_draft` row whose job has a notice on record and still owes one (`lienNoticeOwedWords`) and its two doors (`LIEN_NOTICE_OWED_DOORS`);
> `lienNextUp.ts` takes `noticeMonthsByJob` (from `data.filingsByJob`) and gives the row `doors` with the targets `notice_record_months` and `lien_window` + `openLastWork`;
> `LienDeskNextUp.tsx` draws them (`data-lien-next-up-door`), a phone's job screen lists them (`lienPhoneJobScreen.ts` `moreDoors`, `LienDeskJobScreen`'s `onMoreDoor`);
> `actOnNextUp` runs `correctNoticeMonths` (a confirm, then `addMonthsToLienNotice` in `lienNoticeOwedIo.ts`, one UPDATE of `job_lien_filings.months_covered`) or the page's `onOpenCalendarLastWork`.
> `LienDeskAffidavitPane.tsx` draws `lienAffidavitNoticeDueLine` above its presses (`data-lien-affidavit-notice-due`).
> Tests: `lienNoticeOwed.test.ts` (10), `lienAffidavitBatch.test.ts` (19).

> **v2.7266 · v2.7270 · v2.7302 (the months an affidavit swears, punch list #356 and the owner's reading of 2026-11-14):** `lienAffidavitSwornMonths` in [`lienAffidavitNotices.ts`](../src/lib/jobs/lienAffidavitNotices.ts) is the one kernel every paper, pane and sheet reads.
> Since v2.7302 the span's end month (`lienWorkSpan`: the day set by hand, else the last approved clock day, else the last month the desk knows) is always among the sworn months, beside the noticed months inside the span;
> the noticed months alone before, so a paper could print a blank.
> Since v2.7270 months set by hand stand in for the whole: the table `job_lien_affidavit_months` (one row a job, migration `20261114080000`), kernel [`lienAffidavitMonthsByHand.ts`](../src/lib/jobs/lienAffidavitMonthsByHand.ts), io `lienAffidavitMonthsByHandIo.ts`, read in full mode as `useLienDeskData`'s `affidavitMonthsByJob` and handed by `LienDesk.tsx` to the pane, the paper behind a To do row, the stop's paper and the batch help sheet (`checked.monthsByHand`, a check row *Months set by hand.*);
> the pane draws [`LienAffidavitMonthsByHandEditor.tsx`](../src/components/jobs/LienAffidavitMonthsByHandEditor.tsx) under *Months the affidavit claims* (**Set the months by hand ›**, then **Change ›** and **Clear ›**), and the Lien window names the row under its gates (`data-lien-window-months-by-hand`).
> Since **v2.8541** (punch list #415, the owner's pick of 2026-11-24) a job with no approved clock month draws *Months the affidavit claims* too: `affidavitMonthRowsWithoutHours` ([`affidavitMonths.ts`](../src/lib/jobs/affidavitMonths.ts)) reads the months of the paper's span (`lienAffidavitWorkMonths`), leads each with what it rests on (`affidavitNoHoursSource`: the bill, the job's creation or the hand day) and takes its notice day from `noticeDeadlineForMonth`.
> Since v2.7266 `lienAffidavitNoticeCheck` takes `work` (`lienAffidavitWorkMonths` over `lienWorkSpanMonths`) and answers `empty` for a paper that swears no month while a notice names some;
> five readers pass it (the pane, the batch sheet's rows in `LienDesk.tsx`, `LienFilingTabs`, `lienNoticeRecord`, the dev seat's `plan_affidavit_draft`).
> Tests: `lienAffidavitNotices.test.ts` (16), `lienAffidavitNoticeCheck.test.ts` (20), `lienAffidavitMonthsByHand.test.ts` (6).

> **v2.7261 (a started paper stays on the desk, punch list #354):** [`lienDeskStarted.ts`](../src/lib/jobs/lienDeskStarted.ts) is the rule.
> `useLienDeskData` asks the three readers (`list_lien_notice_months`, `list_lien_affidavit_windows`, `list_lien_retainage_windows`) for `LIEN_DESK_STARTED_READ_DAYS` (180) and passes each reader's rows through `lienDeskKeepRows` / `lienDeskKeepNoticeRows` with the items it already reads, before the jobs join and before any queue is built, in light mode too: a row stays when its day is inside `LIEN_DESK_LEAD_DAYS` (30, unchanged for every other reader), when it has no day, or when its job holds a started item of that kind (`lienDeskItemStarted`: not voided, not sent, not missed), and a far notice month stays only when a started notice names it.
> `LienDesk.tsx` did not change;
> a started paper further out lands under Coming up by its day.
> 10 cases in `lienDeskStarted.test.ts`.

> **v2.7485 (one property whole, PR 1 of 3, the kernel;
> the owner's ask of 2026-11-16):** [`lienPropertyPapers.ts`](../src/lib/jobs/lienPropertyPapers.ts) gathers By job's book by property record (`buildLienProperties` over `LienBookJob.addressId`, which is `jobs_ledger.customer_address_id`;
> never a typed address;
> the jobs with no record under the key `''`) and says where each job's papers stand with no rule of its own: `lienPropertyNoticeLine` and `lienPropertyAffidavitLine` read the desk's piles in the Board's words (`lienBoardPileWords` in `lienBoard.ts`), the day a notice went in the To do row's (`lienAffidavitNoticeTag`), and a filed affidavit from the timeline's own steps;
> `lienPropertyTallies` counts each kind of paper apart over whatever jobs it is handed (notices that went by their day, newest first;
> an affidavit by its own stage), `lienPropertyTally` joins the two, and `sameOwner` is an owner's other property when the name and the mailing address both match.
> The run window's envelope line hands the tally the jobs of a property that are not in the envelope, so the envelope and the card word it once.
> For this the book's rows keep `notice`, `affidavit` and `noticeSentOn`, `LienBookJob` carries `addressId`, `propertyAddress`, `ownerMailingAddress` and `publicStanding`, and `useLienTimelineBook`'s filings read takes `notice_53_056` too.
> The desk's own read is not the source: it asks 180 days ahead and keeps started rows, so only the book (400 days) holds every job at a property.
> **v2.7488 (PR 2, the property card):** [`LienPropertyCard.tsx`](../src/components/jobs/LienPropertyCard.tsx) is the window, with no verbs and no read of its own, and two tally lines (notices, then lien affidavits);
> its head, tones and the By job row's line are [`lienPropertyCard.ts`](../src/lib/jobs/lienPropertyCard.ts).
> `LienDesk.tsx` gathers the book once (`bookProperties`, with the desk's own `queue.entries` and `affidavits.entries` handed in as `LienPropertyDesk` so a job's entry on the Board wins over the book's), hands the book the affidavits' desk items beside the notices' (`bookItems`;
> `data.items` is the notices alone, and until then By job read *Draft the affidavit* of a paper already approved), opens the card through `openProperty(addressId, fromJobId)` (which also starts the book's read), and opens a paper from it through `openJobPaper`.
> `LienDeskTimelineTab` draws the press on a row whose property holds more than one job (`data-lien-book-property`) and *No property record* with **Set the property ›** (`data-lien-book-no-property`, the office's `setPaneFix` at the owner).
> The address `/lien-desk?property=<property record id>` (`lienDeskRoute.ts`, `LienDeskAddress.property`) is consumed once by `LienDeskPage` and handed down as `openProperty`, as `?run=` is.
> Guide: [`see-every-job-at-one-property-on-the-lien-desk`](../src/content/help/see-every-job-at-one-property-on-the-lien-desk.md).
> **v2.7493 (PR 3, By job grouped):** the tab's **Group** picker (`group` / `onGroup`, the desk's `bookGroup`) draws the filtered rows in the sections of [`lienPropertyGroups.ts`](../src/lib/jobs/lienPropertyGroups.ts) `groupLienBookByProperty`: one per property with more than one job (the head opens the card and counts the whole property, both kinds of paper, with *N shown* when a filter hides some), then *One job each*, then *No property record*.

> **v2.7253 (a job paid in kind is off the desk, the owner's rule of 2026-11-14):** [`lienInKind.ts`](../src/lib/jobs/lienInKind.ts) is the one rule: a job whose `jobs_ledger.in_kind_arrangement_id` is set (an open in-kind deal, punch list #301;
> ending the deal clears the link by trigger) is paid, as far as the desk goes.
> Every read of the desk's jobs calls it.
> `useLienDeskData` drops the job at the seam the ZZ test jobs leave by (`lienJobIdsOffDesk` over the joined jobs, read with `withLienInKindColumn`), before any queue is built, so To do, By paper's lists, the counts, the money, both runs, the lien month and Share's payload are without it, in light mode too (the Dashboard's cards, the Pipeline's count, the AR chips).
> `lienCalendarRows.ts` skips it beside the Uncollectible skip in `billedLienClockJobsOf` and `buildLienCalendarRows` (By date and the Pipeline's lien dates).
> `useLienTimelineBook` (By job), `useGcOnNoticeData` and `useLienWatchNudge` filter on their own reads.
> No RPC and no edge function changed: `send-lien-desk-summary` renders the payload the desk hands it.
> The job's own Lien window opens whole with `lienInKindWindowNote`'s line (`data-lien-window-in-kind`).
> The law's days still run on such a job and nothing reminds anyone of them;
> the guide says so once.
> Materials' held line (`buildHeldLienLines`, its `offDesk` set from `lienInKindJobIds` over the tab's own job read) skips such a job since v2.7257.
> The firm's lien grid leaves it off since v2.7259: `legal-portal` reads its jobs with `LIEN_BOOK_COUNSEL_SELECT.jobs` and `shapeLienBookForCounsel` ([`_shared/legalLienBookShape.ts`](../supabase/functions/_shared/legalLienBookShape.ts)) drops the job from every list beside the ZZ test jobs, through this kernel's generated copy (`npm run gen:edge-kernels`), and sends the firm no link to a deal.
> A matter's own records are a separate read and are untouched.
> **Since v2.7521 the same door takes a job a person took off the lien path** (the owner's pick of 2026-11-16;
> `jobs_ledger.lien_path_answer = 'off_path'`, migration `20261117080000`, written only by `set_job_lien_path_answer`): [`lienJobPath.ts`](../src/lib/jobs/lienJobPath.ts) is that rule (`jobOffLienPath`, it imports nothing), `jobOffLienDesk` in `lienInKind.ts` is *in kind or off the path*, and every reader above asks it: `lienJobIdsOffDesk` and `lienOffDeskJobIds` for the reads that drop by id, `withLienOffDeskColumns` (once `withLienInKindColumn`) for the selects, `lien_path_answer` in `LIEN_BOOK_JOB_COLUMNS` and the firm's `LIEN_BOOK_COUNSEL_SELECT.jobs`, where it is cut before the book is sent.
> `useLienDeskData` also reads every job that says `off_path` by its own answer (the open desk only), and hands the ones that still owe money or hold a paper on as `offPathJobs` ([`lienOffPathBin.ts`](../src/lib/jobs/lienOffPathBin.ts): why, who, the day, the attorney's list, the papers as they stood), for the bin *Off the lien path*.
> Nothing is voided, so a job put back is on every list again on the next read.
> The job's own Lien window says so with the reason (`lienOffPathWindowNote`, `data-lien-window-off-path`).
> **Since v2.7526 the desk gives the answer too:** [`LienJobPathWindow.tsx`](../src/components/jobs/LienJobPathWindow.tsx) is one window per job that reads the job itself (`readLienJobPath` in `lienJobPathIo.ts`: the money by `lienBilledOpen`, the bill's lines from `jobs_ledger_fixtures`, the desk's papers, who decided) and shows the way off or the way back by where the job stands (`buildLienJobPathWindow` in `lienJobPathWindow.ts`, every word and toast);
> its one write is `setJobLienPathAnswer` → `set_job_lien_path_answer`.
> It opens from a held affidavit's To do row (`LienNextUpRow.doors`, target `{ open: 'job_path' }`, **Not lienable…**, read first in `actOnNextUp` since that row's own press goes to the property record;
> a public owner's row has none), from the bin's rows (`LienOffPathBinView` in `LienOffPathBoardParts.tsx`, in the Board's `underAffidavits` slot beside the public bin, **Put it back…** per row) and from the job's Lien window (`data-lien-window-not-lienable`, `data-lien-window-put-back`, which re-reads the job's answer after the press).

> **v2.6734 (To do names the master on his jobs, punch list #150 residual B):** `lienViewerLeadsJob(input, jobId)` in [`lienNextUp.ts`](../src/lib/jobs/lienNextUp.ts) (a lien leader on a job whose master is him or that has none;
> `LienNextUpInput.viewerUserId` + `masterUserId`) decides the awaiting rows, the unsigned ready row and the unconfirmed pen or code row — on another master's job a leader gets the office's rows (*Waiting on Malachi · since Oct 4*, no button;
> the send row), so *Only you can approve* / *Only you can sign* hold only his own.
> The modal hands To do `authUserId` and `master_user_id`, `stepFactsFor` and `LienDeskNextUp`'s `leadsRow` make the step card's and the tiles' *you* per row, and the Ready footer's confirm group draws only when `!otherScreen` (the guard takes a confirm from the signer's own sign-in alone).
> The rail's step-3 *you* chip stays the role's legend.

> **v2.7200 (a phone's header is one row with More, punch list #352 PR 1):** on `isMobile` the title bar draws the way back, the title and a 44 px **⋯** (`data-lien-desk-more="door"`), then the four views at the full width.
> The run, § Rules, the caller, the help key, Share and *An owner asked for records* (and *Put a GC on notice…* on Monthly notices) are rows of [`LienDeskMoreSheet.tsx`](../src/components/jobs/LienDeskMoreSheet.tsx) over `PhoneSheet`;
> which rows and in what order is [`lienDeskPhoneMore.ts`](../src/lib/jobs/lienDeskPhoneMore.ts), and `pickMore` sets the state each door already had.
> `LienRulesDoor` takes `open` / `onOpenChange` / `button={false}` so its window can open from a row.
> The Affidavits and Retainage pile chips are `affPileChips` / `retPileChips`: in the header on a computer, a `data-lien-desk-piles` strip inside the list's scroller on a phone.
> A computer's header is unchanged.

> **v2.7236 (By paper and By date on a phone, punch list #352 PR 5):** [`lienPhoneLists.ts`](../src/lib/jobs/lienPhoneLists.ts) holds where a Notices pile title pins: a computer stacks every title at both ends (`lienPileHeadPlace`, 24 px since v2.7323 — 30 until then — `i` bars from the top and `n - 1 - i` from the bottom, as v2.4672 drew them), a phone pins one at the top, 40 px tall, and the rest scroll with their rows;
> `lienPileScrollTop` and `lienPileReached` are the press and the lit title for either.
> `LIEN_PHONE_TAB` is the phone's tab for both tab rows of `LienDesk.tsx`: it may shrink and its words wrap in balance, so four views at 320 wide and longer names for the kinds of paper never slide.
> Since v2.8270 it and a computer's tab (`TAB_FLEX` in `LienDeskViewTabs.tsx`) set the three flex longhands and never the shorthand: the two swap on one button when a window crosses the phone's width, and a shorthand taken off there took `flexShrink` with it.
> `LienDeskFindBox` on `isMobile` is 44 px tall with 16 px words (an iPhone zooms the page on a smaller field), its field and its × 44 px themselves since v2.8221, and `.lienCalPillPhone` is 40 px.
> Since v2.8221 a small press that sits in a line is 44 px on a phone by `thumbInLine` ([`phonePress.ts`](../src/lib/phonePress.ts)), whose margin gives the line back what the press grew by: a By date row's job number and *Worked later? ›*, the Board's red line, `PhoneSheet`'s ×, and a pile title's press, which is `LienPilePress` in [`LienPileHeads.tsx`](../src/components/jobs/LienPileHeads.tsx) with its pill drawn inside at 30 px.

> **v2.7217 (the lien month is one line on a phone, punch list #352 PR 2):** `LienMonthBar` on `isMobile` draws `LienMonthLine` (same file): one button, `data-testid="lien-month-line"`, whose words are [`lienMonthLine.ts`](../src/lib/jobs/lienMonthLine.ts) (`lienMonthLine` for the headline, the placing line, what slipped earlier and the five-segment strip;
> `lienMonthLineDue` for the first due day among the rows of today's zone, which `LienDesk.tsx` hands in as `due`).
> A press opens the five zones, the same `Zone` cards, in a `PhoneSheet`;
> a card narrows the list and closes the sheet.
> A computer draws `LienMonthBarWide`, the bar as it was.
> `LienStepRail` on a phone was one row, `data-testid="lien-step-rails-fold"`, that unfolded in place (`lienStepFold.ts`);
> a pressed step kept it open and *Hide the steps* let go of it.
> Since v2.7332 neither is on the desk: the Board took the bar's and the rails' place, `LienMonthBar.tsx` is deleted, `LienStepRail` and `lienStepFold.ts` had no caller outside `LienDeskSteps.tsx` and left the code in v2.7451, `lienMonthLine.ts` stays for its day words (`lienMonthDayWords`), and on a phone the Board's bins stand behind **Show the bins · N** (`data-lien-board-fold`) under the four tiles.

> **v2.7222 (a phone's rows by the day they are due, punch list #352 PR 3):** `LienDeskNextUp` on `isMobile` draws `phoneGroups` in place of the desk's groups: [`lienPhoneRows.ts`](../src/lib/jobs/lienPhoneRows.ts) `lienPhoneGroups` pools `now` and `coming` and splits them by `dueOn` (since v2.7371 in two pools, `risk` with `now` as one run of days and `coming` as the next;
> the who-groups, the waiting rows among them, pass through between the two, as a pressed step's two groups did until the rails left in v2.7332), each head with `left` and the open money of its jobs counted once.
> `LienDesk.tsx` hands in `amountFor` from `lienPhoneAmounts` over the three lists' `openBalance`.
> A phone row is `data-layout="columns"` since v2.8341 (`lines` until then, with the press at its words' width on a line of its own): two columns from `lienPhoneRowColumns` in [`lienPhonePress.ts`](../src/lib/jobs/lienPhonePress.ts), the words (`data-lien-next-up-words`: the job, the state, then `data-lien-next-up-meta` with the chip, `LienStepMark` with `compact` (dots, no fraction) and `data-lien-next-up-amount`) and one press that fills its column, 44 px tall, its words wrapping;
> the column is 116 px, and 100 px at 360 px and under, a width `.lienPhoneRow` sets in `index.css` since an inline style cannot ask the screen's width, and `lienPhonePress.test.ts` holds the two together.
> A row's second way out (`secondary`, `doors`) is a quiet press 32 px tall under the words (`data-lien-next-up-quiet`), never in the press column, and a run's fold is the row's last line across both columns.
> `lienPhonePressWords` gives the three presses that would run to three lines a shorter form on a phone, *Answer it*, *Open the record* and *Fix the record*, matched whole, with the whole words as the press's name and title.
> Since v2.9090 (punch list #460, step A) a computer's list has one press size too: [`lienRowPress.ts`](../src/lib/jobs/lienRowPress.ts) `lienRowPressBox` is the box a row's press, a head's reminder, a head's batch door and the step card's press all take (172 px wide, 42 tall, words that wrap), and a row's second way out is words in the link colour (`lienRowQuietBox`), never a second button.
> Since v2.9091 (step B) every head on a computer's list is one type (`HEAD_TYPE`, 0.8125rem and 700, no capitals) and says the paper its rows are all of: `lienGroupPaper(rows)` in `lienNextUpByBin.ts` answers *Monthly notices*, *Lien affidavits* or *Retainage* (`LIEN_PAPER_HEAD_WORDS`), or null for a group of more than one paper, and the view draws it as the kind's own chip in front of the head (`data-lien-next-up-head-paper`).
> `lienPhoneGroups` pools the rows with no day into one last group since v2.8341, where each pool ended with its own under one key.
> Since v2.9120 (step E) a phone reads the same sections: `LienDesk` hands `byAct` at every width, and [`lienPhoneRows.ts`](../src/lib/jobs/lienPhoneRows.ts) `lienPhoneActGroups` turns the sections into the groups a phone draws, each with its one line (`data-lien-next-up-section-sub`) and its soonest day as *first day Dec 15* (`data-lien-phone-first-day`), with no folds and every row saying its own day, where `lienPhoneGroups` by the day stays for a list drawn without `byAct`.
> Since v2.9093 (punch list #460, step C) [`lienNextUpViews.ts`](../src/lib/jobs/lienNextUpViews.ts) (27 tests) sorts the same rows two more ways, `groupLienNextUpByAct` (a section an act, *Print and mail* to *Waiting on someone else*, the leader's own rows first) and `groupLienNextUpByDay` (*Today* to *No legal day*), each section with its papers, its money and its first day, and `lienViewRowKeys` holds that both carry every row once.
> Since v2.9094 (step D) a computer's To do reads them: `LienDeskNextUp` takes `byAct` from `LienDesk` and draws `groupLienNextUpByAct` over `foldLienRows(rows, binFor, folds)` (`lienNextUpByBin.ts`, the desk's folds kept on a list not grouped by bin), a section an act (`data-lien-next-up-section`, with its line `data-lien-next-up-section-sub`), each row saying its bin's name as its stage, the reminder's press on *Waiting on someone else*, and no *Needs you now* head and no *Later* fold.
> The grouping by bin stayed in the component for a list drawn without `byAct`, with its tests, until v2.9437 took it out.
> Since v2.9465 (finding 1005) a stack's press reads `lienFoldPressWords` in `lienNextUpByBin.ts`: *The 3 jobs* where each paper has a job of its own, and *The 2 papers on 1 job* where papers share one.
> `buildLienNextUp` keys a job's second filed lien that owes its copies `serve:<job>:2`, and its title ends *· instrument <number>* where `LienDesk` hands the lien's `recording_number`.
> Since v2.9437 the list is by what you do unless `byDate` is handed: `byAct`, `risk`, `riskLabel`, `trackPress` and `byBin.narrowed` are gone from `LienDeskNextUp`, and so are `groupLienNextUp`, `lienNextUpNowHead`, `groupLienNextUpByBin`, `lienNextUpNowWords.ts`, `lienPhoneGroups` and `lienPhoneLeftWords`, which the notes above still name as they stood.
> Since v2.9104 (punch list #460) a row says why it is on the list: [`lienRowWhy.ts`](../src/lib/jobs/lienRowWhy.ts) (10 tests) writes one or two plain sentences for every `LienNextUpAction` on every paper, each value marked with `val`, and `buildLienNextUp` and the folds of `lienNextUpByBin.ts` write them on the row as `why`, which no screen draws yet.
> Since v2.9114 (punch list #460) the tab's count and the list's last section use one rule, `lienRowWaits` in `lienNextUp.ts` (a row with no press waits): `lienNextUpCount` counts the rows with a press, where it left out only an approval with no press, so an affidavit on public property is no longer counted.
> Since v2.9130 (findings 739 and 740) a section's head counts its rows, as the tab does: `lienViewCountWords` in `lienNextUpViews.ts` says *3 stacks* when a row stands for several papers (`lienRowPapers`: a fold's `jobs`, a GC's run by `LienNextUpRow.papers`) and *5 papers* when each row is one, so the heads outside *Waiting on someone else* add to `lienNextUpCount`.
> The leader *Send to Sam for approval* names is `lienSendLeaderName`, read from that section's own rows' jobs (`nextUpSendTo` in `useLienDeskBoard.ts`, `LienDeskNextUp`'s `sendTo`), where it was the name the waiting rows shared and so *the leader* for a login with nothing waiting.
> Since v2.9168 (punch list #460's call 6) a row's press says what it does, all in `lienNextUp.ts`: `lienSendToWords` writes **Send to** and the leader's name on a paper to send for approval, `LIEN_CLOSE_PRESS` is **Record it closed** on a closed notice window and **Choose how to close it** once `affidavitDaysLeft` is under zero too, a returned envelope reads **See what came back**, and the printed run counts its mail numbers with `countedLabel`.
> Since v2.8346 (punch list #428, the owner's pick *One screen, pinned line*) a phone's Board draws no bin: `LienBoard` returns a phone section (`data-lien-board-phone` = `day`, `flow` or `line`) with the switch `LienBoardFlowSwitch`, and on **The flow** `LienBoardFlowDayLine` and `LienBoardFlowGrid` (`data-lien-board-phone-flow`, a press a stage, `data-lien-board-stage`), all in `LienBoardPhoneFlow.tsx` over [`lienBoardFlow.ts`](../src/lib/jobs/lienBoardFlow.ts) (`lienFlowStage`, `lienFlowRail`, `lienFlowDayLine`, `lienFlowCrossPath`, the view kept in `localStorage`).
> A pick of exactly one bin with no `line` and no `words` is a stage of the flow (`lienFlowPickedStage`): the Board then draws `LienBoardFlowRail` alone (`data-lien-board-line`), sticky on the desk's scroller, and reports its height through `onPinned`, which the desk writes as `--lien-pinned-top` for `LienDeskNextUp`'s day headings.
> Since v2.8575 `lienFlowUnderLine` says what stands around that line on a phone: with a stage picked the list-top slot, the find box (unless it holds words) and the run's door (`LienGetItRightHost`'s `door`) are not drawn, so the stage's rows start right under the line.
> The page keeps the stage in the history entry (`lienDeskStateWithStage` in `lienPhoneJobScreen.ts`, the desk's `flowStageKey`, `onOpenFlowStage` and `onCloseFlowStage`, `setBoardStage` in `useLienDeskBoard.ts`), so Back returns to the flow and a job opened from a stage returns to that stage.
> `lienPhoneStepWords` stands beside the dots only when the viewer has no press, and since v2.9360 (finding 892) never on a row that says its sentence under a section by act or under a day, whose last line is the chip and what the job owes.
> `LienStepRow`, the four named tiles of v2.4881, is no longer drawn by the list.
> A computer's rows and groups are unchanged.

> **v2.7234 (a job as its own screen on a phone, punch list #352 PR 4):** on `isMobile` `LienDeskNextUp` takes `onOpenRow`: a tap on a row, its name (`data-lien-next-up-open`) or its dots hands the row to the desk, and the row's press and chip keep their own doors.
> `LienDesk.tsx` draws [`LienDeskJobScreen.tsx`](../src/components/jobs/LienDeskJobScreen.tsx) as the last child of the panel, `position: absolute; inset: 0`, only on the first view: the way back, the job and what it owes, the step card's due line, `LienStepCardItems` with `roomy` (the card's list, lifted out of `LienStepCardView` so both draw one), the doors and the row's press pinned at the foot.
> Its words are [`lienPhoneJobScreen.ts`](../src/lib/jobs/lienPhoneJobScreen.ts) `lienJobScreen`.
> The open row is the page's: `LienDeskPage.tsx` pushes a history entry at the same address with the row's key in its state (`lienDeskStateWithRow`, read by `lienDeskRowFromState`), so the phone's Back closes the screen, and `lienDeskStateForView` drops the row when the desk changes view in place.
> A desk with no page handlers keeps the row in its own state and closes the screen when the press leaves the view (`lienJobScreenClosesOnAct`).

> **v2.6733 (the master's code at the run and the office's Ready footer, punch list #150 residual A):** [`lienCodeSigner.ts`](../src/lib/jobs/lienCodeSigner.ts) is the one kernel behind every line that offers his code — `lienCodeSignerFrom` (the status read → the line's `codeSigner`), `lienCodeRefusalWords`, `lienCodeStatusStale`, `lienOtherScreen`, `lienFirstName`;
> `LienNoticeSignLineCodeSigner` lives there and the sign line re-exports it.
> `LienDeskRunModal`'s held-envelope sheet (*Leader here, sign ▸*) reads `lienSignCodeStatus` for a leader who is not the viewer and hands a code to `signLienDeskItemWithCode` per unsigned notice with `approve: false`, stopping at the first refusal (the words under the field, the status re-read after a lock);
> the modal's Ready footer draws `signLine()` and **Sign ▸** (`data-lien-desk-office-sign-press`) for an assistant or controller on another master's job beside *He signed the paper ›*.
> `RUN_UNSIGNED_PROBLEM`, `lienRunPaper`'s held reason and `runEnvelopeStage`'s next line name the code.

> **v2.7238 (an open paper on a phone, punch list #352 PR 6):** [`lienPhonePane.ts`](../src/lib/jobs/lienPhonePane.ts) `lienPhonePaneOpen` says which paper is the whole desk (one column, the list put away, a notice, an affidavit or a retainage notice picked).
> While one is, `LienDesk.tsx` marks the title bar `data-lien-pane-open`, which hides both rows of tabs in `index.css`, and puts the way back to that paper's list in the page door's place (`data-lien-desk-back-to-list`;
> a notice keeps `onShowList`).
> The notice pane's in-body *Back to the list* is gone.
> `LienPaneHead` takes `phone`: `lienPaneHeadOffsets`, `lienPaneSectionScrollTop` and `litLienPaneSection` in [`lienPaneSections.ts`](../src/lib/jobs/lienPaneSections.ts) pin one 40 px head under the strip in place of the stack.
> The pane is `data-lien-pane-phone` with its column `minmax(0, 1fr)`;
> the stylesheet holds each section body to that width and lets a page of the paper slide inside its own frame.
> The months grid stacks instead since v2.7989.
> A bar over the footer (`data-lien-desk-foot-fold`, `lienPhoneFootFold`) folds it with a sibling rule, so the footer stays mounted and keeps what was typed;
> the leader's one-screen approval has no bar.

> **v2.6674 (a reply in Messages closes the courtesy notice, punch list #249 row 3, #262's call 2):** `courtesyStatus` had closed on `repliedAt` since v2.6259 with no caller passing it.
> [`lienCourtesyReply.ts`](../src/lib/jobs/lienCourtesyReply.ts) is the rule (the owner's call of 2026-11-07: any inbound line from the GC's or the owner of record's contacts newer than the sent notice's last courtesy closes it, on whatever thread it lands, one the office never texted from included) — `courtesyReplyContacts` (every contact on the GC's customer row, and the contact whose `contact_channels.key` holds the owner's number or address, `emailChannelKey` beside `phoneChannelKey`), `lastCourtesyAtByJob` (off the first packet, as `courtesyByJobFrom` reads the records), `courtesyRepliedAt` (the newest inbound line after the last courtesy, normalised to the record's Z form so the kernel's string compare holds).
> [`lienCourtesyReplyIo.ts`](../src/lib/jobs/lienCourtesyReplyIo.ts) reads it in three batched selects (`contacts` by the GCs, `contact_channels` by key, inbound `messages` on those contacts since the oldest courtesy;
> `readCourtesyOwnerContacts` resolves the owners' numbers for the light read).
> `useLienDeskData` runs it in both modes over the notices that carry a courtesy and hands `courtesyRepliedAtByJob` to `courtesyByJobFrom`'s `repliedAtByJob` (the modal, `useArLienChips`, and until v2.8342 the Dashboard's lien month card through `useLienMonth`), so the footer reads *they answered Nov 1* and the Reminders strip's row moves to Closed (`answered`), with no new words.
> A failed read closes nothing.
> Guide `send-a-courtesy-notice-before-a-lien` under *What closes it*.

> **v2.7242 (the Lien window and the run window on a phone, punch list #352 PR 7):** [`lienPhoneWindows.ts`](../src/lib/jobs/lienPhoneWindows.ts) holds both.
> `LienInstrumentsModal` on `isMobile` is the whole screen (no inset, no rounded corners) and listens for the paper's scroll on its card with `onScrollCapture`: every tab's body is a scroller that is a child of the card, so one listener hears them all, and `lienWindowScrollIsPaper` drops the papers' bar sliding sideways and the list inside the header.
> `lienWindowHeadFolded` folds the header (`data-lien-window-head`, `data-folded`) once the paper is 48 px down, only when the paper would still scroll with the header gone, and unfolds it at the paper's top;
> the stylesheet hides every child of the header but its title line, so nothing unmounts.
> The press on the title line (`data-lien-window-head-fold`) folds and unfolds by hand and holds the fold against the scroll.
> Since v2.9088 a computer folds the same way, where the timeline took 376 px of a 662 px card and left the paper 230: its title line, the press (*Hide the steps*, *Show the steps*, `lienWindowHeadFoldWords().short`) and × are the header's first child (`data-lien-window-head-top`), which folded also draws the next step and its press (`data-lien-window-next-line`), only a scroller that is the card's own child counts as the paper, and it never opens folded (`lienWindowHeadStartsFolded` stays a phone's).
> Since v2.9177 a scroll folds a computer's header no more (`lienWindowScrollFoldsHead`, finding 803): the fold gave the paper the header's height in one draw and the words under the pointer leapt by it, so the press alone folds it and brings it back, and its fold holds from one paper's tab to the next.
> Since v2.9177 a computer also draws the steps' band and the papers' bar inside the paper's own scroll (`lienWindowBandInPaper`, the person's pick of 2026-12-02): each paper's pane opens with a slot that draws no box of its own (`data-lien-window-head-slot`, `display: contents`, `headSlotRef` on `LienFilingTabs`), the pane is a column of the band, the bar and one row of the paper's columns that takes the rest (`data-lien-window-paper-columns`), so the bar's sticky top holds for the pane's whole scroll and a short paper shows no gap, the window draws the band (`data-lien-window-band`) and the bar (`data-lien-window-papers-stuck`, which stays at the pane's top) into it through a portal, and while no pane is drawn both stand where they did.
> Since v2.9175 (finding 804) the head's press on a paid lien, **Go to the release of record ›**, sets `landRelease` with the time of the press as well as picking the tab, and `LienFilingTabs` lands on the place `lienReleaseTabSpot` names (`LIEN_RELEASE_TAB_SPOT_SELECTOR` in `lienWindowNextStep.ts`: `[data-lien-release-actions]`, `[data-lien-release-money]` or `[data-lien-release-stamp]`) with the shared `landOnWhenThere` (`src/lib/landOn.ts`), so a second press lands again.
> **v2.9230 (the affidavit step lands too, finding 820):** **Go to the affidavit ›** sets `landAffidavit`, and the tab lands on the paper's own presses (`LIEN_AFFIDAVIT_TAB_SPOT_SELECTOR`, `[data-lien-paper-actions]`) with the same `landOnWhenThere`.
> Since v2.9461 (finding 1003) one gate in `LienInstrumentsModal`, its own `onOpenLienDesk`, shuts every desk door of the window, the band's press, the notice tab's and the Retainage tab's, for a role the desk does not let in (`isStagesOfficeRole`), whatever the host hands it.
> `lienWindowNextPress` in `lienWindowNextStep.ts` says what the band draws beside a step: its press, the line that the office does the step on the Lien desk (`LIEN_WINDOW_DESK_STEP_IS_THE_OFFICES`), or nothing.
> Since v2.9466 the same gate is shut while the desk hides the job, a ZZ test job read by anyone but a dev who shows them, and the band says `LIEN_WINDOW_DESK_HIDES_TEST_JOBS`.
> Since v2.9470 (finding 1011) the path does not lead with a notice whose month is still running when the desk hands no step for it: `buildLienTimeline` leads with a retainage notice that is due, or reads *Nothing due yet.* over the day the notice opens, with no press.
> Since v2.9480 (finding 1024) the Demand letter tab's chip names a bill through `demandBillChipName` in [`demandBillChip.ts`](../src/lib/jobs/demandBillChip.ts): `#<number>` with a Stripe invoice number, *Bill N* without one.
> Since v2.9364 (finding 891) a paper held by its checks, which draws none of those presses, lands the step on the first check that is not met (`LIEN_AFFIDAVIT_TAB_HELD_SELECTOR`, `[data-lien-affidavit-check="unmet"]`, the mark each check's row carries).
> **v2.9242 (the paper row says which paper is open, findings 833 and 849):** on a computer the papers' row is a `tablist` named *Paper* (`data-lien-window-papers-row`) and each paper a `tab` with `aria-selected`, as the phone's bar already was.
> Since v2.9117 that press is a target 28 px tall with 8 px either side of its words (`lienWindowFoldPressBox` in `lienPhoneWindows.ts`), where it was as tall as its words, 16 px, and its margin gives the height back so the title line does not grow.
> `lienWindowHeadStartsFolded` is read after every draw until that press: a header that leaves the paper under 140 px starts folded.
> `LienRunJourney` on a phone is one line from `lienRunJourneyLine` (`data-testid="run-journey-line"`) that unfolds the nodes (the run's three steps since v2.7477, six envelope stages until then);
> `LienDeskRunModal`'s panel is `.lienRunWindow`, which a phone-width rule makes the whole screen with 40 px presses and 16 px fields.

> **v2.6669 (the courtesy notice's loose ends, punch list #249):** a courtesy press whose messages went but whose record did not take comes back from `sendCourtesyNotice` with `recordError` instead of throwing;
> the desk keeps it in `courtesyUnrecorded`, the window closes, and the footer draws `courtesyUnrecordedWords` in amber with **Write the record again ›** (`data-lien-courtesy-record-again`, `writeCourtesyRecord`) in place of the Send press, so nothing goes out twice.
> `useLienDeskData` reads the sent packets' mail pieces (by item id and filing id, in light mode too) and hands `letterTwoMailClocksFrom`'s clocks to `letterTwoByJobFrom`, so letter two's day 0, and the courtesy's day 7 with it, is the owner's piece's delivery or acceptance day when Docsmit knows it — the guide's promise since D9.
> The GC's thread gets the courtesy's grey line through `messages-notify`'s `legalSendsForCustomer`.

> **v2.6781 (the window frame goes, punch list #182 PR 3):** `LienDeskModal.tsx` is [`LienDesk.tsx`](../src/components/jobs/LienDesk.tsx) (`git mv`;
> the export `LienDesk`, `LienDeskProps`, the test file renamed with it).
> Gone: the `open`, `onClose` and `frame` props, the overlay and its dialog, the ✕, `useModalFullScreen('lien-desk')` and `ModalFullScreenButton`, the effects keyed on `open` (the find and Share resets, the reopen that re-applied a door's kind), the `if (!open) return null`;
> the desk is a named region (`<section aria-label="Lien desk">`, `display: contents`) holding the panel and its own sheets and windows, and `kind` follows `initialKind` on every change (the address is the truth).
> New: `layout: 'columns' | 'stacked'` (the page passes `stacked` from `useIsMobile`;
> `oneColumn = isMobile || stacked` drives the list-or-pane switch and the first-row auto-pick), `onOpenNotice(jobId, pile)` (stacked: the Notices list's row, a To do row's notice and a By date or Timeline row's notice ask the page, which opens the notice as a new history entry with `state.fromList`) and `onShowList` (stacked: **← Notices** in the page door's place on an open notice, and the pane's *← Back to the list*;
> the page goes back one entry when the notice came from the list, else to the list in its own place);
> stacked with no `&job=` in the address the list is the whole desk and nothing is picked.
> The by-hand sheet's × closes the sheet (it closed the window).
> The Affidavits and Retainage lists keep their own one-column switch (`mobileListShown`), since the address carries only the Notices selection.

> **v2.7744 (an address that names a job its list does not hold):** [`lib/lien/lienDeskAim.ts`](../src/lib/lien/lienDeskAim.ts) reads `initialKind` and `initialJobId` as an aim, a paper list and a job (`lienDeskAimFrom`), and `readLienDeskAim` answers `none`, `waiting`, `on_list` or `off_list`.
> Until then each list answered a job it did not hold with its own first row, the address lost `job`, and another job's pane opened with no word.
> While the read is `off_list` the desk opens no job on that list: the Monthly notices selection effect returns before its first-row pick, and `useLienDeskAffidavits` and `lienRetainageListView` take `openNone`.
> The note (`data-lien-desk-off-list`, `lienDeskOffListWords` through `EmptyState`) stands in the pane's place, and on one column it tops the list.
> Its presses are the list that holds the job, when one does, and the job's Lien window.
> The address keeps `job` on any of the three lists while the note stands (`lienDeskAimAddressJob`), and the aim is forgotten once its list holds the job, the reader picks another row or leaves the list (`lienDeskAimSpent`).
> The re-aim effect hands the named job to all three selections, so a row picked before never stays open under an address that names another job.
> Since v2.8478 the effect keys on `lienDeskReaimKey` (the job, the paper list it is named on, the press count), so the same job named on another list re-aims too, and the Lien window's button sends the job on every list (`lienWindowDeskDoorHref` in [`lib/lien/lienWindowDeskDoor.ts`](../src/lib/lien/lienWindowDeskDoor.ts)).
> Since v2.8498 the Legal desk's Paper tab reads the same helper for its two notice doors, each on its own list (`legalPaperNextDoorHref` in [`lib/legal/legalPaperNextDoor.ts`](../src/lib/legal/legalPaperNextDoor.ts)).
> Since v2.8523 all three openers of the Lien window hand it the job's desk entries: the Pipeline and the Lien desk page from the desk they hold, and the job window's Documents tab from a light read made while the window is open (`lienWindowDeskEntryFor` in [`lib/jobs/lienWindowDeskEntry.ts`](../src/lib/jobs/lienWindowDeskEntry.ts), [`hooks/useJobLienDeskEntry.ts`](../src/hooks/useJobLienDeskEntry.ts)).

> **v2.8504 (Payoffs, punch list #435 piece 1):** `LienDeskPage`'s grid has two rows, `auto minmax(0, 1fr)`, and the first holds [`LienPayoffs`](../src/components/jobs/LienPayoffs.tsx), whose wrapper is always drawn so the desk keeps the second row.
> It draws one line, *Payoffs*, with what waits on a release and **Someone paid ›**, and the window that press opens: every live filed affidavit under its place, each with three step rounds, one sentence and one press.
> The rule is [`lienPayoff.ts`](../src/lib/jobs/lienPayoff.ts), whose `lienPayoffStep`, `releaseForAffidavit`, `lienPlaceKey`, `lienPayoffPlaces` and `lienPayoffStrip` are held by 53 tests.
> The reads are [`lienPayoffIo.ts`](../src/lib/jobs/lienPayoffIo.ts), which start from the filings because the desk's list functions drop a job paid to zero.
> The presses are the page's: `onOpenBill` is `openEditJob(jobId, 'bill')` and `onOpenRelease` opens the Lien window with `initialTab: 'release_record'`.
> It reads again whenever the desk's `data` changes, and `?payoffs=1` opens the window at once.
> Since v2.8575 (punch list #428) a phone's strip scrolls away with the list: the desk draws a list-top slot (`data-lien-desk-list-top`) first inside whichever list is up and hands its element to the page through `onListTop`.
> `LienPayoffs` takes that element as `stripHome` and draws the strip into it through a portal, so the one mounted component keeps its window and its read across views.
> With `stripHome` null no list is up (an open paper, a job's own screen, a picked stage) and no strip is drawn.
> With `stripHome` left out, as on a computer, the strip stands in the grid's first row.
> It wrote nothing until v2.8632, whose card keeps the asked day and the bank's confirmation, and v2.8648, which keeps the day the copies went.
> **v2.8508 (the release knows its lien, piece 2):** [`lienReleaseOfRecord.ts`](../src/lib/jobs/lienReleaseOfRecord.ts) (12 tests) gives `LienFilingTabs`'s `release_record` tab `releaseTargets` and `pickReleaseTarget` (each filed affidavit with its own release, the picker *Which lien*), `releaseMoneyGate` (the hold and its reason), `releasePaymentDay`, `releaseSaveFields` and `releaseStampPatch`.
> The stamp is two `ChangeableValue`s, and each Keep is one update of the release row through `keepReleaseStamp`.
> A saved release prints from its own saved fields, and a lien with a release draws no save press.
> Since v2.9179 `releasePaymentDayCheck` in `lienReleaseOfRecord.ts` holds the three presses of a release not yet saved while the payment date is cleared or still to come (`payDayMissing`, `payDayFuture`), with the reason under the date (`data-lien-release-day-why`), and a saved release's two presses are left alone.
> The tab's render tests are `LienFilingTabs.release.render.test.tsx`, six at v2.8508, 22 since v2.9179, 25 since v2.9190, 36 since v2.9224 and 68 since v2.9260.
> **v2.9216 (the rest of the payment date, finding 811):** the tab's date is `releasePaymentDateShown`, the day a person typed or else the last payment's own day read from the job as it stands, so a payment recorded with the window up moves it.
> `releasePaymentDayAsk` asks once about a date before the lien's filed day, and the three presses and the save wait for **Keep this date** (`data-lien-release-day-ask`, `data-lien-release-day-kept`).
> The answer is held for one lien and one day by `releasePaymentDayKey` and is not saved on the row.
> **v2.9219 (a saved release is corrected in place, finding 812's first half):** a saved release draws **The paper** (`data-lien-release-paper`), its payment date a value in place while `releaseCorrectable` holds, which is until the county's day is kept on the row.
> The Keep reads the row fresh, refuses a row recorded or voided since (`releaseGone`) and writes `releasePaymentDatePatch` over the row's facts as they stand.
> Once the county's day is kept the date is locked under the tag *the county’s record*.
> **v2.9222 (a saved release reads the run's hold, finding 814):** `releaseSavedHold` in `lienReleaseOfRecord.ts` answers why a saved release's print waits, a check that came back or bills that owe again with no release-anyway reason, the hold `lienReleaseRun.ts` and Payoffs' row keep.
> While it holds, the tab's **Print for notarization** and **Download PDF** are dead, the reason stands under them (`data-lien-release-saved-held`) and the saved line reads `savedHeld`.
> A recorded release is never held.
> Since v2.9423 (finding 985) the hold is one rule with its words, `releaseHeldShort` and `releaseHeldShortWords` in `lienPayoff.ts`, read by the tab, the day's run and Payoffs' row: `lienPayoffStep` answers a saved release it holds as step `money` with `savedHeld` and **Record the payment ›**, so nothing is ticked, the place's line counts the lien with the money (`lienPayoffPlaceHeadline` adds the held releases), and the Board keeps it in **Lien in place** with the chip *release held* (`RELEASE_HELD` in `lienInPlace.ts`).
> Since v2.9464 (finding 1006) the path reads the hold too: both builders in `lienTimelineDesk.ts` hand `buildLienTimeline` `releaseHeld` from `releaseHeldShort`, the **Release** stop reads *when the payment is recorded · saved <day> · held*, and the head says Payoffs' own sentence.
> The press of a held release is **Go to the release of record ›** in the job's Lien window (`lienWindowNextStep.ts`) and **Open the release of record ›** on the desk's band (`lienNextAct.ts`).
> Since v2.9471 (finding 1013) a release held on a job's other lien shows on the stop: `releasesHeldOffPath` in `lienReleaseStanding.ts` counts them, the builders hand the count as `releasesHeldElsewhere`, and the stop reads *1 saved on another lien · held* while the head still follows the path's own lien.
> **v2.9224 (a download is a copy, and a print is marked, finding 815):** the tab's **Download PDF** of a release files a sent copy with `how: 'download'` under the kind the print files, `lien_release_of_record`.
> A saved release's print or download from the tab keeps `printedForNotary` on its row through `markReleaseOut`, read fresh first, as the day's run does, so the run stops offering it to print.
> **v2.9229 (keeping one fact writes one fact, finding 819):** `keepReleaseStamp` reads the release's row fresh and builds `releaseStampPatch` on its facts as they stand, and refuses a row voided since (`releaseGone`).
> **v2.9232 (the release's line takes a scan, finding 821):** the saved copy's editor on a `release_of_record` row under *Filings on this job* draws `LienFiledScanPress` with `paper="release"`, which names the file with `lienReleaseScanName` and writes the link under `LIEN_RELEASE_SCAN_NOTE` through `saveFilingScan`, the two copy columns alone.
> **v2.9234 (blank facts are named before the save, finding 825):** `releasePaperBlanks` reads the release's drawn fields for a blank county, owner, legal description or property address, and `releasePaperBlanksWords` names them above the presses of a release still to save (`data-lien-release-blanks`), where it names and does not hold.
> **v2.9238 (a saved release takes the records' facts again, the rest of finding 812):** `releaseRecordDrift` names the county, owner, legal description or property address the records now give differently from the saved paper, and `takeRecordFacts` reads the row fresh and writes `releaseRecordFactsPatch` on a release the county has not recorded.
> A record that holds nothing never replaces a fact the paper has, and a fact the row does not keep is not counted, since the print draws it from the record already.
> **v2.9238 (the paper as last printed):** `releaseFactsPatch` keeps the nine paper facts under `fields.printedPaper` whenever it sets `printedForNotary`, for the tab, Payoffs and the run alike, and takes it off with the mark.
> `releasePaperChangedSincePrint` compares the row to it, `releaseReprintWords` says what changed and to print again, and `markReleaseOut` marks a second print when the paper changed since the first.
> **v2.9239 (the run and Payoffs read fresh too, the rest of finding 819):** `keepReleaseFacts` reads every release it is handed in one read and builds `releaseFactsPatch` on the facts the database holds, a release voided in the meantime is held with `RELEASE_RUN_WORDS.gone`, and a row's own `fields` is no longer written.
> **v2.9240 (one live release a lien, finding 817):** `recordRelease` takes one save at a time and asks the database for a live `release_of_record` row whose `fields ->> 'releasesFilingId'` is this lien before it inserts, and migration `20261203043643` holds the same rule as the partial unique index `job_lien_filings_one_live_release_idx`.
> `isOneLiveReleaseRefusal` reads the index's refusal by its name, and `loadFilings` in `LienInstrumentsModal` keeps the records it holds when a reload fails.
> **v2.9350 (a held check on Payoffs, punch list #437 piece 3):** `lienPayoffIo.ts` reads the live held checks on its jobs' bills (`readLiveHeldForJobs` in `heldCheckIo.ts`) and `heldByJobForPayoffs` in `heldCheck.ts` gives `lienPayoffStep` a job's `held`, what the check holds and its sentence.
> The money step then says where the check is (`warn`, `heldCheck`), and a check that covers all that is open takes **Record the payment ›** off, while the lien stays on that step since nothing is counted.
> A seat that may not read the holds, or a read that fails, gets none, and Payoffs reads the bills as open.
> **v2.9255 (a release's line names its lien, finding 816's first half):** a `release_of_record` row under *Filings on this job* draws `releaseLineWords` (`lienReleaseLine.ts`, `data-lien-release-line`): the lien from `releaseLineLien`, read over every filing on the job with the voided ones, then *saved December 2, 2026 · not yet recorded* or *recorded December 4, 2026 · instrument M* from `releaseOwnInstrument`.
> **v2.9260 (the refused void, the rest of finding 816):** **Void** on a filing's line goes through `pressVoid`, which asks `affidavitVoidRefusal` (`lienVoidRefusal.ts`) whether the affidavit has a live release as `releaseForAffidavit` reads it.
> A saved release opens the confirm window *Void the release first*, and **Take me there ›** lights the release's own **Void** (`filingVoidPressSelector`, `data-lien-void-coach`), then the affidavit's once that release is voided (`data-lien-void-way-back`).
> A release the county recorded opens *The county recorded this lien's release*, and **Go to the release of record ›** calls `onGoToRelease`, on which `LienInstrumentsModal` picks the paper and lands on the county's stamp, voiding nothing.
> The void of a recorded release from its own line asks first (`releaseVoidTakesWords`, `recordedReleaseVoidWindow`): **Keep the release** is the safe press and **Void the release anyway** is red.
> **v2.9190 (a door names its lien, findings 808 and 813):** `pickReleaseTarget` takes a third value, the lien the door named, read after the lien the tab holds and before the rule.
> The doors are a lien's row in Payoffs and a release's line on the day's run: each `onOpenRelease` hands the job and its `affidavitId`, `LienDeskPage` keeps it as `releaseLienId` on the window it opens, and `LienInstrumentsModal` hands it to `LienFilingTabs`.
> The tab holds the lien it stands on: an effect writes the picked lien's id into `releaseTargetId`, so a release the county has just recorded no longer hands the tab to the job's other lien.
> A door that names no lien (the Accounts Receivable chip, a deep link, the head's step) leaves the rule to pick, as before.
> **v2.8510 (one check over many bills, piece 3):** `PayoffsWindow` holds `checkKey`, and a place whose liened jobs still have an open bill hands `PlaceCard` an `onCheck`, the press *One check for this place ›*.
> [`LienPayoffCheck`](../src/components/jobs/LienPayoffCheck.tsx) then stands in for the list, with three inputs for the check, a `ChangeableValue` for what each bill gets, three totals, the sentence and the batch press.
> Its rule is [`lienPayoffCheck.ts`](../src/lib/jobs/lienPayoffCheck.ts), whose `checkBills`, `spreadCheck` and `checkPlan` are held by 14 tests.
> The write is [`lienPayoffCheckIo.ts`](../src/lib/jobs/lienPayoffCheckIo.ts), one `mark_invoice_paid` a ready line, tried once, the run going on past a failure.
> `lienPayoffIo.ts` also reads the same customers' other billed jobs and every job's open bills (`lienPayoffBills`), and `LienPayoffs` takes `onChanged`, which the page hands `refetch`.
> The pane's seven render tests are `LienPayoffCheck.render.test.tsx`.
> **v2.8525 (no release before the bank, punch list #437 piece 1):** [`checkCleared.ts`](../src/lib/jobs/checkCleared.ts) (21 tests) answers whether a check has cleared from the bank's own row: posted, and the day the bank names (`raw.estimatedDeliveryDate`) has come.
> A payment finds its deposit by `mercury_transaction_id`, else by the check's number.
> Since v2.9265 (punch list #477, call 3) a check clears once it is posted and its wait has ended, the later of seven days from `depositedYmd` and the bank's own day (`checkWaitEndsYmd`), and a check with no deposit (`no_deposit`) never clears by the calendar, unless it was paid before the sixty days the bank is read back, which reads cleared as before.
> Since v2.9267 (punch list #477, finding 810) funds are known only from a payment row: `lienPayoffStep` keeps a lien with nothing open and no payment on `money` with `noPayment: true` and the bills' door, so `lienFlowOf` bins it under *Lien in place* and no release is owed.
> `releaseMoneyGate` holds that job in red with `why: 'open'`, and the office's boxed override lifts it under the same record as money still open.
> `releaseHasNoPayment` hands the same reading to the Lien window's head as `releaseNoPayment`, where the path says to record the payment first.
> Until v2.9269 the desk's own path read `openBalance` alone.
> Since v2.9269 (punch list #479 step 9, finding 818) `lienFlowOf` hands back `holds`, what holds each job's release as Payoffs reads it (`lienReleaseHoldOf`: a check not cleared with the gate's own day, or no payment), and `LienDesk` passes the selected job's hold to `buildLienTimelineFromDesk` as `releaseHold`, so the desk's path says the wait where it said *File the release*.
> `toRelease`, `copiesToMail` and `owed` read every lien of a job, and the job's one chip a bin is the lien that asks the most of the office.
> That is a release owed, then the bank, then the county, and a copy to mail first among the released.
> The job's one chip carries `liens`, the count of its liens in that bin when over one, and `lienChipNote` writes the Board's words, like *release owed · 2 liens* (the owner's pick, 2026-12-03).
> The Book (`lienTimelineBook.ts`) and the affidavit pane build the same path with no hold, since neither reads Payoffs' facts.
> `releaseWaitNearDue` in `lienPayoffCard.ts` adds one sentence to a place's line when that wait ends within three days of the release's due day or after it (call 5).
> Since v2.9087 a check is named by `paymentCheckNumber`: the number typed by hand, else the deposit's own `checkNumber`, and never the bank's id that a payment applied from a bank row keeps in `reference_number` (`isBankReference`), in `payWayWords`, both kernels' check sentences and `lienQueuePaymentLabel`.
> The read is [`checkClearedIo.ts`](../src/lib/jobs/checkClearedIo.ts): sixty days of `checkDeposit` rows, read by `lienPayoffIo.ts` into `LienPayoffFacts.bank` and by the hook `useBankChecks` on the Release of record tab.
> `lienPayoffStep` gains the step `bank`, with no press, and `releaseMoneyGate` holds on it with `why: 'check'`, also while the bank is being asked and when its read failed.
> A reason typed there is saved as `fields.releasedBeforeClearedReason`.
> Since v2.8735 (punch list #437, call 4) `releaseMoneyGate` takes `mayReleaseAnyway` (`mayReleaseEarly` until v2.8740) and answers `anyway`: on `why: 'check'` a reason lifts the hold only for a leader, a controller or a dev (`canActBeforeCheckClears`, the one list `canConfirmFunds` reads too), and the tab draws *who can* in the press's place for anyone else.
> Since v2.9264 (punch list #477) `why: 'open'` is the office's override: `releaseMoneyGate` takes `mayOverride` (`canOverrideRelease`, the office) and `override`, the record the prompt kept, and answers `anyway: 'boxed'`, held until the record is there, with `who` for anyone outside the office.
> Since v2.9295 (finding 875) the prompt's record and the typed reason serve one release: `spendReleaseGoAhead` in `LienFilingTabs` drops both when the release is saved, when the save finds one already on the lien and when the database refuses a second, so a release voided afterwards takes the prompt again.
> The prompt is [`LienReleaseOverrideWindow.tsx`](../src/components/jobs/LienReleaseOverrideWindow.tsx) over the pure [`lienReleaseOverride.ts`](../src/lib/jobs/lienReleaseOverride.ts): three boxes, a reason and a note, **Release it anyway** dead until all are done (`releaseOverrideReady`), one line that counts what is left (`releaseOverrideLeft`), and the facts on top read off the job (`releaseOverrideRead`).
> The window writes nothing: the tab keeps the record for one lien, holds the print and the download until the save (`data-lien-release-save-first`), and `releaseSaveFields` writes it as `fields.releaseOverride` beside `releasedUnpaidReason`, which a saved release draws back with `releaseOverrideKeptLines`.
> With money open and the job's last check not cleared (`lastCheckWaits`) the gate offers no boxes: the three keep the typed reason, so `releaseNeedsBank` reads the bank with money still open too.
> Since v2.8742 the table refuses, from anyone but those three, a release that gains `releasedBeforeClearedReason` and any set, change or removal of `fields.fundsConfirmed`, through the trigger `job_lien_filings_early_on_check_guard` of migration `20261127164654`.
> Since migration `20261203044629` the same function takes `releasedUnpaidReason` from the office on a new row that carries `fields.releaseOverride` whole, and refuses it otherwise.
> The table reads no bank row and no bill, so the screen is still what knows a check has not cleared or that money is open, and the trigger holds who may write the reason for `why: 'open'` as for `why: 'check'`.
> `lienPlaceCheck` gives a place the bank's deposit for exactly what its liens' open bills come to (`LienPayoffPlace.bank`), and `payoffCheckBank` makes the check pane's press dead for a check the bank has not cleared.
> Since v2.9431 (punch list #479) the place's line sums the open amount by job as `lienPlaceCheck` does (`lienPayoffPlaceHeadline`), so a job with two liens at the place is counted once, and the count of liens is unchanged.
> No migration and no new write.
> Since v2.9092 a held gate carries `pressWhy`, the sentence the tab draws right under its three dead presses (`data-lien-release-held-why`: *Print, download and save open Dec 2, once the check clears.*, or what else they wait on), and `waitsUntilYmd`, the day a check clears when one is known.
> `releaseWaitsOnCheck` reads the same gate for the Lien window's head: `LienInstrumentsModal` reads the bank's rows when the bills read paid by a recent check (`useBankChecks`) and hands `buildLienTimelineFromWindow` `releaseWaits`, so `buildLienTimeline` draws the release stop as *paid · waits for the check to clear* on the bank's day, the next step in amber as paid with the release waiting for the check to clear on that day, and *Waiting on the bank* (`LienTimelineMove` gains `bank`), where it read *Paid — file the release of record* and *Waiting on us*.
> **v2.8632 (the payoff card, #435 piece 4):** `PayoffsWindow` hands each open place's `PlaceCard` a `PayoffCardBlock`, drawn over the liens' rows: five stops, the line for today, and a `ValueLines` of the asked day (`ChangeableValue`), the due day and the clearing day (`WorkedOutValue`).
> Since v2.8650 the clearing day is read from the liens past the money step alone, so a place whose liens all still owe has none and draws no *Check clears* line.
> Its rule is [`lienPayoffCard.ts`](../src/lib/jobs/lienPayoffCard.ts) (26 tests): `lienPayoffCard` reads a place's rows, `releaseDue` adds the ten days of § 53.152(a), and `canConfirmFunds` names the three roles of **The bank confirmed the funds ›**.
> Since v2.9463 (finding 1004) `lienPayoffCard` sums a place's open money by job, each job once, as the place's line and `lienPlaceCheck` do, so two liens on one job do not say it twice.
> The two facts live on each lien's affidavit row, `fields.releaseAskedYmd` and `fields.fundsConfirmed` ([`lienPayoffFields.ts`](../src/lib/jobs/lienPayoffFields.ts), 7 tests), written by [`lienPayoffCardIo.ts`](../src/lib/jobs/lienPayoffCardIo.ts), one update a lien, the run going on past a row that fails.
> `lienPayoffStep` takes `funds` and moves a confirmed lien from `bank` to `release`, every step carries `paid`, `check` and `recordedYmd` for the card, and `releaseMoneyGate` passes on the same confirmation once the bank has answered.
> Since v2.9484 both read the confirmation through `fundsForPayment`: it counts for the payment its `paymentId` names and no other, an older one with no payment named counts only for a payment dated on or before its day, and `fundsWrites` makes one confirmation for each payment a place's liens wait on.
> `LienPayoffs` takes `role`, `who` and `keep` from the page, and `LienPayoffCheck` takes the asked day with the check and keeps it on the liened liens after the payments.
> No migration: the pick answered on 2026-11-26 over the card's small table, and the fifth stop, *Copies sent*, has no fact to read until piece 5.
> **v2.8639 (a check that comes back knows its releases, #435 piece 6):** [`payoffReturned.ts`](../src/lib/jobs/payoffReturned.ts) (23 tests) reads every filed lien on a returned check's jobs into one of three cases, none printed, printed and recorded, for Accounts Receivable's case pane (`ArReturnCasePane`, through the hook `useReturnedCaseLiens` and the reads in [`payoffReturnedIo.ts`](../src/lib/jobs/payoffReturnedIo.ts)).
> `paymentsOnReturnedCheck` finds the payments one check was typed as in Payoffs by the deposit's own check number, since none is linked to the deposit, and *printed* is read from the copy a print files (`sent_documents`, kind `lien_release_of_record`).
> On the desk, `lienPayoffStep` sets `moneyBack` on a saved or recorded release whose last payment the bank sent back (`releaseOnReturnedCheck`): the county's press gives way to **Open the bills ›**, a recorded one reads *Released, money came back* and keeps its place in the open list, and `releaseMoneyBackWords` gives the Release of record tab the same line over the county's stamp.
> Piece 6 wrote nothing, and until v2.8662's mark the desk's flag lasted only while the payment was on the job.
> **v2.8648 (the releases ride the run, #435 piece 5):** [`LienRunReleases.tsx`](../src/components/jobs/LienRunReleases.tsx) (11 render tests) is made by `LienDeskPage`, passed through `LienDesk` as `runReleases` and drawn by `LienGetItRight` as `releases`, under *Out the door*.
> Its rule is [`lienReleaseRun.ts`](../src/lib/jobs/lienReleaseRun.ts) (14 tests): `buildLienReleaseRun` reads the Payoffs facts into four lists, `print`, `notary`, `county` and `copies`, with a held reason on a release whose bills owe again or whose check came back, and a print press worded by `batchWords`.
> The three facts live on the release row's `fields`, `printedForNotary`, `notarizedYmd` and `copiesSent` ([`lienReleaseFacts.ts`](../src/lib/jobs/lienReleaseFacts.ts), 6 tests, with `releaseRunStage`), written by [`lienReleaseRunIo.ts`](../src/lib/jobs/lienReleaseRunIo.ts) (5 tests), which also builds the one print from each release's saved paper.
> `lienPayoffStep` carries `notarizedYmd`, `copiesYmd`, `copiesOwed` and `releaseFields`, `lienPayoffCard` gives `copiesRows` and lights its fifth stop from them, and `LienPayoffs` keeps a place open until its copies are out and takes `keepRelease`.
> No migration, and the releases print as their own job: they are not a third paper in `lienRunStack.ts`.
> **v2.8662 (the returned check's mark, #435):** the case pane's liens box gains one press, worded by `countedLabel`, that keeps `fields.moneyCameBack` on each saved release it lists (`ReleaseMoneyBackMark` in `lienReleaseFacts.ts`, written by `keepReleaseFacts` through `useReturnedCaseLiens`).
> `lienPayoffStep` heeds the mark once the bank's answer is gone, setting `moneyBack` and `moneyBackMarked`, until `releaseMarkHolds` lets go: the bills read paid by a payment made on or after the day the check came back, and that payment has cleared.
> The card's line, `releaseMoneyBackWords` on the tab and the run's *Releases* card read the same flag, and no press takes a mark off.

> **v2.6777 · v2.6780 (the desk is a page, punch list #182):** `/lien-desk` ([`pages/LienDeskPage.tsx`](../src/pages/LienDeskPage.tsx), the address in [`lib/lien/lienDeskRoute.ts`](../src/lib/lien/lienDeskRoute.ts): `?tab=deadlines|notices|affidavits|retainage|timeline`, `&job=`, `&pile=`, the one-shot `&records=`).
> `LienDeskModal` takes `frame: 'page' | 'window'` — on the page no overlay, no ✕, no `useModalFullScreen` key, the page's `backDoor` before the title, `data-lien-desk-panel="page"`, a named region, and `onAddressChange` told every change of `kind`, the Notices selection and `pile` once `data` is in (the job a door named counts before the selection catches up);
> the address is the truth there (`initialKind` re-applies on change).
> The page reads the desk's data (`useLienDeskData`, full), the work months, the letterhead, the signers, the By date rows through [`lib/jobs/lienCalendarRows.ts`](../src/lib/jobs/lienCalendarRows.ts) (`useLienCalendarRows`;
> the Pipeline's `lienRunwayFor` reads the same kernel) and the firm's matters;
> it mounts the job's Lien window, Put a GC on notice and Records for an owner.
> Since v2.6780 every door is the page's address — the gavel a `Link`, the ☰ row, the ⋯ menu, the Collections header, the forecast's Send notice…, the Lien window's next-step door, the Dashboard's lines (`needsYouDoors.ts`), the lien month card (dropped in v2.8342), the Materials held line, the AR chip (`lienArChipHref`), the Development page, the Legal desk's Paper door, the search and dev doors, the push helpers (`_shared/lienApprovalPush.ts`, `_shared/lienDeskStatus.ts`) and the guides — and `JobsStagesTab` no longer mounts the desk or Records for an owner nor answers `?liendesk=` / `?ownerrecords=` (`Jobs.tsx` redirects both, `lienDeskRedirect`).
> The window frame itself leaves with PR 3.

> **v2.6655 (the courtesy clock on the lien month, punch list #235, PR 4 of four):** `courtesyStatus` gains `reminderWindow` (`courtesyReminderWindow(lienDay)` → days 1 to 5 of the lien's month from `LIEN_MONTH_RULE`;
> `CourtesyStatusInput.monthRule` overrides it): past the day-7 floor and before the window it is `waiting` with *day N · reminder goes Dec 1 to 5*, from the window's first day `due`, past the window still due until the affidavit's week.
> `courtesyMaySend` keeps the footer's press live in that wait (early by hand);
> `courtesyFooterSentence`'s waiting case names the days.
> `lienReminders.ts`: `LienReminderState` gains `scheduled` (step 1, uncounted, told from `waiting` by day ≥ 7 and a window), `LienReminders.scheduled`, `lienReminderRungWords(step, waiting, scheduled)` → *· 2 before day 7 · 3 wait for reminders week* (`LienStepRail` `reminderScheduled`), the rung rule and the brief's why name the week (the rail, these words, the rule and the brief left the code in v2.7451).
> `lienReminderSchedule.ts`'s first source line names the week;
> `lienNoticeTimeline.ts` opens the courtesy row at the later of day 7 and the window (`dayFrom` is the row's own day now).
> Guides `send-a-courtesy-notice-before-a-lien`, `read-the-reminders-ladder-on-the-lien-desk`, `send-lien-notices-from-the-lien-desk`.

> **v2.6648 (the lien month's bar, punch list #235, PR 2 of four):** [`LienMonthBar.tsx`](../src/components/jobs/LienMonthBar.tsx) above the To do view's find box (the view's grid gains a row;
> on a phone the view is one scroller since v2.7196): five zones sized by their days (`gridTemplateColumns` from `zone.days`), today marked at `todayPct`, each zone its `lienMonthZoneLine` head and sub, its `lienMonthZonePress` (*Show 12 reminders ›*) and a green progress line while `now`;
> a pressed zone (`monthZone` state in the modal) narrows the list through `lienMonthZoneHasRow` (`nextUpRowsShown` over `nextUpRowsFound`;
> the find box counts the shown rows) and the bar's line says *Showing N of M · Reminders, days 1 to 5* with **Show all**;
> rows on a phone, the zone today is in saying *today*.
> The desk's `serveDue` is its own memo now, read by To do and the month both (`lienMonth` memo over `buildLienMonth`).
> Tones are the ladders' own (reminders violet, notices blue, affidavits red;
> catch-up amber;
> the quiet zone dashed).
> Nothing sends, files or moves.

> **v2.6645 (the lien month, punch list #235, PR 1 of four):** the office's rhythm across the month — the owner's days of 2026-11-07: reminders 1 to 5, notices 6 to 9, liens 10 to 13, catch-up 14 to 15, nothing scheduled from the 16th — lives in [`lienMonthRhythm.ts`](../src/lib/jobs/lienMonthRhythm.ts) as `LIEN_MONTH_RULE` (constants, the way `lienReminderSchedule.ts` keeps 7/10/14;
> a screen to change them is the later card).
> `buildLienMonth` over the desk's book (`queue.entries`, `affidavits.entries`, `courtesyByJob`, `serveDue`) → the five zones with state, `left` / `done` / `slipped`, the jobs by name, Catch-up's copies, the quiet zone's queue for next month;
> `lienMonthZoneLine`, `lienMonthZonePress`, `lienMonthZoneHasRow` wait for PR 2's bar.
> `LienRulesModal` draws `lienMonthRuleLines()` under *Our schedule after a notice* (`lien-rules-month`).
> Nothing sends, files or moves.

> **v2.6624 (months due outrank a notice that went, punch list #248 PR 1, the owner's rule A):** `buildLienDeskQueue`'s pile order is live item → months due → sent inside thirty days → missed (it was live → sent → due → missed, so job 650 sat in Sent · 30d on 2026-11-02 with Aug + Sep due in 14 days and no draft door).
> Since v2.7441 an entry's `earliestDeadline` and `daysLeft` go by the soonest named month whose window is still open, and by the earliest closed one only when every named month is closed, so a notice that keeps a late month for the affidavit reads its open window on the chip, the sort, the Board and To do.
> `LienDeskEntry.sentItem` is the latest notice sent inside `LIEN_DESK_SENT_DAYS` on whatever pile the row sits;
> `item` is the live item, else the sent one on the Sent pile alone.
> `lienNextUp.ts` builds the courtesy / promise / letter-two rows for every entry on Sent or carrying a `sentItem`, targeting the row's own pile, before the pile switch (the `sent` case is empty), and the returned-envelope row aims at the job's pile too.
> In the modal the sent facts (`lt`, `first` — falling back to `selected.sentItem` —, `courtesy`, `courtesyFacts`, `openCourtesy`, `jobBalance`, `signoff`, `startTwo`) sit in the footer's shared scope above the state chain;
> `courtesyDoor` / `letterTwoDoor` draw on the Sent footer and, on a drafting footer with a `sentItem`, on `data-lien-desk-sent-doors` above the draft row;
> the list row off Sent reads `data-lien-desk-sent-words` and the letter-two chip.
> The Dashboard's draft count follows through the drafting piles.
> Face two, the gates on a Sent row with nothing due, is v2.6625.

> **v2.6515 (the REMINDERS strip on To do, punch list #262, Grace's ask):** a fourth rail between NOTICES and AFFIDAVITS in the same shape — 1 *Reminder due* · 2 *Reminder sent* · 3 *Letter two* · 4 *Closed* — read by [`lienReminders.ts`](../src/lib/jobs/lienReminders.ts) (`lienReminderAt` from `courtesyStatus` and `letterTwoStatus`, `buildLienReminders` per rung with the names and the uncounted notices before day 7 until v2.7451, `lienReminderLadderItems` for the card) over the `courtesyByJob` and `letterTwoByJob` the desk already holds (`reminders` memo, no read of its own, nothing written, no rule of its own).
> `lienNextUp.ts` stamps a courtesy or letter-two row with its rung (`reminder`) and `groupLienNextUp` draws those rows under *Reminders* between *Needs you now* and *Coming up* (`isLienReminderRow`);
> `lienNextUpSteps.ts` has the `reminder` ladder second in `LIEN_STEP_LADDERS`, `lienStepOfRow` puts the two actions on it, `countLienSteps` took its four counts whole from the kernel until v2.7451, `lienStepCard` wears its colour and its words, the tiles read *Due · Sent · Letter two · Closed* (*Attorney’s letter* on the rung and the tile since v2.6591, punch list #274);
> `LienDeskSteps` draws it violet (`--text-violet-700` / `--bg-violet-tint`) with the leader's *you* on step 3 and `reminderWaiting`'s grey words on step 1;
> `LienDeskNextUp` lists under a pressed rung the notices on it with no row (`lien-reminder-step-list`, each *Open* → `onOpenReminder`, which the modal answers with `actOnNextUp` on the entry's own pile, else the notice under Sent).
> The in-flight letter two's row stays on NOTICES while its job counts on REMINDERS step 3.
> The fuller version is #235, the lien month.

> **v2.6625 (the gates fold on a sent notice with nothing due, punch list #248 PR 2, the owner's rule A):** region E's gates judged a notice that had already gone — 890 read *Can't go out yet · 3 blockers* and gate 4 *No month picked* over an empty grid.
> `lienSentGatesFold` (`lienDeskGates.ts`) → `{ kind, sentOn, head, tail, months, monthsHead, line, rows }`: *Sent Oct 14 · the owner · the GC · the kind · the months the notice named*, each gate's value in plain words with no tone, the four as rows for *Details ∨* (*More details ∨* / *Fewer details ∧* since v2.7423, `LIEN_GATES_FOLD_WORDS`, read by both drawings).
> `LienDeskModal` computes `gatesFold` when `selected.pile === 'sent'`, `dueMonths` is empty and the entry's item is the sent record;
> the pane body draws `LienGatesSentFold` (`LienDeskGates.tsx`, `data-lien-gates-sent`) instead of `LienDeskGates`, the sticky strip a quiet *Sent Oct 14* chip instead of the verdict and the blocker chips, `lienPaneSections` the head *Sent Oct 14 · as the notice went* (`gates: { sentOn }`), and the stop window's *before* list is empty.
> A Sent row with months still due keeps the four gates on the next notice (rule C of the card's face two).
> Since **v2.8206** (punch list #361, Taunya's pick of 2026-11-21) a Missed row that can no longer go folds the same way: `lienClosedGatesFold` answers the same shape with `kind: 'closed'`, *Window closed Aug 15 · the owner · the GC · the kind · the months whose window closed*, and *Windows closed, the last Oct 15* with two or more months.
> `LienDeskModal` computes it when `selected.pile === 'missed'` and `lienMissedNoticeStillGoes` is false, the footer's own test, so the fold arrives with *Window closed · Nothing to sign* and a late notice that can still go keeps its four gates.
> The strip's first chip is then `closed` (*Window closed Aug 15 ›*, back to the top) and its months chip the closed months, `lienPaneSections` reads the fold's `head` and `tail` (*Window closed Aug 15 · nothing sent*) and `monthsHead` (*May, closed*), and `LienGatesSentFold` carries `data-kind`.

> **v2.6522 (a pressed step says what it shows, Grace's screenshot of eight pale rows):** a pressed rung draws every row off it at 0.3 opacity (`dimmed`, v2.4631) and nothing said the fade was a filter.
> `lienStepShowingWords(on, shown, total)` in `lienNextUpSteps.ts` → `{ head, count, clear }` (*Showing 3 · Letter two*, *4 of 15 on the list · the rest are faded, not held*, or *every row on the list is on this step*, or *none of the N … · all are faded, not held*, *Show all 15*), drawn by `LienStepShowingLine` in `LienDeskSteps.tsx` (`lien-step-showing`, `data-ladder` / `data-step`, in the ladder's own tone under the rails) while `on` is set, counting the rows `dimmed` leaves bright over the list's rows;
> its *Show all N* (`lien-step-show-all`) clears the rung as a second press on it does.
> `lienReminderRungRule(step)` → `{ when, press, who, movesOn }` and `lienReminderRungRuleWords(step)` in `lienReminders.ts` write the rung's rule as one line from `COURTESY_FROM_DAY`, `COURTESY_AGAIN_DAYS`, `LETTER_TWO_FROM_DAY` and `LETTER_TWO_BY_DAY`, so the words follow a rule when it changes, and the REMINDERS rung's list under the rail opens with it (`lien-reminder-rung-rule`).
> No rule changes, nothing is sent, no row moves.
> Guide `read-the-reminders-ladder-on-the-lien-desk`.
> Since v2.6574 the showing line, the fade and `lienReminderRungRuleWords` are gone: a pressed rung opens a step brief and sorts the list (the note below).

> **v2.6574 → v2.6611 (the step briefs, Grace's ask of 2026-11-06 that the desk guide while the user keeps final say;
> punch list #274, retired when its PRs 1a, 1b, 2 and 3 shipped;
> out of the code since v2.7451, the Board having taken the rails' place in v2.7332, so what follows is how it worked and the words are in git before that version):** a pressed rung on any rail opened a **step brief** under the rails (`LienStepBrief` in `LienDeskSteps.tsx`;
> v2.6574 on REMINDERS, v2.6577 on NOTICES, AFFIDAVITS and RETAINAGE through `lienStepBrief(on, state)` in `lienNextUpSteps.ts`, which hands the REMINDERS rail to `lienReminderBrief(step, state)` in `lienReminders.ts`) and sorts the list with `lienStepGroups(rows, on)` into *On this step* and *On other steps* (`LienNextUpGroup` `step_on` / `step_other`;
> *Every step* or a second press clears);
> the fade (`dimmed`, `data-dim`, v2.4631), `lienStepShowingWords` and `LienStepShowingLine` (v2.6522) are gone, and the REMINDERS rail's notices with no row read inside the brief as *Also on this step, with no row on the list*.
> Since v2.6594 (PR 1b) the brief is six parts in one order, written for a first-week employee — *In plain words · What to do now · Why a notice is here · If that is not right · This step ends on its own when · If nobody acts* — with `usual` / `instead` as `LienBriefMove { press, means }`, the other moves the panes' own presses with their meaning, for all sixteen rungs (*Refer to the Legal desk ›* out of the affidavit briefs).
> The schedule: `lienReminderSchedule.ts` (v2.6574: `LIEN_REMINDER_SCHEDULE` — day 0 the packet, `COURTESY_FROM_DAY`, `LETTER_TWO_FROM_DAY`, `LETTER_TWO_BY_DAY` — each with its source law · owner · counsel · ours, `LIEN_SCHEDULE_TAIL`, a four-week axis, every day read from the clock that enforces it) draws `LienReminderScheduleStrip` on the REMINDERS brief and under *Our schedule after a notice* in `LienRulesModal` (`lien-rules-schedule`, `lien-rules-schedule-sources`;
> since v2.6594 the owner's line reads *Day 7 is the owner's choice.
> One courtesy notice goes, never a second;
> after 7 days of silence the attorney’s letter leads.*).
> Since v2.6596 (PR 2) the REMINDERS brief draws the picked notice's dated **timeline** in the strip's place (the strip stays where the desk has no clock, and in § Rules): `lienNoticeTimeline.ts` (`lienNoticeTimeline(facts)` → rows in date order — mailed, the courtesy window, the attorney's letter's window, a row per payment since the notice with what is still owed, today, the affidavit's week, the law's day;
> `lienTimelineTodayWords`, `lienTimelineWhyChips`) drawn by `LienNoticeTimeline.tsx` (a red square for the law's days, a green one for a payment, a dashed bar for a window, the diamond on today's band, which carries the brief's usual press;
> *Show another* over the step's notices);
> `useLienDeskData` gains `paymentsByJob` (`jobs_ledger_payments` for every job with a sent notice, oldest first, absent in light mode) and the modal's `timelineFor(jobId)` builds the facts from the letter's clock, the courtesy's lien day and send, the affidavit entry and the queue entry's balance;
> *Why these N are here* counts each row's `lienReminderWhy`.
> Since v2.6611 (PR 3) a partial payment pauses the reminders: `courtesyStatus` gains `paying` between `affidavit_week` and `sent` (`courtesyPause` over the payments on or after day 0 that leave money owed;
> the pause ends on the promised day when one follows the payment — `list_job_promised_pay_dates` or the sent item's `fields.promise`, `CourtesyPromise` — else `COURTESY_AGAIN_DAYS` after the newest payment;
> `courtesyIsDue` and `courtesyMaySend` stay false meanwhile), `lienNextUp.ts`'s `promise` action **Record what they promised** leads the row under Reminders (amber until a promise is on record), the sent footer's door opens an inline form — the day, the amount, their words — whose *Record it ▸* writes the job's promise (`addJobPaymentPromise`, so the Stages board, the forecast and the pre-send hold read one promise) and the notice's record (`notePromiseOnNotice` in `lienDeskIo.ts`), the attorney's letter door is plain, not amber, while they pay, and the timeline reads *reminders paused until …*, the letter's window *waits* and the promise as a row of its own;
> `courtesyByJobFrom` takes the desk's `paymentsByJob` and `promisesByJob` (the AR chips' reader passes them too).
> Since v2.6591 (PR 1a) every screen reads letter two as **the attorney's letter** (`scripts/codemods/attorneys-letter-rename.mjs` over `src/**` string literals, JSX text and the guides;
> `lienLetterTwo.ts`, `letter_two` and `LETTER_TWO_*` keep their names).
> Nothing moves a legal day or sends by itself;
> the one-courtesy default and the affidavit's week (v2.6594) and the pause's two defaults (v2.6611) are each one line to change, pending the owner's and Taunya's word.

> **v2.6497 (the owner's email and phone on the property record, Taunya's report on job 663):** `customer_addresses.owner_email` / `owner_phone` beside the mailing address and `job_property_owners.owner_phone` beside the override's email (migration `20261104163131`), typed on `CustomerPropertyRecordPanel` wherever the record is edited (the property window, Edit Job's *Change the record*, Edit customer);
> `propertyDraft.ts` reads and writes them only off a row that carries the columns.
> `resolveLienProperty` gives `owner.email` / `owner.phone` from the source that names the owner, a blank on the override falling back to the record's;
> the courtesy window (`loadCourtesyRecipients`'s `ownerEmail` / `ownerPhone` from `property.owner`) and the run's owner email method read them there, and `useLienDeskData` reads the override whole so the phone rides in softly.
> The owner's text is planned by `courtesyOwnerChannels` (`lienCourtesyContact.ts`) only on a contact that already holds the number (`findContactIdForPhone` over `contact_for_channel`), never making one: the spine has no kind for a property owner.

> **v2.6376 (a sent notice keeps the job's GC, Taunya's report on job 890):** `buildLienDeskQueue` took every entry fact — `gcCustomerId`, `customerId`, `openBalance`, `hasOwner`, `propertyKind` — from the job's first `list_lien_notice_months` row, so a job the RPC no longer lists (every window closed more than a week ago, nothing billed, paid, or uncollectible) that stays on the desk through its sent item alone had no GC, and region E's gate 2 read *No GC on the job* with **Set the GC ›** while Edit Job showed one.
> The kernel now takes `jobs` (the `jobs_ledger` rows by id, `LienDeskQueueJob`) and falls back to the job row's `gc_customer_id` and `customer_id` when there is no month row;
> a month row still wins.
> `useLienDeskData` builds `jobsById` before the queue and passes it;
> `useGcOnNoticeData` passes its own.
> **v2.6380:** on the open desk the hook also reads `jobs_ledger_invoices` and `jobs_ledger_payments` for just the jobs with no month row and hands `lienBilledOpen` to the kernel as `billed_open`, so the row's money, the claim and gate 5 read the sent bills (890: $285, not $0 and *Nothing billed*).
> **v2.6384:** with no month on the job at all, gate 4 reads *No month open* and its row says every window has closed (`monthsOnJob`);
> whether a Sent row with nothing due should draw the gates at all was punch list #248 (v2.6625 folds them).

> **v2.6341 (a notice recorded after the fact starts its clocks on its mailing day, punch list #243 PR 2):** `markLienDeskItemSent(itemId, filingId, sentAt)` writes `sent_at` only when given one;
> `recordLienNoticeByHand` passes the typed day as noon in the app's calendar when it is before today (`lib/jobs/lienSentAt.ts`: `appTzNoonIso`, `sentAtForTypedDay`, `earliestSendDay`), `syncLienDeskAfterRecord` and the run pass the filing's earliest `sends[].sent_on` (an affidavit its `filed_at`), and a same-day record keeps the trigger's `now()`.
> Every reader of `sent_at` already goes through `calendarYmdInAppTzFromIso`, so letter two's clock, the courtesy's day 7, To do and region F2's Sent footer read the typed day with no change of their own.
> Since **v2.9528** (finding 1036) the Lien window's path reads the same day: `buildLienTimelineFromWindow` dates a sent month from the record's `earliestSendDay`, then its `filed_at`, then the day its row was made, where a notice recorded by hand read the day of the typing in the window and on History.

> **v2.6340 (the courtesy window makes no contact until a text goes, punch list #243 PR 1):** `loadCourtesyRecipients` reads the GC's own contact through `findCustomerContactId` (`messagesIo.ts`, a select, never `contact_for_customer`), else `customers.contact_info`;
> `lib/jobs/lienCourtesyContact.ts` plans the text (`phoneChannelKey` mirrors `contact_channel_key`);
> `sendCourtesyNotice` takes `gcCustomerId` from the modal's window context and `textDoorFor` makes the contact only for a recipient whose text goes — a refusal or a numberless contact is the text's reason, and the email still goes.

> **v2.6261 (the courtesy notice before a lien, punch list #231 PR 2):** region F2's sent footer reads *Courtesy notice: …* beside the owner's call, swaps letter two's sentence for the courtesy's while it is due, and offers **Send a courtesy notice ▸** (amber while due) beside **Send letter two ▸**.
> `courtesyByJob` comes from `lib/jobs/lienCourtesyDesk.ts` (letter two's clock, the sent item's `fields.courtesy`, the balance, the affidavit's day from the desk's entry else `filingDeadlineForMonth`, the homestead flag, the filed affidavit) over v2.6259's `lienCourtesyNotice.ts`;
> the press opens `LienCourtesyWindow.tsx` (who gets it by which channel, each held one with its reason, the greeting as the one line the office may change, the counted button from `courtesySendButton`), whose send runs through `lib/jobs/lienCourtesyIo.ts` (`send-lien-filing-email` with `email_type: 'lien_courtesy'`, then `quo-send`;
> a failure recorded as its reason) and writes the record on the sent item with `withCourtesyRecord`.
> `lienNextUp.ts` leads a sent notice's row with the `courtesy` action until one went, then letter two from day 10 with the courtesy's state in its words.
> Since v2.6383 (PR 4 of the sweep after Taunya's report on job 890) the owner's call closes the courtesy after letter two went too: `letterTwoStatus` answered `sent` or `in_flight` before it read the call, so a call recorded on the first packet left the courtesy `due`, its amber *Send a courtesy notice* row re-asking every seven days;
> `LetterTwoStatus` now carries `ownerCalledAt` whatever its state, `courtesyStatus` closes on it (*owner called Oct 28*), and while letter two is in flight or sent `courtesyFooterSentence` ends with `letterTwoWords` (*Letter two sent Oct 24 · unresponsive*) in place of the from-day-10 sentence.
> Punch list #249 closed the two loose ends this left: letter two's day 0 reads the Docsmit piece's delivery day since v2.6669 (`mailClocks`), and a Messages reply closes the courtesy since v2.6674 (`repliedAtByJob`).

> **v2.5788 / v2.5791 (the master signs on anyone's screen, punch list #150):** `otherScreen` in `LienDeskModal` (the job has a master and the viewer is not him) makes the line his: `signerName` is the master's, `LienNoticeSignLine` gets `codeSigner` and its third mode `code`, and the press hands a code to `signLienDeskItemWithCode` (`sign_lien_desk_item_with_code`, the code he set under Settings → Your account and kept salted in `user_sign_codes`;
> five wrong tries lock it fifteen minutes) or a drawing to `signLienDeskItem` as *his* drawing on this screen (`signer` the master, `onDevice` the viewer).
> The office's awaiting footer carries the same line with **Sign and approve ▸**;
> the Ready pile's confirm group and To do's *Signed with your code, as recorded* take a code signature beside a pen record (`lienFootChip.ts`, `lienNextUp.ts`), and `notify-lien-approval` `kind: 'code_used'` tells him alone.

> **v2.5781 (the run door's bar reads on the blue):** `.lienRunDoorBar` in `index.css` carries a 1 px ring in `currentColor`, white on the blue primary door in both themes;
> a box-shadow, so the bar stays 56 × 7.

> **v2.5532 (a mailing through Docsmit is kept the moment it goes):** `mailDocsmit` in `LienDeskRunModal` stamps the notices with every copy out through `onPrinted` (the stamp a print writes) and `onRecorded` re-reads the desk once anything mailed or the answer was lost;
> `docsmitPrepareDraft` (`lib/mail/runDocsmit.ts`) fills `source_ids` with the envelope's desk items so the piece names its notices from prepare;
> `runRecipientWithPiece` (`lienDeskRun.ts`) and `mailPieceForCopy` (`lienMailPieces.ts`) give a later run's copy its piece, number and `pieceMailedOn`;
> `runEnvelopes.ts` keys a mailed copy's envelope `docsmit:<piece id>` so a new copy to the same name goes on its own;
> `readMailPiecesBySource` (`lienMailPiecesIo.ts`) feeds `useLienDeskData.mailPiecesByItem` (full mode) and `useGcOnNoticeData`;
> `runPrintedItemIds` never offers a Docsmit-mailed notice back;
> `runDocsmitIo.ts` reads a refusal's body from `error.context`.
> Left: a second piece for a desk item and recipient that already went is refused nowhere on the server;
> Combine is not remembered across sittings.

> **v2.5530 (Esc closes the run window):** `lib/jobs/lienRunEscape.ts` — `runEscapeAction({ busy, overlayOpen, signing, takeBackOpen, moreOpen, hold })` → `ignore` · `wait-signing` · `close-take-back` · `close-more` · `hold` · `close`, and `runHoldSinceOpen(opened, current, extras)` → `docsmit` · `typed` · `changed` · null.
> `LienDeskRunModal` listens for keydown on window inside the modal stack (`useModalStackEntry`, topmost only, `defaultPrevented` skipped);
> the preview and the Docsmit review stand it aside explicitly;
> a signature pane counts only while on screen (its envelope still held with a leader and a viewer);
> the backdrop click takes the same hold and the same signature wait.

> **v2.8690 (Esc closes a job's Lien window):** `lib/jobs/lienWindowEscape.ts` — `lienWindowEscapeAction({ handled, topmost, busy, unsavedWords })` → `ignore` · `stay` · `close`, with `isWordField` and `fieldsHoldUnsavedWords`.
> `LienInstrumentsModal` joins the modal stack (`useModalStackEntry`) while it is drawn and listens for keydown on window, topmost only, `defaultPrevented` skipped, and never while a dialog is drawn after it on the page.
> It keeps no list of its forms: `hooks/useUnsavedWords.ts` watches the card, keeps what a typed field held when it was first touched, and holds the window while one still on the page reads otherwise.
> A save that changes the job's filings or its demand letters drops what was kept.
> Since v2.8699 a press on the backdrop asks the same fact (`lienWindowBackdropAction`), and an Escape or a backdrop press that is held draws one `role="status"` line under the window's title (`LIEN_WINDOW_HELD_WORDS`).
> The backdrop, the × and Cancel close it as before, with no hold.
> Known: a desk popover left open under the run takes the first Esc.

> **v2.7198 (the clock's own late notice, punch list #335 row 4):** `buildLienPayRunway` in `lienPayRunway.ts` has a state `late_notice`: every § 53.056 window on a sub job closed with none sent and the affidavit's day still ahead (v2.4708).
> It answered `closed` (`closedBy: 'notice'`) there, and the billed row (v2.7047) and the phone chip (v2.7184) read past it in `lienLineStep.ts`;
> that read-past is gone.
> When an earlier month's notice did go, the clock reads on to the lien's own states.
> Readers: `lienNextDate` gives `{ ymd: lienByYmd, what: 'late_notice' }`, so the job lands in the month of the affidavit's day and not in Overdue;
> a bucket counts `lateNotices` and says *N late notices* on its bar, outside *Draft the N*;
> `lienNextDateCounts` counts it with the notices;
> a GC row's sub says *N late notices* and `totals.lateNotices` counts them;
> `lienPhoneLine` reads *send the late notice by Oct 15*;
> `lienDeskShare`'s `pastWindow` no longer counts it.
> `LienDeskCalendarTab` needed no change: it keys its greyed rows on `closed`.
> Since **v2.7273** the Dashboard's closed-window line and the Pipeline money card read it too: every `LienDeskEntry` carries `affidavitDay` / `affidavitDaysLeft` (the affidavit windows' day through `buildLienDeskQueue`'s sixth argument, else the last month's `filingDeadlineForMonth`), `lienDeskMissedSummary` splits `missed` into `lateNotice` (with `by`) and `gone`, and `lienDeskNextDeadline` and `leader` carry `affidavitBy`;
> the card's `late-notice` secondary line and the `missed` line both open the Missed lens.
>
> **v2.5529 (a month in the mail whose date has passed):** `lienPayRunway.ts` lets only in-the-mail months dated today or later set the notice date;
> a passed one keeps `state: 'mailed'` (the Calendar's amber envelope and its Record the mailing door stay) while the runway reads on to the lien date, and `noticeMailed` is true only when a mailed month sets the date, so the bar's counts and the GC row's words keep v2.5522's meaning;
> the no-pay / pay / short titles add the printed-but-unrecorded sentence.
> `LienDeskCalendarTab`: `markTitle(m, j, todayYmd)` and the GC fold's words say *its date, Sep 15, has passed* instead of *by Sep 15*;
> the hover card (v2.5531) says the same.

> **v2.5482 / v2.5487 (an envelope that came back, the Docsmit plan's 6b, parts 2 and 3):** the Sent pile's head carries **Deliveries · N** when any sent notice went through the provider (`data-lien-pile-deliveries`;
> on, the pile holds only those notices, *Every sent notice* turns it off;
> `jobsWithMailPieces`), and To do takes one red row per piece `mailPiecesNeedingYou` picks (returned, notice left, refused, unknown): `mailNeedsYouRows` in `lib/mail/lienMailPieces.ts`, `lienNextUp.ts`'s `mail_needs_you` (*Open the notice*, the office's, keyed `mail:<piece id>`), opening the Notices pane on the job's Sent pile.
> v2.5487 puts the doors under the footer's Docsmit lines, office only (`LienMailPieceDoors`): *send a plain copy ›* (First Class to the same address, one press), *mail to another address ›* (a name and a one-line address split by `mailParty`, `mailPartyProblems` shown until it can go) and *handled by hand ›* (a note), through `resendDocsmitPiece` / `resolveDocsmitPiece` in `runDocsmitIo.ts` and `mail-send-docsmit`'s `resend` and `resolve`.
> A resolved piece leaves `mailPiecesNeedingYou`, so its To do and Deliveries rows clear;
> `filingMailLines` says how it was handled in muted tone and names a plain copy *(plain copy)* (`mailPieceIsPlainCopy`);
> migration `20261014130000_mail_piece_resolved.sql` adds `resend_of`, `resolved_at` and `resolved_note` to `mail_pieces`.
> The footer's cost words (v2.5480, the charge read from `/transactions` onto the piece) sit on the same lines.

> **v2.5531 (the hover cards on By date):** `LienDeskCalendarTab`'s `Track` and `GroupTrack` carry `useMarkHover` (open 120 ms into a hover or on focus, close 220 ms after the pointer leaves the mark and the card, at once on a press or on Esc, heard by a window listener in the capture phase so the desk under it stays open) and draw [`LienMarkHoverCard`](../src/components/jobs/LienMarkHoverCard.tsx) over [`lib/jobs/lienMarkCards.ts`](../src/lib/jobs/lienMarkCards.ts): `lienMarkCard` writes one mark's card (title, *Send by Oct 15 · tomorrow*, plain-words facts, the money, the door), `lienMarkClusters` / `clusterByPct` fold the point marks closer than one flag's width (`touchPct`, measured when the hover starts) into one card with a column per mark, `lienGroupFlagCards` lists the jobs behind a GC row's folded flag with the bar's door for exactly those ids, `lienGroupWordCard` is the GC's dot.
> The card keeps inside its track (a layout effect slides it left and flips it above the row when the list, `data-lien-cal-list`, has no room below) and its columns scroll sideways.
> Every mark's `title` is gone;
> its words are the `aria-label` (`role="img"` on the marks that are not buttons).
> New props down the tree: `Track` `todayYmd` + `onKinds`, `GroupHeader` → `GroupTrack` `onDraft` + `onRecord`.
> The parent's props are unchanged.

> **v2.5455 (where the post office has its envelopes):** `useLienDeskData` gains `mailPiecesByFiling` (`lib/mail/lienMailPieces.ts`;
> read loosely until the generated types carried `mail_pieces`, which the 2026-10-13 regeneration `51926e5ca` did — the `supabase as unknown as SupabaseClient` casts in `lib/mail/lienMailPiecesIo.ts` and `lib/jobs/lienDeskRunIo.ts` are a chore now, not a need;
> a failed read leaves it empty).
> The Sent row reads *sent Oct 13 · mailed through Docsmit · in transit, mailed Oct 13* in place of *tracking owed*, and the notice footer carries one line per envelope (*Through Docsmit, owner of record: delivered Oct 16, signed R SMITH · 9407 …*) from `mailPieceWords`.
> The first slice of the Docsmit plan's 6b;
> the Deliveries filter, its To do rows and their doors landed as v2.5482 and v2.5487 (the note above);
> the owner call queued on delivery follows.

> **v2.5533 (the run records what is ready;
> since v2.7477 the record takes `lienRunParts`' `record` part and `runRecordSplit` and `runRecordWords` are gone):** `LienDeskRunModal`'s `blocked` is gone.
> `runRecordSplit(shown, problems)` ([`lienDeskRun.ts`](../src/lib/jobs/lienDeskRun.ts)) sorts the run into `mailed` (records now), `held` (a notice `runNoticeProblems` marks — unsigned, owner unconfirmed, no address — waits whatever its numbers say) and `unnumbered` (v2.4119's rule, unchanged);
> `runRecordWords(split)` writes the foot's two lines and the button's label (*Record 17 · 1 held stays in the pile ▸*;
> *Nothing is ready to record* when every notice is held, the only case that disables Record).
> The record sends `split.mailed`;
> the held notices keep their rows, reasons and doors in the window as the unnumbered ones always did.
> A notice already printed is not held for its signature (`runEnvelopeHold` and `runNoticeProblems` skip `signature === null` when `printedAt` is set): its row carries an amber *In the mail unsigned · it records as it went* line (`run-unsigned-<n>`) and keeps both signing doors, which now show whenever a notice inside is unsigned, held or not.
> The rule is a `CLAUDE.md` working convention: do what is ready, never all or nothing.

> **v2.5374 (the run train on the desk):** the desk's *Send the run · N* / *Record the mailing · N* button carries a bar and the words *1 sealed · 1 ready · 1 waits on Robert* (`runDoorPill` in `lienDeskRun.ts`, from the desk's own counts and `lienChipSigned` over the Ready pile;
> `aria-hidden`, so the button's name stays).
> The run window itself is the run train's (v2.5369 the kernels, v2.5370 the journey, v2.5371 the envelope cards, v2.5373 one button at the foot with the rest under More, v2.5374 the live checklist, which left in v2.7328 for the checklist of ticks, and the lanes;
> `LienDeskRunModal`, the Glossary's *The run shown, not told*).

> **v2.5367 / v2.5368 (signed with a pen):** beside *Leader here, sign ▸* on the run's held envelope, and as a quiet link on a ready unsigned notice's footer, **He signed the paper ▸** opens `LienPenSignaturePane` (`penPane`): who signed, when, how you know (`LIEN_PEN_WITNESS_HOWS`), the signed page up to 15 MB, which notices;
> `recordLienPenSignature` (`lienDeskSignIo.ts`) writes the ten signature columns with `signer_signature_mode = 'pen'` and calls `notify-lien-approval` (`pen_recorded`).
> v2.5368: the leader's footer strip *Taunya recorded your pen signature on this notice* with **Yes, I signed it ▸** (`confirmLienPenSignature`, `signed_leader_confirmed_at`) and *Not what I signed* (`disownLienPenSignature`, the columns clear);
> his Next up gains the `pen` group and `confirm_pen` (`lienNextUp.ts`, `LienDeskNextUp`).

> **v2.4404 (supply houses on a job):** above the early return the desk calls `useLienJobSuppliers` over every job on the three lists and the Calendar (`supplierJobIds`), and keeps `supplierMarks` (`lienSupplierMark` per job, only while a house is owed).
> Each list row's words end with `LienSupplierMarkLine`;
> region E draws `LienJobSuppliersCard` under `LienDeskGates` when the job has supplier invoices (`supplierJob`);
> `LienDeskCalendarTab` takes `supplierMarks`.
> Kernel [`lienJobSuppliers.ts`](../src/lib/jobs/lienJobSuppliers.ts) (13 tests);
> the money agrees with `materials/jobAccountsFlow.ts` by test.
> The Lien window mounts the same card folded (`startFolded`).
> **v2.4407:** `LienDeskShare` takes `suppliers` and offers a second thing to send, **Jobs where a supply house is also owed** (`lienShareHouseJobs`, scope `houses`;
> the payload's optional `houses`, rendered by `_shared/lienDeskStatus.ts`), and the Calendar gains the **Houses owed** lens (`housesOnly`: the board is built from the marked rows, the axis from all of them;
> since v2.4430 it sits in the date row beside the search on a computer, before the pills on a phone).
> **v2.4411:** the card takes `word` from the office (`{ authName, onChanged: suppliers.reload }`) and each owed house's row offers **They told us…** (`WordForm` → `lienSupplierWordIo.ts` → `job_supply_house_words`);
> the house's own day (`lienSupplierHouseNotice`, kind `said`) and balance show over the estimate.
> **v2.4725 (the houses in the owner's letter):** `supplierParagraph` (`lienSupplierLetterParagraphFor` over `supplierJob`, the property's kind and the letter's claim figure) fills the letters' new `{{supply_houses}}` last paragraph through `coverBlocks`;
> the envelope line draws a second tick (`data-lien-desk-houses-tick`, `housesInLetter`, written to the draft only as `housesInLetter: false`) and the amber counsel line (`data-lien-desk-houses-counsel`);
> `buildLienDeskRun` takes `{ suppliers }` and builds the same paragraph per notice, as does Put a GC on notice (its preview entries carry `supplyHouses`).
> **v2.4729 (a conditional release in the envelope):** `releaseId` / `releaseIdRef` (the draft's `releaseId`), `useNoticeReleases(releaseIds)` over every item's draft, `noticeRelease` → `releaseHtml` drawn as its own page after the cover (`data-lien-desk-release`;
> `pageTotal` and `noticePageNumber` count it), the third tick `data-lien-desk-release-tick` → `toggleRelease` (`createNoticeReleaseDraft` from `releaseDraftInput()` — the claim, the pay page's bills, the months — then `ensureDraft`, which also `refreshNoticeReleaseDraft`s on every save;
> untick → `voidNoticeReleaseDraft`), the letter's `{{conditional_release}}`, and `buildLienDeskRun(…, { releases })`;
> the run's `RunNotice.release` prints the page behind the owner's letter and behind the GC's form and `recordLienDeskRun` issues it (`issueNoticeRelease`, failures in `result.releaseFailed`).
> Kernel [`lienNoticeRelease.ts`](../src/lib/jobs/lienNoticeRelease.ts) (6 tests), IO [`lienNoticeReleaseIo.ts`](../src/lib/jobs/lienNoticeReleaseIo.ts).

> **v2.4826 (the § Rules window redrawn):** `LienRulesDoor` takes `job` (`lienRulesJobFrom` over `selected` — the label, the kind, sub or direct, the last work month, `earliestDeadline`, the § 53.052 date) and `todayYmd`;
> `LienRulesModal` reads the rendered guide once through [`lienRulesFold.ts`](../src/lib/jobs/lienRulesFold.ts) (each `h3` a fold button with its cite as a tag, `data-folded` on its members, the lead and the *Counsel has not read this.* line kept out, the page's own sections folded away), draws a rail of the groups and rules (a chip row on a phone, the current rule lit on scroll), names the job with its two dates in a strip and rebuilds the clock rule's table around its work month ([`lienRulesDates.ts`](../src/lib/jobs/lienRulesDates.ts)).
> The guide's headings are the questions they answer;
> `LIEN_RULE_CITES` names them.
> **v2.4829:** the Lien window's two doors pass their job too (`rulesJob` in `LienInstrumentsModal`: the clock's month, or the day set by hand, `clock.noticeDeadline`).

> **v2.4355 (the title bar on one line):** region A's spacing moved from inline margins to the `lienDeskTitleBar` column gap (`index.css`), the tab buttons to `lienDeskKindTab`, and Share's word to a `lienDeskShareWord` span.
> A viewport from 641 to 1,131 px, and to 1,279 since v2.7874, closes the gap, narrows the tabs and hides the word, so a desk narrower than 1,100 px keeps one title line.
> Since v2.6569 (Grace's screenshot at 1,167, three rows with three alignments) the bar is two steady rows on a computer whose title line has no room for the tools, since v2.7213 (the owner's screenshot at 1,846, two lines 57% and 75% empty) one line in one with room for all five, with a second only on By paper for the paper tabs, the piles and the GC door, and since v2.7277 (the owner's screenshot at about 1,290) the four presses end a line with room for them alone and the door slides under them at the right end of the second line: `lienDeskTitleBarLayout` in [`lienDeskTitleBar.ts`](../src/lib/jobs/lienDeskTitleBar.ts) says where the tools sit, whether the bar breaks and whether the right span is drawn (never empty, or its column gap pushes the tools off the edge), from `lienDeskTitleLineFit` over the line the bar drew (the v2.7277 note above;
> from v2.7213 to v2.7277 it was a 1,540 px viewport rule, the longest title line the desk can draw, 1,528.6 px rounded up — `LIEN_DESK_TITLE_LINE_PARTS`, the run at 463 px, the four views at 290 since v2.7219, 1,500 before).
> The tools — § Rules, ☎, ? and Share, and until v2.7780 the owner-records door before them — are `headerTools`, under More on a phone, in a `data-lien-desk-tools` span pushed right on the title line when they fit there (the door among them only when all five do), and inside the second line's right span otherwise, which runs into the bar's right padding (`marginRight: calc(1.25rem − 6.2rem)`) so the tools end under ×;
> a `rowGap` of 0.45rem separates the rows and the legend card opens under the tool row.
> The run pill reads *7 sealed* once: `runDoorTail(count, words)` in `lienDeskRun.ts` drops the count when the words are only *N sealed*.
> No container query: one on the bar would trap the phone's fixed Share sheet.

> **v2.4535 (the door on the other tabs):** the number button is shared — [`LienJobNumber.tsx`](../src/components/jobs/LienJobNumber.tsx) (`LienJobNumber`, and `LienJobHeading` over `splitLienJobLabel` in `lib/jobs/lienJobLabel.ts`).
> A Timeline row's number opens the job (`LienDeskTimelineTab` `onOpenJob`;
> the row is a `div` that takes the click for its pane, the name its keyboard button), and the Notices, Affidavits and Retainage panes draw their heading as the number button beside the name.
> The left lists are untouched: a click there selects.
> **v2.4676 (the last day of work set by hand):** `jobs_ledger.lien_last_work_on` (+ `_note`, `_set_at`, `_set_by`;
> migration `20261006120000_lien_last_work_day`) beside the contract-end day;
> the four lien readers take its month (`month_source = 'hand'`: it replaces the creation fallback and extends the sessions' months), and since v2.4830 so does the Pipeline's runway (`buildLienPayRunway` `handLastWorkYmd` → `datedByHand`, fed by `lienRunwayFor` from the board's `jobs_ledger.lien_last_work_on`), which the By date view, the Billed row and the lien watch nudge draw from — before it, a day set by hand left this view on the creation month.
> Since v2.4970 the runway's balance is `lienBilledOpen(job, invoices, payments)` (`lib/jobs/lienBilledOpen.ts`, the client twin of `lien_billed_open()`), as are `useLienWatchNudge`'s and the GC run's rows (`gcNoticeRowsWithBilledOpen`);
> a billed job whose sent bills are paid off leaves the By date list while the desk keeps it under *Nothing billed*.
> `LienLastWorkDayLine` (kernel `lib/jobs/lienLastWorkDay.ts`: where the day comes from, the words, what a typed day may be — never before the last approved session — and the patch) is the first row of the Months card (`LienDeskMonths` `lastWork`, `flat` since v2.7989, a box above the card until then) and sits in Edit Job's lien row;
> the timeline's LAST WORK node reads *last day set by hand* (`lastMonthByHand`).
> Since v2.8481 the Legal desk's packet and the firm's page read the hand day first too, with its reason (`legalLastWorkBasis` in `lib/legal/legalLienPaper.ts`, punch list #335), and `legal-portal` sends the day and the reason on each referred job.
> The desk's clock-column read falls back to the four old columns until the migration lands.
> **v2.4717 (what moves first):** before a typed day is saved, `LienLastWorkDayLine` opens `LienLastWorkDayConfirm` — how far the day moves from the clock hours, the dates the law hangs on it (the months the notice names, the § 53.056 window of the last month, the § 53.052 affidavit, the § 53.158 suit) with today beside the new day and the changed rows lit, the reason asked there;
> kernel [`lienLastWorkDayPreview.ts`](../src/lib/jobs/lienLastWorkDayPreview.ts) (`refused` / `look` / `fine`, pure).
> Nothing is written in the window;
> the write is `useLienLastWorkDayWrite`, on the window's *Set the day* (`LienLastWorkDayWindow` since v2.7684, which holds the window and its write for the line's value and for the timeline's press).
> **v2.7684 (the press under LAST WORK):** `LienTimelineStrip` draws its last-day door (`onChangeLastWork`) on its own line under the LAST WORK stop, *change ›* or *set the day ›* over a stand-in month (`lienLastWorkDoorWords`, `lienLastWorkStepIsStandIn`).
> `LienDeskNoticePane` and `LienDeskAffidavitPane` hand the door when `lienLastWorkDoorOffered` holds (the lien office, on a job the pane holds) and open `LienLastWorkDayWindow` in place, on `lienLastWorkOpeningDay`.
> A save re-reads through `onCalendarChanged('last_work')`, which the affidavit pane takes as `onLastWorkChanged`.
> Since v2.9392 (finding 903) a day set by hand keeps its line when that window closes with nothing saved (`lienLastWorkLineFolds` in `lienLastWorkDoor.ts`), so the press that takes the day off is reached from the Lien window, and a day from clock hours, a bill or the job's creation folds its line as before.
> Since v2.9468 (finding 1009) the Lien window draws the line by `lienLastWorkLineStands`: while a press opened it, and whenever the day is set by hand and the reader may change it, so the press that takes a hand day off is there after a save and on every reopening.
> **v2.7711 (the month LAST WORK names):** `lienDeskDatingMonth` in [`lienTimelineDesk.ts`](../src/lib/jobs/lienTimelineDesk.ts) picks the month the desk's strip dates a job from, which its affidavit's last day and its year to sue count from.
> A day set by hand dates the job, from the reader's `hand` row or from the job's own column.
> A job with no hand day and no approved hours is dated from its stand-in (`lienStandInMonth`, the months' line's rule) when the pane hands the job as `job`, and without it from the last month the reader returns.
> A month only a past notice names stays a notice stop and dates nothing on such a job.
> A job with clock hours keeps a worked month the reader no longer returns.
> The two panes hand `job`.
> The By job book and the firm's grid hand none, since their job read (`LIEN_BOOK_JOB_COLUMNS`) carries no bills.
> **v2.9195 (saved is not released, finding 809):** [`lienReleaseStanding.ts`](../src/lib/jobs/lienReleaseStanding.ts) (7 tests) is the one reading of where a job's release stands: `none`, `saved` (the row is made, the county has not recorded it) or `recorded` (the row's `filed_at` is kept).
> `jobReleaseStanding` stands a job on its newest filed lien whose release the county has not recorded, so on a job with two liens one release does not make the job read released.
> Both timeline builders in `lienTimelineDesk.ts` hand `buildLienTimeline` the county's day as `releasedAt` and a saved release's day as `releaseSavedAt`, the Accounts Receivable chip (`lienArChip.ts`) reads the same standing, and the three stop windows word their line with `releaseStopWords`.
> A saved release keeps the suit stop counting, its Next line is Payoffs' own sentence, and the path's press reads **Record the county’s stamp ›**.
> **v2.9213 (the other readers, finding 831):** `isRecordedRelease` in [`lienDeadlines.ts`](../src/lib/jobs/lienDeadlines.ts) is the one test for a release row the county has recorded, its `filed_at` kept.
> The suit watch (`assessLienWatch`), the billed clocks (`useBilledLienClocks.ts`) and the Legal packet's lien clock (`legalPacket.ts`) read it, so a release saved with no county day leaves the lien on the watch and on its runway.
> Since v2.9412 (finding 976) the billed clocks match each release to its own lien through `releaseForAffidavit` ([`billedLienFilingFacts.ts`](../src/lib/jobs/billedLienFilingFacts.ts)): the row stands on the earliest lien whose release the county has not recorded, and the job reads released only when every lien is, so one recorded release no longer takes a job's other lien off its Billed row.
> **v2.8554 (the path reads the notices on record, punch list #415):** `lienTimelineMonthsWithNoticeRecords` in the same file adds every month a live § 53.056 record names to the path's months as sent, on the day its packet left.
> Until then a notice recorded by hand on a job with no live desk paper dropped off the path once the reader stopped returning its month, and the § 53.056 stop read *no work month yet*.
> `lienDeskDatingMonth` still reads the desk's own months, so a month only a record names dates nothing, and `lienTimelineBook.ts` reads its rows' months the same way.
> **v2.7741 (the reason comes with the day):** the desk's job read (`LIEN_DESK_JOB_COLUMNS` in `useLienDeskData.ts`) names `lien_last_work_note`, `lien_last_work_set_at` and `lien_last_work_set_by` beside the day, as the Lien window's job carries them.
> On the desk `LienLastWorkDayLine` then draws the reason and the day it was set, and `LienLastWorkDayWindow` opens from the press on the stored reason.
> `useGcOnNoticeData` builds its job read on the same list.
> **v2.8222 (values in place, punch list #399, the first screen):** `LienLastWorkDayLine` draws one fact a line (`ValueLines`): the day, *Why* and *Later hours*, with the day, who set it and when, and the later hours' last day bold apart from the words.
> `LienTimelineStrip` draws every day it prints the same way through its `Days` piece: each stop's date (`DateLine`, where a word in front of a date such as *filed* or *reply by* is a quiet word), the days inside a stop's two small lines, the verdict band's sentence, the fold's tray and the calendar's captions.
> Since v2.8270 a calendar caption and today's label each sit in a row that spans the column, after a lead as wide as the bar's start that gives way first, so neither runs past a narrow strip and a caption is cut only when it is wider than the whole column.
> [`lienDayValues.ts`](../src/lib/jobs/lienDayValues.ts) marks the days inside the sentence its kernel already wrote (`lienDayValues` for a day, a work month and a count of days, `lienLastWorkSourceValues`, `lienHoursAfterHandDayValues`), so no kernel's words or dates changed and a tooltip still reads them plain.
> Every one of these values is worked out and takes no press, except the last day of work itself.
> Since v2.8258 (the owner's yes of 2026-11-21) the last day of work is a `ChangeableValue` on the line, with no *Change* link and no editor box.
> A day from clock hours, a bill or the job's creation wears the default look: bold, its source chip as the default's word (`fromDefault` takes a drawn word since then), and **Set by hand** beside it.
> A day set by hand is underlined, and its open field offers the way back, which clears the four columns with no window.
> Since v2.8270 that press names where the day goes (`lienLastWorkBackTo`): clock hours, the bill's day, the job's creation day, or *the day the app works out* where the caller holds no bills, as Edit Job's row does not.
> The open field takes the row since then (`.lienLastWorkDay` in `index.css`), so the line under it reads at the row's width and not the date box's.
> **Keep** writes nothing: it opens `LienLastWorkDayWindow` on the day typed, because the day moves every lien deadline, and the window's *Set the day* is still the one write.
> The field opens on `lienLastWorkOpeningDay`, so a stand-in opens empty, and it holds a day after today.
> With `startEditing` (the Lien window's press under LAST WORK) the line opens that window at once with the day to pick inside, and `onCancel` folds the line away when the window closes with nothing saved.
> **v2.8852, v2.8858 and v2.8870 (values in place, punch list #399, the third, fourth and fifth screens):** `LienDeskNoticePane` draws every day, count, name and amount it prints as a `WorkedOutValue`, plain bold with no press, and *What you're deciding* is one fact a line (`ValueLines`), *Open with <GC>*, *Their word*, *Months* and *If you hold*, where it was four cells in two columns.
> [`lienNoticePaneValues.ts`](../src/lib/jobs/lienNoticePaneValues.ts) rewrites no sentence, as `lienDayValues.ts` rewrites none: `lienNoticeValues` marks every amount, every count with the thing it counts and every day inside the words a lien kernel already wrote, `correctionSetValues` marks who set a claim by hand and when, `wordingLineValues` how many typed values changed and who typed them, `propertyKindLineValues` the kind and the county, and `sharedWithValues` each job that shares the property record.
> A value inside a line whose colour is the message keeps that colour, a correction's amber or red, a hold's red, a promise's green, through the class `lienNoticeTone` in `src/index.css`.
> Since v2.8858 `LienDeskAffidavitPane` draws its own values the same way: the GC in the job's heading, the window's month and the claim before it can be generated, the owner's answers as the one sentence `ownerCallWords` writes with its days and its amount marked, each claimed month with its hours and the day its window closes, a claim set by hand, and the line above the buttons in every pile.
> Since v2.8870 [`lienGateRow.ts`](../src/lib/jobs/lienGateRow.ts) hands back `factValues` beside `fact`, built from the same pieces so the two cannot part, with the owner, the county, the legal description, the GC and its address each marked by its kind and the notice row's day marked by `lienDayValues`, and the pane draws the row's fact with `ValueSentence`.
> Nothing on either pane is changed in a new way, so no value is underlined: *Change ›* on the owner, *Change the GC ›*, the two presses under the claim and the payment bond's *Change ›* still open Edit Job, the property kind keeps its switch, and every gate row is still the press that opens its record (v2.7313).
> Not drawn as values, since another file draws them: the strip's chips, the page labels, the envelope card, the months grid, the claim box, the timeline, the months-by-hand editor and the paper.
> Calls nobody has made, with nothing built on them: the retainage under the claim changed where it sits, as the retainage pane changes it since v2.8299, the owner's answers as one fact a line, and a gate's fact changed in place.
> `LienDesk.render.test.tsx` holds both panes' values, and `lienNoticePaneValues.test.ts` (10) and `lienGateRow.test.ts` (7) hold that `plainSentence` of each answer is the kernel's own sentence.
> **v2.8299 (values in place, punch list #399, the second screen):** `LienDeskRetainagePane` draws its gates section one fact a line (`ValueLines`), each gate's own words on the left and its value on the right, with the day the notice is due, the retainage the notice claims, what is still unpaid and the payment bond on lines of their own.
> The three facts a person types are changed where they sit, each a `ChangeableValue` for the lien office (`isLienOffice`) and plain bold for anyone else: the day our contract ended with how it ended, the retainage the GC holds, and the payment bond.
> *Change ›* and *Set on the job ›* are gone from the pane, and *Property record ›* stays, because a missing owner is another record's fact.
> [`lienRetainageFacts.ts`](../src/lib/jobs/lienRetainageFacts.ts) holds the choices, the words each value reads as, the line under an open field, the window that asks first and the patch each one writes, and [`lienRetainageFactsIo.ts`](../src/lib/jobs/lienRetainageFactsIo.ts) is the one write, straight to the job as Edit Job's row writes it.
> A change to the day asks first, because it moves the § 53.057 deadline: **Keep** opens the confirm window, which names the day the notice is then due and the day it was due, and its press is the write (`lienContractEndedAsk`).
> *Still open* on an ended contract asks first too, because the clock stops (`lienContractStillOpenAsk`), and another way of ending, the retainage and the bond are saved on **Keep**.
> A contract still open starts its clock on the line in two steps, the way and then the day: the way is held unsaved in the pane (`startHow`), the day's field opens beside it (`startOpen` on the shared piece), and nothing is written until the window's *Start the clock*.
> The Clock not started footer's *Set the day our contract ended* opens that field on the line, where it opened Edit Job.
> What was just kept is shown until the desk reads the job again (`kept` in the pane, dropped when the job's facts change under it), so the old value never comes back for a moment after Keep, and the due day in that gap is `retainageDeadlineFor`'s, the day the window named.
> A figure read from a pay application is `locked` with the tag *pay application*, since the AIA window is where it changes, and a figure may be set to 0 on the pane but not emptied, which would take the job off the list.
> The chip, the window line, the source line and the footers draw their days through `retainageDeadlineValues` and `lienDayValues`, so the kernels' words are untouched.
> A role that cannot set the day reads it bold with no press.
> The mini row, the fold's counts, money and percents are as they were.
> **v2.4632 (the chip as a door to the paper):** `LienDeskNextUp` draws the Notice / Affidavit chip as a `lienPaperDoor` button when the desk passes `onOpenPaper` (`gapsFor` puts a red count or a tick on it);
> since v2.9394 (finding 904) only a kind with a paper is a door, `notice` and `affidavit` by `lienRowHasPaper` (`lienPhoneJobScreen.ts`), which the chip and the paper window's rows both read, so a *Lien in place* chip and a *Release of a lien* chip are plain tags;
> the desk builds `paperEntries` on open — for each row with a job, the notice (`buildLienNoticeFieldsForJob`, the stored draft's fields when there is one, `buildLienNoticeBlocks`) or the affidavit (`buildLienAffidavitFieldsForJob`, `buildLienAffidavitBlocks`) with every statutory blank replaced by a token (`withGapTokens`) that `paintGaps` turns into the numbered red `.lienPaperGap` mark after `filingDocHtml`;
> the gaps themselves come from `lienPaperGaps` (`lib/jobs/lienPaperGaps.ts`) over the resolved property, the owner, the GC, the signer, the issuer's address and, for an affidavit, the entry's gates.
> `LienPaperPreviewOverlay` (z 795) draws the banner, the paper with a notice's envelope line above it (the owner gap lands there, since the form does not name the owner), and the rail of gaps with the row's own button when its rung is the fix;
> arrows walk `paperRows`, Esc closes it alone.
> **v2.4631 (the steps):** `LienDeskNextUp` drew a rail per kind of paper above the rows until the Board took its place in v2.7332 (`LienStepRail` in `LienDeskSteps.tsx`, counts from `countLienSteps` in `lib/jobs/lienNextUpSteps.ts`, both out of the code in v2.7451;
> the notice ladder's fourth rung is the desk's `counts.ready`, pressed it opens the run), four dots and a fraction per row (`LienStepMark`, `lienStepOfRow`;
> on a phone since v2.4881 four named tiles, `LienStepRow` over `lienStepTiles` / `LIEN_STEP_SHORT`, the lit one naming whose it is), and a card on the dots (`LienStepCardView`, `lienStepCard` over `stepFactsFor` — owner, months, draft and approval days, missing affidavit gates, the run count — beside the dots on a computer, a sheet on a phone).
> Since v2.9125 (finding 742) the card beside a row is words only: [`lienStepCardPlace.ts`](../src/lib/jobs/lienStepCardPlace.ts) `lienStepCardTakesPresses` is false beside a row, so the card draws with `pointer-events: none` and without the row's press (`lien-step-card-act`), which a phone's sheet keeps.
> A pressed rung dims every row not on it (`data-dim`), session-only.
> **v2.4628:** every door is text, not a chip — `.lienJobDoor` (was `.lienCalJobNo`) underlines on hover and focus;
> a pane's heading is one button of the whole line;
> the To do row's number and name are the same door (`LienDeskNextUp` `onOpenJob`, `lien-next-up-job-<id>`), a GC's run row stays plain.
> The Pipeline's mount passes `onEditJobSaved` and `onClosed` (new on `OpenJobDetailOptions`), both `refetchLienDesk`, so the desk re-reads after a save and when the window closes.
> **v2.4724 (the record from Edit Job and the affidavit gates):** the affidavit pane's red owner / legal gate opens `LienPaperPropertyWindow` over the desk for office roles (`LienDeskAffidavitPane` `onFixProperty` → `paneFix`), and Edit Job's Property record row opens it too (`loadAddressId`, since the form's candidates are slim);
> the panel's `pasteFirst` opens the CAD paste box when the roll has no parcel.
> **v2.4719 (fix it from the paper, Taunya's ask):** with `onFix` (office roles) the overlay's rail turns each blank into a door by `lienPaperFixWindow` — the property blanks open `LienPaperPropertyWindow` (z 805: Edit customer's `CustomerPropertyRecordPanel` over the linked `customer_addresses` row, the pressed field focused, the parcel lookup on open when never looked up, the shared-record count;
> no linked row → the job address inserted on the customer, else the GC, and `jobs_ledger.customer_address_id` linked), the GC opens `LienPaperGcWindow` (the desk's GCs, then a customers search;
> the job's customer disabled;
> writes `gc_customer_id`).
> The overlay is `paused` while one is open;
> on save the desk keeps the blanks the row had (`paperFilledFrom`, accumulated by key), calls `onChanged`, keeps the paper on the row by key, and `lienPaperFilledSince` names what filled — green *Just filled* cards and `withFreshMarks` → `.lienPaperFresh` on the paper.
> The affidavit's kind of work is the trade (`lienTradeWords`), never the job name — the desk's draft since v2.4719, and the job window's tab (its affidavit's ¶4 and its notice's type of labor, read from the full job's `serviceType`) since v2.6118
>
> **v2.4531 (the job number is a door):** a Calendar row's number is its own button (`JobNumber` in `LienDeskCalendarTab.tsx`, `onOpenJobWindow`) that opens the job — `LienDeskModal`'s `onOpenJob` → `jobDetailModal.openJobDetail` in `JobsStagesTab` — over the desk (the Job window is z 1010, the desk 780).
> The rest of the cell still opens the Lien window: the cell's `div` takes the click, the name is its keyboard button, and the number stops the click from reaching it.
> Desktop axis and phone list alike.
>
> **v2.4544 (records for an owner):** the title bar's *An owner asked for records ›* (`onOpenOwnerRecords`;
> since v2.4740 the `ownerRecordsDoor` const, on the title line before § Rules on a computer (`ownerRecordsUp`;
> on every view since v2.4786, By paper included, until v2.7311 made it the right end of the second line on every view), on a phone at the right end of the second line in the `data-lien-desk-right` span with *Put a GC on notice…*, where v2.4629 put it on every view) opens `LienOwnerRecordsModal`, mounted in `JobsStagesTab` beside the desk (z 800, the desk stays open behind it).
> Since v2.4702 a second door, `?ownerrecords=<job id>` (`ownerRecordsHref`;
> the Dashboard's *signed for the records* line), opens the desk and the window together, landing on the property that holds the job (`initialJobId` → `ownerRecordsRowForJob`, once per opening;
> a job no row holds leaves the picker).
> Kernels: `ownerRecords.ts` (the packet, the numbers check, the four steps, what blocks a send), `ownerRecordsDocs.ts` (the cover note, the statement, the acknowledgment — wording approved by counsel, v2.4627), `ownerRecordsDesk.ts` (the properties and each job's notice claim, from `LienDeskData`);
> IO `ownerRecordsIo.ts` over `jobs_ledger` / `jobs_ledger_invoices` / `jobs_ledger_payments` and the new `lien_owner_record_requests`.
> Since v2.4554 its two prints and *Record it as sent* each file the page as it went (`printAndFile`, `fileSentCopy` — [`SENT_COPIES.md`](./SENT_COPIES.md)), and a recorded time carries its year.
> Since v2.4619 *Download as PDF* draws the same cover note and statement with jsPDF (`ownerRecordsPdf.ts`: `ownerPacketPdfModel` is the pure half, `ownerPacketPdfBlob` draws it) and saves the file through `saveBlobAs` (`storageSave.ts`);
> a download counts as a send, as a print does.
> Glossary: *Records for an owner*.
>
> **v2.4541 (undo an approved run):** *Approve all N and send the run* in `GcOnNoticeModal` keeps a receipt of what the click changed (`GcRunReceipt`, `lib/jobs/gcNoticeRunUndo.ts`): the desk items, the standing rule it moved, the payment-terms columns as they were, the owner-share rows it turned on (`ownerShareTurnedOn`), the Legal desk matter it saved.
> `LienDeskRunModal` takes `undo` and draws a strip under its title;
> `undoRun` confirms with `gcRunUndoMessage`, then `undoLienDeskApprovals` (approved / awaiting → drafted, printed stamp cleared, `pulled_back_*` stamped), the rule and the terms put back, `unshareBillsTurnedOn`.
> A Legal desk matter is not removed.
> The receipt lives in the window's state: gone when the window closes or the run is recorded.
>
> **v2.4526 (an overdue job with its property):** `placeOverdueWithProperty` in `lib/jobs/lienCalendarBuckets.ts` runs at the end of `buildLienCalendarBoard`.
> An Overdue job whose property (`lienSameProperty`: the linked record, the typed address, or one address cut short of the other) has a job with a date still ahead is listed under that job's group in the bucket of the property's earliest date — `group.byProperty`, drawn through `lienGroupRows` as a heading per property, its jobs, then the overdue ones greyed (`closedHere`).
> Counts and money do not move: Overdue's `jobs` / `total`, a group's `jobs` / `total` / word and *Draft the N* are as before;
> Overdue's `groups` lists the rest, its bar says how many are away, and `whole` is what the tab draws when the Overdue pill is picked on its own.
> Since v2.6849 a property's label row carries `lienPropertyTally` (its jobs with a date ahead, its closed ones and their sum, null when none closed), drawn at the heading's right end, and a lien-gone row has **Worked later? ›**, which calls `onOpenLastWork`.
>
> **v2.4340 (the Calendar refresh):** `LienDeskCalendarTab` only;
> the parent's props are unchanged.
> The to-do (`TodoStrip`, `lienCalendarTodo`), the density strip (`DensityStrip`, `lienCalendarDensity`) and the summary line are gone.
> `lib/jobs/lienCalendarBuckets.ts` puts each job once, at its next date (the notice it owes, else its lien date), into Overdue, This month, Next month or Later (`buildLienCalendarBoard`, `lienNextDate`, `lienNextDateCounts`, `lienPhoneLine`).
> The tab draws the pills (`pick`), the date row (the search, each 15th's count, today — a fixed row above the list since v2.4766, not a sticky row inside it), the bucket bars sticky at the top of the list, each sliding over the one before it (`folded` holds both the buckets and `bucket/group` keys;
> a bar's `draft` calls `onDraft` only for notices inside `LIEN_DESK_LEAD_DAYS`), and `KeyStrip` as one line at the bottom, whose draft door is the first bucket's `draft`.

> **v2.4731 (the phone button is the words;
> the find box is the search):** `LienCallerDoor` is a button only (`aria-label="An owner is calling"`, 26 lines) that opens `LienCallScriptModal` (`callScriptOpen`) over the desk: the letter in the caller's hand from `callFactsFor(jobId)` (the job's first sent notice through `letterTwoByJob`, else its newest sent item, else the selected draft;
> with nothing out, `genericCallFacts` and *Find the job ›*, which focuses the find box), counsel's opening line and the six openings (kernel [`lienCallScript.ts`](../src/lib/jobs/lienCallScript.ts) over the call sheet's `CALL_OPENINGS` / `callJump` / `callCard`), **Record the call ›** → `setCallerJobId` → `LienOwnerCallDialog`, and **Take a practice call ›** (`practiceCallOpen`, `practiceCallFacts`, no item, no `noteOwnerCall`).
> The v2.4249 search inside the door (`deskJobs`, *Letters out now*, the *Try* words) is gone: the list's find box (v2.4721, region B) narrows the piles, and `alsoSent` (`findOnDesk(find, sentIndex).sent`, `sentIndex` = [`lienCallerMatch.ts`](../src/lib/jobs/lienCallerMatch.ts) `callerIndex`, less the jobs the list already shows) draws **Also sent · every notice out** after the piles, each row opening the call sheet.
> v2.4741 removed what only the old search read: `deskJobs` / `DeskJobRef`, the unsent and GC hits, `lettersOutNow` and `callerTryWords`.

> **v2.4311 (Share where the liens stand):** region A's title line ends with **Share** (`shareOpen`, reset when the desk closes;
> desktop: a labelled button at the end of the line, the title bar's right padding 6.2rem so no line runs under the full-screen toggle (§ Rules did at 768 px);
> phone: a 40 px icon beside ×, the title alone on its line with its right end kept clear;
> the card's column is `minmax(0, 1fr)` and the tab row scrolls sideways, so the title bar no longer runs past a 375 px screen) → [`LienDeskShare`](../src/components/jobs/LienDeskShare.tsx) → [`LienDeskSharePanel`](../src/components/jobs/LienDeskSharePanel.tsx) (popover / bottom sheet: What to send, the message, Send… via `runJobShare`, Copy, counsel's link) and [`LienDeskEmailSheet`](../src/components/jobs/LienDeskEmailSheet.tsx) (→ `send-lien-desk-summary`).
> Kernels: [`lienDeskShare.ts`](../src/lib/jobs/lienDeskShare.ts) (`buildLienStatusPayload`, `lienShareScopeOptions`: the notice piles before mailing, affidavits to file, retainage to send, and from `calendarRows` the kinds unset and the windows gone;
> an affidavit carries one need for each closed gate, `NEED_BY_GATE` keyed by every `LienAffidavitGateKey` since v2.7138, and counts as ready to file only with none) and [`_shared/lienDeskStatus.ts`](../supabase/functions/_shared/lienDeskStatus.ts) (text, subject, email, `parseLienStatusPayload`, and `lienStatusPayloadToPost`, the shape `sendLienStatusEmail` posts so a function not yet redeployed still sends;
> a notice job with no GC set carries an empty `gc`, which every rendering says as *No GC on the job*, the notice gate's own words, through `lienStatusGcWords`).
> The desk still reads nothing itself: the share's reads are in [`lienDeskShareIo.ts`](../src/lib/jobs/lienDeskShareIo.ts).
> **v2.4722 (who it is for):** `LienDeskSharePanel` leads with a **To** row (`data-lien-share-to`: *Someone in the office — a master, a controller or an assistant.
> Never a customer or a GC.*), the scope heading reads **Which liens** (the menu's `aria-label` too, and the email sheet's), the share-sheet button **Send to a teammate…**, and the fine print no longer claims the message carries no money (the link does not;
> the words do).
> Words only;
> the kernels are untouched.

> **v2.4119 (the mailing):** a `printed` pile between Ready and Held (`job_lien_desk_items.printed_at`, stamped by the run's *Print the packet* through `markLienDeskItemsPrinted`);
> the run window (`LienDeskRunModal`) gained the steps strip, `trackingShape` hints, `runRecordSplit` (numbered envelopes record, the rest stay printed), *Mailed on*, and *Envelope faces* (`runEnvelopeFacesHtml`);
> the Sent footer (region F2) and the Lien window's Filings list draw `LienTrackingOwedEditor` when a certified send has no number (`lib/jobs/lienSendTracking.ts`).
> Since v2.7705 `trackingShape` lives in `lib/jobs/lienSendTracking.ts` (20 or 22 digits for a certified number), and `LienNoticeByHandPane` draws a number box for each envelope a carrier took, written by `byHandSends` on that recipient's send alone.
> The run's source is `piles.ready + piles.printed`.

> **v2.5073 (preview the courtesy email):** region J's run window ends the original contractor's courtesy line with **Preview the email ›** (`run-courtesy-preview-<n>`), a sibling of the tick's label so a press never flips it, live once the window's first read of the bills ends (`enclosuresRead`).
> `previewCourtesy` opens the tab inside the click (`openHtmlWindowWhenReady`) and draws [`lienRunCourtesyPreview.ts`](../src/lib/jobs/lienRunCourtesyPreview.ts) (`runCourtesyEmails`, `runCourtesyPreviewHtml`;
> 12 tests) over the PDF the record attaches (`buildRunNoticePdf`, split out of `lienDeskRunIo.ts`'s send) and the body `send-lien-filing-email` sends ([`_shared/lienFilingEmail.ts`](../supabase/functions/_shared/lienFilingEmail.ts)).
> The courtesy words (`runCourtesyEmailWords`) end with the office's number, `PORTAL_COMPANY.phone`.
> The run window's render test gained 3 cases.

> **v2.4270 (the visual pass):** `LienDeskCalendarTab` only — `noticeInk` / `lienInk` replace the one `FLAG` map (amber notices, slate liens, red inside a week), `LINE_Y` / `FLAG_H` put every mark on one baseline, `GroupTrack` draws one flag per kind per date, `JobRow` takes `index` for the alternate tint, the density strip inks its column headers.
> No kernel move.

> **v2.4265 (the work tick, the grey past a dead lien, the key strip):** `LienDeskCalendarTab` alone changed — every row's marks lead with `workMarkFor` (the runway's new `basisYmd`, hollow when `datedFromCreation`), a closed row draws the `gone` wash from `closedYmdFor` (the runway's new `closedBy`), `JobRow` takes its group and prints `rowWord` (nothing when the GC row already says it) with `payMissingDot: false` under a GC, and `KeyStrip` replaces the folded `Key` (the `KEY_SEEN` localStorage rule is gone;
> `keyGlyph` state, the panel's `door` maps to `setKindsOpen` / the to-do's first draft action, since v2.4340 the first bucket's `draft`).
> Nothing in this file moved.

> **v2.4101 (punch list #55 PR B):** a fifth kind, **Calendar**, first in the tab row and the desk's default landing — `LienDeskCalendarTab.tsx` over `lib/jobs/lienCalendar.ts`, fed by the parent's `calendarRows` (every billed job with its `LienPayRunway`, built in `JobsStagesTab` from `lienRunwayFor`;
> null, which the tab reads as *Reading the board…*, until the board holds the `billed_all` scope and `useBilledLienClocks` has read it — the parent fetches that scope while the desk is open, since v2.4321, because the phone board loads one stage at a time) and `onOpenCalendarJob`.
> Region A's tab row and the body switch gained the kind;
> nothing else in this file moved.
> PR C (v2.4152) landed the shared axis in the tab component and the kernels in `lib/jobs/lienCalendar.ts`;
> the parent's `calendarRows` carry `lastWorkYmd` (and carried each job's `months` from the desk's `useForecastWorkMonths`, widened to every billed job, until v2.4308 moved the flags onto each runway's own `noticeMonths` — fed by `useBilledLienClocks`' work months — and put the desk's work months back on its own jobs), and the tab takes `todayYmd` and `isMobile`.
> PR D (v2.4153) landed the pen in the tab (`TheySaidPopover`, `KindsSheet`, the density bar as a door until v2.4340) and, here, the Calendar's `calendarJobFilter` on the Notices kind (the chip above the piles, set by the tab's `onDraft`) and the `onCalendarChanged` prop the Pipeline uses to re-read pay dates or bump `useBilledLienClocks`'s `refreshKey`.

[`LienDesk.tsx`](../src/components/jobs/LienDesk.tsx) (`LienDeskModal.tsx` until v2.6781, when the window frame left with punch list #182) is the **Lien desk**: the page's region (a full-screen dialog until then) with six kinds (since v2.4588 shown as three views, *To do · By date · By paper* (the owner's names since v2.7207, picked 2026-11-13: the first is the work, the other two the same jobs sorted two ways;
named *Do now · Deadlines · All filings* until v2.7207 and *Do now · Calendar · All filings* until v2.4630, when the owner renamed them and dropped the third view's count;
only To do carries one;
the code's words `next`, `calendar` and `paper` and the address's `?tab=deadlines` are unchanged), the third with its own row of the three papers, *Monthly notices · Lien affidavits · Retainage notices*;
since v2.7219 a fourth view, *By job*, is the list that was *Timeline* in that row, when the row read *Notices · Affidavits · Retainage · Timeline*) — **To do** (since v2.4583, the landing: one list of what to do next, over the queues below), **By date** (`kind` `calendar`: every billed job on its lien clock, tab extracted;
the landing when no door names a job), **Monthly notices** (the queue of § 53.056 notices due per unpaid work month on sub jobs: the office readies the owner of record, drafts on the paper, sends for approval / on the leader's spoken word / straight into the run under a standing rule;
the leader approves, holds or sets the GC's standing rule;
a sent notice's footer runs letter two, the GC's written okay, counsel's sign-off and the owner's call), **Lien affidavits** (§ 53.052, pane extracted), **Retainage notices** (§ 53.057, pane extracted) and **By job** (every billed job's Chapter 53 path, tab extracted).
Header doors: **§ Rules**, **☎** — *An owner is calling* (`LienCallerDoor`, the icon alone since v2.4618;
since v2.4731 it opens the words, `LienCallScriptModal`, whose last row since v2.7780 is **An owner asked for records ›**, the door to `LienOwnerRecordsModal` in the parent), **Share** (`LienDeskShare`), pile chips, **Put a GC on notice…** (hands off to `GcOnNoticeModal`), and until v2.7490 retired it **Send the run** (`LienDeskRunModal`, now opened from the Board's print, the pile head, a notice's footer and By date);
above each list, the find box (`LienDeskFindBox`, v2.4721).
Since v2.4746 every door on the title bar — § Rules, Send the run (until v2.7490), Put a GC on notice… (until v2.7806), ☎ (`LienCallerDoor` takes it through its `buttonStyle` prop) and Share on a computer (the phone keeps its 40 px icon) — wears the `headDoor` style, § Rules' own height (`calc(0.78rem * 1.5 + 6px)`, 24.7 px measured), and the desk's `ModalFullScreenButton` had no border until it left with the window frame in v2.6781.
Since v2.4788 a job marked Uncollectible (punch list #94) is on no pile and no clock: the three `list_lien_*` RPCs skip it and the host skips it when it gathers the clocks and the By date rows (`jobUncollectible`).
Help guide: [`send-lien-notices-from-the-lien-desk`](../src/content/help/send-lien-notices-from-the-lien-desk.md).

- **Mounted by** [`src/pages/LienDeskPage.tsx`](../src/pages/LienDeskPage.tsx) only (plus its render smoke), on the `/lien-desk` route (v2.6777);
  `src/components/jobs/JobsStagesTab.tsx` 4473 mounted it on the `/jobs` route → Pipeline tab until v2.6780.
  The parent row is region J of [`JOBS_STAGES_TAB_ARCHITECTURE.md`](./JOBS_STAGES_TAB_ARCHITECTURE.md).
- **Doors (all in the parent until v2.6780;
  since then each is the page's address, `lienDeskHref` in `lib/lien/lienDeskRoute.ts`, and the lines here are `mapped_at`'s):** `setLienDesk(...)` at JobsStagesTab 1273 (URL, handed in by `useStagesDeepLinkParams`), 2331 (handle `openLienDesk`, no caller), 2930 (`'lien-desk'` tools action), 3012 (money-opportunities lien card, clears the board search, `kind: 'notice'`), 3072 (tools menu `onOpenLienDesk`), 3188 (the stage bar's `StagesLienDeskShortcut`, v2.4520), 3826 (Collections header), 4312 (forecast `onOpenLienNotice` → `{ jobId }`).
  **URL (until v2.6777, when `/lien-desk?tab=…&job=…&pile=…` took its place and `Jobs.tsx` began redirecting this one through `lienDeskRedirect`):** `/jobs?tab=stages&liendesk=1[&liendeskJob=<id>][&liendeskPile=missed][&kind=affidavit|timeline]`, parsed by `parseStagesDeepLinks` ([`stagesDeepLinks.ts`](../src/lib/jobs/stagesDeepLinks.ts) 52–57: `liendeskPile` honours `missed` only at `mapped_at`;
  any pile since v2.4561) and stripped;
  built by `DashboardPinnedQuickRow` 808–818, 853 and `QuickfillNeedsYouSection` 210–220, 243 (neither builds `liendeskJob`;
  both send `liendeskPile=sent`).
  No `retainage` or `calendar` URL door (the parser reads `affidavit` and `timeline`;
  the parent's `lienDesk.kind` type omits `retainage`).
  A door that names no job and no kind lands on the Calendar (the parent's `initialKind`, 4488).
  `?gcnotice=<gcId>` is the separate Put-a-GC-on-notice door.
- **Stayed mounted between opens until v2.6781:** `open={lienDesk != null}`;
  `if (!open) return null` sat at **830, below every hook** — state (selection, piles, book filters) survived a close.
  The page mounts the desk now, and the address holds the view, the notice and the pile.

### Parent contract (`LienDeskProps`, 204–288)

The desk is mounted once, by [`LienDeskPage.tsx`](../src/pages/LienDeskPage.tsx) (435 lines), at `/lien-desk`.
The page owns the address, every read and the windows that open over the desk.

| Prop | Source in `LienDeskPage` | Used by region |
|---|---|---|
| `layout`, `backDoor`, `onShowList`, `onOpenNotice`, `onZoomAddress`, `onAddressChange` | the page's address (`lib/lien/lienDeskRoute.ts`): `stacked` on a phone, `columns` on a computer | A shell, B list, the selection effects |
| `openRowKey`, `onOpenRow`, `onCloseRow` | the address's row, so a phone's job screen survives a reload | L By date (the job screen) |
| `data`, `loading` | `useLienDeskData(allowed, todayYmd, { light: false, hideZzTestJobs })` | every region |
| `todayYmd` | the page's day in the app's zone | clocks, paper dates |
| `authRole`, `authUserId`, `authName` | `useAuth` | role gates, write stamps |
| `workMonths` | `useForecastWorkMonths(deskJobs, todayYmd)` | months, gates, the leader's card, the affidavit pane |
| `issuer` | `getPhysicalInvoiceIssuerDraft()`, re-read after the app settings load | letterhead, phone, the run, prints |
| `signerNameFor`, `signerPhoneFor`, `signatureNameFor`, `leaderNameFor` | `lienSignerNameFor` / `lienSignerPhoneFor` / `lienSignatureNameFor` over `users` | notice contact, cover letter, signature line, the word's record, By date's leader |
| `initialJobId`, `initialKind`, `initialPile`, `aimKey` | the address (`address.job`, `.kind`, `.pile`) | the kind-on-open, aim and pile effects (501–518, 367–369) and the selection effect (702–721) |
| `openRun`, `openProperty`, `openScans` | doors the page raises from the address | J the run (470–475), I a property's card (552–554), M the scans window |
| `onChanged` | `refetch` | after every write (`run`) |
| `onOpenEditJob(jobId, focus?)` | the page's Edit Job window | gate doors, the paper's GC door, the retainage door |
| `onOpenCompanySettings?` | `navigate('/settings?tab=settings-jobs&focus=issuer.<field>')` | the paper's company door |
| `onOpenCustomerRecord?` | the Edit customer window, re-reading on save | the affidavit pane's contractor gate |
| `onOpenLienInstruments`, `onOpenLienAffidavit?`, `onOpenCalendarJob?`, `onOpenCalendarLastWork?` | `LienInstrumentsModal` over the desk, on the notice tab, the affidavit tab, or the last-work row | rows, the By job book, the calendar, the serve window |
| `onOpenLegalDesk?`, `legalSignoff?` | `/legal-desk`, and `{ stateFor, ask }` over `useLegalMatters` | the affidavit pane, the sent footer's counsel row |
| `onPutGcOnNotice?` | opens `GcOnNoticeModal` for that GC | A the GC picker |
| `calendarRows?`, `onCalendarChanged?` | `useLienCalendarRows`, then a re-read of promises or clocks and of the desk | K the calendar, Share |
| `onOpenJob?`, `onOpenOwnerRecords?` | the job window, and `LienOwnerRecordsModal` | job-number doors, the title bar's door |

**Hook census (fact sheet at the anchor):** 77 `useState`, 0 `useReducer`, 22 effects (one `useLayoutEffect`, 598–603), 44 `useMemo`, 2 `useCallback`, 19 `useRef`, 24 custom hook calls.
One default-exported component, `LienDesk` (304–3019, 2,716 lines), whose `return` is 2638–3018.
Module scope holds `PILE_ORDER` 290, `isLeader` / `isOffice` 292–293, `PHONE_CHIP` 299 and `PAGE_LABEL_H` 301.
**No direct table, RPC or edge-function call**: every write goes through an Io kernel (see Hazards).

| Largest blocks left | Symbol | Lines |
|---|---|---|
| The `return`: title bar, overlays, view switch, dialogs | render | 2638–3018 (381) |
| The footer block: shared opening, the two contexts, one line a pile | `let footer` … `if (selected)` | 2449–2571 (123) |
| The router from a To do row to the desk's setters | `actOnNextUp` | 963–1037 (75) |
| The papers behind To do's chips | `paperEntries` | 886–941 (56) |
| A timeline stop's paper | `stopPaperFor` | 2031–2084 (54) |
| The pane's next-act band | `onBandAct` | 2186–2232 (47) |
| The by-hand and pen records' panes | `byHandPane`, `penPane` | 2410–2446, 2385–2409 |
| The reset when the job changes | effect | 1138–1172 (35) |

---

## Master summary table

Out means the code is in the named file and the desk keeps a mount or a hook call.

| Region | Left in the desk (symbol · lines) | Out | Coupling | Status | Tests |
|---|---|---|---|---|---|
| A. Shell, title bar, view tabs, GC picker | `kind` 479, `pile` 361, `mobileListShown` 418, `gcPickerOpen` 358, the bar's flags 477, 585–591; effects 367–369, 484–518, 523–525; the bar's layout and More 1726–1748; `headerTools` 2577–2609; the bar's line 2643–2716 | `useLienDeskTitleBarFit`, `LienDeskViewTabs`, `LienDeskPaperTabs`, `LienDeskGcPicker`, `LienRulesDoor`, `LienCallerDoor`, `LienDeskShare`, `LienDeskMoreSheet`; kernels `lienDeskTitleBar`, `lienDeskGcPicker`, `lienDeskPhoneMore` | high: `kind` and `mobileListShown` are read by every body | the bar's own line stays; its parts are out | `LienDeskTitleBarParts.render.test.tsx` 8, `lienDeskTitleBar.test.ts` 24, the desk's render test |
| B. Monthly notices list | `visibleAll` 660, `{ visible, findHits }` 668, `pilesShown` 1776, `noticeHeads` 1777, the mount 1778–1814 | `LienDeskNoticeList` | medium: 33 props under the desk's names | out; what it shows stays computed here | `LienDeskNoticeList.render.test.tsx` 6, `lienRowWords.test.ts` |
| C. Selection context (the substrate) | `selected` 723 → `job` / `gc` / `address` / `property` 737–742; `promise` 1115 → `item` 1120; `months` 1173 → `claimGate` 1196; `jobDefaults` 1199, `noticeFields` 1226, `docHtml` 1286; `readiness` 1358, `ready` 1361, `askReason` 1365; the reset effect 1138–1172 | kernels only (`lienProperty`, `lienClaimCorrection`, `lienDesk`, `lienNoticeDraft`, `lienNoticePreview`) | **highest**: every notice region reads it | stays | the desk's render test; the kernels' own |
| D. Paper, wording editor, pay page, preview | the memos 1199–1329; the edit and pay state and refs 423–436; the hook calls 1289, 1332, 1628 | `useLienWordingEditor`, `useLienDeskPayPage`, `useLienNoticePreview`; the paper's JSX is in the pane | high: `noticeFields` feeds the saves, the by-hand record and the pages | handlers out; the memos stay with C | `useLienPaperEditors.render.test.tsx` 11, `useLienNoticeHooks.render.test.tsx` 8, the desk's wording and preview block |
| E. Notice pane | the pane's helpers 1823–1965, 2011–2232 (page labels, call facts, month cards, gates, timeline, stop papers, strip chips, the band); `paneCtx` 2234; the mount 2235 | `LienDeskNoticePane` (750) and its children `LienDeskGates`, `LienDeskMonths`, `LienEnvelopeCard`, `LienDeskOwnerPane`, `LienClaimBox`, `LienTimelineStrip`, `LienStopPaperWindow` | **highest**: reads 117 names through `LienNoticePaneContext` | JSX out; its helpers stay | `LienDeskNoticePane.render.test.tsx` 2, the desk's render test |
| F. Footers | the shared opening 2450–2546 (`signLine`, `draftSignLine`, `offerBox`, `offerSwitch`, the sent facts, `openCourtesy`, `startTwo`, the three doors); `footCtx` 2547; one line a pile 2548–2571; `penPane` 2385, `byHandPane` 2410; the write paths 1379–1624 | `LienDeskDraftFooter`, `LienDeskLeaderFooters` (awaiting, ready, printed, held), `LienDeskSentFooter`, `useLienSentFooterForms`, `useLienDeskRunner`, `LienFootChipView`; kernel `lienSentPacket` | high: 52 names through `LienNoticeFooterContext`, 24 more for a draft | JSX out; the writes stay | `LienDeskDraftFooter.render.test.tsx` 6, `LienDeskLeaderFooters.render.test.tsx` 10, `LienDeskSentFooter.render.test.tsx` 5, `lienSentPacket.test.ts` 8, `useLienDeskRunner.render.test.tsx` 5 |
| G. Affidavit kind | `affPile` 555, `affHeldOnlyPicked` 557, `affSelectedJobId` 595, `affFooterEl` 608; the hook call 1658; chips 2244–2250; `affHeads` 2260; the mounts 2261–2321 | `useLienDeskAffidavits`, `LienDeskAffidavitList`, `LienDeskAffidavitPane` (880) | medium: the pick, pile and held-only press are set from other views | out, but for its pointers | `LienDeskAffidavitList.render.test.tsx` 8; the pane has none of its own |
| H. Retainage kind | `retPile` 560, `retSelectedJobId` 562, `retUnrecordedFocus` 564, `retFooterEl` 565; `retEntries` 1660 and `lienRetainageListView`; chips 2251–2256; `retHeads` 2324; the mounts 2325–2377 | `LienDeskRetainageList`, `LienDeskRetainagePane` (393); kernel `lienRetainageListView` | low | out, but for its pointers | `LienDeskRetainageList.render.test.tsx` 5, `lienDeskRetainage.test.ts`; the pane has none of its own |
| I. By job (the book) | `bookOpened` 498, `bookGcId` 526, `bookShow` 527, `propertyCard` 543, `bookGroup` 547; `useLienTimelineBook` 538; `bookProperties` 542; `openJobPaper` 1975, `openBookRow` 1991; the mount in the view switch | `LienDeskTimelineTab`, `LienPropertyCard`; kernels `lienTimelineBook`, `lienPropertyPapers`, `lienPropertyGroups` | low: `openBookRow` writes `kind` and two picks | out | the tab's own render 6; the desk's render test opens it once |
| J. The run | `runOpen` 461 → `runFocus` 469; the `openRun` effect 470–475; the run's wiring 1666–1724; the mount 2982 | `LienDeskRunModal` (1,429); kernels `lienDeskRun`, `lienRunOne`, `lienRunTakeBack`, `lienBoardPrints` | medium: opened from By date, a pile's title, a footer and More | the mount stays | the modal's own render 82 |
| K. By date's calendar | `calendarJobFilter` 656; `supplierMarks` 630; the mount in the view switch | `LienDeskCalendarTab` (1,326) | low: its `onDraft` writes the filter, `pile` and `kind` | out | the tab's own render 40 |
| L. To do and the Board | the hook call 778; `paperRows` 837, `nextUpRowsFound` 850, `nextUpRowsShown` 861; `actOnNextUp` 963, `zoomTo` 1043, `stepFactsFor` 1753; the mount 2779–2786; the job screen 2863 | `useLienDeskBoard`, `LienBoard`, `LienDoNowBar`, `LienDeskNextUp`, `LienDeskJobScreen`; kernels `lienNextUp`, `lienBoard`, `lienLeaderReminder` | medium: `actOnNextUp` calls 23 of the desk's setters | logic out; the router stays | `useLienDeskBoard.render.test.tsx` 5, `LienBoard` 21, `LienDeskNextUp` 42, 55 mounts in the desk's render test |
| M. Windows and dialogs | `paneFix` 841, `propertyCard` 543; the mounts 2743, 2892–2980 (the owner's call, the courtesy notice, the call script, the practice call) | `useLienDeskWindows`, `LienDeskWindows` and the seven windows it draws; `LienOwnerCallDialog`, `LienCourtesyWindow`, `LienCallScriptModal` | low for the Board's windows; the four dialogs read the sent footer's state and `run` | the Board's windows are out; the four dialogs stay | `LienDeskWindows.render.test.tsx` 6, each window's own |
| N. The papers behind To do | `paperOpen` 834, `stopOpen` 836, `paperFix` 839, `paperFilledFrom` 842; the effect 844–848; `paperFactsFor` 862, `paperGapCount` 881, `paperEntries` 886; the mounts 2720, 2763 | `LienPaperPreviewOverlay`, `LienPaperPropertyWindow`, `LienPaperGcWindow`; kernels `lienPaperGaps`, `lienStopPaperPages` | medium: `paperFactsFor` builds each paper from the desk's data | inline: the next clean cut | the overlay's own render 4 |

Render test: [`LienDesk.render.test.tsx`](../src/components/jobs/LienDesk.render.test.tsx) (5,377 lines, 212 tests).
It mounts the desk by view: Lien affidavits 56 times, To do 55, Monthly notices 20, the calendar 7, Retainage 7, By job once.
It passed with no edit through all thirteen cuts of 2026-11-17, which makes it the regression net for any further move.
No Playwright spec names the desk.

---

## Per-region dossiers

Each dossier says what the desk still holds, what is out, and what a next cut would meet.

### A. Shell, title bar, view tabs, GC picker

- **State:** `gcPickerOpen` 358, `pile` 361, `find` 363, `mobileListShown` 418, `footFolded` 420, `shareOpen` 477, `kind` 479, `lastPaperKind` 522, `callerJobId` 579, `practiceCallOpen` 581, `callScriptOpen` 583, `legendOpen` 585, `moreOpen` 588, `rowLocal` 590, `rulesOpen` 591.
- **Refs:** `kindShownRef` 482, `aimedRef` 507, `doorPickedJobId` 593, `footFoldRef` 597.
- **Effects:** the pile a door passed 367–369;
  the every-render effect that scrolls the picked tab into view 484–496;
  `kind` from `initialKind` 501–503;
  the aim effect 508–518 (a door pressed again re-aims an open desk);
  `lastPaperKind` 523–525;
  the phone's footer fold 598–603.
- **The bar's shape:** `runDoorShown`, `gcNoticeShown` and `recordsDoorShown` 1726–1729, the measured fit 1731, `titleBar` 1735, the More sheet's rows and `pickMore` 1736–1748.
- **Render:** the bar 2643–2716: the way back, the title, More on a phone, the view tabs 2676, the tools, By paper's tabs 2698, the pile chips, the GC picker 2711, the owner-records door, the legend 2716.
- **Out:** [`useLienDeskTitleBarFit.ts`](../src/components/jobs/useLienDeskTitleBarFit.ts), [`LienDeskViewTabs.tsx`](../src/components/jobs/LienDeskViewTabs.tsx), [`LienDeskGcPicker.tsx`](../src/components/jobs/LienDeskGcPicker.tsx).
- **Coupling:** `kind` is written by the tabs, `actOnNextUp`, the calendar's `onDraft`, `openBookRow` and the panes' `onShowNotices`.
  `mobileListShown` is written by every list row, the way back, `openBookRow` and the selection effect.
- **Next:** the bar's own line is built from the desk's nodes, so a component for it would only pass them through.
- **The page's height:** `LienDeskPage`'s root is the window less its own top edge, the bottom chrome and the main area's foot pad ([`lienDeskPageHeight.ts`](../src/lib/jobs/lienDeskPageHeight.ts), v2.9155, punch list #462 step 2), so the document never scrolls on any view of the desk.

### B. Monthly notices list

- **Left:** `mailedJobIds` 659, `visibleAll` 660–666 (the Missed lens: `pile === 'missed'` also shows entries with missed months), `{ visible, findHits }` 668–677, `alsoSent` 751, `pilesShown` 1776, `noticeHeads` 1777, `calendarJobFilter` 656, `deliveriesOnly` 658.
- **Effects:** a narrowed pile that empties widens by itself 682–692;
  a find with one hit picks it 694–698;
  the selection effect 702–721 (lint disabled at 720): the requested job wins, a still-visible pick stays, else the first row on a computer and none on a phone.
- **Out:** [`LienDeskNoticeList.tsx`](../src/components/jobs/LienDeskNoticeList.tsx), mounted at 1778–1814;
  `lienDeskDeadlineWords` in `lienRowWords.ts`.
- **Next:** `visibleAll` and `visible` could become a kernel like `lienRetainageListView`, but the selection effects key on their ids, so the values stay in the desk.

### C. Selection context: the shared substrate (stays)

- **Pointer:** `selectedJobId` 370 → `selected` 723 (visible first, then any entry, so a filtered-out pick survives).
- **Derived, no state:** `job` 737, `gc` 738, `address` 739, `property` 741, `ownerName` 742, `promise` 1115, `ruleLive` 1118, `item` 1120 (the live item), `storedDraft` 1125, `monthChoices` 1128, `lateUntil` 1130, `defaultMonths` 1137, `months` 1173, `monthsList` 1174, `openBalance` 1176, `leaderName` 1178, `otherScreen` 1182, `draftSignWay` 1186, `wordPreview` 1187, `correction` 1192, `lastSentAt` 1193, `claimed` 1194, `claimGate` 1196.
- **Reset effect 1138–1172** (deps `[selected?.jobId]`): clears 23 values and scrolls the pane to its top.
  It clears the months, the cover tick, the houses tick, the release, the word and by-hand and pen records, the way to sign, the autosave's count and word, the hold, the Details fold, Not yet, the rule pick, the word's note and channel, the GC's okay, the sign-off, the letter-two menu, the wording, the edit boxes, the pay lines and the strip.
  It does not clear the promise form's four fields or `ownerCallOpen`.
- **Why it stays:** every notice region reads it, and a hook around it would hand about sixty names back.
  The state it resets lives with it for the same reason.

### D. Paper, wording editor, pay page, preview

- **Left, the paper engine:** `jobDefaults` 1199–1215, `paperDateStands` 1220, `noticeFields` 1226–1229, `paneParted` 1232, `wordingDiff` 1236, `wordingLocked` 1239, `docExtras` 1240, `paperMarks` 1248–1265, the ring-on-return effect 1266–1275, `paneSignature` 1277, `paneSigned` 1283, `docHtml` 1286, `supplierParagraph` 1292, `releaseHtml` 1298, `releaseDraftInput` 1300, `coverBlocks` 1314–1328 (lint disabled at 1327), `coverHtml` 1329.
- **Left, the state the hooks are handed:** `wordingEdits` 423, `editing` 425, `payLineEdits` 429, `payEditing` 430, `ringField` 435, `claimOpenSignal` 436;
  refs `paperRef` 426, `editInputRef` 427, `payPaperRef` 431, `payInputRef` 432, `sourceTripRef` 434.
- **Out:** [`useLienWordingEditor.ts`](../src/components/jobs/useLienWordingEditor.ts) (called at 1289), [`useLienDeskPayPage.ts`](../src/components/jobs/useLienDeskPayPage.ts) (1332), [`useLienNoticePreview.ts`](../src/components/jobs/useLienNoticePreview.ts) (1628), [`useLienCodeSigner.ts`](../src/components/jobs/useLienCodeSigner.ts) (1184).
- **The paper's JSX** is in `LienDeskNoticePane`, with the box typed over it in the same container.
- **Next:** Stage A `mergeNoticeFields` (1226–1229) and `lienNoticePaperMarks` (1248–1265) into `lienNoticePreview.ts` with tests.

### E. Notice pane

- **Left, the pane's helpers:** the page labels 1823–1877 (`relightPages`, `scrollToPage`, `pageExport`, `pageLabel`), `callFactsFor` 1879, `withFind` 1902, `monthCards` 1910, `monthGrid` 1930, the gates 1947–1965, `timeline` 2011, `stopPaperFor` 2031–2084, `footInPane` 2087, `paneHeads` 2089, `useLienPaneHeads` 2104–2108, `stripChips` 2112, `pressStripChip` 2124, `simpleApprove` 2157, `bandAct` 2161, `onBandAct` 2186–2232.
- **Left, the pane's state:** `paneScrolled` 437, `stripH` 442, `litPage` 443, `activeGate` 449 (cleared after four seconds, 450–454), `kindOpen` 457, `kindBusy` 459, `detailsOpen` 396, `rulePick` 394, `noticeFootHome` 612;
  refs `stripRef` 439, `paneRef` 447.
- **Out:** [`LienDeskNoticePane.tsx`](../src/components/jobs/LienDeskNoticePane.tsx), reading `paneCtx` (2234), 117 names typed from the checker.
- **Writes that start in the pane:** `pickKind` 1102–1114 (`savePropertyKind`, its own try and catch, not through `run`), the claim correction's three writes through `run`, `noteMissed` 1353, `saveRule` 1623.
- **Next:** the 117 names are the list of what a smaller pane must be handed.
  The strip, the leader's card, the gate details and the standing-rule box are the sub-components to lift first, each with the handful of names it reads.

### F. Footers

- **Left, the shared opening (2450–2546):** `signLine` 2458 and `draftSignLine` 2464 over `signRef` 382, `offerBox` 2468 and `offerSwitch` 2471 over `offer` 379, the sent facts 2478, `openCourtesy` 2480, `signoff` 2492, `startTwo` 2494, and the three doors a sent notice keeps (2511, 2525, 2526).
- **Left, the contexts:** `footCtx` 2547 and `draftCtx` 2550, then one line a pile: draft 2551, awaiting 2553, ready 2555, printed 2557, held 2559, sent 2562, missed 2564–2569.
- **Left, the write paths:** `ensureDraft` 1379, `toggleRelease` 1392, the autosave 1425–1455, `sendToLeader` 1456, `sendOnWord` 1475, `signPayloadOrThrow` 1488, `signItem` 1503, `fieldsToSign` 1526, `approve` 1534, `signOnly` 1544, `redrawFromBills` 1554, `saveOffer` 1586, `hold` 1587, `backToReady` 1590, `pullBack` 1600, `signAgain` 1606.
- **Left, the footer's home:** `noticeFooterStrip` 2629, `paneFooter` 2632 (the one `createPortal`, into the pane's last section on a computer), `paneColumn` 2637.
- **Out:** [`LienDeskDraftFooter.tsx`](../src/components/jobs/LienDeskDraftFooter.tsx), [`LienDeskLeaderFooters.tsx`](../src/components/jobs/LienDeskLeaderFooters.tsx), [`LienDeskSentFooter.tsx`](../src/components/jobs/LienDeskSentFooter.tsx), [`useLienSentFooterForms.ts`](../src/components/jobs/useLienSentFooterForms.ts) (569), [`useLienDeskRunner.ts`](../src/components/jobs/useLienDeskRunner.ts) (407), `lienSentPacketFacts` in `lienSentPacket.ts`.
- **Since v2.7691:** the sent footer draws **What went out** under its facts (the `proof` slot the desk fills with [`LienFilingMailProof.tsx`](../src/components/jobs/LienFilingMailProof.tsx)): the notice's mailed files off its own item, each envelope's number and receipt, and the receipt press.
- **Since v2.7715:** on a phone the fold's bar carries that block's chip while the footer is folded (`lienPhoneFootFold(folded, proof)` in [`lienPhonePane.ts`](../src/lib/jobs/lienPhonePane.ts), `data-lien-desk-foot-fold-proof`), so a sent notice's mail proof is named on the one row the phone shows.
- **Since v2.7785:** in a stop's window a recipient's card in **What went out** carries the press for what its copy lacks, ruled by [`lienMailProofDoor.ts`](../src/lib/jobs/lienMailProofDoor.ts) and handed in as `record.proofDoor` on `LienStopPaper`.
- **Since v2.7883:** [`lienMailProof.ts`](../src/lib/jobs/lienMailProof.ts) reads a filed lien's copy as mailed by its day on record alone, and `complete` needs every counted piece, that day and each copy's mail number, so the chip and the cards cannot part.
- A copy that keeps a number or a file ahead of the day lacks `mailed`, whose press **Record the mailing ›** lands on the lien's row in the copies window (`{ part: 'numbers', jobId, tick: true }`, `lienServeLandingFocus`).
- The desk's openers are `proofOpeners` in `LienDesk.tsx`, for the office alone: the property record (`paneFix`), *Filed liens: copies to mail* at the job's line (`serveLand` through `LienDeskWindows`), and the job's Lien window (`onOpenLienProof`, then `land` on `LienInstrumentsModal` and `LienFilingTabs`).
- The place is scrolled to and lit by [`landOn.ts`](../src/lib/landOn.ts) and the `[data-landed]` rule in `index.css`, the one shared light, which `LienPaperPropertyWindow` uses for its focused field too.
- **Since v2.7871:** the notices pane, the affidavit pane and `LienInstrumentsModal` build a stop window's `record.proof` through [`lienStopProof.ts`](../src/lib/jobs/lienStopProof.ts), which asks `lienServeHasContractor` whether a filed lien owes the contractor a copy.
- **Since v2.7798:** every door to a filed lien's copies reads the stage they are at and lands on that half, ruled by [`lienServeStage.ts`](../src/lib/jobs/lienServeStage.ts): **Print the copies to mail**, then **Enter mail numbers**.
- The stage reads `data.servePrintedFilingIds`, the desk's one read of the prints of the stamped copy filed against each unserved lien ([`lienServePrintsIo.ts`](../src/lib/jobs/lienServePrintsIo.ts), `sent_documents` of kind `lien_affidavit_copy` whose `source_snapshot` says `copy: 'stamped'`), plus what the copies window printed since (`servePrintedNow`).
- **Since v2.7916** a lien that has a saved copy reads **Print the copies to mail** until that print is filed: a receipt or a mail number on the filing no longer moves it on, and a print of the redrawn page made before v2.7916 does not count.
- A lien with no saved copy cannot print, so its numbers and receipts alone read **Enter mail numbers**.
- `openServeFor` and `openServeAll` in `LienDesk.tsx` are the two doors: one job's (the To do row, the band, the pane's footer) and the bin's, each setting `serveLand` to the half its name says.
- **Since v2.8026:** the sent footer and the missed notice's closed-window line give way to `byHandPane` while it is open, as the other five footers do, so the months card's *Record it…* (`onRecordByHand`, handed on every pile) opens the step on every pile.
- Opening the step unfolds a phone's footer (`setFootFolded(false)`) and on a computer takes the pane to its `sign` section through `goToSection`, one effect on `byHandOpen`.
- The landing is made again each time the footer's home grows, for four seconds, since the step first reads the property's papers in a short box and a pane cannot scroll past its end.
- **Next:** the three doors (the courtesy record, the courtesy notice, the attorney's letter) are one component, since a draft footer and the sent footer both draw them.
  With them out, the owner's call, the courtesy window and the call script (2892–2980) can follow the sent footer.

### G / H. Affidavit and retainage kinds

- **Left:** each kind's pile, pick and footer slot (555–565, 595, 608), the pile chips 2239–2258, the `useLienPileHeads` calls 2260 and 2324, and the list and pane mounts 2261–2377.
- **Out:** [`useLienDeskAffidavits.ts`](../src/components/jobs/useLienDeskAffidavits.ts) (what the list shows, and the redraw, send and print presses), [`LienDeskAffidavitList.tsx`](../src/components/jobs/LienDeskAffidavitList.tsx), [`LienDeskRetainageList.tsx`](../src/components/jobs/LienDeskRetainageList.tsx), `lienRetainageListView`, and the two panes.
- **Footer slots:** each pane renders its footer into `affFooterEl` / `retFooterEl` through a callback ref, which replaced a handed-up-state loop.
- **Why the pointers stay:** To do's rows, the Board's prints, By job's rows and the title bar's chips set them.
- **Next:** neither pane has a test of its own;
  `LienDeskAffidavitPane` is 880 lines.

### I. By job

- **Left:** the book's state 498, 526–547, `useLienTimelineBook` 538 (its own reads, started when the tab is first shown), `bookItems` 537, `bookProperties` 542, `runProperties` 546, `openProperty` 548, `openJobPaper` 1975–1990 and `openBookRow` 1991–2008.
- **Routing:** a row whose next step is on the affidavit side opens Lien affidavits, a row in the queue opens Monthly notices, else the Lien window.
- **Out:** [`LienDeskTimelineTab.tsx`](../src/components/jobs/LienDeskTimelineTab.tsx), `LienPropertyCard` (drawn by `LienDeskWindows`).
- **Next:** Stage A `bookRowTarget(row, data)` out of `openBookRow`.

### J. The run

- **Left:** the run's five flags 461–469, the `openRun` door 470–475, `runCount` 1666, `runDoor`, `boardPrints` 1677, `openWholeRun` 1684, `monthlyRunNotices` 1692, `openRunOnOne` 1695, the Board's print presses 1702–1724, and the modal's mount 2982–3016 with its notices built inline while it is open.
- **Opened from:** the Board's prints, a pile's title, the ready and printed footers, the retainage pane and More.
- **Stays:** the flags and the mount, because five regions open it.

### K. Calendar

- **Left:** `calendarJobFilter` 656 and the mount in the view switch (2787–2811).
- **Out:** [`LienDeskCalendarTab.tsx`](../src/components/jobs/LienDeskCalendarTab.tsx) (1,326 lines), the largest child after the run.

### L. To do and the Board

- **Left:** the hook call 778–829, the rows after the find 850–861, the router `actOnNextUp` 963–1037, `zoomTo` 1043, `zoomJob` 1075, `zoomFor` 1081, `listLabel` 1086, `stepFactsFor` 1753, the view's mount 2779–2786, and a phone's job screen 2614–2616, 2863–2890.
- **Out:** [`useLienDeskBoard.ts`](../src/components/jobs/useLienDeskBoard.ts) (the rows, the Board, its picks, the leader's one press, the pinned find box's frame, the reminder).
- **The run's first step** (v2.8474, punch list #362 step 5): [`useLienGetItRight.ts`](../src/components/jobs/useLienGetItRight.ts) reads the papers left out (`lienLeftOutIo.ts`) and builds the checklist over the Board and the rows the hook above already made (`lienGetItRight.ts`, `lienLeftOut.ts`).
  [`LienGetItRightHost.tsx`](../src/components/jobs/LienGetItRightHost.tsx) is the frame's third part: the run's door over `LienDeskNextUp` while the run is shut, and [`LienGetItRight.tsx`](../src/components/jobs/LienGetItRight.tsx) in the list's place while it is open.
  The desk keeps one hook call and the host's mount, and hands the host its own router (`actOnNextUp`), `zoomFor` and the Board's prints, so a line's press opens what its To do row opens.
  The first tile is not the run's door: its red line is a press of its own, and a tile that is a press cannot hold a second one.
- **Both prints built with no window** (punch list #362 step 6, the kernels): [`lienRunPacket.ts`](../src/lib/jobs/lienRunPacket.ts) builds the notices' packet as the run window prints it when it has just opened, from the run's notices and the enclosures [`useLienRunEnclosures.ts`](../src/components/jobs/useLienRunEnclosures.ts) reads, a hook lifted whole out of `LienDeskRunModal`.
  `LienDeskRunModal.packetParity.render.test.tsx` prints the same notices from the window and from the kernel and compares the two documents whole, with the filing and the printed stamps, so the two builds of a legal paper cannot part.
  `useLienDeskAffidavits` answers `readyAffidavitsRun`, the affidavits' batch document and each job's copy, and its press prints what that builds.
- **The run's one print** (v2.8536, punch list #362 step 6): [`useLienRunPrint.ts`](../src/components/jobs/useLienRunPrint.ts) takes the checklist, the desk's monthly notices as a thunk and the affidavit hook's `readyAffidavitsRun` and `runAffidavitCount`, and answers the card's state and its press.
  It builds no document on a render: the count comes from `lienRunReadyNotices` and the affidavit papers, and the press builds the packet and the batch, merges them with `lienRunStackHtml`, prints, files each paper's own copy and stamps the notices.
  Since v2.8591 the card names a right notice the packet does not print: `lienRunNoticesStopped` answers each with the run window's own reason, a hold, a signature or copies that went with no paper, and `lienRunPrintPress` takes their count.
  Since v2.8631 `lienGetItRightWithFacts` passes over the built checklist with what the print and the printed read know (`LienRunFacts`), so the strip's Print step counts what the press prints and says a printed affidavit, a held notice and a paperless one apart.
  `lienRunStack.ts` puts two print documents in one job by moving each `body` rule onto a wrapper and naming the affidavits' page, and refuses a document whose shape it does not know.
  The notices' bills are read while the checklist is open, by job, on a list that keeps its identity: the desk rebuilds the notices on every render.
- **What a paper said at print** (v2.8589, punch list #362 step 7, the part with no call): [`lienPrintSworn.ts`](../src/lib/jobs/lienPrintSworn.ts) is the fingerprint and its compare.
  Every lien print's filing fills `sourceSnapshot` under the key `lienPrint` with each paper's kind, jobs, desk items and every value it prints as text: the run's one print, the run window's packet, copy and envelope, the Board's batch and a job's Lien window.
  `LIEN_SWORN_FIELDS` names the values a change in which counts, a shorter list than the snapshot keeps, so the list can grow and still read the prints already filed.
  `lienChangedSincePrint` answers each change with both values, and `lienPrintStanding` answers *never*, *printed*, *changed* or *unread*, the last for a print filed before this version and for a notice combined at one property.
  [`lienPrintsIo.ts`](../src/lib/jobs/lienPrintsIo.ts) reads each job's newest filed print through `loadSentPrintsForJobs`, and a read that fails is `null`, never no prints.
  Since v2.8593 the checklist reads it: [`lienRunPrinted.ts`](../src/lib/jobs/lienRunPrinted.ts) sets the run's printed notices and its right affidavits beside today, and [`useLienRunPrinted.ts`](../src/components/jobs/useLienRunPrinted.ts) reads the newest prints while the checklist is open and again once a print's copies are filed.
  A notice's today is its stored paper with `RunNotice.moneyNow` over it, the money the desk would draw now, so a bill corrected after the print counts.
  An affidavit whose newest print says the same today is left out of the run's print (`printedAffidavitJobIds` on `useLienRunPrint`), and the Board's own print still takes it.
  A notice whose print kept no values is read against its stored paper, and its line says a stand-in was read.
  Since v2.8595 a changed paper has three presses on the card, drawn for the lien office: *Reprint this one* (`reprintAffidavit` on `useLienRunPrint`, or the run window on one notice), *It stands as printed* and *Take it out of the run*, which is the run's own Leave out.
  *It stands* is a row of `lien_print_stands` (migration `20261125210500`), written by `set_lien_print_stands` through [`lienPrintStandsIo.ts`](../src/lib/jobs/lienPrintStandsIo.ts) and kept under `lienPrintChangeKey`, the key of the difference it answers for.
  `lienRunPrinted` puts a changed paper with a standing row under the same key in `stood`, and one whose difference has moved again back in `changed`.
  An affidavit that stands is left out of the run's print through `stoodAffidavitJobIds`.
- **Out the door** (v2.8634, punch list #362 step 8): [`lienRunOut.ts`](../src/lib/jobs/lienRunOut.ts) builds the checklist's third card once a paper of the run has printed, `buildLienRunOut` over the checklist with its facts, the printed affidavits and each one's county.
  It answers the printed notices still to mail with the run window's own press, the printed affidavits still to file a county clerk at a time, and the tally, and it counts nothing mailed or filed, since such a paper leaves the run.
  The desk hands `LienGetItRight` three props for it, `onRecordMailing`, `onRecordFiling` and `countyFor`, the first two for the lien office alone.
  Since v2.8658 `onRecordMailing` takes the card's own lines, and `openRunOnMail` opens the run window on those jobs' notices alone, picked from the ready and printed piles by `lienRunMailEntriesFor` in `lienNextUp.ts`.
- **Why the router stays:** it turns a row's target into 23 of the desk's setters across every view.
- **Next:** `actOnNextUp` as a kernel that names the target and a thin switch that calls the setters.

### M. Windows and dialogs

- **Left:** `paneFix` 841 and `propertyCard` 543 (other views raise them), the mount at 2743, and four dialogs at the desk's foot (2892–2980): the owner's call 2912, the courtesy notice 2923, the call script 2949, the practice call 2971.
- **Out:** [`useLienDeskWindows.ts`](../src/components/jobs/useLienDeskWindows.ts) (831) and [`LienDeskWindows.tsx`](../src/components/jobs/LienDeskWindows.tsx).
- **Why the dialogs stay:** they read `ownerCallOpen` 572, the courtesy state 574–577 and `run`, which the sent footer's opening also reads.

### N. The papers behind To do

- **Left:** `paperOpen` 834, `stopOpen` 836, `paperRows` 837, `paperFix` 839, `paneFix` 841, `paperFilledFrom` 842, the effect 844–848, `paperFactsFor` 862–880, `paperGapCount` 881–885, `paperEntries` 886–941 (lint disabled at 940), and the mounts 2720–2742 and 2763–2778.
- **Next:** a `useLienDeskPapers` hook, about 135 lines, owning four of those values.
  It is the cleanest cut left.

---

## Shared substrate

1. **`kind` and the three picks:** `kind` 479, `selectedJobId` 370, `affSelectedJobId` 595, `retSelectedJobId` 562, with `mobileListShown` 418.
   They stay in the desk, and children get the pick and a press.
2. **The selection context and the paper engine:** `selected` → `job` / `gc` / `property` / `months` / `claimed` / `claimGate` → `jobDefaults` → `noticeFields` → `docHtml` / `coverBlocks` / the pay page.
   Read by the pane, every footer, the by-hand record and the preview window.
3. **The write funnel:** `useLienDeskRunner` (407) gives `busy`, `busyRef` and `run`.
   Every notice, sent, claim and owner-call write goes through `run`, except `pickKind`.
   The extracted panes still keep their own copies (`LienDeskAffidavitPane`, `LienDeskRetainagePane`, `LienDeskOwnerPane`) and can adopt the hook.
4. **State that outlives a child:** a list, a footer or the pane leaves the screen when a phone opens a row or the view changes.
   So no moved component holds state: the picks, the piles, the lit pile titles, the sent footer's forms and the print box's fold are in the desk or in a hook the desk calls.
5. **The parent's data:** `useLienDeskData` (686 lines), re-read only by `onChanged`.
   There is no realtime.

## What must STAY in `LienDesk`

- `kind`, the three picks, `mobileListShown`, the selection effect 702–721 and the door effects 367–369, 501–518.
- The selection context (C) and the reset-on-job effect 1138–1172, with the state it clears.
- The write paths 1379–1624 and the signature ref 382.
- The router `actOnNextUp` 963–1037, until its target is a kernel.
- The run's flags and its mount, and the footer's home 2629–2637.
- The view switch in the `return`, which lays each kind's list beside its pane.

---

## Stage-A inventory

**Kernels already out** (size · test cases counted by `it(`):

Sizes and test counts in this table are as each row was last written, so count a file before quoting it.

| Kernel | Lines | Tests | Used here for |
|---|---|---|---|
| [`lienDesk.ts`](../src/lib/jobs/lienDesk.ts) | 545 | 21 | piles, policies, role helpers, `draftReadiness`, `submitOutcome`, `holdUntilFor`, `ruleWaitsOnFirstNotice`; since v2.6376 an entry with no month row reads its GC and customer from the job row (`jobs`), since v2.6380 its money too (`billed_open`) |
| [`lienDeskIo.ts`](../src/lib/jobs/lienDeskIo.ts) | 305 | **0** at the anchor (spied in smoke); 5 since v2.6867 in `lienDeskIo.redraw.test.ts`, the redraw's one write, its refusal and the batch past a failure | 16 of its 19 exports — all but `undoLienDeskApprovals` (the GC run's undo), `markLienDeskItemSent` and `syncLienDeskAfterRecord`; `skipLienDeskItem` left in v2.4743, `takeBackLienDeskItems` came in v2.4983 and `clearLienDeskItemPrinted` goes through it |
| `lienDeskGcPicker.ts` | 99 | 8 | picker rows |
| `lienNoticePreview.ts` | 315 | 13 | wording edits/diff, preview HTML + messages |
| `lienNoticeDraft.ts` | 412 | 11 | `buildLienNoticeFieldsForJob`, `parseLienDeskDraftFields`, cover note, `retainageInsideClaim`; `buildLienAffidavitFieldsForJob`, the one fill of the § 53.054 affidavit, and inside it `lienOriginalContractor` (v2.6814): the GC's row on a job under a GC, our own company at its own address on a job contracted with the owner (§ 53.001(7)); since v2.6855 it fills the short form unless handed `form: 'long'`, reading `filings` for the months and the sends, and `LienDeskDraftFields.affidavitForm` is the mark a short-form draft carries; since v2.6884 it passes the property record's `homestead` flag to the short form, the flag alone and never the property kind; since v2.6936 it passes the company's second address (`physical_invoice_issuer_v1.physicalAddressText`, **Physical address, if different** in Settings) to the short form as `claimantPhysicalAddress`, left off when Settings hold none |
| `lienNoticePayPage.ts` | 166 | 12 | pay page blocks/summary; the typed lines (v2.4732: `applyPayLines`, `changedPayLines`, `payLineField` — each `payRow` carries its field, `filingDocHtml` draws the typed box with marks and plain without; the desk's `payLineEdits` over `LienDeskDraftFields.payLines`, the wording's lock; `RunNotice.payLines` prints them; `payLineIsNotTheWork` in `noticeInvoiceEnclosure.ts` keeps a check-mailing note or a *(migrated)* placeholder off the line; since v2.4852 `noticeInvoiceDocs(job, stripeFacts)` → `enclosedInvoiceDocument` prints Stripe's number and due day from `lib/stripeInvoiceFacts.ts` (`fetchStripeInvoiceFacts`, shared with the Lien window's demand letter), never `#0`, and blanks a Scope that is the mailing note; since v2.7513 the enclosure is a paper invoice: `footerWithoutPortalLink` drops any footer line that carries the customer's portal address and `buildPhysicalInvoiceEmailBodies(doc, { paper: true })` leaves the attached-as-a-PDF line off; since v2.7956 its Bill to is whoever the bill went to, the GC on a GC-billed job and the typed recipient on a bill to someone else (`billedInvoiceBillTo` in `billedInvoiceBillTo.ts`, applied in `buildPhysicalInvoiceDocumentForBilledInvoice`, so every paper drawn from a billed invoice reads it), and `payLineIsNotTheWork` reads *cheques* as *checks*; since v2.7514 `PayPageInput.coverLetter` is required and `payPageOwnerRule` names the cover letter only when one rides in front, never from the Lien window) |
| `lienPayOffer.ts` | 141 | 9 | the pay offer (v2.4713): the day rules, the cents, every sentence; `LienOfferBox` above the footer |
| `lienNoticeRelease.ts` / `lienNoticeReleaseIo.ts` | 138 / 92 | 6 / 0 (mocked) | the conditional release enclosed with a notice (v2.4729): the form, the fields, the paragraph, the page / the draft, the refresh, the void, the issue |
| `lienBillMonths.ts` | 124 | 11 + 21 | the month of a job nobody clocked on (v2.7224, the owner's call of 2026-11-13): `lienStandInMonth` takes the months of its sent, unpaid bills (`lienBillMonths`; a bill's day is the earlier of `billed_at` and `sent_to_customer_at`, in the company calendar; the latest month is the last) and falls back to the creation month (v2.3747) only when no unpaid bill is dated. It comes after approved hours and a day set by hand (`lienClockMonths`). The SQL twin is `lien_bill_months(uuid)`, which the four lien readers call (`month_source = 'bill'`; migration `20261113200000`, bed `lien-bill-months`); the client twins are `buildLienPayRunway` (`bills`, `datedFromBill`), `lienWindowLastMonth` (`job.invoices`, `fromBill`, `standInMonths`), `lienLastWorkDay` (source `bill`) and the legal packet's `legalLastWorkBasis`. The flags named `fromCreation` / `datedFromCreation` / `lastMonthFromCreation` since v2.3747 now mean *a stand-in month* (`monthIsStandIn`), and `fromBill` / `datedFromBill` / `lastMonthFromBill` beside each say which; the words are `lienStandInWords` (*dated from the bill · no clock hours*). A bill is not a record of work, so a paper on a stand-in month is flagged, never held: `lienStandInFlag` is the line on the affidavit pane, the Lien window's Lien affidavit tab, the help sheet (`lienHelpChecks`, *Work month.*) and the notice record (first of its `flags`, so it reads *Ask first*, never *On record*). Since v2.7280 (punch list #358) a person can confirm the stand-in month instead of setting a day: `lienMonthCheck.ts` reads the check off the job row (`jobs_ledger.lien_month_checked_*`), `lienMonthCheckState` says *none · flag · checked* (checked only while the confirmed month is still the stand-in month), and the pane draws the question with **Yes, August is right ›** (the one-line ask → `saveLienMonthCheck`) and **Set the last day of work ›** (`onOpenLastWork`), then the quiet line with **Change ›**; the Lien window, the help sheet (`monthCheck`, a ✓ *Work month.* row) and the notice record (the flag dropped, a note line) read the same check. Tests: `lienBillMonths.test.ts` (the rule), `lienBillMonthsReaders.test.ts` (every reader), `lienOneReading.test.ts` (the row, the window and the paper), `lienMonthCheck.test.ts` (the check and every surface's words) |
| `lienLastWorkJobs.ts` (v2.7208) | 81 | 7 | a job's last-work facts written back into a jobs list already on screen: `withJobLastWork(jobs, jobId, facts)` and `withJobsLastWork(jobs, rows)` return the same array when nothing changed and the same object for every other job, so a host's rows stay mounted; `lienLastWorkFactsOf(row)` cuts a read down to the five columns. `LienDeskPage` and `JobsStagesTab` call it from the Lien window's `onLastWorkSaved(jobId, facts)`; the page also lays the desk's own fresh read of its jobs over the list (a day set on the Notices pane's line). Before it a By date row and a billed row kept the old clock until a reload, because both count from `job.lien_last_work_on` on the jobs list cache |
| `lienLastWorkDay.ts` / `lienLastWorkDayPreview.ts` | 133 / 156 | 9 / 8 | the last day of work set by hand (v2.4676): where the day comes from, the one refusal (a day after today; a day earlier than the clock hours is saved since v2.7447), the patch / what moves before it is saved (v2.4717), with the second look for an earlier day that is far from the hours, before the first month with hours, drops a month a recorded notice or the affidavit names (`lienLastWorkAffidavitMonths`), or puts the affidavit's day in the past; since v2.7193 `lienClockMonths` is the one rule for the months on a job's lien clock (the owner's reading of 2026-11-13: the day set by hand counts, so its month is the last, earlier months of hours stay and later ones are off the clock), read by the Lien window, the affidavit's work period and the preview, and mirrored in the four SQL readers by migration `20261113190000`; `lienHoursAfterHandDay` finds the later hours so the window can say they do not move the day; v2.4735: the Lien window's timeline reads `lien_last_work_on`, its LAST WORK stop carries *change ›* (`LienTimelineStrip` `onChangeLastWork`) opening `LienLastWorkDayLine` `startEditing`, the By date work label opens it (`onOpenLastWork` → `openLastWork`), and every last-day save bumps the Pipeline's lien clocks |
| `lienLastWorkDoor.ts` | 111 | 13 | the press under the timeline's LAST WORK stop (v2.7684): its two wordings, who is offered it, the day the window opens on, and the words after a save or a clear; since v2.8258 the words of the last day as a value in place too (*Set by hand*, the field's name, the line under the open field, and what a hand day goes back to, `lienLastWorkBackTo`); since v2.9392 whether the day's line folds when its window closes (`lienLastWorkLineFolds`); since v2.9468 when the Lien window draws the line at all (`lienLastWorkLineStands`); beside `lienLastWorkDay.ts` and not in it, because that file is mirrored into the edge functions |
| `lienDayValues.ts` | 77 | 22 | the Lien desk's days as values in place (v2.8222, punch list #399): marks a day, a work month and a count of days inside a sentence a lien kernel wrote, and who set the last day, when, and the later hours' last day inside the last-day line's two sentences; `plainSentence` of each answer is the sentence that went in; not mirrored into the edge functions |
| `lienNoticePaneValues.ts` | 85 | 10 | the notice and affidavit panes' amounts, counts and names as values in place (v2.8852, punch list #399): `lienNoticeValues` marks every amount, count and day inside a sentence a lien kernel wrote, `correctionSetValues` who set a claim by hand and when, `wordingLineValues`, `propertyKindLineValues` and `sharedWithValues` the pane's own three lines; `plainSentence` of each answer is the sentence that went in; not mirrored into the edge functions |
| `lienGateRow.ts` | 106 | 7 | an affidavit gate's row (v2.7313): the fact after the label, the door's words and the record it opens, and since v2.8870 `factValues`, the same fact with each value marked by its kind; not mirrored |
| `lienWorkSpan.ts` | 115 | 7 | the period paragraph 5 of the affidavit's earlier form swears (v2.6061; the short form of v2.6855 names months, not days): the first approved day through the last (`jobs_ledger.first_work_date`, migration 20261029190000, trigger-kept beside `last_work_date`), the day set by hand when there is one (since v2.7193 also when approved hours come after it; when later only, before), the first to the last day of the month known as the fallback (today while it runs); `buildLienAffidavitFieldsForJob` (`workDays`, `firstMonth`, `todayYmd`) reads it for the desk and for the Lien window's tab alike — until v2.6061 both swore one day |
| `lienWindowAffidavit.ts` | 100 | 17 | `buildLienWindowAffidavitFields` (v2.6809): the Lien window's Lien affidavit tab (named *Mechanic's lien* until v2.7181) fills the § 53.054 affidavit by the desk's own recipe from the job row, the forecast's months and the GC's row; the last month is the strip's (`lienWindowLastMonth` in `lienTimelineDesk.ts`; for a job with no hours and no day set by hand, the month of its sent, unpaid bills since v2.7224, else its creation month), so the printed paper and the desk's draft are one. `lienWindowClaim` and `lienWindowClaimNotes` (v2.6814): the window's claim is the desk's, what the sent bills still owe (`lienBilledOpen`) less the claim set by hand, on its notice, its affidavit and its recorded amounts, with the lines under it that say where the figure came from |
| `lienDeskAffidavitFields.ts` | 73 | (in `lienWindowAffidavit.test.ts`, `lienStopPaperPages.test.ts`) | `buildLienDeskAffidavitFields` (v2.6814): the desk's one fill of the affidavit from the job row, the affidavit entry, the GC's row, the property and the claim set by hand; the Affidavits pane, the paper preview in `LienDesk.tsx` and a stop's window (`affidavitStopPages`) all call it, after the stop's window was found swearing the job's whole balance; since v2.6855 each also hands over `form` (`lienAffidavitFormForItem` of the entry's desk item) and `filings` (`data.filingsByJob`) |
| `lienAffidavitForm.ts` | 45 | 7 | which form a job's affidavit is drawn on (v2.6855, punch list #305): the desk stores no affidavit words and every draw fills the paper from the job, so a paper keeps the form it was drafted on. A desk item whose `fields` carry `affidavitForm: 'short'` is on the short form, one without the mark on the earlier ten paragraphs through approval and filing, a job with no item on the short form. `lienAffidavitFormForItems` is the Lien window's read (`readLienAffidavitForm` in `lienDeskIo.ts`; the window draws no paper until it lands, and an unread form draws the earlier one with a red line). The Affidavits pane's **Redraw on the short form…** pulls an earlier paper back to a marked draft, which needs approval again. A filing keeps its own form in the fields it stored (`LienAffidavitFields.form`) |
| `lienAffidavitRedraw.ts` | 61 | 6 | the one press that redraws every ready affidavit on the short form (v2.6867): `lienAffidavitRedrawPlan` (ready = Ready to file on the earlier form; held = earlier-form papers in another live pile), the button, the confirm window and the outcome words over `batchWords.ts`; the write is `redrawLienAffidavitShort` / `redrawLienAffidavitsShort` in `lienDeskIo.ts` (one update per paper, the batch keeps going past a failure; `lienDeskIo.redraw.test.ts`), which the pane's own press uses too; the bar sits at the top of the Affidavits list in `LienDesk.tsx` (`data-lien-affidavit-redraw`) |
| `lienAffidavitBatch.ts` | 288 | 14 | the two presses under the redraw bar that re-issue a month's affidavits (v2.6918): `lienAffidavitSendPlan` (ready = a drafted paper in To send (To draft until v2.7327), each with the `submitOutcome` the pane's own **Send for approval ▸** makes through `lienAffidavitSubmitOutcome`; held = a paper nobody drafted) with its confirm words, written by `submitLienAffidavits` in `lienDeskIo.ts` (one update per paper, the batch keeps going past a failure), after which the leader is told once of the papers that now wait for him (v2.7180, `lienAffidavitApprovalTell.ts`); `lienAffidavitPrintPlan` (ready = Ready to file on the short form; held = Ready to file on the earlier form) and `lienAffidavitPrintRun`, one print document with each paper on its own sheet (`filingDocsPrintHtml`) and each job's own copy to file as `lien_affidavit`, as the Lien window's print files it; the fields are `lienDeskAffidavitFieldsFor` in `lienStopPaperPages.ts`, the desk's one recipe; the bars are `data-lien-affidavit-send-all` and `data-lien-affidavit-print-all` in `LienDesk.tsx`; since v2.6930 the print bar names the papers that take a second sheet: `lienAffidavitSheetPapers` is each paper alone as its own Lien window lays it out (`filingDocPrintHtml` with `sheet`), `lienAffidavitSheetNext` the one paper the hidden frame reads next, `lienAffidavitSheetFlags` the lead and one row a flagged job with `filingSheetWords`' own line, a read counting only for the document it was read from; drawn by `LienAffidavitSheetFlags.tsx` (`data-lien-affidavit-print-all-sheets`) over `FilingSheetFrame`, the frame lifted out of `FilingSheetNote.tsx`; the press never waits on a read and never leaves a flagged paper out; since v2.6953 `lienAffidavitPrintRun` takes the batch's help sheet (`lienAffidavitBatchHelpSheet`), prepended to the print and left out of every job's filed copy; since v2.6957 the print plan's `gated` holds the ready short-form papers a gate has closed since approval, left out of the print and named on the sheet with `lienAffidavitGatedReason`; since v2.7021 (punch list #322) `lienAffidavitBatchNoticeRecords` and `lienAffidavitBatchNoticeCopies` (its page count from `lienAffidavitBatchNoticeCopyCount`) build the batch's notice-record blocks and the copies of the notices, which `lienAffidavitPrintRun` prepends after the help sheet and leaves out of every job's filed copy; since v2.7209 `lienAffidavitPrintWords`' foot is the earlier form's line alone, the held papers being the print bar's amber press (`lienAffidavitPrintBar.ts`); since v2.7268 (punch list #353) both presses take the papers the find leaves shown (`LienAffidavitShown`, `lienAffidavitShownEntries`), their labels say *shown* and `lienAffidavitHiddenWords` is the line that counts the ready papers the find hides (`data-lien-affidavit-send-all-hidden`, `data-lien-affidavit-print-all-hidden`) |
| `lienAffidavitPrintBar.ts` | 81 | 8 | the words of the print bar over the Affidavits list (v2.7209), pure: `lienAffidavitPrintBarStatus` (the status line *12 ready to print* with the old sentence as its tip, and for the ready papers a gate holds the amber press *2 held, not in this print*, its tip, the line over the narrowed list and **Show every paper**; null when none is held) and `lienPrintWithChips` (the three tick boxes as chips under *Print with*: **Help sheet**, **Notice record**, and **Notice copies, about N pages** counted by `lienAffidavitBatchNoticeCopyCount`, not drawn at zero); in `LienDesk.tsx` the press sets `affHeldOnlyPicked`, which narrows `affVisible` to `lienAffidavitPrintPlan`'s `gated` papers, lifts a picked pile, and is lifted by a pile chip, a deep link or the strip `data-lien-affidavit-held-only`; the chips keep the hooks `data-lien-affidavit-help-sheet`, `-notice-record` and `-notice-copies` and the stored choices of `lienHelpSheetChoice.ts` |
| `lienAffidavitApprovalTell.ts` | 71 | 8 | telling the leader that an affidavit waits for him (punch list #305, v2.7180), as a notice has told him since v2.4872: `lienAffidavitTellPapers` (the papers of a press that landed in Awaiting Master approval; one a standing rule approved or held, or whose send failed, is left out), `lienAffidavitToldWords` after the pane's **Send for approval ▸** (the notice send's own sentences) and `lienAffidavitBatchToldWords` after **Send N for approval…** (*Malachi's phone has the 12 that wait for approval in one message.*), each with a not-told sentence that carries the reason (`lienTellFailureReason`); the call is `tellLeaderOfLienAffidavits` in `lienDeskIo.ts`, one per press and never thrown, so a failed tell cannot block the send; the leader's words and the batch rule (one message per leader whatever the count) are `lienAffidavitApprovalPush` and `lienAffidavitTellsByLeader` in `supabase/functions/_shared/lienApprovalPush.ts`, shared with `notify-lien-approval` (11 cases in `lienAffidavitApprovalPush.test.ts`); the address `/lien-desk?tab=affidavits&job=…` opens the Affidavits list on that paper (`affSelectedJobId` from `initialJobId`) |
| `lienNoticeOneOff.ts` | 100 | 8 | a § 53.056 notice printed from the Lien window, a set per envelope (v2.7558, the owner's ask of 2026-11-16): the window builds a `RunNotice` with no `signature` key (the desk's signature is bound to its own approved draft, and `null` would hold every envelope), and `lienNoticeOneOffPlan` runs it through the run's own `runEnvelopes`, `runMailing` and `runCopyPages`; `lienOneOffPrintHtml` stacks the help sheet once, then each bundle behind `runDividerHtml` with `runPageFoot`, so a divider's count and amount are read off the pages behind it and the test holds each divider and page equal to `runPacketHtml`'s for the same notice; `lienOneOffFiledHtml` is the sets alone, filed once; the press is `batchWords` (*Print 2 envelopes*, *Print 1 envelope · 1 held ▸*) with a *Reprint envelope N · …* per bundle |
| `lienHelpSheet.ts` | 726 | 34 | the help sheets that print with a lien paper (v2.6953, punch list #314), pure HTML and words: `lienHelpCoverSheetHtml` (one page in front of one paper, the Lien window's **Print for notarization**), `lienHelpBatchSheetHtml` (one page in front of a batch, a row for each paper with boxes to tick, the papers left out with their reason), `lienHelpGuideCopyHtml` over `lienHelpMarkPaper` (the paper's own HTML with a numbered mark beside each blank, the Lien window's **Print a guide copy**, never filed); `lienHelpPaperFromFields` reads the sheet's facts off the affidavit's fields; the box that turns the sheet off is `components/jobs/lienHelpSheetChoice.ts` (a per-computer convenience); since v2.6957 `lienHelpChecks` says what the app checked on a paper (the owner, the homestead mark, the notice behind each sworn month, each `ok` or `ask`) in place of the list a reader checks by eye, the batch sheet counts them (`lienHelpBatchSummary`: *N clear to sign. N wait for the attorney.*) and a flagged row says `LIEN_HELP_BATCH_ASK_LEAD`, *Ask the attorney first.*, once in bold (v2.7192) and then each reason from `lienHelpBatchAsks` as its own sentence in regular weight (a check's `row`: the homestead's, and the notice check's months in one sentence from `lienNoticeCheckRowLine` in `lienAffidavitNoticeCheck.ts`, *Notices for April to July 2026 went late or are not on record.*; a second paper at one property, *This is the same property as paper N.*; the cover sheet and the Lien window keep the check's full lines; the box above the rows names the lead from `LIEN_HELP_BATCH_ASK_RULE`), and a paper with its signing county printed lists three things to write (since v2.7183 the notary's signature and seal are one line on every sheet, `LIEN_HELP_CERTIFICATE_BLANK`, *the notarial certificate*, so the lists are five blanks or three things and the picture's numbers and the guide copy's marks count with them, mark 6 gone; the batch sheet's own short lists draw each name on its own line through `blanksBox`'s `stacked`; the headings count their lists, `lienHelpBatchBlanksTitle` and `lienHelpCoverPrintedCountyTitle`); the county is `lienSigningCounty.ts` (`withSigningCounty`: Settings' `signingCounty` on the issuer, typed over for one print in `LienSigningCountyBox.tsx`, one line since v2.7209: the empty box's grey words are `LIEN_SIGNING_COUNTY_PLACEHOLDER` and `signingCountyTip` sits behind a **?** that opens on hover, focus and a tap and is the box's `aria-describedby`); since v2.6961 the sheets carry a small picture of the paper with numbered spots (`lienHelpPictureHtml`), a row for each county clerk above its papers on the batch sheet (the print is in `lienAffidavitClerkOrder`), who to ask (`lienAskPeople.ts`: the job's master or the dev), lines to write the recording number, the day filed and the mail-by day, a clerk's typed address, fee and hours (`lienCountyClerks.ts` over the issuer's `countyClerksText`), a striped edge, *GUIDE COPY* across the guide copy's paper and a code to the lien guide (`lienHelpGuideCode.ts`); since v2.6994 a second code, **Scan to record**, handed in as `recordCode`: `lienHelpRecordCode(jobId)` opens the job's affidavit tab from a cover sheet, where it hangs from the last step so the box keeps its height, and `lienHelpBatchRecordCode()` opens the Affidavits list from a batch sheet; the steps name the scan when a code is there (`lienHelpAfterSteps`, `lienHelpBatchAfterSteps`); since v2.6996 `lienHelpNoticeSheetHtml`, one page in front of a § 53.056 notice printed from the Lien window's notice tab, redrawn in v2.7558 (the owner's marked-up scan of 2026-11-16): the head `§ 53.056 notice · Job N`, the claim with its cents a size down (`lienHelpMoneyHtml`), the mail-by day large with its weekday beside the days left from the day it printed (`lienHelpMailByWords`: *4 days from now*, *MUST MAIL TOMORROW*, *MAIL BY END OF DAY*, *PASSED N DAYS AGO. ASK BEFORE YOU MAIL.*, the last three white on black), `lienHelpNoticeChecks` (the two mailing addresses, a missing or passed day from `lienHelpNoticeMailBy`, the claim behind each divider, the signature, `ink` with a pen mark when it did not print, the invoices), who to ask on its own line, a box for each envelope that prints matching its divider (`LIEN_HELP_ENVELOPE_MATCH`) and one for each held, `lienHelpNoticeSteps` (lead and sub per step: match each divider, ink only when unsigned, stuff and pull the divider, mail by the day, record with a photo of each receipt, keep the receipts, cards and dividers as the proof a lien and a lawsuit need), and `lienHelpNoticeRecordCode(jobId)` to the notice tab; a notice on the run takes no sheet, since *Today's mail* is its first page |
| `lienNoticeRecord.ts` · `lienNoticeRecordSheet.ts` | 446 · 490 | 30 · 46 | the notice record that prints with a short-form affidavit (punch list #322), pure: `lienNoticeRecord` reads the job's live `notice_53_056` rows into notices (`lienNoticeRecordNotices`, the first mailed first, a row for each copy with its day, method, number and receipt, a copy the record lacks as a row of its own, the office's line on the saved copy (`document_note`, where a receipt and the day of delivery are typed) whole under the notice's copies and closing a copy's delivery record, the notice's own words kept as `snapshot` by `lienNoticeSnapshot`; since v2.7215 a notice whose paper total is more than the job's amount reads *The notice claimed (total) in all, (share) of it for this job*, `lienRecordClaimWords`, and `LIEN_RECORD_TOTAL_IN_ALL` says once whose figure that total is), the sworn months with each copy's standing (off `lienAffidavitNoticeCheck`, so its `flags` are the help sheet's own lines; the page draws no table of them, at the owner's word), the paper's sentences 5 and 6 read against the rows as one line that names no sentence number (`lienNoticeRecordPaperLine`, first in `lines`: *The paper matches the record.* and what it swears, or *The paper and the record differ.*, what each says and one instruction; a proofreading check, never whether a notice was on time), and what the record does not hold (`lienNoticeRecordGaps`, each with the lead that says what to do: *To add, if mailed.* for a copy the record lacks, *To add.* for a thing to type in, *Waiting.*, *To check.*, *No copy prints.*); null on a job contracted with the owner. A record closes on its verdict (v2.7218; `verdict`, last in `recordBody` for both shapes): a grey box at the foot, filled when a month does not stand, that leads with the batch row's own *Ask the attorney first.* (`LIEN_RECORD_ASK`) and then the check's short lines (`flagsShort`, off `lienNoticeCheckShortLines`), and *On record.* (`LIEN_RECORD_ON`) in the same spot with no fill when every month stands; its styles are `.lien-record-verdict` in `LIEN_RECORD_STYLES`, never the cover sheet's black `.lien-help-ask` band. A box at the top of the single page and of a batch's pages says how to read a record (`LIEN_RECORD_HOW`; left off a batch of jobs contracted with the owner). The table of copies has no row of column titles: a notice's band is first, its copies sit under it, and each cell names itself (*Copy to the owner*, *Mailed Sep 22, 2026*, *No.* and the mail number). The pages: `lienNoticeRecordSheetHtml` (one page in front of one paper), `lienNoticeCopiesHtml` (a page for each notice behind it: the delivery record at the top with a big check and the days since it went, then the notice redrawn from its snapshot under COPY), `lienNoticeRecordBatchHtml` (a block for each paper, packed, numbered as the batch sheet's rows). They are help pages: striped, marked not to be filed, in front of the paper and in no filed copy. The boxes are `useLienNoticeRecordChoice` (on) and, for a batch's copies, `useLienNoticeCopiesBatchChoice` (off) in `lienHelpSheetChoice.ts`; a cover sheet in front of a record points at it (`LienHelpExtras.recordFollows`), which is what keeps a sheet with **Ask first** on one page |
| `lienAffidavitNotices.ts` | 96 | 13 | what the short form says about the notices (v2.6855): the months the job's live `notice_53_056` filings name (`months_covered`), kept to the job's own work span by `lienAffidavitMonthsInSpan` since a combined notice stores the whole paper's months on each job, and the day and method of each send to the owner (`sends`), in words (*certified mail on September 22, 2026 and October 14, 2026*); a notice with no owner send on record adds its months and no day, and the paper prints a blank; `lienAffidavitSwornMonths` lives here (re-exported by `lienNoticeDraft.ts`) and since v2.7302 always adds the span's end month, the month of the last day on site, to the noticed months, while `monthsByHand` (v2.7270) stands in for the whole; `lienAffidavitWorkMonths` (v2.7266) is the span's own months over `lienWorkSpanMonths` in `lienWorkSpan.ts` |
| `lienAffidavitNoticeCheck.ts` | 147 | 15 | whether each month an affidavit swears has a notice behind it (v2.6955, punch list #314): `lienAffidavitNoticeCheck` reads, for each sworn month (`lienAffidavitSwornMonths`, in `lienAffidavitNotices.ts` and re-exported by `lienNoticeDraft.ts`), the first day a recorded § 53.056 notice went to the owner and to the original contractor against `noticeDeadlineForMonth`; `lienNoticeCheckLines` is the amber *Ask the attorney before this is filed.* block on the Affidavits pane (`data-lien-affidavit-notice-check`) and the Lien window's tab (`data-lien-window-notice-check`); `lienNoticeCheckRowLine` is the same check in one sentence, the months named once through `noticeMonthsSpanWords`, for the batch help sheet's row, and `lienNoticeCheckShortLines` is the same check in short sentences that still say which copy (*Both copies went late for April to July 2026.*), for the box that closes a notice record. A flag, never a hold: the desk's rule lets a late notice count while the window is open, and what a late notice leaves standing is counsel's; since v2.7266 (punch list #356) the check takes `work` and answers `empty: { work, named }` for a paper that swears no month while a live notice names some (`lienNoticeCheckEmptyLines`: *No recorded notice names a month this job was worked.* and the two lists), a case left since v2.7302 to a job with no last day and no month |
| `lienDeskRun.ts` | 734 | 46 | run notices, `runCoverNoteBlocks`, `runPacketHtml` / `runCopyHtml` / `runEnvelopeHtml` over `runPagesHtml` (since v2.7071 a cover letter's page carries `RUN_COVER_LETTER_CLASS` and prints at `FILING_PRINT_TIGHT_LEADING`, one sheet); since v2.5077 `RunNotice.signature` off the desk item (`RunBuildOpts`: the drawn inks by item, the device user's name) into the form, the cover letter and letter two, so every copy and the GC's courtesy PDF print it; v2.5086: `RUN_UNSIGNED_PROBLEM` in `runNoticeProblems` (*Record the run* refuses while a notice is unsigned), `RunNotice.leader` and `rowFields` for a signature made from the run |
| `lienRunPaper.ts` | 305 | 15 | the run on paper (v2.4971): `runMailing` / `runEnvelopeHold`, `runDocumentWords`, the checklist sheet, the divider, the page foot, `RUN_PAPER_CSS`; since v2.6996 the sheet says the last day to mail (`runEnvelopeMailBy`, `runMailByWords` over each notice's `mailBy`: once at the top when the run has one day, under each row when they differ, in red once passed) and carries a code to the notices guide (`lienRunGuideCode`); since v2.7274 the sheet's row and each divider's ticks say *label on* and the tracking box's hint reads *20 digits from the certified label* |
| `lienRunLabels.ts` | 89 | 4 | the addresses for a certified mail label service (v2.4977): `runLabelRows` over the mailing (paper envelopes only, numbered as the sheet is, `splitCityStateZip` on the last line), `runLabelCsv` in the vendor's columns, `runLabelFilename` / `runLabelSavedWords` |
| `lienRunTakeBack.ts` | 108 | 8 | take back a printed run (v2.4983): the `fields.runTakenBack` line, `canTakeBackItem`, `runPrintedItemIds`, the confirm's words and the ready chip's |
| `lienReminders.ts` | 163 | 11 | the REMINDERS ladder (v2.6515, punch list #262): a sent notice's rung from the courtesy status and letter two's clock, the card's items; the four counts with the names behind them (`buildLienReminders`), `lienReminderRungRule` (v2.6522), the step brief `lienReminderBrief` (v2.6574 to v2.6611, punch list #274) and `lienReminderWhy` (v2.6596) left in v2.7451 with the rail they fed; `paying` on step 2 after the closed, in-flight, held and affidavit's-week branches, the ladder card's second rung *Paying it down* (v2.6611) |
| `lienNextUp.ts` / `lienNextUpSteps.ts` | 631 / 247 | 47 / 13 | the `reminder` rung and the *Reminders* group, the fourth ladder (v2.6515); `lienStepShowingWords`, the *Showing N · step* line's words (v2.6522, gone in v2.6574); `lienStepGroups` (*On this step · On other steps*, with the `step_on` / `step_other` groups), `lienStepName`, `countLienSteps` and `lienStepBrief(on, state)` — the twelve NOTICES, AFFIDAVITS and RETAINAGE rungs' briefs, the REMINDERS rail handed to `lienReminderBrief` (v2.6574 / v2.6577 / v2.6594) — all gone in v2.7451 with the rail; the `promise` action, *Record what they promised*, leading a paying notice's row under Reminders, amber until a promise is on record (v2.6611); *Only you can sign* leads (v2.5087: an unsigned ready notice is the leader's `sign` row, the office's says it waits); To do (v2.4583) and its step rail (v2.4631); the printed notices as one run row, `record_mailing` with *Take back…* (v2.4982); *Only you can approve* first, *Waiting on <leader>* last and `lienNextUpCount` (v2.4985) |
| `lienLeaderTold.ts` | 65 | 11 | what the office reads after it asks the leader to look at a paper (v2.7445), pure: `lienNoticeToldWords` after a notice's **Send for approval** (which way the message reached the leader, or in amber that it did not go, with the reason and *Tell Malachi another way*; the paper is sent either way), `lienTellMissReason` (a 200 from `notify-lien-approval` that sent nothing, by its `message`, `held` and counts), `lienReminderTally` (one call of **Remind** counted: a reminder is done only when a push or an email went, and the affidavits count the function's `told`) and `lienReminderAffidavitLabel`. The asking is `tellLeaderOfLienApproval` and `tellLeaderOfLienAffidavits` in `lienDeskIo.ts`, neither of which throws |
| `lienReminderSchedule.ts` | 76 | 3 | the schedule after a notice (v2.6574, punch list #274): `LIEN_REMINDER_SCHEDULE` and `LIEN_SCHEDULE_TAIL` from the clocks' constants with each day's source, `lienSchedulePct` / `lienScheduleMarks` / `lienScheduleWords` / `lienScheduleSourceLines` for the strip, which § Rules still draws; `lienNoticeTimeline.ts`, one notice's dated timeline (v2.6596, its pause and promise rows v2.6611), left in v2.7451 |
| `lienBilledOpen.ts` / `lienClaimBills.ts` | 74 / 120 | 7 / 6 | the claim is what the sent bills owe (v2.4969/v2.4970), each bill net of what the payment rule says it was paid (v2.5093, `attributeJobPayments`): the client twin of `lien_billed_open()` and the GC run's rows / the bills listed under the claim; the SQL twin's bed is `scripts/pgtest-lien-claim.sh`, case for case with the client's tests |
| `lienNoticeSignature.ts` | 157 | 5 | the leader's electronic signature off the desk item (v2.5077): the draft hash, the row → `LienNoticeSignature` (null while unsigned or stale), the audit line, `L878-…` record ids; the papers' `signature` block takes `signed` and the three renderers draw the frame. Since v2.7437 a paper prints the day alone (`lienSignedWords`) and the statute line: `FilingSignature` has no `auditLine`, so the clock, the way and whose screen stay off every paper and the desk draws them under the notice (`data-lien-desk-signature-record`) |
| `lienSignAgain.ts` | 150 | 18 | Sign it again (v2.7502): when the Ready footer offers to clear a standing signature, the row rule the write filters on, the confirm's words, and `fields.signatureCleared` |
| `lienDeskSignIo.ts` / `lienDeskSignatureInk.ts` | 85 / 47 | 4 / 0 (mocked) | the one sign write (v2.5082): a pressed signature stores no file, a drawn PNG goes under `desk/<item>/` in the release bucket, the seven columns with the draft's hash, `approve` in the same write; at someone else's screen only a drawing / the drawn ink read back, cached per path (`useLienDeskSignatureInks` hands it to the run builders); since v2.7395 `lienSignaturePrintedName` reads the signer's own row at signing and both the sign write and the pen record store his full name (`lienSignatureName` in `lienSigner.ts`) |
| `lienDeskFind.ts` | 79 | 4 | the find box (v2.4721): every typed word must land on the row's words or its hidden street and owner; *n of total*, the empty words, the single match |
| `lienCallerMatch.ts` / `lienCallScript.ts` | 221 / 67 | 7 / 3 | the sent-notice index behind Also sent (`callerIndex`, `findOnDesk`), `callLetterFactsFor`, `practiceCallFacts` / the call window's words (v2.4731): `genericCallFacts`, the opening line, the six openings |
| `gcOnNotice.ts` | 631 | 18 | since v2.7957 a name that ends in a period takes no second one where a sentence of a letter ends on it (`oneClosingPeriod` in `nameClosesSentence.ts`, over the original contractor's name and ours, applied by `defaultGcNoticeCoverLetter`, `paidOutOwnerLetter`, a saved letter read through `counselCoverLetterTemplate`, and `lienRetainageCoverLetter`; no other character of counsel's words moves); `fillCoverLetter`, `letterTwoTemplate`, `affidavitMonthWordFor(propertyKind)` (v2.5031; was the tone-keyed `affidavitMonthWord`) |
| `lienLetterTwo.ts` | 119 | 8 | kinds, `letterTwoIsDue`; since v2.6383 `ownerCalledAt` on every status and `letterTwoWords` for the courtesy's footer |
| `lienOwnerCall.ts` | 268 | 5 | piles A/B/C, call words |
| `lienDeskRetainage.ts` | 258 | 5 | retainage piles/words; `parsePaymentBond` (no direct test) |
| `lienRetainageFacts.ts` | 217 | 19 | the retainage pane's facts as values in place (v2.8299): the choices and words of the contract's state, the retainage and the bond, `retainageDeadlineValues` for the chip, the line under an open field, the two windows that ask first, the words after a save and the four patches; not mirrored |
| `lienDeskAffidavits.ts` | 265 | 18 | affidavit piles and the five gates (`affidavitGates`: owner, legal, contractor, notice, homestead). The owner slot is `ownerGate` (v2.6954, punch list #314): no owner, a public owner (key `public_owner`, `lienOwnerIsPublic` over every name the record gives, filled by `withPublicOwner` from the property rows `useLienDeskData` reads under the affidavits, in light mode too), or the owner. The homestead slot is `homesteadGate` (v2.6937): marked homestead, nobody answered (key `homestead_answer`, a residential property whose `homestead_answered_at` is NULL, the words in [`lib/customers/homesteadAnswer.ts`](../src/lib/customers/homesteadAnswer.ts)), or *Not a homestead*; `withHomesteadAnswer` fills the fact from the property rows `useLienDeskData` reads under the residential affidavits, in light mode too. `contractorAddressGate` (v2.6932, punch list #305) holds a job under a GC while the GC's customer row has no address, its words shared with the Lien window's tab; `withContractorAddress` fills the fact from the GC rows `useLienDeskData` read, and a row nobody read the GC for is not judged. A hold moves a paper not yet sent from To send (To draft until v2.7327) to Needs the property facts, or since v2.7457 to Waiting on its notice (`needs_notice`) when the notice is the one closed gate (`affidavitWaitsOnNoticeAlone`); an approved paper a gate holds stands in Held with its status kept (v2.7449, `lienAffidavitGateHeld`) |
| `lienMonthGrid.ts` | 213 | 5 | the months grid |
| `lienTimelineDesk.ts` | 495 | 56 | `buildLienTimelineFromDesk`, `lienRetainageClockFromDesk` — the second **not named in its test** (it tests `buildLienTimelineFromWindow` and, since v2.7077, `lienWindowDeskNotice`: the job's desk entry read into `{ state, holdUntil }`, which the Lien window's openers pass as `deskNotice` so its header names the step a notice is on; a notice in the mail with no number typed is the timeline's `printed` state; since v2.7187 `lienWindowDeskAffidavit` reads the job's affidavit entry into `{ state, missing, holdUntil }` the same way, passed as `deskAffidavit`, and `buildLienTimelineFromDesk` hands the kernel the entry's pile too, so the header and the desk's own timeline name the step an affidavit is on: to draft, awaiting approval, ready, held, or held by a fact; since v2.9505 (finding 1022) `lienAffidavitDraftStands` says a draft stands, a live `drafted` paper in the pile ready to send, the adapter carries `drafted`, and the Lien window and the job's History strip (`useJobLienTimeline` over `useJobLienDeskEntry`) read *Send the affidavit for approval* where one read *Draft the affidavit* and the other *File the affidavit*; since v2.9522 (finding 1035) `LienInstrumentsModal` carries `drafted` through its memo to `buildLienTimelineFromWindow`, so the window opened from the Board reads it too) |
| `lienTimelineBook.ts` | 241 | 9 | print grid |
| `lienDeskGates.ts` | 286 | 20 | the four gates + verdict (since v2.6954 gate 1's public-owner test is `ownerIsPublic` when the desk hands it, every name on the property record through `lienOwnerIsPublic`, else the printed name's `ownerKind`); the fifth, *Nothing billed*, drawn only when it blocks (v2.4969); the blocked footer's sentence (v2.4797), the chip and affidavit words (v2.4806); since v2.5031 an unset kind's gate 3 says residential dates are shown (`propertyKindClockWords`, `propertyKindRuleWords`), the clock every reader runs (`lienCommercialClock` in `lienDeadlines.ts`, `lien_notice_deadline` / `lien_filing_deadline` in SQL) |
| `lienPageExport.ts` / `…Io.ts` | 131 / 106 | 10 / 9 | one page of a notice exported alone (v2.7432): per page key the recipe the run uses for that part (`lienExportRecipe`), the file's name, the draft line until the notice is approved and where it sits (`lienExportDraftStamp`), and what a download files / makes the page with that builder, then titles the finished PDF and stamps the draft line on it with pdf-lib, so neither builder changes (`lienPageExportBlob`), and opens a PDF in a new tab (`openPdfInNewTab`) |
| `lienPublicProperty.ts` | 275 | 16 | *Is this public property?* (v2.7439): the answer on the property record over the name guess (`lienPropertyIsPublic`), the jobs off the lien path and the jobs that ask (`lienJobIdsOffLienPath`, `lienJobIdsAskingPublic`, which `useLienDeskData` applies where its lists are built, beside `lienJobIdsOffDesk`), what already went out on a job, and the words of the bin, the Board's line and the window that follow; the answer is four columns on `customer_addresses` (`lien_public_answer` and its at / by / reason, migration `20261116221500`, v2.7436), derived per job and never copied to one, read and written by `lienPublicPropertyIo.ts` (`readLienPublicProperty`, `setLienPublicAnswer` → `set_property_lien_public_answer`) |
| `lienJobPathWindow.ts` / `lienJobPathIo.ts` | 119 / 100 | 8 / 0 (mocked) | *Take this job off the lien path?* (v2.7526): the window's words, what each press does and each toast / the job's read and the one write |
| `lienJobPath.ts` / `lienOffPathBin.ts` | 66 / 104 | 7 / 8 | *Is this job on the lien path?* (v2.7521): the job's own answer (`jobOffLienPath`, `lienOffPathJobIds`, `lienJobPathStanding`), read through `jobOffLienDesk` in `lienInKind.ts` by every reader of the desk's jobs / the bin's rows and the Lien window's note (`buildLienOffPathBin`, `lienOffPathSinceWords`, `lienOffPathWindowNote`) |
| `lienBinFold.ts` | 40 | 6 | the fold on the Board's two boxes under the lien affidavits (v2.7833, punch list #390): the header's line from either bin (`lienBinFoldLine`, the jobs counted in words and the rows' chips counted) and the press's words (`lienBinFoldPress`); it reads the bins and changes neither kernel, so the edge functions' copy of `lienPublicProperty.ts` is untouched |
| `lienClaimCorrection.ts` / `…Io.ts` | 122 / 74 | 7 / 0 (mocked) | hand-set claim math / writes, and the one-job read the Lien window makes (`readLienClaimCorrection`, v2.6814) |
| `lienProperty.ts` | 131 | 12 | owner + property resolution |
| [`countyWords.ts`](../src/lib/jobs/countyWords.ts) | 18 | 3 | a county's name said once (v2.9301, finding 877), the one place the word *County* is added: `countyWords` answers `Hays County` whether the county was typed `Hays` or `Hays County`, and `countyBare` answers `Hays` for a paper that prints the word itself; read by the path's affidavit stop, the *Releasing:* line, the payoff row, the filing batch's clerk line, the doc number's card, the desk's gates and run, the affidavit, the release, the served copy, the courtesy notice, the help sheet and the stop's evidence, and nothing saved is changed |
| `propertyKind.ts` / `propertyKindWrite.ts` | 47 / 49 | 4 / 0 (mocked) | kind words, shared property / write |
| `rollMailingLines.ts`, `lienWord.ts`, `forecastWorkMonths.ts` | 59, 134, 311 | 6, 10, 11 | owner envelope, spoken word and `lienFyiStrip` (v2.5028; the leader's title-bar line it fed left in v2.6569 — the strip stays for the word-record card), month labels |
| `lienFilingDocuments.ts`, `demandLetter.ts`, `legal/legalAsks.ts` | 1,331, 1,425, 325 | 41 (+12 pdf), 54 (+8 pdf), 9 | paper HTML (since v2.7086 a demand letter whose fields carry `layout: 'letter-first'` runs to its signature before a `pageBreak` block, with the statement of account, the notice history and the enclosures behind it, its one pay code in the amount box (`amountBox.code`), in the PDF, the HTML and the plain text, and fields with no mark draw as they were sent; since v2.7080 the demand letter's PDF follows the same rule: `buildDemandLetterPdfBlob` redraws a letter that runs past one page down `DEMAND_LETTER_FIT_STEPS`, and letter-first counts the pages through the signature only; since v2.7071 a paragraph that opens with a bullet is drawn indented with the mark hanging, on screen, in print and in the PDF (`filingBulletBody`), and `filingDocPdfBlob`'s `fit: 'one-page'` redraws a letter that runs past one page down `FILING_FIT_ONE_PAGE_STEPS`, closer lines first and the type never under 10 point; since v2.7010 the short form's county blank prints plain: the *(where signed)* note of v2.6952 is gone, the help sheet names the county, and a `note` on a kept `jurisdiction` block is never drawn; since v2.6957 a paper whose fields carry `signingCounty` prints that county on both county lines with no blank; since v2.6855 `buildLienAffidavitBlocks` draws the form its fields name: `form: 'short'` is the short form of punch list #305 — seven paragraphs under a GC, four on a job contracted with the owner, each an item of § 53.054(a) as the app reads it, no letterhead and no reference strip, the county above the opening left for the notary, a printed-name line under the notary's signature (`notarial.printedName`), and since v2.6884 the § 53.254(f) notice above the title when `homestead` is set (`HOMESTEAD_AFFIDAVIT_NOTICE`, a `topNotice` block: bold, centred, 12 point in the HTML and the PDF) — and fields with no mark draw the ten paragraphs every paper carried before, so a stored snapshot draws as it was filed; counsel has not answered, so the wording sits in the one function `buildShortLienAffidavitBlocks`; since v2.5077 the signed frame on the page, in the PDF and in plain text when the `signature` block carries `signed`; the cursive face loads only when a page has a pressed signature; since v2.6810 the print page has zero margins so the browser's header and footer have no room, its own margins repeat on every page, and a signature keeps on one page with the statement above it and the notary's block under it, in print and in the PDF — `filingKeepTogetherRuns`; since v2.6895 the short affidavit prints at the PDF's leading, `FILING_PRINT_TIGHT_LEADING` through `lienAffidavitPrintOptions`, so a short paper is one sheet in print as it is in the PDF, and one still too long (a homestead paper with a long legal description) moves its closing whole to page 2; since v2.6896 the Lien window says under the print press when an affidavit or a release takes a second sheet and where its closing landed — `FilingSheetNote` lays the paper out in a hidden frame as wide as the sheet, `filingDocPrintHtml` with `sheet`, and `jobsDocuments/filingSheetBreak.ts` walks the keep-together runs down the sheets), dates/money words, counsel sign-off |

**Still inline (move to `src/lib/jobs/*` + tests):**

| Candidate | Where | Target |
|---|---|---|
| The draft footer's state and why ladder | `LienDeskDraftFooter.tsx` (`stateWords`, `stateWhy`) | `lienDeskDraftFooterWords` in `lienDesk.ts`: one source for what the office is told |
| `askReason` | 1365–1371 | `lienAskReasonFor(entry, data, promise)` in `lienDesk.ts` |
| `visibleAll` and the Missed lens | 660–666 | `lienDeskVisible(entries, pile, filter)` (the lens rule is load-bearing) |
| `lastSentAt` | 1193 | `lastSentAtFor(items, jobId)`: it feeds `claimGate` and the carry strip, a money gate |
| GC open total | 1373–1376 | `gcOpenOnDesk(entries, gcId)` |
| `noticeFields` merge | 1226–1229 | `mergeNoticeFields` in `lienNoticePreview.ts`: the live claim over a stored draft's |
| `paperMarks` | 1248–1265 | `lienNoticePaperMarks` in `lienNoticePreview.ts` |
| `draftFields` | 1336–1351 | `buildDeskDraftFields(…, nowIso)` in `lienNoticeDraft.ts` |
| `monthCards` | 1910–1927 | `lienDeskMonthCards` in `lienMonthGrid.ts` |
| `openBookRow` routing | 1991–2008 | `bookRowTarget(row, data)` in `lienTimelineBook.ts` |
| `actOnNextUp` routing | 963–1037 | a kernel that names the target, and a thin switch over the setters |
| The attorney's letter: door predicates and `startTwo`'s fields | 2494–2546 | `lienLetterTwo.ts` |
| `paperFactsFor` | 862–880 | `lienPaperGaps.ts` |
| Pile-order constant | `PILE_ORDER` 290 | derive from `LIEN_DESK_PILES` (the same order today) |
| `affidavitDeadlineWords` | exported from `LienDeskAffidavitPane.tsx` | `lienDeskAffidavits.ts` |

Out of that list since the first map: the row's deadline words (`lienDeskDeadlineWords`), the sent packet's facts (`lienSentPacketFacts`, with `jobBalance` under a test), the chip colours (`lienDeskRowStyles.ts`) and the job label (`lienDeskJobLabel`).

---

## Recommended extraction order (value ÷ risk)

**Done on 2026-11-17, thirteen cuts, each a move with the desk's render test unedited:**

| Cut | Version | What moved | Desk after |
|---|---|---|---|
| 1 | v2.7571 | To do and the Board's logic → `useLienDeskBoard` | 5,103 |
| 2 | v2.7583 | The Retainage list → `LienDeskRetainageList`, `lienRetainageListView` | 5,052 |
| 3 | v2.7585 | The Affidavit list and its batch presses → `useLienDeskAffidavits`, `LienDeskAffidavitList` | 4,718 |
| 4 | v2.7586 | The title bar's fit, tabs and GC picker | 4,622 |
| 5 | v2.7588 | The Board's windows → `useLienDeskWindows`, `LienDeskWindows` | 4,544 |
| 6 | v2.7590 | `run`, `busy` → `useLienDeskRunner` (step 7 of the first map's twelve) | 4,532 |
| 7 | v2.7591 | The sent footer, its forms, its facts (steps 2 and 8) | 4,394 |
| 8 | v2.7593 | The awaiting, ready, printed and held footers | 4,133 |
| 9 | v2.7594 | The draft footer (step 11) | 3,963 |
| 10 | v2.7608 | The Monthly notices list | 3,821 |
| 11 | v2.7611 | The signing code and the pay page | 3,717 |
| 12 | v2.7614 | The wording editor and the preview window (step 10's handlers) | 3,597 |
| 13 | v2.7619 | The notice pane's JSX (step 12) | 3,019 |

Each cut's fragment in `docs/recent-features/` says what moved, what stayed and why.

**Next, by value over risk:**

1. **`useLienDeskPapers`** (region N, 834–941 and the two mounts): about 135 lines and four state values, with nothing else writing them.
2. **A test for the affidavit pane** (`LienDeskAffidavitPane` 880 lines): it has none of its own, where the retainage pane has had one since v2.8299.
3. **The sent notice's three doors as one component**, then the owner's call, the courtesy notice and the call script (2892–2980): about 170 lines.
4. **Stage A from the list above**, starting with `mergeNoticeFields` and `lienAskReasonFor`: small, and each pins a rule under a test.
5. **`actOnNextUp` as a kernel**, so the router is a switch.
6. **The pane's sub-components** (the strip, the leader's card, the gate details, the standing-rule box), each taking the few names it reads, to shrink the 117-name context.
7. **The three panes adopt `useLienDeskRunner`** in place of their own `busy` and `run`.

Not recommended: a hook around the selection context (C).
It would hand about sixty names back and move no dependency.

How a cut is checked: `LienDesk.render.test.tsx` with no edit, a narrow typecheck and lint, a test for the moved piece, then the full typecheck and every lien test before the PR.
Keep every `data-*` attribute through a move, since the render test finds its nodes by them.

---

## Hazards

- **Money on a statutory form:** the notice claims `claimed.claim` (1194).
  `noticeFields` 1226–1229 **always writes the live claim, split and retainage over a stored draft's** (v2.3682): keep that precedence.
  `claimGate` 1196 forces the leader's approval over any rule, and blocks the spoken word unless the channel says he is present (`wordRecordBlock`, `lienWord.ts`).
- **One balance since v2.7530:** the notice, the sent footer's *GC paid*, its doors and the courtesy notice all read what the sent bills still owe (`selected.openBalance`, `jobBalance` in `lienSentPacketFacts`).
  The ask to counsel still formats it with `Math.round` and `toLocaleString`, not `formatUsdNoCents` (`LienDeskSentFooter.tsx`).
- **Legal consequences:** *Note it as missed* writes a `missed` row (`noteMissed` 1353).
  The leader's Sign and approve from a draft saves the draft, saves the offer and signs with the approval, without sending for approval first;
  `LienDeskDraftFooter.render.test.tsx` pins that order.
- **Role gates (the client mirrors the database):** `isLienLeader` = dev | master_technician.
  `isLienOffice` = dev | master | assistant | controller.
  `canSendLienOnWord` = dev | assistant | controller, deliberately not the master.
  On the server, `job_lien_desk_items` has `*_office` policies and a dev-only delete, the trigger `job_lien_desk_items_guard` holds that an approval needs a leader and the word needs a note and a channel, and `set_customer_lien_notice_policy` raises unless dev or master.
- **Cross-window messaging:** the preview is opened without `noopener` so it can post back.
  `useLienNoticePreview` checks the origin, the source window, the job and the lock before it layers an edit on or saves, and assigns the handler into a ref on every render.
  `useLienPaperEditors.render.test.tsx` holds each check.
- **A box placed against the paper:** `startEdit` (`useLienWordingEditor`) measures against `paperRef`, so the input stays inside the paper's `position: relative` container, in `LienDeskNoticePane`.
- **State lost when a child leaves the screen:** a moved list or footer unmounts when a phone opens a row or the view changes.
  Keep such state in the desk, or in a hook the desk calls.
- **A global can stand in for a missing prop:** Node's types declare `gc` and the DOM declares `find`, so a moved body that reads one without receiving it still compiles.
  Walk the compiled program for names that resolve to a `.d.ts` global before a move ships.
- **A moved line is a written line:** `check:empty-words` reads a moved sentence that opens on No or Nothing as a new empty state.
  One that is not an empty list is named as a constant in its kernel (`LIEN_GC_PICKER_NOTHING_LEFT`, `LIEN_APPROVE_NO_MAIL_BY`, `LIEN_GC_GATE_NO_ADDRESS`).
- **Effects whose deps make a move risky:** the selection effect 702–721 (keyed on the visible ids joined, lint disabled), the find's single hit 694–698 (lint disabled), the reset 1138–1172, the offer from the item 1121–1124 (lint disabled), `paperEntries` 886–941 and `coverBlocks` 1314–1328 (lint disabled), the autosave 1426–1450 (lint disabled, with the reason written).
- **Footer homes:** the notice's footer is portalled into the pane's last section on a computer (2632).
  The affidavit and retainage panes write theirs into a slot through a callback ref;
  turning that back into handed-up state recreates a render loop.
- **Non-null assertions:** `monthGrid!` (`LienDeskNoticePane.tsx`, safe because the pane draws it under `selected`, which implies `data`), `legalSignoff!` and `data!.mailPiecesByFiling!` (`LienDeskSentFooter.tsx`), and three in the desk at 2048, 2070 and 2879.
- **No realtime:** the desk re-reads only through `onChanged`.
  A write elsewhere is invisible until then.
  `LienDeskOwnerPane` and the affidavit and retainage panes write on their own and call `onChanged` themselves.
- **The address:** `lienDeskFromSearch` in `lib/lien/lienDeskRoute.ts` parses it and `LienDeskPage` lands it through the `initial…` props and the three doors.
  This file reads no URL.

---

## The copies packet as a file

`npm run lien:packet` writes the PDF that the press on **Filed liens: copies to mail** would print, so a session can show the packet before anyone prints (v2.7930).
It is one read-only step from any checkout: `npm run lien:packet -- --out <file.pdf outside the repo>`, then show the file.
With no `--out` the file goes under the computer's temporary files, and the command prints the path.
Job numbers after the flags hold the file to those liens, as in `npm run lien:packet -- 2340 2351`.
A job answers to its HCP number or its Click number.
`--no-letter` prints the stamped copies alone, `--alone <job numbers>` prints a saved copy the window holds as more than one lien, and `--marks` prints a mark for each page.
The command says which liens are in the file with their pages, which were held with the reason, and which numbers asked for are not on the list.
Nothing in it is a second drawing of the print.
The rows are the desk's own read: `scripts/lien-packet/run.ts` renders `useLienDeskData` unchanged in a jsdom page, signed in as the dev (`scripts/lib/paySession.ts`).
Each saved copy comes through `loadLienSavedCopy`, and the file is `buildLienServeRun` with `autoPrint: false`.
`scripts/lien-packet/start.ts` hands in the keys from the main checkout's `.env.local`, as the walk's starter does, so a fresh worktree needs no setup.
The pure half is [`lienPacketPreview.ts`](../src/lib/jobs/lienPacketPreview.ts): the flags, `pickLienPacketJobs`, `lienPacketOutRefusal`, `lienPacketRequestRefusal`, `lienPacketReport` and `lienPacketPageMarks`.
The command writes nothing to the database: it never calls `printLienServeRun` or `fileSentCopy`, and every request passes `lienPacketRequestRefusal` first.
The fence lets a table be read and never written, lets the desk's `list_…` readers be called, and asks `drive-link` for `read` alone.
A request the fence refuses, or a row read that did not come back, stops the command with no file.
The file holds customers' names and addresses, so an `--out` inside the repo is refused and the file is written for its owner alone (mode 600).
The file is today's print: each letter carries today's date and each lien's mail-by day is read against today.
A file held to some job numbers has a mail sheet of its own, so it is a part of the press's print and not the whole of it.
The command reads as a fresh browser does: ZZ test jobs are hidden, the letter box stands ticked, and no saved copy is said to be one lien alone.
To check a build against the window, open the window in the dev server, run `lienPacketPageMarks` over the stack `buildLienServeRun` builds there, and compare with the command's `--marks`.
On 2026-11-19 the two agreed on all 68 pages of an eleven-lien run.

## Neighbours (not mapped here)

**Extracted children of this desk**, with sizes at the anchor.
The line is where the desk mounts or calls each one.

| File | Lines | In the desk at | Own test |
|---|---|---|---|
| `LienDeskRunModal` | 1,429 | 2982 | render 82 |
| `LienDeskCalendarTab` | 1,326 | the view switch, 2787 | render 40 |
| `LienDeskAffidavitPane` | 880 | 2286 | none (the desk's render test) |
| `LienDeskNoticePane` | 750 | 2235 | render 2 (the desk's render test draws it whole) |
| `LienBoard` | 594 | 2781 | render 21 |
| `LienDeskNextUp` | 593 | 2785 | render 42 |
| `useLienDeskBoard` | 412 | 778 | render 5 |
| `LienDeskRetainagePane` | 585 | 2608 | render 21 |
| `LienNoticeSignLine` | 381 | 2459, 2465 | render 6 |
| `LienDeskLeaderFooters` | 365 | 2553–2559 | render 10 |
| `useLienDeskAffidavits` | 277 | 1658 | 5 in `LienDeskAffidavitList.render.test.tsx` |
| `LienDeskNoticeList` | 276 | 1779 | render 6 |
| `LienDeskAffidavitList` | 254 | 2262 | render 8 |
| `LienDeskDraftFooter` | 236 | 2551 | render 6 |
| `LienDeskTimelineTab` | 222 | the view switch, 2812 | render 6 |
| `LienPaperPreviewOverlay` | 192 | 2720 | render 4 |
| `LienOwnerCallDialog` | 183 | 2912, 2971 | none (the desk's render test) |
| `LienDeskSentFooter` | 169 | 2562 | render 5 |
| `LienOfferBox` | 169 | 2469, 2472 | render 4 |
| `LienPenSignaturePane` | 164 | 2387 | render 2 |
| `LienDeskWindows` (and the seven windows it draws) | 159 | 2743 | render 6 |
| `LienDeskJobScreen` | 148 | 2863 | render 4 |
| `useLienDeskPayPage` | 140 | 1332 | 4 in `useLienNoticeHooks.render.test.tsx` |
| `LienCallScriptModal` | 139 | 2949 | render 2 |
| `LienDoNowBar` | 133 | 2782 | render 5 |
| `LienPaperGcWindow` / `LienPaperPropertyWindow` | 133 / 232 | 2775, 2777 | `LienPaperFixWindows` render |
| `LienDeskShare` | 128 | 2606, 2688 | render 13 |
| `LienDeskRetainageList` | 125 | 2326 | render 5 |
| `useLienNoticePreview` | 123 | 1628 | 7 in `useLienPaperEditors.render.test.tsx` |
| `useLienPaneHeads` | 119 | 2104 | render 3 |
| `LienDeskFindBox` | 114 | 2783 | render 3 |
| `useLienTimelineBook` | 106 | 538 | render 4 |
| `LienPileHeads` (`useLienPileHeads`, `LienPileHead`) | 102 | 1777, 2260, 2324 | none |
| `LienCourtesyWindow` | 99 | 2923 | render 3 |
| `useLienWordingEditor` | 98 | 1289 | 4 in `useLienPaperEditors.render.test.tsx` |
| `LienRulesDoor` | 84 | 1651, 2686 | render 5 |
| `LienNoticeAlreadyWent` | 70 | 2412 | render 3 |
| `LienDeskGcPicker` | 63 | 2711 | 5 in `LienDeskTitleBarParts.render.test.tsx` |
| `LienDeskViewTabs` (`LienDeskPaperTabs`) | 63 | 2676, 2698 | 4 in `LienDeskTitleBarParts.render.test.tsx` |
| `LienDeskMoreSheet` | 50 | 2690 | render 4 |
| `useLienCodeSigner` | 40 | 1184 | 4 in `useLienNoticeHooks.render.test.tsx` |
| `useLienDeskTitleBarFit` | 40 | 1731 | none (`lienDeskTitleBar.test.ts` holds the rule) |
| `useLienDeskRunner` | 34 | 407 | render 5 |
| `LienCallerDoor` | 26 | 1652 | none (the desk's render test) |
| `useLienSentFooterForms` / `useLienDeskWindows` | 24 / 24 | 569 / 831 | through `LienDeskSentFooter` and `LienDeskWindows`' tests |
| hooks `useLienDeskData` / `useLienJobSuppliers` / `useNoticeReleases` / `useLienDeskSignatureInks` | 686 / 146 / 42 / 39 | the page / 624 / 629 / 627 | 19 across its test files / none / none / none |

Drawn inside `LienDeskNoticePane`, not by the desk: `LienTimelineStrip` (845), `LienStopPaperWindow` (366), `LienDeskMonths` (336, `LienDeskMonths.render.test.tsx` 6), `LienDeskOwnerPane` (255), `LienClaimBox` (181, its read view in that test), `LienDeskGates`, `LienEnvelopeCard`, `LienJobSuppliersCard`, `LienLastWorkDayLine`, `LienLastWorkDayWindow` (68, the last day set from under the strip's LAST WORK stop, v2.7684), `LienClaimBills`, `LienJobHeading`, `LienStepRow`, `PropertyKindSwitch`.

**Large sibling Lien surfaces** (candidates for their own maps):

| File | Lines | Mounted by | Relation to the desk | Test |
|---|---|---|---|---|
| [`LienInstrumentsModal.tsx`](../src/components/jobs/LienInstrumentsModal.tsx) | 1,623 | JobsStagesTab | the "Lien window" — `onOpenLienInstruments` / `onOpenLienAffidavit` land here | render 12 |
| [`GcOnNoticeModal.tsx`](../src/components/jobs/GcOnNoticeModal.tsx) | 1,231 | JobsStagesTab | Put a GC on notice (`onPutGcOnNotice`, `?gcnotice=`) | render 8 |
| [`LienReleaseModal.tsx`](../src/components/jobs/LienReleaseModal.tsx) | 1,607 | six mounts, listed in its own map | releases (timeline tail); mapped in [`LIEN_RELEASE_MODAL_ARCHITECTURE.md`](./LIEN_RELEASE_MODAL_ARCHITECTURE.md) | five render files, counted there |
| [`LienFilingTabs.tsx`](../src/components/jobs/LienFilingTabs.tsx) | 2,254 | LienInstrumentsModal | the Lien window's filing tabs; on a phone its record steps are sheets on [`LienRecordSheet`](../src/components/jobs/LienRecordSheet.tsx); under each row of *Filings on this job* it draws **What went out** (`LienFilingMailProof`, the job's mailed copies read by `readJobMailedCopies`), which replaced the row's own saved copy link and receipt links in v2.7691, and since v2.9407 a filing with a saved copy and no such block, a release of record by `lienFilingHasMailProof` (`lienMailProof.ts`), draws the link on its own line (`documentLinkWords`); **Enter mail numbers…** (*Record service…* until v2.7816) keeps each mailed copy's certified mail number and receipt photo in the filing's `sends` (`src/lib/jobs/lienServiceProof.ts`) and is offered in front of the gate list too, since a paper on file is served whatever hold has closed since; since v2.7516 the § 53.056 tab takes `deskNoticeState` / `onOpenDeskNotice` from `LienInstrumentsModal` and draws `lienWindowPrintNote` (`src/lib/jobs/lienWindowPrintNote.ts`, `data-lien-window-desk-note`) when the desk holds the job's approved or printed notice, since a print from the tab is a new copy with no signature; since v2.8567 it draws [`LienVoidedByHandRecords.tsx`](../src/components/jobs/LienVoidedByHandRecords.tsx) for a dev alone, the folded line *Voided by-hand notice records · N* with **Delete…** on a voided by-hand notice of a ZZ test job that nothing points at (`lienByHandRecordDelete.ts`, `lienByHandRecordDeleteIo.ts`), which since v2.8644 takes the record's line on the job's Activity with it through `delete_test_lien_notice_record`, and under it on a ZZ test job the line *Activity lines of deleted notice records · N* with **Clear…** (`delete_test_lien_notice_stray_lines`); since v2.8680 it draws [`LienVoidedRecords.tsx`](../src/components/jobs/LienVoidedRecords.tsx) above that, for a dev on a ZZ test job alone, the folded line *Voided records · N* with **Put back…** on a voided record of any kind (`lienFilingUnvoid.ts`, `lienFilingUnvoidIo.ts`), which clears the void and puts back the desk paper the void moved through `unvoid_test_lien_filing` | render 12 |
| [`LienServeWindow.tsx`](../src/components/jobs/LienServeWindow.tsx) | 734 | LienDesk | **Filed liens: copies to mail** (punch list #366): every filed, unserved affidavit in one window, opened by a To do serve row when two or more owe their copies (`actOnNextUp`, `serveJobs`). The top half prints the stack behind a mail sheet and files each job's papers as `lien_affidavit_copy`. Since v2.7943 a lien's job number there is `effectiveJobLedgerNumber` (the HCP number, else the Click number) in `serveJobOf` and in **Add the stamped scans**' `lienScanTargetsFromDesk`, so a job made in the app carries its number on the cards, the mail sheet, the kept copy's title and file name, and in the stack's order. Since v2.7916 the copy in each envelope is the clerk's stamped scan, the filing's saved copy with every page, and the print is one PDF: `src/lib/jobs/lienServePackets.ts` plans it in two steps (`lienServePlan` off the rows, then `lienServePlanRead` over what reading each saved copy found, with `lienServeRunWords` over `batchWords` and `lienServeMailSheet` for the sheet's words), `useLienCopyReads.ts` reads each saved copy as the window opens through `lienStampedCopyIo.ts` (`drive-link`'s `read`, then `inspectLienCopy`), `lienStampedCopy.ts` holds the rules (`lienCopySource`, `lienCopyKind` by the file's own bytes, `lienCopyDoubt` past three pages or 4 MB, the `copy_` holds, `lienStampedPrintSnapshot`), `lienServePdf.ts` builds each lien's papers as a PDF of their own with the scan's pages copied as they are (`buildLienServeJobPdf`), and since v2.7917 marks that file and the stack `Duplex /Simplex` and `PrintScaling /None` (`printAsItIs`, a hint the screen repeats as **Print on one side of the paper**, `LIEN_SERVE_WORDS.oneSide`, so a two-sided print cannot put the next envelope's letter on the back of a stamped page), draws the sheet (`drawLienMailSheet`: the name and address in the last column with the name fitted to one line and the address on the envelope's two lines from `lienEnvelopeAddressLines`, and under each envelope's line five boxes of four digits for its certified mail number) and stacks them (`buildLienServeStackPdf`) with a divider page in front of each envelope (`drawLienEnvelopeDivider` over `lienServeDivider`: the envelope's number on the sheet, *Do not mail this page*, and the envelope's face to copy by eye; the dividers are in the stack alone and never in a lien's kept file; since v2.7964 each divider and the mail sheet carry a code, `lienServeMailLink` drawn by `drawCode`, that opens the desk's `&copies=<job id>&to=owner|contractor` door on that envelope's number box, or `&copies=1` on the list; on a code's landing, while the lien is not mailed, the envelope the code named says as its first row which day its first number records (`LIEN_SERVE_NUMBERS_WORDS.codeDay`, `data-lien-serve-code-day`, inside that envelope since v2.8021 so a phone shows it beside the number box, at the top of the lien's card until then)), and `lienServePrintIo.ts` opens the tab inside the click and keeps each lien's own PDF on its job with the scan's file id and SHA-256 (`printLienServeRun`). A lien with no saved copy, a typed link, a file the app cannot read or a file that is not a PDF, a JPEG or a PNG is held with its reason and its door while the rest print, and nothing is drawn in a stamped copy's place; the bottom half takes the day and each certified mail number, and since v2.7846 saves everything by itself with no Record press: a number or a receipt is kept on its filing's `sends` the moment it is added (v2.7688, `lienSendsWithProof`, written by `lienReceiptKeepIo.ts`), a *Mailed* tick writes the day at once and an untick takes it back (`lienServeNumbers.ts`: `lienServeNumberTicks`, `lienSendsWithMailedDay`, written by `lienServeMailedIo.ts`), and a mailed lien that lacks a number or a receipt stays under **Mailed** (`lienServeMailedJobsFromDesk`); each card shows the lien's document number, county, day filed and stamped lien with **Change** (`lienDocNumber.ts`: `lienDocCheck`, `lienDocShape`, written by `lienDocNumberIo.ts`), and the receipt press asks about a file that looks like the lien (`lienReceiptDoubt`) | render 36 (+2 in `LienDesk`) · kernels 19 / 14 / 12 (`lienServePackets`, `lienStampedCopy`, `lienServePdf`) |
| [`LienServeCopiesPress.tsx`](../src/components/jobs/LienServeCopiesPress.tsx) | 179 | LienFilingTabs | **Print the copies to mail** on a filed, unserved affidavit (punch list #366): the copies window's own run of one lien since v2.7916 (`lienServePlan`, `useLienCopyReads`, `lienServePlanRead`, `printLienServeRun`), each envelope's cover letter from `src/lib/jobsDocuments/lienServedCopy.ts` over the filing's own fields (`src/lib/jobs/lienServeFacts.ts`) and the clerk's stamped copy behind it, filed on the job as `lien_affidavit_copy`; a filing with no recording number is held and takes the number there, one with no stamped copy the app can print is held with its reason (since v2.9496, finding 1026, each act under a held filing names its own thing, the owner's mailing address or the GC's, where two said *it*: `lienServeHoldActs`), and a filing that keeps no fields prints its stamped copy with no letter (`lienServeLetterDrawable`); the amber line reads `LIEN_SERVE_LETTER_READ_BY_COUNSEL`, the copy's own flag having gone with the redrawn page | render 11 · kernels 21 / 5 |
| [`LienFilingBatchWindow.tsx`](../src/components/jobs/LienFilingBatchWindow.tsx) | 424 | LienDesk | **Back from the clerk: record the filings** (v2.7856): every lien in Ready to file on one line each, recorded as filed the moment its document number is typed. `src/lib/jobs/lienFilingBatch.ts` lists them (`lienFilingTargets` over the desk's affidavit entries and `lienDeskAffidavitFieldsFor`), checks a number (`lienFilingCheck` over `lienDocCheck`), builds the Lien window's own row (`lienFilingPayload`) and sends the clerk's files to their liens by name (`lienFilingFilesPlan`, `lienDocNumberFromName`); `lienFilingBatchIo.ts` reads that no live filing is on the job, inserts, marks the desk item (`syncLienDeskAfterRecord`) and saves the stamped file (`saveLienScans`). Opened by `filingsOpen` in `useLienDeskWindows`: a line under the print on the Board's Ready to file bin (`LienBoardBinPress.under`) and a door at the top of `LienServeWindow`. Since v2.7892 a recorded line has **Take it back** (`takeBackRow`, its words and outcomes in `lienFilingVoid.ts`): a second press voids that line's filing through `voidLienFiling` and the line opens again; the Lien window's **Void** goes through the same writer, and since v2.7911 it reads a notice's paper around the void as it reads a lien's (`lienVoidHasPaper`) | render 15 (+1 in `LienBoard`, +1 in `LienServeWindow`) · kernels 15 / 5 |
| [`LienScanBatchWindow.tsx`](../src/components/jobs/LienScanBatchWindow.tsx) | 230 | LienDesk | **Add the stamped scans** (punch list #366): several filed liens' scans in one sitting, one file a lien, each saved to its own job. `src/lib/jobs/lienScanBatch.ts` lists every filed affidavit (`lienScanTargetsFromDesk`), matches each picked file to a lien by the recording number or the job number in its name, else by its place (`lienScanMatches`), and plans what the press saves and holds (`lienScanPlan`, worded through `batchWords`); `lienScanBatchIo.ts` puts each file in its job's folder and links it on its filing. Opened from `LienServeWindow`, and by the address `?scans=1`, the door under the single upload on a job's Record filing. A PDF of several pages can be split (v2.7528): `lienScanStack.ts` sends each page to a lien (in order, by hand, joined to the page before, or left out; `lienScanStackResolve`) and hands the plan one piece a lien, `lienScanStackIo.ts` counts the pages and cuts each lien's with `pdf-lib` in the browser, and the pictures are `PdfPageCanvas` | render 7 + 7 (+2 in `LienDesk`) · kernels 12 / 2 / 13 / 3 |
| [`LienFiledScanPress.tsx`](../src/components/jobs/LienFiledScanPress.tsx) | 90 | LienFilingTabs | **Upload the scanned PDF** beside the stamped page's photo press (punch list #366): the clerk's stamped affidavit picked from this computer, put in the job's Drive folder under Sent by us as it is, and made the filing's saved copy with the note `LIEN_CLERK_SCAN_NOTE`; on a filing already recorded it is saved at once. The file rule and the words are `src/lib/jobs/lienScanFile.ts` | render 5 (in `LienFilingTabs.filedScan`) · kernel 5 |
| [`LienReceiptPhotoPress.tsx`](../src/components/jobs/LienReceiptPhotoPress.tsx) | 361 | LienFilingTabs, LienServeWindow | one file of a lien paper's proof, put in the job's Drive folder under Sent by us: a copy's mail receipt as a photo or a PDF (**Add the receipt**, `src/lib/jobs/lienReceiptFile.ts`, a phone's sheet of **Take a photo** and **Choose a photo or a PDF**, a saved one with **Open**, **Replace** and **Take off**), or a photo of the clerk's stamped page; since v2.7635 a file that did not go up keeps its reason under the press, with Try again where the same file can go again; since v2.7743 a receipt taken off or replaced goes to Drive's trash once the record has let go of its link, with the line under the press (**Put it back**, **Try again**)  |  render (in `LienFilingTabs.serviceProof`, `LienServeWindow.render`, `LienFilingMailProof.render`, and its own `LienReceiptPhotoPress.render`) · kernel `lienReceiptFile.test`  |
| [`LienMailProofBlock.tsx`](../src/components/jobs/LienMailProofBlock.tsx) · [`LienFilingMailProof.tsx`](../src/components/jobs/LienFilingMailProof.tsx) | 114 · 123 | LienDesk (the sent footer's `proof`), LienFilingTabs, LienStopPaperWindow | **What went out** on a recorded paper (v2.7691): `src/lib/jobs/lienMailProof.ts` reads one filing's proof, every mailed file with its own link (`job_lien_desk_items.mailed_copies`, reached by `sent_filing_id`, then the filing's saved copy when it is not one of them), each envelope's number and receipt, the count (*Mail proof: 2 of 3 on file*) and the **Next:** line. The block draws it, in a label column on a computer and as cards with thumb-tall presses on a phone. `LienFilingMailProof` adds the writes: a receipt added or taken off goes onto the filing's `sends` at once (`keepLienCopyProof`), and one more mailed file goes onto the notice's list (`addRecordedMailedCopy`, `lienMailProofIo.ts`). The stop's window draws the block read-only from `record.proof`, whether or not the page is redrawn beside it | render 5 · kernel 9 |
| `LienWaiverAmountMath.tsx` (v2.4296) | 234 | LienReleaseModal | the Release of Lien window's amount pieces, per step; draws only, the kernel is `lienWaiverAmountMath.ts`; the amount box types through `lib/moneyTyping.ts` (v2.4334) and the drawn signature is trimmed by `lib/signatureInkTrim.ts` (v2.4335) | kernels 16 / 6 |
| `LienWindowFoldedSteps.tsx` (v2.4398) | 113 | LienInstrumentsModal | the Lien window's steps folded to one strip on a phone, so the paper gets the room | render 3 |
| `DemandRecordSendSheet.tsx` (v2.4414) | 71 | LienInstrumentsModal | Save & record send… as its own page on a phone; shares `lienRecordSheetStyles.ts` (v2.4422) with `LienFilingTabs` and `LienNoticeByHandPane` | render 4 |
| `useScrollEdgeFade` over `lib/scrollEdges.ts` (v2.4441) | 24 / 36 | LienDeskModal, LienInstrumentsModal | a tab row wider than a phone fades its cut end | kernel 5 |
| `LienWaiverSendModal.tsx` | 275 | JobsSubLaborTab | waivers | render 3 |
| `LienSignatureInboxSection.tsx` / `LienReleaseSignModal.tsx` / `DashboardLienWaiversToSignModal.tsx` (v2.4276) | 219 / 197 / 250 | inboxes / LienReleaseModal and the inbox section / the Dashboard's `lien-waivers-to-sign` Needs You item | release signing — the sign and send writes are one module, `lib/jobs/lienReleaseSignIo.ts`, and the page's foot is `LienWaiverFootPreview` (v2.4285) | none / render 2 / render 2 |
| Parent [`LienDeskPage.tsx`](../src/pages/LienDeskPage.tsx) | 435 | the `/lien-desk` route | mounts the desk, owns its reads and the windows over it; `JobsStagesTab.tsx` mounted it until v2.6781 and is mapped in [`JOBS_STAGES_TAB_ARCHITECTURE.md`](./JOBS_STAGES_TAB_ARCHITECTURE.md) | render 8 + 4 |
