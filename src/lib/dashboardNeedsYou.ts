import { CODE_NEEDS_YOU_PRESS } from './contracts/codeNeedsYou'
import type { UserRole } from '../types/userRole'
import type { SubmittalNudge } from './submittals/submittalNeedsYou'
import type { InKindCreditsDue } from './inKind/inKindCreditsDue'
import { needsYouInKindWords } from './inKind/inKindWords'
import { isOfficeRole } from './doorRoles'
import { lowRatingsWords } from './ratings/ratingsOffice'
import { describeBacklogAge } from './bids/robotBacklog'
import { robotAsleepWords, robotBlockedWords } from './bids/robotSilence'
import { ROBOT_FIXTURES_WAIT_ACTION, robotFixturesWaitWords } from './bids/robotFixturesNeedsYou'
import { questionMinutesEstimate } from './bids/standingRulings'
import { formatLostBidNudgeValue, type LostBidNudge } from './dashboardLostBidNudge'
import { withScopeLabel } from './bids/bidSentCounts'
import { jobFollowupBreakdownPhrase, type JobFollowupStage } from './jobs/jobFollowupQueue'
import type { RoadmapNudge } from './dashboardRoadmapNudge'
import { gcReviewGcsToDo, type GcReviewNudgeState } from './jobs/gcReviewCertification'
import type { GcReviewWeekStatus } from './gcReviewCertifications'
import { bulkHoursAlertDetail, bulkHoursAlertTitle, bulkHoursAlertsSummary, type BulkHoursAlert } from './clock/bulkHoursAlert'
import { formatDispatchNoteDaysAgoShortPhrase } from '../utils/dispatchNoteDisplay'
import type { RobotLockedShadow } from './bids/robotLockedShadows'
import { formatYmdMonthDay } from './jobs/billedExpectedPay'
import type { BankReturnedPayments } from './jobs/bankReturnedDeposits'
import { arReturnCaseView, type ArReturnCaseRow } from './jobs/arReturnCase'

/**
 * Needs You card (v2.2339, CX-audit Phase 3): the pure item builder behind the
 * dashboard's unified attention list. v1 consolidated the four hook-driven
 * banners (AR deposits, own stale tally, team stale tally, lost-bid reasons);
 * the self-gating banners fold in item-by-item — job follow-ups joined in
 * v2.2487, team reviews in v2.2488, roadmap needs-name in v2.2489, GC weekly
 * in v2.2490 (its green "done" state stays a notice below the card),
 * bulk-delete in v2.2491 (red severity + secondary snooze/dismiss actions),
 * claim-dev in v2.2492 — the migration is complete: every attention banner
 * now lives in this one list (GC weekly's green "done" notice excepted).
 *
 * Gating mirrors the banners it replaces exactly: an item appears only when its
 * banner would have rendered. Order is worst-first (v2.2493): items sort by
 * NEEDS_YOU_RANK tier, then biggest figure first within a tier (ties keep
 * build order) — see the rank table for what "worst" means here.
 */

/** red (v2.2491) = a destructive event to investigate, not a work queue — loudest rail in the card. */
import type { LienDeskNeedsYou } from './jobs/lienDesk'
import type { LienLeaderSignCard } from './jobs/lienLeaderSignCard'
import { docsmitCreditLine } from './mail/docsmitSettings'
import { LIEN_SUIT_COUNSEL_LEAD_DAYS } from './jobs/lienDeadlines'
import type { CapacityUnderStreak } from './jobs/jobSummaryCapacity'
import { daysBetweenYmd } from './jobs/billedExpectedPay'
import { SUPPLY_MOVE_WINDOW_CLOSE } from './ageState'
import { calendarYmdInAppTzFromIso, todayYmdInAppTz } from '../utils/dateUtils'
import { followupNamesLine, type BidFollowupsDue } from './bids/bidFollowupsDue'
import { vehicleRecordGapWords, type VehicleRecordGap } from './vehicleRecordGaps'
import type { GcNeedsYou } from './gc/needsYou'
import type { CustomerMessagesCounts } from './followUp/customerCounts'
import { WHAT_WAITED_WORDS, type WhatWaited } from './messages/whatWaited'
import type { TodaysSendsNeed } from './offers/offers'
import { plainSentence } from './valuesInPlace'
import { STALE_COUNT_DAYS } from './materials/onSite'
import { nudgeWords } from './research/permitBuilders'
import { lookAlikeNudgeWords } from './research/lookAlikeWorklist'
import { STAGES_DONE_ACTION, stagesDoneDetail, stagesDoneTitle, type StagesDone } from './needsYou/stagesDone'
import { LOADS_TO_CALL_ACTION, loadsToCallDetail, loadsToCallSeverity, loadsToCallTitle, type LoadsToCall } from './needsYou/loadsToCall'
import { PAPER_PROPOSALS_ACTION, paperProposalsDetail, paperProposalsTitle, type PaperProposalsWaiting } from './needsYou/paperProposals'
import { GC_HOLDS_STOP_CREW_ACTION, gcHoldsStopCrewDetail, gcHoldsStopCrewTitle, type GcHoldsStopCrew } from './needsYou/gcHoldsStopCrew'
import { GC_PICKS_UNREAD_ACTION, gcPicksUnreadDetail, gcPicksUnreadTitle, type GcPicksUnread } from './needsYou/gcPicksUnread'
import { START_OWED_ACTION, startOwedDetail, startOwedTitle, type StartAnswersOwed } from './needsYou/startAnswersOwed'
import type { HeldChecksNeedsYouLine } from './jobs/heldCheck'

/**
 * The Dashboard's "N test reports ready to send" (v2.3301, dial A): every
 * draft `job_test_reports` row the caller can read, split into complete
 * (nothing but the recipient missing) and incomplete (a verdict or findings
 * still owed). RLS scopes the rows; the office roles are the callers.
 */
export type TestReportsReady = {
  ready: number
  incomplete: number
  /** Newest complete draft first, else the newest incomplete one — the card opens it. */
  first: { reportId: string; jobId: string; jobLabel: string; reportLabel: string } | null
  /** Up to three job labels for the detail line. */
  jobLabels: string[]
}

/**
 * One burst of deletions, as `list_bulk_deletion_alerts` answers it. Its home is here, beside the notice it becomes
 * (punch list #434: a lower layer reads nothing from one above it, `npm run check:layers`).
 * `src/hooks/useBulkDeleteAlerts.ts` exports it again.
 */
export type BulkDeleteAlert = {
  actor_id: string
  actor_name: string
  bundles: number
  row_count: number
  window_start: string
  window_end: string
  tables: string[]
}

/**
 * Residential build, R8 · 14: the Customers line, built, counted and wired. On since R2 PR 3b (v2.5451), with the
 * `/messages` route of R2 PR 1 there for its press. False takes the line off the card and stops the counts' read.
 */
export const CUSTOMER_MESSAGES_LINE_ON = true

/** Where the Customers line's press goes: Messages, its customers only. */
export const CUSTOMER_MESSAGES_HREF = '/messages?kind=customer'

/* The headline and figure always count the same group. One person can need more than one action. */
export function customerMessagesLine({ needReply, weOwe, toSort }: CustomerMessagesCounts) {
  const n = needReply || weOwe || toSort
  const people = n === 1 ? '1 customer' : `${n} customers`
  const needs = n === 1 ? 'needs' : 'need'
  const title = needReply ? `${people} ${needs} a reply` : weOwe ? `${people} ${needs} follow-up` : `${people} to sort`
  const parts = []
  if (needReply && weOwe) parts.push(`${weOwe} follow-up${weOwe === 1 ? '' : 's'} owed`)
  if ((needReply || weOwe) && toSort) parts.push(`${toSort} to sort by job or teammate`)
  const detail = parts.length ? parts.join('. ') + '.' : needReply ? 'Review the messages waiting for you.' : weOwe
    ? 'Check what we promised or who needs a call.' : 'Choose the job or the teammate who will handle it.'
  return { title, detail, figure: n > 99 ? '99+' : String(n) }
}

/** Whole days from today (the company calendar) to a 'YYYY-MM-DD' — the Lien desk cards' urgency. */
function daysUntilYmd(ymd: string): number | null {
  return daysBetweenYmd(todayYmdInAppTz(), ymd)
}

