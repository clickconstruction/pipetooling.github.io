import { describe, expect, it } from 'vitest'
import { billsPaidLines, billsPaidSum, type BillsPaidBill, type BillsPaidJob, type BillsPaidPayment } from './billing/billsPaidDays'
import { buildMoneyInWeek, type MoneyInPayment, type MoneyInUnlinkedPayment, type MoneyInWeekInput } from './moneyInWeek'
import { isMoneyInTestPayment, moneyInWithoutTestRows, type MoneyInTestFacts } from './moneyInTestRows'

/**
 * One Monday, read by both screens (punch list #440, piece 1). Four payments came in: a real Stripe payment, a
 * Stripe payment on a bill made in test mode, a Stripe payment on a ZZ test job, and a check typed onto a ZZ test
 * job that no deposit carries yet. Made-up names throughout.
 */
const TODAY = '2026-10-26'

type Row = { id: string; jobId: string; billId: string | null; usd: number; note: string | null; paymentType: string }
const ROWS: Row[] = [
  { id: 'p-real', jobId: 'j-real', billId: 'b-real', usd: 1200, note: 'Stripe', paymentType: 'Card' },
  { id: 'p-test-bill', jobId: 'j-real', billId: 'b-test', usd: 50, note: 'Stripe', paymentType: 'Card' },
  { id: 'p-zz-job', jobId: 'j-zz', billId: 'b-zz', usd: 75, note: 'Stripe', paymentType: 'Card' },
  { id: 'p-zz-check', jobId: 'j-zz', billId: null, usd: 300, note: null, paymentType: 'Check' },
]

const jobs = new Map<string, BillsPaidJob>([
  ['j-real', { id: 'j-real', hcp_number: null, click_number: 'Z101', job_name: 'Harlow kitchen', customer_name: 'Harlow Homes' }],
  ['j-zz', { id: 'j-zz', hcp_number: null, click_number: 'Z102', job_name: 'ZZ Test walk', customer_name: 'ZZ Test customer' }],
])
const bills = new Map<string, BillsPaidBill>([
  ['b-real', { id: 'b-real', jobId: 'j-real', amount: 1200, status: 'paid' }],
  ['b-test', { id: 'b-test', jobId: 'j-real', amount: 50, status: 'paid', stripeMode: 'test' }],
  ['b-zz', { id: 'b-zz', jobId: 'j-zz', amount: 75, status: 'paid' }],
])

/** The rows as By day paid reads them. */
const paidPayments: BillsPaidPayment[] = ROWS.map((r) => ({ id: r.id, billId: r.billId, jobId: r.jobId, amount: r.usd, paidOn: TODAY, createdAtIso: `${TODAY}T15:00:00Z`, paymentType: r.paymentType, note: r.note, referenceNumber: null, bankTransactionId: null, stripeCreditNoteId: null }))

/** The same rows as Money in reads them: every payment, and the check no deposit carries yet in the drawer's list. */
const moneyPayments: MoneyInPayment[] = ROWS.map((r) => ({ paymentId: r.id, jobId: r.jobId, usd: r.usd, paidOnYmd: TODAY, paymentType: r.paymentType, note: r.note, referenceNumber: null, payerName: jobs.get(r.jobId)?.customer_name ?? '', bankTransactionId: null }))
const moneyUnlinked: MoneyInUnlinkedPayment[] = ROWS.filter((r) => r.note == null).map((r) => ({ paymentId: r.id, jobId: r.jobId, usd: r.usd, paidOnYmd: TODAY, paymentType: r.paymentType, referenceNumber: null, payerName: 'ZZ Test customer' }))

const facts: MoneyInTestFacts = {
  billOfPayment: new Map(ROWS.flatMap((r) => (r.billId ? [[r.id, r.billId] as const] : []))),
  bills,
  jobs,
}

const week = (lists: { payments: MoneyInPayment[]; unlinked: MoneyInUnlinkedPayment[] }) => {
  const input: MoneyInWeekInput = { ...lists, deposits: [], linkedDeposits: new Map(), returns: [], unbankedCount: 0, pile: [], claims: null, stripeOpenInvoiceIds: new Set<string>(), payout: null, todayYmd: TODAY }
  return buildMoneyInWeek(input)
}

describe('a test payment is no money, on either screen (punch list #440, piece 1)', () => {
  it('names the three tests and leaves the real payment', () => {
    expect(moneyPayments.filter((p) => isMoneyInTestPayment(p, facts)).map((p) => p.paymentId)).toEqual(['p-test-bill', 'p-zz-job', 'p-zz-check'])
  })

  it('Money in and By day paid give one figure for the day, and it is the real payment alone', () => {
    const paid = billsPaidSum(billsPaidLines({ payments: paidPayments, bills, jobs }).filter((l) => l.ymd === TODAY))
    const view = week(moneyInWithoutTestRows({ payments: moneyPayments, unlinked: moneyUnlinked }, facts))
    const monday = view.days.find((d) => d.ymd === TODAY)
    expect(paid).toEqual({ payments: 1, total: 1200 })
    expect(monday?.landedUsd).toBe(paid.total)
    expect(monday?.rows.filter((r) => r.kind === 'landed').map((r) => r.key)).toEqual(['landed:p-real'])
  })

  it('keeps a test check out of the drawer too', () => {
    expect(week(moneyInWithoutTestRows({ payments: moneyPayments, unlinked: moneyUnlinked }, facts)).drawer.count).toBe(0)
  })

  it('holds the figures apart without the rule: this is the difference the rule closes', () => {
    const before = week({ payments: moneyPayments, unlinked: moneyUnlinked })
    expect(before.days.find((d) => d.ymd === TODAY)?.landedUsd).toBe(1325)
    expect(before.drawer.count).toBe(1)
  })
})

describe('moneyInWithoutTestRows', () => {
  it('passes every payment through when nothing says test, and when the facts did not read', () => {
    const none: MoneyInTestFacts = { billOfPayment: new Map(), bills: new Map(), jobs: new Map() }
    const out = moneyInWithoutTestRows({ payments: moneyPayments, unlinked: moneyUnlinked }, none)
    expect(out.payments).toEqual(moneyPayments)
    expect(out.unlinked).toEqual(moneyUnlinked)
  })

  it('reads a job by its own name or its customer’s, as the ZZ rule does', () => {
    const byCustomer: MoneyInTestFacts = { billOfPayment: new Map(), bills: new Map(), jobs: new Map([['j1', { job_name: 'Harlow bath', customer_name: 'zz test customer' }]]) }
    expect(isMoneyInTestPayment({ paymentId: 'p1', jobId: 'j1' }, byCustomer)).toBe(true)
    expect(isMoneyInTestPayment({ paymentId: 'p1', jobId: 'j2' }, byCustomer)).toBe(false)
    expect(isMoneyInTestPayment({ paymentId: 'p1', jobId: null }, byCustomer)).toBe(false)
  })

  it('reads a test-mode bill whatever the job', () => {
    const f: MoneyInTestFacts = { billOfPayment: new Map([['p1', 'b1']]), bills: new Map([['b1', { stripeMode: 'test' }]]), jobs: new Map() }
    expect(isMoneyInTestPayment({ paymentId: 'p1', jobId: 'j1' }, f)).toBe(true)
    expect(isMoneyInTestPayment({ paymentId: 'p2', jobId: 'j1' }, f)).toBe(false)
  })
})
