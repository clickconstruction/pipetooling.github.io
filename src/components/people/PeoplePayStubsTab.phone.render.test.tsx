// @vitest-environment jsdom
/**
 * The Pay run at a phone's width (punch list #516): one row a report under its week, the whole row a press that opens
 * the report's sheet, and every press of the desktop row on that sheet. Every name and amount here is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import PeoplePayStubsTab, { type PayStubRow, type PeoplePayStubsTabProps } from './PeoplePayStubsTab'
import type { PayStubPaymentRow } from '../../lib/payStubPayments'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import { stubPhoneWidth } from '../../test/phoneWidth'
import { draftPayrollPressWords } from '../../lib/people/payWeekLinks'
import { PAY_RUN_WORDS } from '../../lib/pay/payRunPressWords'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

const report = (id: string, person_name: string, gross_pay: number, period_start = '2026-07-19', period_end = '2026-07-25'): PayStubRow =>
  ({ id, person_name, period_start, period_end, hours_total: 40, gross_pay, created_at: '2026-07-26T12:00:00Z', paid_at: null, paid_by: null, paid_note: null }) as PayStubRow
const sent = (id: string, pay_stub_id: string, amount: number): PayStubPaymentRow => ({ id, pay_stub_id, amount, paid_at: new Date(2026, 6, 28, 12).toISOString(), memo: null, created_at: null, created_by: null })

const on = { record: vi.fn(), view: vi.fn(), print: vi.fn(), remove: vi.fn(), draft: vi.fn(), forecast: vi.fn() }
const props: PeoplePayStubsTabProps = {
  payStubs: [report('ada', 'Ada Example', 1000), report('ben', 'Ben Sample', 800), report('cal', 'Cal Madeup', 500, '2026-07-12', '2026-07-18')],
  payStubPaymentsByStubId: { ben: [sent('p1', 'ben', 300)], cal: [sent('p2', 'cal', 500)] },
  payStubDeductionsByStubId: {},
  payStubAdditionalByStubId: {},
  payConfig: {},
  users: [],
  authUser: null,
  canDeletePayReports: true,
  error: null,
  onError: () => {},
  loadPayStubs: async () => {},
  loadPayConfig: async () => {},
  onPrintStub: on.print,
  onViewStub: on.view,
  onRecordPayment: on.record,
  markingPayStubId: null,
  onRequestDeleteStub: on.remove,
  deletingPayStubId: null,
  onOpenMyTimeForDay: () => {},
  upcomingRefreshTick: 0,
  onOpenForecast: on.forecast,
  forecastDisabled: false,
  onOpenDraftPayroll: on.draft,
  draftPayrollDisabled: false,
}

beforeEach(() => {
  localStorage.clear()
  stubPhoneWidth(true)
  Object.values(on).forEach((f) => f.mockClear())
})
afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
})

const row = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}, `) })
const sheet = (name: string) => screen.getByRole('dialog', { name: `Pay report for ${name}` })
async function draw(over: Partial<PeoplePayStubsTabProps> = {}) {
  const view = renderWithProviders(<PeoplePayStubsTab {...props} {...over} />)
  await waitFor(() => expect(document.querySelector('[data-pay-run-phone-header]')).toBeTruthy(), { timeout: 5000 })
  await settle()
  return view
}

describe('the Pay run on a phone', () => {
  it('draws rows under a week band, and no table', async () => {
    await draw()
    expect(document.querySelector('table')).toBeNull()
    expect(document.querySelectorAll('[data-pay-run-phone-band]')).toHaveLength(1)
    expect(row('Ada Example').textContent).toContain('$1,000.00')
    expect(row('Ben Sample').textContent).toContain('$500.00')
    expect(row('Ben Sample').textContent).toContain('Partial')
    expect(screen.queryByRole('button', { name: /^Cal Madeup/ })).toBeNull()
    expect(parseInt(row('Ada Example').style.minHeight, 10)).toBeGreaterThanOrEqual(44)
  })

  it('shows the paid reports under All, and a paid one offers no payment', async () => {
    await draw()
    fireEvent.click(screen.getByRole('button', { name: 'All 3' }))
    fireEvent.click(row('Cal Madeup'))
    expect(within(sheet('Cal Madeup')).queryByRole('button', { name: 'Record payment' })).toBeNull()
    expect(sheet('Cal Madeup').textContent).toContain('This report is paid.')
  })

  it('has no payment press on the row, and every press of the desktop row on the sheet', async () => {
    await draw()
    expect(screen.queryByRole('button', { name: 'Record payment' })).toBeNull()
    fireEvent.click(row('Ben Sample'))
    const s = within(sheet('Ben Sample'))
    const want: Array<[string, ReturnType<typeof vi.fn>]> = [['Record payment', on.record], ['View', on.view], ['Print', on.print], ['Delete pay report', on.remove]]
    for (const [name, fn] of want) {
      fireEvent.click(s.getByRole('button', { name }))
      expect(fn).toHaveBeenCalledWith(expect.objectContaining({ id: 'ben' }))
    }
    expect(s.getByRole('button', { name: 'Copy balance 500.00' })).toBeTruthy()
    expect(s.getByRole('button', { name: /^Less, \$0\.00/ })).toBeTruthy()
    expect(s.getByRole('button', { name: /^Additional, \$0\.00/ })).toBeTruthy()
    expect(s.getByRole('button', { name: 'Payment details' })).toBeTruthy()
    expect(s.getByRole('button', { name: 'Year calendar' })).toBeTruthy()
  })

  it('keeps the sheet open on the new balance after a payment, and closes it when the report is gone', async () => {
    const { rerender } = await draw()
    fireEvent.click(row('Ada Example'))
    const balance = () => document.querySelector('[data-pay-run-sheet-balance]')?.textContent
    expect(balance()).toBe('$1,000.00')
    rerender(<PeoplePayStubsTab {...props} payStubPaymentsByStubId={{ ...props.payStubPaymentsByStubId, ada: [sent('p3', 'ada', 1000)] }} />)
    expect(balance()).toBe('$0.00')
    expect(within(sheet('Ada Example')).queryByRole('button', { name: 'Record payment' })).toBeNull()
    rerender(<PeoplePayStubsTab {...props} payStubs={props.payStubs.slice(1)} />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('stands the filter, show all and the sheet’s Less and Additional a fingertip tall (punch list #524)', async () => {
    await draw()
    for (const name of ['Open 2', 'Paid 1', 'All 3']) expect(screen.getByRole('button', { name }).style.minHeight).toBe('44px')
    fireEvent.click(row('Ben Sample'))
    const s = within(sheet('Ben Sample'))
    for (const name of [/^Less, /, /^Additional, /]) {
      const press = s.getByRole('button', { name })
      expect(press.style.minHeight).toBe('44px')
      expect(press.style.minWidth).toBe('44px')
    }
  })

  it('stands show all a fingertip tall in its line of words, which stays as tall as it was drawn', async () => {
    // Every report is paid, so Open is empty and the line that offers show all is drawn.
    await draw({ payStubs: [report('cal', 'Cal Madeup', 500, '2026-07-12', '2026-07-18')], payStubPaymentsByStubId: { cal: [sent('p2', 'cal', 500)] } })
    const all = screen.getAllByRole('button', { name: 'show all' })
    expect(all.length).toBeGreaterThan(0)
    for (const press of all) {
      expect(press.style.minHeight).toBe('44px')
      expect(press.style.marginTop).toBe('-12px')
      expect(press.style.marginBottom).toBe('-12px')
    }
  })

  it('offers no Delete to someone who may not delete', async () => {
    await draw({ canDeletePayReports: false })
    fireEvent.click(row('Ada Example'))
    expect(within(sheet('Ada Example')).queryByRole('button', { name: 'Delete pay report' })).toBeNull()
  })

  it('keeps Draft payroll on the page and the other presses under More', async () => {
    await draw()
    fireEvent.click(screen.getByRole('button', { name: draftPayrollPressWords() }))
    expect(on.draft).toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: new RegExp(PAY_RUN_WORDS.forecast) })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    const more = within(screen.getByRole('dialog', { name: 'More on the Pay run' }))
    expect(more.getAllByRole('button').map((b) => b.textContent).filter((t) => t !== '×')).toHaveLength(3)
    fireEvent.click(more.getByRole('button', { name: new RegExp(PAY_RUN_WORDS.forecast) }))
    expect(on.forecast).toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('offers Draft payroll where there are no reports, and no press while Draft payroll is dead', async () => {
    const { rerender } = await draw({ payStubs: [] })
    const empty = () => within(document.querySelector<HTMLElement>('[data-empty-state]')!)
    fireEvent.click(empty().getByRole('button', { name: draftPayrollPressWords() }))
    expect(on.draft).toHaveBeenCalledTimes(1)
    rerender(<PeoplePayStubsTab {...props} payStubs={[]} draftPayrollDisabled />)
    expect(empty().getByText('No pay reports yet.')).toBeTruthy()
    expect(empty().queryByRole('button')).toBeNull()
  })

  it('draws the table and no phone rows at a desk', async () => {
    stubPhoneWidth(false)
    renderWithProviders(<PeoplePayStubsTab {...props} />)
    expect(await screen.findByRole('table', undefined, { timeout: 5000 })).toBeTruthy()
    expect(document.querySelector('[data-pay-run-phone-list]')).toBeNull()
  })
})
