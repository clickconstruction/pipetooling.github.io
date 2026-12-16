/**
 * What a payoff keeps on a filed lien (punch list #435, piece 4): the day a release was asked for in writing, and a
 * leader's, a controller's or a dev's word that the bank confirmed the funds. Both live in the `fields` the
 * affidavit row already saves (`job_lien_filings`, kind `affidavit`), one per lien, as a release keeps its link and
 * its own instrument number (`lienReleaseOfRecord.ts`). The pick answered on 2026-11-26 over the card's small table:
 * a written request and a release are per lien in the Code (§ 53.152), and the check is already named by the
 * payment rows' number, day and note. A later piece may lift them into columns. No migration.
 *
 * Since v2.9484 (finding 1007) a confirmation names the payment it was given for and counts for that payment alone:
 * `fundsForPayment` is the one rule, and every reader asks it against the job's last payment.
 *
 * Pure; tested beside it. The writes are `lienPayoffCardIo.ts`, the readers `lienPayoff.ts`, `lienPayoffCard.ts`
 * and `lienReleaseOfRecord.ts`.
 */
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import { val } from '../valuesInPlace'
import { formatYmdMonthDay } from './billedExpectedPay'

/**
 * Who said the bank confirmed the funds, when, and what the bank said. `paymentId` names the payment the word was
 * given for (finding 1007): the bank spoke of one check, so the word counts for that payment and no other. A
 * confirmation kept before the payment was named carries none (`fundsForPayment`).
 */
export type FundsConfirmed = { by: string; name: string; at: string; note: string; paymentId?: string }

export const PAYOFF_FIELD_KEYS = { asked: 'releaseAskedYmd', funds: 'fundsConfirmed' } as const

export type PayoffNote = {
  /** The day a release was asked for in writing, or ''. */
  askedYmd: string
  funds: FundsConfirmed | null
}

const isYmd = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)

const asObject = (fields: unknown): Record<string, unknown> => (fields && typeof fields === 'object' && !Array.isArray(fields) ? { ...(fields as Record<string, unknown>) } : {})

/** The confirmation as the row holds it, or null when the row holds none or a broken one. */
export function readFundsConfirmed(raw: unknown): FundsConfirmed | null {
  if (!raw || typeof raw !== 'object') return null
  const f = raw as Record<string, unknown>
  const at = typeof f.at === 'string' ? f.at : ''
  if (!at) return null
  const paymentId = typeof f.paymentId === 'string' ? f.paymentId.trim() : ''
  return { by: typeof f.by === 'string' ? f.by : '', name: typeof f.name === 'string' ? f.name.trim() : '', at, note: typeof f.note === 'string' ? f.note.trim() : '', ...(paymentId ? { paymentId } : {}) }
}

/**
 * The confirmation, when it counts for this payment, or null (finding 1007). The bank's word was about one check.
 * So a confirmation that names its payment counts for that payment alone: once the payment is off the job, or a
 * later one is the job's last, it says nothing. A confirmation kept before the payment was named counts only for a
 * payment dated on or before the day the word was given, since the bank cannot have spoken of a later check.
 */
export function fundsForPayment(funds: FundsConfirmed | null | undefined, payment: { id?: string | null; paid_on: string | null } | null | undefined): FundsConfirmed | null {
  if (!funds || !payment) return null
  if (funds.paymentId) return payment.id === funds.paymentId ? funds : null
  const paidYmd = (payment.paid_on ?? '').slice(0, 10)
  if (!isYmd(paidYmd)) return null
  return paidYmd <= calendarYmdInAppTzFromIso(funds.at) ? funds : null
}

/** The two facts off an affidavit row's `fields`. */
export function payoffNote(fields: unknown): PayoffNote {
  const f = asObject(fields)
  const asked = f[PAYOFF_FIELD_KEYS.asked]
  return { askedYmd: isYmd(asked) ? asked : '', funds: readFundsConfirmed(f[PAYOFF_FIELD_KEYS.funds]) }
}

export type PayoffFieldsChange = {
  /** '' takes the day off. Left out, the day is left alone. */
  askedYmd?: string
  /** Null takes the confirmation off. Left out, it is left alone. */
  funds?: FundsConfirmed | null
}

/** The row's `fields` with the change in it and every other field kept. */
export function payoffFieldsPatch(fields: unknown, change: PayoffFieldsChange): Record<string, unknown> {
  const out = asObject(fields)
  if (change.askedYmd !== undefined) {
    const day = change.askedYmd.trim()
    if (isYmd(day)) out[PAYOFF_FIELD_KEYS.asked] = day
    else delete out[PAYOFF_FIELD_KEYS.asked]
  }
  if (change.funds !== undefined) {
    if (change.funds) out[PAYOFF_FIELD_KEYS.funds] = { by: change.funds.by, name: change.funds.name, at: change.funds.at, note: change.funds.note, ...(change.funds.paymentId ? { paymentId: change.funds.paymentId } : {}) }
    else delete out[PAYOFF_FIELD_KEYS.funds]
  }
  return out
}

/** A confirmation as the press makes it: who pressed, when, what the bank said, and the payment it was said of. */
export function fundsConfirmedNow(who: { id: string; name: string }, note: string, atIso: string, paymentId: string | null = null): FundsConfirmed {
  return { by: who.id, name: who.name.trim(), at: atIso, note: note.trim(), ...(paymentId ? { paymentId } : {}) }
}

/** *Alex Rivera confirmed the funds Nov 26.*, with its values marked. The name falls back to *A leader*. */
export function fundsConfirmedWords(funds: FundsConfirmed): string {
  const day = formatYmdMonthDay(calendarYmdInAppTzFromIso(funds.at))
  return `${val('who', funds.name || 'A leader')} confirmed the funds ${val('day', day)}.`
}
