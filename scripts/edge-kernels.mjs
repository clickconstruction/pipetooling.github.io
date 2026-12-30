#!/usr/bin/env node
/**
 * The kernels the portals' reads run on the edge (the schedule's PR 14b, `to-dos/gc-mode/mockups/schedule-pr14b.md` on
 * branch spike/gc-mode, calls 1 and 2; decision 10). An edge function cannot import `src/lib` as it stands: its imports
 * carry no `.ts`, and the edge runtime stops at the first. So this copies what the reads need into
 * `supabase/functions/_shared/gcKernels/`:
 *
 * - from the entries below, every file their value imports reach, in `src`'s own layout, so each relative import stays
 *   the same with `.ts` added;
 * - an import of types alone becomes `import type`, which Deno erases at run time but `deno check` reads. A file of types
 *   whose own imports are types alone is copied too. One that imports nothing (the schedule's types) is pointed at in
 *   `src` with its `.ts`, so `deno check` resolves it as it stands. The generated database types are the exception: the
 *   copy holds a slim file of the parts it names (`DATABASE_TYPES`, v2.7256), since the deploy uploads a file a type
 *   import names and the whole one is 1.48 MB, and a file whose every `Database` is an alias of one part of a table,
 *   a view or a function has the alias inlined and imports the core of the types instead (`DATABASE_CORE`, #359).
 *   A file the copy only takes types from that runs code of its own is refused: move the types to a types file;
 * - a kernel that already lives on the edge (`supabase/functions/_shared/*.ts`, which `src` re-exports or imports) is
 *   pointed at where it is, never copied (v2.5881);
 * - a package import, a dynamic or side-effect import, a browser global (`document`, `localStorage`, `import.meta`)
 *   or an import it cannot find is refused, by file.
 *
 *   npm run gen:edge-kernels            writes the copy, and takes off a file no longer in it
 *   npm run gen:edge-kernels -- --check says what differs, and exits 1 (the test does the same in CI)
 *
 * `src/lib/gc/edgeKernels.test.ts` regenerates the copy and fails on any difference, and checks `IMPORTERS` against the
 * functions whose bundles reach the copy and that one more changes no file in it. Plain JS with no dependencies, like
 * `lib/edgeBundle.mjs`.
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, posix, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Where the copy goes, from the repo's root. */
export const OUT_DIR = 'supabase/functions/_shared/gcKernels'

/**
 * The functions that import the copy: the test checks this against their bundles, and `check:edge-drift` names each to
 * redeploy. Since v2.6217 (punch list #141 PR 5) every push sender reaches it through `_shared/pushHoursSend.ts`, which
 * reads `lib/messages/pushHours.ts` from the copy, so a change to a kernel names them too. This is the one list of them:
 * the copy's headers point here and name no function (v2.6348), since a list written into every file changed each
 * importer's bundle whenever one more joined.
 */
export const IMPORTERS = [
  'accept-contract',
  'accept-estimate',
  'ar-returned-checks',
  'box-read',
  'bridge-weekly-sheet',
  'customer-portal',
  'dev-mcp',
  'drive-link',
  'first-look',
  'gc-trade-portal',
  'gmail-count',
  'gmail-mine',
  'gmail-sync',
  'legal-mail-watch',
  'legal-portal',
  'license-roll-pull',
  'mercury-webhook',
  'messages-email',
  'messages-notify',
  'messages-nudge-dispatch',
  'notify-bid-mark',
  'notify-dispatch-request',
  'notify-estimator-request',
  'notify-help-feedback',
  'notify-job-change',
  'notify-lien-approval',
  'notify-note-tag',
  'notify-team-lead-clock',
  'paid-job-email',
  'permit-research',
  'photo-save',
  'quo-send',
  'quo-webhook',
  'receipt-link',
  'receipt-request',
  'remind-bid-followups',
  'send-checklist-notification',
  'send-estimate-to-customer',
  'send-report-notification',
  'send-scheduled-reminders',
  'send-workflow-notification',
  'site-vendor',
  'stripe-webhook',
  'submit-portal-request',
  'team-scores',
  'walk',
  'watch-notify-dispatch',
  'your-week-email',
]

/**
 * Each entry (from `src/`) and what the copy's index exports of it: exactly the names a function imports through the
 * index (the five portal files that read the schedule kernels and the two photo functions, on 2026-11-14), and nothing
 * of any other entry, which its function imports by the file's own path (v2.7288, punch list #359). The index is what a
 * portal uploads when it reads one kernel through it, so an entry exported there that no function reads through it
 * rides every portal's deploy: with every entry exported, customer-portal uploaded 3.01 MB, and 1.64 MB with these
 * alone. `edgeKernels.test.ts` holds the exports equal to the names imported through the index.
 */
