// @vitest-environment jsdom
/**
 * The Hours tab's sessions section (row 6, v2.4965): its search filters the four lists in place —
 * active, awaiting approval, approved, rejected. The filtered lists moved here from
 * `usePeopleHoursData`; the search text stays with the page, because the section unmounts while
 * the tab loads (every week change) and the text survives that.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { ClockSessionRow } from '../../types/clockSessions'
import { PeopleHoursSessions, type PeopleHoursSessionsProps } from './PeopleHoursSessions'

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})

vi.mock('../../lib/supabase', () => {
  function builder(): Record<string, unknown> {
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'in', 'is', 'or', 'order', 'limit', 'gte', 'lte', 'range', 'maybeSingle', 'single']) b[m] = () => b
    b.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) =>
      Promise.resolve({ data: [], error: null }).then(res, rej)
    return b
  }
  return { supabase: { from: () => builder(), rpc: () => Promise.resolve({ data: [], error: null }) } }
})

const DAY = '2026-10-06'

function row(id: string, name: string, notes: string, extra: Partial<ClockSessionRow> = {}): ClockSessionRow {
  return {
    id,
    user_id: `u-${name}`,
    clocked_in_at: `${DAY}T14:00:00Z`,
    clocked_out_at: `${DAY}T16:00:00Z`,
    work_date: DAY,
    notes,
    job_ledger_id: null,
    bid_id: null,
    clock_in_lat: null,
    clock_in_lng: null,
    clock_out_lat: null,
    clock_out_lng: null,
    clock_in_location_source: null,
    clock_out_location_source: null,
    approved_at: null,
    approved_by: null,
    rejected_at: null,
    rejected_by: null,
    revoked_at: null,
    revoked_by: null,
    users: { name },
    approved_by_user: null,
    rejected_by_user: null,
    ...extra,
  } as ClockSessionRow
}

const ACTIVE = [row('a1', 'Ana Worker', 'framing', { clocked_out_at: null })]
const PENDING = [row('p1', 'Ana Worker', 'trim'), row('p2', 'Ben Other', 'cleanup')]
const APPROVED = [row('ok1', 'Ben Other', 'rough-in', { approved_at: `${DAY}T20:00:00Z` })]
const REJECTED = [row('r1', 'Ana Worker', 'duplicate', { rejected_at: `${DAY}T20:00:00Z` })]

function baseProps(): Omit<PeopleHoursSessionsProps, 'hoursClockSessionsSearch' | 'setHoursClockSessionsSearch'> {
  return {
    open: true,
    onToggle: vi.fn(),
    canAccessPay: true,
    authUserId: 'u-lead',
    activeClockSessions: ACTIVE,
    pendingApprovalClockSessions: PENDING,
    approvedClockSessions: APPROVED,
    rejectedClockSessions: REJECTED,
    showSalariedWorkdaysHoursButton: false,
    onOpenSalariedWorkdays: vi.fn(),
    prefixMap: {} as PeopleHoursSessionsProps['prefixMap'],
    openHoursMyTimeFromSession: vi.fn(),
    setEditClockSession: vi.fn(),
    setError: vi.fn(),
    reloadSessions: vi.fn(),
    reloadHours: vi.fn(),
    rejectedSectionOpen: true,
    onToggleRejected: vi.fn(),
  }
}

/** The page's side of it: the text lives above the section, as `usePeopleHoursData` holds it. */
function Page({ initial = '', mounted = true }: { initial?: string; mounted?: boolean }) {
  const [search, setSearch] = useState(initial)
  return mounted ? (
    <PeopleHoursSessions {...baseProps()} hoursClockSessionsSearch={search} setHoursClockSessionsSearch={setSearch} />
  ) : (
    <p>Loading…</p>
  )
}

const searchBox = () => screen.getByRole('searchbox', { name: 'Search clock sessions' }) as HTMLInputElement

afterEach(cleanup)

