/**
 * The release of a filed lien, on the Lien window's Release of record tab (punch list #435, piece 2).
 *
 * Until now the tab took the job's first filed affidavit, saved with no payment recorded, typed its payment date by
 * hand, and had nowhere to put what the county clerk hands back. Four rules, all pure:
 *
 *   - `releaseTargets`: every live filed affidavit on the job with its own release, so a job with two filed liens
 *     releases the one picked and never the first one found. A saved release names its affidavit
 *     (`fields.releasesFilingId`, read by `lienPayoff.ts`).
 *   - `releaseMoneyGate`: money holds the release. While the job's sent bills still owe, the tab holds its print and
 *     its save, and says what is open. A reason typed under *Release it anyway* lifts the hold and is saved on the
 *     release: a lien settled for less is a real case, and the app does not judge it. Since punch list #437,
 *     piece 1, a check the bank has not cleared holds the tab the same way (`checkCleared.ts`), and the same
 *     typed reason lifts it. The owner's rule of 2026-11-24: a release waits until the check clears. Since
 *     v2.8735 (punch list #437, call 4) only a leader, a controller or a dev lifts that one: anyone else reads who
 *     can and gets no press. Since punch list #477 money still open is the office's override, the assistant
 *     included: *Release it anyway…* opens the prompt with its three boxes (`lienReleaseOverride.ts`), and what
 *     the prompt kept lifts the hold. The typed reason is then only for a check that has not cleared. Since punch
 *     list #435, piece 4, a leader's, a controller's or a dev's word that the bank confirmed the funds, kept on the
 *     affidavit row (`lienPayoffFields.ts`), lets the release go before the bank's day, and the release saved then
 *     carries that word (`releasedOnConfirmedFunds`).
 *   - `releasePaymentDay`: the paper's payment date starts on the day of the last payment, not on today.
 *   - `releaseStampPatch`: the county's stamp. The day the clerk recorded the release is the row's `filed_at`,
 *     which nothing set before, and the release's own instrument number is `fields.releaseInstrument`. The row's
 *     `recording_number` keeps the affidavit's number, as every older row and reader has it.
 *
 * Since piece 6 a saved release says so when the bank sent back the check it rests on (`releaseMoneyBackWords`):
 * *Do not record this release* while the county has not recorded it, and *the county’s record stands* once it has.
 * The stamp's two values stay open either way, since a stamp the clerk already gave is a fact to keep.
 *
 * No migration: the link and the instrument number live in the `fields` the release already saves.
 * The app counts the days and does not judge the law.
 */
import { isOfficeRole } from '../doorRoles'
import { moneyWords } from '../moneyParts'
import { val } from '../valuesInPlace'
import { ymdAddDays } from '../../utils/dateUtils'
import { formatYmdMonthDay } from './billedExpectedPay'
import { BANK_CHECK_WINDOW_DAYS, bankCheckForPayment, canActBeforeCheckClears, checkAnswerWords, checkName, paymentCheckAnswer, paymentCheckNumber, type BankCheck, type CheckAnswer } from './checkCleared'
import { isCheckPayment } from './checkClearing'
import { lastPayment, payWayWords, releaseForAffidavit, releaseOwnInstrument, type LienPayoffAffidavit, type LienPayoffPayment, type LienPayoffRelease } from './lienPayoff'
import { fundsConfirmedWords, type FundsConfirmed } from './lienPayoffFields'
import { releaseByYmd, releaseFacts, releasePaperChangedSincePrint, type ReleaseMoneyBackMark, type ReleasePaperKey } from './lienReleaseFacts'
import { releaseMarkHolds, releaseMarkWords, releaseOnReturnedCheck } from './payoffReturned'
import { RELEASE_OVERRIDE_FIELD, type ReleaseOverrideRecord } from './lienReleaseOverride'

