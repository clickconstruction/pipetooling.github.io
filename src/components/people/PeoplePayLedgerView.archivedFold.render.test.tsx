// @vitest-environment jsdom
/**
 * Render smoke for Payroll → Balances keeping archived people apart (punch list #470, step 2). The list is the
 * people who work here, with the totals and the chips counting them alone. The archived stand under a fold with
 * totals of their own. The fold is shut when the page opens, the device remembers a press, and a search or a
 * link that lands on an archived person opens it. Every name and amount here is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import PeoplePayLedgerView from './PeoplePayLedgerView'
import type { PayStubRow } from './PeoplePayStubsTab'
import { PAY_LEDGER_ARCHIVED_FOLD_KEY } from '../../lib/people/payLedgerArchived'
import type { ArchivedRoster } from '../../lib/people/rosterPeople'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'dev' })
})
vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

beforeEach(() => {
  localStorage.clear()
})
afterEach(cleanup)

const stub = (id: string, person_name: string, gross_pay: number): PayStubRow =>
  ({ id, person_name, period_start: '2026-07-19', period_end: '2026-07-25', hours_total: 10, gross_pay, created_at: '2026-07-26T00:00:00Z', paid_at: null, paid_by: null, paid_note: null }) as PayStubRow

const stubs = [stub('s1', 'Ada Example', 900.1), stub('s2', 'Ben Example', 250.25), stub('s3', 'Cy Sample', 400.4), stub('s4', 'Dee Sample', 120)]
const archived: ArchivedRoster = { byPersonId: new Map(), byUserId: new Map(), names: new Set(['Cy Sample', 'Dee Sample']) }

const view = (roster?: ArchivedRoster) => (
  <PeoplePayLedgerView
    payStubs={stubs}
    payStubPaymentsByStubId={{}}
    payStubDeductionsByStubId={{}}
    payStubAdditionalByStubId={{}}
    onViewStub={() => {}}
    onRecordPayment={() => {}}
    onError={() => {}}
    loadPayStubs={async () => {}}
    {...(roster ? { archived: roster } : {})}
  />
)

const fold = () => screen.queryByRole('button', { name: /Archived users/ })
const person = (name: string) => screen.queryByRole('button', { name: new RegExp(`^${name}`) })
const chip = (label: string) => screen.getByRole('button', { name: label })

describe('Balances, archived people apart', () => {
  it('with nobody archived the page is one list and there is no fold', async () => {
    renderWithProviders(view())
    await settle()
    expect(screen.getByText('Working here')).toBeTruthy()
    expect(screen.getByText('4 people')).toBeTruthy()
    expect(chip('All 4')).toBeTruthy()
    expect(chip('We owe 4')).toBeTruthy()
    expect(fold()).toBeNull()
    expect(person('Cy Sample')).not.toBeNull()
  })

  it('counts the people who work here over the list, and folds the archived shut with their own totals', async () => {
    renderWithProviders(view(archived))
    await settle()
    expect(screen.getByText('2 people')).toBeTruthy()
    expect(chip('All 2')).toBeTruthy()
    expect(chip('We owe 2')).toBeTruthy()
    expect(chip('Even 0')).toBeTruthy()
    expect(person('Ada Example')).not.toBeNull()
    expect(person('Ben Example')).not.toBeNull()
    // the archived are not in the list until the fold is pressed
    expect(person('Cy Sample')).toBeNull()
    expect(person('Dee Sample')).toBeNull()
    const f = fold()
    expect(f?.getAttribute('aria-expanded')).toBe('false')
    expect(f?.textContent).toContain('Archived users · 2')
    expect(f?.textContent?.replace(/\s+/g, ' ')).toContain('We owe $520.40 across 2 · owed to us $0.00 across 0 · 0 even')
  })

  it('a press opens the fold on the same rows, and the device remembers it', async () => {
    const { unmount } = renderWithProviders(view(archived))
    await settle()
    fireEvent.click(fold()!)
    expect(fold()?.getAttribute('aria-expanded')).toBe('true')
    const inside = document.querySelector('[data-archived-rows]') as HTMLElement
    expect(within(inside).getByRole('button', { name: /^Cy Sample/ })).toBeTruthy()
    expect(within(inside).getByRole('button', { name: /^Dee Sample/ })).toBeTruthy()
    expect(within(inside).queryByRole('button', { name: /^Ada Example/ })).toBeNull()
    expect(localStorage.getItem(PAY_LEDGER_ARCHIVED_FOLD_KEY)).toBe('1')
    unmount()

    renderWithProviders(view(archived))
    await settle()
    expect(fold()?.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(fold()!)
    expect(person('Cy Sample')).toBeNull()
    expect(localStorage.getItem(PAY_LEDGER_ARCHIVED_FOLD_KEY)).toBe('0')
  })

  it('a search that finds an archived person opens the fold, and does not change what the device remembers', async () => {
    renderWithProviders(view(archived))
    await settle()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search people' }), { target: { value: 'dee' } })
    expect(fold()?.getAttribute('aria-expanded')).toBe('true')
    expect(person('Dee Sample')).not.toBeNull()
    expect(person('Ada Example')).toBeNull()
    expect(localStorage.getItem(PAY_LEDGER_ARCHIVED_FOLD_KEY)).toBeNull()
    // a search that finds only someone who works here leaves no fold to open
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search people' }), { target: { value: 'ada' } })
    expect(fold()).toBeNull()
    expect(person('Ada Example')).not.toBeNull()
  })

  it('a link that lands on an archived person opens the fold on them', async () => {
    renderWithProviders(view(archived), { route: '/people?tab=pay_stubs&view=ledger&person=Cy%20Sample' })
    await settle()
    expect(fold()?.getAttribute('aria-expanded')).toBe('true')
    expect(person('Cy Sample')?.getAttribute('aria-pressed')).toBe('true')
    expect(localStorage.getItem(PAY_LEDGER_ARCHIVED_FOLD_KEY)).toBeNull()
  })
})