describe('PeopleHoursSessions — the search and its four filtered lists', () => {
  it('shows every list in full until something is typed', () => {
    renderWithProviders(<Page />)
    expect(screen.getByText('Active clock sessions (1)')).toBeTruthy()
    expect(screen.queryByText(/matching/)).toBeNull()
    expect(screen.queryByText(/^No sessions match/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull()
  })

  it('filters all four lists by name, and says how many of each match', () => {
    renderWithProviders(<Page />)
    fireEvent.change(searchBox(), { target: { value: 'ana' } })
    expect(screen.getByText('Active clock sessions (1 of 1 matching)')).toBeTruthy()
    expect(screen.getByText('Pending sessions (1 of 2 matching)')).toBeTruthy()
    expect(screen.getByText('Approved Sessions (0 of 1 matching)')).toBeTruthy()
    expect(screen.getByText('Rejected Sessions (1 of 1 matching)')).toBeTruthy()
    expect(screen.queryByText(/^No sessions match/)).toBeNull()
  })

  it('every word must match somewhere — name, notes or date', () => {
    renderWithProviders(<Page />)
    fireEvent.change(searchBox(), { target: { value: 'ben rough' } })
    expect(screen.getByText('Active clock sessions (0 of 1 matching)')).toBeTruthy()
    expect(screen.getByText('Pending sessions (0 of 2 matching)')).toBeTruthy()
    expect(screen.getByText('Approved Sessions (1 of 1 matching)')).toBeTruthy()
    expect(screen.getByText('Rejected Sessions (0 of 1 matching)')).toBeTruthy()
  })

  it('says when nothing matches, and Clear brings every list back', () => {
    renderWithProviders(<Page />)
    fireEvent.change(searchBox(), { target: { value: 'nobody' } })
    // The section's line and every open list quote the search (punch list #184, sweep C).
    expect(screen.getAllByText('No sessions match ‘nobody’.').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(searchBox().value).toBe('')
    expect(screen.getByText('Active clock sessions (1)')).toBeTruthy()
    expect(screen.queryByText(/^No sessions match/)).toBeNull()
  })

  it('the empty line offers Clear the search, and the press clears it', () => {
    renderWithProviders(<Page />)
    fireEvent.change(searchBox(), { target: { value: 'nobody' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Clear the search' })[0]!)
    expect(searchBox().value).toBe('')
    expect(screen.getByText('Active clock sessions (1)')).toBeTruthy()
  })

  it('a search held by the page survives the section unmounting while the tab loads', () => {
    const { rerender } = renderWithProviders(<Page initial="ana" />)
    expect(screen.getByText('Active clock sessions (1 of 1 matching)')).toBeTruthy()
    rerender(<Page initial="ana" mounted={false} />)
    expect(screen.queryByRole('searchbox')).toBeNull()
    rerender(<Page initial="ana" />)
    expect(searchBox().value).toBe('ana')
    expect(screen.getByText('Pending sessions (1 of 2 matching)')).toBeTruthy()
  })
})

describe('PeopleHoursSessions — each row’s presses say their session (finding 493)', () => {
  // Card #448's walk read six Reject presses under Pending sessions and two Delete presses under Rejected, each
  // named by its act alone. The words on a press do not change: its name begins with them and goes on to the row.
  const acts = ['Edit', 'Force clock out', 'Approve', 'Reject', 'Revoke', 'Return to pending', 'Delete']

  /** The Pending list is folded until its head is pressed. */
  const openPending = () => fireEvent.click(screen.getByRole('button', { name: /Pending sessions/ }))

  it('two pending rows read two names for Reject, Approve and Edit', () => {
    renderWithProviders(<Page />)
    openPending()
    // The Pending list's own table: a rejected row of the same person and day has an Edit of its own.
    const pending = within(screen.getByRole('button', { name: /^Reject Ana Worker/ }).closest('table') as HTMLElement)
    for (const press of ['Approve', 'Reject', 'Edit']) {
      const ana = pending.getByRole('button', { name: new RegExp(`^${press} Ana Worker's clock session of Tue, Oct 6, .* to `) })
      const ben = pending.getByRole('button', { name: new RegExp(`^${press} Ben Other's clock session of Tue, Oct 6, `) })
      expect(ana).not.toBe(ben)
      expect(ana.textContent).toBe(press)
      expect(ben.textContent).toBe(press)
    }
  })

  it('each pending row’s Assign says whose session it is, with the word on the press unchanged (finding 563)', () => {
    renderWithProviders(<Page />)
    openPending()
    const pending = within(screen.getByRole('button', { name: /^Reject Ana Worker/ }).closest('table') as HTMLElement)
    // A row with a job reads Change on the same press, named the same way.
    const ana = pending.getByRole('button', { name: /^(Assign|Change) Ana Worker's clock session of Tue, Oct 6, .* to / })
    const ben = pending.getByRole('button', { name: /^(Assign|Change) Ben Other's clock session of Tue, Oct 6, / })
    expect(ana).not.toBe(ben)
    for (const press of [ana, ben]) expect(['Assign', 'Change']).toContain((press.textContent ?? '').trim())
    // None is left named by its word alone.
    expect(pending.queryByRole('button', { name: 'Assign' })).toBeNull()
    expect(pending.queryByRole('button', { name: 'Change' })).toBeNull()
  })

  it('no row press of the four lists is named by its act alone', () => {
    renderWithProviders(<Page />)
    openPending()
    const presses = screen.getAllByRole('button').filter((b) => acts.includes((b.textContent ?? '').trim()))
    // The active row's two, the two pending rows' three each, and the rejected row's three. Approved is folded.
    expect(presses.length).toBe(11)
    for (const b of presses) {
      const words = (b.textContent ?? '').trim()
      expect(b.getAttribute('aria-label') ?? '', words).toMatch(new RegExp(`^${words} (Ana Worker|Ben Other)'s clock session of Tue, Oct 6, `))
    }
    expect(screen.getByRole('button', { name: /^Force clock out Ana Worker's clock session of Tue, Oct 6, .*, still open$/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Delete Ana Worker's clock session of Tue, Oct 6, / })).toBeTruthy()
  })
})
