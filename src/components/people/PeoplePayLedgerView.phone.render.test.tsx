// @vitest-environment jsdom
/**
 * Render smoke for Payroll → Balances on a phone (punch list #520, PR 2). A phone draws one person's weeks as cards,
 * and the cards left out three facts a desk has in columns of its own: the date of a charge that sits on no report,
 * the dates of a week with no report yet, and the paid meter. One sentence named a column a phone does not have.
 * Every name and amount here is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import PeoplePayLedgerView from './PeoplePayLedgerView'
import type { PayStubRow } from './PeoplePayStubsTab'
import type { PayStubPaymentRow } from '../../lib/payStubPayments'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import { stubPhoneWidth } from '../../test/phoneWidth'

const TABLE_ROWS: Record<string, unknown[]> = {
  person_offsets: [{ id: 'o1', person_name: 'Ada Example', person_id: null, type: 'damage', amount: 120.1, occurred_date: '2026-07-08', description: 'Cracked a tub on the made-up job', pay_stub_id: null }],
}

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'dev' })
})
vi.mock('../../lib/supabase', () => {
  function makeBuilder(rows: unknown[] | null): Record<string, unknown> {
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'in', 'order', 'range', 'limit', 'is', 'gte', 'lte', 'not', 'or']) builder[m] = () => builder
    builder.maybeSingle = () => makeBuilder(null)
    builder.single = () => makeBuilder(null)
    builder.then = (onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) => Promise.resolve({ data: rows, error: null, count: 0 }).then(onFulfilled, onRejected)
    return builder
  }
  return { supabase: { from: (table: string) => makeBuilder(TABLE_ROWS[table] ?? []), rpc: () => Promise.resolve({ data: [], error: null }) } }
})

beforeEach(() => {
  localStorage.clear()
})
afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
})

const stub = (id: string, period_start: string, period_end: string, gross_pay: number): PayStubRow =>
  ({ id, person_name: 'Ada Example', period_start, period_end, hours_total: 10, gross_pay, created_at: '2026-07-26T00:00:00Z', paid_at: null, paid_by: null, paid_note: null }) as PayStubRow
const stubs = [stub('s1', '2026-07-12', '2026-07-18', 900.1), stub('s2', '2026-07-19', '2026-07-25', 400.4)]
const payments: Record<string, PayStubPaymentRow[]> = {
  s1: [{ id: 'p1', pay_stub_id: 's1', amount: 300, paid_at: '2026-07-20T17:00:00Z', memo: null, created_at: null, created_by: null }],
}

async function draw() {
  renderWithProviders(
    <PeoplePayLedgerView
      payStubs={stubs}
      payStubPaymentsByStubId={payments}
      payStubDeductionsByStubId={{}}
      payStubAdditionalByStubId={{}}
      onViewStub={() => {}}
      onRecordPayment={() => {}}
      onError={() => {}}
      loadPayStubs={async () => {}}
      loadUnreportedWeeks={async () => [{ personName: 'Ada Example', weekStart: '2026-07-26', weekEnd: '2026-08-01', hours: 12, estGross: 216 }]}
      onGenerateReport={async () => {}}
    />,
    { route: '/people?person=Ada%20Example' },
  )
  await settle()
  await screen.findByText(/week of Jul 26/)
}
const one = (selector: string) => document.querySelector(selector)

describe('Balances on a phone', () => {
  it('draws the date of a charge off any report, and the dates and number of a week with no report', async () => {
    stubPhoneWidth(true)
    await draw()
    expect(one('[data-offset-date]')?.textContent).toBe('Jul 8')
    expect(one('[data-unreported-week]')?.textContent).toBe('7/26–8/1 (w31)')
  })

  it('draws the paid meter on a week with a payment, and none on a week with nothing paid', async () => {
    stubPhoneWidth(true)
    await draw()
    // One open week has a payment on it and the other has none.
    expect(document.querySelectorAll('[data-paid-meter]')).toHaveLength(1)
    expect(one('[data-paid-meter]')?.getAttribute('title')).toBe('$300.00 of $900.10')
  })

  it('says Pay to here in words a phone has, and what it means', async () => {
    stubPhoneWidth(true)
    await draw()
    expect(one('[data-pay-to-here]')?.textContent?.replace(/\s+/g, ' ')).toMatch(/^pay to here \$600\.10$/)
    expect(one('[data-pay-to-here-means]')?.textContent).toContain('Pay to here is what one send must be')
    expect(document.body.textContent).toContain('read the amount for any week off its Pay to here.')
    expect(document.body.textContent).not.toContain('Pay to here column')
  })

  it('leaves a desk as it was: the facts in their columns, and no phone lines', async () => {
    await draw()
    expect(one('[data-offset-date]')).toBeNull()
    expect(one('[data-unreported-week]')).toBeNull()
    expect(one('[data-pay-to-here]')).toBeNull()
    expect(one('[data-pay-to-here-means]')).toBeNull()
    expect(screen.getByText('Jul 8')).toBeTruthy()
    expect(screen.getByText('7/26–8/1')).toBeTruthy()
    expect(screen.getByRole('columnheader', { name: 'Pay to here' })).toBeTruthy()
    // A desk draws the meter on every open week, paid or not.
    expect(document.querySelectorAll('[data-paid-meter]')).toHaveLength(2)
  })
})
