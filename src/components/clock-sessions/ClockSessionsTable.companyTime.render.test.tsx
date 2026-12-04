// @vitest-environment jsdom
/**
 * A session's row reads the company's clock (finding 884, punch list #473). The row drew its clock in and clock out
 * in the device's time zone while the gap line beside it drew the company's, so on a device outside the company's
 * zone the two read an hour or more apart. The device here is put in Tokyo, so a row that read the device's clock
 * would fail on any machine.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'dev' })
})

import { ClockSessionsTable, renderDurationDurationFirst } from './ClockSessionsTable'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { ClockSessionRow } from '../../types/clockSessions'

/** Central time in December is six hours behind UTC, so 14:00Z reads 8:00 AM and 18:00Z reads 12:00 PM. */
function row(id: string, inAt: string, outAt: string | null, over: Record<string, unknown> = {}): ClockSessionRow {
  return {
    id,
    user_id: 'u-zz-1',
    clocked_in_at: `2026-12-01T${inAt}:00Z`,
    clocked_out_at: outAt ? `2026-12-01T${outAt}:00Z` : null,
    work_date: '2026-12-01',
    notes: 'ZZ Test takeoff',
    job_ledger_id: null,
    bid_id: null,
    clock_in_lat: null,
    clock_in_lng: null,
    clock_out_lat: null,
    clock_out_lng: null,
    clock_in_location_source: null,
    clock_out_location_source: null,
    approved_at: null,
    rejected_at: null,
    revoked_at: null,
    users: { name: 'ZZ Test Learner' },
    jobs_ledger: null,
    bids: null,
    ...over,
  } as unknown as ClockSessionRow
}

const morning = row('s-am', '14:00', '18:00')
const afternoon = row('s-pm', '18:30', '22:30')
const EMPTY = { main: 'Nothing waiting on you.' }

function phone(on: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: on, media: q, addEventListener: () => {}, removeEventListener: () => {} }))
}

beforeEach(() => {
  vi.stubEnv('TZ', 'Asia/Tokyo')
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('ClockSessionsTable, a session reads the company clock', () => {
  it('the device in this test is not on the company clock', () => {
    expect(new Date('2026-12-01T18:00:00Z').toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })).toBe('3:00 AM')
  })

  it("draws a row's clock in and clock out in the company's time, the clock the gap line beside it reads", () => {
    const list = [afternoon, morning]
    renderWithProviders(<ClockSessionsTable sessions={list} gapsAmong={list} empty={EMPTY} />)
    const rows = screen.getAllByRole('row').slice(1)
    expect(rows[0]!.textContent).toContain('12:30 PM | 4:30 PM | 4.00h')
    expect(rows[1]!.textContent).toBe('off the clock 12:00 PM to 12:30 PM · 30 min')
    expect(rows[2]!.textContent).toContain('8:00 AM | 12:00 PM | 4.00h')
  })

  it('draws the same on a phone card', () => {
    phone(true)
    const list = [afternoon, morning]
    renderWithProviders(<ClockSessionsTable sessions={list} gapsAmong={list} empty={EMPTY} />)
    const page = document.body.textContent ?? ''
    expect(page).toContain('12:30 PM')
    expect(page).toContain('8:00 AM')
    expect(page).not.toContain('3:00 AM')
    expect(screen.getByTestId('clock-gap-line').textContent).toBe('off the clock 12:00 PM to 12:30 PM · 30 min')
  })

  it('an open session draws its clock in and a dash', () => {
    renderWithProviders(<ClockSessionsTable sessions={[row('s-open', '14:00', null)]} empty={EMPTY} />)
    expect(screen.getAllByRole('row')[1]!.textContent).toContain('8:00 AM | — |')
  })

  it("My Team's order, length first, reads the company's time too", () => {
    renderWithProviders(<div data-testid="cell">{renderDurationDurationFirst(morning)}</div>)
    expect(screen.getByTestId('cell').textContent).toBe('4.00h | 8:00 AM | 12:00 PM')
  })

  it("stamps who approved a session on the company's day and time", () => {
    // 03:30Z on the 2nd is 9:30 PM on the 1st in the company's zone, and past noon on the 2nd in Tokyo.
    const approved = row('s-ok', '14:00', '18:00', { approved_at: '2026-12-02T03:30:00Z', approved_by_user: { name: 'ZZ Test Office' } })
    renderWithProviders(<ClockSessionsTable sessions={[approved]} empty={EMPTY} />)
    expect(screen.getAllByRole('row')[1]!.textContent).toContain('Approved by ZZ Test Office at\n12/1/26, 9:30 PM')
  })
})
