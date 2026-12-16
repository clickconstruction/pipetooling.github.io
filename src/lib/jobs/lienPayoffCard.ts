/**
 * The payoff card (punch list #435, piece 4): one place's payoff as five stops on the Lien desk's Payoffs, read from
 * what the app already holds. The card's critique of the first draw: a payoff takes two weeks, so it is
 * a card that stays, named for what it is, with its days in a column, and on a day it needs nothing it says so in
 * one line.
 *
 *   1. Money recorded     — every liened job's bills read paid (`lienPayoffStep` past `money`).
 *   2. Check clears       — the bank's answer (`checkCleared.ts`), or a leader's, a controller's or a dev's word that
 *                           the bank confirmed the funds (`lienPayoffFields.ts`).
 *   3. Releases           — one release of record saved for each lien. The rows keep *Make the release ›*.
 *   4. Recorded at the county — each release carries the county's day (piece 2's stamp).
 *   5. Copies sent        — no fact on record yet: piece 5 gives it one. Until then it reads *after recording*.
 *
 * The two days: a release is due ten days after a written request (§ 53.152(a); the day is kept on each lien), and
 * the check clears on the bank's day. The card does not judge the law: it counts the days and names them.
 *
 * Every sentence keeps to `plainWords.ts` and marks its values with `val`. Pure; tested beside it. The screen is the
 * place card in `LienPayoffs.tsx`, the writes `lienPayoffCardIo.ts`.
 */
import type { UserRole } from '../../types/userRole'
import { ymdAddDays, ymdDaysBetween } from '../../utils/dateUtils'
import { moneyWords } from '../moneyParts'
import { val } from '../valuesInPlace'
import { formatYmdMonthDay } from './billedExpectedPay'
import { EARLY_ON_CHECK_ROLES, canActBeforeCheckClears, type CheckAnswer } from './checkCleared'
import type { LienPayoffRow, LienPayoffStepKey } from './lienPayoff'
import { fundsConfirmedNow, fundsConfirmedWords, type FundsConfirmed } from './lienPayoffFields'

/** A release is owed within ten days of a written request (Tex. Prop. Code § 53.152(a)). */
export const RELEASE_DUE_DAYS = 10

/** Who may say the bank confirmed the funds: the owner's answer of 2026-11-25, *a leader, a controller or a dev*. The one list is `checkCleared.ts`'s, shared with the early release (v2.8735). */
export const FUNDS_CONFIRM_ROLES: ReadonlyArray<UserRole> = EARLY_ON_CHECK_ROLES

export function canConfirmFunds(role: UserRole | string | null | undefined): boolean {
  return canActBeforeCheckClears(role)
}

export type PayoffStopKey = 'money' | 'bank' | 'releases' | 'county' | 'copies'

export type PayoffStopState = 'done' | 'now' | 'later' | 'bad'

export type PayoffStop = {
  key: PayoffStopKey
  label: string
  state: PayoffStopState
  /** What stands at this stop, with its values marked. */
  say: string
}

export const PAYOFF_CARD_WORDS = {
  stops: { money: 'Money recorded', bank: 'Check clears', releases: 'Releases', county: 'Recorded at the county', copies: 'Copies sent' } as Record<PayoffStopKey, string>,
  asked: 'Asked for a release in writing',
  askedLabel: 'the day a release was asked for in writing',
  notYet: 'not yet',
  due: 'Release due',
  dueHint: `${RELEASE_DUE_DAYS} days after the ask`,
  clears: 'Check clears',
  cleared: 'Check cleared',
  /** The press on a place whose check is at the bank. */
  funds: 'The bank confirmed the funds ›',
  fundsHead: 'What the bank said',
  fundsExample: 'called the bank Nov 26, the funds are good',
  fundsConfirm: 'Confirm the funds',
  fundsCancel: 'Cancel',
  fundsNeedsNote: 'Type what the bank said.',
  fundsWho: 'A leader, a controller or a dev may press it.',
  fundsKept: 'The card keeps your name and the day with it.',
  copiesLater: 'After recording.',
  copies: 'Copies sent',
  copiesLabel: 'the day the stamped copies were sent',
  copiesBeforeRecorded: 'The copies cannot go before the county recorded the release.',
  /** Nothing is open and no payment is on the job (#477, finding 810): the money stop and the card's line. */
  noPayment: 'No payment is recorded here.',
  noPaymentNext: 'Record the payment on the job’s bills.',
} as const

