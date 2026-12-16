import type { ownerGatePrompt } from './lienOwnerPrompt'
import { daysBetweenYmd } from './billedExpectedPay'
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import type { LienServeStage } from './lienServeStage'
import { filingDeadlineForMonth, LIEN_SUIT_COUNSEL_LEAD_DAYS, serveDueForFiling, suitDeadlineFor } from './lienDeadlines'

export { LIEN_SUIT_COUNSEL_LEAD_DAYS, suitDeadlineFor }
import { DATED_FROM_CREATION_WORDS } from './lienDesk'
import { DATED_FROM_BILL_WORDS } from './lienBillMonths'
import { lienActFor } from './lienActWords'
import { lienNextActFor, type LienNextAct } from './lienNextAct'
import type { LienAffidavitGateKey } from './lienDeskAffidavits'
import type { LienAffidavitNoticeStanding } from './lienAffidavitNoticeStanding'
import { LAST_DAY_BY_HAND_LATER_HOURS_WORDS, LAST_DAY_SET_BY_HAND_WORDS } from './lienLastWorkDay'
import { workMonthShort } from './forecastWorkMonths'
import { lienApprovalWaitWords, type LienApprover } from './lienApprovalWait'
import { countyWords } from './countyWords'

/**
 * The lien timeline (v2.3761, punch list #37): one job's Chapter 53 path as
 * dated steps, in order, each with the state the desk already knows — and
 * one "next on the path" line. Pure: it reads, it never decides. Counsel's
 * memo (2026-09-22): "Timeline — run it separately on every job."
 *
 * Steps, in order:
 *   last_work  — the month the clock keys on (approved hours, or the job's
 *                creation month when it has none — v2.3747)
 *   notice     — one per work month, § 53.056: 15th of the 3rd month after
 *                (2nd residential); original contractors send none
 *   retainage  — § 53.057: 30 days after our contract on the job ends. Drawn
 *                undated until the contract-end date is recorded (#33 §1)
 *   affidavit  — § 53.052: 15th of the 4th month after the LAST month (3rd
 *                residential)
 *   serve      — § 53.055: a copy to owner and GC within 5 days of filing
 *   hold       — § 53.101: the owner's 10 % reserve runs 30 days past the
 *                original contract's completion. Undated until #33 §3
 *   suit       — § 53.158: a year from the last day the affidavit could file
 *   release    — the release of record once paid; it stops the clock
 *   demand     — our demand letter (v2.3877, punch list #32): not a Chapter 53
 *                step but the one dated paper with a reply owed; placed by its
 *                reply-by date among the others. One per job — the newest sent.
 *
 * Every live step also says whose move it is (`move`, v2.3877): ours, the
 * GC's, the owner's, the county's or counsel's — nothing on a step that is
 * done, missed or blocked. `waitingOn` is the second line beside Next on the
 * path: who we wait on, and for what.
 *
 * What it must not do (owner rulings): re-date a missed month (v2.3681),
 * mark a miss without a person's name (v2.3679), guess a property kind
 * (v2.3670). An unknown kind shows residential dates, the earlier ones, and says so (v2.5031).
 */

export type LienTimelineStepKind = 'last_work' | 'notice' | 'retainage' | 'affidavit' | 'serve' | 'hold' | 'suit' | 'release' | 'demand' | 'courtesy'

/** Whose move a live step is (v2.3877). */
export type LienTimelineMove = 'ours' | 'gc' | 'owner' | 'county' | 'counsel' | 'bank'

/** The word for a move — `us`, `the GC`, `the owner`, `the county`, `the bank`, `counsel`. */
export function lienMoveWords(move: LienTimelineMove): string {
  switch (move) {
    case 'ours':
      return 'us'
    case 'gc':
      return 'the GC'
    case 'owner':
      return 'the owner'
    case 'county':
      return 'the county'
    case 'bank':
      return 'the bank'
    default:
      return 'counsel'
  }
}

export type LienTimelineState = 'done' | 'due' | 'missed' | 'blocked' | 'undated' | 'later'

export interface LienTimelineStep {
  kind: LienTimelineStepKind
  /** Unique within a timeline — `notice:2026-07`. */
  key: string
  /** The statute cite, short — `§ 53.056`. */
  cite: string
  /** The node's name — `§ 53.056 · Jul`. */
  label: string
  /** 'YYYY-MM-DD' the step is dated on; '' when relative or undated. */
  date: string
  /** What prints under the node — `Oct 15`, `Aug 2026`, `+5 days`, `—`. */
  dateWords: string
  state: LienTimelineState
  /** The small line — `22 days · awaiting approval`. */
  words: string
  daysLeft: number | null
  /** The door a dashed step points at, when it has one. */
  door: 'contract_end' | 'contract_completion' | null
  monthKey?: string
  /** The window's first day (v2.3815) — 'YYYY-MM-DD'; '' or absent when the step has none, or waits on another paper. */
  opensOn?: string
  /** The first-day line under the date — `open since Aug 1`, `opens Oct 1`, `opens when the notice is mailed`; '' when none. */
  opensWords?: string
  /** Whose move the step is (v2.3877); null on a step that is done, missed or blocked, and on last work. Set by the builder on every step. */
  move?: LienTimelineMove | null
  /** Several consecutive closed notice months folded into this one node (v2.4111); the months are kept here, whole. */
  fold?: LienTimelineFold
}

/** Consecutive § 53.056 months whose windows closed, drawn as one node (v2.4111): the count, the run, and how many a person has noted. */
export interface LienTimelineFold {
  /** The folded steps, oldest first, exactly as they were built. */
  steps: LienTimelineStep[]
  count: number
  noted: number
  /** Closed and not yet written down — still a move. */
  unnoted: number
  /** Closed where the reader cannot know whether it was noted (the Lien window without desk items). */
  unknown: number
  fromMonthKey: string
  toMonthKey: string
}

/** Who we wait on, and for what — the second line beside Next on the path (v2.3877). */
export interface LienTimelineWaitingOn {
  who: LienTimelineMove
  /** `a reply to the Sep 14 demand letter by Sep 28 · $8,940` */
  words: string
}

/** A sent, unvoided demand letter as the timeline reads it (v2.3877); the adapters fold the row and the open-remaining reader into this. */
export interface LienTimelineDemandLetter {
  /** ISO or 'YYYY-MM-DD'; a letter never sent is not a step. */
  sentAt: string
  /** The named reply-by day; null when the letter carries none (then it never nags). */
  deadlineDate: string | null
  amount: number
  /** What the covered lines still owe — 0 means paid. */
  openRemaining: number
  /** `gc` when the letter went to the GC; anything else reads as the owner. */
  debtorParty: string
  /** When the covered lines were paid, if known. */
  paidAt?: string | null
}

export type LienTimelineNextKind = 'lien_gone' | 'late_notice' | 'release' | 'serve' | 'notice' | 'retainage' | 'affidavit' | 'suit' | 'none'

export interface LienTimelineNext {
  kind: LienTimelineNextKind
  words: string
  /** A second, quieter sentence; '' when none. */
  aside: string
  date: string
  daysLeft: number | null
  tone: 'red' | 'amber' | 'green' | 'quiet'
  /** An affidavit step only (v2.7187, punch list #335, row 2): where the paper stands on the desk, so the window knows which door the step is behind. */
  affidavitState?: LienTimelineAffidavitState
  /** What pressing the band does (v2.7321, `lienNextActFor`): a door the pane maps to its own, or none when the move is not ours. */
  act: LienNextAct
}

export interface LienTimeline {
  steps: LienTimelineStep[]
  next: LienTimelineNext
  /** Residential dates shown on a property of unknown kind (v2.5031) — say so. */
  kindUnknown: boolean
  /** A sub job whose every notice window closed with nothing sent: no affidavit can follow. */
  lienGone: boolean
  /** The suit date (or the affidavit's, unfiled) — the clock's far end, '' when none. */
  suitDate: string
  /**
   * The § 53.052 affidavit's last day to file while nothing is filed (v2.8454, punch list #415): the day the path itself counts to,
   * from the affidavit windows when they list the job, else the last month of work's own filing day. '' once an affidavit
   * is filed, and when no month dates the job. A reader beside the path takes the day from here, so the two cannot part.
   */
  affidavitDay: string
  /** Steps before this index are past; the today marker sits at this boundary. */
  todayIndex: number
  /** The Windows view's second Next sentence (v2.3815): the lien may follow the notice — '' when it does not apply. */
  windowsAside: string
  /** The day the timeline was read for — the Windows view's today line. */
  todayYmd: string
  /** Who we wait on, and for what (v2.3877); null when nothing is owed by anyone. */
  waitingOn: LienTimelineWaitingOn | null
}