/** "Aug 24" for a 'YYYY-MM-DD' — the capacity card's week names (pure; no calendar-zone shift on a plain date). */
function monthDayLabel(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(y || 1970, (m || 1) - 1, d || 1)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

export type NeedsYouSeverity = 'blue' | 'amber' | 'gray' | 'red'

/**
 * Which product an item belongs to (journey-map Tier-2 #41). `company` is the
 * default — the office's worst-first stack. `roadmap` is the planning
 * work (the "N roadmap tasks need a person" card): it shows to the office
 * (punch list #188 row 37, v2.6758; a dev alone before), and groups AFTER the
 * company stack instead of ranking inside it at tier 50 — personal-farm planning was sitting between lien
 * deadlines and team reviews.
 */
export type NeedsYouKind = 'company' | 'roadmap'

export type NeedsYouItem = {
  /** Stable key — also the telemetry target (`#<key>`) and the action-dispatch handle. */
  key:
    | 'ar-deposits'
    | 'returned-check'
    | 'held-checks'
    | 'tally-self'
    | 'tally-team'
    | 'lost-bids'
    | 'bid-followups'
    | 'paid-claims-stale'
    | 'money-on-my-bids'
    | 'team-reviews'
    | 'statement-round'
    | 'roadmap-needs-person'
    | 'job-followups'
    | 'customer-messages'
    | 'todays-sends'
    | 'while-off'
    | 'tagged-notes'
    | 'job-papers'
    | 'signing-code-after'
    | 'job-paper-proposals'
    | 'gc-picks-unread'
    | 'rating-low'
    | 'gc-review-weekly'
    | 'bulk-delete'
    | 'bulk-hours'
    | 'claim-dev'
    | 'robot-audits'
    | 'robot-locked'
    | 'robot-asleep'
    | 'robot-blocked'
    | 'astra-review'
    | 'robot-fixtures-wait'
    | 'robot-answered'
    | 'lien-unconditional'
    | 'lien-waivers-to-sign'
    | 'demand-deadline'
    | 'lien-serve-copy'
  | 'lien-tracking-owed'
    | 'docsmit-credit'
    | 'lien-suit-year'
    | 'lien-window-missed'
    | 'lien-notice-draft'
    | 'lien-notice-approve'
    | 'lien-notice-sign'
    | 'lien-notice-batch'
    | 'lien-file-window'
    | 'owner-records-signed'
    | 'd22-uncoded'
    | 'hours-approvals'
    | 'typed-hours'
    | 'label-approvals'
    | 'contract-missing'
    | 'contract-stale'
    | 'work-orders-unpriced'
    | 'jobs-no-kind'
    | 'in-kind-credit-due'
    | 'projects-no-baseline'
    | 'stages-done-not-billed'
    | 'loads-to-call'
    | 'start-answers-owed'
    | 'receipts-to-chase'
    | 'line-budgets-review'
    | 'materials-count-due'
    | 'materials-missing-week'
    | 'jobs-stale-open'
    | 'capacity-under'
    | 'dispatch-requests-aged'
    | 'hr-reports-pending'
    | 'away-back-day'
    | 'job-account-missing'
    | 'job-account-window'
    | 'supply-payments-how'
    | 'vehicle-records-missing'
    | 'customer-waiting'
    | 'price-matrix-ready'
    | 'price-requests-late'
    | 'gc-follow-up'
    | 'gc-holds-stop-crew'
    | 'permits-to-skim'
    | 'permit-look-alikes'
    | 'contract-clauses'
    | 'robot-backlog'
    | 'test-reports-ready'
    | 'legal-review'
    | 'legal-actions'
    | 'legal-firm-activity'
    | 'submittal-not-started'
    | 'submittal-unopened'
    | 'submittal-sent-back'
    | 'submittal-lead-time'
  severity: NeedsYouSeverity
  /** Product the item belongs to — omitted means `company`. See `NeedsYouKind`. */
  kind?: NeedsYouKind
  /** Walk-mode eyebrow. */
  kicker: string
  title: string
  detail: string
  /** Right-aligned figure in cards mode (count or $), shown big in walk mode. */
  figure: string
  actionLabel: string
  /** Small link-style follow-ups (v2.2491) — e.g. snooze/dismiss on alert items. Parent dispatches by key. */
  secondary?: Array<{ key: string; label: string }>
  /**
   * The leader's lien notices as a card of its own (v2.7435): the Cards view draws `LienLeaderSignCard` from it in
   * place of the row. The title, the detail and the action above still say it for Walk the list and a fold's summary.
   */
  lienSign?: LienLeaderSignCard
  /** The address this press opens in place of the line's own door (v2.7435): one notice of the leader's card. */
  openHref?: string
  /** Drawn before every other line (v2.7435): the leader's lien card while a window is inside the week or closed. */
  first?: boolean
  /**
   * A row that shows its values (punch list #424): the Cards view draws these in place of the title and the detail.
   * The title and the detail above still say it, as plain words, for Walk the list, a fold's summary and a trail chip.
   */
  shown?: NeedsYouShown
  /**
   * The number the destination will show when this card opens it (v2.2896,
   * journey-map Tier-2 #16), when the destination counts a wider pile than the
   * card — e.g. the tally card's "100 over 2 days" opens a page saying "105
   * unlinked". Recorded on the click (`needsYouClickTarget`) so the two can be
   * audited against each other; omitted when card and destination say the same
   * number by construction.
   */
  destinationFigure?: string
}

/**
 * What a row shows in place of a sentence (punch list #424). Every string may hold values a kernel marked with `val`
 * (`valuesInPlace.ts`): the card draws each value bold and the fixed words around it in grey, so a person can tell
 * what changes from what does not.
 */
export type NeedsYouShown = {
  /** The title, its count marked: *⟪3⟫ texts to send*. */
  title: string
  /** The names it is about, each marked. '' when the chips carry the names. */
  names: string
  /** One thing shown as itself: the words of the one text that waits. */
  peek: string | null
  chips: ReadonlyArray<{ kind: 'timed' | 'held' | 'old'; text: string }>
}

/**
 * Worst-first tiers (v2.2493). Lower = worse = higher in the card and first in
 * Walk the list. The tiers, in words: destructive/security events, then money
 * already received but not applied, then the hard weekly deadline, then
 * billing accuracy, then revenue chasing, then people/planning, then hygiene.
 * Items sharing a tier sort by figure (biggest pile first), ties keep build
 * order. New items MUST pick a tier here — the type makes forgetting a
 * compile error.
 */
export const NEEDS_YOU_RANK: Record<NeedsYouItem['key'], number> = {
  'bulk-delete': 0,
  // A burst of typed hours is not an attack, but it is the one thing a second person must see the same day.
  'bulk-hours': 5,
  'claim-dev': 0,
  'customer-waiting': 0,
  'ar-deposits': 10,
  // A customer's word that they paid with nothing landed in a week: the hearer asks the customer before the office chases.
  'paid-claims-stale': 12,
  // The estimator's own chase list: the money open on the jobs they sold, past their word first.
  'money-on-my-bids': 14,
  // Money tier: a returned check still counted as paid overstates the job, the Pipeline and the lien claim.
  'returned-check': 10,
  // Money tier: a check at the bank that nobody has held for its bills, or one the bank has answered (punch list #437).
  'held-checks': 10,
  'lien-unconditional': 20,
  // The leader's own signatures on waivers going to GCs (v2.4276): a bill is waiting on it.
  'lien-waivers-to-sign': 20,
  'gc-review-weekly': 20,
  'tally-self': 30,
  'tally-team': 30,
  'job-followups': 40,
  // Revenue chasing tier, beside the quiet jobs: a customer waiting on our answer (residential build, R8 · 14).
  'customer-messages': 40,
  // The same tier: the texts the morning run prepared for the office to press (Today's sends, v2.5595).
  'todays-sends': 40,
  // The same tier: the pushes the viewer's own Push me hours held while they were off (v2.6060, punch list #141 PR 4).
  'while-off': 40,
  // Tagged job notes (punch list #363): a teammate waits on the viewer's answer, beside the customers who wait on the office.
  'tagged-notes': 40,
  // Papers before a job opens: a job stays shut to the viewer until they sign, so it sits above the chasing tier.
  'job-papers': 30,
  // What happened after a signing code ended (punch list #458, step 7b): news for whoever showed it, with nobody waiting on them.
  'signing-code-after': 60,
  // A GC waits on the office's answer to a proposal for a job's paper (punch list #389, step 6), beside the customers who wait.
  'job-paper-proposals': 40,
  // A GC's picks to read (punch list #404, step 10): a read, not a wait. The picks set nothing, so it sits with the hygiene lines.
  'gc-picks-unread': 60,
  // The same tier: a customer who gave three stars or fewer and nobody has called (the review ask, v2.5946).
  'rating-low': 40,
  // Revenue chasing tier: a call somebody promised a GC for a day, due or missed.
  'bid-followups': 40,
  'demand-deadline': 40,
  'lien-serve-copy': 10,
  'lien-tracking-owed': 10,
  // The mail service's prepaid credit under the line (6b): the next run's envelopes would stop at a 402.
  'docsmit-credit': 10,
  'lien-suit-year': 20,
  'lien-window-missed': 40,
  'lien-notice-draft': 40,
  'lien-notice-approve': 40,
  // The leader's signature on an approved notice (v2.5087): the run holds it until his name is on it; one press each.
  'lien-notice-sign': 30,
  'lien-notice-batch': 40,
  'lien-file-window': 40,
  // An owner signed for our records on their portal and is waiting on us for the packet (punch list #86).
  'owner-records-signed': 20,
  'team-reviews': 50,
  'statement-round': 30,
  'roadmap-needs-person': 50,
  'robot-audits': 50,
  'robot-locked': 50,
  'robot-asleep': 50,
  'robot-blocked': 50,
  'astra-review': 50,
  'robot-fixtures-wait': 50,
  'robot-answered': 50,
  'hours-approvals': 50,
  'typed-hours': 50,
  'label-approvals': 40,
  'contract-missing': 40,
  'contract-stale': 50,
  'work-orders-unpriced': 40,
  // Hygiene tier: a fact to settle, and the readers that gate on a project wait on it (punch list #238, PR 2).
  'jobs-no-kind': 60,
  // Billing tier: a month of in-kind credit nobody has entered (punch list #301, PR 3). Its bills stay open until it is.
  'in-kind-credit-due': 30,
  // A project with no hours baseline: the Costs tab, the Projects board and the superintendent's line read nothing (punch list #234, PR 1a).
  'projects-no-baseline': 60,
  // Billing tier: a stage the crew put at 100% that sits on no bill (punch list #397, PR 7). Money earned and not asked for.
  'stages-done-not-billed': 40,
  // Scheduling: a load whose day passed or that holds work about to start (punch list #502). A crew waits on these.
  'loads-to-call': 40,
  // Scheduling: a customer owes us answers before a stage whose day to decide is near (punch list #382, PR 6). A crew goes on these.
  'start-answers-owed': 40,
  // Billing accuracy, a step under the charges themselves: a charge with no paper that no text can ask for (punch list #299).
  'receipts-to-chase': 40,
  // The owner's weekly look at the guesses (punch list #234, PR 1c): a review, not a bill.
  'line-budgets-review': 40,
  // Materials on site (punch list #209, v2.6728): the money that walked away this week sits with billing accuracy; a box due a count is hygiene.
  'materials-missing-week': 40,
  'materials-count-due': 60,
  'jobs-stale-open': 40,
  // People/planning tier: a crew running light for three weeks is a scheduling question, not a bill.
  'capacity-under': 50,
  'dispatch-requests-aged': 40,
  'hr-reports-pending': 50,
  // People tier: a teammate's Away note countdown has ended and the office said to be told (punch list #256 PR 9).
  'away-back-day': 30,
  'lost-bids': 60,
  'd22-uncoded': 60,
  'job-account-missing': 60,
  // Billing accuracy tier: a charge the house would still move onto the owner's account, and the window closes on a date.
  'job-account-window': 40,
  // Hygiene tier: the bills already read paid; what is missing is how the money was sent (v2.7469).
  'supply-payments-how': 60,
  // Hygiene tier: records to enter, though Review prices a company truck from them (v2.4700).
  'vehicle-records-missing': 60,
  'price-matrix-ready': 40,
  // Revenue chasing tier: a request past its date is a bid that cannot be priced on time.
  'price-requests-late': 40,
  // Revenue chasing tier: a trade partner's quote we need for our own bid (GC mode, Follow up).
  'gc-follow-up': 40,
  // An unsigned change order three days or fewer from stopping a crew (punch list #507, decision 7): red, with the dated money.
  'gc-holds-stop-crew': 20,
  // Revenue chasing tier: permits nobody has answered are work nobody has looked at (punch list #302).
  'permits-to-skim': 40,
  // Hygiene tier: a name answered once teaches the app whose permits are whose (punch list #307).
  'permit-look-alikes': 60,
  // A clause change the office made waits on a controller or a dev (Messages, cut 4c); the next paper sent carries it.
  'contract-clauses': 40,
  'robot-backlog': 60,
  'legal-review': 40,
  'legal-actions': 2,
  'legal-firm-activity': 20,
  // Revenue chasing tier: a test report is what the GC pays against.
  'test-reports-ready': 40,
  'submittal-lead-time': 30,
  'submittal-sent-back': 40,
  'submittal-unopened': 40,
  'submittal-not-started': 50,
}

/** "99+" reads as 100 so a capped figure still outranks anything two-digit. */
function figureValue(figure: string): number {
  const n = Number.parseInt(figure.replace(/[^0-9]/g, ''), 10)
  if (!Number.isFinite(n)) return 0
  return figure.endsWith('+') ? n + 1 : n
}

/** An item's product; `company` unless it says otherwise. */
export function needsYouKind(item: Pick<NeedsYouItem, 'kind'>): NeedsYouKind {
  return item.kind ?? 'company'
}

const KIND_ORDER: Record<NeedsYouKind, number> = { company: 0, roadmap: 1 }

/**
 * Stable worst-first sort — exported so surfaces that build items elsewhere can
 * reuse it. Company items first (by tier, then biggest figure); roadmap items
 * follow as their own group, ranked the same way among themselves (Tier-2 #41).
 */
/**
 * The move window's urgency (punch list #132, the Needs You line): red when the soonest
 * window closes within `SUPPLY_MOVE_WINDOW_CLOSE.redWithinDays`, amber within
 * `amberWithinDays`, gray beyond — and gray when no date is known.
 */
export function supplyMoveWindowSeverity(daysLeft: number | null): NeedsYouSeverity {
  if (daysLeft == null) return 'gray'
  if (daysLeft <= SUPPLY_MOVE_WINDOW_CLOSE.redWithinDays) return 'red'
  if (daysLeft <= SUPPLY_MOVE_WINDOW_CLOSE.amberWithinDays) return 'amber'
  return 'gray'
}

/** "Sun Oct 25, in 4 days" · "tomorrow, Thu Oct 22" · "today, Wed Oct 21" — when the soonest window closes, for the line's detail. */
export function supplyMoveWindowCloseWords(ymd: string, daysLeft: number): string {
  const [y, m, d] = ymd.split('-').map(Number)
  const day = new Date(Date.UTC(y || 1970, (m || 1) - 1, d || 1))
    .toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
    .replace(',', '')
  if (daysLeft <= 0) return `today, ${day}`
  if (daysLeft === 1) return `tomorrow, ${day}`
  return `${day}, in ${daysLeft} days`
}

/**
 * The Needs you line that carries the leader's lien card (v2.7435). The Cards view draws the card from `lienSign`; the
 * title, the detail and the action say the same thing for Walk the list and a fold's summary, and the line's own press
 * opens the first notice.
 */
export function lienLeaderSignItem(sign: LienLeaderSignCard): NeedsYouItem {
  const firstRow = sign.rows[0]
  return {
    key: 'lien-notice-approve',
    severity: sign.tone,
    kicker: sign.kicker,
    title: sign.title,
    detail: `${sign.detail}.`,
    figure: String(sign.count),
    actionLabel: firstRow ? firstRow.pressLabel.replace(/\s*[▸›]$/, '') : 'Open the Lien desk',
    lienSign: sign,
    ...(firstRow ? { openHref: firstRow.href } : {}),
    ...(sign.tone === 'red' ? { first: true } : {}),
  }
}

export function rankNeedsYouItems(items: NeedsYouItem[]): NeedsYouItem[] {
  // Array.prototype.sort is stable, so equal (kind, rank, figure) triples keep build order.
  return [...items].sort((a, b) => {
    // A line marked first leads the list whatever its tier (v2.7435).
    const first = Number(b.first === true) - Number(a.first === true)
    if (first !== 0) return first
    const kind = KIND_ORDER[needsYouKind(a)] - KIND_ORDER[needsYouKind(b)]
    if (kind !== 0) return kind
    const rank = NEEDS_YOU_RANK[a.key] - NEEDS_YOU_RANK[b.key]
    if (rank !== 0) return rank
    return figureValue(b.figure) - figureValue(a.figure)
  })
}

/**
 * The items a viewer may see (Tier-2 #41): roadmap-kind items are the owner's
 * (dev) — everyone else's stack is company work only. Applied inside
 * `buildNeedsYouItems`, so a hook that forgets its own gate still cannot put a
 * roadmap card on an office dashboard.
 */
export function visibleNeedsYouItems(items: NeedsYouItem[], role: UserRole | null | undefined): NeedsYouItem[] {
  if (isOfficeRole(role)) return items
  return items.filter((i) => needsYouKind(i) !== 'roadmap')
}

export type NeedsYouInputs = {
  role: UserRole | null
  /** null while loading — a loading source contributes no item (same as the banners). */
  arBankUnallocatedCount: number | null
  arBankEnabled: boolean
  /**
   * Deposits the bank returned that are still recorded as payments on jobs
   * (v2.3795) — read from Mercury's `failed` status; Edit Job's Unlink and
   * remove is the button. Off for roles that cannot read the bank table.
   */
  bankReturnedEnabled?: boolean
  bankReturned?: BankReturnedPayments | null
  /** Held checks (punch list #437, piece 3): the one line `heldChecksNeedsYou` worked out, or null with nothing to press. */
  heldChecks?: HeldChecksNeedsYouLine | null
  /** v2.4325: the open cases of checks that came back (on a job or not); preferred over bankReturned when present. */
  bankReturnCases?: ArReturnCaseRow[] | null
  /** Today on the company calendar, for the cases' words. */
  todayYmd?: string
  tallyStaleUnlinkedCount: number | null
  /** Every unlinked row (no age filter) — what `/tally` will say on open (v2.2896). Null while loading. */
  tallyUnlinkedCount?: number | null
  tallyStaffStalePeopleCount: number | null
  tallyStaffStaleTxCount: number | null
  tallyStaffEligible: boolean
  tallyMinAgeDays: number
  lostBidNudge: LostBidNudge | null
  lostBidNudgeLoading: boolean
  /** Promised bid calls due today or missed (v2.4426, `bidFollowupsDue`); null/absent = none. */
  bidFollowupsDue?: BidFollowupsDue | null
  /**
   * Team reviews overdue for the signed-in reviewer (v2.2488). The hook
   * self-gates (empty without Team access), so no enabled flag here.
   */
  teamReviewsOverdue: Array<{ id: string; name: string }>
  teamReviewCadenceDays: number
  /**
   * Roadmap "needs a person" nudges (v2.2489). The hook self-gates (empty
   * unless `canSeeRoadmapNeedsYou` — dev, not Task Mode — or under the
   * min-count threshold); the builder drops the item for non-dev roles anyway
   * (`kind: 'roadmap'`, Tier-2 #41).
   */
  roadmapNudges: RoadmapNudge[]
  /**
   * Job Follow-Up Mode queue (v2.2487). Quickfill passes enabled=false — its
   * dedicated Job follow-ups station already carries this count.
   */
  jobFollowupsEnabled: boolean
  /**
   * Open jobs idle 21+ days (v2.2825; since v2.5512 the Follow-ups deck's idle
   * cards, `useJobFollowupNudge().idle`, so the card and the deck's Idle lens say
   * one number). `mine` = jobs whose lead tech is the signed-in user, so the card
   * names a person. Null while loading; the hook reports zero on error.
   */
  staleOpenEnabled?: boolean
  staleOpen?: { count: number; total: number; mine: number; minIdleDays: number } | null
  /**
   * Field capacity under 60% three complete weeks running (Job Summary
   * follow-up 3) — `capacityUnderStreak` over the Capacity view's kernel for
   * the three weeks before this one. Null while loading, when three weeks
   * cannot be rated, or when any week cleared the line. Office set.
   */
  capacityUnderEnabled?: boolean
  capacityUnder?: CapacityUnderStreak | null
  /** Contract Desk (PR 4): jobs with no agreement on file + sent contracts gone quiet. */
  contractNudgeEnabled?: boolean
  contractNudge?: { missing: { count: number; revenueTotal: number }; stale: { count: number; oldestDays: number | null } } | null
  /**
   * Sub work-order drafts saved without a price (Work Orders tab PR 3,
   * v2.2829) — an assistant drafted them while taking the job in; the master
   * prices and sends. Null = nothing waiting / loading. Action opens Jobs →
   * Work Orders on the Drafts filter.
   */
  /**
   * The paid claims the signed-in person heard with nothing landed in a week (v2.5650, punch list #129): the count and
   * the oldest one's words, from `useMyStaleClaims`.
   */
  staleClaimsEnabled?: boolean
  staleClaims?: { count: number; firstLine: string } | null
  /** Money on my bids (v2.5651): the lens's rollup and counts for the signed-in person's jobs, from `useMyMoney`. */
  myMoneyEnabled?: boolean
  myMoney?: { open: number; rollup: string; pastWord: number; stale: number } | null
  unpricedWorkOrdersEnabled?: boolean
  unpricedWorkOrders?: { count: number; subNames: string[]; oldestDays: number | null } | null
  /** Working jobs `jobKind` reads as not set (punch list #238, PR 2). */
  jobKindGapsEnabled?: boolean
  jobKindGaps?: { count: number } | null
  /** Months of in-kind credit with no line, across the open monthly deals (punch list #301, PR 3). */
  inKindCreditsEnabled?: boolean
  inKindCredits?: InKindCreditsDue | null
  /** Working projects with no hours baseline (punch list #234, PR 1a). */
  baselineGapsEnabled?: boolean
  baselineGaps?: { count: number } | null
  /** Stages the crew put at 100% that sit on no bill, the most money first (punch list #397, PR 7). */
  stagesDoneEnabled?: boolean
  stagesDone?: Pick<StagesDone, 'rows' | 'usd'> | null
  /** Loads that need a call, what holds the next work first (punch list #502, decision 10). */
  loadsToCallEnabled?: boolean
  loadsToCall?: LoadsToCall | null
  /** What customers owe us before a stage starts, site by site (punch list #382, PR 6). */
  startAnswersOwedEnabled?: boolean
  startAnswersOwed?: StartAnswersOwed | null
  /** Card charges waiting on a receipt the text cannot get, with why (punch list #299, the step after PR 2). */
  receiptChasesEnabled?: boolean
  receiptChases?: { count: number; detail: string } | null
  /** The owner's weekly review of the assumed lines on this week's projects (punch list #234, PR 1c). */
  lineBudgetsReviewEnabled?: boolean
  lineBudgetsReview?: { lines: number; projects: number; assumedUsd: number; totalUsd: number } | null
  /** Materials on site (punch list #209, v2.6728): the boxes due a count and the week's shortfalls across every job with a box, from `useMaterialsOnSiteNeeds`. */
  materialsOnSiteEnabled?: boolean
  materialsOnSite?: { staleBoxes: number; staleJobs: number; missingLines: number; missingMoneyWeek: number; missingJobs: number } | null
  jobFollowupCount: number | null
  jobFollowupStageCounts: Record<JobFollowupStage, number> | null
  /**
   * Wednesday GC certification (v2.2490). Only the 'due' state becomes an
   * item; 'done' renders as a green notice outside the card. Quickfill passes
   * enabled=false — its dedicated GC weekly station already carries this.
   */
  gcReviewEnabled: boolean
  /**
   * The signed-in sender's personal statement round (v2.2771): certified GCs
   * assigned to them and not yet marked sent. Null = nothing waiting (or the
   * hook is disabled / still loading). The action opens GC Review straight
   * into the round overlay (`?round=1`).
   */
  statementRoundEnabled?: boolean
  /** `office` = the whole office's week (punch list #49); absent = the signed-in sender's own round. */
  statementRound?: { count: number; total: number; gcNames: string[]; late?: number } | null
  gcReviewStatus: GcReviewWeekStatus | null
  /** Parent computes both from the clock (gcReviewNudgeState/gcReviewWeekdayIndex) — the builder stays pure. */
  gcReviewNudge: GcReviewNudgeState | null
  gcReviewIsWednesday: boolean
  /**
   * Bulk-deletion bursts (v2.2491) — null when hidden (non-dev, snoozed,
   * dismissed; the hook owns that). Red severity: a destructive event, not a
   * work queue, and it never drains on its own — hence the secondary
   * snooze/dismiss actions.
   */
  bulkDeleteAlerts: BulkDeleteAlert[] | null
  /**
   * Bursts of typed hours (v2.4281) — one person typed hours onto several days
   * in a short time; null when hidden (not an approver, snoozed, dismissed; the
   * hook owns that). Red like bulk-delete for the same reason: it never drains
   * on its own, and a second person should see it the same day.
   */
  bulkHoursAlerts?: BulkHoursAlert[] | null
  /**
   * Refused break-glass dev-code attempts (v2.2492) — null when hidden
   * (the hook owns loading/snooze/dismiss). Red like bulk-delete: an attack
   * indicator, not a work queue.
   */
  claimDevRefusedCount: number | null
  claimDevLookbackDays: number
  /**
   * Robot bids awaiting a human audit (v2.2573) — the twin program's
   * bottleneck. The count comes from useBidAuditsPendingCount, which already
   * holds back sealed shadows (their reference bid hasn't gone out, so the
   * audit isn't workable yet). Enabled for the auditing roles only —
   * `canWorkRobotAudits(role)`, the bid_audits write set (v2.2920).
   */
  robotAuditsEnabled: boolean
  /** Division 22 (v2.2627): dev + estimator only — the ledger-teaching roles. */
  d22UncodedEnabled: boolean
  d22UncodedCount: number
  robotAuditsPending: number
  /**
   * v2.4230 (punch list #63): the robots' open questions for the estimator — the
   * fifteen-minute item, said first. One kernel counts it everywhere
   * (`openEstimatorQuestions`); absent reads as none.
   */
  robotQuestionsWaiting?: number
  /**
   * Sealed robot numbers on live bids (v2.3126): shadows locked blind in the
   * last 14 days whose reference has not gone out. Not a work queue — the
   * scorecard lands by DB trigger the moment we send — just the head start,
   * shown to the same audience as robot audits. Null while loading (no item);
   * the hook reports [] on error. Absent = not wired (Quickfill passes null).
   */
  robotLockedShadows?: RobotLockedShadow[] | null
  /**
   * Cleared payments behind conditional lien releases (v2.2582) — the GC is
   * owed the unconditional follow-up. Null while loading; the hook reports
   * zero on error so the card stays quiet.
   */
  lienUnconditionalEnabled: boolean
  lienUnconditionalOwed: { count: number; total: number } | null
  /**
   * Lien waivers awaiting THIS user's signature (v2.4276) — the office minted them for bills to
   * GCs and asked the leader to sign. Null while loading; the lanes hook reports empty on error.
   */
  lienWaiversToSignEnabled: boolean
  lienWaiversToSign: { count: number; total: number } | null
  /**
   * Demand letters past their named deadline with money still open (v2.2640).
   * Null while loading; the hook reports zero on error so the card stays quiet.
   */
  demandDeadlineEnabled: boolean
  demandDeadlineOverdue: { count: number; total: number } | null
  /**
   * Chapter 53 deadline watches (v2.2645) — serve-by (red, tier with received
   * money: rights actively at risk), notice windows, filing windows. Null
   * while loading; the hook reports empties on error.
   */
  /**
   * The Lien desk (v2.3405): § 53.056 notices due per unpaid work month on
   * sub jobs — the office's drafting pile and the leader's approvals. Null
   * while loading; the hook reports empties on error.
   */
  lienDeskEnabled?: boolean
  lienDesk?: LienDeskNeedsYou | null
  /** The viewer approves (master / dev) — shows the approvals card. */
  lienDeskLeader?: boolean
  /** The leader's card over the awaiting pile (v2.7435, `buildLienLeaderSignCard`); null with nothing waiting on him outside a prepared run. */
  lienLeaderSign?: LienLeaderSignCard | null
  /**
   * Owners who signed for our records on their portal and wait for the packet (punch list #86,
   * `ownerRecordsSignedWaiting`). The office set; null while loading or when none wait.
   */
  ownerRecordsSignedEnabled?: boolean
  ownerRecordsSigned?: import('./jobs/ownerRecords').OwnerRecordsSigned | null
  /**
   * Docsmit's prepaid credit (the Docsmit train, 6b, the credit line): the balance the hourly poll last read
   * and the warn line from Developer settings; null while loading or before a dev set the service up.
   */
  docsmitCreditEnabled?: boolean
  docsmitCredit?: { balance: number | null; asOf: string | null; warn: number; nowIso: string } | null
  lienWatchEnabled: boolean
  lienWatch: {
    noticeDue: { deadline: string; openBalance: number }[]
    filingDue: { deadline: string; openBalance: number }[]
    serveDue: { serveDue: string }[]
    /** The year to sue (§ 53.158) inside the counsel lead, or run out (v2.3781). */
    suitDue?: { suitDate: string; daysLeft: number; openBalance: number }[]
    /** Recorded notices whose certified send has no tracking number yet (v2.4119). */
    trackingOwed?: { jobId: string; filingId: string; recipients: string[]; sentOn: string }[]
  } | null
  /**
   * Closed clock sessions awaiting approval (v2.2671) — null while loading or
   * when the RPC's internal gate returned the zero row. The item only shows
   * once the OLDEST pending day is hoursApprovalsMinAgeDays old, so a normal
   * same-week queue never nags; what it catches is the stall (Aug 2026: three
   * weeks of zero approvals starved payroll and the Overhead pool).
   */
  hoursApprovalsEnabled: boolean
  hoursApprovals: { sessions: number; totalHours: number; people: number; oldestAgeDays: number } | null
  hoursApprovalsMinAgeDays: number
  /**
   * Hours typed by hand that wait on this viewer's second look (v2.4254) — only entries the
   * viewer did not type and that are not the viewer's own. Null while loading or when there
   * are none. No age gate: whoever typed them cannot approve them, so a second person is the
   * only way they reach payroll (or, typed onto approved hours, the only look they ever get).
   * Optional so a host that never shows it (Quickfill) need not name it.
   */
  typedHoursEnabled?: boolean
  typedHours?: { count: number; seconds: number; people: number; approvedCount: number; firstLine: string | null } | null
  /**
   * Pending bank-label suggestions (journey-map Tier-2 #27) — null while
   * loading or when the RPC's internal gate returned the zero row. With the org
   * switch on, rule matches approve themselves server-side, so what stays
   * pending is the exception list; the item counts only the rows at least
   * labelApprovalsMinAgeDays old (the `stale` figure), so a same-week trickle
   * never nags and a stall (Sep 2026: 349 rows / ~$139K "Unlabeled", oldest
   * 16 days, waiting for a browser checkbox nobody had open) does.
   */
  labelApprovalsEnabled: boolean
  labelApprovals: { pending: number; stale: number; staleAmount: number; oldestAgeDays: number } | null
  labelApprovalsMinAgeDays: number
  /**
   * Open dispatch requests older than `dispatchMinAgeDays` (journey-map #40 /
   * C60) — the same min-age shape as hours approvals: the summary is null
   * until the OLDEST open request has waited that long, so a same-day inbox
   * never nags. Enabled for dispatch-group members + devs (the people who can
   * answer); Quickfill's twin passes the same summary from its own inbox rows.
   * Severity climbs to red once the oldest passes `DISPATCH_REQUEST_AGE.redDays`.
   */
  dispatchAgedEnabled?: boolean
  dispatchAged?: { count: number; total: number; oldestAgeDays: number } | null
  dispatchMinAgeDays?: number
  dispatchRedDays?: number
  /**
   * HR field reports pending longer than `hrReportsMinAgeDays` (journey-map
   * #40, J32-F7). Dev-only — People → HR (where they are filed) is dev-only.
   */
  hrReportsEnabled?: boolean
  hrReportsAged?: { count: number; total: number; oldestAgeDays: number } | null
  /**
   * The day back (punch list #256 PR 9, v2.6590): the Away notes whose *Tell me when the countdown ends* is on and
   * whose day has come, as `useAwayBackDay` hands them in (`people/awayBackDay.ts`). The people who may archive.
   */
  awayBackDayEnabled?: boolean
  awayBackDay?: import('./people/awayBackDay').AwayBackDayNeed | null
  hrReportsMinAgeDays?: number
  hrReportsRedDays?: number
  /**
   * Supply-house job-account gaps (follow-up to v2.2669) from
   * count_job_account_flag_gaps(): jobs whose packet went out but still carry
   * unpaid UNflagged invoices, and flagged invoices on jobs never shared from
   * the app. Both hygiene-tier and self-clearing — the hook returns null when
   * both are zero. Office set; Quickfill passes nothing (absent = not wired).
   */
  jobAccountGapsEnabled?: boolean
  /** v2.3430 — the evidence rule: jobs that bought at a house expecting a job account with none on record. */
  jobAccountGaps?: { jobs: number; pairs: number; allocatedTotal: number; houseNames: string } | null
  /**
   * The move window (punch list #132, the owner's ask of 2026-10-21): the Accounts payable
   * strip's numbers from count_supply_house_move_window() — the still-current charges not on
   * a job account, their dollars, the asks out, the soonest window to close. Office set, both
   * hosts; null while loading, disabled, or at zero (no line).
   */
  supplyMoveWindowEnabled?: boolean
  supplyMoveWindow?: { count: number; dollars: number; asked: number; soonestDueYmd: string | null } | null
  /**
   * The finish-later list (v2.7469, the owner's call of 2026-11-16): supply house payments made by a Mark paid, or
   * recorded with Say later, that still need how they were paid. Office set, both hosts; null at zero (no line).
   */
  supplyPaymentsToFinishEnabled?: boolean
  supplyPaymentsToFinish?: { count: number } | null
  /** v2.4700 — dev, assistant and controller: active vehicles with no insurance, registration or service on file. */
  vehicleRecordGapsEnabled?: boolean
  /** `useVehicleRecordGapsNudge`: most missing first; null while loading or when none is missing. */
  vehicleRecordGaps?: VehicleRecordGap[] | null
  /**
   * Customer Waiting (v2.3248): open high-priority portal requests in the
   * inboxes this viewer belongs to, from `CustomerWaitingContext` — null when
   * none. Tier 0 (a person is standing at the counter), red while anyone is
   * uncalled, amber once every one has been called but is still open.
   */
  customerWaitingEnabled?: boolean
  customerWaiting?: { count: number; uncalled: number; oldestMinutes: number; leadName: string } | null
  /**
   * Robot price matrices ready to review (Price Matrix PR 5): requests the
   * pricing twin finished that nobody has opened yet, from
   * `bid_price_matrix_requests` (status ready, reviewed_at null). Revenue
   * tier — a priced buyout waits on the estimator. Office set + estimator;
   * the hook returns null when none.
   */
  /**
   * Submittals (stage 4b, v2.3488): the four cards from `useSubmittalsNudge`
   * over `summarizeSubmittalNudge` — a won bid with no submittal started, a
   * shared room nobody opened, rows sent back with no resubmit, a lead time
   * past the job's stage window. Null = nothing waiting / loading.
   */
  submittalsEnabled?: boolean
  submittalNudge?: SubmittalNudge | null
  priceMatrixEnabled?: boolean
  priceMatrixReady?: {
    count: number
    /** The newest one, for the title and the deep link. */
    first: { bidId: string; bidLabel: string; project: string | null; picks: number; toSettle: number; expiredHouses: number }
  } | null
  /**
   * Price requests past their needed-by with nothing in, on live bids (Price requests PR 4,
   * v2.3573) — `usePriceRequestsLateNudge`. The first is the longest overdue.
   */
  priceRequestsLateEnabled?: boolean
  priceRequestsLate?: {
    count: number
    first: { bidId: string; bidLabel: string; project: string | null; house: string; daysLate: number }
  } | null
  /**
   * GC mode's Follow up (v2.4941): since v2.5289 the people waiting on us, each once (`follow_up_count`), the same count
   * as the Follow up pill on /gc — `useGcFollowUpNeeds` over `lib/gc/followUpNeedsIo.ts`. The GC office team.
   */
  gcFollowUpEnabled?: boolean
  gcFollowUp?: GcNeedsYou | null
  /** The unsigned change orders about to stop a crew (punch list #507, decision 7). The GC money team's. */
  gcHoldsStopCrewEnabled?: boolean
  gcHoldsStopCrew?: GcHoldsStopCrew | null
  /**
   * The Permits skim (punch list #302): how many permits wait on a keep or a pass and how long the oldest has, from
   * `usePermitSkimNudge` over `permit_skim_wait`. The hook asks the Leader first and the team after two days.
   */
  permitSkimEnabled?: boolean
  permitSkim?: { waiting: number; oldestDays: number | null; byCity?: ReadonlyArray<{ city: string; waiting: number }> } | null
  /**
   * Looks like a customer (punch list #307): how many names on permits may be one of our customers and wait on an answer,
   * the numbers on Builders' **Looks like a customer** chips added up, from `useLookAlikeNudge` over `cityLookAlikes`.
   */
  lookAlikesEnabled?: boolean
  lookAlikes?: { count: number; byCity?: ReadonlyArray<{ city: string; count: number }> } | null
  /**
   * The Customers line (residential build, R8 · 14): customers who need a reply, what we owe them, and senders to sort,
   * from `useCustomerMessagesCounts` over Follow up's queue (`followUp/customerCounts.ts`). The GC office team, as the GC
   * projects line, and only while `CUSTOMER_MESSAGES_LINE_ON`.
   */
  customerMessagesEnabled?: boolean
  customerMessages?: CustomerMessagesCounts | null
  /**
   * Today's sends (v2.5595, punch list #115): the texts the morning run prepared for the office to press, and the ones
   * the office prepared for a morning, as `useTodaysSends` reads them (`lib/offers/offers.ts` → `todaysSendsNeed`, which
   * writes the row from the texts themselves since punch list #424).
   */
  todaysSendsEnabled?: boolean
  todaysSends?: TodaysSendsNeed | null
  /**
   * While you were off (v2.6060, punch list #141 PR 4): the pushes the viewer's own Push me hours held since they last
   * closed, one wait per customer's line, as `useWhileOff` reads them (`messages/whatWaited.ts` → `whatWaited`). Everyone
   * who signs in; null for any time or when nothing waited.
   */
  whileOffEnabled?: boolean
  whileOff?: WhatWaited | null
  /** Tagged job notes (punch list #363): the job notes that tagged the viewer and still wait, and the answers to their own tags they have not seen. */
  taggedNotesEnabled?: boolean
  taggedNotes?: { count: number; title: string; detail: string } | null
  /** Papers before a job opens: the jobs that wait on the viewer's own signature, worded by `jobPapersNeedsYou`. */
  jobPapersEnabled?: boolean
  jobPapers?: { title: string; detail: string; figure: string } | null
  /** A signing code the viewer showed and walked off from: who signed after it ended and who has not, worded by `codeNeedsYouItem` (punch list #458, step 7b). */
  signingCodeAfterEnabled?: boolean
  signingCodeAfter?: { title: string; detail: string; figure: string } | null
  /** A GC's proposals of stricter settings that wait on the office, the longest wait first (punch list #389, step 6). */
  jobPaperProposalsEnabled?: boolean
  jobPaperProposals?: Pick<PaperProposalsWaiting, 'rows'> | null
  /** The picks GCs sent from a walked builder that nobody has read, the longest wait first (punch list #404, step 10). */
  gcPicksUnreadEnabled?: boolean
  gcPicksUnread?: GcPicksUnread | null
  /**
   * The review ask (v2.5946, punch list #185): the answers at three stars or fewer that nobody has called, inside thirty
   * days, as `useLowRatings` reads them (`ratings/ratingsOffice.ts` → `lowRatingsNeed`). The GC office team, as Today's
   * sends.
   */
  lowRatingsEnabled?: boolean
  lowRatings?: { need: import('./ratings/ratingsOffice').LowRatingsNeed; jobWord: string | null } | null
  /**
   * Messages, cut 4c (v2.5285): the clause changes waiting on a controller's or a dev's approval, as `useClauseNeeds` reads
   * them (`contracts/approval.ts` → `clauseNeeds`). Approvers only; the rows are empty for anyone else.
   */
  contractClausesEnabled?: boolean
  contractClauses?: readonly import('./contracts/approval').ClauseNeedRow[] | null
  /**
   * The robots' backlog (v2.3287, dev only): bids that want a shadow and
   * price matrices waiting on the pricer, from `buildRobotBacklog` — the same
   * queue kernel the Console counts with. Hygiene tier; blue unless something
   * is stuck (a matrix working with no heartbeat, a request over a week old).
   * The hook returns null when nothing waits, snoozed, or dismissed.
   */
  robotBacklogEnabled?: boolean
  robotBacklog?: import('./bids/robotBacklog').RobotBacklog | null
  /** Robot rounds PR 4 (v2.5734, punch list #142): the fleet's silence — the owner's (dev or master). Asleep after fifteen minutes with no call. */
  robotSilenceEnabled?: boolean
  robotSilence?: import('./bids/robotSilence').RobotSilence | null
  /** The robot blocked on a bid's plans — the bid roles'; the needs sheet is the door. */
  robotBlockedEnabled?: boolean
  robotBlocked?: import('./bids/robotSilence').RobotBlocked | null
  /** The robot's fixtures on a bid of hers set Beside me, found and not yet checked (punch list #468, step 3); null when none waits. */
  astraCount?: number
  robotFixturesWaitEnabled?: boolean
  robotFixturesWait?: import('./bids/robotFixturesNeedsYou').RobotFixturesWaiting | null
  /** The clock for the silence item's words; Date.now() when absent. */
  nowMs?: number
  /** Robot rounds PR 7 (v2.5737): the robot answered the viewer's own plan question(s); null with none fresh. */
  robotAnswered?: { count: number; title: string; detail: string; firstBidId: string | null } | null
  /** Legal portal PR 2 (v2.3313): Collections accounts a dev has not yet marked attorney-ready — devs only. */
  legalReviewEnabled?: boolean
  legalReview?: import('./legal/legalMatters').LegalReviewSummary | null
  /** Legal portal PR 4: the firm's unacknowledged portal acts — office roles. */
  legalActions?: import('./legal/legalActions').ActionSummary | 'unavailable' | null
  legalFirmActivityEnabled?: boolean
  legalFirmActivity?: import('./legal/legalMatters').LegalFirmActivity | null
  /** Test reports drafted on jobs and not yet sent (v2.3301) — office roles; null while loading. */
  testReportsEnabled?: boolean
  testReportsReady?: TestReportsReady | null
}

export function buildNeedsYouItems(inputs: NeedsYouInputs): NeedsYouItem[] {
  const items: NeedsYouItem[] = []

  if (inputs.lienWatchEnabled && (inputs.lienWatch?.suitDue?.length ?? 0) > 0) {
    const rows = [...(inputs.lienWatch?.suitDue ?? [])].sort((a, b) => a.daysLeft - b.daysLeft)
    const n = rows.length
    const first = rows[0]!
    const total = rows.reduce((s, r) => s + r.openBalance, 0)
    const money = total.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
    const ran = first.daysLeft < 0
    const counselBy = first.daysLeft >= 0 ? new Date(new Date(first.suitDate + 'T12:00:00').getTime() - LIEN_SUIT_COUNSEL_LEAD_DAYS * 86_400_000).toISOString().slice(0, 10) : ''
    items.push({
      key: 'lien-suit-year',
      severity: ran || first.daysLeft <= 30 ? 'red' : 'amber',
      kicker: 'Lien filings',
      title: ran
        ? n === 1 ? 'A filed lien’s year to sue has run out' : `${n} filed liens’ years to sue have run out or end soon`
        : n === 1 ? `A filed lien’s year to sue ends ${first.suitDate}` : `${n} filed liens’ years to sue end soon (first: ${first.suitDate})`,
      detail: `${money} is still open behind ${n === 1 ? 'a recorded affidavit' : `${n} recorded affidavits`}. A lien lapses one year after the last day the affidavit could have filed (§ 53.158)${ran ? ' — that day has passed; talk to counsel' : ` — paid, file the release of record; unpaid, counsel on the suit by ${counselBy}`}. The Lien desk’s By job tab lists each job with its date.`,
      figure: money,
      actionLabel: 'Open By job',
    })
  }

  if (inputs.lienWatchEnabled && (inputs.lienWatch?.serveDue.length ?? 0) > 0) {
    const rows = inputs.lienWatch?.serveDue ?? []
    const n = rows.length
    const worst = rows.map((r) => r.serveDue).sort()[0] ?? ''
    items.push({
      key: 'lien-serve-copy',
      severity: 'red',
      kicker: 'Lien filings',
      title: n === 1 ? 'A filed lien has not been served' : `${n} filed liens have not been served`,
      detail: `A copy of the filed affidavit must reach the owner and contractor by the 5th day after filing (§ 53.055) — the ${n === 1 ? 'deadline is' : 'earliest deadline is'} ${worst}. Print the copies and enter their mail numbers in the job's Lien window.`,
      figure: String(n),
      // The card cannot tell whether the copies are printed, so its press names where it goes (v2.7816). *Record service* before.
      actionLabel: 'Open the Lien window',
    })
  }

  if (inputs.lienWatchEnabled && (inputs.lienWatch?.trackingOwed?.length ?? 0) > 0) {
    const rows = inputs.lienWatch?.trackingOwed ?? []
    const n = rows.length
    const sends = rows.reduce((t, r) => t + r.recipients.length, 0)
    items.push({
      key: 'lien-tracking-owed',
      severity: 'amber',
      kicker: 'Lien notices',
      title: n === 1 ? 'A mailed notice has no tracking number' : `${n} mailed notices have no tracking number`,
      detail: `${sends} certified ${sends === 1 ? 'send has' : 'sends have'} no number on record. The number is what the affidavit leans on to swear the notice went out — type it on the notice's Sent row on the Lien desk, or in the job's Lien window (“add the number”).`,
      figure: String(n),
      actionLabel: 'Open the Lien desk',
    })
  }

  // The credit line (6b): the mail service's balance under the line in Developer settings — a run's certified envelopes would stop at a 402.
  if (inputs.docsmitCreditEnabled && inputs.docsmitCredit && inputs.docsmitCredit.balance != null) {
    const c = inputs.docsmitCredit
    const line = docsmitCreditLine({ balance: c.balance, asOf: c.asOf }, c.warn, c.nowIso)
    if (line.state === 'low' || line.state === 'out') {
      items.push({
        key: 'docsmit-credit',
        severity: line.state === 'out' ? 'red' : 'amber',
        kicker: 'Lien notices',
        title: line.state === 'out' ? 'Docsmit credit is out' : `Docsmit credit is low: $${(c.balance as number).toFixed(2)}`,
        detail: `${line.words}. A certified envelope with the return receipt costs about $10, and a run with no credit stops at the first one. Add credit on Docsmit's site (Account → Increase credit balance); the poll reads the balance every hour.`,
        figure: `$${Math.round(c.balance as number)}`,
        actionLabel: 'Open the Lien desk',
      })
    }
  }

  // Records for an owner (punch list #86): the owner did their part on the portal; the packet is ours to send.
  if (inputs.ownerRecordsSignedEnabled && inputs.ownerRecordsSigned && inputs.ownerRecordsSigned.count > 0) {
    const { count, first } = inputs.ownerRecordsSigned
    const where = first.address || 'their property'
    const waited = -(daysUntilYmd(first.signedOn) ?? 0)
    const since = waited >= 1 ? ` They have waited ${waited} day${waited === 1 ? '' : 's'}.` : ''
    items.push({
      key: 'owner-records-signed',
      severity: 'amber',
      kicker: 'Records for an owner',
      title: count === 1 ? `${first.name} signed for the records on ${where}` : `${count} owners signed for their records on their portal`,
      detail:
        `${count === 1 ? '' : `The first is ${first.name}, on ${where}. `}Signed on their portal ${monthDayLabel(first.signedOn)}.${since} ` +
        'Finish the checks in the window, then press Record it as sent and pick On their portal. Their Download opens when you do.',
      figure: String(count),
      actionLabel: count === 1 ? 'Open their request' : 'Open the first',
    })
  }

  // One lien card (v2.3704): lead with the next deadline whatever it is — the colour says the urgency — and keep the
  // closed-window count as one quiet secondary line. A loss with nothing upcoming is its own quiet card.
  if (inputs.lienDeskEnabled && inputs.lienDesk && (inputs.lienDesk.office.jobs > 0 || inputs.lienDesk.missed.jobs > 0 || (inputs.lienDesk.office.letterTwo?.due ?? 0) > 0)) {
    const o = inputs.lienDesk.office
    const m = inputs.lienDesk.missed
    // Letter two (v2.3760): sent notices at day 10+ with no payment, no GC okay and no owner call — one quiet secondary line, or its own card when nothing else is due.
    const two = o.letterTwo && o.letterTwo.due > 0 ? o.letterTwo : null
    const twoLine = two ? `${two.due} sent ${two.due === 1 ? 'notice' : 'notices'} at day 10+ — the attorney’s letter${two.overdue ? ` (${two.overdue} past day 14)` : ''} ›` : null
    const usd = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
    // The closed windows told apart (v2.7273, punch list #335, row 4): a job whose affidavit can still be filed reads *send the
    // late notice by <day>* — the clock's own words (`lienPayRunway`'s `late_notice`) — and is not called gone; only a job whose
    // affidavit day has passed too keeps the gone words. Both lines open the desk's Missed lens, where the late notice is drafted.
    const late = m.lateNotice
    const gone = m.gone
    const lateDay = late.by ? formatYmdMonthDay(late.by) : null
    const lateSoon = late.by ? daysUntilYmd(late.by) : null
    const lateWhen = lateSoon == null ? '' : lateSoon <= 0 ? 'today' : lateSoon === 1 ? 'tomorrow' : `in ${lateSoon} days`
    const lateLine = late.jobs > 0 && lateDay ? `${late.months} ${late.months === 1 ? 'window' : 'windows'} closed with nothing sent · ${usd(late.dollars)} · send the late notice by ${lateDay} ›` : null
    const missedLine = gone.jobs > 0 ? `${gone.months} ${gone.months === 1 ? 'window' : 'windows'} closed with nothing recorded · ${usd(gone.dollars)} · note ${gone.months === 1 ? 'it' : 'them'} ›` : null
    const closedLines = [...(lateLine ? [{ key: 'late-notice', label: lateLine }] : []), ...(missedLine ? [{ key: 'missed', label: missedLine }] : [])]
    const next = o.next
    if (next.deadline && next.notices > 0) {
      const soon = daysUntilYmd(next.deadline)
      const day = formatYmdMonthDay(next.deadline)
      const when = soon == null ? '' : soon <= 0 ? 'today' : soon === 1 ? 'tomorrow' : `in ${soon} days`
      const urgent = soon != null && soon <= 7
      const names = next.gcNames.length ? next.gcNames : next.gcIds.map(() => 'a GC')
      const gcWords = names.length <= 2 ? names.join(' and ') : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`
      const standing = [next.toDraft ? `${next.toDraft} on the desk to draft` : '', next.needsOwner ? `${next.needsOwner} waiting on the owner of record` : ''].filter(Boolean).join(', ')
      items.push({
        key: 'lien-notice-draft',
        severity: urgent ? 'red' : soon != null && soon <= 14 ? 'amber' : 'gray',
        kicker: 'Lien deadlines',
        title: urgent ? `${next.notices} lien ${next.notices === 1 ? 'window closes' : 'windows close'} ${when} · ${day}` : `Next lien deadline: ${day}${when ? ` · ${when}` : ''}`,
        detail: `${next.notices} ${next.notices === 1 ? 'notice' : 'notices'} to ${names.length === 1 ? '' : `${names.length} GCs — `}${gcWords}.${standing ? ` ${standing}.` : ''}${o.ready > 0 ? ` ${o.ready} approved and waiting to go out.` : ''}${urgent ? ` Mail by ${day} or the lien right on that work is gone.` : ''}`,
        figure: usd(next.dollars),
        actionLabel: 'Open the Lien desk',
        ...(closedLines.length || twoLine ? { secondary: [...(twoLine ? [{ key: 'letter-two', label: twoLine }] : []), ...closedLines] } : {}),
      })
    } else if (two) {
      items.push({
        key: 'lien-notice-draft',
        severity: two.overdue > 0 ? 'red' : 'amber',
        kicker: 'Lien deadlines',
        title: two.due === 1 ? 'The attorney’s letter is due on a sent notice' : `The attorney’s letter is due on ${two.due} sent notices`,
        detail: `${two.due === 1 ? 'A notice' : `${two.due} notices`} went out 10 or more days ago and the GC has neither paid nor authorized the owner to pay us${two.overdue ? ` — ${two.overdue} past day 14` : ''}. Counsel's second letter (the paid-out or the unresponsive one) goes from the desk's Sent pile.`,
        figure: String(two.due),
        actionLabel: 'Open the Lien desk',
        ...(closedLines.length ? { secondary: closedLines } : {}),
      })
    } else if (late.jobs > 0 && lateDay) {
      // A late notice can still go (v2.7273): the card leads with the affidavit's day, amber, red inside a week as the clock is,
      // and any window closed for good follows as a second sentence.
      const goneWords = gone.jobs > 0 ? ` ${gone.months} more ${gone.months === 1 ? 'window' : 'windows'} closed for good: ${usd(gone.dollars)} on ${gone.jobs === 1 ? 'one job' : `${gone.jobs} jobs`}, and the lien right on that work is gone. Note ${gone.months === 1 ? 'it' : 'them'} on the desk so the record says who saw ${gone.months === 1 ? 'it' : 'them'}.` : ''
      items.push({
        key: 'lien-window-missed',
        severity: lateSoon != null && lateSoon <= 7 ? 'red' : 'amber',
        kicker: 'Lien deadlines',
        title: `Send ${late.months === 1 ? 'the late lien notice' : `${late.months} late lien notices`} by ${lateDay}${lateWhen ? ` · ${lateWhen}` : ''}`,
        detail: `${usd(late.dollars)} still owed on ${late.jobs === 1 ? 'one job' : `${late.jobs} jobs`} whose notice ${late.months === 1 ? 'window' : 'windows'} closed with nothing sent. A late notice still carries the lien until ${lateDay}, the affidavit's last day. Draft it from the desk's Missed pile.${goneWords}`,
        figure: usd(m.dollars),
        actionLabel: 'Open the Missed pile',
      })
    } else if (m.jobs > 0) {
      items.push({
        key: 'lien-window-missed',
        severity: 'gray',
        kicker: 'Lien deadlines',
        title: `${m.months} lien ${m.months === 1 ? 'window' : 'windows'} closed with nothing recorded`,
        detail: `${usd(m.dollars)} still owed on ${m.jobs === 1 ? 'that job' : `${m.jobs} jobs`}; the lien right on that work is gone. Note ${m.months === 1 ? 'it' : 'them'} on the desk so the record says who saw ${m.months === 1 ? 'it' : 'them'}.`,
        figure: usd(m.dollars),
        actionLabel: 'See it on the desk',
      })
    }
  }

  // Put a GC on notice (v2.3479): a run the office prepared is one card per GC, not N notices.
  const batches = inputs.lienDeskEnabled && inputs.lienDeskLeader ? inputs.lienDesk?.leader.batches ?? [] : []
  const batchJobs = batches.reduce((s, b) => s + b.jobs, 0)
  if (batches.length > 0) {
    const first = batches[0]!
    const money = batches.reduce((s, b) => s + b.dollars, 0).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
    const earliest = batches.map((b) => b.earliestDeadline).filter((d): d is string => Boolean(d)).sort()[0] ?? null
    const soon = earliest ? daysUntilYmd(earliest) : null
    const names = batches.map((b) => b.gcName || 'a GC')
    items.push({
      key: 'lien-notice-batch',
      severity: soon != null && soon <= 7 ? 'red' : 'blue',
      kicker: 'Lien deadlines · your call',
      title: batches.length === 1 ? `Approve the run for ${first.gcName || 'a GC'}` : `Approve ${batches.length} runs the office prepared`,
      detail: `${money} claimed on ${batchJobs} notice${batchJobs === 1 ? '' : 's'}${batches.length > 1 ? ` (${names.join(', ')})` : ''}. ${first.reason}.${earliest ? ` The earliest window closes ${earliest}.` : ''} One approval sends every owner the notice and hands the run to the office.`,
      figure: String(batchJobs),
      actionLabel: 'Decide',
    })
  }

  // The notices that wait on the leader's signature (v2.7435): a card of its own, built over the desk's awaiting pile
  // by `buildLienLeaderSignCard`. It is first in the list while a window is inside the week or already closed.
  const sign = inputs.lienDeskEnabled && inputs.lienDeskLeader ? inputs.lienLeaderSign ?? null : null
  if (sign && sign.count > 0) items.push(lienLeaderSignItem(sign))

  if (inputs.lienDeskEnabled && inputs.lienDeskLeader && inputs.lienDesk && (inputs.lienDesk.leader.toSign ?? 0) > 0) {
    const n = inputs.lienDesk.leader.toSign ?? 0
    items.push({
      key: 'lien-notice-sign',
      severity: 'blue',
      kicker: 'Lien deadlines · your signature',
      title: n === 1 ? 'Sign a lien notice before the run' : `Sign ${n} lien notices before the run`,
      detail: n === 1 ? 'Approved, but the run holds it until your name is on it. One press on the notice.' : 'Approved, but the run holds them until your name is on them. One press each.',
      figure: String(n),
      actionLabel: n === 1 ? 'Sign it' : 'Sign them',
    })
  }

  if (inputs.lienWatchEnabled && (inputs.lienWatch?.filingDue.length ?? 0) > 0) {
    const rows = inputs.lienWatch?.filingDue ?? []
    const n = rows.length
    const total = rows.reduce((s, r) => s + r.openBalance, 0)
    const money = total.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
    const worst = rows.map((r) => r.deadline).sort()[0] ?? ''
    items.push({
      key: 'lien-file-window',
      severity: 'amber',
      kicker: 'Lien deadlines',
      title: n === 1 ? `A lien filing window closes ${worst}` : `${n} lien filing windows close soon (first: ${worst})`,
      detail: `${money} is still open and the § 53.052 affidavit window is closing — after it, the lien right on this work is gone. The Lien desk's Affidavits pile drafts, approves and files it.`,
      figure: String(n),
      actionLabel: 'Open the Lien desk',
    })
  }

  if (inputs.contractNudgeEnabled && (inputs.contractNudge?.missing.count ?? 0) > 0) {
    const { count: n, revenueTotal } = inputs.contractNudge!.missing
    const money = revenueTotal.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
    items.push({
      key: 'contract-missing',
      severity: 'amber',
      kicker: 'Contracts',
      title: n === 1 ? 'A live job has no contract on file' : `${n} live jobs have no contract on file`,
      detail:
        `${money} of work is running on no signed agreement. ` +
        'Open the sweep: every job is a row with the customer’s email and a Send button — or upload the paper copy where one exists.',
      figure: String(n),
      actionLabel: 'Start the sweep',
    })
  }

  if (inputs.contractNudgeEnabled && (inputs.contractNudge?.stale.count ?? 0) > 0) {
    const { count: n, oldestDays } = inputs.contractNudge!.stale
    items.push({
      key: 'contract-stale',
      severity: 'amber',
      kicker: 'Contracts',
      title: n === 1 ? 'A contract has been out for signature a week' : `${n} contracts have been out for signature a week`,
      detail: `Sent 7+ days ago and still unsigned${oldestDays != null ? ` — the oldest ${oldestDays} days` : ''}. Resend, text the link, or call and sign it in person.`,
      figure: String(n),
      actionLabel: 'See them',
    })
  }

  if (inputs.unpricedWorkOrdersEnabled && (inputs.unpricedWorkOrders?.count ?? 0) > 0) {
    const { count: n, subNames, oldestDays } = inputs.unpricedWorkOrders!
    const who = subNames.length === 0 ? '' : subNames.length <= 3 ? ` for ${subNames.join(', ')}` : ` for ${subNames.slice(0, 2).join(', ')} and ${subNames.length - 2} more`
    items.push({
      key: 'work-orders-unpriced',
      severity: 'amber',
      kicker: 'Work orders',
      title: n === 1 ? 'A sub work order is waiting for a price' : `${n} sub work orders are waiting for a price`,
      detail: `Drafted${who} without a subcontract amount${oldestDays != null && oldestDays > 0 ? ` — the oldest ${oldestDays} day${oldestDays === 1 ? '' : 's'} ago` : ''}. Next: price it and send.`,
      figure: String(n),
      actionLabel: n === 1 ? 'Price it' : 'Price them',
    })
  }

  if (inputs.inKindCreditsEnabled && (inputs.inKindCredits?.due.length ?? 0) > 0) {
    const credits = inputs.inKindCredits!
    const n = credits.due.length
    const words = needsYouInKindWords(credits.due)
    items.push({
      key: 'in-kind-credit-due',
      severity: 'amber',
      kicker: 'In kind',
      title: words.title,
      detail: words.detail,
      figure: credits.total > 0 ? credits.total.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }) : String(n),
      actionLabel: n === 1 ? 'Enter it' : 'Enter the oldest',
    })
  }

  if (inputs.jobKindGapsEnabled && (inputs.jobKindGaps?.count ?? 0) > 0) {
    const n = inputs.jobKindGaps!.count
    items.push({
      key: 'jobs-no-kind',
      severity: 'gray',
      kicker: 'Jobs',
      title: n === 1 ? 'A job working has no kind' : `${n} jobs working have no kind`,
      detail: 'No price before the work, no bid and no stages, so the app cannot read it. Say whether each is a service call or a project.',
      figure: String(n),
      actionLabel: n === 1 ? 'See it' : 'See them',
    })
  }

  if (inputs.receiptChasesEnabled && (inputs.receiptChases?.count ?? 0) > 0) {
    const { count: n, detail } = inputs.receiptChases!
    items.push({
      key: 'receipts-to-chase',
      severity: 'gray',
      kicker: 'Card receipts',
      title: n === 1 ? 'A card charge waits on a receipt the text cannot get' : `${n} card charges wait on a receipt the text cannot get`,
      detail,
      figure: n > 99 ? '99+' : String(n),
      actionLabel: n === 1 ? 'See it' : 'See them',
    })
  }

  if (inputs.baselineGapsEnabled && (inputs.baselineGaps?.count ?? 0) > 0) {
    const n = inputs.baselineGaps!.count
    items.push({
      key: 'projects-no-baseline',
      severity: 'gray',
      kicker: 'Projects',
      title: n === 1 ? 'A project is working with no hours baseline' : `${n} projects working with no hours baseline`,
      detail: "Made before baselines were written at award. Take the bid's estimate or freeze the book's hours, so the Costs tab, the Projects board and the superintendent's line have a number to read against.",
      figure: String(n),
      actionLabel: n === 1 ? 'See it' : 'See them',
    })
  }

  // Before we start (punch list #382, PR 6): the answers customers owe us on stages whose day to decide is near. The press
  // opens the list. It asks nobody.
  if (inputs.startAnswersOwedEnabled && (inputs.startAnswersOwed?.answers ?? 0) > 0) {
    const d = inputs.startAnswersOwed!
    items.push({
      key: 'start-answers-owed',
      severity: 'amber',
      kicker: 'Before we start',
      title: startOwedTitle(d),
      detail: startOwedDetail(d),
      figure: String(d.answers),
      actionLabel: START_OWED_ACTION,
    })
  }

  // A percent offers a bill and never sends one: the press opens the job (punch list #397, PR 7).
  if (inputs.stagesDoneEnabled && (inputs.stagesDone?.rows.length ?? 0) > 0) {
    const d = inputs.stagesDone!
    const n = d.rows.length
    items.push({
      key: 'stages-done-not-billed',
      severity: 'amber',
      kicker: 'Billing',
      title: stagesDoneTitle(n),
      detail: stagesDoneDetail(d),
      figure: `$${Math.round(d.usd).toLocaleString('en-US')}`,
      actionLabel: STAGES_DONE_ACTION,
    })
  }

  // A load arriving pushes no phone; one that needs a call is the office's line, and its press opens the list (punch list #502).
  if (inputs.loadsToCallEnabled && (inputs.loadsToCall?.rows.length ?? 0) > 0) {
    const d = inputs.loadsToCall!
    items.push({
      key: 'loads-to-call',
      severity: loadsToCallSeverity(d),
      kicker: 'Deliveries',
      title: loadsToCallTitle(d.rows.length),
      detail: loadsToCallDetail(d),
      figure: String(d.rows.length),
      actionLabel: LOADS_TO_CALL_ACTION,
    })
  }

  if (inputs.lineBudgetsReviewEnabled && (inputs.lineBudgetsReview?.lines ?? 0) > 0) {
    const r = inputs.lineBudgetsReview!
    const usd = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`
    items.push({
      key: 'line-budgets-review',
      severity: 'gray',
      kicker: 'Line budgets',
      title: `${r.lines} assumed line${r.lines === 1 ? '' : 's'} on ${r.projects} project${r.projects === 1 ? '' : 's'} awarded this week`,
      detail: `${usd(r.assumedUsd)} of ${usd(r.totalUsd)} on the company split. Looks right stamps them with your name and leaves them assumed. Tune opens the job.`,
      figure: String(r.lines),
      actionLabel: 'Review',
    })
  }

  if (inputs.materialsOnSiteEnabled && inputs.materialsOnSite) {
    const m = inputs.materialsOnSite
    const jobs = (n: number) => (n === 1 ? 'one job' : `${n} jobs`)
    if (m.missingLines > 0) {
      const usd = m.missingMoneyWeek.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
      const lines = `${m.missingLines} line${m.missingLines === 1 ? '' : 's'}`
      items.push({
        key: 'materials-missing-week',
        severity: 'amber',
        kicker: 'Materials on site',
        title: m.missingMoneyWeek > 0 ? `${usd} of material walked away this week` : `${lines} of material came up short this week`,
        detail:
          `${lines} on ${jobs(m.missingJobs)}: a count under what the ledger expected, or a Can't find press on the phone. ` +
          (m.missingMoneyWeek > 0 ? "The money is the parts book's price. " : 'Nothing short has a price yet. ') +
          'The desk sorts the jobs losing money to the top, and the job page says who last touched the box.',
        figure: m.missingMoneyWeek > 0 ? usd : String(m.missingLines),
        actionLabel: m.missingJobs === 1 ? 'Open the job' : 'Open the desk',
      })
    }
    if (m.staleBoxes > 0) {
      items.push({
        key: 'materials-count-due',
        severity: 'gray',
        kicker: 'Materials on site',
        title: m.staleBoxes === 1 ? `A box on ${jobs(m.staleJobs)} has not been counted in ${STALE_COUNT_DAYS} days` : `${m.staleBoxes} boxes on ${jobs(m.staleJobs)} not counted in ${STALE_COUNT_DAYS} days`,
        detail: 'A crew counts a box from the On site tab on the phone, and the office can press Correct… on a line. The desk lists the boxes due on each job.',
        figure: String(m.staleBoxes),
        actionLabel: m.staleJobs === 1 ? 'Open the job' : 'Open the desk',
      })
    }
  }

  if (inputs.staleOpenEnabled && (inputs.staleOpen?.count ?? 0) > 0) {
    const { count: n, total, mine, minIdleDays } = inputs.staleOpen!
    const money = total.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
    items.push({
      key: 'jobs-stale-open',
      severity: 'amber',
      kicker: 'Jobs',
      title: n === 1 ? `An open job has sat idle ${minIdleDays}+ days` : `${n} open jobs have sat idle ${minIdleDays}+ days`,
      detail:
        `${money} of contract with no crew on site in ${minIdleDays} days${mine > 0 ? ` — ${mine} ${mine === 1 ? 'is' : 'are'} yours` : ''}. ` +
        'Each card says what the job needs: a bill, a visit, or to be closed. Review them one at a time; Looks fine and Snooze remember your call.',
      figure: String(n),
      actionLabel: 'Review them',
    })
  }

  if (inputs.capacityUnderEnabled && inputs.capacityUnder && inputs.capacityUnder.weeks.length > 0) {
    const c = inputs.capacityUnder
    const pcts = c.weeks.map((w) => `${Math.round(w.utilizationPct)}%`)
    const names = c.weeks.map((w) => monthDayLabel(w.weekStartYmd))
    const weekList = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : (names[0] ?? '')
    const hours = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 0 })
    const basis = c.source === 'roster' ? `a field roster of ${c.crewNow}` : 'who clocked in, since the roster could not be read'
    const latest = c.weeks[c.weeks.length - 1]
    items.push({
      key: 'capacity-under',
      severity: 'amber',
      kicker: 'Capacity',
      title: `Field capacity has run under ${c.thresholdPct}% ${c.weeks.length === 3 ? 'three' : String(c.weeks.length)} weeks running`,
      detail:
        `${pcts.join(' · ')} for the weeks of ${weekList} — ${hours(c.fieldHours)} of ${hours(c.availableHours)} available field hours, against ${basis}. ` +
        'Either the board is short of work for the crew or hours are not being clocked; the Capacity view shows every week.',
      figure: latest ? `${Math.round(latest.utilizationPct)}%` : `${c.weeks.length}`,
      actionLabel: 'Open Capacity',
    })
  }

  if (inputs.demandDeadlineEnabled && (inputs.demandDeadlineOverdue?.count ?? 0) > 0) {
    const { count: n, total } = inputs.demandDeadlineOverdue as { count: number; total: number }
    const money = total.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
    items.push({
      key: 'demand-deadline',
      severity: 'red',
      kicker: 'Demand letters',
      title:
        n === 1 ? 'A demand-letter deadline passed unpaid' : `${n} demand-letter deadlines passed unpaid`,
      detail:
        `${money} is still open past the payment deadline${n === 1 ? '' : 's'} you set in writing. ` +
        "Follow through on the letter's next step — open the job's Lien window from its Pipeline row.",
      figure: String(n),
      actionLabel: 'Open the jobs',
    })
  }

  if (inputs.lienUnconditionalEnabled && (inputs.lienUnconditionalOwed?.count ?? 0) > 0) {
    const { count: n, total } = inputs.lienUnconditionalOwed as { count: number; total: number }
    const money = total.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
    items.push({
      key: 'lien-unconditional',
      severity: 'blue',
      kicker: 'Lien releases',
      title:
        n === 1
          ? 'A payment cleared behind a conditional release'
          : `${n} payments cleared behind conditional releases`,
      detail:
        (n === 1 ? `A check (${money}) has cleared since its` : `${money} in checks have cleared since their`) +
        " conditional lien release was issued — the customer is owed the unconditional version. Open the list: each row issues its unconditional release, prefilled from the original.",
      figure: String(n),
      actionLabel: n === 1 ? 'Issue release' : 'Issue releases',
    })
  }

  if (inputs.lienWaiversToSignEnabled && (inputs.lienWaiversToSign?.count ?? 0) > 0) {
    const { count: n, total } = inputs.lienWaiversToSign as { count: number; total: number }
    const money = total.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
    items.push({
      key: 'lien-waivers-to-sign',
      severity: 'amber',
      kicker: 'Lien waivers',
      title: n === 1 ? `A lien waiver waits for your signature · ${money}` : `${n} lien waivers wait for your signature · ${money}`,
      detail:
        (n === 1 ? 'The office drafted a waiver for a bill to a GC; the bill has gone and the waiver follows the moment you sign.' : 'The office drafted waivers for bills to GCs; each bill has gone and its waiver follows the moment you sign.') +
        ' Open the list: the page is on the right, sign it there, the next one loads.',
      figure: String(n),
      actionLabel: n === 1 ? 'Sign it' : 'Sign them',
    })
  }

  if (inputs.bankReturnedEnabled && inputs.bankReturnCases && inputs.bankReturnCases.length > 0) {
    const views = inputs.bankReturnCases.map((row) => arReturnCaseView({ row, trail: [], todayYmd: inputs.todayYmd ?? calendarYmdInAppTzFromIso(row.opened_at ?? '') }))
    const n = views.length
    const total = views.reduce((sum, v) => sum + v.amount, 0)
    const money = (v: number) => v.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
    const first = views[0]!
    const rows = views
      .slice(0, 3)
      .map((v) => `${v.payer} · ${money(v.amount)} · ${v.rowLine}`)
      .join(' — ')
    const more = n > 3 ? ` and ${n - 3} more` : ''
    items.push({
      key: 'returned-check',
      severity: 'amber',
      kicker: 'Money received',
      title:
        n === 1
          ? first.source === 'rejected'
            ? `${first.payer}'s ${money(first.amount)} check never reached the bank`
            : first.source === 'unbanked'
              ? `${first.payer}'s ${money(first.amount)} check was never deposited`
              : first.source === 'stripe_dispute'
                ? `${first.payer} disputed a ${money(first.amount)} card payment`
                : first.source === 'stripe_debit'
                  ? `${first.payer}'s ${money(first.amount)} bank payment did not go through`
                  : `${first.payer}'s ${money(first.amount)} check came back`
          : views.every((v) => v.source === 'unbanked')
            ? `${n} checks were never deposited (${money(total)})`
            : views.some((v) => v.source === 'stripe_dispute' || v.source === 'stripe_debit')
              ? `${n} payments came back (${money(total)})`
              : `${n} checks came back (${money(total)})`,
      detail: `${rows}${more}. Each one sits on top of To match in Accounts Receivable with its next step.`,
      figure: String(n),
      actionLabel: n === 1 ? (first.source === 'stripe_dispute' || first.source === 'stripe_debit' ? 'Open the payment' : 'Open the check') : 'Open Accounts Receivable',
    })
  } else if (inputs.bankReturnedEnabled && inputs.bankReturned && inputs.bankReturned.count > 0) {
    const r = inputs.bankReturned
    const n = r.count
    const money = (v: number) => v.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
    const rows = r.items
      .slice(0, 3)
      .map((i) => `${i.jobLabel} · ${money(i.amount)}${i.reason ? ` · ${i.reason}` : ''}`)
      .join(' — ')
    const more = n > 3 ? ` and ${n - 3} more` : ''
    items.push({
      key: 'returned-check',
      severity: 'amber',
      kicker: 'Money received',
      title:
        n === 1
          ? `A deposit the bank returned is still counted as paid (${money(r.total)})`
          : `${n} deposits the bank returned are still counted as paid (${money(r.total)})`,
      detail:
        `${rows}${more}. The bank took the money back, but ${n === 1 ? 'the job' : 'each job'} still shows it as paid — the Pipeline, the balance and any lien notice read too low.` +
        ' Open the job: ③ Payments received wears the Returned chip on the row, and Unlink and remove takes it off the job and marks the deposit returned in Accounts Receivable.',
      figure: String(n),
      actionLabel: r.first ? `Open ${r.first.jobLabel.split(' ')[0]}` : 'Open the job',
    })
  }

  // A held check (punch list #437, piece 3): one check says itself and carries its own press, more than one says how
  // many and opens the Checks card. The same card sits inside Money in.
  if (inputs.heldChecks) {
    const h = inputs.heldChecks
    items.push({
      key: 'held-checks',
      severity: h.tone === 'red' ? 'red' : h.tone === 'amber' ? 'amber' : 'blue',
      kicker: 'Checks',
      title: h.title,
      detail: h.detail,
      figure: h.figure,
      actionLabel: h.press.label,
      ...(h.links.length > 0 ? { secondary: h.links.map((l) => ({ key: `held-${l.act}`, label: l.label })) } : {}),
      shown: { title: h.title, names: h.shown, peek: null, chips: [] },
    })
  }

  if (inputs.arBankEnabled && (inputs.arBankUnallocatedCount ?? 0) > 0) {
    const n = inputs.arBankUnallocatedCount as number
    items.push({
      key: 'ar-deposits',
      severity: 'blue',
      kicker: 'Money received',
      title: n === 1 ? 'Allocate a bank deposit' : `Allocate ${n} bank deposits`,
      detail:
        (n === 1 ? 'One Mercury transaction still has' : `${n} Mercury transactions still have`) +
        ' balance to apply — match to billed lines in Accounts Receivable, right here.',
      figure: n > 99 ? '99+' : String(n),
      actionLabel: 'Match deposits',
    })
  }

  if (inputs.role != null && (inputs.tallyStaleUnlinkedCount ?? 0) > 0) {
    const n = inputs.tallyStaleUnlinkedCount as number
    const total = inputs.tallyUnlinkedCount ?? null
    // The page this opens counts every unlinked row; the card counts the ones
    // over the age floor. Say both here in the page's words (v2.2896) — the
    // page says both in the card's words (`tallyStaleGloss`).
    const totalGloss = total != null && total > n ? ` (${total} unlinked in all)` : ''
    items.push({
      key: 'tally-self',
      severity: 'amber',
      kicker: 'Your card purchases',
      title: n === 1 ? 'One purchase needs a job' : `${n} purchases need a job`,
      detail:
        (n === 1 ? `One purchase over ${inputs.tallyMinAgeDays} days old isn't` : `Purchases over ${inputs.tallyMinAgeDays} days old aren't`) +
        ` on a job yet${totalGloss} — sort in Job Parts Tally.`,
      figure: String(n),
      actionLabel: 'Open tally',
      ...(total != null && total !== n ? { destinationFigure: String(total) } : {}),
    })
  }

  if (
    inputs.tallyStaffEligible &&
    (inputs.tallyStaffStalePeopleCount ?? 0) > 0 &&
    (inputs.tallyStaffStaleTxCount ?? 0) > 0
  ) {
    const people = inputs.tallyStaffStalePeopleCount as number
    const tx = inputs.tallyStaffStaleTxCount as number
    items.push({
      key: 'tally-team',
      severity: 'amber',
      kicker: "Your team's purchases",
      title: `Team purchases waiting to be sorted`,
      detail: `${people} ${people === 1 ? 'person has' : 'people have'} ${tx} purchase${tx === 1 ? '' : 's'} over ${inputs.tallyMinAgeDays} days old with no job — sort them on their behalf.`,
      figure: String(tx),
      actionLabel: 'Sort for the team',
    })
  }

  if (!inputs.lostBidNudgeLoading && inputs.lostBidNudge != null) {
    const { count, value } = inputs.lostBidNudge
    items.push({
      key: 'lost-bids',
      severity: 'gray',
      kicker: 'Win/loss hygiene',
      // Tier-2 #20: the scope sits on the number itself ("· all trades"); the lens it opens
      // wears its trade pill's name the same way, so the two figures explain each other.
      title: withScopeLabel(count === 1 ? 'One lost bid has no reason recorded' : `${count} lost bids have no reason recorded`, { kind: 'all' }),
      // Scope gloss (v2.2896): this counts every trade; the lens it opens is
      // scoped to the trade pill and says so in its own header.
      detail:
        (value > 0 ? `${formatLostBidNudgeValue(value)} unexplained across every trade — ` : 'Across every trade — ') +
        'work them one GC call at a time on the Why we lost lens (it opens on one trade).',
      figure: count > 99 ? '99+' : String(count),
      actionLabel: 'Start call mode',
    })
  }

  if (inputs.myMoneyEnabled && inputs.myMoney != null && inputs.myMoney.open > 0) {
    const m = inputs.myMoney
    items.push({
      key: 'money-on-my-bids',
      severity: m.pastWord > 0 ? 'red' : 'amber',
      kicker: 'Money on your bids',
      title: m.open === 1 ? 'One job you sold has money open' : `${m.open} jobs you sold have money open`,
      detail: `${m.rollup}.${m.pastWord > 0 ? ' A day they named has gone by.' : ''}`,
      figure: String(m.open),
      actionLabel: 'Open the Money lens',
    })
  }
  if (inputs.staleClaimsEnabled && inputs.staleClaims != null && inputs.staleClaims.count > 0) {
    const { count, firstLine } = inputs.staleClaims
    items.push({
      key: 'paid-claims-stale',
      severity: 'amber',
      kicker: 'Money on your bids',
      title: count === 1 ? 'A customer said they paid, and nothing landed' : `${count} customers said they paid, and nothing landed`,
      detail: `${firstLine}. Ask them before the office chases.`,
      figure: String(count),
      actionLabel: 'Open the bid',
    })
  }
  if (inputs.bidFollowupsDue != null && inputs.bidFollowupsDue.count > 0) {
    const { count, overdueCount, value, names } = inputs.bidFollowupsDue
    const late = overdueCount === 0 ? '' : overdueCount === count ? (count === 1 ? ' The day has passed.' : ' Every day has passed.') : ` ${overdueCount} ${overdueCount === 1 ? 'is' : 'are'} past the day.`
    items.push({
      key: 'bid-followups',
      // A missed promise is louder than one due today.
      severity: overdueCount > 0 ? 'red' : 'amber',
      kicker: 'Calls you promised',
      title: count === 1 ? 'One bid follow-up is due' : `${count} bid follow-ups are due`,
      detail: `${followupNamesLine(names)}${value > 0 ? ` — ${formatLostBidNudgeValue(value)} pending.` : '.'}${late}`,
      figure: count > 99 ? '99+' : String(count),
      actionLabel: 'Open the call queue',
    })
  }

  if (inputs.teamReviewsOverdue.length > 0) {
    const n = inputs.teamReviewsOverdue.length
    // One line, on purpose (v2.2757): the figure carries the count, the button
    // carries the destination, and the Rate deck lists who — so the detail
    // only says why they're here.
    items.push({
      key: 'team-reviews',
      severity: 'blue',
      kicker: 'Team reviews',
      title: 'Team reviews due',
      detail: `No review from you in ${inputs.teamReviewCadenceDays}+ days.`,
      figure: n > 99 ? '99+' : String(n),
      actionLabel: 'Open Hiring → Review',
    })
  }

  if (inputs.roadmapNudges.length > 0) {
    const shown = inputs.roadmapNudges.slice(0, 3)
    const total = inputs.roadmapNudges.reduce((a, n) => a + n.needsName, 0)
    const single = shown.length === 1 ? shown[0] : undefined
    items.push({
      key: 'roadmap-needs-person',
      severity: 'amber',
      kind: 'roadmap',
      kicker: 'Roadmap',
      title: single
        ? `${single.title} · ${single.needsName} roadmap task${single.needsName === 1 ? '' : 's'} need${single.needsName === 1 ? 's' : ''} a person`
        : `${total} roadmap tasks need a person`,
      detail:
        (single
          ? single.next
            ? `next: ${single.next.label}`
            : 'assign names on the Plan view'
          : shown.map((n) => `${n.title} · ${n.needsName}`).join(' · ')) + ' — open the Plan to hand them out.',
      figure: total > 99 ? '99+' : String(total),
      actionLabel: 'Open Plan',
    })
  }

  if (inputs.jobFollowupsEnabled && (inputs.jobFollowupCount ?? 0) > 0) {
    const n = inputs.jobFollowupCount as number
    const breakdown = jobFollowupBreakdownPhrase(inputs.jobFollowupStageCounts)
    items.push({
      key: 'job-followups',
      severity: 'amber',
      kicker: 'Quiet jobs',
      title: n === 1 ? 'One job is waiting on a follow-up' : `${n} jobs are waiting on a follow-up`,
      detail: `${breakdown ? `${breakdown} — ` : ''}review them one card at a time.`,
      figure: n > 99 ? '99+' : String(n),
      actionLabel: 'Start review',
    })
  }

  if (inputs.customerMessagesEnabled && inputs.customerMessages) {
    const c = inputs.customerMessages
    if (c.needReply || c.weOwe || c.toSort) {
      items.push({
        key: 'customer-messages',
        severity: 'amber',
        kicker: 'Customers',
        ...customerMessagesLine(c),
        actionLabel: 'Review messages',
      })
    }
  }

  // Papers before a job opens: amber, a job stays shut to the viewer until they sign. The press opens its prompt.
  if (inputs.jobPapersEnabled && inputs.jobPapers) {
    const j = inputs.jobPapers
    items.push({
      key: 'job-papers',
      severity: 'amber',
      kicker: 'Papers to sign',
      title: j.title,
      detail: j.detail,
      figure: j.figure,
      actionLabel: 'Sign',
    })
  }

  // A signing code the viewer showed has ended, and someone signed after it or has not signed (punch list #458,
  // step 7b): blue, since nobody waits on the viewer. The press opens Agreements. It leaves by itself in three days.
  if (inputs.signingCodeAfterEnabled && inputs.signingCodeAfter) {
    const c = inputs.signingCodeAfter
    items.push({
      key: 'signing-code-after',
      severity: 'blue',
      kicker: 'Signing code',
      title: c.title,
      detail: c.detail,
      figure: c.figure,
      actionLabel: CODE_NEEDS_YOU_PRESS,
    })
  }

  // A GC proposed stricter settings for a job's paper (punch list #389, step 6): amber, the GC waits on the office.
  // The press opens the job, where a person takes it or declines. Nothing changes on the paper until then.
  // A GC sent their picks from a walked builder (punch list #404, step 10): blue, since the picks set nothing and
  // nobody waits on an answer. The press opens the builder's Share side, where a person opens them. It marks none read.
  if (inputs.gcPicksUnreadEnabled && (inputs.gcPicksUnread?.rows.length ?? 0) > 0) {
    const d = inputs.gcPicksUnread!
    const n = d.rows.length
    items.push({
      key: 'gc-picks-unread',
      severity: 'blue',
      kicker: 'Document builder',
      title: gcPicksUnreadTitle(n),
      detail: gcPicksUnreadDetail(d),
      figure: n > 99 ? '99+' : String(n),
      actionLabel: GC_PICKS_UNREAD_ACTION,
    })
  }

  if (inputs.jobPaperProposalsEnabled && (inputs.jobPaperProposals?.rows.length ?? 0) > 0) {
    const d = inputs.jobPaperProposals!
    const n = d.rows.length
    items.push({
      key: 'job-paper-proposals',
      severity: 'amber',
      kicker: 'Papers before a job opens',
      title: paperProposalsTitle(n),
      detail: paperProposalsDetail(d),
      figure: n > 99 ? '99+' : String(n),
      actionLabel: PAPER_PROPOSALS_ACTION,
    })
  }

  // Tagged notes (punch list #363, and task notes since #375): amber, a teammate is waiting on an answer in a job
  // note or a task note. The press opens the list of both in place.
  if (inputs.taggedNotesEnabled && inputs.taggedNotes && inputs.taggedNotes.count > 0) {
    const t = inputs.taggedNotes
    items.push({
      key: 'tagged-notes',
      severity: 'amber',
      kicker: 'Tagged notes',
      title: t.title,
      detail: t.detail,
      figure: t.count > 99 ? '99+' : String(t.count),
      actionLabel: 'Open',
    })
  }

  if (inputs.whileOffEnabled && inputs.whileOff && inputs.whileOff.count > 0) {
    const w = inputs.whileOff
    items.push({
      key: 'while-off',
      severity: 'amber',
      kicker: WHAT_WAITED_WORDS.kicker,
      title: w.title,
      detail: w.detail,
      figure: w.count > 99 ? '99+' : String(w.count),
      actionLabel: WHAT_WAITED_WORDS.action,
    })
  }

  if (inputs.todaysSendsEnabled && inputs.todaysSends && inputs.todaysSends.count > 0) {
    // The row shows the texts (punch list #424): how many can go, who to, a timed text's time, a held text's cause.
    const t = inputs.todaysSends
    items.push({
      key: 'todays-sends',
      severity: t.severity,
      kicker: 'Texts to customers',
      title: plainSentence(t.title),
      detail: t.detail,
      figure: t.count > 99 ? '99+' : String(t.count),
      actionLabel: t.press,
      shown: { title: t.title, names: t.names, peek: t.peek, chips: t.chips },
    })
  }

  if (inputs.lowRatingsEnabled && inputs.lowRatings && inputs.lowRatings.need.count > 0) {
    const { need, jobWord } = inputs.lowRatings
    const words = lowRatingsWords(need, jobWord)
    items.push({
      key: 'rating-low',
      severity: 'amber',
      kicker: 'Customers',
      title: words.title,
      detail: words.detail,
      figure: need.count > 99 ? '99+' : String(need.count),
      actionLabel: need.count === 1 ? 'Open their thread' : 'Open the first',
    })
  }

  if (inputs.statementRoundEnabled && inputs.statementRound && inputs.statementRound.count > 0) {
    const r = inputs.statementRound
    const preview = r.gcNames.slice(0, 3).join(', ')
    const more = r.gcNames.length > 3 ? ` +${r.gcNames.length - 3} more` : ''
    const total = `$${Math.round(r.total).toLocaleString('en-US')}`
    // The office's week (punch list #49): every checked GC, whoever its account man is.
    items.push({
      key: 'statement-round',
      severity: 'blue',
      kicker: 'GC statements',
      title: r.count === 1 ? 'One GC statement is ready to send' : `${r.count} GC statements are ready to send`,
      detail: `${preview}${more} · ${total} checked and ready${r.late ? ` · ${r.late} broke a promise` : ''} — grouped by the account man to ask.`,
      figure: r.count > 99 ? '99+' : String(r.count),
      actionLabel: 'Open the list',
    })
  }

  if (inputs.gcReviewEnabled && inputs.gcReviewStatus != null && inputs.gcReviewNudge === 'due') {
    const s = inputs.gcReviewStatus
    const remaining = gcReviewGcsToDo(s)
    const allCertified = s.gcs_certified >= s.gcs_outstanding
    items.push({
      key: 'gc-review-weekly',
      severity: 'amber',
      kicker: 'Wednesday ritual',
      title: inputs.gcReviewIsWednesday ? 'GC review is due today' : 'GC review is still due this week',
      detail: `${s.gcs_certified} of ${s.gcs_outstanding} GCs certified · ${s.gcs_sent} statement${s.gcs_sent === 1 ? '' : 's'} sent — ${
        allCertified ? 'every group is certified; send each statement off so every GC knows what they owe.' : 'certify each group and send it off so every GC knows what they owe.'
      }`,
      figure: remaining > 99 ? '99+' : String(remaining),
      actionLabel: 'Open GC Review',
    })
  }

  if (inputs.bulkDeleteAlerts != null && inputs.bulkDeleteAlerts.length > 0) {
    const alerts = inputs.bulkDeleteAlerts
    const count = alerts.length
    const totalBundles = alerts.reduce((sum, a) => sum + Number(a.bundles ?? 0), 0)
    const actors = new Set(alerts.map((a) => a.actor_name)).size
    const newest = alerts[0] as BulkDeleteAlert
    items.push({
      key: 'bulk-delete',
      severity: 'red',
      kicker: 'Data safety',
      title: count === 1 ? 'Bulk deletion detected' : 'Bulk deletions detected',
      detail:
        count === 1
          ? `${newest.actor_name} deleted ${newest.bundles} record${Number(newest.bundles) === 1 ? '' : 's'} at once ${formatDispatchNoteDaysAgoShortPhrase(newest.window_start)} — review them in Recently deleted.`
          : `${totalBundles} records across ${count} bursts by ${actors} ${actors === 1 ? 'person' : 'people'} — newest: ${newest.actor_name} ${formatDispatchNoteDaysAgoShortPhrase(newest.window_start)}. Review them in Recently deleted.`,
      figure: count > 99 ? '99+' : String(count),
      actionLabel: 'Review deletions',
      secondary: [
        { key: 'snooze', label: 'Snooze 24h' },
        { key: 'dismiss', label: 'Dismiss until count increases' },
      ],
    })
  }

  if (inputs.bulkHoursAlerts != null && inputs.bulkHoursAlerts.length > 0) {
    const alerts = inputs.bulkHoursAlerts
    const newest = alerts[0] as BulkHoursAlert
    const days = alerts.reduce((sum, a) => sum + a.days, 0)
    items.push({
      key: 'bulk-hours',
      severity: 'red',
      kicker: 'Hours added in bulk',
      title: alerts.length === 1 ? bulkHoursAlertTitle(newest) : `Hours typed in bulk ${alerts.length} times`,
      detail:
        (alerts.length === 1 ? bulkHoursAlertDetail(newest) : bulkHoursAlertsSummary(alerts)) +
        ' Nothing is blocked; this is so a second person sees it the same day.',
      figure: days > 99 ? '99+' : String(days),
      actionLabel: 'Look at them',
      secondary: [
        { key: 'snooze', label: 'Snooze 24h' },
        { key: 'dismiss', label: 'Dismiss until count increases' },
      ],
    })
  }

  if (inputs.robotAuditsEnabled && (inputs.robotAuditsPending > 0 || (inputs.robotQuestionsWaiting ?? 0) > 0)) {
    const n = inputs.robotAuditsPending
    const q = inputs.robotQuestionsWaiting ?? 0
    // v2.4230: the questions first — one tap each, and every answer lands on the next run —
    // then the audits, one door.
    const minutes = questionMinutesEstimate(q)
    const questions = `${q} robot ${q === 1 ? 'question' : 'questions'} (about ${minutes} min)`
    const audits = n === 1 ? 'one audit' : `${n} audits`
    items.push({
      key: 'robot-audits',
      severity: 'amber',
      kicker: 'Robot training',
      title:
        q > 0 && n > 0
          ? `${questions} and ${audits} are waiting on you`
          : q > 0
            ? `${questions} ${q === 1 ? 'is' : 'are'} waiting on you`
            : n === 1
              ? 'One robot bid is waiting on your audit'
              : `${n} robot bids are waiting on your audit`,
      detail:
        q > 0
          ? 'Answer the questions first — one tap each, and every answer lands on the next robot run. Then judge the audits.'
          : 'The card shows where the robot and our bid differ — judge each difference with one tap, and it learns from every verdict.',
      figure: (q > 0 ? q : n) > 99 ? '99+' : String(q > 0 ? q : n),
      actionLabel: 'Open Audits',
    })
  }

  if (inputs.robotAuditsEnabled && inputs.robotLockedShadows != null && inputs.robotLockedShadows.length > 0) {
    const sealed = inputs.robotLockedShadows
    const n = sealed.length
    // Robot fixtures (punch list #221, PR 4): a sealed run whose fixtures wait on the Counts tab leads the card.
    const ready = sealed.filter((s) => (s.fixturesFound ?? 0) > 0 && (s.fixturesTaken ?? 0) === 0)
    const one = (ready[0] ?? sealed[0]) as RobotLockedShadow
    const where = one.project ? ` (${one.project})` : ''
    items.push({
      key: 'robot-locked',
      severity: 'blue',
      kicker: 'Robot bid',
      title:
        ready.length === 1
          ? `The robot's fixtures are ready on b${one.referenceBid}${where}`
          : ready.length > 1
            ? `The robot's fixtures are ready on ${ready.length} live bids`
            : n === 1
              ? `The robot has a sealed number on b${one.referenceBid}${where}`
              : `The robot has sealed numbers on ${n} live bids`,
      detail:
        ready.length > 0
          ? 'Open the bid on the Counts tab and press Robot fixtures. Take the ones you want; the rest wait, and its number stays sealed until you send.'
          : 'Locked before ours went out — the score lands the moment we send, and the envelope opens for you right then. Nothing to do; this is the head start.',
      figure: n > 99 ? '99+' : String(n),
      actionLabel: 'Open Robot Board',
    })
  }

  if (inputs.d22UncodedEnabled && inputs.d22UncodedCount > 0) {
    const n = inputs.d22UncodedCount
    items.push({
      key: 'd22-uncoded',
      severity: 'amber',
      kicker: 'Division 22',
      title: n === 1 ? 'One fixture name has no Division 22 code' : `${n} fixture names have no Division 22 code`,
      detail:
        'Supply house lists file them under "No code yet" — pin a name once and every bid is fixed, past and future.',
      figure: n > 99 ? '99+' : String(n),
      actionLabel: 'Pin codes',
    })
  }

  if (
    inputs.hoursApprovalsEnabled &&
    inputs.hoursApprovals != null &&
    inputs.hoursApprovals.sessions > 0 &&
    inputs.hoursApprovals.oldestAgeDays >= inputs.hoursApprovalsMinAgeDays
  ) {
    const a = inputs.hoursApprovals
    const hours = a.totalHours.toLocaleString('en-US', { maximumFractionDigits: 0 })
    items.push({
      key: 'hours-approvals',
      severity: 'amber',
      kicker: 'Time approvals',
      title:
        a.sessions === 1
          ? 'A clock session is waiting on approval'
          : `${a.sessions} clock sessions are waiting on approval`,
      detail:
        `${a.people === 1 ? 'One person has' : `${a.people} people have`} ${hours}h unapproved — the oldest from ${a.oldestAgeDays} days ago. ` +
        'Unapproved time is missing from payroll, the Hours grid, and the Overhead numbers — work the queue on People → Hours.',
      figure: a.sessions > 99 ? '99+' : String(a.sessions),
      actionLabel: 'Open approvals',
    })
  }

  if (inputs.typedHoursEnabled === true && inputs.typedHours != null && inputs.typedHours.count > 0) {
    const t = inputs.typedHours
    const hours = (t.seconds / 3600).toLocaleString('en-US', { maximumFractionDigits: 1 })
    const lead =
      t.count > 1
        ? `${t.firstLine ?? 'Someone typed hours'} and ${t.count - 1} more — ${hours}h in all that the clock did not record.`
        : `${t.firstLine ?? 'Someone typed hours'} — time the clock did not record.`
    items.push({
      key: 'typed-hours',
      severity: 'amber',
      kicker: 'Typed hours',
      title:
        t.count === 1
          ? 'Hours typed by hand want a second look'
          : `${t.count} entries of hours typed by hand want a second look`,
      detail:
        `${lead} Whoever typed hours cannot approve them, so they wait for you.` +
        (t.approvedCount > 0
          ? ` ${t.approvedCount === 1 ? 'One was' : `${t.approvedCount} were`} typed onto hours already approved, and ${t.approvedCount === 1 ? 'counts' : 'count'} in pay now.`
          : ''),
      figure: t.count > 99 ? '99+' : String(t.count),
      actionLabel: 'Look at them',
    })
  }

  if (
    inputs.labelApprovalsEnabled &&
    inputs.labelApprovals != null &&
    inputs.labelApprovals.stale > 0 &&
    inputs.labelApprovals.oldestAgeDays >= inputs.labelApprovalsMinAgeDays
  ) {
    const a = inputs.labelApprovals
    const money = a.staleAmount.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
    const fresher = a.pending - a.stale
    items.push({
      key: 'label-approvals',
      severity: 'amber',
      kicker: 'Bank labels',
      title:
        a.stale === 1
          ? `A bank-label suggestion has waited ${inputs.labelApprovalsMinAgeDays}+ days for an OK`
          : `${a.stale} bank-label suggestions have waited ${inputs.labelApprovalsMinAgeDays}+ days for an OK`,
      detail:
        `${money} of card charges and transfers sit as "Unlabeled" in the P&L, Card Review, and Visuals — the oldest from ${a.oldestAgeDays} days ago` +
        (fresher > 0 ? `, plus ${fresher} newer still inside the ${inputs.labelApprovalsMinAgeDays}-day window` : '') +
        '. Approve all on Banking → Accounting clears the backlog; with the org switch on, only Internal Transfers on split transactions come back here.',
      figure: a.stale > 99 ? '99+' : String(a.stale),
      actionLabel: 'Open approvals',
    })
  }

  if (inputs.customerWaitingEnabled && inputs.customerWaiting != null && inputs.customerWaiting.count > 0) {
    const { count, uncalled, oldestMinutes, leadName } = inputs.customerWaiting
    const waitShort = oldestMinutes < 60 ? `${oldestMinutes} min` : oldestMinutes < 48 * 60 ? `${Math.floor(oldestMinutes / 60)} h ${oldestMinutes % 60 ? `${oldestMinutes % 60} min` : ''}`.trim() : `${Math.floor(oldestMinutes / 1440)} days`
    items.push({
      key: 'customer-waiting',
      severity: uncalled > 0 ? 'red' : 'amber',
      kicker: 'Customer portal',
      title:
        uncalled > 0
          ? count === 1
            ? `${leadName} is waiting · ${waitShort}`
            : `${count} customers waiting · oldest ${waitShort}`
          : count === 1
            ? `${leadName} was called — request still open`
            : `${count} customer requests called, still open`,
      detail:
        uncalled > 0
          ? `${uncalled === 1 ? 'A request' : `${uncalled} requests`} sent from a customer portal ${uncalled === 1 ? 'has' : 'have'} nobody on ${uncalled === 1 ? 'it' : 'them'} yet. Open the inbox: the number is on the row, Call stamps it for the whole team.`
          : 'Someone has called back; lower the priority once it is scheduled, or close it with a note when the visit is done.',
      figure: count > 99 ? '99+' : String(count),
      actionLabel: 'Open the inbox',
    })
  }

  if (inputs.dispatchAgedEnabled && inputs.dispatchAged != null && inputs.dispatchAged.count > 0) {
    const { count: n, total, oldestAgeDays } = inputs.dispatchAged
    const minAge = inputs.dispatchMinAgeDays ?? 0
    const red = inputs.dispatchRedDays != null && oldestAgeDays >= inputs.dispatchRedDays
    items.push({
      key: 'dispatch-requests-aged',
      severity: red ? 'red' : 'amber',
      kicker: 'Dispatch inbox',
      title:
        n === 1
          ? `A dispatch request has waited ${minAge}+ days`
          : `${n} dispatch requests have waited ${minAge}+ days`,
      detail:
        `${n === 1 ? 'A tech is' : 'Techs are'} still waiting on an answer — the oldest asked ${oldestAgeDays} day${oldestAgeDays === 1 ? '' : 's'} ago` +
        `${total > n ? ` (${total} open in all)` : ''}. The inbox lists them oldest first; answer or close each with a note and the sender hears back.`,
      figure: n > 99 ? '99+' : String(n),
      actionLabel: 'Open Dispatch inbox',
    })
  }

  if (inputs.awayBackDayEnabled && inputs.awayBackDay && inputs.awayBackDay.count > 0) {
    const a = inputs.awayBackDay
    items.push({
      key: 'away-back-day',
      severity: 'blue',
      kicker: 'Away',
      title: a.title,
      detail: a.detail,
      figure: a.count > 99 ? '99+' : String(a.count),
      actionLabel: 'Bring back…',
    })
  }

  if (inputs.hrReportsEnabled && inputs.hrReportsAged != null && inputs.hrReportsAged.count > 0) {
    const { count: n, total, oldestAgeDays } = inputs.hrReportsAged
    const minAge = inputs.hrReportsMinAgeDays ?? 0
    const red = inputs.hrReportsRedDays != null && oldestAgeDays >= inputs.hrReportsRedDays
    items.push({
      key: 'hr-reports-pending',
      severity: red ? 'red' : 'amber',
      kicker: 'HR reports',
      title:
        minAge <= 0
          ? n === 1
            ? 'A field report waits to be filed'
            : `${n} field reports wait to be filed`
          : n === 1
            ? `A field report has waited ${minAge}+ days to be filed`
            : `${n} field reports have waited ${minAge}+ days to be filed`,
      detail:
        `Written from the field and still not on anyone's record — the oldest ${oldestAgeDays === 0 ? 'today' : `${oldestAgeDays} day${oldestAgeDays === 1 ? '' : 's'} ago`}` +
        `${total > n ? ` (${total} pending in all)` : ''}. File each onto the person's HR record or dismiss it with a reason; the author sees the status flip.`,
      figure: n > 99 ? '99+' : String(n),
      actionLabel: 'Open pending reports',
    })
  }

  if (inputs.claimDevRefusedCount != null && inputs.claimDevRefusedCount > 0) {
    const n = inputs.claimDevRefusedCount
    items.push({
      key: 'claim-dev',
      severity: 'red',
      kicker: 'Data safety',
      title: 'Someone tried to become a dev',
      detail: `${n} refused attempt${n === 1 ? '' : 's'} to use the admin code in the last ${inputs.claimDevLookbackDays} days. They were blocked — the code only works when no dev is available. If this wasn't someone you asked to do it, rotate the code.`,
      figure: n > 99 ? '99+' : String(n),
      actionLabel: 'Review accounts',
      secondary: [
        { key: 'snooze', label: 'Snooze 24h' },
        { key: 'dismiss', label: 'Dismiss until it happens again' },
      ],
    })
  }

  if (inputs.jobAccountGapsEnabled && (inputs.jobAccountGaps?.jobs ?? 0) > 0) {
    const { jobs: n, pairs, allocatedTotal, houseNames } = inputs.jobAccountGaps!
    const money = allocatedTotal.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
    const where = houseNames.trim() ? ` at ${houseNames.trim()}` : ''
    items.push({
      key: 'job-account-missing',
      severity: 'gray',
      kicker: 'Job accounts',
      title:
        n === 1
          ? 'A job bought parts at a house with no job account'
          : `${n} jobs bought parts at a house with no job account`,
      detail:
        `${money} of supplier invoices landed on ${n === 1 ? 'a job' : `${n} jobs`}${where} with nothing on record` +
        `${pairs > n ? ` (${pairs} job-and-house pairs)` : ''}. ` +
        'The house bills the property owner either way; the account is what puts the job on its own statement. Mark each one opened, or not needed.',
      figure: String(n),
      actionLabel: 'Review them',
    })
  }

  if (inputs.supplyMoveWindowEnabled && (inputs.supplyMoveWindow?.count ?? 0) > 0) {
    const { count: n, dollars, asked, soonestDueYmd } = inputs.supplyMoveWindow!
    const money = dollars.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 })
    const daysLeft = soonestDueYmd ? daysBetweenYmd(inputs.todayYmd ?? todayYmdInAppTz(), soonestDueYmd) : null
    items.push({
      key: 'job-account-window',
      severity: supplyMoveWindowSeverity(daysLeft),
      kicker: 'Job accounts',
      title: `${money} on ${n === 1 ? 'one current invoice' : `${n} current invoices`} is not on a job account yet`,
      detail:
        'A house moves a charge only while it is current.' +
        (soonestDueYmd && daysLeft != null ? ` Soonest window closes ${supplyMoveWindowCloseWords(soonestDueYmd, daysLeft)}.` : '') +
        (asked > 0 ? ` ${asked} asked, awaiting the house.` : ''),
      figure: n > 99 ? '99+' : String(n),
      actionLabel: 'Work the list',
    })
  }

  if (inputs.supplyPaymentsToFinishEnabled && (inputs.supplyPaymentsToFinish?.count ?? 0) > 0) {
    const n = inputs.supplyPaymentsToFinish!.count
    items.push({
      key: 'supply-payments-how',
      severity: 'gray',
      kicker: 'Supply houses',
      title: n === 1 ? 'One supply house payment needs how it was paid' : `${n} supply house payments need how they were paid`,
      detail: 'Each was marked paid with the day and the amount. Say card, ACH or check, with its number.',
      figure: n > 99 ? '99+' : String(n),
      actionLabel: n === 1 ? 'Finish it' : 'Finish them',
    })
  }

  if (inputs.vehicleRecordGapsEnabled && (inputs.vehicleRecordGaps?.length ?? 0) > 0) {
    const gaps = inputs.vehicleRecordGaps!
    const n = gaps.length
    const first = gaps[0]!
    const held = (g: VehicleRecordGap) => (g.holderName ? ` (${g.holderName})` : '')
    const why = 'Review prices a company truck from these, so until they are entered they count as $0 there.'
    items.push({
      key: 'vehicle-records-missing',
      severity: 'gray',
      kicker: 'Vehicles',
      title:
        n === 1
          ? `The ${first.name} has no ${vehicleRecordGapWords(first, 'or')} on file`
          : `${n} vehicles are missing insurance, registration or service`,
      detail:
        n === 1
          ? `${first.holderName ? `${first.holderName} drives it. ` : ''}Add them on People → Vehicles. ${why}`
          : `${gaps
              .slice(0, 3)
              .map((g) => `${g.name}${held(g)}: ${vehicleRecordGapWords(g)}`)
              .join('. ')}${n > 3 ? `. And ${n - 3} more` : ''}. Add them on People → Vehicles. ${why}`,
      figure: String(n),
      actionLabel: 'Open Vehicles',
    })
  }

  if (inputs.submittalsEnabled && inputs.submittalNudge) {
    const n = inputs.submittalNudge
    const monthDay = (ymd: string) => {
      const d = new Date(`${ymd}T00:00:00Z`)
      return Number.isNaN(d.getTime()) ? ymd : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
    }
    if (n.leadTime.count > 0 && n.leadTime.first) {
      const f = n.leadTime.first
      items.push({
        key: 'submittal-lead-time',
        severity: 'red',
        kicker: 'Submittals',
        title: n.leadTime.count === 1 ? `A lead time runs past its stage window — ${f.bidLabel} ${f.tag}` : `${n.leadTime.count} lead times run past their stage windows — worst ${f.bidLabel} ${f.tag}`,
        detail: `${f.tag} is ${f.leadDays} days out: ordered today it lands ${monthDay(f.landsYmd)}, and the job's earliest stage window ends ${monthDay(f.windowEndYmd)} — ${f.overrunDays} day${f.overrunDays === 1 ? '' : 's'} late. Order now, pick a product in stock, or move the window.`,
        figure: String(n.leadTime.count),
        actionLabel: 'Open Submittals',
      })
    }
    if (n.sentBack.count > 0 && n.sentBack.first) {
      const f = n.sentBack.first
      items.push({
        key: 'submittal-sent-back',
        severity: 'red',
        kicker: 'Submittals',
        title: n.sentBack.count === 1 ? `${f.rows} row${f.rows === 1 ? '' : 's'} sent back on ${f.bidLabel} Rev ${f.revNumber}, no resubmit yet` : `${n.sentBack.count} submittals have rows sent back with no resubmit — ${f.bidLabel} first`,
        detail: `The reviewer marked ${f.rows === 1 ? 'a row' : `${f.rows} rows`} Revise or Reject${n.sentBack.count === 1 ? '' : ` on ${f.bidLabel}`}. A Rev ${f.revNumber + 1} draft with those rows is one tap on the Submittals tab. Nothing is sent until you share it; the same room link shows it then.`,
        figure: String(n.sentBack.count),
        actionLabel: 'Open Submittals',
      })
    }
    if (n.unopened.count > 0 && n.unopened.first) {
      const f = n.unopened.first
      const who = f.names.length > 0 ? `${f.names.join(', ')} ${f.names.length === 1 ? 'has' : 'have'} not opened ${f.names.length === 1 ? 'their' : 'their'} link` : 'nobody has opened the room'
      items.push({
        key: 'submittal-unopened',
        severity: 'blue',
        kicker: 'Submittals',
        title: n.unopened.count === 1 ? `Shared ${f.days} days, nobody has opened it — ${f.bidLabel}` : `${n.unopened.count} shared submittals sit unopened — ${f.bidLabel} longest, ${f.days} days`,
        detail: `${who}. No email leaves the app for this — ask the GC to nudge them, or send the link again from the tab.`,
        figure: String(n.unopened.count),
        actionLabel: 'Open Submittals',
      })
    }
    if (n.notStarted.count > 0 && n.notStarted.first) {
      const f = n.notStarted.first
      items.push({
        key: 'submittal-not-started',
        severity: 'amber',
        kicker: 'Submittals',
        title: n.notStarted.count === 1 ? `Won ${f.days} days ago, no submittal started — ${f.bidLabel}` : `${n.notStarted.count} won bids have no submittal started — ${f.bidLabel} longest, ${f.days} days`,
        detail: 'The GC usually asks in the first week. Build Rev 1 from the picks on the Submittals tab; the rows, reasons and lead times are already there from the compare.',
        figure: String(n.notStarted.count),
        actionLabel: 'Open Submittals',
      })
    }
  }

  if (inputs.priceMatrixEnabled && inputs.priceMatrixReady && inputs.priceMatrixReady.count > 0) {
    const { count, first } = inputs.priceMatrixReady
    const where = `${first.bidLabel}${first.project ? ` ${first.project}` : ''}`
    const picks = `${first.picks} pick${first.picks === 1 ? '' : 's'}`
    const settle = first.toSettle > 0 ? `, ${first.toSettle} to settle` : ''
    items.push({
      key: 'price-matrix-ready',
      severity: first.toSettle > 0 ? 'amber' : 'blue',
      kicker: 'Robot pricing',
      title: count === 1 ? `The robot priced ${where} — ${picks} ready${settle}` : `${count} robot price matrices are ready — newest ${where}`,
      detail:
        (count === 1 ? 'The supply-house quotes are read and compared. ' : `${where}: ${picks}${settle}. `) +
        (first.toSettle > 0 ? 'A carrier or a size waits on your call before those rows price. ' : '') +
        (first.expiredHouses > 0 ? `${first.expiredHouses === 1 ? 'One quote was' : `${first.expiredHouses} quotes were`} already expired when read — ask for a re-issue before ordering.` : 'Review the picks, then Apply picks to costs.'),
      figure: String(count),
      actionLabel: 'Review matrix',
    })
  }

  if (inputs.priceRequestsLateEnabled && inputs.priceRequestsLate && inputs.priceRequestsLate.count > 0) {
    const { count, first } = inputs.priceRequestsLate
    const where = `${first.bidLabel}${first.project ? ` ${first.project}` : ''}`
    const days = `${first.daysLate} day${first.daysLate === 1 ? '' : 's'}`
    items.push({
      key: 'price-requests-late',
      severity: 'amber',
      kicker: 'Price requests',
      title:
        count === 1
          ? `${first.house} is ${days} past the date you asked for on ${where}, with nothing in`
          : `${count} price requests are past their date with nothing in — longest ${first.house} on ${where}, ${days}`,
      detail: 'The bid cannot be priced on time without them. Nudge an app-sent request, call a hand-sent one, or paste the quote link on the row when it lands.',
      figure: String(count),
      actionLabel: 'Open Price requests',
    })
  }

  if (inputs.gcFollowUpEnabled && inputs.gcFollowUp && inputs.gcFollowUp.count > 0) {
    const f = inputs.gcFollowUp
    items.push({
      key: 'gc-follow-up',
      severity: f.late ? 'red' : 'amber',
      kicker: 'GC projects',
      title: f.title,
      detail: f.detail,
      figure: String(f.count),
      actionLabel: 'Follow up',
    })
  }

  if (inputs.gcHoldsStopCrewEnabled && (inputs.gcHoldsStopCrew?.rows.length ?? 0) > 0) {
    const rows = inputs.gcHoldsStopCrew!.rows
    const n = rows.length
    items.push({
      key: 'gc-holds-stop-crew',
      severity: 'red',
      kicker: 'GC projects',
      title: gcHoldsStopCrewTitle(rows.map((r) => r.daysLeft)),
      detail: gcHoldsStopCrewDetail(rows[0]!.daysLeft),
      figure: n > 99 ? '99+' : String(n),
      actionLabel: GC_HOLDS_STOP_CREW_ACTION,
    })
  }

  if (inputs.permitSkimEnabled && inputs.permitSkim && inputs.permitSkim.waiting > 0) {
    const words = nudgeWords(inputs.permitSkim.waiting, inputs.permitSkim.oldestDays, inputs.permitSkim.byCity ?? [])
    if (words) {
      items.push({
        key: 'permits-to-skim',
        severity: 'amber',
        kicker: 'Permits',
        title: words.title,
        detail: words.detail,
        figure: String(inputs.permitSkim.waiting),
        actionLabel: 'Skim them',
      })
    }
  }

  if (inputs.lookAlikesEnabled && inputs.lookAlikes && inputs.lookAlikes.count > 0) {
    const words = lookAlikeNudgeWords(inputs.lookAlikes.count, inputs.lookAlikes.byCity ?? [])
    if (words) {
      items.push({
        key: 'permit-look-alikes',
        severity: 'gray',
        kicker: 'Permits',
        title: words.title,
        detail: words.detail,
        figure: String(inputs.lookAlikes.count),
        actionLabel: 'Answer them',
      })
    }
  }

  if (inputs.contractClausesEnabled && inputs.contractClauses && inputs.contractClauses.length > 0) {
    const rows = inputs.contractClauses
    const n = rows.length
    items.push({
      key: 'contract-clauses',
      severity: 'amber',
      kicker: 'Contracts',
      title: n === 1 ? (rows[0]?.title ?? 'A clause change waits on your approval.') : `${n} clause changes wait on your approval`,
      detail: 'The next paper sent carries a change once you approve it. Decline one with a why for the person who made it.',
      figure: String(n),
      actionLabel: 'Review',
    })
  }

  const actions = inputs.legalActions
  if (actions === 'unavailable') {
    items.push({ key: 'legal-actions', severity: 'amber', kicker: 'Legal', title: 'Check legal reminders', figure: '!',
      detail: 'The latest deadlines could not be loaded. Open Actions and refresh.', actionLabel: 'Open actions' })
  } else if (actions && actions.count > 0) {
    items.push({
      key: 'legal-actions', severity: actions.overdue || actions.todayCount ? 'red' : 'amber',
      kicker: 'Legal', title: 'Upcoming legal actions', figure: String(actions.count),
      detail: [actions.overdue + ' overdue', actions.todayCount + ' due today',
        (actions.count - actions.overdue - actions.todayCount) + ' coming up',
        actions.unassigned + ' need an owner'].join(' · '),
      actionLabel: 'Open actions',
    })
  }

  if (inputs.legalFirmActivityEnabled && inputs.legalFirmActivity && inputs.legalFirmActivity.count > 0) {
    const f = inputs.legalFirmActivity
    const parts: string[] = []
    if (f.settlements) parts.push(`${f.settlements} settlement${f.settlements === 1 ? '' : 's'} to sign off`)
    if (f.payments) parts.push(`${f.payments} payment${f.payments === 1 ? '' : 's'} received by counsel ($${Math.round(f.paymentTotal).toLocaleString('en-US')}) to apply to the job`)
    if (f.questions) parts.push(`${f.questions} question${f.questions === 1 ? '' : 's'} to answer`)
    if (f.answers) parts.push(`${f.answers} answer${f.answers === 1 ? '' : 's'} from counsel${f.signoffs ? ` (${f.signoffs} sign-off${f.signoffs === 1 ? '' : 's'} granted)` : ''}`)
    if (f.fees) parts.push(`${f.fees} fee${f.fees === 1 ? '' : 's'} or cost${f.fees === 1 ? '' : 's'} added ($${Math.round(f.feeTotal).toLocaleString('en-US')})`)
    if (f.steps) parts.push(`${f.steps} step${f.steps === 1 ? '' : 's'} recorded`)
    if (f.reads) parts.push(`${f.reads} read${f.reads === 1 ? '' : 's'} of how a case tries`)
    items.push({
      key: 'legal-firm-activity',
      severity: f.settlements || f.payments || f.questions || f.signoffs ? 'amber' : 'blue',
      kicker: 'Legal',
      title: `The law firm has ${f.count} thing${f.count === 1 ? '' : 's'} for you`,
      detail: `${parts.join(' · ')}${f.firstName ? ` — starts with ${f.firstName}` : ''}. Each clears from the desk's Fees & steps tab when you answer, apply or acknowledge it.`,
      figure: String(f.count),
      actionLabel: 'Open the desk',
    })
  }

  if (inputs.legalReviewEnabled && inputs.legalReview && inputs.legalReview.underReview > 0) {
    const r = inputs.legalReview
    const n = r.underReview
    const asked = r.requested.length
      ? `${r.requested.length} asked for your eyes: ${r.requested.slice(0, 2).map((q) => `${q.name} — ${q.by ?? 'the office'}${q.note ? ` “${q.note}”` : ''}`).join(' · ')}${r.requested.length > 2 ? ' · …' : ''}. `
      : ''
    const oldest = r.oldestDays != null && r.oldestDays > 0 ? `Oldest has sat ${r.oldestDays} day${r.oldestDays === 1 ? '' : 's'}. ` : ''
    items.push({
      key: 'legal-review',
      severity: asked || (r.oldestDays ?? 0) > 30 ? 'amber' : 'blue',
      kicker: 'Legal',
      title: `${n} Collections account${n === 1 ? '' : 's'} await${n === 1 ? 's' : ''} your review before an attorney sees ${n === 1 ? 'it' : 'them'}`,
      detail: `${asked}${oldest}Open each on the Legal desk, work the gaps, and mark it attorney-ready — that is the moment it reaches the firm — or write it down.${r.withFirm ? ` ${r.withFirm} already with the firm.` : ''}`,
      figure: String(n),
      actionLabel: 'Review',
    })
  }

  // Robot rounds PR 4 (v2.5734, punch list #142): silence has two meanings and two owners. A robot
  // blocked on a bid's plans is the estimator's, with the door; a fleet with no round for fifteen
  // minutes is the owner's, with the fix in the sentence. Progress itself never lands here.
  if (inputs.robotAnswered && inputs.robotAnswered.count > 0) {
    const a = inputs.robotAnswered
    items.push({ key: 'robot-answered', severity: 'blue', kicker: 'Robots', title: a.title, detail: a.detail, figure: String(a.count), actionLabel: 'Open the Plans panel' })
  }
  if (inputs.robotBlockedEnabled && inputs.robotBlocked && inputs.robotBlocked.count > 0) {
    const w = robotBlockedWords(inputs.robotBlocked)
    items.push({
      key: 'robot-blocked',
      severity: 'amber',
      kicker: 'Robots',
      title: w.title,
      detail: w.detail,
      figure: String(inputs.robotBlocked.count),
      actionLabel: 'Open the needs sheet',
    })
  }
  if (inputs.astraCount) {
    items.push({
      key: 'astra-review', severity: 'amber', kicker: 'Astra',
      title: inputs.astraCount === 1 ? 'A test bid needs you' : 'Test bids need you',
      detail: 'Answer a question, review a count or check an interrupted request.',
      figure: String(inputs.astraCount), actionLabel: 'Open test bid',
    })
  }
  if (inputs.robotFixturesWaitEnabled && inputs.robotFixturesWait && inputs.robotFixturesWait.count > 0) {
    const w = robotFixturesWaitWords(inputs.robotFixturesWait)
    items.push({
      key: 'robot-fixtures-wait',
      severity: 'amber',
      kicker: 'Robots',
      title: w.title,
      detail: w.detail,
      figure: String(inputs.robotFixturesWait.count),
      actionLabel: ROBOT_FIXTURES_WAIT_ACTION,
    })
  }
  if (inputs.robotSilenceEnabled && inputs.robotSilence?.asleep && inputs.robotSilence.lastSeenAt) {
    const w = robotAsleepWords(inputs.robotSilence.lastSeenAt, inputs.nowMs ?? Date.now())
    items.push({
      key: 'robot-asleep',
      severity: 'amber',
      kicker: 'Robots',
      title: w.title,
      detail: w.detail,
      figure: '1',
      actionLabel: 'Open the Console',
      secondary: [
        { key: 'snooze', label: 'Snooze 24h' },
        { key: 'dismiss', label: 'Dismiss until the next round' },
      ],
    })
  }

  if (inputs.robotBacklogEnabled && inputs.robotBacklog && inputs.robotBacklog.bidsWaiting + inputs.robotBacklog.matricesOpen > 0) {
    const b = inputs.robotBacklog
    const parts: string[] = []
    if (b.bidsWaiting > 0) {
      const age = b.oldestRequestMs != null ? ` (oldest asked ${describeBacklogAge(b.oldestRequestMs)} ago)` : ' (nobody asked yet)'
      parts.push(`${b.bidsWaiting} bid${b.bidsWaiting === 1 ? '' : 's'} want${b.bidsWaiting === 1 ? 's' : ''} a shadow${age}`)
    }
    if (b.matricesOpen > 0) {
      const age = b.oldestMatrixMs != null ? ` (oldest ${describeBacklogAge(b.oldestMatrixMs)})` : ''
      parts.push(`${b.matricesOpen} price matri${b.matricesOpen === 1 ? 'x' : 'ces'} queued${age}`)
    }
    const names = [b.firstBid, b.firstMatrix ? `${b.firstMatrix} matrix` : null].filter(Boolean).join(' · ')
    const stuck = b.matricesStuck > 0 ? `${b.matricesStuck === 1 ? 'A matrix has' : `${b.matricesStuck} matrices have`} been working with no heartbeat for over an hour, or sit blocked. ` : b.requestOverdue ? 'A bid request has waited over a week. ' : ''
    // The health rule (2026-11-01): the line says what the rounds do by themselves, and names a press only when a
    // person is needed, so the owner reads a decision and not a count.
    const base = `${parts.join(' · ')}${names ? ` — ${names}.` : '.'}`
    items.push({
      key: 'robot-backlog',
      severity: stuck ? 'amber' : 'blue',
      kicker: 'Robots',
      title: stuck ? 'A robot needs a person' : 'Robots have work waiting',
      detail: stuck ? `${stuck}${base} The Console row says what it needs.` : `${base} The next round takes the top row by itself while the Mac is awake. Nothing to press.`,
      figure: String(b.bidsWaiting + b.matricesOpen),
      actionLabel: 'Open the Console',
      secondary: [
        { key: 'snooze', label: 'Snooze 24h' },
        { key: 'dismiss', label: 'Dismiss until count increases' },
      ],
    })
  }

  if (inputs.testReportsEnabled && inputs.testReportsReady && inputs.testReportsReady.ready + inputs.testReportsReady.incomplete > 0) {
    const t = inputs.testReportsReady
    const total = t.ready + t.incomplete
    const names = t.jobLabels.join(' · ')
    const detail =
      t.ready > 0
        ? `${t.ready === 1 ? 'One is' : `${t.ready} are`} filled in — open, glance at the paper, Send to the GC with the pay link.${t.incomplete > 0 ? ` ${t.incomplete} more still need${t.incomplete === 1 ? 's' : ''} a verdict or findings.` : ''}${names ? ` — ${names}.` : ''}`
        : `${total === 1 ? 'It needs' : 'They need'} a verdict or findings before ${total === 1 ? 'it' : 'they'} can go out.${names ? ` — ${names}.` : ''}`
    items.push({
      key: 'test-reports-ready',
      severity: t.ready > 0 ? 'blue' : 'gray',
      kicker: 'Test reports',
      title: t.ready > 0 ? `${t.ready} test report${t.ready === 1 ? ' is' : 's are'} ready to send` : `${total} test report${total === 1 ? '' : 's'} waiting on a verdict`,
      detail,
      figure: String(total),
      actionLabel: t.first ? `Open ${t.first.jobLabel}` : 'Open',
    })
  }

  return rankNeedsYouItems(visibleNeedsYouItems(items, inputs.role))
}

