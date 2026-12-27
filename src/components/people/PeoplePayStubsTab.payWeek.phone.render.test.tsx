// @vitest-environment jsdom
/**
 * The pay week on a phone (punch list #524, way 2): Payroll opens on four stops in order, each press opens what the
 * app already has, and the Pay run's list stays one press away. A desk draws its table. Every name and amount here
 * is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import PeoplePayStubsTab, { type PayStubRow, type PeoplePayStubsTabProps } from './PeoplePayStubsTab'
import type { PayWeekFromPage } from './PayWeekStops'
import type { PayStubPaymentRow } from '../../lib/payStubPayments'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import { stubPhoneWidth } from '../../test/phoneWidth'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

const WEEK = { start: '2026-12-20', end: '2026-12-26' }
const report = (id: string, person_name: string, gross_pay: number, period_start = WEEK.start, period_end = WEEK.end): PayStubRow =>
  ({ id, person_name, period_start, period_end, hours_total: 30, gross_pay, created_at: '2026-12-27T12:00:00Z', paid_at: null, paid_by: null, paid_note: null }) as PayStubRow
const sent = (id: string, pay_stub_id: string, amount: number): PayStubPaymentRow => ({ id, pay_stub_id, amount, paid_at: new Date(2026, 11, 27, 12).toISOString(), memo: null, created_at: null, created_by: null })

const on = { record: vi.fn(), draft: vi.fn(), shift: vi.fn(), approvals: vi.fn(), generate: vi.fn(), draftWeek: vi.fn(), retry: vi.fn() }
const week = (over: Partial<PayWeekFromPage> = {}): PayWeekFromPage => ({
  week: WEEK,
  people: [
    { person: 'Ana Sample', hours: 32, estGross: 976 },
    { person: 'Ben Sample', hours: 29.5, estGross: 619.5 },
    { person: 'Cruz Sample', hours: 29, estGross: 1102 },
  ],
  missing: ['Ana Sample', 'Ben Sample', 'Cruz Sample'],
  hoursRead: true,
  pending: { count: 0, byPerson: {} },
  pendingError: null,
  generating: false,
  failures: [],
  canOpenHours: true,
  onShiftWeek: on.shift,
  onOpenApprovals: on.approvals,
  onGenerate: on.generate,
  onOpenDraftPayroll: on.draftWeek,
  onRetryFailure: on.retry,
  retryingPerson: null,
  ...over,
})
const props: PeoplePayStubsTabProps = {
  payStubs: [],
  payStubPaymentsByStubId: {},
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
  onPrintStub: () => {},
  onViewStub: () => {},
  onRecordPayment: on.record,
  markingPayStubId: null,
  onRequestDeleteStub: () => {},
  deletingPayStubId: null,
  onOpenMyTimeForDay: () => {},
  upcomingRefreshTick: 0,
  onOpenForecast: () => {},
  forecastDisabled: false,
  onOpenDraftPayroll: on.draft,
  draftPayrollDisabled: false,
  payWeek: week(),
}
const paidWeek: Partial<PeoplePayStubsTabProps> = {
  payStubs: [report('ana', 'Ana Sample', 976), report('ben', 'Ben Sample', 619.5), report('old', 'Ana Sample', 500, '2026-12-13', '2026-12-19')],
  payStubPaymentsByStubId: { ana: [sent('p1', 'ana', 976)] },
  payWeek: week({ missing: [] }),
}

beforeEach(() => {
  localStorage.clear()
  stubPhoneWidth(true)
  Object.values(on).forEach((f) => f.mockClear())
})
afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
  window.history.replaceState(null, '', '/')
})

const stop = (key: string) => document.querySelector<HTMLElement>(`[data-pay-week-stop="${key}"]`)!
async function draw(over: Partial<PeoplePayStubsTabProps> = {}, wait = '[data-pay-week-stops]') {
  const view = renderWithProviders(<PeoplePayStubsTab {...props} {...over} />)
  await waitFor(() => expect(document.querySelector(wait)).toBeTruthy(), { timeout: 5000 })
  await settle()
  return view
}

describe('the pay week on a phone', () => {
  it('opens Payroll on the four stops in order, with the week over them, and not on the list', async () => {
    await draw()
    expect(screen.getByRole('heading', { name: 'Pay week Dec 20–26' })).toBeTruthy()
    expect([...document.querySelectorAll('[data-pay-week-stop]')].map((el) => el.getAttribute('data-pay-week-stop'))).toEqual(['hours', 'reports', 'pay', 'bank'])
    expect(stop('hours').getAttribute('data-state')).toBe('done')
    expect(stop('reports').getAttribute('data-state')).toBe('now')
    expect(stop('reports').textContent).toContain('3 people have hours and no report.')
    expect(document.querySelector('[data-pay-run-phone-header]')).toBeNull()
    expect(document.querySelector('table')).toBeNull()
  })

  it('hands the ready people to the confirm the page owns, and makes nothing itself', async () => {
    await draw({ payWeek: week({ pending: { count: 5, byPerson: { 'Ana Sample': 3, 'Ben Sample': 2 } } }) })
    expect(stop('hours').getAttribute('data-state')).toBe('held')
    expect(document.querySelector('[data-pay-week-held]')?.textContent).toBe('Held: Ana Sample and Ben Sample. Hours wait on approval.')
    fireEvent.click(screen.getByRole('button', { name: 'Generate 1 report' }))
    expect(on.generate).toHaveBeenCalledWith(['Cruz Sample'])
    fireEvent.click(screen.getByRole('button', { name: 'Open 5 approvals' }))
    expect(on.approvals).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Draft payroll Dec 20–26' }))
    expect(on.draftWeek).toHaveBeenCalledTimes(1)
    expect(on.draft).not.toHaveBeenCalled()
  })

  it('steps the week with two presses a thumb wide', async () => {
    await draw()
    const earlier = screen.getByRole('button', { name: 'The week before' })
    const later = screen.getByRole('button', { name: 'The week after' })
    for (const press of [earlier, later]) {
      expect(press.style.minWidth).toBe('44px')
      expect(press.style.minHeight).toBe('44px')
    }
    fireEvent.click(earlier)
    fireEvent.click(later)
    expect(on.shift.mock.calls).toEqual([[-1], [1]])
  })

  it('lists the week on the Pay stop, open reports first, and Record payment opens the page’s window', async () => {
    await draw(paidWeek)
    expect(stop('pay').getAttribute('data-state')).toBe('now')
    expect(stop('pay').textContent).toContain('1 of 2 paid.')
    expect(stop('pay').textContent).toContain('$619.50 to send.')
    const rows = [...stop('pay').querySelectorAll<HTMLElement>('[data-pay-week-row]')]
    // The report of the week before is not on this week's stop.
    expect(rows.map((r) => r.getAttribute('data-pay-week-row'))).toEqual(['ben', 'ana'])
    const record = within(stop('pay')).getAllByRole('button', { name: 'Record payment' })
    expect(record).toHaveLength(1)
    fireEvent.click(record[0]!)
    expect(on.record).toHaveBeenCalledWith(expect.objectContaining({ id: 'ben' }))
    // Money has been sent, so Bank offers Tally.
    expect(within(stop('bank')).getByRole('button', { name: 'Open Tally' })).toBeTruthy()
  })

  it('opens a person’s report sheet from the row, as the list does', async () => {
    await draw(paidWeek)
    fireEvent.click(screen.getByRole('button', { name: /^Ben Sample, Unpaid/ }))
    expect(screen.getByRole('dialog', { name: 'Pay report for Ben Sample' })).toBeTruthy()
  })

  it('stands every press on the stops a fingertip tall', async () => {
    await draw({ ...paidWeek, payWeek: week({ missing: ['Cruz Sample'], pending: { count: 1, byPerson: {} }, failures: [{ person: 'Cruz Sample', why: 'No wage is set.' }] }) })
    const presses = [...document.querySelectorAll<HTMLElement>('[data-pay-week-stops] button')]
    expect(presses.length).toBeGreaterThan(8)
    for (const press of presses) expect(parseInt(press.style.minHeight, 10), press.textContent ?? '').toBeGreaterThanOrEqual(44)
  })

  it('keeps a report that did not generate on the stop with its reason and Try again', async () => {
    await draw({ payWeek: week({ failures: [{ person: 'Ben Sample', why: 'No wage is set.' }] }) })
    const failed = document.querySelector<HTMLElement>('[data-pay-week-failed]')!
    expect(failed.textContent).toContain('1 report did not generate. It stays here with the reason.')
    expect(failed.textContent).toContain('No wage is set.')
    fireEvent.click(within(failed).getByRole('button', { name: 'Try again' }))
    expect(on.retry).toHaveBeenCalledWith('Ben Sample')
  })

  it('keeps the Pay run’s list one press away, and comes back', async () => {
    await draw(paidWeek)
    fireEvent.click(screen.getByRole('button', { name: 'All pay reports' }))
    expect(document.querySelector('[data-pay-week-stops]')).toBeNull()
    expect(document.querySelector('[data-pay-run-phone-header]')).toBeTruthy()
    expect(document.querySelector('[data-pay-run-phone-list]')).toBeTruthy()
    const back = screen.getByRole('button', { name: '‹ Pay week' })
    expect(back.style.minHeight).toBe('44px')
    fireEvent.click(back)
    expect(document.querySelector('[data-pay-week-stops]')).toBeTruthy()
    expect(document.querySelector('[data-pay-run-phone-header]')).toBeNull()
  })

  it('lands a link that searches a name on the list it searches', async () => {
    window.history.replaceState(null, '', '/people?tab=pay_stubs&payrollSearch=Ben')
    await draw(paidWeek, '[data-pay-run-phone-header]')
    expect(document.querySelector('[data-pay-week-stops]')).toBeNull()
    expect(screen.getByRole('button', { name: '‹ Pay week' })).toBeTruthy()
  })

  it('draws a desk as it did: the table, and no stops', async () => {
    stubPhoneWidth(false)
    await draw(paidWeek, 'table')
    expect(document.querySelector('[data-pay-week-stops]')).toBeNull()
    expect(document.querySelector('[data-pay-run-phone-header]')).toBeNull()
  })

  it('draws the list for a caller that hands no week', async () => {
    await draw({ ...paidWeek, payWeek: undefined }, '[data-pay-run-phone-header]')
    expect(document.querySelector('[data-pay-week-stops]')).toBeNull()
    expect(document.querySelector('[data-pay-week-back]')).toBeNull()
  })
})