export type LienTimelineMonthOutcome = 'open' | 'sent' | 'skipped' | 'missed'

export interface LienTimelineMonth {
  key: string
  deadline: string
  /** The month is a stand-in (no approved hours, no day set by hand): from a bill when `fromBill` (v2.7224), else the job's creation. */
  fromCreation: boolean
  fromBill?: boolean
  outcome: LienTimelineMonthOutcome
  /** 'YYYY-MM-DD' in the company calendar: sent: the send day; skipped: when; missed: when it was noted ('' = nobody has). The adapters read each instant's day. */
  at: string
  /** True when the reader cannot know whether a miss was noted (the Lien window has no desk items) — the words say *window closed* and nothing more. */
  noteUnknown?: boolean
}

/** Where the open months' notice stands on the desk; '' when the reader cannot know. `printed` is a notice in the mail whose certified number is not typed in yet (v2.7077). */
export type LienTimelineNoticeState = '' | 'needs_owner' | 'to_draft' | 'awaiting' | 'ready' | 'printed' | 'held' | 'sent'

/**
 * Where the job's affidavit stands on the desk (v2.7187, punch list #335, row 2); '' when the reader cannot know, which reads
 * *File the affidavit* as it always did. `needs_property` is an affidavit held by a fact the property record, the GC's
 * record or the notice still owes (`missingKeys` says which).
 */
export type LienTimelineAffidavitState = '' | 'needs_property' | 'to_draft' | 'awaiting' | 'ready' | 'held'

export interface LienTimelineInput {
  todayYmd: string
  isSub: boolean
  propertyKind: string
  /** 'YYYY-MM' — the last month worked, or the creation month; '' unknown. */
  lastMonth: string
  lastMonthFromCreation: boolean
  /** The stand-in last month came from a sent, unpaid bill (v2.7224): the node says *dated from the bill*. */
  lastMonthFromBill?: boolean
  /** The last month is the day set by hand (v2.4676) — the node says so. */
  lastMonthByHand?: boolean
  /** 'YYYY-MM-DD': the last approved clock day when it follows the day set by hand (v2.7193, punch list #335, row 1). The hand day still counts; the node says the later hours do not move it. */
  laterHoursDay?: string
  months: ReadonlyArray<LienTimelineMonth>
  /** Where the job's live notice sits on the desk, for the due node's words. */
  ownerPrompt?: ReturnType<typeof ownerGatePrompt>
  noticeState: LienTimelineNoticeState
  holdUntil?: string | null
  /** The § 53.057 clock: null until the job carries the fact (#33 §1). */
  retainage: { contractEndedOn: string | null; deadline: string | null; noticed: boolean } | null
  affidavit: {
    deadline: string
    filedAt: string | null
    recordingNumber: string
    county: string
    servedAt: string | null
    serveDue: string | null
    /** Where a filed lien's copies stand (`lienServeStage.ts`): the band's press reads its name. Absent reads as still to print. */
    serveStage?: LienServeStage | null
    /** Gate labels still failing, short — `legal description`. */
    missingGates: string[]
    /** Where the affidavit stands on the desk (v2.7187, punch list #335, row 2); absent or '' reads *File the affidavit*. */
    state?: LienTimelineAffidavitState
    /** A draft of the paper stands on the desk and is not sent yet (finding 1022): the *to_draft* step reads *Send the affidavit for approval*, and *Draft the affidavit* while nothing is drafted. */
    drafted?: boolean
    /** The gates still closed, by key (`affidavitGates`): the header names the one fact that holds the paper, in the act table's words. */
    missingKeys?: ReadonlyArray<LienAffidavitGateKey>
    /** Where the job's § 53.056 notice stands while the affidavit's notice gate is closed (`lienAffidavitNoticeStanding.ts`); absent, the band's press keeps *Send the notice first ›*. */
    noticeStanding?: LienAffidavitNoticeStanding | null
    /** A held affidavit asks again on this day; null or absent when the hold names none. */
    holdUntil?: string | null
  } | null
  /** The § 53.101 clock: null until the job carries the fact (#33 §3). */
  originalContractCompletedOn: string | null
  /** 'YYYY-MM-DD': the day the county recorded the release (its `filed_at`), or null. Until v2.9195 the day its row was made stood in, and a release that was only saved read released. */
  releasedAt: string | null
  /**
   * 'YYYY-MM-DD': a release is saved and the county has not recorded it (`lienReleaseStanding.ts`): the day its row
   * was made, in the company calendar. The lien stands on the county's record until then, so the suit stop keeps
   * counting and the path's next step is to record the release. Absent or null with no such release.
   */
  releaseSavedAt?: string | null
  /**
   * The saved release is held (finding 1006): money is open on the bills again and the release did not go out with
   * money open on a reason (`releaseHeldShort`, the rule the tab, the run and Payoffs share). The stop, the wait line
   * and the press then say the hold and never *record it at the county*.
   */
  releaseHeld?: boolean
  /**
   * Saved releases on the job's other liens that the bills hold (finding 1013, `releasesHeldOffPath`). The path
   * follows one lien. When that lien has no release and the bills owe, the Release stop counts these, so a held
   * release is said whichever lien the path follows. Absent or 0 with none.
   */
  releasesHeldElsewhere?: number
  paid: boolean
  /**
   * The bills read paid by a check the bank has not cleared (v2.9092): the release waits, so the path does not say
   * to file it. `ymd` is the day the check clears, or null when the bank has named none or is still being asked.
   * Absent or null, a paid job's release is owed now, as before. The Lien window alone hands it in: it is the one
   * reader with the bank's rows.
   */
  releaseWaits?: { ymd: string | null } | null
  /**
   * Nothing is open on the job and it keeps no payment (#477, finding 810): funds are known only from a payment
   * row, so the path does not say to file the release. It says to record the payment. The Lien window alone hands
   * it in: it is the one reader with the job's payments.
   */
  releaseNoPayment?: boolean
  /** The job's demand letters (v2.3877); absent when the caller has not loaded them — the strip then draws no letter. */
  demandLetters?: ReadonlyArray<LienTimelineDemandLetter>
  /** The courtesy notices sent on the job (punch list #231, v2.6269), from the sent notice's record; absent when the caller has not loaded them. */
  courtesy?: ReadonlyArray<LienTimelineCourtesy>
  /** The leader a paper sent for approval waits on (punch list #335, `lienApprovalWait.ts`): the *Waiting on* line names him as the row does. Absent reads *the leader*. */
  approver?: LienApprover | null
}

/** One courtesy notice as the timeline reads it: when it went, how, and the lien's day it named. */
export interface LienTimelineCourtesy {
  /** ISO. */
  at: string
  /** `by email and text` — the channels that went. */
  how: string
  by: string
  /** 'YYYY-MM-DD' the message named; '' when none. */
  lienDay: string
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/**
 * A date never breaks across lines (v2.4633, the owner's ask: *Aug 1 goes to the second line if the 1 does*):
 * the spaces inside `Aug 1`, `Jan 17, 2028` and `Sep 2026` become no-break spaces, so a narrow
 * column wraps before the date, never inside it. The words around the date still wrap.
 */
export function keepDatesWhole(text: string): string {
  return text
    .replace(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2})(, (\d{4}))?\b/g, (_m, mon: string, day: string, _y, year?: string) => `${mon}\u00a0${day}${year ? `,\u00a0${year}` : ''}`)
    .replace(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4})\b/g, '$1\u00a0$2')
}

/** `Oct 15`, or `Oct 15, 2027` when the year is not this one. */
export function lienDateWords(ymd: string, todayYmd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd ?? '')
  if (!m) return ''
  const words = `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}`
  return m[1] === todayYmd.slice(0, 4) ? words : `${words}, ${m[1]}`
}

function ymdAddDays(ymd: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd)
  if (!m) return ''
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days, 12)).toISOString().slice(0, 10)
}

function rollWeekendYmd(ymd: string): string {
  let d = ymd
  for (let i = 0; i < 3; i += 1) {
    const dow = new Date(d + 'T12:00:00Z').getUTCDay()
    if (dow !== 0 && dow !== 6) return d
    d = ymdAddDays(d, 1)
  }
  return d
}

/** A 30-day statutory clock from a date (§ 53.057 after our contract ends, § 53.101 after the original contract completes), weekend-rolled. '' when the date is unknown. */
export function lienThirtyDayClock(fromYmd: string | null | undefined): string {
  const d = (fromYmd ?? '').trim().slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return ''
  return rollWeekendYmd(ymdAddDays(d, 30))
}

/**
 * The first day a work month's § 53.056 notice can go out (v2.3815): the 1st of the next
 * month, once the month's work is done and unpaid. The statute sets only the last day; the
 * first-day reading sits under the rules guide's *Not yet read by counsel* until counsel confirms it.
 */