export const RELEASE_OF_RECORD_WORDS = {
  which: 'Which lien',
  anyway: 'Release it anyway…',
  anywayLabel: 'Why it is released with money still open',
  anywayExample: 'settled for less on Nov 24, per the owner',
  anywayCheckLabel: 'Why it is released before the check clears',
  anywayCheckExample: 'a cashier’s check, per the owner',
  /** Said in place of the press to someone who may not release before a check clears (punch list #437, call 4). */
  anywayCheckWho: 'A leader, a controller or a dev can release it before the check clears.',
  /** Said in place of the press to someone who may not release with money still open (v2.8740). */
  anywayOpenWho: 'The office can release it with money still open.',
  /** Nothing is open and the job keeps no payment (#477, finding 810): funds are known only from a payment row. */
  noPayment: 'No payment is recorded on this job.',
  /** Said beside the boxed press on a job with no payment. */
  anywayNoPaymentWho: 'The office can release it with no payment recorded.',
  /** Money is open and the job's last check has not cleared too (punch list #477): said after the money, before what to do. */
  openCheckToo: 'Its last check has not cleared at the bank.',
  /** After the boxed prompt (#477): the override is kept only at the save, so the paper waits for it. */
  overrideSaveFirst: 'Save the release first. Print and download open once it is saved.',
  overrideTaken: 'All three boxes are ticked, and the reason and the note are written. They are kept with the job when the release is saved.',
  overrideBack: 'Keep waiting',
  asking: 'Asking the bank about it.',
  pressWhyOpen: 'Print, download and save open once the payment is recorded.',
  pressWhyAsking: 'Print, download and save open once the bank answers.',
  pressWhyBankUnread: 'Print, download and save open once the bank’s record can be read.',
  bankUnread: 'The bank’s record could not be read. Open this tab again.',
  saved: 'This release is saved. Sign it before a notary. Then record it at the county.',
  stampHead: 'The county’s stamp',
  instrumentLabel: 'the release’s instrument number',
  dayLabel: 'the day the county recorded it',
  notYet: 'not yet',
  stampKept: 'The county’s stamp is on the release.',
  stampFailed: 'The release did not take the change.',
  futureDay: 'The county cannot have recorded it on a day still to come.',
  beforeLien: 'A release cannot be recorded before its lien was filed.',
  /** Under the payment date while it cannot go on the paper (R4 of the release road's read, v2.9179). */
  payDayMissing: 'Set the payment date. It prints on the release.',
  payDayFuture: 'The payment date cannot be a day still to come.',
  /** The press that takes a payment date before the lien was filed (v2.9216, the owner's answer: asked once, then taken). */
  payDayKeep: 'Keep this date',
  payDayKept: 'Kept. This date is before the lien was filed.',
  /** A saved release's paper, corrected where it stands until the county records it (v2.9219, the owner's answer of 2026-12-02). */
  paperHead: 'The paper',
  payDayLabel: 'Payment / satisfaction date',
  paperHint: 'You can correct this date until the county records the release.',
  paperCorrected: 'The release has the new payment date.',
  /** One live release a lien (finding 817, v2.9240): the save found one already there. */
  alreadyReleased: 'This lien already has a saved release. It is shown now.',
  /** A saved release takes the records' facts again, and says when it changed after its print (v2.9238). */
  recordSays: 'the record says',
  recordBlank: 'blank on the paper',
  recordTaken: 'The paper has the record’s facts.',
  countyRecordTag: 'the county’s record',
  countyRecord: 'The county recorded this release. Its paper stays as it was saved.',
  releaseGone: 'This release is no longer open to a change. Close the window and read the job again.',
  /** A saved release that is held (v2.9222, finding 814): the line above its dead presses, in place of *Sign it before a notary*. */
  savedHeld: 'This release is saved and held. Do not sign it or record it yet.',
  heldCameBack: 'Held. The check behind it came back.',
  heldShortNext: 'Record the payment first.',
  /** The paper went out and its mark did not take (v2.9224): the run would offer the same release to print again. */
  markFailed: 'The paper went out. The release did not take its printed mark.',
} as const

export type ReleaseState = 'none' | 'made' | 'recorded'

export type ReleaseTarget<A extends LienPayoffAffidavit, R extends LienPayoffRelease> = { affidavit: A; release: R | null; state: ReleaseState }

/** Every live filed affidavit on a job, oldest filing first, each with its own release of record. */
export function releaseTargets<A extends LienPayoffAffidavit, R extends LienPayoffRelease>(affidavits: ReadonlyArray<A>, releases: ReadonlyArray<R>): ReleaseTarget<A, R>[] {
  const filed = affidavits.filter((a) => a.filed_at).sort((a, b) => (a.filed_at ?? '').localeCompare(b.filed_at ?? '') || (a.recording_number ?? '').localeCompare(b.recording_number ?? '') || a.id.localeCompare(b.id))
  return filed.map((affidavit) => {
    const release = releaseForAffidavit(affidavit, releases, filed.length)
    return { affidavit, release, state: release ? (release.filed_at ? 'recorded' : 'made') : 'none' }
  })
}