/**
 * `ui_nav_clicks` target for a Needs You action (v2.2896): `#<key>`, plus
 * `&dest=<n>` when the destination will show a different number than the card
 * (`destinationFigure`). One row per click; the count on it is the one the
 * user is about to see, so card-vs-page drift is measurable after the fact.
 */
export function needsYouClickTarget(item: Pick<NeedsYouItem, 'key' | 'figure' | 'destinationFigure'>): string {
  const dest = item.destinationFigure
  return dest != null && dest !== item.figure ? `#${item.key}&dest=${dest}` : `#${item.key}`
}

/** localStorage key for the per-user Cards/Walk preference. */
export function needsYouModeStorageKey(userId: string): string {
  return `pipetooling_needs_you_mode_${userId}`
}

export type NeedsYouMode = 'cards' | 'walk'

/** The choice saved on this device, or null when the person never made one (v2.3881 — the phone's default reads the difference). */
export function readStoredNeedsYouMode(userId: string | null | undefined): NeedsYouMode | null {
  if (!userId || typeof window === 'undefined') return null
  try {
    const v = localStorage.getItem(needsYouModeStorageKey(userId))
    return v === 'walk' || v === 'cards' ? v : null
  } catch {
    return null
  }
}

export function readNeedsYouMode(userId: string | null | undefined): NeedsYouMode {
  return readStoredNeedsYouMode(userId) ?? 'cards'
}

export function writeNeedsYouMode(userId: string | null | undefined, mode: NeedsYouMode): void {
  if (!userId || typeof window === 'undefined') return
  try {
    localStorage.setItem(needsYouModeStorageKey(userId), mode)
  } catch {
    /* per-device nicety only */
  }
}