export function lienNoticeOpensOn(monthKey: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(monthKey ?? '')
  if (!m) return ''
  const y = Number(m[1])
  const mo = Number(m[2])
  return mo === 12 ? `${y + 1}-01-01` : `${y}-${String(mo + 1).padStart(2, '0')}-01`
}

/** `open since Aug 1` once the day has come, `opens Oct 1` before it; '' with no date. */
export function lienOpensWords(opensOn: string, todayYmd: string): string {
  if (!opensOn) return ''
  return opensOn <= todayYmd ? `open since ${lienDateWords(opensOn, todayYmd)}` : `opens ${lienDateWords(opensOn, todayYmd)}`
}

export interface LienWindowSpan {
  opensOn: string
  closesOn: string
  /** Days from the first day to the last. */
  totalDays: number
  /** Days of it already gone — 0 before it opens, totalDays once it has closed. */
  usedDays: number
  /** Days still left — 0 once it has closed. */
  leftDays: number
}

/** A window's length and how much of it is used by today (v2.3815); null without both ends. */
export function lienWindowSpan(opensOn: string, closesOn: string, todayYmd: string): LienWindowSpan | null {
  if (!opensOn || !closesOn || closesOn < opensOn) return null
  const totalDays = daysBetweenYmd(opensOn, closesOn) ?? 0
  const used = daysBetweenYmd(opensOn, todayYmd) ?? 0
  const usedDays = Math.max(0, Math.min(totalDays, used))
  return { opensOn, closesOn, totalDays, usedDays, leftDays: totalDays - usedDays }
}

function days(todayYmd: string, ymd: string): number | null {
  return ymd ? daysBetweenYmd(todayYmd, ymd) : null
}

function daysWords(n: number | null): string {
  if (n == null) return ''
  if (n < 0) return 'past'
  if (n === 0) return 'today'
  if (n === 1) return 'tomorrow'
  return `${n} days`
}

function noticeStateWords(state: LienTimelineNoticeState, holdUntil: string | null | undefined, todayYmd: string): string {
  switch (state) {
    case 'needs_owner':
      return 'owner of record missing'
    case 'to_draft':
      return 'to draft'
    case 'awaiting':
      return 'awaiting approval'
    case 'ready':
      return 'approved to print'
    case 'printed':
      // The desk's name for the step, as *approved to print* is for the one before it (v2.7522; *in the mail · tracking owed* until then).
      return 'approved to mail'
    case 'held':
      return holdUntil ? `held · re-asks ${lienDateWords(holdUntil, todayYmd)}` : 'held'
    default:
      return ''
  }
}

function noticeVerb(state: LienTimelineNoticeState): string {
  switch (state) {
    case 'needs_owner':
      return 'Find the owner, then send'
    case 'awaiting':
      return 'Approve'
    case 'ready':
      return 'Print and mail'
    case 'printed':
      return 'Enter mail numbers for'
    case 'held':
      return 'Held —'
    default:
      return 'Draft'
  }
}

/** An affidavit's place on the desk, for its step on the strip; '' when the step's days say everything. */
function affidavitStateWords(state: LienTimelineAffidavitState, holdUntil: string | null | undefined, todayYmd: string, drafted = false): string {
  switch (state) {
    case 'to_draft':
      return drafted ? 'to send for approval' : 'to draft'
    case 'awaiting':
      return 'awaiting approval'
    case 'ready':
      return 'ready to file'
    case 'held':
      return holdUntil ? `held · re-asks ${lienDateWords(holdUntil, todayYmd)}` : 'held'
    default:
      return ''
  }
}

/**
 * Next on the path for an affidavit that is the next paper (v2.7187, punch list #335, row 2). The header read *File the
 * affidavit* at every step, over a billed row that read *Draft the affidavit*, *Approve the affidavit* or the fact
 * that holds it. Each step opens on the words the act table gives the row (`lienActFor`), so the two cannot part.
 * One step parts on purpose since v2.9505 (finding 1022): a draft that stands reads *Send the affidavit for approval*,
 * the desk's own press, while the row's act stays *Draft the affidavit* until the act table learns of the draft.
 * `dated` is false when no lien can attach and there is no day to race.
 */
function affidavitNextWords(a: NonNullable<LienTimelineInput['affidavit']> | null, count: string, lastDayWords: string, todayYmd: string, prompt: LienTimelineInput['ownerPrompt']): { words: string; dated: boolean } {
  const state = a?.state ?? ''
  const missingTail = a?.missingGates.length ? ` · ${a.missingGates.join(', ')} missing` : ''
  switch (state) {
    case 'to_draft':
      // Finding 1022: a draft that stands is past *Draft*. Its next press is the desk's own, *Send for approval*.
      return { words: `${a?.drafted ? 'Send the affidavit for approval' : 'Draft the affidavit'} — ${count}.`, dated: true }
    case 'awaiting':
      return { words: `Approve the affidavit — ${count}.`, dated: true }
    case 'held':
      return { words: `Held — the affidavit ${a?.holdUntil ? `re-asks ${lienDateWords(a.holdUntil, todayYmd)}` : 'waits on its hold'}; file by ${lastDayWords}.`, dated: true }
    case 'needs_property': {
      const keys = a?.missingKeys ?? []
      const act = lienActFor({ paper: 'affidavit', action: 'fix_property', missing: keys, noticeStanding: a?.noticeStanding ?? null })
      if (!act) break
      // No lien attaches to public property: the fact, and who to ask.
      if (!act.dated) return { words: `${act.words} — ${act.under.charAt(0).toLowerCase()}${act.under.slice(1)}.`, dated: false }
      // A homestead is the attorney's call, so the sentence does not promise a filing after it.
      if (keys.includes('homestead')) return { words: `${act.words} — ${count}.`, dated: true }
      // One fact is named by the act; several are listed after the days, as the strip lists them.
      const one = keys.length === 1
      const action = one && keys[0] === 'owner' && prompt ? prompt.action : act.words
      return { words: `${action}, then file the affidavit — ${count}${one ? '' : missingTail}.`, dated: true }
    }
    default:
      break
  }
  return { words: `File the affidavit — ${count}${missingTail}.`, dated: true }
}

function monthsPhrase(keys: ReadonlyArray<string>): string {
  return keys.map(workMonthShort).join(' + ')
}

/**
 * The LAST WORK stop stands in for a day no one has said (v2.7684): its month came from a bill or from the job's
 * creation. The strip's press under the stop reads *set the day ›* there, and *change ›* over hours or a hand day
 * (`lienLastWorkDoorWords` in `lienLastWorkDoor.ts`).
 */
export function lienLastWorkStepIsStandIn(step: Pick<LienTimelineStep, 'kind' | 'words'>): boolean {
  return step.kind === 'last_work' && (step.words === DATED_FROM_BILL_WORDS || step.words === DATED_FROM_CREATION_WORDS)
}

