// @vitest-environment jsdom
/**
 * Render smoke for Pay run's **Payment details**: a payment's **Delete** asks first (punch list #481, finding
 * 807). The press used to delete the payment at once. Now it opens a confirm window that names the amount, the
 * person and the week. Nothing is deleted before **Delete payment** is pressed, and Cancel or Escape keeps the
 * payment. Every name and amount here is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import PeoplePayStubsTab, { type PayStubRow, type PeoplePayStubsTabProps } from './PeoplePayStubsTab'
import type { PayStubPaymentRow } from '../../lib/payStubPayments'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'

/** Every delete the page sends, by table and the id it names. */
const db = vi.hoisted(() => ({ deletes: [] as Array<{ table: string; id: unknown }> }))

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  const base = makeSupabaseStub()
  return {
    supabase: {
      ...base,
      from: (table: string) => {
        const builder = base.from()
        let deleting = false
        builder.delete = () => {
          deleting = true
          return builder
        }
        builder.eq = (_column: string, value: unknown) => {
          if (deleting) db.deletes.push({ table, id: value })
          return builder
        }
        return builder
      },
    },
  }
})

const stub = {
  id: 'stub-1',
  person_name: 'Ada Example',
  period_start: '2026-07-19',
  period_end: '2026-07-25',
  hours_total: 40,
  gross_pay: 1000,
  created_at: '2026-07-26T00:00:00Z',
  paid_at: null,
  paid_by: null,
  paid_note: null,
} as PayStubRow

/** Noon by this machine's own clock, so the day in the window's words is the day written here. */
const payment: PayStubPaymentRow = {
  id: 'pay-1',
  pay_stub_id: 'stub-1',
  amount: 250,
  paid_at: new Date(2026, 6, 28, 12).toISOString(),
  memo: null,
  created_at: null,
  created_by: null,
}

const loadPayStubs = vi.fn(async () => {})

const props: PeoplePayStubsTabProps = {
  payStubs: [stub],
  payStubPaymentsByStubId: { 'stub-1': [payment] },
  payStubDeductionsByStubId: {},
  payStubAdditionalByStubId: {},
  payConfig: {},
  users: [],
  authUser: null,
  canDeletePayReports: true,
  error: null,
  onError: () => {},
  loadPayStubs,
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
  forecastDisabled: false,
  onOpenDraftPayroll: () => {},
  draftPayrollDisabled: false,
}

beforeEach(() => {
  localStorage.clear()
  db.deletes.length = 0
  loadPayStubs.mockClear()
})
afterEach(cleanup)

const details = () => screen.getByRole('dialog', { name: 'Payment details' })
const askWindow = () => screen.queryByRole('alertdialog', { name: 'Delete this payment?' })

/** Open the tab, then the row's Payment details, and press Delete beside the one payment. */
async function pressDelete() {
  renderWithProviders(<PeoplePayStubsTab {...props} />)
  // The tab reads as it mounts, and a loaded runner had drawn no window when this read it at once (the merge queue,
  // 2026-12-02: *Unable to find … "Payment details"*). So the tab settles first, and each window is waited for.
  await screen.findByRole('button', { name: 'View payment details' })
  await settle()
  fireEvent.click(screen.getByRole('button', { name: 'View payment details' }))
  const window = await screen.findByRole('dialog', { name: 'Payment details' }, { timeout: 5000 })
  fireEvent.click(within(window).getByRole('button', { name: 'Delete' }))
  await waitFor(() => expect(askWindow()).toBeTruthy(), { timeout: 5000 })
  await settle()
}

describe("Pay run, a payment's Delete asks first", () => {
  it('opens a window that names the amount, the person and the week, and deletes nothing', async () => {
    await pressDelete()
    const ask = askWindow()
    expect(ask).toBeTruthy()
    const words = ask?.textContent ?? ''
    expect(words).toContain('This deletes the $250.00 payment of Jul 28, 2026 to Ada Example.')
    expect(words).toContain('It was for the week of Jul 19 to Jul 25, 2026.')
    expect(within(ask as HTMLElement).getByRole('button', { name: 'Delete payment' })).toBeTruthy()
    expect(within(ask as HTMLElement).queryByRole('button', { name: 'OK' })).toBeNull()
    expect(db.deletes).toEqual([])
  })

  it('opens on Cancel, so a stray Enter keeps the payment', async () => {
    await pressDelete()
    const ask = askWindow() as HTMLElement
    expect(document.activeElement).toBe(within(ask).getByRole('button', { name: 'Cancel' }))
  })

  it('keeps the payment on Cancel', async () => {
    await pressDelete()
    fireEvent.click(within(askWindow() as HTMLElement).getByRole('button', { name: 'Cancel' }))
    await settle()
    expect(askWindow()).toBeNull()
    expect(db.deletes).toEqual([])
    expect(within(details()).getByRole('button', { name: 'Delete' })).toBeTruthy()
  })

  it('keeps the payment on Escape', async () => {
    await pressDelete()
    fireEvent.keyDown(document, { key: 'Escape' })
    await settle()
    expect(askWindow()).toBeNull()
    expect(db.deletes).toEqual([])
  })

  it('deletes that one payment after Delete payment, then reads the pay reports again', async () => {
    await pressDelete()
    const readsBefore = loadPayStubs.mock.calls.length
    fireEvent.click(within(askWindow() as HTMLElement).getByRole('button', { name: 'Delete payment' }))
    await settle()
    await settle()
    expect(db.deletes).toEqual([{ table: 'pay_stub_payments', id: 'pay-1' }])
    // At least once: on a slow runner a read the tab's own mount started lands after `readsBefore` was counted, so an
    // exact count failed a merge-queue build of a change that touched none of this (2026-12-02).
    expect(loadPayStubs.mock.calls.length).toBeGreaterThan(readsBefore)
    expect(askWindow()).toBeNull()
  })
})

describe("Pay run, a payment's Delete on a phone (finding 845)", () => {
  /** A window as wide as a phone, or a desk: the tab asks matchMedia once for 640 px and under. */
  const atWidth = (narrow: boolean) =>
    vi.stubGlobal('matchMedia', () => ({ matches: narrow, addEventListener: () => {}, removeEventListener: () => {} }))
  /** As `pressDelete` does: the tab settles first and the window is waited for, so a loaded runner draws it in time. */
  const openDetails = async (door: () => Promise<void>) => {
    renderWithProviders(<PeoplePayStubsTab {...props} />)
    await door()
    await settle()
    const window = await screen.findByRole('dialog', { name: 'Payment details' }, { timeout: 5000 })
    return within(window).getByRole('button', { name: 'Delete' })
  }

  it('stands a fingertip tall on a phone', async () => {
    atWidth(true)
    // On a phone the door stands on the report's sheet (punch list #516).
    const press = await openDetails(async () => {
      fireEvent.click(await screen.findByRole('button', { name: /^Ada Example, / }, { timeout: 5000 }))
      fireEvent.click(await screen.findByRole('button', { name: 'Payment details' }))
    })
    expect(press.style.minHeight).toBe('44px')
    expect(press.style.minWidth).toBe('44px')
    vi.unstubAllGlobals()
  })

  it('takes no floor at a desk', async () => {
    atWidth(false)
    const press = await openDetails(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'View payment details' }, { timeout: 5000 }))
    })
    expect(press.style.minHeight).toBe('')
    vi.unstubAllGlobals()
  })
})

