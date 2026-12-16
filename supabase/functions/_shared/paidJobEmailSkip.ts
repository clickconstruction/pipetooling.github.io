/**
 * Which queued paid emails no longer hold (finding 986, v2.9421). A payment queues a `payment` row, and a job that
 * turns paid queues a `paid_in_full` row. Nothing took a row back when the payment was removed, and the sender mailed
 * without reading the job again. So a payment typed on the wrong job and taken off inside the timer's wait still
 * mailed *paid in full* to the staff lists.
 *
 * The sender reads these rules before it collapses a job's rows, on the payload it already loads. A skipped row is
 * stamped as the queue's other skips are: `sent_at` now, the reason in `error`, and nobody is mailed.
 */

import type { PaidJobEmailPayload } from './paidJobEmail.ts'

export type PaidQueueKind = 'paid_in_full' | 'payment'

export const PAID_ROW_SKIP = {
  notPaid: 'skipped: the job no longer reads paid',
  noPayment: 'skipped: the job holds no payment now',
  paymentGone: 'skipped: the payment behind this row is gone',
} as const

/**
 * A payment and its queue row are written in one transaction, so they carry the same time. A newest payment older
 * than the row by more than this is another payment: the one that queued the row is gone.
 */
export const PAYMENT_ROW_SLACK_MS = 5000

type Judged = Pick<PaidJobEmailPayload, 'job' | 'money'>

const ms = (iso: string | null | undefined): number | null => {
  if (!iso) return null
  const t = Date.parse(iso)
  return Number.isFinite(t) ? t : null
}

/** Why one queued row is skipped, or null when it still holds. A payload that cannot be read this way mails as before. */
export function paidQueueRowSkip(kind: PaidQueueKind, queuedAt: string | null | undefined, payload: Judged): string | null {
  if (kind === 'paid_in_full') {
    // An older payload carries no status and reads as paid.
    const status = payload.job?.status
    return typeof status === 'string' && status !== 'paid' ? PAID_ROW_SKIP.notPaid : null
  }
  const payments = payload.money?.payments
  if (Array.isArray(payments) && payments.length === 0) return PAID_ROW_SKIP.noPayment
  const newest = ms(payload.money?.last_payment?.at)
  const queued = ms(queuedAt)
  if (newest != null && queued != null && newest < queued - PAYMENT_ROW_SLACK_MS) return PAID_ROW_SKIP.paymentGone
  return null
}

/**
 * The rows that still hold and the rows to stamp as skipped. A row whose job has no payload here (its read failed)
 * is kept, so the sender meets the failure itself and counts the try.
 */
export function judgePaidQueueRows<R extends { id: string; job_ledger_id: string; queued_at?: string | null }>(
  rows: ReadonlyArray<R>,
  kindOf: (row: R) => PaidQueueKind | 'ready_to_bill',
  payloadByJob: ReadonlyMap<string, Judged>,
): { kept: R[]; skipped: Array<{ id: string; reason: string }> } {
  const kept: R[] = []
  const skipped: Array<{ id: string; reason: string }> = []
  for (const row of rows) {
    const kind = kindOf(row)
    const payload = kind === 'ready_to_bill' ? undefined : payloadByJob.get(row.job_ledger_id)
    const reason = kind !== 'ready_to_bill' && payload ? paidQueueRowSkip(kind, row.queued_at, payload) : null
    if (reason) skipped.push({ id: row.id, reason })
    else kept.push(row)
  }
  return { kept, skipped }
}