/**
 * The lien the tab is on. First the one the tab holds: the one picked under *Which lien*, or the one it already
 * stands on. Then the one the door named (`doorId`): a press on a lien's own row in Payoffs or on the day's run
 * opens the tab on that lien. Then the first whose release the county has not recorded, else the first.
 *
 * The tab holds the lien it stands on (v2.9190), so a kept **Recorded on** no longer moves it. The last rule alone
 * chose before, and a release the county had just recorded handed the tab to the job's other lien, where the
 * instrument number was then typed onto the wrong release.
 */
export function pickReleaseTarget<T extends { affidavit: { id: string }; state: ReleaseState }>(targets: ReadonlyArray<T>, pickedId: string | null, doorId: string | null = null): T | null {
  return targets.find((t) => t.affidavit.id === pickedId) ?? (doorId ? targets.find((t) => t.affidavit.id === doorId) : undefined) ?? targets.find((t) => t.state !== 'recorded') ?? targets[0] ?? null
}

/** The payment date the paper starts on: the day of the last payment, or today when the job has none. */
export function releasePaymentDay(payments: ReadonlyArray<LienPayoffPayment>, todayYmd: string): string {
  return (lastPayment(payments)?.paid_on ?? '').slice(0, 10) || todayYmd
}

/**
 * Who may lift a hold with a typed reason and no boxes: a leader, a controller or a dev. It is the one list every
 * early press on a check reads (`checkCleared.ts`). Since punch list #477 the typed reason is only for a check the
 * bank has not cleared. Money still open, with no such check, is the office's override and its three boxes
 * (`canOverrideRelease`).
 */
export const canReleaseAnyway = canActBeforeCheckClears

/**
 * Who may override a release held by money still open (punch list #477, the owner's words of 2026-12-02: "the
 * office should still be able to override and release a lien"): the office, the assistant included. The press opens
 * the prompt with its three boxes, and the database asks for the same record (`lienReleaseOverride.ts`).
 */
export const canOverrideRelease = isOfficeRole

export type ReleaseMoneyGate = {
  /** True while the tab holds its print and its save. */
  hold: boolean
  tone: 'red' | 'amber' | 'green'
  /** What the money says, with its values marked. */
  say: string
  /** What holds it or held it: money still open, or a check that has not cleared. Null when nothing does. */
  why: 'open' | 'check' | null
  /**
   * *Release it anyway…* on this tab: `offered` while a typed reason lifts or has lifted the hold, `boxed` while the
   * prompt with its three boxes lifts or has lifted it (#477), `not_yours` when money or a check holds it and this
   * person may not release it anyway, and null when nothing holds the release.
   */
  anyway: 'offered' | 'boxed' | 'not_yours' | null
  /** With `not_yours`: who can, in one sentence. */
  who?: string
  /** While it holds: one sentence for under the dead presses, saying when they open, with its day marked (v2.9092). */
  pressWhy?: string
  /** While a check holds it: the day the check clears, when the bank names one or the app counts one. Null when none is known. */
  waitsUntilYmd?: string | null
}

/**
 * True when the tab needs the bank's check deposits: the job was last paid by a check of the last sixty days. Since
 * punch list #477 the bank is read with money still open too, since the office's override is not offered while that
 * check has not cleared. `open` is kept for the callers and no longer decides.
 */
export function releaseNeedsBank(_open: number, payments: ReadonlyArray<LienPayoffPayment>, todayYmd: string): boolean {
  const paid = lastPayment(payments)
  return Boolean(paid && isCheckPayment(paid) && (paid.paid_on ?? '').slice(0, 10) >= ymdAddDays(todayYmd, -BANK_CHECK_WINDOW_DAYS))
}

/**
 * Whether money holds the release, and what the tab says about it. `bank` is the bank's check deposits: `undefined`
 * while they are being read and `null` when the read failed. Either holds a release that rests on a recent check,
 * so a slow or a failed read never lets one out early.
 */