export const ENTRIES = {
  'lib/gc/schedule/portalSchedule.ts': { values: ['portalSchedule'], types: ['PortalSchedule'] },
  'lib/gc/projectRows.ts': { values: ['gcProjectFromRows'], types: ['GcProjectRows'] },
  'lib/gc/boardRows.ts': { values: ['boardStateFromRows'], types: ['BoardRows', 'CompanyRow', 'InviteRow', 'SowRow', 'SowLineRow'] },
  'lib/gc/drawRows.ts': { values: ['withDraws'], types: ['DrawTables'] },
  'lib/gc/schedule/rows.ts': { values: ['withScheduleRows'], types: ['ScheduleRows'] },
  // The Portal's P5d-ii: the trade's side of the schedule, worked out where every bar is.
  'lib/gc/schedule/tellTrades.ts': { values: ['datesNotices'], types: [] },
  'lib/gc/schedule/lateNotices.ts': { values: ['lateDoor', 'lateTarget', 'lateWaiting', 'portalLateNotice'], types: [] },
  'lib/gc/schedule/crewCounts.ts': { values: ['portalCrewAsks'], types: [] },
  'lib/gc/portal.ts': { values: ['portalLookAhead', 'portalTodos'], types: ['PortalTodo'] },
  // The customer's picture in their portal (the schedule's PR 15b): the picture, a bar in their words, the late
  // finish's customer words, and a change order's non-money half laid on the board.
  'lib/gc/schedule/customerSchedule.ts': { values: ['customerSchedulePicture', 'customerBarWords'], types: ['CustomerSchedulePicture', 'CustomerStage'] },
  'lib/gc/lateFinish.ts': { values: ['lateFinish'], types: [] },
  'lib/gc/changeOrderOfficeRows.ts': { values: ['withOfficeChangeOrders'], types: ['ChangeOrderOfficeRow'] },
  // Punch list #507, PR 3a: what an unsigned change order holds, laid on the board, and the hold a trade's look-ahead
  // is told. Read by path (`gcTradePortalSchedule.ts`), so the index does not change and no other portal redeploys.
  'lib/gc/changeOrderHolds.ts': { values: [], types: [] },
  // Messages, cut 6: the bids@ reader (gmail-sync) reads each email into a line with these.
  'lib/emailIn/gmailMessage.ts': { values: [], types: [] },
  'lib/emailIn/forwarded.ts': { values: [], types: [] },
  'lib/emailIn/leftOut.ts': { values: [], types: [] },
  // A notice, not a person (punch list #223 PR 1, v2.6202): the senders the office marked, which the reader leaves out.
  'lib/emailIn/leftOutSenders.ts': { values: [], types: [] },
  'lib/emailIn/bidInSubject.ts': { values: [], types: [] },
  'lib/emailIn/invitation.ts': { values: [], types: [] },
  'lib/emailIn/emailLine.ts': { values: [], types: [] },
  'lib/emailIn/jobInSubject.ts': { values: [], types: [] },
  'lib/emailIn/subjectJobs.ts': { values: [], types: [] },
  'lib/emailIn/historyWalk.ts': { values: [], types: [] },
  // v2.6649: a run inside Google's retry window after a 429 waits instead of asking Gmail again.
  'lib/emailIn/readerHold.ts': { values: [], types: [] },
  // v2.6667: a mail whose files killed the run is taken once more without them, so no file is fetched twice.
  'lib/emailIn/copyStop.ts': { values: [], types: [] },
  // Residential R6, the reader's PR: bids@ and, once Settings holds its address, the team box.
  'lib/emailIn/readerBoxes.ts': { values: [], types: [] },
  // Quickfill's Email station (punch list #159, v2.5820): the boxes the counter reads and one sweep's pure part.
  'lib/emailIn/countedBoxes.ts': { values: [], types: [] },
  'lib/emailIn/labelSweep.ts': { values: [], types: [] },
  'lib/ledgerDisplayPrefixes.ts': { values: [], types: [] },
  // The dev seat's job verbs (punch list #293, v2.6790): the address saved as the New Job form saves it.
  'lib/addressTitleCase.ts': { values: [], types: [] },
  // The dev seat's bill verb (punch list #293, v2.6794): the Billed line the sheet sends, the share row's copy, the bill's
  // short link and the remainder arithmetic Bill Customer bills.
  'lib/tellCustomer/billedLine.ts': { values: [], types: [] },
  'lib/stripeInvoiceShareCopy.ts': { values: [], types: [] },
  'lib/billing/billTextLink.ts': { values: [], types: [] },
  'lib/billing/newestBill.ts': { values: [], types: [] },
  'lib/billing/openLineAllocation.ts': { values: [], types: [] },
  // Messages, cut 10: photos saved on arrival, named and picked for the photo-save sweep and drive-link's save.
  'lib/photos/photoName.ts': { values: ['photoDriveName'], types: [] },
  'lib/photos/photoSave.ts': { values: ['photosToSave', 'PHOTO_SAVE_BATCH'], types: ['PhotoRow', 'PhotoSwitch'] },
  'lib/photos/photoRows.ts': { values: ['PHOTO_ROWS_SELECT', 'PHOTO_SWITCHES_SELECT', 'photoRowOf', 'photoNameInputOf', 'onSwitches'], types: ['PhotoAttachmentRow'] },
  // Materials on site (punch list #209): the ledger's arithmetic, read by dev-mcp's read_on_site so an agent's numbers are the screens'.
  'lib/materials/onSite.ts': { values: [], types: [] },
  // The signed hours statement's charged basis and a sub's sheets through the dev MCP (punch list #212): the crew-days
  // pricing the Hours statement window reads with, its rate card, standings and adjustments, and the sheets kernel, so
  // get_hours_statement's charged and sheet papers carry the numbers the printed paper carries.
  'lib/people/hoursStatementCharged.ts': { values: [], types: [] },
  'lib/charges/crewDays.ts': { values: [], types: [] },
  'lib/charges/rateCard.ts': { values: [], types: [] },
  'lib/charges/adjustments.ts': { values: [], types: [] },
  'lib/charges/chargeStandings.ts': { values: [], types: [] },
  'lib/people/hoursStatementSheets.ts': { values: [], types: [] },
  // Submittals through the dev seat (v2.6804): get_submittals reads a bid's rows and its order log through the tab's own
  // kernels — the rows that stand, each row as the log's lines, the log, its four steps and the Next line, the status
  // against the plans — so where a part stands on the seat is where it stands on Bids → Submittals.
  'lib/submittals/standingRows.ts': { values: [], types: [] },
  'lib/submittals/procurementItemSources.ts': { values: [], types: [] },
  'lib/submittals/procurementLog.ts': { values: [], types: [] },
  'lib/submittals/procurementBoard.ts': { values: [], types: [] },
  'lib/submittals/productStatus.ts': { values: [], types: [] },
  // Change orders through the dev seat (punch list #491, PR 9): get_bid and get_job answer a contract's change orders
  // through the list's own kernel, so where one stands on the seat is where it stands on Bids → Change Order.
  'lib/changeOrders/contractChangeOrders.ts': { values: [], types: [] },
  'lib/changeOrders/jobChangeOrders.ts': { values: [], types: [] },
  // v2.6406's way back from a retire: read_on_site lists a job's retired boxes with the screens' own Bring back verdict.
  'lib/materials/unretire.ts': { values: [], types: [] },
  // Messages, cut 5 (v2.5261 to v2.5268 and this): the Quo link's webhook and send. The thread is here for its types,
  // so every import of the Quo kernels resolves inside the copy.
  'lib/messages/thread.ts': { values: [], types: [] },
  'lib/quo/webhook.ts': { values: [], types: [] },
  'lib/quo/events.ts': { values: [], types: [] },
  // Messages, cut 10: a text's pictures and files kept on arrival (quo-webhook through _shared/quoMedia.ts).
  'lib/quo/mediaKeep.ts': { values: [], types: [] },
  'lib/quo/send.ts': { values: [], types: [] },
  // Residential R6 (PR 4): the box a call or text came to, the one a text goes from, and a STOP to one number.
  'lib/messages/boxes.ts': { values: [], types: [] },
  'lib/quo/rows.ts': { values: [], types: [] },
  // Texts paused while Quo will not take one for the account's money (v2.5352).
  'lib/quo/paused.ts': { values: [], types: [] },
  // A missed call gets a text back (punch list #195, v2.6012): the setting, the gates in one answer, the line's words.
  'lib/quo/missedReply.ts': { values: [], types: [] },
  // Residential R5's push (messages-notify): who has a reply, who gets a new message, a reply after a legal line, and
  // the pushes a line makes.
  'lib/messages/hasRule.ts': { values: [], types: [] },
  // R5: quo-send's tech path. The text is made from the line and the record with the sheet's own kernel.
  'lib/quo/techSend.ts': { values: [], types: [] },
  'lib/bio/bio.ts': { values: [], types: [] },
  'lib/jobModeText.ts': { values: [], types: [] },
  'lib/messages/customerLang.ts': { values: [], types: [] },
  // The portal's two languages and the Spanish switch on their own (punch list #359, v2.7289), so customerLang and the
  // quick replies' language take a line and not portalI18n's 122 KB of translations; portalI18n re-exports them.
  'lib/gc/portalLang.ts': { values: [], types: [] },
  // May we text? (v2.5606): the one rule the card and quo-send read.
  'lib/prospects/textingRule.ts': { values: [], types: [] },
  'lib/followUp/assignSeats.ts': { values: [], types: [] },
  'lib/messages/legalRoute.ts': { values: [], types: [] },
  'lib/messages/notifyRule.ts': { values: [], types: [] },
  // A person's own push hours (punch list #141 PR 3, v2.6029): messages-notify reads every row of user_push_hours and
  // holds a reply's push for whoever is off, the planner splitting each push with pushDecision.
  'lib/messages/handedPush.ts': { values: [], types: [] },
  'lib/messages/pushHours.ts': { values: [], types: [] },
  // A change on a job reaches its people (punch list #494, PR 2): who is on the job and the words of the push, read by
  // `_shared/jobChangeNotify.ts`, so the sender tells the people the screens will count.
  'lib/jobChanges/onTheJob.ts': { values: [], types: [] },
  'lib/jobChanges/changePushWords.ts': { values: [], types: [] },
  'lib/jobChanges/quietHours.ts': { values: [], types: [] },
  // The receipt of a change (punch list #494, PR 3): the rows the sender keeps, one a person a push was built for.
  'lib/jobChanges/changeReceipts.ts': { values: [], types: [] },
  'lib/messages/notifyPlan.ts': { values: [], types: [] },
  // The texts switch, Settings → Phone and texts → Send texts (v2.5440).
  'lib/quo/textsSwitch.ts': { values: [], types: [] },
  // Messages, cut 5: the morning run of the reminders the app sends itself (messages-nudge-dispatch): everyone's flow
  // from the run's rows, the planner, the 9 AM gate and the summary.
  'lib/flows/nudgeRunInputs.ts': { values: [], types: [] },
  'lib/flows/nudgeDispatch.ts': { values: [], types: [] },
  'lib/flows/nudgeRunLog.ts': { values: [], types: [] },
  // The walk kit (punch list #142 PR 1): our own addresses and numbers, and the kit whose contact may carry one. Both
  // readers (gmail-sync, quo-webhook) take an own address or number as a person only when the kit carries it.
  'lib/messages/ownChannels.ts': { values: [], types: [] },
  'lib/walk/kit.ts': { values: [], types: [] },
  // The walk function's pure half (punch list #142 PR 7): the ask, the estimate email's search and link, the reply's bytes.
  'lib/walk/walkFunction.ts': { values: [], types: [] },
  // Messages, email out through Gmail as the box (punch list #207 PR 2, v2.6702): the raw mail messages-email sends.
  'lib/emailOut/rawMail.ts': { values: [], types: [] },
  // The walk tester's doors (punch list #142 PR 5): quo-send, messages-email and send-estimate-to-customer let the
  // tester through only at the kit's own targets.
  'lib/walk/kitDoor.ts': { values: [], types: [] },
  // The Bridge's Monday email (v2.5881): the reads with a client passed in, the mail from them, and the mail's parts.
  // Since v2.6888 the weekly send (bridge-weekly-sheet) builds the page's first screen: the tiles, the strip and the
  // card What to do now, with the accounts the owner left out of cash, and since v2.7214 the two balances.
  'lib/bridge/sheetReads.ts': { values: [], types: [] },
  'lib/bridge/sheetBuild.ts': { values: [], types: [] },
  'lib/bridge/weekMail.ts': { values: [], types: [] },
  'lib/bridge/moneyCard.ts': { values: [], types: [] },
  'lib/bridge/cashAccounts.ts': { values: [], types: [] },
  'lib/bridge/mercuryCash.ts': { values: [], types: [] },
  'lib/jobs/zzTestJobReads.ts': { values: [], types: [] },
  // The dev seat's last day of work (v2.7206): the Lien window's own rule for a day set by hand and the table its
  // confirm window draws, so plan_last_work_day refuses what the window refuses and shows the dates the window shows.
  'lib/jobs/lienLastWorkDay.ts': { values: [], types: [] },
  'lib/jobs/lienLastWorkDayPreview.ts': { values: [], types: [] },
  // The dev seat's notice recorded by hand (v2.7229): the app's own rule for the rows one mailed paper becomes, the day a
  // desk item marked sent after the fact says it went, the nine values a notice's record keeps and who signs it.
  'lib/jobs/lienNoticeByHand.ts': { values: [], types: [] },
  'lib/jobs/lienSentAt.ts': { values: [], types: [] },
  // Notice review uses the desk's actual destinations, letters and invoice selection.
  'lib/jobs/lienPacketContent.ts': { values: [], types: [] },
  'lib/jobs/lienDestinations.ts': { values: [], types: [] },
  'lib/jobsDocuments/homesteadNotice.ts': { values: [], types: [] },
  'lib/materials/payments/supplyPayment.ts': { values: [], types: [] },
  'lib/jobs/ownerConfirm.ts': { values: [], types: [] },
  'lib/jobs/lienPayOffer.ts': { values: [], types: [] },
  'lib/jobs/lienNoticeParted.ts': { values: [], types: [] },
  'lib/jobs/lienNoticeSignature.ts': { values: [], types: [] },
  'lib/jobs/lienNoticeJobFields.ts': { values: [], types: [] },
  'lib/jobs/lienSigner.ts': { values: [], types: [] },
  // The dev seat's plan_affidavit_draft (v2.7247): the desk's affidavit queue and gates, the paper's months and sends,
  // the attorney's questions, the claim set by hand, the property as resolved and the form's mark.
  'lib/jobs/lienDeskAffidavits.ts': { values: [], types: [] },
  'lib/jobs/lienAffidavitNotices.ts': { values: [], types: [] },
  'lib/jobs/lienAffidavitNoticeCheck.ts': { values: [], types: [] },
  // The last work month's own notice still due (punch list #353, part 2): the affidavit pane's line, said by the seat too.
  'lib/jobs/lienNoticeOwed.ts': { values: [], types: [] },
  // The months set by hand (v2.7270, punch list #356 part 2): the row's shape, read by the seat's plan_affidavit_draft.
  'lib/jobs/lienAffidavitMonthsByHand.ts': { values: [], types: [] },
  // The stand-in month confirmed by a person (v2.7280, punch list #358): the job row's check, named by the seat's plan_affidavit_draft.
  'lib/jobs/lienMonthCheck.ts': { values: [], types: [] },
  'lib/jobs/lienClaimCorrection.ts': { values: [], types: [] },
  'lib/jobs/lienProperty.ts': { values: [], types: [] },
  'lib/jobs/lienAffidavitForm.ts': { values: [], types: [] },
  // The dev seat's plan_lien_filing (v2.7510's next PR): the desk's own recipe for the affidavit's fields a recorded
  // filing keeps, and the scan's rule and its name in Drive.
  'lib/jobs/lienDeskAffidavitFields.ts': { values: [], types: [] },
  'lib/jobs/lienScanFile.ts': { values: [], types: [] },
  // The dev seat's plan_lien_service and read_lien_filings: the proof a served copy keeps, the form's own sends and the receipt's name in Drive.
  'lib/jobs/lienServiceProof.ts': { values: [], types: [] },
  // The dev seat's plan_task (v2.7584): the New task window's send, its Done when… lines, its photo switch's default and
  // the name a giver's photo of the spot takes. The place kernel rides in as the send's own import.
  'lib/tasks/newTaskSend.ts': { values: [], types: [] },
  'lib/taskCriteria.ts': { values: [], types: [] },
  'lib/taskProgress.ts': { values: [], types: [] },
  'lib/tasks/taskSpotPhoto.ts': { values: [], types: [] },
  // The dev seat's plan_task_close (v2.7823): the reason's rule and the giver's push of a task closed as no longer applying.
  'lib/tasks/taskDrop.ts': { values: [], types: [] },
  // Who the New task window offers: the roster's own predicate, which plan_task holds each person to.
  'lib/people/activeRoster.ts': { values: [], types: [] },
  // The dev seat's read_trips and plan_trip (v2.7670, punch list #379): a trip's days, where it stands and its counts by
  // kind, by the one set of rules the Trips look reads.
  'lib/trips/tripDays.ts': { values: [], types: [] },
  // The firm's lien grid (legal-portal, through _shared/legalLienBookShape.ts): a job paid in kind is off the book, by
  // the Lien desk's own rule and its own column helper.
  'lib/jobs/lienInKind.ts': { values: [], types: [] },
  // The weekly send (v2.5883): the switch, the tick, the last run and who hears it.
  // Your week's Monday email (punch list #255, v2.6607): each person's card for last week, as the home draws it.
  'lib/techWeek/weekEmail.ts': { values: [], types: [] },
  'lib/payWeekAnchor.ts': { values: [], types: [] },
  'lib/bridge/weeklySend.ts': { values: [], types: [] },
  // The team scores (punch list #360, PR 4): the Scores tab's own reads and kernels, run by `team-scores` as the service
  // role, so the wages that price the hours stay on the database's side. The wire shape is what the function answers.
  'lib/scorecard/scorecardReads.ts': { values: [], types: [] },
  'lib/scorecard/scorecardWire.ts': { values: [], types: [] },
  // The review ask's one rule (v2.6007): the {rate} blank, its link, and a job answered never asked again, which the
  // morning run's mint (`_shared/ratingMint.ts`) keeps as the press on Today's sends does.
  'lib/ratings/ratingAsk.ts': { values: [], types: [] },
  // Messages → My email (punch list #230 PR 2): the contract gmail-mine and the tab share, PR 1's kernels (a mail as the
  // tab's row, the guess, what a tag writes, the three views) and the function's own pure half.
  'lib/myMail/contract.ts': { values: [], types: [] },
  'lib/myMail/rows.ts': { values: [], types: [] },
  'lib/myMail/mailGuess.ts': { values: [], types: [] },
  // Whose session reads the mail (v2.6290): one Imitate or View as opened is refused, and only the sign-in address is read.
  'lib/myMail/imitation.ts': { values: [], types: [] },
  'lib/myMail/tagPlan.ts': { values: [], types: [] },
  'lib/myMail/view.ts': { values: [], types: [] },
  // Punch list #289: a conversation onto a person's HR file from the dev seat — one dated entry per mail in a fixed
  // shape, the file's own entries by Gmail id as the dedupe, which gmail-mine's person tag and its follow both run.
  'lib/myMail/personTagPlan.ts': { values: [], types: [] },
  // Since PR 4 (v2.6279) also the follow, the cron's action: whose tagged conversations it reads, the window and the
  // newest mail it keys on (v2.6289), what it does with each mail, and the tag's grey line on the thread. Since v2.6292
  // the hidden labels by Gmail's ids, the row's record of the tag's ties, and what an untag keeps for the office.
  'lib/myMail/mineFunction.ts': { values: [], types: [] },
  // Punch list #255: a license's words written one way and the state's TDLR record, read by dev-mcp's plan_license
  // and check_license so a license the robot writes reads back in the logbook as the one the window writes.
  'lib/logbook/licenseText.ts': { values: [], types: [] },
  // The dev seat's plan_bid_update (v2.6945): the line Edit Bid writes when the outcome moves, the six loss categories and
  // the Bid Board's sections, so a bid changed from the seat reads on the Board as one changed on the form.
  'lib/outcomeChangeBidNote.ts': { values: [], types: [] },
  'lib/bidLossCategories.ts': { values: [], types: [] },
  'lib/bids/submissionSections.ts': { values: [], types: [] },
  // The dev seat's plan_bid_counts (v2.6967): the Count Sheet's own rules — one row a fixture in a scope, the units, the
  // `[Group] ` prefix, the active version — so a row the seat writes is a row the sheet would have written.
  'lib/bids/countSheet.ts': { values: [], types: [] },
  'lib/bids/countRowUnit.ts': { values: [], types: [] },
  'lib/bids/parseCountsImportText.ts': { values: [], types: [] },
  'lib/bids/pickActiveVersion.ts': { values: [], types: [] },
  // The dev seat's plan_bid_takeoff: the bid's materials off its part lines (the Takeoffs strip's and Pricing's number,
  // with the order rounding) and how a part is sold, so the plan states the tab's own total.
  'lib/bids/bidMaterials.ts': { values: [], types: [] },
  'lib/materials/orderIncrement.ts': { values: [], types: [] },
  // The dev seat's plan_bid_labor: the Labor tab's "Direct cost of this bid" (with the row hours and the direct cost
  // tables it reads) and the load sync's fixture key, so the plan states the tab's own numbers.
  'lib/bids/bidTotalCostBreakdown.ts': { values: [], types: [] },
  'lib/bids/laborSyncPlan.ts': { values: [], types: [] },
  // The dev seat's priced total (get_bid, v2.6990): the Pricing grid's own projection, the tab's pick of the open
  // pricing and where a write would land.
  'lib/bids/scenarioPricingRows.ts': { values: [], types: [] },
  'lib/bids/legacyTemplatePricing.ts': { values: [], types: [] },
  'lib/bids/pickDefaultPriceBookTemplateId.ts': { values: [], types: [] },
  'lib/bids/pricingWriteTarget.ts': { values: [], types: [] },
  // The dev seat's plan_bid_pricing: which book entry a row prices from, the tab's own rule.
  'lib/bids/resolvePricingEntry.ts': { values: [], types: [] },
  // Before we start on the GC's page (punch list #382, PR 9): what the page may show and what it may send back.
  'lib/startChecks/gcPage.ts': { values: [], types: [] },
  // Working hours (punch list #429): the dev seat's pay plan reads a person's set week and plans a new one with the
  // row's own kernel, so the lines, the hours and the seven pay numbers on the seat are the sheet's.
  'lib/people/workingHours.ts': { values: [], types: [] },
  // The research note (punch list #464, step 4): `permit-research` reads every waiting permit into the skim's own
  // three bands and writes the note of each one a robot reads, with the kernel the browser draws it with.
  'lib/research/researchNote.ts': { values: [], types: [] },
  // The lots read ahead at the county (punch list #464): which lots a run asks, and its three counts.
  'lib/research/lotsAhead.ts': { values: [], types: [] },
  // The sheet of what we want as the office has changed it, folded for the same read.
  'lib/research/permitSheet.ts': { values: [], types: [] },
  // What was looked up about a name, folded as Builders folds it, for the note's *Who to call*.
  'lib/research/builderLookups.ts': { values: [], types: [] },
}