export function buildLienTimeline(input: LienTimelineInput): LienTimeline {
  const { todayYmd } = input
  const kindUnknown = !(input.propertyKind ?? '').trim()
  const steps: LienTimelineStep[] = []

  // 1 · last work
  if (input.lastMonth) {
    steps.push({
      kind: 'last_work',
      key: 'last_work',
      cite: '',
      label: 'Last work',
      date: `${input.lastMonth}-01`,
      dateWords: `${workMonthShort(input.lastMonth)} ${input.lastMonth.slice(0, 4)}`,
      state: 'done',
      words: input.lastMonthFromCreation ? (input.lastMonthFromBill ? DATED_FROM_BILL_WORDS : DATED_FROM_CREATION_WORDS) : input.lastMonthByHand ? (input.laterHoursDay ? LAST_DAY_BY_HAND_LATER_HOURS_WORDS : LAST_DAY_SET_BY_HAND_WORDS) : 'clock hours',
      daysLeft: null,
      door: null,
    })
  }

  // 2 · one notice per month (sub jobs only). An original contractor sends none, so its months are no
  // steps and no next step either (v2.6102, punch list #213): the window adapter folds a direct job's
  // approved sessions into months all the same, and reading them here put *Draft the <month> notice*
  // above a § 53.056 row that read *not required*.
  const months = input.isSub ? [...input.months].sort((a, b) => a.key.localeCompare(b.key)) : []
  const openMonths = months.filter((m) => m.outcome === 'open' && m.deadline >= todayYmd)
  const unnotedMisses = months.filter((m) => m.outcome === 'missed' && !m.at && !m.noteUnknown)
  const anySent = months.some((m) => m.outcome === 'sent')
  const earliestOpen = openMonths[0] ?? null
  if (input.isSub) {
    for (const m of months) {
      const label = `§ 53.056 · ${workMonthShort(m.key)}`
      const base = { kind: 'notice' as const, key: `notice:${m.key}`, cite: '§ 53.056', label, monthKey: m.key, door: null, date: m.deadline, dateWords: lienDateWords(m.deadline, todayYmd), opensOn: lienNoticeOpensOn(m.key), opensWords: '' }
      const creation = m.fromCreation ? (m.fromBill ? ' · dated from the bill' : ' · dated from creation') : ''
      if (m.outcome === 'sent') {
        steps.push({ ...base, state: 'done', words: (m.at ? `sent ${lienDateWords(m.at.slice(0, 10), todayYmd)}` : 'sent') + creation, daysLeft: null, dateWords: m.at ? lienDateWords(m.at.slice(0, 10), todayYmd) : base.dateWords })
      } else if (m.outcome === 'skipped') {
        steps.push({ ...base, state: 'missed', words: 'skipped on purpose' + creation, daysLeft: null })
      } else if (m.outcome === 'missed' || m.deadline < todayYmd) {
        steps.push({ ...base, state: 'missed', words: (m.noteUnknown ? 'window closed' : `window closed · ${m.at ? 'noted' : 'not noted'}`) + creation, daysLeft: days(todayYmd, m.deadline) })
      } else {
        const left = days(todayYmd, m.deadline)
        const stateWords = m === earliestOpen ? (input.noticeState === 'needs_owner' && input.ownerPrompt ? input.ownerPrompt.gap + ' missing' : noticeStateWords(input.noticeState, input.holdUntil, todayYmd)) : openMonths.length > 1 ? 'on the same notice' : ''
        steps.push({ ...base, state: 'due', words: [daysWords(left), stateWords].filter(Boolean).join(' · ') + creation, daysLeft: left, opensWords: lienOpensWords(base.opensOn, todayYmd) })
      }
    }
    if (months.length === 0) {
      steps.push({ kind: 'notice', key: 'notice', cite: '§ 53.056', label: '§ 53.056 notice', date: '', dateWords: '—', state: 'undated', words: 'no work month yet', daysLeft: null, door: null })
    }
  } else {
    steps.push({ kind: 'notice', key: 'notice', cite: '§ 53.056', label: '§ 53.056 notice', date: '', dateWords: 'none', state: 'done', words: 'not required · contracted with the owner', daysLeft: null, door: null })
  }

  // 3 · affidavit facts, needed by the lien-gone call and the retainage/hold choice
  const filingDeadline = input.affidavit?.deadline || (input.lastMonth ? filingDeadlineForMonth(`${input.lastMonth}-01`, input.propertyKind) : '')
  const filedAt = input.affidavit?.filedAt ? input.affidavit.filedAt.slice(0, 10) : '' // tz-ok: job_lien_filings.filed_at is a date column

  // Every notice window closed with nothing sent. While the affidavit's OWN window is still open, a
  // LATE § 53.056 notice can still go out and the affidavit follow it — the owner's reading of
  // 2026-10-06 (v2.4708; counsel's 2026-09-22 memo, answer 6, read a closed month as information
  // only — that question is back with counsel). Once the affidavit window closes too, the lien is gone.
  const noNoticeAllClosed = input.isSub && months.length > 0 && openMonths.length === 0 && !anySent && !filedAt
  const lateNoticeOpen = noNoticeAllClosed && Boolean(filingDeadline) && filingDeadline >= todayYmd
  const lienGone = noNoticeAllClosed && !lateNoticeOpen
  const releasedAt = input.releasedAt ? input.releasedAt.slice(0, 10) : '' // tz-ok: a release filing's filed_at (date) or a day already on Chicago's calendar
  const releaseSavedAt = !releasedAt && input.releaseSavedAt ? input.releaseSavedAt.slice(0, 10) : '' // tz-ok: a day already on Chicago's calendar
  const releaseHeld = Boolean(releaseSavedAt && input.releaseHeld)
  // A held release on another lien (finding 1013): read only where this lien has no release of its own and the bills owe.
  const releasesHeldElsewhere = !releasedAt && !releaseSavedAt && !input.paid ? Math.max(0, Math.floor(input.releasesHeldElsewhere ?? 0)) : 0

  // 4 · § 53.057 retainage — before the affidavit; drawn undated until the contract-end date exists
  if (!filedAt) {
    const r = input.retainage
    if (r?.contractEndedOn && r.deadline) {
      const left = days(todayYmd, r.deadline)
      const state: LienTimelineState = r.noticed ? 'done' : left != null && left < 0 ? 'missed' : 'due'
      steps.push({ kind: 'retainage', key: 'retainage', cite: '§ 53.057', label: '§ 53.057 retainage', date: r.deadline, dateWords: lienDateWords(r.deadline, todayYmd), state, words: r.noticed ? 'sent' : state === 'missed' ? 'window closed' : `${daysWords(left)} · contract ended ${lienDateWords(r.contractEndedOn, todayYmd)}`, daysLeft: left, door: null, opensOn: r.contractEndedOn.slice(0, 10), opensWords: state === 'due' ? lienOpensWords(r.contractEndedOn.slice(0, 10), todayYmd) : '' })
    } else {
      steps.push({ kind: 'retainage', key: 'retainage', cite: '§ 53.057', label: '§ 53.057 retainage', date: '', dateWords: '—', state: 'undated', words: '30 days after our contract ends', daysLeft: null, door: 'contract_end' })
    }
  }

  // 5 · § 53.052 affidavit
  {
    const left = days(todayYmd, filingDeadline)
    const missing = input.affidavit?.missingGates ?? []
    let state: LienTimelineState
    let words: string
    let dateWords = lienDateWords(filingDeadline, todayYmd)
    let opensOn = ''
    let opensWords = ''
    if (filedAt) {
      state = 'done'
      dateWords = `filed ${lienDateWords(filedAt, todayYmd)}`
      words = [input.affidavit?.recordingNumber ? `#${input.affidavit.recordingNumber}` : '', countyWords(input.affidavit?.county)].filter(Boolean).join(' · ') || 'on record'
    } else if (lienGone) {
      state = 'blocked'
      words = 'blocked · no notice on record'
    } else if (!filingDeadline) {
      state = 'undated'
      dateWords = '—'
      words = 'no work month yet'
    } else if (left != null && left < 0) {
      state = 'missed'
      words = 'window closed with nothing filed'
    } else {
      state = openMonths.length ? 'later' : 'due'
      words = [daysWords(left), affidavitStateWords(input.affidavit?.state ?? '', input.affidavit?.holdUntil, todayYmd, input.affidavit?.drafted === true), missing.length ? `${missing.join(', ')} missing` : ''].filter(Boolean).join(' · ')
      // The first day (v2.3815): a sub's lien follows its notice; an original contractor's the month after the work.
      if (lateNoticeOpen) {
        words = [daysWords(left), 'send the late notice first', missing.length ? `${missing.join(', ')} missing` : ''].filter(Boolean).join(' · ')
        opensWords = 'opens when the late notice is mailed'
      } else if (input.isSub) {
        const sentOn = months.filter((m) => m.outcome === 'sent' && m.at).map((m) => m.at.slice(0, 10)).sort()[0] ?? ''
        opensOn = sentOn
        opensWords = sentOn ? lienOpensWords(sentOn, todayYmd) : anySent ? 'open · the notice is out' : 'opens when the notice is mailed'
      } else if (input.lastMonth) {
        opensOn = lienNoticeOpensOn(input.lastMonth)
        opensWords = lienOpensWords(opensOn, todayYmd)
      }
    }
    steps.push({ kind: 'affidavit', key: 'affidavit', cite: '§ 53.052', label: '§ 53.052 affidavit', date: filingDeadline, dateWords, state, words, daysLeft: left, door: null, opensOn, opensWords })
  }

  // 6 · § 53.055 serve
  {
    if (filedAt) {
      const servedAt = input.affidavit?.servedAt ? input.affidavit.servedAt.slice(0, 10) : '' // tz-ok: job_lien_filings.served_at is a date column
      const due = input.affidavit?.serveDue || serveDueForFiling(filedAt)
      if (servedAt) {
        const took = daysBetweenYmd(filedAt, servedAt)
        steps.push({ kind: 'serve', key: 'serve', cite: '§ 53.055', label: '§ 53.055 serve', date: servedAt, dateWords: `served ${lienDateWords(servedAt, todayYmd)}`, state: 'done', words: took == null ? '' : took === 0 ? 'same day' : `${took} ${took === 1 ? 'day' : 'days'}`, daysLeft: null, door: null })
      } else {
        const left = days(todayYmd, due)
        steps.push({ kind: 'serve', key: 'serve', cite: '§ 53.055', label: '§ 53.055 serve', date: due, dateWords: lienDateWords(due, todayYmd), state: left != null && left < 0 ? 'missed' : 'due', words: left != null && left < 0 ? 'overdue · serve it now' : `${daysWords(left)} · copy to owner and GC`, daysLeft: left, door: null })
      }
    } else if (lienGone) {
      steps.push({ kind: 'serve', key: 'serve', cite: '§ 53.055', label: '§ 53.055 serve', date: '', dateWords: '—', state: 'blocked', words: '', daysLeft: null, door: null })
    } else {
      steps.push({ kind: 'serve', key: 'serve', cite: '§ 53.055', label: '§ 53.055 serve', date: '', dateWords: '+5 days', state: 'later', words: 'after filing', daysLeft: null, door: null })
    }
  }

  // 7 · § 53.101 hold — after filing; undated until the original contract's completion is recorded
  if (filedAt) {
    const c = input.originalContractCompletedOn
    if (c) {
      const ends = lienThirtyDayClock(c)
      const left = days(todayYmd, ends)
      steps.push({ kind: 'hold', key: 'hold', cite: '§ 53.101', label: '§ 53.101 hold ends', date: ends, dateWords: lienDateWords(ends, todayYmd), state: left != null && left < 0 ? 'done' : 'later', words: left != null && left < 0 ? 'the owner’s 10 % was due to be held until then' : `${daysWords(left)} · the owner holds 10 %`, daysLeft: left, door: null })
    } else {
      steps.push({ kind: 'hold', key: 'hold', cite: '§ 53.101', label: '§ 53.101 hold ends', date: '', dateWords: '—', state: 'undated', words: '30 days after the original contract completes', daysLeft: null, door: 'contract_completion' })
    }
  }

  // 8 · § 53.158 suit
  const suitDate = filingDeadline ? suitDeadlineFor(filingDeadline) : ''
  {
    const left = days(todayYmd, suitDate)
    if (releasedAt) {
      steps.push({ kind: 'suit', key: 'suit', cite: '§ 53.158', label: '§ 53.158 suit', date: suitDate, dateWords: lienDateWords(suitDate, todayYmd), state: 'done', words: 'not needed · released', daysLeft: null, door: null })
    } else if (lienGone || !suitDate) {
      steps.push({ kind: 'suit', key: 'suit', cite: '§ 53.158', label: '§ 53.158 suit', date: '', dateWords: '—', state: lienGone ? 'blocked' : 'undated', words: '', daysLeft: null, door: null })
    } else if (filedAt) {
      const counselBy = ymdAddDays(suitDate, -LIEN_SUIT_COUNSEL_LEAD_DAYS)
      const state: LienTimelineState = left != null && left < 0 ? 'missed' : left != null && left <= LIEN_SUIT_COUNSEL_LEAD_DAYS ? 'due' : 'later'
      steps.push({ kind: 'suit', key: 'suit', cite: '§ 53.158', label: '§ 53.158 suit', date: suitDate, dateWords: lienDateWords(suitDate, todayYmd), state, words: state === 'missed' ? 'the year ran out' : state === 'due' ? `${daysWords(left)} · counsel now` : `${daysWords(left)} · counsel by ${lienDateWords(counselBy, todayYmd)}`, daysLeft: left, door: null })
    } else {
      steps.push({ kind: 'suit', key: 'suit', cite: '§ 53.158', label: '§ 53.158 suit', date: suitDate, dateWords: lienDateWords(suitDate, todayYmd), state: 'later', words: 'or a release when paid', daysLeft: left, door: null })
    }
  }

  // 9 · release — only once something is on record
  if (filedAt) {
    if (releasedAt) {
      steps.push({ kind: 'release', key: 'release', cite: '', label: 'Release', date: releasedAt, dateWords: `released ${lienDateWords(releasedAt, todayYmd)}`, state: 'done', words: 'the clock stopped', daysLeft: null, door: null })
    } else if (releaseHeld) {
      // Saved and held (finding 1006): the bills owe again, so the paper is not signed or recorded until a payment holds.
      steps.push({ kind: 'release', key: 'release', cite: '', label: 'Release', date: '', dateWords: 'when the payment is recorded', state: 'later', words: `saved ${lienDateWords(releaseSavedAt, todayYmd)} · held`, daysLeft: null, door: null })
    } else if (releaseSavedAt) {
      // Saved is not released (finding 809): the paper is made, and the county's day is still owed.
      steps.push({ kind: 'release', key: 'release', cite: '', label: 'Release', date: '', dateWords: 'now', state: 'due', words: `saved ${lienDateWords(releaseSavedAt, todayYmd)} · record it at the county`, daysLeft: 0, door: null })
    } else if (input.paid && input.releaseNoPayment) {
      // Nothing open and no payment on the job (finding 810): the release waits for a payment row.
      steps.push({ kind: 'release', key: 'release', cite: '', label: 'Release', date: '', dateWords: 'when a payment is recorded', state: 'later', words: 'no payment recorded', daysLeft: null, door: null })
    } else if (input.paid && input.releaseWaits) {
      // Paid by a check that can still come back: the stop reads the day it clears, and is nobody's to file yet.
      const clears = input.releaseWaits.ymd ?? ''
      steps.push({ kind: 'release', key: 'release', cite: '', label: 'Release', date: clears, dateWords: clears ? lienDateWords(clears, todayYmd) : 'when the check clears', state: 'later', words: 'paid · waits for the check to clear', daysLeft: clears ? days(todayYmd, clears) : null, door: null })
    } else if (input.paid) {
      steps.push({ kind: 'release', key: 'release', cite: '', label: 'Release', date: '', dateWords: 'now', state: 'due', words: 'paid · file the release of record', daysLeft: 0, door: null })
    } else if (releasesHeldElsewhere > 0) {
      // This lien has no release, and another lien's saved release is held (finding 1013): the stop says so, as ours.
      steps.push({ kind: 'release', key: 'release', cite: '', label: 'Release', date: '', dateWords: 'when the payment is recorded', state: 'later', words: `${releasesHeldElsewhere} saved on ${releasesHeldElsewhere === 1 ? 'another lien' : 'other liens'} · held`, daysLeft: null, door: null })
    } else {
      steps.push({ kind: 'release', key: 'release', cite: '', label: 'Release', date: '', dateWords: 'when paid', state: 'later', words: 'release of record', daysLeft: null, door: null })
    }
  }

  // 10 · the demand letter (v2.3877): the newest sent letter, placed by its date among the others.
  // 11 · the courtesy notice (punch list #231): the newest one sent, placed the same way — our paper, not a Chapter 53 step.
  const placeOurPaper = (paper: LienTimelineStep) => {
    // Before the first live step dated after it (a sent notice is dated on its deadline, so finished
    // steps never push the paper back); else right after the finished ones.
    const finished = (s: LienTimelineStep) => s.state === 'done' || s.state === 'missed' || s.state === 'blocked'
    const at = steps.findIndex((s) => !finished(s) && s.date && s.date > paper.date)
    if (at === -1) {
      let after = 0
      steps.forEach((s, i) => { if (finished(s)) after = i + 1 })
      steps.splice(after, 0, paper)
    } else {
      steps.splice(at, 0, paper)
    }
  }
  const demand = demandStep(input.demandLetters, todayYmd)
  if (demand) placeOurPaper(demand)
  const courtesy = courtesyStep(input.courtesy, todayYmd)
  if (courtesy) placeOurPaper(courtesy)

  // Whose move each live step is (v2.3877).
  const paidBy: LienTimelineMove = input.isSub ? 'gc' : 'owner'
  for (const s of steps) s.move = s.kind === 'release' && (releaseSavedAt || releasesHeldElsewhere > 0) ? 'ours' : s.kind === 'release' && s.state === 'later' && input.paid && input.releaseWaits ? 'bank' : moveFor(s, input.paid, paidBy)

  // Fold consecutive closed months into one node (v2.4111) — the strip draws `folded`; next and waitingOn read the unfolded steps.
  const folded = foldClosedNoticeSteps(steps)

  // The today marker: after the leading run of dated, past steps.
  let todayIndex = 0
  for (const s of folded) {
    if (s.date && s.date < todayYmd) todayIndex += 1
    else break
  }

  // Next on the path.
  let next: Omit<LienTimelineNext, 'act'>
  const openKeys = openMonths.map((m) => m.key)
  if (releasedAt) {
    next = { kind: 'none', words: `Released ${lienDateWords(releasedAt, todayYmd)} — the clock stopped.`, aside: '', date: releasedAt, daysLeft: null, tone: 'green' }
  } else if (lienGone) {
    next = { kind: 'lien_gone', words: 'Lien: gone. Money: still owed — chase it in Collections.', aside: unnotedMisses.length ? 'Write the closed window down with your name so the Dashboard stops naming it.' : '', date: '', daysLeft: null, tone: 'red' }
  } else if (lateNoticeOpen) {
    const a = steps.find((x) => x.kind === 'affidavit')!
    const closedKeys = months.filter((m) => m.outcome !== 'sent' && m.outcome !== 'skipped').map((m) => m.key)
    next = {
      kind: 'late_notice',
      words: `Send the ${monthsPhrase(closedKeys)} notice late, then file the affidavit — ${daysWords(a.daysLeft)}.`,
      aside: `The notice window closed; the affidavit can still be filed by ${a.dateWords}.`,
      date: a.date,
      daysLeft: a.daysLeft,
      tone: (a.daysLeft ?? 99) <= 7 ? 'red' : (a.daysLeft ?? 99) <= 14 ? 'amber' : 'quiet',
    }
  } else if (filedAt && releaseSavedAt) {
    // Payoffs' own sentence for a release that is made and not recorded (`lienPayoff.ts`), so the path and the row agree.
    const made = `The release was made ${lienDateWords(releaseSavedAt, todayYmd)}.`
    next = releaseHeld
      ? { kind: 'release', words: `${made} It is held. Do not sign it or record it yet.`, aside: 'Money is open on this job’s bills again. Record the payment first.', date: '', daysLeft: null, tone: 'amber' }
      : input.paid
      ? { kind: 'release', words: `${made} Sign it before a notary. Then record it at the county.`, aside: 'The lien stands on the county’s record until the release is recorded there.', date: '', daysLeft: 0, tone: 'green' }
      : { kind: 'release', words: `${made} The bills show money still open.`, aside: 'Read Payoffs before the release is recorded at the county.', date: '', daysLeft: 0, tone: 'amber' }
  } else if (filedAt && input.paid && input.releaseNoPayment && !input.affidavit?.servedAt) {
    // The copies have a day on them and the payment has none, so the copies come first (card #479's question of run
    // 24). Once they are served the line asks for the payment, below.
    const s = steps.find((x) => x.kind === 'serve')!
    next = { kind: 'serve', words: `Serve the filed affidavit — ${s.state === 'missed' ? 'overdue' : `by ${s.dateWords}`}.`, aside: 'A copy to the owner and the GC within five days of filing (§ 53.055). No payment is recorded on this job, so the release waits on one.', date: s.date, daysLeft: s.daysLeft, tone: s.state === 'missed' || (s.daysLeft ?? 9) <= 2 ? 'red' : 'amber' }
  } else if (filedAt && input.paid && input.releaseNoPayment) {
    // The tab's own sentence (`releaseMoneyGate`), so the head and the tab agree.
    next = { kind: 'release', words: 'No payment is recorded on this job. Record the payment first.', aside: 'A release rests on a payment the job keeps. The office can release it sooner on the Release of record tab.', date: '', daysLeft: null, tone: 'amber' }
  } else if (filedAt && input.paid && input.releaseWaits) {
    const clears = input.releaseWaits.ymd ?? ''
    next = { kind: 'release', words: clears ? `Paid. The release waits for the check to clear ${lienDateWords(clears, todayYmd)}.` : 'Paid. The release waits for the check to clear.', aside: 'A check can still come back until the bank clears it. A leader, a controller or a dev can release it sooner.', date: clears, daysLeft: clears ? days(todayYmd, clears) : null, tone: 'amber' }
  } else if (filedAt && input.paid) {
    next = { kind: 'release', words: 'Paid — file the release of record.', aside: 'The owner is waiting for the paper; promise it the day funds clear.', date: '', daysLeft: 0, tone: 'green' }
  } else if (filedAt && steps.find((x) => x.kind === 'suit')?.state === 'missed') {
    // The suit day is past (finding 1008): the path leads with the lapse, served or not, as the Board's closed end
    // does. It read *Serve the filed affidavit — overdue* on a lien a year past its copies.
    next = suitRanNext(suitDate, steps.find((x) => x.kind === 'suit')!.daysLeft, !input.affidavit?.servedAt)
  } else if (filedAt && !input.affidavit?.servedAt) {
    const s = steps.find((x) => x.kind === 'serve')!
    next = { kind: 'serve', words: `Serve the filed affidavit — ${s.state === 'missed' ? 'overdue' : `by ${s.dateWords}`}.`, aside: 'A copy to the owner and the GC within five days of filing (§ 53.055).', date: s.date, daysLeft: s.daysLeft, tone: s.state === 'missed' || (s.daysLeft ?? 9) <= 2 ? 'red' : 'amber' }
  } else if (earliestOpen && !input.noticeState && lienNoticeOpensOn(earliestOpen.key) > todayYmd) {
    // The month is still running (finding 1011): its notice opens on the 1st of the next month, and the desk lists
    // the job from that day. The path read *Draft the Dec notice* with a press to a list that had no row for it.
    // A retainage notice that is due leads instead, since its list holds the job now.
    const opens = `The ${monthsPhrase(openKeys)} notice opens ${lienDateWords(lienNoticeOpensOn(earliestOpen.key), todayYmd)}.`
    const r = steps.find((x) => x.kind === 'retainage' && x.state === 'due')
    next = r
      ? { kind: 'retainage', words: `Send the § 53.057 retainage notice — ${daysWords(r.daysLeft)}.`, aside: opens, date: r.date, daysLeft: r.daysLeft, tone: (r.daysLeft ?? 99) <= 7 ? 'red' : 'amber' }
      : { kind: 'none', words: 'Nothing due yet.', aside: `${opens} Mail it by ${lienDateWords(earliestOpen.deadline, todayYmd)}.`, date: earliestOpen.deadline, daysLeft: days(todayYmd, earliestOpen.deadline), tone: 'quiet' }
  } else if (earliestOpen) {
    const left = days(todayYmd, earliestOpen.deadline)
    const verb = input.noticeState === 'needs_owner' && input.ownerPrompt ? input.ownerPrompt.action + ', then send' : noticeVerb(input.noticeState)
    const held = input.noticeState === 'held'
    next = {
      kind: 'notice',
      words: held ? `Held — the ${monthsPhrase(openKeys)} notice re-asks ${input.holdUntil ? lienDateWords(input.holdUntil, todayYmd) : 'before the window closes'}; mail by ${lienDateWords(earliestOpen.deadline, todayYmd)}.` : `${verb} the ${monthsPhrase(openKeys)} notice — ${daysWords(left)}.`,
      aside: unnotedMisses.length ? `${monthsPhrase(unnotedMisses.map((m) => m.key))}’s lien is gone; its dollars ride on this notice’s letter, not its form.` : '',
      date: earliestOpen.deadline,
      daysLeft: left,
      tone: left != null && left <= 7 ? 'red' : left != null && left <= 14 ? 'amber' : 'quiet',
    }
  } else {
    const r = steps.find((x) => x.kind === 'retainage' && x.state === 'due')
    const a = steps.find((x) => x.kind === 'affidavit')!
    if (r) {
      next = { kind: 'retainage', words: `Send the § 53.057 retainage notice — ${daysWords(r.daysLeft)}.`, aside: '', date: r.date, daysLeft: r.daysLeft, tone: (r.daysLeft ?? 99) <= 7 ? 'red' : 'amber' }
    } else if (!filedAt && a.state === 'due') {
      // The step the desk has the paper on (v2.7187, punch list #335, row 2); with no word from the desk it reads *File the affidavit*.
      const said = affidavitNextWords(input.affidavit, daysWords(a.daysLeft), a.dateWords, todayYmd, input.ownerPrompt)
      const affidavitState = input.affidavit?.state ?? ''
      next = said.dated
        ? { kind: 'affidavit', words: said.words, aside: '', date: a.date, daysLeft: a.daysLeft, tone: (a.daysLeft ?? 99) <= 7 ? 'red' : (a.daysLeft ?? 99) <= 14 ? 'amber' : 'quiet', affidavitState }
        : { kind: 'affidavit', words: said.words, aside: '', date: '', daysLeft: null, tone: 'amber', affidavitState }
    } else if (!filedAt && a.state === 'missed') {
      next = { kind: 'lien_gone', words: 'The affidavit window closed with nothing filed — the lien is gone; the money is still owed.', aside: 'The Legal desk, or Collections.', date: a.date, daysLeft: a.daysLeft, tone: 'red' }
    } else if (filedAt) {
      const s = steps.find((x) => x.kind === 'suit')!
      const counselBy = suitDate ? ymdAddDays(suitDate, -LIEN_SUIT_COUNSEL_LEAD_DAYS) : ''
      next = s.state === 'missed'
        ? suitRanNext(suitDate, s.daysLeft, false)
        : { kind: 'suit', words: `Nothing due. Paid → file the release. Unpaid by ${lienDateWords(counselBy, todayYmd)} → counsel on the suit.`, aside: `The lien lapses ${lienDateWords(suitDate, todayYmd)} (§ 53.158).`, date: suitDate, daysLeft: s.daysLeft, tone: s.state === 'due' ? 'amber' : 'quiet' }
    } else {
      next = { kind: 'none', words: 'Nothing due yet.', aside: a.date ? `The affidavit window opens later; file by ${a.dateWords}.` : '', date: a.date, daysLeft: a.daysLeft, tone: 'quiet' }
    }
  }

  // The Windows view's second sentence (v2.3815): once the notice is out, the lien may follow it.
  const aff = steps.find((x) => x.kind === 'affidavit')
  const windowsAside = (next.kind === 'notice' || next.kind === 'late_notice') && input.isSub && aff && aff.state !== 'done' && aff.state !== 'missed' && aff.date
    ? `Once it is mailed, the lien can be filed any day until ${aff.dateWords}. Filing it is the leader’s call.`
    : ''

  const waitingOn = waitingOnFor(steps, next, input, paidBy, todayYmd)
  // The band's press (v2.7321): decided from the same facts as the words, so the two cannot part.
  const baseAct = lienNextActFor({ next, waitingOn, noticeState: input.noticeState, missingKeys: input.affidavit?.missingKeys ?? [], noticeStanding: input.affidavit?.noticeStanding ?? null, serveStage: input.affidavit?.serveStage ?? null, paid: input.paid, releaseSaved: Boolean(releaseSavedAt), releaseHeld, releaseNoPayment: Boolean(input.paid && input.releaseNoPayment && !releaseSavedAt) })

  const act = baseAct.kind === 'gate:owner' && input.ownerPrompt ? { ...baseAct, label: input.ownerPrompt.action + ' ›' } : baseAct
  return { steps: folded, next: { ...next, act }, kindUnknown, lienGone, suitDate, affidavitDay: filedAt ? '' : filingDeadline, todayIndex, windowsAside, todayYmd, waitingOn }
}

