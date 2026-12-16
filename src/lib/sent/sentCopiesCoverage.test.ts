/**
 * Sent copies — the ratchet (v2.4554). The owner's rule: every time we send someone something,
 * a copy is kept in Documents, and a print counts as a send. This test reads the source for
 * every file that prints and holds each one to one of three answers:
 *
 *   1. it files a copy (it imports `lib/sent/sentCopiesIo`), or
 *   2. it is on `PRINTS_OWED` — it goes to someone outside and does not file yet, or
 *   3. it is on `NOT_A_SEND`, with the reason.
 *
 * A new file that prints fails here until it has an answer. `PRINTS_OWED` only shrinks: wire
 * the file with `printAndFile` and remove its row. The plan is `docs/SENT_COPIES.md`.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = join(__dirname, '..', '..')

/** A call that puts a page on paper. */
const PRINTS = /openHtmlPrintWindow\(|printHtmlInNewWindow\(|print:\s*true|\.print\(\)/
const FILES_A_COPY = /lib\/sent\/sentCopiesIo'|from '\.\/sentCopiesIo'/

/** Goes to someone outside the company and keeps no copy yet. Remove a row when the file is wired. */
const PRINTS_OWED: ReadonlyArray<string> = []

/** Prints that are not a send, each with why. */
const NOT_A_SEND: Readonly<Record<string, string>> = {
  'components/developments/DevelopmentScheduleCard.tsx': 'the days they gave, the sheet the office prints for a site from the Schedule look, every day the customer gave for a stage to be ready (Before we start, punch list #382 PR 11, v2.8111): the office\'s own record, which its foot says is not sent to the customer, not a send',
  'components/materials/LabelsPrintModal.tsx': 'the box labels the office prints for its own cages on a job site, a Letter sheet or a strip of tape per box (Materials on site, #209; its own file since v2.6801, #294): paper for the crew, not a send',
  'components/machines/MachineLabelModal.tsx': 'the label the office prints to stick on a machine, its QR the door to the pre-use check (punch list #270, v2.6557): paper for the crew like the box label, not a send',
  'components/contracts/PrintCodeWindow.tsx': 'the sheet the office prints to hang where people sign, its code the door to one paper for a set time (Printed signing codes, punch list #458 step 8, v2.9112): paper for a wall like the machine label, and each paper a scan makes files its own copy when its person starts it, through signing-code-open (call S7-1, v2.9252), not a send',
  'components/materials/PrintStickersModal.tsx': 'the run of reserved stickers the office prints on tape before the boxes exist (Stickers before boxes, punch list #329, v2.7272): paper for the crew like the box label, not a send',
  'components/materials/ManifestPrintModal.tsx': 'the manifest the office prints to laminate and hang on its own cages and boxes on a job site (Materials on site, #209, v2.6366): paper for the crew like the label, not a send',
  'components/materials/SiteMaterialsReportModal.tsx': 'the material location report the office prints for itself, what is in every cage and box across a development (punch list #268, v2.6533): a reading of the ledger like the manifest, not a send',
  'components/billing/BillsPaidByDay.tsx': 'the payments of a month, a day at a time, printed for the office\'s own file (Bills sent, By day paid, punch list #422): a reading of the payment rows, not a send',
  'components/billing/BillsSentLedger.tsx': 'a bill\'s record of its sends and the list of bills sent, printed for the office\'s own file or for counsel (Bills sent, punch list #327, v2.7055 and v2.7056): a reading of the sent copies, not a send',
  'components/jobs/SubPaymentsLedger.tsx': 'the list of payments made to subs, printed for the office to hold beside a bank statement (Jobs → Subs → Ledger, punch list #347, v2.7174): our own money report, a reading of the payments, not a send',
  'lib/jobsDocuments/printWindow.ts': 'the print helper itself',
  'lib/bidDocuments/htmlDoc.ts': 'the print helper itself',
  'lib/sent/sentCopies.ts': 'the Print button of the window a kept copy opens in',
  'lib/sent/sentCopiesIo.ts': 'printAndFile itself: the print that files',
  'lib/jobs/lienNoticePreview.ts': 'the Print button inside a preview page; the send is filed where the notice is sent',
  'components/jobs/LienGetItRight.tsx': 'the card of the run\'s one print, a door to the press in useLienRunPrint (print.print()), which opens the print window and files each paper\'s copy (punch list #362, step 6, v2.8536); nothing prints here',
  'components/UserReviewModal.tsx': 'our own review of a teammate',
  'components/people/personFile/PersonThemesView.tsx': 'the By theme list a dev prints to read with counsel (punch list #269, v2.6547): a reading of one person’s HR file, dev-only, never in a list the whole office reads',
  'components/logbook/LogbookPrint.tsx': 'one teammate’s licensing record (punch list #255, v2.6472), attached behind the board’s own form: it holds one person’s hours, so it stays out of the list the whole office reads, like a review of a teammate',
  'components/bids/BidSubmissionFollowupTab.tsx': 'a follow-up sheet for our own account managers',
  'components/bids/BidsTakeoffTab.tsx': 'our own takeoff sheets; the schedule that goes to the GC is filed from the cover letter tab',
  'components/partnerships/PartnershipAgreementsTab.tsx': 'a partnership notice: kept on the partnership itself (notice_html), never in a list the whole office reads',
  'components/settings/ContractReaderModal.tsx': 'reading a contract in Settings; a contract that goes to someone is filed where it is sent',
  'components/contracts/ClauseSamplePrint.tsx': 'the sample of a paper built from settings, printed from the Contract Book’s preview (punch list #389, step 2, v2.8020): the paper put together for a made-up party with SAMPLE across every page, for the office to read, so nothing goes to anyone',
  'lib/bidDocuments/costEstimatePage.ts': 'our own cost estimate: it holds cost and margin',
  'lib/bidDocuments/pricingPage.ts': 'our own pricing sheet: it holds cost and margin',
  'components/bids/BidsBuilderReviewTab.tsx': 'a call sheet for our own callers',
  'components/jobs/JobsGcReviewModal.tsx': 'a call sheet for our own callers',
  'components/jobs/JobsStagesTab.tsx': 'the Billed Awaiting Payment report, our own money report for a teammate; the GC statement it also prints files its copy through lib/jobs/gcReviewShellIo (v2.6096)',
  'components/jobs/JobHoursStoryModal.tsx': 'our own report on a job',
  'components/jobs/JobSummaryCostCellDrilldownModal.tsx': 'our own cost report',
  'components/jobs/JobsWeeklyMoneyModal.tsx': 'our own money report',
  'components/jobs/JobsWeeklyMovementModal.tsx': 'our own movement report',
  'components/jobs/JobCostsTabCharts.tsx': 'our own cost report, the Costs tab on paper: it holds wages and margin',
  'pages/GcMarginReport.tsx': 'our own margin report on a GC (punch list #485): it holds cost and profit by job, for the owner or a dev alone, and goes to nobody',
  'pages/DevelopmentPage.tsx': 'our own cost report, the Scoreboard on paper (v2.6534): it holds wages, overhead and margin for every job on the site, for a dev or a controller alone',
  'components/developments/DevelopmentTimeline.tsx': 'our own cost report, the Development page’s Timeline on paper (punch list #257, v2.6499): it holds wages, overhead and the cash position, for a dev or a controller alone',
  'components/charges/StatementsOfChargesSection.tsx': 'the office copy of a saved Statement of charges printed again from its snapshot (punch list #254): it holds the premium and the shortfall, our own report; the customer copy is filed where the window prints it',
  'lib/people/hoursStatementPrint.ts': 'the signed hours statement printed to be signed with a pen (punch list #212, PR 2): it holds wages, and the copy that goes to the worker is filed where it is sent for signature, from PR 3',
  'components/pay/PayStubViewModal.tsx': 'a pay stub: pay stays with payroll, never in a list the whole office reads',
  'lib/peopleDocuments/buildPayStubHtml.ts': 'a pay stub: pay stays with payroll, never in a list the whole office reads',
  'components/people/teamSummary/TeamSummaryDrilldownModal.tsx': 'our own team report',
  'components/people/teamSummary/TeamSummaryInline.tsx': 'our own team report',
  'lib/peopleDocuments/buildTeamSummaryHtml.ts': 'our own team report',
  'components/jobs/legal/LegalPortalLienGrid.tsx': 'the law firm prints from its own portal page',
  'pages/CustomerPortal.tsx': 'the customer prints from their own portal page',
  'pages/BuilderLink.tsx': 'whoever holds a sheet\'s link prints it from the public page',
  'pages/HazmatNoticePublic.tsx': 'the customer prints from the public notice page',
  'pages/LegalPortal.tsx': 'the law firm prints from its own portal page',
  'pages/PartnerStatement.tsx': 'the partner prints from their own statement page',
  'pages/SubPortal.tsx': 'the sub prints from their own portal page',
  'components/gc/gcTradePortalPrint.ts': 'the trade partner prints its own list of papers from its own portal page',
  'components/gc/messages/MessageWindow.tsx': 'one message from a person\'s thread, printed or saved as a PDF: the message is kept in the thread already',
  // Punch list #220 (v2.6211): a sworn statement's paper, printed for its affiant to read and sign.
  'components/jobs/legal/LegalStatementPrintSheet.tsx': 'a sworn statement\'s draft, printed for its affiant to read and sign: each print is kept on the statement\'s own row (the text as printed, by whom, which face) and the signed copy is filed on the matter\'s Evidence when it comes back; a document per print would bury the day',
  'components/jobs/legal/LegalTimelinePanel.tsx': 'a door to the statement\'s print sheet ({ print: true }); nothing prints here',
  'components/jobs/legal/LegalDeskPacketTab.tsx': 'a door to the statement\'s print sheet ({ print: true }); nothing prints here',
}

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) sourceFiles(path, out)
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(path)
  }
  return out
}