export function releaseMoneyGate(input: {
  open: number
  payments: ReadonlyArray<LienPayoffPayment>
  todayYmd: string
  anywayReason: string
  /** This person may lift the hold with a typed reason and no boxes: a leader, a controller or a dev (`canReleaseAnyway`). It serves a check that has not cleared. */
  mayReleaseAnyway: boolean
  /** This person may override money still open through the boxed prompt: the office (`canOverrideRelease`). */
  mayOverride?: boolean
  /** What the boxed prompt kept, once **Release it anyway** was pressed in it. */
  override?: ReleaseOverrideRecord | null
  bank?: ReadonlyArray<BankCheck> | null
  funds?: FundsConfirmed | null
}): ReleaseMoneyGate {
  const open = Math.round((Number(input.open) || 0) * 100) / 100
  const anyway = input.anywayReason.trim().length > 0
  if (open > 0.004) {
    const money = val('money', moneyWords(open))
    const still = `${money} is still open on this job’s bills.`
    // Money open and a check the bank has not cleared (#477, sheet 2 call 2): nobody can honestly tick that the money
    // cleared, so the boxed prompt is not offered. The three keep their typed reason, as on any uncleared check.
    if (lastCheckWaits(input)) {
      const said = `${still} ${RELEASE_OF_RECORD_WORDS.openCheckToo}`
      return anyway && input.mayReleaseAnyway
        ? { hold: false, tone: 'amber', say: `${said} The release goes out anyway.`, why: 'open', anyway: 'offered' }
        : { hold: true, tone: 'red', say: `${said} Record the payment first.`, why: 'open', anyway: input.mayReleaseAnyway ? 'offered' : 'not_yours', who: RELEASE_OF_RECORD_WORDS.anywayCheckWho, pressWhy: RELEASE_OF_RECORD_WORDS.pressWhyOpen }
    }
    // Money still open and nothing waiting at the bank: the office's override, behind the prompt with its three boxes.
    return input.override && input.mayOverride
      ? { hold: false, tone: 'amber', say: `${still} The release goes out anyway.`, why: 'open', anyway: 'boxed' }
      : { hold: true, tone: 'red', say: `${still} Record the payment first.`, why: 'open', anyway: input.mayOverride ? 'boxed' : 'not_yours', who: RELEASE_OF_RECORD_WORDS.anywayOpenWho, pressWhy: RELEASE_OF_RECORD_WORDS.pressWhyOpen }
  }
  const paid = lastPayment(input.payments)
  // Funds are known only from a payment row (#477, finding 810): bills that read paid with no payment on the job
  // open nothing. The office's override covers it, behind the same prompt and under the same record as money open.
  if (!paid) {
    const none = RELEASE_OF_RECORD_WORDS.noPayment
    return input.override && input.mayOverride
      ? { hold: false, tone: 'amber', say: `${none} The release goes out anyway.`, why: 'open', anyway: 'boxed' }
      : { hold: true, tone: 'red', say: `${none} Record the payment first.`, why: 'open', anyway: input.mayOverride ? 'boxed' : 'not_yours', who: RELEASE_OF_RECORD_WORDS.anywayNoPaymentWho, pressWhy: RELEASE_OF_RECORD_WORDS.pressWhyOpen }
  }
  const ymd = (paid.paid_on ?? '').slice(0, 10)
  // The bank's deposit behind the payment, when its rows are read: its own check number names the check.
  const deposit = bankCheckForPayment(paid, input.bank ?? [])
  const way = payWayWords(paid, deposit)
  const said = `Paid ${val('day', formatYmdMonthDay(ymd))}${way ? ` by ${val('way', way)}` : ''}.`
  // A check that has not cleared: the same three, and no one else.
  const held = (words: string, waits: string, tone: 'red' | 'amber', pressWhy: string, waitsUntilYmd: string | null = null): ReleaseMoneyGate =>
    anyway && input.mayReleaseAnyway
      ? { hold: false, tone: 'amber', say: `${said} ${words} The release goes out anyway.`, why: 'check', anyway: 'offered' }
      : { hold: true, tone, say: [said, words, waits].filter(Boolean).join(' '), why: 'check', anyway: input.mayReleaseAnyway ? 'offered' : 'not_yours', who: RELEASE_OF_RECORD_WORDS.anywayCheckWho, pressWhy, waitsUntilYmd }
  if (!input.bank && releaseNeedsBank(open, input.payments, input.todayYmd)) return held(input.bank === null ? RELEASE_OF_RECORD_WORDS.bankUnread : RELEASE_OF_RECORD_WORDS.asking, '', 'amber', input.bank === null ? RELEASE_OF_RECORD_WORDS.pressWhyBankUnread : RELEASE_OF_RECORD_WORDS.pressWhyAsking)
  const answer = paymentCheckAnswer(paid, input.bank ?? [], input.todayYmd)
  if (answer.cleared) return { hold: false, tone: 'green', say: said, why: null, anyway: null }
  // The bank confirmed the funds, on a leader's, a controller's or a dev's word (#435, piece 4): the release may go, unless the check came back.
  if (input.funds && answer.state !== 'came_back' && answer.state !== 'unread') return { hold: false, tone: 'green', say: `${said} ${fundsConfirmedWords(input.funds)}`, why: null, anyway: null }
  const words = checkAnswerWords(answer, checkName(paymentCheckNumber(paid, answer.check)))
  return held(words.say, `The release waits ${words.wait}.`, words.tone === 'red' ? 'red' : 'amber', releasePressWhy(answer), words.wait === 'until then' ? answer.clearsYmd : null)
}

