/**
 * One pay report as the Pay run reads it (punch list #516): what came off, what was added, what is left and how long
 * it has waited. The desktop table's row, the phone's row and the phone's sheet all read this one answer, so a
 * balance can never read one way at a desk and another on a phone. Pure.
 */
import {
  isPayStubFullyPaid,
  lastPayStubPaymentPaidAt,
  payStubPaymentDelay,
  remainingPayStubBalance,
  sumPayStubPaymentAmounts,
  type PayStubPaymentDelay,
  type PayStubPaymentRow,
} from '../payStubPayments'
import {
  stubNetPay,
  sumPayStubAdditionalAmounts,
  sumPayStubDeductionAmounts,
  type PayStubAdditionalLineRow,
  type PayStubDeductionRow,
} from '../payStubDeductions'

export type PayRunState = 'paid' | 'partial' | 'unpaid'

export type PayRunReportFigures = {
  less: number
  additional: number
  net: number
  paid: number
  remaining: number
  state: PayRunState
  /** The last payment's day. A report marked paid before payments had rows of their own has only `paid_at`. */
  lastPaidAt: string | null
  delay: PayStubPaymentDelay
  /** There is something in Payment details: a payment, an old note or an old paid day. */
  hasPaymentDetails: boolean
}

export function payRunReportFigures(input: {
  report: { gross_pay: number; period_end: string; paid_at: string | null; paid_note: string | null }
  payments: PayStubPaymentRow[] | undefined
  deductions: PayStubDeductionRow[] | undefined
  additional: PayStubAdditionalLineRow[] | undefined
  todayYmd: string
}): PayRunReportFigures {
  const { report, payments, deductions, additional, todayYmd } = input
  const less = sumPayStubDeductionAmounts(deductions)
  const added = sumPayStubAdditionalAmounts(additional)
  const net = stubNetPay(report.gross_pay, less, added)
  const paid = sumPayStubPaymentAmounts(payments)
  const lastPaidAt = lastPayStubPaymentPaidAt(payments) ?? report.paid_at
  return {
    less,
    additional: added,
    net,
    paid,
    remaining: remainingPayStubBalance(net, paid),
    state: isPayStubFullyPaid(net, paid) ? 'paid' : paid > 0 ? 'partial' : 'unpaid',
    lastPaidAt,
    delay: payStubPaymentDelay(report.period_end, lastPaidAt, todayYmd),
    hasPaymentDetails: (payments?.length ?? 0) > 0 || Boolean(report.paid_note?.trim()) || Boolean(report.paid_at),
  }
}

export const PAY_RUN_STATE_WORDS: Record<PayRunState, string> = { paid: 'Paid', partial: 'Partial', unpaid: 'Unpaid' }

/** The state's colour on the phone's row and sheet. Grey is a report nobody has paid yet. */
export const PAY_RUN_STATE_COLOR: Record<PayRunState, string> = {
  paid: 'var(--text-green-700)',
  partial: 'var(--text-amber-700)',
  unpaid: 'var(--text-muted)',
}

/** The phone row's small word under the amount: *Unpaid · 5d*, *Partial*, *Paid*. The days show only while nothing has been sent. */
export function payRunRowStateWords(f: Pick<PayRunReportFigures, 'state' | 'delay'>): string {
  const word = PAY_RUN_STATE_WORDS[f.state]
  return f.state === 'unpaid' && f.delay.kind === 'outstanding' ? `${word} · ${f.delay.days}d` : word
}

const days = (n: number): string => `${n} day${n === 1 ? '' : 's'}`

/** The sheet's line for the same days, in whole words. Null while the week is still running. */
export function payRunDelayWords(delay: PayStubPaymentDelay): string | null {
  if (delay.kind === 'none') return null
  if (delay.kind === 'outstanding') return delay.days === 0 ? 'The week ended today' : `${days(delay.days)} since the week ended`
  if (delay.days === 0) return 'The day the week ended'
  return delay.days > 0 ? `${days(delay.days)} after the week ended` : `${days(-delay.days)} before the week ended`
}