function moneyWords(n: number): string {
  return `$${Math.round(Number(n) || 0).toLocaleString('en-US')}`
}

/** The newest sent letter as one step, or null when the job has none (v2.3877). */
function demandStep(letters: ReadonlyArray<LienTimelineDemandLetter> | undefined, todayYmd: string): LienTimelineStep | null {
  const l = [...(letters ?? [])].filter((x) => x.sentAt).sort((a, b) => b.sentAt.localeCompare(a.sentAt))[0]
  if (!l) return null
  const sent = l.sentAt.slice(0, 10) // tz-ok: job_demand_letters.sent_at is a date column
  const money = moneyWords(l.amount)
  const base = { kind: 'demand' as const, key: 'demand', cite: '', label: 'Demand letter', door: null, daysLeft: null as number | null, move: (l.debtorParty === 'gc' ? 'gc' : 'owner') as LienTimelineMove }
  if (l.openRemaining <= 0) {
    const paidAt = (l.paidAt ?? '').slice(0, 10)
    return { ...base, date: paidAt || l.deadlineDate || sent, dateWords: paidAt ? `paid ${lienDateWords(paidAt, todayYmd)}` : 'paid', state: 'done', words: `${money} · in full` }
  }
  if (!l.deadlineDate) {
    return { ...base, date: sent, dateWords: `sent ${lienDateWords(sent, todayYmd)}`, state: 'undated', words: `no reply date · ${money}` }
  }
  const left = days(todayYmd, l.deadlineDate)
  if (left != null && left < 0) {
    return { ...base, date: l.deadlineDate, dateWords: lienDateWords(l.deadlineDate, todayYmd), state: 'missed', words: `overdue ${-left} ${-left === 1 ? 'day' : 'days'} · the fee clock runs`, daysLeft: left }
  }
  return { ...base, date: l.deadlineDate, dateWords: `reply by ${lienDateWords(l.deadlineDate, todayYmd)}`, state: 'due', words: `${daysWords(left)} · sent ${lienDateWords(sent, todayYmd)} · ${money}`, daysLeft: left }
}

