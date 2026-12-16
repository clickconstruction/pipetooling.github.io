// @vitest-environment jsdom
/**
 * The gap line on the Hours table (punch list #473, step 2): the quiet line beside the later of two sessions of a
 * person's day, measured in every list of the day, on a computer and on a phone, and gone when the list is sorted
 * by length or when no caller says which sessions the day holds.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'dev' })
})

import { ClockSessionsTable } from './ClockSessionsTable'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { ClockSessionRow } from '../../types/clockSessions'

/** Central time in December is six hours behind UTC, so 18:00Z reads 12:00 PM. */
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
const LINE = 'off the clock 12:00 PM to 12:30 PM · 30 min'
const EMPTY = { main: 'Nothing waiting on you.' }

function phone(on: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: on, media: q, addEventListener: () => {}, removeEventListener: () => {} }))
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('ClockSessionsTable, the gap line', () => {
  it('draws one quiet row between two sessions of a day, under the later one in a list that runs newest first', () => {
    const list = [afternoon, morning]
    renderWithProviders(<ClockSessionsTable sessions={list} gapsAmong={list} empty={EMPTY} />)
    const lines = screen.getAllByTestId('clock-gap-line')
    expect(lines).toHaveLength(1)
    expect(lines[0]!.textContent).toBe(LINE)
    const rows = screen.getAllByRole('row').slice(1)
    expect(rows).toHaveLength(3)
    expect(rows[1]!.contains(lines[0]!)).toBe(true)
  })

  it('draws the line beside the later session, with the name, when the earlier one sits in another list', () => {
    renderWithProviders(<ClockSessionsTable sessions={[afternoon]} gapsAmong={[afternoon, morning]} empty={EMPTY} />)
    expect(screen.getByTestId('clock-gap-line').textContent).toBe(`ZZ Test Learner, ${LINE}`)
  })

  it('leads the line with the name when another person\'s row sits between the two sessions', () => {
    const theirs = row('s-x', '15:00', '18:10', { user_id: 'u-zz-2', users: { name: 'ZZ Test Helper' } })
    const list = [afternoon, theirs, morning]
    renderWithProviders(<ClockSessionsTable sessions={list} gapsAmong={list} empty={EMPTY} />)
    const lines = screen.getAllByTestId('clock-gap-line')
    expect(lines).toHaveLength(1)
    expect(lines[0]!.textContent).toBe(`ZZ Test Learner, ${LINE}`)
    expect(screen.getAllByRole('row').slice(1)[1]!.contains(lines[0]!)).toBe(true)
  })

  it('draws none in the list that holds only the earlier session', () => {
    renderWithProviders(<ClockSessionsTable sessions={[morning]} gapsAmong={[afternoon, morning]} empty={EMPTY} />)
    expect(screen.queryByTestId('clock-gap-line')).toBeNull()
  })

  it('draws none for a change of focus, which leaves no gap', () => {
    const list = [row('s-pm', '18:00', '22:00'), morning]
    renderWithProviders(<ClockSessionsTable sessions={list} gapsAmong={list} empty={EMPTY} />)
    expect(screen.queryByTestId('clock-gap-line')).toBeNull()
  })

  it('draws none when no caller says which sessions the day holds', () => {
    renderWithProviders(<ClockSessionsTable sessions={[afternoon, morning]} empty={EMPTY} />)
    expect(screen.queryByTestId('clock-gap-line')).toBeNull()
  })

  it('takes the line away while the list is sorted by length, and brings it back', () => {
    const list = [afternoon, morning]
    renderWithProviders(<ClockSessionsTable sessions={list} gapsAmong={list} enableDurationColumnSort empty={EMPTY} />)
    expect(screen.getAllByTestId('clock-gap-line')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: /Time & location/ }))
    expect(screen.queryByTestId('clock-gap-line')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Time & location/ }))
    expect(screen.getAllByTestId('clock-gap-line')).toHaveLength(1)
  })

  it('draws the same line between two cards on a phone', () => {
    phone(true)
    const list = [afternoon, morning]
    renderWithProviders(<ClockSessionsTable sessions={list} gapsAmong={list} empty={EMPTY} />)
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.getByTestId('clock-gap-line').textContent).toBe(LINE)
  })
})
