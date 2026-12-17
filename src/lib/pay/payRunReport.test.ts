import { describe, expect, it } from 'vitest'
import { payRunDelayWords, payRunReportFigures, payRunRowStateWords } from './payRunReport'
import type { PayStubPaymentRow } from '../payStubPayments'
import type { PayStubAdditionalLineRow, PayStubDeductionRow } from '../payStubDeductions'

const report = { gross_pay: 1000, period_end: '2026-07-25', paid_at: null, paid_note: null }
const noon = (d: number) => new Date(2026, 6, d, 12).toISOString()
const payment = (id: string, amount: number, paid_at: string): PayStubPaymentRow => ({ id, pay_stub_id: 's', amount, paid_at, memo: null, created_at: null, created_by: null })
const less = { id: 'd', pay_stub_id: 's', amount: 100, source: 'manual', person_offset_id: null, description: 'Tool', created_at: null, created_by: null } as PayStubDeductionRow
const extra = { id: 'a', pay_stub_id: 's', description: 'Bonus', quantity: 1, rate: 50, line_total: 50, created_at: null, created_by: null } as PayStubAdditionalLineRow
const read = (over: Partial<Parameters<typeof payRunReportFigures>[0]> = {}) =>
  payRunReportFigures({ report, payments: [], deductions: [], additional: [], todayYmd: '2026-07-30', ...over })

describe('payRunReportFigures', () => {
  it('takes Less off, adds Additional, and leaves what has not been sent', () => {
    const f = read({ deductions: [less], additional: [extra], payments: [payment('p', 300, noon(28))] })
    expect(f).toMatchObject({ less: 100, additional: 50, net: 950, paid: 300, remaining: 650, state: 'partial', hasPaymentDetails: true })
    expect(f.delay).toEqual({ kind: 'paid', days: 3 })
  })
  it('reads a report with nothing sent as unpaid, and counts the days', () => {
    const f = read({ payments: undefined, deductions: undefined, additional: undefined })
    expect(f).toMatchObject({ net: 1000, paid: 0, remaining: 1000, state: 'unpaid', lastPaidAt: null, hasPaymentDetails: false })
    expect(payRunRowStateWords(f)).toBe('Unpaid · 5d')
  })
  it('reads the latest payment, whatever the order the rows came in', () => {
    const f = read({ payments: [payment('b', 600, noon(29)), payment('a', 400, noon(27))] })
    expect(f.state).toBe('paid')
    expect(f.remaining).toBe(0)
    expect(f.lastPaidAt).toBe(noon(29))
    expect(payRunRowStateWords(f)).toBe('Paid')
  })
  it('never owes less than nothing when more was sent than the report', () => {
    expect(read({ payments: [payment('p', 1200, noon(28))] })).toMatchObject({ remaining: 0, state: 'paid' })
  })
  it('reads a report whose net came to nothing as paid', () => {
    expect(read({ deductions: [{ ...less, amount: 1000 }] })).toMatchObject({ net: 0, remaining: 0, state: 'paid' })
  })
  it('keeps the paid day of a report marked paid before payments had rows', () => {
    const f = read({ report: { ...report, paid_at: noon(26) } })
    expect(f).toMatchObject({ lastPaidAt: noon(26), hasPaymentDetails: true, state: 'unpaid' })
    expect(payRunRowStateWords(f)).toBe('Unpaid')
  })
})

describe('payRunDelayWords', () => {
  it('says the days in whole words', () => {
    expect(payRunDelayWords({ kind: 'none' })).toBeNull()
    expect(payRunDelayWords({ kind: 'outstanding', days: 0 })).toBe('The week ended today')
    expect(payRunDelayWords({ kind: 'outstanding', days: 1 })).toBe('1 day since the week ended')
    expect(payRunDelayWords({ kind: 'paid', days: 3 })).toBe('3 days after the week ended')
    expect(payRunDelayWords({ kind: 'paid', days: 0 })).toBe('The day the week ended')
    expect(payRunDelayWords({ kind: 'paid', days: -2 })).toBe('2 days before the week ended')
  })
})