/** The newest courtesy notice as one finished step, or null when none went (punch list #231). */
function courtesyStep(sent: ReadonlyArray<LienTimelineCourtesy> | undefined, todayYmd: string): LienTimelineStep | null {
  const c = [...(sent ?? [])].filter((x) => x.at).sort((a, b) => b.at.localeCompare(a.at))[0]
  if (!c) return null
  const day = calendarYmdInAppTzFromIso(c.at)
  const named = c.lienDay ? ` · named ${lienDateWords(c.lienDay, todayYmd)}` : ''
  return { kind: 'courtesy', key: 'courtesy', cite: '', label: 'Courtesy notice', date: day, dateWords: `sent ${lienDateWords(day, todayYmd)}`, state: 'done', words: `${c.how}${c.by ? ` · by ${c.by}` : ''}${named}`, daysLeft: null, door: null }
}

function demandDebtor(input: LienTimelineInput): LienTimelineMove {
  const l = [...(input.demandLetters ?? [])].filter((x) => x.sentAt).sort((a, b) => b.sentAt.localeCompare(a.sentAt))[0]
  return l?.debtorParty === 'gc' ? 'gc' : 'owner'
}

/** Whose move a step is (v2.3877): nobody's once it is done, missed or blocked; a missed demand letter comes back to us. */
/** The Board's closed end, by the name it draws (`lienBoard.ts`): where the office says what happened to a lapsed lien. */
const SUIT_RAN_ASIDE = 'The office says what happened to it on the Lien desk, under Suit day passed.'

