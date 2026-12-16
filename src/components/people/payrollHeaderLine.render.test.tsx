// @vitest-environment jsdom
/**
 * Render smoke for the one line under the Pay tabs on Pay run and Payments (punch list #470, step 3). A view that
 * is handed the place beside the switch draws its header there and keeps its title for a screen reader alone. A
 * view that is handed no place, as for someone with no switch, draws its title and header as it always did.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { payrollHeaderPlace } from './payrollHeaderLine'
import PayRunPaymentsView from './PayRunPaymentsView'
import PeoplePayStubsTab, { type PeoplePayStubsTabProps } from './PeoplePayStubsTab'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'dev' })
})
vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

afterEach(cleanup)

/** A place beside a switch, as the page hands it in. */
function withSlot<T>(run: (slot: HTMLElement) => Promise<T>): Promise<T> {
  const slot = document.createElement('div')
  document.body.appendChild(slot)
  return run(slot).finally(() => slot.remove())
}
const undrawn = (el: HTMLElement) => el.style.position === 'absolute' && el.style.width === '1px'

describe('payrollHeaderPlace', () => {
  it('draws the view’s own header when no place is handed in', () => {
    render(<>{payrollHeaderPlace(undefined, <b>in the line</b>, <b>by itself</b>)}</>)
    expect(screen.getByText('by itself')).toBeTruthy()
    expect(screen.queryByText('in the line')).toBeNull()
  })

  it('draws nothing while the page has not drawn its line', () => {
    render(<>{payrollHeaderPlace(null, <b>in the line</b>, <b>by itself</b>)}</>)
    expect(screen.queryByText('by itself')).toBeNull()
    expect(screen.queryByText('in the line')).toBeNull()
  })

  it('draws into the place the page hands in', async () => {
    await withSlot(async (slot) => {
      const { container } = render(<>{payrollHeaderPlace(slot, <b>in the line</b>, <b>by itself</b>)}</>)
      expect(slot.textContent).toBe('in the line')
      expect(container.textContent).toBe('')
    })
  })
})

describe('Payments, the header', () => {
  it('keeps its title and its line of totals when it stands by itself', async () => {
    const { container } = renderWithProviders(<PayRunPaymentsView onViewStub={() => {}} />)
    await settle()
    expect(undrawn(screen.getByRole('heading', { name: 'Payments', level: 2 }))).toBe(false)
    expect(container.querySelector('[data-payments-summary]')).not.toBeNull()
  })

  it('draws its line of totals beside the switch, and keeps the title for a screen reader', async () => {
    await withSlot(async (slot) => {
      const { container } = renderWithProviders(<PayRunPaymentsView onViewStub={() => {}} headerSlot={slot} />)
      await settle()
      expect(undrawn(screen.getByRole('heading', { name: 'Payments', level: 2 }))).toBe(true)
      expect(slot.querySelector('[data-payments-summary]')).not.toBeNull()
      expect(container.querySelector('[data-payments-summary]')).toBeNull()
    })
  })
})

const payRunProps: PeoplePayStubsTabProps = {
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
  onRecordPayment: () => {},
  markingPayStubId: null,
  onRequestDeleteStub: () => {},
  deletingPayStubId: null,
  onOpenMyTimeForDay: () => {},
  upcomingRefreshTick: 0,
  onOpenForecast: () => {},
  forecastDisabled: true,
  onOpenDraftPayroll: () => {},
  draftPayrollDisabled: false,
}

describe('Pay run, the header', () => {
  it('keeps its title over its presses for someone with no switch', async () => {
    const { container } = renderWithProviders(<PeoplePayStubsTab {...payRunProps} />)
    await settle()
    expect(undrawn(await screen.findByRole('heading', { name: 'Pay run', level: 2 }))).toBe(false)
    const row = container.querySelector('[data-pay-run-header]')
    expect(row).not.toBeNull()
    expect(row?.textContent).toContain('Draft Payroll')
  })

  it('draws its count and its presses beside the switch, and keeps the title for a screen reader', async () => {
    await withSlot(async (slot) => {
      const { container } = renderWithProviders(<PeoplePayStubsTab {...payRunProps} headerSlot={slot} />)
      await settle()
      expect(undrawn(await screen.findByRole('heading', { name: 'Pay run', level: 2 }))).toBe(true)
      expect(slot.querySelector('[data-pay-run-header]')?.textContent).toContain('Draft Payroll')
      expect(container.querySelector('[data-pay-run-header]')).toBeNull()
      expect(screen.getAllByRole('heading', { name: 'Pay run' })).toHaveLength(1)
    })
  })
})