export type PayoffDue = { askedYmd: string; dueYmd: string; daysLeft: number }

export type LienPayoffCard = {
  stops: PayoffStop[]
  /** The one line under the stops: what to do today, or that nothing is owed. */
  line: string
  tone: 'plain' | 'amber' | 'red' | 'green'
  /** The day a release was asked for in writing, as the place's liens hold it, or ''. */
  askedYmd: string
  /** The due day that request gives, while a release is still owed. */
  due: PayoffDue | null
  /** The day the check clears or cleared, when the bank or the seven-day rule names one. */
  clearsYmd: string | null
  /** True once the money has cleared or the funds are confirmed: the clearing day is past. */
  cleared: boolean
  /** The confirmation on record that counts for a lien's last payment, or null (finding 1007). */
  funds: FundsConfirmed | null
  /** Offer the funds press: a lien waits for the bank on a check that has not come back, and none is confirmed. */
  offerFunds: boolean
  /** The liens the asked day is kept on: every lien not yet released. */
  askedRows: LienPayoffRow[]
  /** The liens the funds press writes to: those waiting for the bank. */
  fundsRows: LienPayoffRow[]
  /** The liens whose recorded release still owes its copies (piece 5): the copies' day is kept on each. */
  copiesRows: LienPayoffRow[]
}

const count = (n: number): string => val('count', String(n))
const day = (ymd: string): string => val('day', formatYmdMonthDay(ymd))
const releases = (n: number): string => (n === 1 ? 'release' : 'releases')
const latest = (days: ReadonlyArray<string>): string | null => [...days].sort()[days.length - 1] ?? null

/** The due day a written request gives, and the days left to it (below zero once it has passed). */
export function releaseDue(askedYmd: string, todayYmd: string): PayoffDue | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(askedYmd)) return null
  const dueYmd = ymdAddDays(askedYmd, RELEASE_DUE_DAYS)
  return { askedYmd, dueYmd, daysLeft: ymdDaysBetween(todayYmd, dueYmd) ?? 0 }
}

/** *The releases are due Dec 4. That leaves 3 days.*, *The release is due today.*, *The releases were due Dec 4. That was 2 days ago.* */
export function releaseDueWords(due: PayoffDue, owed: number): string {
  const what = `The ${releases(owed)}`
  const one = owed === 1
  if (due.daysLeft > 0) return `${what} ${one ? 'is' : 'are'} due ${day(due.dueYmd)}. That leaves ${count(due.daysLeft)} ${due.daysLeft === 1 ? 'day' : 'days'}.`
  if (due.daysLeft === 0) return `${what} ${one ? 'is' : 'are'} due today.`
  const ago = -due.daysLeft
  return `${what} ${one ? 'was' : 'were'} due ${day(due.dueYmd)}. That was ${count(ago)} ${ago === 1 ? 'day' : 'days'} ago.`
}

/** The check's clearing day as the second stop says it. */
function clearsWords(check: CheckAnswer | null, clearsYmd: string | null): string {
  // No deposit at the bank: the seven days have not started, so there is no day to name (punch list #477).
  if (check?.state === 'no_deposit') return 'The bank shows no deposit of the check yet.'
  if (!clearsYmd) return 'The bank has not posted it.'
  if (check?.state === 'late') return `The bank said ${day(clearsYmd)}. It is not posted yet.`
  // The bank's own day when it is the later one, else the seven days from the deposit.
  if (check?.check && check.check.bankDayYmd !== clearsYmd) return `Its seven days end ${day(clearsYmd)}.`
  return `The bank says ${day(clearsYmd)}.`
}

/**
 * The seven-day wait against the ten days (punch list #477, call 5): one sentence when the check's wait ends within
 * three days of the release's due day, or after it, so a person can ask the bank or counsel. Null when the wait
 * leaves more room than that, or when either day is unknown.
 */
