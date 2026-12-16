/**
 * Which queued paid emails no longer hold (finding 986, v2.9421): the sender's rule, on made-up rows.
 */
import { describe, expect, it } from 'vitest'
import { PAID_ROW_SKIP, judgePaidQueueRows, paidQueueRowSkip } from '../../supabase/functions/_shared/paidJobEmailSkip'

type Payment = { amount: number; payment_date: string | null; method: string | null }
const payload = (status: string | null | undefined, payments: Payment[], lastAt: string | null) => ({
  job: { id: 'job-1', display_number: 'ZZ1', job_name: 'ZZ Test job', job_address: null, customer_name: null, status, service_type_name: null },
  money: { revenue: 100, payments, payments_total: payments.reduce((s, p) => s + p.amount, 0), last_payment: lastAt ? { amount: payments[payments.length - 1]?.amount ?? 0, at: lastAt } : null },
})
const check: Payment = { amount: 100, payment_date: '2026-12-06', method: 'check' }
const QUEUED = '2026-12-07T02:53:05.100Z'

describe('paidQueueRowSkip', () => {
  it('mails paid in full while the job reads paid', () => {
    expect(paidQueueRowSkip('paid_in_full', QUEUED, payload('paid', [check], QUEUED))).toBeNull()
  })

  it('skips paid in full once the job no longer reads paid', () => {
    expect(paidQueueRowSkip('paid_in_full', QUEUED, payload('billed', [], null))).toBe(PAID_ROW_SKIP.notPaid)
    expect(paidQueueRowSkip('paid_in_full', QUEUED, payload('billed', [check], QUEUED))).toBe(PAID_ROW_SKIP.notPaid)
  })

  it('reads an older payload with no status as paid', () => {
    expect(paidQueueRowSkip('paid_in_full', QUEUED, payload(undefined, [check], QUEUED))).toBeNull()
    expect(paidQueueRowSkip('paid_in_full', QUEUED, payload(null, [check], QUEUED))).toBeNull()
  })

  it('mails a payment whose row and payment carry the same time', () => {
    expect(paidQueueRowSkip('payment', QUEUED, payload('billed', [check], QUEUED))).toBeNull()
    // The payment may be stamped a moment before the row.
    expect(paidQueueRowSkip('payment', QUEUED, payload('billed', [check], '2026-12-07T02:53:03.000Z'))).toBeNull()
  })

  it('skips a payment row when the job holds no payment', () => {
    expect(paidQueueRowSkip('payment', QUEUED, payload('billed', [], null))).toBe(PAID_ROW_SKIP.noPayment)
  })

  it('skips a payment row when the newest payment is older than the row', () => {
    // Two payments were made and the second was taken off: the first is the newest left.
    expect(paidQueueRowSkip('payment', QUEUED, payload('billed', [check], '2026-12-01T15:00:00.000Z'))).toBe(PAID_ROW_SKIP.paymentGone)
  })

  it('mails as before when a time cannot be read', () => {
    expect(paidQueueRowSkip('payment', null, payload('billed', [check], '2026-12-01T15:00:00.000Z'))).toBeNull()
    expect(paidQueueRowSkip('payment', QUEUED, payload('billed', [check], 'not a time'))).toBeNull()
    expect(paidQueueRowSkip('payment', QUEUED, payload('billed', [check], null))).toBeNull()
  })
})

describe('judgePaidQueueRows', () => {
  const kindOf = (r: { kind: 'paid_in_full' | 'payment' | 'ready_to_bill' }) => r.kind
  const row = (id: string, job: string, kind: 'paid_in_full' | 'payment' | 'ready_to_bill') => ({ id, job_ledger_id: job, kind, queued_at: QUEUED })

  it('skips both rows of a payment that was taken off', () => {
    const rows = [row('a', 'job-1', 'payment'), row('b', 'job-1', 'paid_in_full')]
    const out = judgePaidQueueRows(rows, kindOf, new Map([['job-1', payload('billed', [], null)]]))
    expect(out.kept).toEqual([])
    expect(out.skipped).toEqual([
      { id: 'a', reason: PAID_ROW_SKIP.noPayment },
      { id: 'b', reason: PAID_ROW_SKIP.notPaid },
    ])
  })

  it('keeps the payment row of a job that left paid with its payment standing', () => {
    const rows = [row('a', 'job-1', 'payment'), row('b', 'job-1', 'paid_in_full')]
    const out = judgePaidQueueRows(rows, kindOf, new Map([['job-1', payload('billed', [check], QUEUED)]]))
    expect(out.kept.map((r) => r.id)).toEqual(['a'])
    expect(out.skipped).toEqual([{ id: 'b', reason: PAID_ROW_SKIP.notPaid }])
  })

  it('never judges a ready to bill row, and keeps a row whose job could not be read', () => {
    const rows = [row('a', 'job-1', 'ready_to_bill'), row('b', 'job-2', 'paid_in_full')]
    const out = judgePaidQueueRows(rows, kindOf, new Map([['job-1', payload('billed', [], null)]]))
    expect(out.kept.map((r) => r.id)).toEqual(['a', 'b'])
    expect(out.skipped).toEqual([])
  })
})
