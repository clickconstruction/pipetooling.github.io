/**
 * What the window asks before a payment is deleted (punch list #481, finding 807). On Pay run, a row's note icon
 * opens **Payment details**, and **Delete** beside a payment deleted it at once and asked nothing. A stray press
 * took a real payment off a person's pay. Now the press opens a confirm window. Its words name the amount, the
 * person and the week, and its button says **Delete payment**. The window is red, so it opens on Cancel and a
 * stray Enter keeps the payment.
 *
 * Pure. The day paid is the local calendar day, the same day the list beside the press shows. Days are written
 * from their own parts, never through the runtime's locale, so the words are the same on every device and in tests.
 */

import { formatCurrency } from '../format'
import type { ConfirmDialogOptions } from '../confirmDialogPress'
import { localYmdFromDate } from '../payStubPayments'

/** What the confirm button says. The render test and the window read the same words. */
export const PAY_STUB_PAYMENT_DELETE_LABEL = 'Delete payment'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

type DayParts = { year: number; month: number; day: number }

/** A `YYYY-MM-DD` day's parts, or null when it is not a real calendar day. */
function dayParts(ymd: string | null | undefined): DayParts | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd ?? '')
  if (!m) return null
  const year = Number(m[1])
  const month = Number(m[2])
  const day = Number(m[3])
  if (month < 1 || month > 12 || day < 1) return null
  // Day 0 of the next month is this month's last day.
  if (day > new Date(year, month, 0).getDate()) return null
  return { year, month, day }
}

const monthDay = (d: DayParts): string => `${MONTHS[d.month - 1] ?? ''} ${d.day}`
const monthDayYear = (d: DayParts): string => `${monthDay(d)}, ${d.year}`

/**
 * A pay week in words: `Jul 19 to Jul 25, 2026`, and `Dec 27, 2026 to Jan 2, 2027` across a new year. One day
 * alone when only one can be read, and `''` when neither can.
 */
export function payWeekWords(periodStartYmd: string | null | undefined, periodEndYmd: string | null | undefined): string {
  const start = dayParts(periodStartYmd)
  const end = dayParts(periodEndYmd)
  if (start && end) {
    return start.year === end.year ? `${monthDay(start)} to ${monthDayYear(end)}` : `${monthDayYear(start)} to ${monthDayYear(end)}`
  }
  const one = start ?? end
  return one ? monthDayYear(one) : ''
}

/** The local calendar day a payment was made, in words (`Jul 28, 2026`), or `''` when the time cannot be read. */
export function paymentDayWords(paidAt: string | null | undefined): string {
  if (!paidAt) return ''
  const at = new Date(paidAt)
  if (Number.isNaN(at.getTime())) return ''
  const parts = dayParts(localYmdFromDate(at))
  return parts ? monthDayYear(parts) : ''
}

export type PayStubPaymentDeleteAskInput = {
  /** The payment's amount in dollars. */
  amount: number
  /** When the payment was made (`pay_stub_payments.paid_at`). */
  paidAt: string | null | undefined
  /** Whose pay report the payment is on. */
  personName: string | null | undefined
  periodStart: string | null | undefined
  periodEnd: string | null | undefined
}

/**
 * The confirm window for one payment's Delete. The first sentence names the amount, the day paid and the person,
 * and the second the week, each left out when it cannot be read. The rest says what stays and how to put the
 * payment back.
 */
export function payStubPaymentDeleteAsk(input: PayStubPaymentDeleteAskInput): ConfirmDialogOptions {
  const amount = Number.isFinite(input.amount) ? input.amount : 0
  const money = `$${formatCurrency(amount)}`
  const day = paymentDayWords(input.paidAt)
  const person = (input.personName ?? '').trim()
  const week = payWeekWords(input.periodStart, input.periodEnd)

  let first = `This deletes the ${money} payment`
  if (day) first += ` of ${day}`
  if (person) first += ` to ${person}`
  first += '.'
  const forWeek = week ? ` It was for the week of ${week}.` : ''

  return {
    title: 'Delete this payment?',
    message: `${first}${forWeek} The pay report stays. Its balance goes up by ${money}. To put the payment back, record it again.`,
    confirmLabel: PAY_STUB_PAYMENT_DELETE_LABEL,
    danger: true,
  }
}
