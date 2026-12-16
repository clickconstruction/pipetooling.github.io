import { describe, expect, it } from 'vitest'
import { PAYROLL_VIEWS, PAY_OFFSETS_HREF, payrollViewFromParam, payrollViewParams } from './payrollViewSwitch'

describe('payrollViewFromParam', () => {
  it('reads the two named views, and Pay run for no name or an unknown one', () => {
    expect(payrollViewFromParam('ledger')).toBe('ledger')
    expect(payrollViewFromParam('payments')).toBe('payments')
    expect(payrollViewFromParam(null)).toBe('reports')
    expect(payrollViewFromParam('reports')).toBe('reports')
    expect(payrollViewFromParam('balances')).toBe('reports')
  })
})

describe('payrollViewParams', () => {
  const at = (query: string) => new URLSearchParams(query)

  it('names Balances and Payments in the address and leaves the tab alone', () => {
    expect(payrollViewParams(at('tab=pay_stubs'), 'ledger').toString()).toBe('tab=pay_stubs&view=ledger')
    expect(payrollViewParams(at('tab=pay_stubs'), 'payments').toString()).toBe('tab=pay_stubs&view=payments')
  })

  it('keeps the picked person on Balances and drops them everywhere else', () => {
    expect(payrollViewParams(at('tab=pay_stubs&view=ledger&person=dana'), 'ledger').toString()).toBe('tab=pay_stubs&view=ledger&person=dana')
    expect(payrollViewParams(at('tab=pay_stubs&view=ledger&person=dana'), 'payments').toString()).toBe('tab=pay_stubs&view=payments')
    expect(payrollViewParams(at('tab=pay_stubs&view=ledger&person=dana'), 'reports').toString()).toBe('tab=pay_stubs')
  })

  it('does not change the address it was handed', () => {
    const current = at('tab=pay_stubs&view=ledger&person=dana')
    payrollViewParams(current, 'reports')
    expect(current.toString()).toBe('tab=pay_stubs&view=ledger&person=dana')
  })
})

describe('the switch and the door to Offsets', () => {
  it('draws Pay run, Balances and Payments in that order', () => {
    expect(PAYROLL_VIEWS.map((v) => v.label)).toEqual(['Pay run', 'Balances', 'Payments'])
    expect(PAYROLL_VIEWS.map((v) => payrollViewFromParam(v.view))).toEqual(['reports', 'ledger', 'payments'])
  })

  it('sends the day to the Offsets tab', () => {
    expect(PAY_OFFSETS_HREF).toBe('/people?tab=offsets')
  })
})