const printing = sourceFiles(SRC)
  .map((path) => ({ rel: relative(SRC, path).split('\\').join('/'), text: readFileSync(path, 'utf8') }))
  .filter((f) => PRINTS.test(f.text))

describe('every print has an answer', () => {
  it('a file that prints files a copy, is owed, or is not a send', () => {
    const unanswered = printing.filter((f) => !FILES_A_COPY.test(f.text) && !PRINTS_OWED.includes(f.rel) && !(f.rel in NOT_A_SEND)).map((f) => f.rel)
    expect(unanswered, 'These files print and keep no copy. File it with printAndFile (lib/sent/sentCopiesIo), or add the file to NOT_A_SEND with its reason.').toEqual([])
  })

  it('the owed list only names files that still print without filing', () => {
    const byRel = new Map(printing.map((f) => [f.rel, f]))
    const stale = PRINTS_OWED.filter((rel) => !byRel.has(rel) || FILES_A_COPY.test(byRel.get(rel)!.text))
    expect(stale, 'These files file a copy now, or no longer print. Remove their rows from PRINTS_OWED.').toEqual([])
  })

  it('no file is on both lists, and every reason is written', () => {
    expect(PRINTS_OWED.filter((rel) => rel in NOT_A_SEND)).toEqual([])
    expect(Object.entries(NOT_A_SEND).filter(([, why]) => why.trim().length < 8)).toEqual([])
    const known = new Set(printing.map((f) => f.rel))
    expect(Object.keys(NOT_A_SEND).filter((rel) => !known.has(rel)), 'These files no longer print. Remove their rows from NOT_A_SEND.').toEqual([])
  })
})