/** Types the readers name that no entry exports: from the files they live in, erased on the edge. */
const OUTSIDE_TYPES = { 'lib/gc/types.ts': ['GcProject', 'GcState'] }

/**
 * The generated database types (from `src/`), which the copy holds slim at the same path (v2.7256). Deno erases a type
 * import at run time, but `supabase functions deploy` uploads every file an import names, so pointing the copy at the
 * whole 1.48 MB file put it in 17 functions' uploads (dev-mcp at 5.02 MB was refused). The slim file keeps the tables,
 * views and functions a string in the copy names (`.from('…')`, `.rpc('…')`, `Tables<'…'>`, an embed in a select, a
 * table name kept in a constant) and what those name in turn, every enum and composite type, the other schemas and the
 * helpers, each as the generated file writes it (`slimDatabase`). An edge file outside the copy that takes its types
 * from the slim file is read for names too (`TYPE_READERS_DIR`), so its own reads type-check against it.
 */
export const DATABASE_TYPES = 'types/database.ts'

/**
 * The core of the database types (punch list #359): every enum, composite type and helper (`Json`, `Tables<>`,
 * `Constants`) and no table, view or function, 7 KB. A file whose database types are aliases (`databaseAliases`) is
 * written into the copy with each alias's body inlined from the generated file, and a body that names an enum (`Database["public"]["Enums"]["…"]`) or `Json`
 * imports this file in place of the slim one, so a kernel that takes a row's type alone uploads neither the slim file
 * (315 KB on 2026-11-14) nor the whole.
 */