/**
 * True while the job's last payment is a check a release cannot rest on yet: the bank has not cleared it, or its
 * deposits are still being read or could not be read. A confirmation of the funds stands for a check that has not
 * come back, as it does in the gate.
 */
function lastCheckWaits(input: { open: number; payments: ReadonlyArray<LienPayoffPayment>; todayYmd: string; bank?: ReadonlyArray<BankCheck> | null; funds?: FundsConfirmed | null }): boolean {
  const paid = lastPayment(input.payments)
  if (!paid || !isCheckPayment(paid)) return false
  if (!input.bank && releaseNeedsBank(input.open, input.payments, input.todayYmd)) return true
  const answer = paymentCheckAnswer(paid, input.bank ?? [], input.todayYmd)
  if (answer.cleared) return false
  return !(input.funds && answer.state !== 'came_back' && answer.state !== 'unread')
}

/** Under the dead presses while a check holds the release (v2.9092): when they open, in one sentence. */
function releasePressWhy(answer: CheckAnswer): string {
  const opens = 'Print, download and save open'
  if (answer.state === 'came_back') return `${opens} once a payment holds.`
  if (answer.state === 'unread') return `${opens} once the check is deposited again and clears.`
  // No deposit at the bank: no clock runs, so no day can be named (#477).
  if (answer.state === 'no_deposit') return `${opens} once the bank shows the check and its seven days pass.`
  if ((answer.state === 'posted' || answer.state === 'at_bank') && answer.clearsYmd) return `${opens} ${val('day', formatYmdMonthDay(answer.clearsYmd))}, once the check clears.`
  return `${opens} once the bank posts the check and it clears.`
}

/**
 * For the Lien window's head (#477, finding 810): the release this job would owe is held because the job keeps no
 * payment, with nothing open on its bills. The same rule as the tab's gate, so the head and the tab cannot disagree.
 */
export function releaseHasNoPayment(open: number, payments: ReadonlyArray<LienPayoffPayment>): boolean {
  return !(Math.round((Number(open) || 0) * 100) / 100 > 0.004) && !lastPayment(payments)
}

/**
 * For the Lien window's head (v2.9092): whether the release this job owes waits on a check the bank has not cleared,
 * and until when. The same rule as the tab's own gate, read for someone who may not release early, so the head and
 * the tab cannot disagree. Null when nothing holds it, or when money still open does (the head then reads unpaid).
 */
export function releaseWaitsOnCheck(input: { open: number; payments: ReadonlyArray<LienPayoffPayment>; todayYmd: string; bank?: ReadonlyArray<BankCheck> | null; funds?: FundsConfirmed | null }): { ymd: string | null } | null {
  const gate = releaseMoneyGate({ ...input, anywayReason: '', mayReleaseAnyway: false })
  return gate.hold && gate.why === 'check' ? { ymd: gate.waitsUntilYmd ?? null } : null
}

/**
 * What a saved release says when the bank sent back the check behind the job's last payment (#435, piece 6), with
 * its values marked. Null when that money stands. While the bank's deposits are unread only the case's mark speaks.
 */
export function releaseMoneyBackWords(input: { recorded: boolean; payments: ReadonlyArray<LienPayoffPayment>; bank: ReadonlyArray<BankCheck> | null | undefined; todayYmd: string; mark?: ReleaseMoneyBackMark | null; open?: number }): string | null {
  const paid = lastPayment(input.payments)
  const answer = paid && input.bank ? paymentCheckAnswer(paid, input.bank, input.todayYmd) : null
  const byBank = paid && answer && releaseOnReturnedCheck(answer) ? checkAnswerWords(answer, checkName(paymentCheckNumber(paid, answer.check))).say : null
  // The mark Accounts Receivable's case left (`payoffReturned.ts`): it speaks once the payment is off the job, until a payment holds.
  const byMark = !byBank && input.mark && releaseMarkHolds(input.mark, { open: input.open ?? 0, lastPaidYmd: paid ? (paid.paid_on ?? '').slice(0, 10) : null, check: answer }) ? releaseMarkWords(input.mark) : null
  const said = byBank ?? byMark
  if (!said) return null
  return input.recorded ? `${said} The county’s record stands. Ask counsel.` : `Do not record this release. ${said}`
}