/** The path of a filed lien past its suit day (finding 1008). A lien whose copies were never served says that too. */
function suitRanNext(suitDate: string, daysLeft: number | null, unserved: boolean): Omit<LienTimelineNext, 'act'> {
  return { kind: 'suit', words: 'The year to sue has run — talk to counsel.', aside: unserved ? `Its copies were never recorded as served. ${SUIT_RAN_ASIDE}` : SUIT_RAN_ASIDE, date: suitDate, daysLeft, tone: 'red' }
}

function moveFor(s: LienTimelineStep, paid: boolean, paidBy: LienTimelineMove): LienTimelineMove | null {
  if (s.state === 'done' || s.state === 'blocked') return null
  if (s.state === 'missed') return s.kind === 'demand' ? 'ours' : null
  switch (s.kind) {
    case 'last_work':
      return null
    case 'notice':
    case 'retainage':
    case 'affidavit':
    case 'serve':
      return 'ours'
    case 'demand':
      return s.move ?? null
    case 'hold':
      return 'owner'
    case 'suit':
      return 'counsel'
    case 'release':
      return paid ? 'ours' : paidBy
    default:
      return null
  }
}

function noticeWaitWords(state: LienTimelineNoticeState, approver?: LienApprover | null): string {
  switch (state) {
    case 'needs_owner':
      return 'the owner’s name for the notice'
    case 'awaiting':
      return lienApprovalWaitWords('notice', approver)
    case 'ready':
      return 'the notice to be mailed'
    case 'printed':
      return 'the envelope’s certified number to be typed in'
    case 'held':
      return 'the hold to lift'
    default:
      return 'the notice to be drafted and mailed'
  }
}

/** What an affidavit that is the next paper waits on, step by step (v2.7187, punch list #335, row 2). Every one is our move. */
function affidavitWaitWords(a: LienTimelineInput['affidavit'], prompt: LienTimelineInput['ownerPrompt'], approver?: LienApprover | null): string {
  switch (a?.state ?? '') {
    case 'to_draft':
      return a?.drafted ? 'the affidavit to be sent for approval' : 'the affidavit to be drafted'
    case 'awaiting':
      return lienApprovalWaitWords('affidavit', approver)
    case 'held':
      return 'the hold to lift'
    case 'needs_property': {
      const keys = a?.missingKeys ?? []
      if (keys.includes('public_owner')) return 'the attorney to be asked about the payment bond'
      if (keys.includes('homestead')) return 'the attorney to be asked about a homestead lien'
      switch (keys.length === 1 ? keys[0] : undefined) {
        case 'homestead_answer':
          return 'a yes or a no on the homestead question'
        case 'contractor':
          return 'the general contractor’s address'
        case 'owner':
          return prompt ? 'the ' + prompt.gap : 'the owner of record and a mailing address'
        case 'legal':
          return 'the county and legal description on the property record'
        case 'notice':
          return 'the late notice to be mailed'
        default:
          return 'the property record to be completed'
      }
    }
    default:
      return 'the affidavit to be filed'
  }
}