export const DATABASE_CORE = 'types/databaseCore.ts'

/** Where the generator looks for edge files outside the copy that import the slim database types. */
export const TYPE_READERS_DIR = 'supabase/functions'

/** A package whose types a kernel imports (the client's, since v2.5881), and the specifier Deno resolves it by. */
export const PACKAGE_TYPES = { '@supabase/supabase-js': 'npm:@supabase/supabase-js@2' }

// A static import or re-export, as `lib/edgeBundle.mjs` reads it: the clause may span lines but never runs into the next statement.
const STATIC_FROM = /^([ \t]*)(import|export)\b((?:(?!^[ \t]*(?:import|export)\b)[^'"`;])*?)\bfrom\s*(['"])([^'"]+)\4/gm
const SIDE_EFFECT = /^[ \t]*import\s*['"][^'"]+['"]/m
const DYNAMIC = /\bimport\s*\(/
// `import type {…} from`, but `import type from` is a default import named "type".
const TYPE_ONLY_CLAUSE = /^\s*type\s+(?!from\b)[\w{*]/
// What a pure kernel never touches on the edge.
const BROWSER = [/\bimport\.meta\b/, /\bdocument\.\w/, /\b(?:localStorage|sessionStorage)\b/, /\bnavigator\.\w/, /\bwindow\.(?:location|matchMedia|addEventListener|innerWidth|innerHeight|open)\b/]

// Names no importer, so a function joining `IMPORTERS` leaves every deployed bundle as it is (v2.6348).
const HEADER = (from) =>
  `// GENERATED by scripts/edge-kernels.mjs from src/${from}. Do not edit: change the file in src and run\n` +
  `// \`npm run gen:edge-kernels\`. The functions that import the copy are IMPORTERS in that script (the schedule's PR 14b).\n`

// The slim database file's: what it holds, and that a types regenerate runs the generator after it (`gen-types:*` do).
const DATABASE_HEADER = ({ Tables, Views, Functions }) =>
  `// GENERATED by scripts/edge-kernels.mjs from src/${DATABASE_TYPES}. Do not edit: regenerate the types (the\n` +
  `// \`gen-types\` scripts run \`npm run gen:edge-kernels\` after). Only what the copy names, so a deploy does not upload\n` +
  `// the whole file: ${Tables} tables, ${Views} views and ${Functions} functions, with every enum and helper (DATABASE_TYPES).\n`

// A file whose database aliases are inlined (punch list #359).
const ALIAS_HEADER = `// Its database row types are inlined from src/${DATABASE_TYPES} (the aliases the file writes), so a reader uploads neither the slim file nor the whole.\n`

// The core's: what it holds and that a types regenerate rewrites it with the slim file.
const CORE_HEADER =
  `// GENERATED by scripts/edge-kernels.mjs from src/${DATABASE_TYPES}. Do not edit: regenerate the types (the\n` +
  `// \`gen-types\` scripts run \`npm run gen:edge-kernels\` after). Every enum, composite type and helper and no table, view\n` +
  `// or function, for the inlined aliases' bodies (DATABASE_CORE, punch list #359).\n`

/** The code with its comments taken out, for the browser check: a comment may say "window." freely. */
function codeOnly(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')
}

/** `{ type A, type B as C }`: a named clause whose every name is a type. */
function allTypeNames(clause) {
  const m = /^\s*\{([\s\S]*)\}\s*$/.exec(clause)
  if (!m) return null
  const names = m[1]
    .split(',')
    .map((n) => n.trim())
    .filter(Boolean)
  return names.length > 0 && names.every((n) => /^type\s+\S/.test(n)) ? names.map((n) => n.replace(/^type\s+/, '')) : null
}

// After one of these a `/` opens a regex; after anything else (a name, a number, `)` or `]`) it divides.
const REGEX_AFTER = new Set(['', '(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '+', '-', '*', '%', '<', '>', '~', '^', 'return', 'typeof', 'case', 'in', 'of', 'new', 'delete', 'void', 'throw', 'else', 'do', 'yield', 'await'])

/**
 * Every word inside a string literal of a TypeScript source, a template's text included and comments and regexes left
 * out: the names `.from('…')`, `.rpc('…')`, `Tables<'…'>`, `Database['public']['Tables']['…']`, a select's embeds and a
 * table kept in a constant all write as strings. An escape reads as a space, so `a\nb` is two words.
 */
export function stringWords(source) {
  const words = new Set()
  const add = (text) => {
    for (const w of text.matchAll(/[A-Za-z_$][\w$]*/g)) words.add(w[0])
  }
  const n = source.length
  const quoted = (i, q) => {
    let text = ''
    while (i < n && source[i] !== q && source[i] !== '\n') {
      if (source[i] === '\\') {
        text += ' '
        i += 2
      } else text += source[i++]
    }
    add(text)
    return i + 1
  }
  const regex = (i) => {
    let inClass = false
    while (i < n && source[i] !== '\n') {
      const c = source[i]
      if (c === '\\') i += 2
      else if (inClass) {
        if (c === ']') inClass = false
        i += 1
      } else if (c === '[') {
        inClass = true
        i += 1
      } else if (c === '/') {
        i += 1
        while (i < n && /[a-z]/i.test(source[i])) i += 1
        return i
      } else i += 1
    }
    return i
  }
  // Code until the end, or past the `}` that closes a template's `${`.
  const code = (i, inTemplate) => {
    let braces = 0
    let last = ''
    while (i < n) {
      const c = source[i]
      const d = source[i + 1]
      if (c === '/' && d === '/') {
        const e = source.indexOf('\n', i)
        i = e < 0 ? n : e
      } else if (c === '/' && d === '*') {
        const e = source.indexOf('*/', i + 2)
        i = e < 0 ? n : e + 2
      } else if (c === "'" || c === '"') {
        i = quoted(i + 1, c)
        last = 'string'
      } else if (c === '`') {
        i = template(i + 1)
        last = 'string'
      } else if (c === '/') {
        if (REGEX_AFTER.has(last)) {
          i = regex(i + 1)
          last = 'regex'
        } else {
          i += 1
          last = '/'
        }
      } else if (c === '{') {
        braces += 1
        i += 1
        last = '{'
      } else if (c === '}') {
        if (inTemplate && braces === 0) return i + 1
        braces -= 1
        i += 1
        last = '}'
      } else if (/[A-Za-z_$]/.test(c)) {
        const m = /^[\w$]+/.exec(source.slice(i, i + 64))
        last = m[0]
        i += m[0].length
      } else if (/\d/.test(c)) {
        while (i < n && /[\w.]/.test(source[i])) i += 1
        last = '0'
      } else if (/\s/.test(c)) i += 1
      else {
        last = c
        i += 1
      }
    }
    return i
  }
  const template = (i) => {
    let text = ''
    while (i < n) {
      const c = source[i]
      if (c === '\\') {
        text += ' '
        i += 2
      } else if (c === '`') {
        add(text)
        return i + 1
      } else if (c === '$' && source[i + 1] === '{') {
        add(text)
        text = ''
        i = code(i + 2, true)
      } else {
        text += c
        i += 1
      }
    }
    add(text)
    return i
  }
  code(0, false)
  return words
}

/** The sections of the `public` schema the slim file keeps by name; the rest (Enums, CompositeTypes) it keeps whole. */
const NAMED_SECTIONS = ['Tables', 'Views', 'Functions']
const NO_MEMBERS = '      [_ in never]: never'

/**
 * The generated database file in its parts, as `supabase gen types typescript` writes it: the lines before the public
 * schema's sections, each section with its members (one at six spaces of indent, with every line under it), and the
 * lines after (the other schemas' tail, the helper types, `Constants`). Null when the file is not in that shape, or
 * when its parts do not put it back together line for line.
 */
export function databaseParts(source) {
  const lines = source.split('\n')
  const start = lines.indexOf('export type Database = {')
  const open = lines.indexOf('  public: {', start)
  const close = open < 0 ? -1 : lines.indexOf('  }', open)
  if (start < 0 || open < 0 || close < 0) return null
  const sections = []
  for (let i = open + 1; i < close; ) {
    const head = /^ {4}(\w+): \{$/.exec(lines[i])
    const end = lines.indexOf('    }', i)
    if (!head || end < 0 || end > close) return null
    const members = []
    for (let j = i + 1; j < end; j += 1) {
      const line = lines[j]
      const name = /^ {6}(?:"([^"]+)"|([\w$]+)|(\[_ in never\])):/.exec(line)
      if (name) members.push({ name: name[1] ?? name[2] ?? name[3], lines: [line] })
      else if (members.length > 0 && (line.startsWith('       ') || line === '      }')) members[members.length - 1].lines.push(line)
      else return null
    }
    sections.push({ name: head[1], members })
    i = end + 1
  }
  const parts = { before: lines.slice(0, open + 1), sections, after: lines.slice(close) }
  return joinParts(parts, () => true) === source ? parts : null
}

/** The file from its parts, with the members `keep(section, name)` says and an empty section written as none. */
function joinParts({ before, sections, after }, keep) {
  const out = [...before]
  for (const { name, members } of sections) {
    out.push(`    ${name}: {`)
    const kept = members.filter((m) => keep(name, m.name))
    if (kept.length === 0) out.push(NO_MEMBERS)
    for (const m of kept) out.push(...m.lines)
    out.push('    }')
  }
  out.push(...after)
  return out.join('\n')
}

/**
 * The slim database file: of the public schema's tables, views and functions, those whose name is one of `words`, and
 * what a kept one names in turn (a function's `Database["public"]["Tables"]["x"]` argument, a set-returning function's
 * table), each member exactly as the generated file writes it. A relationship names its table as a string, so it needs
 * no other table; an embed names its table in the select, so `words` holds it. `null` when the file is not in the shape
 * `databaseParts` reads. `kept` lists the members by section, `of` how many each section has.
 */
export function slimDatabase(source, words) {
  const parts = databaseParts(source)
  if (!parts) return null
  const byName = new Map()
  for (const s of parts.sections) if (NAMED_SECTIONS.includes(s.name)) for (const m of s.members) byName.set(`${s.name} ${m.name}`, m)
  const kept = new Set()
  const queue = []
  const want = (section, name) => {
    const key = `${section} ${name}`
    if (!byName.has(key) || kept.has(key)) return
    kept.add(key)
    queue.push(byName.get(key))
  }
  for (const w of words) for (const section of NAMED_SECTIONS) want(section, w)
  while (queue.length > 0) {
    const text = queue.shift().lines.join('\n')
    for (const m of text.matchAll(/Database\["public"\]\["(Tables|Views|Functions)"\]\["([^"]+)"\]/g)) want(m[1], m[2])
    for (const m of text.matchAll(/^\s+to: "([^"]+)"$/gm)) for (const section of ['Tables', 'Views']) want(section, m[1])
  }
  const keep = (section, name) => !NAMED_SECTIONS.includes(section) || kept.has(`${section} ${name}`)
  const count = (pred) => Object.fromEntries(parts.sections.filter((s) => NAMED_SECTIONS.includes(s.name)).map((s) => [s.name, s.members.filter((m) => pred(s.name, m.name)).length]))
  const real = (_, name) => name !== '[_ in never]'
  return { text: joinParts(parts, keep), kept: count((s, name) => real(s, name) && keep(s, name)), of: count(real) }
}

/** The one import a file's database aliases come through, and an alias statement of one part of a table, a view or a function. */
const DB_IMPORT = /^import type \{ ((?:Database|Json)(?:, (?:Database|Json))?) \} from '([^']+)'$/
const DB_ALIAS = /^(export )?type ([\w$]+) = Database\['public'\]\['(Tables|Views|Functions)'\]\['([\w$]+)'\]\['(Row|Insert|Update|Args|Returns)'\]$/

/**
 * A file whose database types are aliases (punch list #359): it imports `Database` (and `Json`) from the generated file
 * by one `import type` line, and every `Database` it writes is an alias statement of one part of a table, a view or a
 * function, `export type X = Database['public']['Tables']['t']['Row']`. The copy inlines each alias's body and drops the
 * import for `DATABASE_CORE`'s, so the file holds the slim database file no more. Null for a file that uses `Database`
 * any other way (`Tables<'t'>`, `Database['public']['Tables']`, an alias joined with `& {`) or imports it with the code.
 */
export function databaseAliases(source) {
  const code = codeOnly(source)
  const lines = code.split('\n').map((l) => l.trimEnd())
  const imports = lines.map((l) => DB_IMPORT.exec(l)).filter(Boolean)
  if (imports.length !== 1) return null
  const names = imports[0][1].split(', ')
  const aliases = []
  for (const line of lines) {
    const m = DB_ALIAS.exec(line)
    if (m) aliases.push({ statement: line, exported: m[1] !== undefined, name: m[2], section: m[3], member: m[4], part: m[5] })
  }
  let rest = code.replace(imports[0][0], '')
  for (const a of aliases) rest = rest.replace(a.statement, '')
  if (/\bDatabase\b/.test(rest)) return null
  if (aliases.length === 0 && !names.includes('Json')) return null
  return { importLine: imports[0][0], spec: imports[0][2], json: names.includes('Json'), aliases }
}

/**
 * One part of a member of the generated file (`Row`, `Insert`, `Update`, `Args`, `Returns`) as the body of an alias:
 * a block's lines brought in from eight spaces to none, `{` to `}` (or `}[]`), or a one-line part as it stands. Null
 * when the parts hold no such member or part.
 */
export function memberPart(parts, section, member, part) {
  const s = parts.sections.find((x) => x.name === section)
  const m = s?.members.find((x) => x.name === member)
  if (!m) return null
  const i = m.lines.findIndex((l) => l.startsWith(`        ${part}: `))
  if (i < 0) return null
  const rest = m.lines[i].slice(`        ${part}: `.length)
  if (rest !== '{') return rest
  const j = m.lines.findIndex((l, k) => k > i && /^ {8}\}(\[\])?$/.test(l))
  if (j < 0) return null
  return m.lines.slice(i, j + 1).map((l, k) => (k === 0 ? '{' : l.slice(8))).join('\n')
}

/**
 * A file as the copy holds it once its database aliases are inlined: each alias with its body from the parts, and the
 * import of the generated file replaced by one of `DATABASE_CORE` (`corePath`, relative) for the names still used,
 * `Json` and `Database` for an enum a body names, or by nothing. `problems` names an alias of a member or part the
 * generated file does not have.
 */
export function inlineDatabaseAliases(source, { importLine, json, aliases }, parts, corePath) {
  const problems = []
  let out = source
  const bodies = []
  for (const a of aliases) {
    const body = memberPart(parts, a.section, a.member, a.part)
    if (body === null) {
      problems.push(`${a.section} ${a.member} ${a.part} is not in the generated database types`)
      continue
    }
    if (/Database\["public"\]\["(?:Tables|Views|Functions)"\]/.test(body)) {
      problems.push(`${a.section} ${a.member} ${a.part} names a table, a view or a function, which the core does not hold: write that type out`)
      continue
    }
    bodies.push(body)
    out = out.replace(a.statement, `${a.exported ? 'export ' : ''}type ${a.name} = ${body}`)
  }
  const all = bodies.join('\n')
  const needs = [/\bDatabase\[/.test(all) ? 'Database' : null, json || /\bJson\b/.test(all) ? 'Json' : null].filter(Boolean)
  out = out.replace(`${importLine}\n`, needs.length > 0 ? `import type { ${needs.join(', ')} } from '${corePath}'\n` : '')
  return { text: out, needsCore: needs.length > 0, problems }
}

/**
 * The copy, worked out: `files` maps each path under `OUT_DIR` to its content, `problems` says what was refused,
 * `typeFiles` names the files held for their types alone, and `typeReaders` the edge files outside the copy that
 * import the slim database types (read for names with the copy's own files).
 * `io` reads the repo, so a test can plant a file; without `list` it reads no edge file outside the copy. Two passes:
 * the files the entries' value imports reach, then each file's imports written for where it lands.
 */
export function generateEdgeKernels(root, io = { readFile: (p) => readFileSync(p, 'utf8'), exists: existsSync, list: listFiles }) {
  const src = join(root, 'src')
  const relOf = (abs) => posix.normalize(relative(src, abs).split('\\').join('/'))
  const problems = []
  /** A file that already lives on the edge: under `supabase/functions/_shared/`, the copy itself aside. */
  const onEdge = (abs) => {
    const r = posix.normalize(relative(root, abs).split('\\').join('/'))
    return r.startsWith('supabase/functions/_shared/') && !r.startsWith(`${OUT_DIR}/`)
  }
  /** A relative specifier's file in `src`, or null. */
  const find = (fromAbs, spec) => {
    const base = resolve(dirname(fromAbs), spec)
    for (const c of [base, `${base}.ts`, join(base, 'index.ts')]) if (c.endsWith('.ts') && io.exists(c)) return c
    return null
  }
  /** Each static import of a source: its parts, whether it brings types alone, and the names when written `{ type A }`. */
  const importsOf = (source) =>
    [...source.matchAll(STATIC_FROM)].map((m) => {
      const [whole, indent, kind, clause, quote, spec] = m
      const typeOnly = TYPE_ONLY_CLAUSE.test(clause)
      const typeNames = typeOnly ? null : allTypeNames(clause)
      return { whole, indent, kind, clause, quote, spec, types: typeOnly || typeNames !== null, typeNames }
    })

  // 1. What the entries' value imports reach, each file read once, then the files of types the copy reads types from.
  const sources = new Map()
  const queue = Object.keys(ENTRIES).map((e) => join(src, e))
  /** Each import of types alone from a relative file: who imports it, as written, and the file. */
  const typeImports = []
  const drain = () => {
    while (queue.length > 0) {
      const abs = queue.shift()
      const rel = relOf(abs)
      if (sources.has(rel)) continue
      const source = io.readFile(abs)
      sources.set(rel, { abs, source })
      const code = codeOnly(source)
      if (SIDE_EFFECT.test(code)) problems.push(`src/${rel}: a side-effect import`)
      if (DYNAMIC.test(code)) problems.push(`src/${rel}: a dynamic import`)
      for (const re of BROWSER) if (re.test(code)) problems.push(`src/${rel}: a browser global (${re.source})`)
      for (const imp of importsOf(source)) {
        if (!imp.spec.startsWith('./') && !imp.spec.startsWith('../')) {
          if (!imp.types) problems.push(`src/${rel}: a package import ('${imp.spec}')`)
          continue
        }
        const target = find(abs, imp.spec)
        if (!target) problems.push(`src/${rel}: cannot find '${imp.spec}'`)
        else if (relOf(target).startsWith('../')) {
          // Outside src: a kernel that already lives on the edge is pointed at where it is (step 2); anything else is refused.
          if (!onEdge(target)) problems.push(`src/${rel}: an import outside src and the edge's _shared ('${imp.spec}')`)
        } else if (!imp.types) queue.push(target)
        else typeImports.push({ rel, spec: imp.spec, target })
      }
    }
  }
  drain()
  // A file only types are taken from, once the code is known: one the copy holds already is read there; one that
  // imports nothing is pointed at in src; one whose imports are types alone is copied, and its imports read the same
  // way; one with code of its own is refused.
  const refused = new Set()
  /** The files copied for their types alone: no value import reaches them, so no bundle does. */
  const typeFiles = []
  for (let i = 0; i < typeImports.length; i += 1) {
    const { rel, spec, target } = typeImports[i]
    const targetRel = relOf(target)
    if (sources.has(targetRel)) continue
    const own = importsOf(io.readFile(target))
    if (own.length === 0) continue
    if (own.every((imp) => imp.types)) {
      typeFiles.push(targetRel)
      queue.push(target)
      drain()
      continue
    }
    const key = `${rel} ${targetRel}`
    if (refused.has(key)) continue
    refused.add(key)
    problems.push(`src/${rel}: types from '${spec}', which runs code of its own: move them to a types file`)
  }

  // The database's types are held slim whenever the copy imports them (`DATABASE_TYPES`), read for the names in every
  // file of the copy and in each edge file outside it that imports the slim file.
  // A file whose database types are aliases (`databaseAliases`) is written with each alias's body inlined and its
  // import pointed at the core, so its import of the generated file holds the slim file no more.
  const rowFiles = new Map()
  for (const [rel, { abs, source }] of sources) {
    const row = databaseAliases(source)
    if (row && relOf(find(abs, row.spec) ?? '') === DATABASE_TYPES) rowFiles.set(rel, row)
  }
  const dbSource = rowFiles.size > 0 || typeImports.some((t) => relOf(t.target) === DATABASE_TYPES) ? io.readFile(join(src, DATABASE_TYPES)) : null
  const parts = dbSource === null ? null : databaseParts(dbSource)
  if (dbSource !== null && !parts) problems.push(`src/${DATABASE_TYPES}: not in the shape \`supabase gen types typescript\` writes, so the copy cannot take its parts`)
  const rowTexts = new Map()
  let coreHeld = false
  for (const [rel, row] of rowFiles) {
    if (!parts) break
    const corePath = posix.relative(posix.dirname(rel), DATABASE_CORE).replace(/^(?!\.)/, './')
    const inlined = inlineDatabaseAliases(sources.get(rel).source, row, parts, corePath)
    for (const why of inlined.problems) problems.push(`src/${rel}: ${why}`)
    rowTexts.set(rel, inlined.text)
    if (inlined.needsCore) coreHeld = true
  }
  const databaseHeld = sources.has(DATABASE_TYPES) || typeImports.some((t) => relOf(t.target) === DATABASE_TYPES && !rowFiles.has(t.rel))
  const held = new Set([...sources.keys(), ...(databaseHeld ? [DATABASE_TYPES] : []), ...(coreHeld ? [DATABASE_CORE] : [])])
  if (databaseHeld && !sources.has(DATABASE_TYPES)) typeFiles.push(DATABASE_TYPES)
  if (coreHeld) typeFiles.push(DATABASE_CORE)
  const typeReaders = []
  if (databaseHeld && io.list && io.exists(join(root, TYPE_READERS_DIR))) {
    const slimAbs = join(root, OUT_DIR, DATABASE_TYPES)
    for (const rel of io.list(join(root, TYPE_READERS_DIR))) {
      const abs = join(root, TYPE_READERS_DIR, rel)
      if (!rel.endsWith('.ts') || abs.startsWith(join(root, OUT_DIR) + '/')) continue
      const source = io.readFile(abs)
      if (importsOf(source).some((imp) => imp.spec.startsWith('.') && resolve(dirname(abs), imp.spec) === slimAbs)) typeReaders.push({ rel: posix.join(TYPE_READERS_DIR, rel), source })
    }
  }

  // 2. Each file's imports for where it lands: a value import with `.ts`; types alone as `import type`, at the copy's
  // own file when it holds one, else at the file in src with its `.ts` (one that imports nothing, step 1 says). A
  // package's types (`PACKAGE_TYPES`) are written for Deno, so `deno check` resolves the client's type.
  const files = new Map()
  for (const rel of [...sources.keys()].sort()) {
    if (rel === DATABASE_TYPES) continue
    const { abs, source } = sources.get(rel)
    // A file whose database aliases are inlined starts from that text; its other imports are written like any other's.
    const inlined = rowTexts.has(rel)
    let out = inlined ? rowTexts.get(rel) : source
    for (const imp of importsOf(source)) {
      if (!imp.spec.startsWith('./') && !imp.spec.startsWith('../')) {
        const deno = PACKAGE_TYPES[imp.spec]
        if (deno && imp.types) out = out.replace(imp.whole, `${imp.indent}${imp.kind}${imp.typeNames ? ` type { ${imp.typeNames.join(', ')} } ` : imp.clause}from ${imp.quote}${deno}${imp.quote}`)
        continue
      }
      const target = find(abs, imp.spec)
      if (!target) continue
      const targetRel = relOf(target)
      const dotted = (to) => (to.startsWith('.') ? to : `./${to}`)
      const to = held.has(targetRel)
        ? dotted(posix.relative(posix.dirname(rel), targetRel))
        : dotted(posix.relative(posix.dirname(posix.join(OUT_DIR, rel)), posix.join('src', targetRel)))
      const clause = imp.typeNames ? ` type { ${imp.typeNames.join(', ')} } ` : imp.clause
      out = out.replace(imp.whole, `${imp.indent}${imp.kind}${clause}from ${imp.quote}${to}${imp.quote}`)
    }
    files.set(rel, HEADER(rel) + (inlined ? ALIAS_HEADER : '') + out)
  }
  if (databaseHeld && parts) {
    const words = new Set()
    for (const { source } of [...sources.values(), ...typeReaders]) for (const w of stringWords(source)) words.add(w)
    const slim = slimDatabase(dbSource, words)
    files.set(DATABASE_TYPES, DATABASE_HEADER(slim.kept) + slim.text)
  }
  if (coreHeld && parts) files.set(DATABASE_CORE, CORE_HEADER + slimDatabase(dbSource, new Set()).text)
  files.set('index.ts', indexOf([...held].sort()))
  return { files, problems, typeFiles: typeFiles.sort(), typeReaders: typeReaders.map((r) => r.rel).sort(), aliasFiles: [...rowFiles.keys()].sort() }
}

/** The copy's index: what the readers import, and the files it holds. */
function indexOf(held) {
  const lines = [
    `// GENERATED by scripts/edge-kernels.mjs. Do not edit: run \`npm run gen:edge-kernels\`. The functions that import the copy are IMPORTERS in that script.`,
    `// The kernels the portals' reads run on the edge (the schedule's PR 14b): ${held.length} files from src, in its layout.`,
    ...held.map((f) => `//   src/${f}`),
  ]
  for (const [entry, { values, types }] of Object.entries(ENTRIES)) {
    if (values.length > 0) lines.push(`export { ${values.join(', ')} } from './${entry}'`)
    if (types.length > 0) lines.push(`export type { ${types.join(', ')} } from './${entry}'`)
  }
  for (const [file, types] of Object.entries(OUTSIDE_TYPES)) {
    const to = held.includes(file) ? `./${file}` : posix.relative(OUT_DIR, posix.join('src', file))
    lines.push(`export type { ${types.join(', ')} } from '${to}'`)
  }
  return `${lines.join('\n')}\n`
}

/** What `--check` and the test say: each file added, changed or no longer in the copy. */
export function copyDifferences(root, copy, io = { readFile: (p) => readFileSync(p, 'utf8'), exists: existsSync, list: listFiles }) {
  const dir = join(root, OUT_DIR)
  const onDisk = io.exists(dir) ? io.list(dir) : []
  const out = []
  for (const [rel, content] of copy) {
    const path = join(dir, rel)
    if (!io.exists(path)) out.push(`missing ${OUT_DIR}/${rel}`)
    else if (io.readFile(path) !== content) out.push(`changed ${OUT_DIR}/${rel}`)
  }
  for (const rel of onDisk) if (!copy.has(rel)) out.push(`no longer in the copy ${OUT_DIR}/${rel}`)
  return out
}

/** Every file under a directory, as paths relative to it. */
function listFiles(dir) {
  const out = []
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name)
      if (e.isDirectory()) walk(p)
      else out.push(relative(dir, p).split('\\').join('/'))
    }
  }
  walk(dir)
  return out.sort()
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const { files, problems } = generateEdgeKernels(root)
  if (problems.length > 0) {
    console.error(`edge kernels: refused\n  ${problems.join('\n  ')}`)
    process.exit(1)
  }
  if (process.argv.includes('--check')) {
    const diffs = copyDifferences(root, files)
    if (diffs.length > 0) {
      console.error(`edge kernels: the copy differs from src. Run \`npm run gen:edge-kernels\`.\n  ${diffs.join('\n  ')}`)
      process.exit(1)
    }
    console.log(`edge kernels: the copy matches src (${files.size - 1} files).`)
  } else {
    const dir = join(root, OUT_DIR)
    for (const rel of existsSync(dir) ? listFiles(dir) : []) if (!files.has(rel)) rmSync(join(dir, rel))
    for (const [rel, content] of files) {
      mkdirSync(dirname(join(dir, rel)), { recursive: true })
      writeFileSync(join(dir, rel), content)
    }
    console.log(`edge kernels: wrote ${files.size - 1} files and the index to ${OUT_DIR}.`)
  }
}
