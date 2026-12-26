// @vitest-environment jsdom
/**
 * Render smoke for Payments on a phone (punch list #516): each payment is a row that names its facts, and four pick
 * boxes stand in for the chips and for the header's sorts, which a phone does not draw.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import PayRunPaymentsView from './PayRunPaymentsView'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { stubPhoneWidth } from '../../test/phoneWidth'

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'controller' })
})

const stubOf = (id: string, name: string) => ({ id, person_name: name, period_start: '2026-11-29', period_end: '2026-12-05', hours_total: 40, gross_pay: 900, created_at: null, paid_at: null, paid_by: null, paid_note: null })
const LONG_MEMO = 'Cash App #D-INVENTED01 sent for the week and the week before it'
const PAYMENTS = [
  { id: 'p1', paid_at: '2026-12-08T18:00:00Z', amount: 900, memo: LONG_MEMO, source_kind: 'cashapp', source_id: null, created_by: null, created_at: '2026-12-08T18:00:00Z', pay_stubs: stubOf('s1', 'Ann Sample') },
  { id: 'p2', paid_at: '2026-12-09T18:00:00Z', amount: 300, memo: null, source_kind: null, source_id: null, created_by: null, created_at: null, pay_stubs: stubOf('s2', 'Ben Sample') },
]
// Punch list #520: two payments whose facts a desk keeps in hover text. One carries a transfer id and a time off a
// clock. The other has no method on file, so it is read from its memo.
const HOVER_PAYMENTS = [
  { id: 'p3', paid_at: '2026-12-10T20:14:31Z', amount: 410.5, memo: null, source_kind: 'mercury', source_id: 'tx-INVENTED-77', created_by: null, created_at: null, pay_stubs: stubOf('s3', 'Cy Sample') },
  { id: 'p4', paid_at: '2026-12-11T18:00:00Z', amount: 55, memo: 'Cash App #D-INVENTED02', source_kind: null, source_id: null, created_by: null, created_at: null, pay_stubs: stubOf('s4', 'Dee Sample') },
]
const served: { rows: unknown[] } = { rows: PAYMENTS }

vi.mock('../../lib/supabase', () => {
  const builder = (rows: unknown[]): Record<string, unknown> => {
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'in', 'order', 'gte', 'limit']) b[m] = () => b
    b.then = (ok?: (v: unknown) => unknown, no?: (e: unknown) => unknown) => Promise.resolve({ data: rows, error: null, count: rows.length }).then(ok, no)
    return b
  }
  return { supabase: { from: (table: string) => builder(table === 'pay_stub_payments' ? served.rows : []), rpc: () => Promise.resolve({ data: [], error: null }) } }
})

const names = () => [...document.querySelectorAll('tbody [data-cell="title"]')].map((td) => td.textContent)
const onViewStub = vi.fn()

beforeEach(() => {
  localStorage.clear()
  onViewStub.mockClear()
})
afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
  served.rows = PAYMENTS
})

describe('Payments on a phone', () => {
  it('names each fact, leaves out the ones with nothing in them, and shows the whole memo', async () => {
    stubPhoneWidth(true)
    renderWithProviders(<PayRunPaymentsView onViewStub={onViewStub} />)
    const ann = (await screen.findByText('Ann Sample')).closest('tr')!
    expect(ann.closest('table')!.hasAttribute('data-phone-stack')).toBe(true)
    expect(ann.querySelector('[data-label="Paid"]')!.textContent).toBe('Dec 8')
    expect(ann.querySelector('[data-cell="end"]')!.textContent).toBe('$900.00')
    expect(ann.querySelector('[data-label="Recorded"]')!.textContent).toBe('Dec 8')
    expect(within(ann).getByText(LONG_MEMO)).toBeTruthy()
    const ben = screen.getByText('Ben Sample').closest('tr')!
    expect(ben.querySelectorAll('[data-blank]')).toHaveLength(3)
    fireEvent.click(within(ben).getByRole('button', { name: 'View the report' }))
    expect(onViewStub.mock.calls[0]![0]).toMatchObject({ id: 's2' })
  })

  it('sorts and groups from pick boxes, since the header row is not drawn', async () => {
    stubPhoneWidth(true)
    renderWithProviders(<PayRunPaymentsView onViewStub={onViewStub} />)
    await screen.findByText('Ann Sample')
    expect(screen.queryByRole('group', { name: 'Window' })).toBeNull()
    expect(names()).toEqual(['Ben Sample', 'Ann Sample'])
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'amount:desc' } })
    expect(names()).toEqual(['Ann Sample', 'Ben Sample'])
    fireEvent.change(screen.getByLabelText('Group by'), { target: { value: 'person' } })
    expect(screen.getAllByTestId('pay-run-payments-band')).toHaveLength(2)
    fireEvent.change(screen.getByLabelText('Method'), { target: { value: 'cashapp' } })
    expect(names()).toEqual(['Ann Sample'])
  })

  it('keeps its chips and its short words at a desk', async () => {
    stubPhoneWidth(false)
    renderWithProviders(<PayRunPaymentsView onViewStub={onViewStub} />)
    await screen.findByText('Ann Sample')
    expect(screen.getByRole('group', { name: 'Window' })).toBeTruthy()
    expect(screen.queryByLabelText('Sort by')).toBeNull()
    expect(screen.getAllByRole('button', { name: 'Stub' })).toHaveLength(2)
  })

  it('draws what a desk keeps in hover text: the transfer id, the time, and that a method was read from the memo', async () => {
    served.rows = HOVER_PAYMENTS
    stubPhoneWidth(true)
    renderWithProviders(<PayRunPaymentsView onViewStub={onViewStub} />)
    const cy = (await screen.findByText('Cy Sample')).closest('tr')!
    expect(cy.querySelector('[data-source-id]')!.textContent).toBe('tx-INVENTED-77')
    expect(cy.querySelector('[data-label="Paid"]')!.textContent).toBe('Dec 10, 2:14 PM')
    expect(cy.querySelector('[data-from-memo]')).toBeNull()
    const dee = screen.getByText('Dee Sample').closest('tr')!
    expect(dee.querySelector('[data-from-memo]')!.textContent).toBe('read from the memo')
    // A payment the form stamped at its own hour says its day alone.
    expect(dee.querySelector('[data-label="Paid"]')!.textContent).toBe('Dec 11')
    expect(dee.querySelector('[data-source-id]')).toBeNull()
  })

  it('keeps those facts in hover text at a desk, where the row is as it was', async () => {
    served.rows = HOVER_PAYMENTS
    stubPhoneWidth(false)
    renderWithProviders(<PayRunPaymentsView onViewStub={onViewStub} />)
    const cy = (await screen.findByText('Cy Sample')).closest('tr')!
    expect(cy.querySelector('[data-source-id]')).toBeNull()
    expect(cy.querySelector('[data-paid-clock]')).toBeNull()
    expect(within(cy).getByTitle('Mercury · tx-INVENTED-77')).toBeTruthy()
    expect(document.querySelector('[data-from-memo]')).toBeNull()
  })
})