/**
 * Why a saved release's print is held, or null (v2.9222, finding 814). It is the hold Payoffs' row and the day's run
 * already keep (`lienReleaseRun.ts`), which the tab did not read: its print stayed live and its line still said to
 * sign and record. A check that came back holds it, and so do bills that owe again, unless the release went out with
 * money open on a reason. The county's record stands whatever the money does, so a recorded release is never held.
 */
export function releaseSavedHold(input: { recorded: boolean; open: number; fields: unknown; cameBack: boolean }): { kind: 'came_back' | 'short'; why: string } | null {
  if (input.recorded) return null
  if (input.cameBack) return { kind: 'came_back', why: RELEASE_OF_RECORD_WORDS.heldCameBack }
  const f = input.fields && typeof input.fields === 'object' && !Array.isArray(input.fields) ? (input.fields as Record<string, unknown>) : {}
  const anyway = typeof f.releasedUnpaidReason === 'string' && f.releasedUnpaidReason.trim() !== ''
  if (input.open > 0.004 && !anyway) return { kind: 'short', why: `Held. ${val('money', moneyWords(input.open))} is open on this job’s bills again. ${RELEASE_OF_RECORD_WORDS.heldShortNext}` }
  return null
}

/**
 * The fields a release saves: the paper's own, the affidavit it releases, and the reason it went out anyway. The
 * reason is `releasedUnpaidReason` when money was still open, and `releasedBeforeClearedReason` when the bills read
 * paid by a check the bank had not cleared. A release let go on a confirmation of the funds carries it as
 * `releasedOnConfirmedFunds`, so the paper's row says whose word it rested on.
 */
export function releaseSaveFields(paper: Record<string, unknown>, affidavitId: string, anywayReason: string, why: 'open' | 'check' | null = 'open', funds: FundsConfirmed | null = null, override: ReleaseOverrideRecord | null = null): Record<string, unknown> {
  // The office's override (#477) is kept whole beside its reason: the database asks for both, and for the same words.
  const reason = override && why === 'open' ? override.reason : anywayReason.trim()
  return {
    ...paper,
    releasesFilingId: affidavitId,
    ...(reason && why ? { [why === 'check' ? 'releasedBeforeClearedReason' : 'releasedUnpaidReason']: reason } : {}),
    ...(override && why === 'open' ? { [RELEASE_OVERRIDE_FIELD]: override } : {}),
    ...(funds ? { releasedOnConfirmedFunds: { by: funds.by, name: funds.name, at: funds.at, note: funds.note } } : {}),
  }
}

/**
 * Why the paper's payment date cannot go out, or null (v2.9179). The release swears payment *as of* this day, and the
 * tab printed and saved it unchecked: cleared, the paper read *as of —*, and a day still to come was taken. A saved
 * release cannot be corrected, only voided and made again, so the date is held here before the print and the save.
 */