/** Who we wait on, and for what (v2.3877): a live demand letter first, else whatever Next on the path names. */
function waitingOnFor(steps: ReadonlyArray<LienTimelineStep>, next: Omit<LienTimelineNext, 'act'>, input: LienTimelineInput, paidBy: LienTimelineMove, todayYmd: string): LienTimelineWaitingOn | null {
  const d = steps.find((s) => s.kind === 'demand')
  if (d && d.state === 'due') {
    const l = [...(input.demandLetters ?? [])].filter((x) => x.sentAt).sort((a, b) => b.sentAt.localeCompare(a.sentAt))[0]!
    return { who: d.move ?? 'owner', words: `a reply to the ${lienDateWords(l.sentAt.slice(0, 10), todayYmd)} demand letter by ${lienDateWords(d.date, todayYmd)} · ${moneyWords(l.amount)}` } // tz-ok: job_demand_letters.sent_at is a date column
  }
  if (d && d.state === 'missed') {
    return { who: 'ours', words: `${lienMoveWords(demandDebtor(input))}’s reply date passed — the move came back to us` }
  }
  switch (next.kind) {
    case 'notice':
      return { who: 'ours', words: input.noticeState === 'needs_owner' && input.ownerPrompt ? 'the ' + input.ownerPrompt.gap : noticeWaitWords(input.noticeState, input.approver) }
    case 'late_notice':
      return { who: 'ours', words: `the late notice, then the affidavit by ${next.date ? lienDateWords(next.date, todayYmd) : 'its last day'}` }
    case 'retainage':
      return { who: 'ours', words: 'the § 53.057 retainage notice to be sent' }
    case 'affidavit':
      return { who: 'ours', words: affidavitWaitWords(input.affidavit, input.ownerPrompt, input.approver) }
    case 'serve':
      return { who: 'ours', words: 'the filed affidavit to be served' }
    case 'release':
      if (!input.releasedAt && input.releaseSavedAt && input.releaseHeld) return { who: 'ours', words: 'the payment to be recorded' }
      if (!input.releasedAt && input.releaseSavedAt) return { who: 'ours', words: 'the release to be recorded at the county' }
      if (input.paid && input.releaseNoPayment) return { who: 'ours', words: 'the payment to be recorded' }
      return input.paid && input.releaseWaits ? { who: 'bank', words: 'the check to clear' } : { who: 'ours', words: 'the release of record to be filed' }
    case 'suit':
      return next.tone === 'red' ? { who: 'counsel', words: 'the suit · the year has run' } : { who: paidBy, words: `payment · counsel on the suit by ${next.date ? lienDateWords(ymdAddDays(next.date, -LIEN_SUIT_COUNSEL_LEAD_DAYS), todayYmd) : 'the lead date'}` }
    case 'lien_gone':
      return { who: 'ours', words: 'Collections — the money is still owed' }
    default:
      return null
  }
}

/**
 * The path as the law firm reads it (punch list #85, item 3). The desk's words name the office's
 * own screens (*Collections*, *the Legal desk*) and call the office *us*; the firm's page says
 * *the office*, calls counsel *you*, and names no screen. Keyed off the same `kind`, so the
 * desk's sentences stay as they are.
 */
export function lienFirmMoveWords(move: LienTimelineMove): string {
  if (move === 'ours') return 'the office'
  if (move === 'counsel') return 'you'
  return lienMoveWords(move)
}

/** Next on the path in the firm's words: a lien that is gone reads as the fact, with no office chore beside it. */
export function lienFirmNext(next: Pick<LienTimelineNext, 'kind' | 'words' | 'aside'>): { words: string; aside: string } {
  if (next.kind === 'lien_gone') return { words: 'The lien window closed with nothing filed. The lien is gone; the money is still owed.', aside: 'The office referred the account to you.' }
  return { words: next.words, aside: next.aside }
}

/** The *Waiting on* line in the firm's words; null when there is none, or when the lien is gone (the Next line already says the money is still owed). */
export function lienFirmWaitingOn(t: Pick<LienTimeline, 'waitingOn' | 'next'>): { who: string; words: string } | null {
  if (!t.waitingOn || t.next.kind === 'lien_gone') return null
  return { who: lienFirmMoveWords(t.waitingOn.who), words: t.waitingOn.words }
}

/** The one-line form for a sticky strip or a list row: `Next on the path · Approve the Aug notice — 22 days`. */
export function lienTimelineNextLine(t: LienTimeline): string {
  return t.next.words
}

/** The warning the Next line carries when the property kind is not set (the strip and the Lien window's folded strip both print it). */
export const LIEN_KIND_UNKNOWN_WORDS = 'Property kind not set: residential dates shown, the earlier ones. Commercial would be a month later.'

/** What the Lien window's folded strip says on a phone (v2.4398): the next step, and beside it the facts a fold must never hide. */
export interface LienTimelineFoldSummary {
  /** The Next sentence, whole — `Draft the Jul + Aug + Sep notice — 13 days.` */
  next: string
  tone: LienTimelineNext['tone']
  /** `waiting on us`; '' when the path waits on nobody. */
  waitingOn: string
  /** `1 window closed`, `3 windows closed`; '' when none closed. */
  closed: string
  /** The lines the strip prints beside the sentence: the aside and the unknown-kind warning. */
  notes: string[]
}

/** The folded strip's words: the same sentence the strip prints, who we wait on, and every § 53.056 window that closed (a folded node counts its months), so folding the steps hides no bad news. */
export function lienTimelineFoldSummary(t: LienTimeline): LienTimelineFoldSummary {
  const closed = t.steps.reduce((n, s) => n + (s.fold ? s.fold.count : isClosedNoticeStep(s) ? 1 : 0), 0)
  return {
    next: t.next.words,
    tone: t.next.tone,
    waitingOn: t.waitingOn ? `waiting on ${lienMoveWords(t.waitingOn.who)}` : '',
    closed: closed === 0 ? '' : `${closed} ${closed === 1 ? 'window' : 'windows'} closed`,
    notes: [t.next.aside, t.kindUnknown ? LIEN_KIND_UNKNOWN_WORDS : ''].filter(Boolean),
  }
}

/** A closed § 53.056 month as the builder writes it — `window closed`, `window closed · noted`, `window closed · not noted` (+ ` · dated from creation`); a month skipped on purpose is not one. */
function isClosedNoticeStep(s: LienTimelineStep): boolean {
  return s.kind === 'notice' && s.state === 'missed' && Boolean(s.monthKey) && s.words.startsWith('window closed')
}

/**
 * Consecutive closed notice months fold into one node (v2.4111): four red
 * nodes that each said *window closed · noted* are one fact — four months can
 * no longer be liened. The fold carries the cite, the run of months, the
 * count and how many were noted; the months themselves ride along, whole,
 * for the hover and the fan-out. A single closed month stays as it was; a
 * month skipped on purpose, a sent month or an open one breaks the run; a
 * closed month nobody has noted is still a move, so the fold says so
 * (`3 noted · 1 to note`) rather than hiding it.
 */
export function foldClosedNoticeSteps(steps: ReadonlyArray<LienTimelineStep>): LienTimelineStep[] {
  const out: LienTimelineStep[] = []
  let run: LienTimelineStep[] = []
  const flush = () => {
    if (run.length >= 2) out.push(foldStep(run))
    else out.push(...run)
    run = []
  }
  for (const s of steps) {
    if (isClosedNoticeStep(s)) run.push(s)
    else {
      flush()
      out.push(s)
    }
  }
  flush()
  return out
}

function foldStep(run: LienTimelineStep[]): LienTimelineStep {
  const first = run[0]!
  const last = run[run.length - 1]!
  const noted = run.filter((s) => / · noted/.test(s.words)).length
  const unnoted = run.filter((s) => / · not noted/.test(s.words)).length
  const unknown = run.length - noted - unnoted
  const creation = run.every((s) => s.words.includes('dated from the bill')) ? ' · dated from the bill' : run.every((s) => s.words.includes('dated from creation')) ? ' · dated from creation' : ''
  const words = noted + unnoted === 0 ? 'window closed' + creation : unnoted === 0 ? 'all noted' + creation : `${noted} noted · ${unnoted} to note${creation}`
  return {
    kind: 'notice',
    key: `notice-fold:${first.monthKey}:${last.monthKey}`,
    cite: '§ 53.056',
    label: `§ 53.056 · ${workMonthShort(first.monthKey!)}–${workMonthShort(last.monthKey!)}`,
    date: last.date,
    dateWords: `${run.length} windows closed`,
    state: 'missed',
    words,
    daysLeft: null,
    door: null,
    move: null,
    fold: { steps: run, count: run.length, noted, unnoted, unknown, fromMonthKey: first.monthKey!, toMonthKey: last.monthKey! },
  }
}