export function releaseWaitNearDue(waitEndsYmd: string | null, dueYmd: string | null): string | null {
  if (!waitEndsYmd || !dueYmd) return null
  const room = ymdDaysBetween(waitEndsYmd, dueYmd)
  if (room == null || room > RELEASE_WAIT_NEAR_DUE_DAYS) return null
  const how = room < 0 ? `That is ${count(-room)} ${room === -1 ? 'day' : 'days'} after the release is due.` : room === 0 ? 'That is the day the release is due.' : `That leaves ${count(room)} ${room === 1 ? 'day' : 'days'} before the release is due.`
  return `The check’s wait ends ${day(waitEndsYmd)}. ${how} Ask the bank or counsel.`
}

/** How close the end of a check's wait may come to the release's due day before Payoffs says so. */
export const RELEASE_WAIT_NEAR_DUE_DAYS = 3

/** One place's payoff as five stops, the line under them, and its two days. */
export function lienPayoffCard(rows: ReadonlyArray<LienPayoffRow>, todayYmd: string): LienPayoffCard {
  const at = (k: LienPayoffStepKey) => rows.filter((r) => r.step.step === k)
  const money = at('money')
  const bank = at('bank')
  const owed = at('release')
  const county = at('county')
  const done = at('done')
  const n = rows.length
  const made = county.length + done.length
  const notarized = [...county, ...done].filter((r) => r.step.notarizedYmd || r.step.step === 'done').length
  const open = rows.filter((r) => r.step.step !== 'done')
  // The clearing day is the payoff check's: a lien still on the money carries the bank's answer on an older payment,
  // which is not the check the card waits for (the walk of 2026-11-26 read a day five months back off one).
  const checks = rows
    .filter((r) => r.step.step !== 'money')
    .map((r) => r.step.check)
    .filter((c): c is CheckAnswer => Boolean(c))
  // A saved or recorded release on a check that came back counts too (piece 6, `payoffReturned.ts`).
  const moneyBack = rows.filter((r) => r.step.moneyBack)
  const cameBack = bank.some((r) => r.step.check?.state === 'came_back') || moneyBack.length > 0
  const unread = !cameBack && bank.some((r) => r.step.check?.state === 'unread')
  const funds = open.map((r) => r.funds).find((f): f is FundsConfirmed => Boolean(f)) ?? null
  const askedYmd = [...open.map((r) => r.askedYmd).filter(Boolean)].sort()[0] ?? ''
  const paid = rows
    .map((r) => r.step.paid)
    .filter((p): p is NonNullable<LienPayoffRow['step']['paid']> => Boolean(p))
    .sort((a, b) => b.ymd.localeCompare(a.ymd))[0] ?? null
  const waiting = checks.filter((c) => !c.cleared && c.clearsYmd)
  // A check with no day yet (the bank shows no deposit, or has not posted it): the stop still says what it waits for.
  const waitingNoDay = checks.filter((c) => !c.cleared && !c.clearsYmd)
  const clearedChecks = checks.filter((c) => c.cleared && c.state !== 'not_check' && c.clearsYmd)
  const clearsYmd = latest(waiting.map((c) => c.clearsYmd as string)) ?? latest(clearedChecks.map((c) => c.clearsYmd as string))
  const paidSome = n - money.length > 0
  const paidWords = paid ? `Paid ${day(paid.ymd)}${paid.way ? ` by ${val('way', paid.way)}` : ''}.` : 'The bills read paid.'

  // 1. Money recorded.
  // A lien with nothing open and no payment is on the money too (#477, finding 810): it owes a payment row, not a sum.
  const owing = money.filter((r) => !r.step.noPayment)
  const none = money.length - owing.length
  // A row's `open` is what its job's bills owe, so two liens on one job carry the same sum. The job is counted once,
  // as the place's own line and the bank's check already count it (finding 1004).
  const openByJob = new Map<string, number>()
  for (const r of owing) openByJob.set(r.jobId, r.open)
  const stillOpen = [...openByJob.values()].reduce((s, o) => s + o, 0)
  const openWords = owing.length === n ? `${val('money', moneyWords(stillOpen))} is still open on the ${n === 1 ? 'lien’s' : 'liens’'} bills.` : `${val('money', moneyWords(stillOpen))} is still open on ${count(owing.length)} of ${count(n)} liens’ bills.`
  const noneWords = none === n ? PAYOFF_CARD_WORDS.noPayment : `No payment is recorded on ${count(none)} of ${count(n)} liens’ jobs.`
  const s1: PayoffStop = money.length
    ? { key: 'money', label: PAYOFF_CARD_WORDS.stops.money, state: 'now', say: [owing.length ? openWords : '', none ? noneWords : ''].filter(Boolean).join(' ') }
    : { key: 'money', label: PAYOFF_CARD_WORDS.stops.money, state: 'done', say: paidWords }

  // 2. Check clears.
  const s2: PayoffStop = { key: 'bank', label: PAYOFF_CARD_WORDS.stops.bank, state: 'later', say: 'After the money is recorded.' }
  if (cameBack) Object.assign(s2, { state: 'bad', say: 'The check came back.' })
  else if (unread) Object.assign(s2, { state: 'bad', say: 'The bank could not read the check. Deposit it again.' })
  else if (bank.length) Object.assign(s2, { state: 'now', say: clearsWords(waiting[0] ?? waitingNoDay[0] ?? null, waiting.length ? clearsYmd : null) })
  else if (paidSome && funds) Object.assign(s2, { state: 'done', say: fundsConfirmedWords(funds) })
  else if (paidSome && clearedChecks.length && clearsYmd) Object.assign(s2, { state: 'done', say: `Cleared ${day(clearsYmd)}.` })
  else if (paidSome) Object.assign(s2, { state: 'done', say: 'No check to wait for.' })

  // 3. Releases.
  const s3: PayoffStop = { key: 'releases', label: PAYOFF_CARD_WORDS.stops.releases, state: 'later', say: bank.length ? 'After the check clears.' : 'After the money is recorded.' }
  if (cameBack) Object.assign(s3, { state: 'bad', say: 'Held. The check came back.' })
  else if (made === n) Object.assign(s3, { state: 'done', say: `${n === 1 ? 'Made' : `All ${count(n)} made`}${notarized === n ? ' and notarized' : notarized ? `, ${count(notarized)} notarized` : ''}.` })
  else if (owed.length) Object.assign(s3, { state: 'now', say: made ? `${count(made)} made, ${count(owed.length)} to make.` : `${count(owed.length)} to make.` })

  // 4. Recorded at the county.
  const s4: PayoffStop = { key: 'county', label: PAYOFF_CARD_WORDS.stops.county, state: 'later', say: 'After the notary.' }
  const recordedDay = latest(done.map((r) => r.step.recordedYmd ?? '').filter(Boolean))
  if (done.length === n) Object.assign(s4, { state: 'done', say: recordedDay ? `Recorded ${day(recordedDay)}.` : 'Recorded.' })
  else if (moneyBack.some((r) => r.step.step === 'county')) Object.assign(s4, { state: 'bad', say: 'Do not record. The check came back.' })
  else if (county.length) Object.assign(s4, { state: 'now', say: done.length ? `${count(done.length)} recorded, ${count(county.length)} to record.` : `${count(county.length)} to record, after the notary.` })

  // 5. Copies sent: the day kept on each recorded release (piece 5, `lienReleaseFacts.ts`).
  const copiesRows = moneyBack.length === 0 ? done.filter((r) => r.step.copiesOwed) : []
  const sent = done.filter((r) => r.step.copiesYmd)
  const sentDay = latest(sent.map((r) => r.step.copiesYmd ?? ''))
  const s5: PayoffStop = { key: 'copies', label: PAYOFF_CARD_WORDS.stops.copies, state: 'later', say: PAYOFF_CARD_WORDS.copiesLater }
  if (copiesRows.length === n) Object.assign(s5, { state: 'now', say: 'Send the stamped copies to the payer.' })
  else if (copiesRows.length) Object.assign(s5, { state: 'now', say: sent.length ? `${count(sent.length)} sent, ${count(copiesRows.length)} to send.` : `${count(copiesRows.length)} to send.` })
  else if (done.length === n && sent.length === n && sentDay) Object.assign(s5, { state: 'done', say: `Sent ${day(sentDay)}.` })

  // The two days.
  const due = done.length < n ? releaseDue(askedYmd, todayYmd) : null
  const late = Boolean(due && due.daysLeft < 0)

  // The one line.
  let line: string
  let tone: LienPayoffCard['tone']
  const notRecorded = n - done.length
  if (cameBack) {
    const recorded = moneyBack.filter((r) => r.step.step === 'done').length
    // A release held on its mark alone: the payment is off the job already, so there is nothing to take off.
    const onJob = bank.some((r) => r.step.check?.state === 'came_back') || moneyBack.some((r) => !r.step.moneyBackMarked)
    line = `The check came back. ${onJob ? 'Open the bills and take the payments off.' : 'Record a payment that holds before a release goes out.'}${recorded ? ` ${count(recorded)} ${releases(recorded)} ${recorded === 1 ? 'is' : 'are'} already recorded. Ask counsel.` : ''}`
    tone = 'red'
  } else if (unread) {
    line = 'The bank could not read the check. Deposit it again.'
    tone = 'amber'
  } else if (money.length) {
    line = owing.length ? `${val('money', moneyWords(stillOpen))} is still open here. Record it on each bill, or type one check.` : `${PAYOFF_CARD_WORDS.noPayment} ${PAYOFF_CARD_WORDS.noPaymentNext}`
    tone = 'plain'
  } else if (bank.length) {
    const wait = `The ${releases(bank.length)} ${bank.length === 1 ? 'waits' : 'wait'} for the check to clear${clearsYmd ? `, about ${day(clearsYmd)}` : ''}.`
    line = late ? wait : `Nothing to do today. ${wait}`
    tone = 'plain'
  } else if (owed.length) {
    line = `Make ${count(owed.length)} ${releases(owed.length)}. Press Make the release on each lien.`
    tone = 'amber'
  } else if (county.length) {
    line = `Sign ${count(county.length)} ${releases(county.length)} before a notary. Then record ${county.length === 1 ? 'it' : 'them'} at the county.`
    tone = 'amber'
  } else {
    line = `${n === 1 ? 'The lien' : 'Every lien'} here is released. Send the stamped copies to the payer.`
    tone = 'green'
  }
  if (due) {
    line = `${line} ${releaseDueWords(due, notRecorded)}`
    if (late) tone = 'red'
  }
  // The wait against the ten days (#477, call 5): said only while a check is what the releases wait for, its wait
  // still has a day to come, and the due day has not passed already.
  const nearDue = due && !late && bank.length && !cameBack && !unread && !money.length && waiting.length && clearsYmd && clearsYmd >= todayYmd ? releaseWaitNearDue(clearsYmd, due.dueYmd) : null
  if (nearDue) {
    line = `${line} ${nearDue}`
    if (tone === 'plain') tone = 'amber'
  }

  return {
    stops: [s1, s2, s3, s4, s5],
    line,
    tone,
    askedYmd,
    due,
    clearsYmd,
    cleared: s2.state === 'done',
    funds,
    offerFunds: bank.length > 0 && !cameBack && !unread && !funds,
    askedRows: open,
    fundsRows: bank,
    copiesRows,
  }
}

/**
 * What **Confirm the funds** writes (finding 1007): one confirmation for each payment the liens wait on, each naming
 * its payment, with the liens it goes to. Two liens on one job share a payment and a write. Two jobs at one place
 * are two checks' rows, so each lien's word names its own.
 */
export function fundsWrites(rows: ReadonlyArray<LienPayoffRow>, who: { id: string; name: string }, note: string, atIso: string): Array<{ rows: LienPayoffRow[]; funds: FundsConfirmed }> {
  const byPayment = new Map<string, LienPayoffRow[]>()
  for (const r of rows) byPayment.set(r.paymentId ?? '', [...(byPayment.get(r.paymentId ?? '') ?? []), r])
  return [...byPayment.entries()].map(([paymentId, group]) => ({ rows: group, funds: fundsConfirmedNow(who, note, atIso, paymentId || null) }))
}