export function releasePaymentDayCheck(day: string, todayYmd: string): string | null {
  const ymd = (day ?? '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return RELEASE_OF_RECORD_WORDS.payDayMissing
  return ymd > todayYmd ? RELEASE_OF_RECORD_WORDS.payDayFuture : null
}

/**
 * The payment date the tab shows (v2.9216, finding 811's rest): the day a person typed, or else the last payment's own
 * day read from the job as it stands now. Until then the date was set once when the window opened, so a payment
 * recorded with the window open left it on today while the money line named the real day.
 */
export function releasePaymentDateShown(typed: string | null, payments: ReadonlyArray<LienPayoffPayment>, todayYmd: string): string {
  return typed ?? releasePaymentDay(payments, todayYmd)
}

/** What marks a payment date as kept for one lien: the question is asked once for a lien and a day. */
export function releasePaymentDayKey(affidavitId: string, day: string): string {
  return `${affidavitId}:${(day ?? '').trim()}`
}

/**
 * The question a payment date before the lien was filed owes, or null (v2.9216). The owner's answer of 2026-12-02:
 * asked once, then taken, because the app counts days and does not judge the law. A date the check above refuses
 * asks nothing, and a date already kept for this lien asks nothing more.
 */
export function releasePaymentDayAsk(day: string, lienFiledYmd: string | null | undefined, kept: boolean): string | null {
  const ymd = (day ?? '').trim()
  const filed = (lienFiledYmd ?? '').slice(0, 10)
  if (kept || !filed || !/^\d{4}-\d{2}-\d{2}$/.test(ymd) || ymd >= filed) return null
  return `This date is before the lien was filed, ${val('day', formatYmdMonthDay(filed))}. Keep it if it is right.`
}

/** Whether a payment date stands before its lien's filed day, kept or not: the tab says so under a kept date. */
export function releasePaymentDayBeforeLien(day: string, lienFiledYmd: string | null | undefined): boolean {
  return releasePaymentDayAsk(day, lienFiledYmd, false) != null
}

/** Whether a saved release's paper may still be corrected: until the county's day is kept on its row (v2.9219). */
export function releaseCorrectable(release: { filed_at?: string | null; voided_at?: string | null }): boolean {
  return !release.filed_at && !release.voided_at
}

/** The payment date a saved release's paper swears, as its row keeps it. */
export function releaseSavedPaymentDay(fields: unknown): string {
  const kept = fields && typeof fields === 'object' && !Array.isArray(fields) ? (fields as Record<string, unknown>).paymentDate : null
  return typeof kept === 'string' ? kept.slice(0, 10) : ''
}

/** A corrected payment date as the row's new `fields`: every other fact the row keeps is left as it is. */
export function releasePaymentDatePatch(fields: unknown, day: string): Record<string, unknown> {
  const base = fields && typeof fields === 'object' && !Array.isArray(fields) ? { ...(fields as Record<string, unknown>) } : {}
  base.paymentDate = day.trim()
  return base
}

/** The database's rule that ties one live release to one lien (finding 817, v2.9240, migration `20261203043643`). */
export const ONE_LIVE_RELEASE_INDEX = 'job_lien_filings_one_live_release_idx'

/** Whether a failed save was refused by that rule: a second live release for a lien that has one. */
export function isOneLiveReleaseRefusal(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const e = error as { code?: unknown; message?: unknown; details?: unknown }
  return String(e.code ?? '') === '23505' && `${String(e.message ?? '')} ${String(e.details ?? '')}`.includes(ONE_LIVE_RELEASE_INDEX)
}

/** The facts a release draws from the records, which a saved release can take again until the county records it (finding 812, v2.9238). */
export const RELEASE_RECORD_FACTS = ['county', 'ownerName', 'legalDescription', 'propertyAddress'] as const
export type ReleaseRecordFact = (typeof RELEASE_RECORD_FACTS)[number]

const PAPER_FACT_NAMES: Record<ReleasePaperKey, string> = {
  county: 'the county',
  claimantCompany: 'the claimant',
  claimantPersonName: 'the signer',
  recordingNumber: 'the lien’s instrument number',
  filedDate: 'the day the lien was filed',
  legalDescription: 'the legal description',
  propertyAddress: 'the property address',
  ownerName: 'the owner of record',
  paymentDate: 'the payment date',
}

/** A record fact's label on its line: *Owner of record*. */
export const RELEASE_RECORD_FACT_LABELS: Record<ReleaseRecordFact, string> = { county: 'County', ownerName: 'Owner of record', legalDescription: 'Legal description', propertyAddress: 'Property address' }

export type ReleaseRecordDrift = { key: ReleaseRecordFact; saved: string; record: string }

/**
 * Where the records now say something else than the saved paper. A record that holds nothing never counts: taking
 * it would put a blank line on a paper that has the fact. A fact the row does not keep at all never counts either:
 * the print draws that one from the record already.
 */
export function releaseRecordDrift(savedFields: unknown, record: Record<ReleaseRecordFact, string>): ReleaseRecordDrift[] {
  const saved = savedFields && typeof savedFields === 'object' && !Array.isArray(savedFields) ? (savedFields as Record<string, unknown>) : {}
  const out: ReleaseRecordDrift[] = []
  for (const key of RELEASE_RECORD_FACTS) {
    const now = (record[key] ?? '').trim()
    if (typeof saved[key] !== 'string') continue
    const kept = (saved[key] as string).trim()
    if (now && now !== kept) out.push({ key, saved: kept, record: now })
  }
  return out
}

/** The saved paper with the records' facts taken, as the row's new `fields`: every other fact the row keeps is left as it is. */
export function releaseRecordFactsPatch(fields: unknown, record: Record<ReleaseRecordFact, string>): Record<string, unknown> {
  const base = fields && typeof fields === 'object' && !Array.isArray(fields) ? { ...(fields as Record<string, unknown>) } : {}
  for (const d of releaseRecordDrift(base, record)) base[d.key] = d.record
  return base
}

/**
 * The line under **The paper** when it changed after its last print: *The payment date changed after this release
 * was printed Dec 2. Print it again before the notary signs.* Null when the print and the row agree.
 */
export function releaseReprintWords(fields: unknown): string | null {
  const changed = releasePaperChangedSincePrint(fields)
  const facts = releaseFacts(fields)
  if (changed.length === 0 || !facts.printed) return null
  const named = wordList(changed.map((k) => PAPER_FACT_NAMES[k]))
  const then = facts.notarizedYmd ? 'Print it again and have it notarized again.' : 'Print it again before the notary signs.'
  return `${named.charAt(0).toUpperCase()}${named.slice(1)} changed after this release was printed ${val('day', formatYmdMonthDay(releaseByYmd(facts.printed)))}. ${then}`
}

/** A fact the release prints as a blank line when its record holds nothing (finding 825, v2.9234), in the paper's order. */
export type ReleasePaperBlank = 'county' | 'owner' | 'legal' | 'address'

const PAPER_BLANK_NAMES: Record<ReleasePaperBlank, string> = { county: 'the county', owner: 'the owner of record', legal: 'the legal description', address: 'the property address' }

/**
 * The property facts a release would print as a blank line. A saved release prints as it was saved, so the tab asks
 * this of a release still to save, while the facts can still be fixed on their own records.
 */
export function releasePaperBlanks(paper: { county: string; ownerName: string; legalDescription: string; propertyAddress: string }): ReleasePaperBlank[] {
  const blank = (v: string) => !(v ?? '').trim()
  return [
    ...(blank(paper.county) ? (['county'] as const) : []),
    ...(blank(paper.ownerName) ? (['owner'] as const) : []),
    ...(blank(paper.legalDescription) ? (['legal'] as const) : []),
    ...(blank(paper.propertyAddress) ? (['address'] as const) : []),
  ]
}

function wordList(words: ReadonlyArray<string>): string {
  return words.length <= 2 ? words.join(' and ') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`
}

/**
 * The blanks named above the presses, and where each is fixed. Null with none. It names and does not hold: the lien's
 * instrument number is what the county releases against, and a release that is owed must not wait on an address book.
 */
export function releasePaperBlanksWords(blanks: ReadonlyArray<ReleasePaperBlank>): string | null {
  if (blanks.length === 0) return null
  const one = blanks.length === 1
  const named = `The paper has a blank line for ${wordList(blanks.map((b) => PAPER_BLANK_NAMES[b]))}.`
  const property = blanks.some((b) => b !== 'address') ? ' Property facts are fixed in the customer’s address book.' : ''
  const address = blanks.includes('address') ? ' The property address is the job’s own address.' : ''
  return `${named}${property}${address} Fix ${one ? 'it' : 'them'} before you print, or the release prints with ${one ? 'the line' : 'the lines'} blank.`
}

/** Why a recorded day cannot be kept, or null. */
export function releaseStampDayCheck(day: string, lienFiledYmd: string, todayYmd: string): string | null {
  if (!day) return null
  if (day > todayYmd) return RELEASE_OF_RECORD_WORDS.futureDay
  if (lienFiledYmd && day < lienFiledYmd.slice(0, 10)) return RELEASE_OF_RECORD_WORDS.beforeLien
  return null
}

/**
 * The county's stamp as a patch for the release row. `day` '' takes the recorded day back off; `instrument` ''
 * clears the number. A part left out is left alone.
 */
export function releaseStampPatch(release: Pick<LienPayoffRelease, 'fields'>, change: { instrument?: string; day?: string }): { filed_at?: string | null; fields?: Record<string, unknown> } {
  const patch: { filed_at?: string | null; fields?: Record<string, unknown> } = {}
  if (change.day !== undefined) patch.filed_at = change.day.trim() || null
  if (change.instrument !== undefined) {
    const base = release.fields && typeof release.fields === 'object' ? { ...(release.fields as Record<string, unknown>) } : {}
    const number = change.instrument.trim()
    if (number) base.releaseInstrument = number
    else delete base.releaseInstrument
    patch.fields = base
  }
  return patch
}

/** The recorded release in one line, its values marked: *Released. The county recorded it Dec 3 as 2026-0431955.* */
export function releaseRecordedSentence(release: Pick<LienPayoffRelease, 'fields' | 'filed_at'>): string | null {
  if (!release.filed_at) return null
  const day = val('day', formatYmdMonthDay(release.filed_at))
  const instrument = releaseOwnInstrument(release)
  return instrument ? `Released. The county recorded it ${day} as ${val('instrument', instrument)}.` : `Released. The county recorded it ${day}.`
}
