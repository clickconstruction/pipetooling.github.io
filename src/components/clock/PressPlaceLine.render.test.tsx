// @vitest-environment jsdom
/**
 * The Hours line as drawn (punch list #504, PR 3): one green word on the lot, an amber line with Call away from
 * the job, small grey words for a place the phone was not sure of, and the slot under the pins of the Hours table.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'dev' })
})

import { PressPlaceLine } from './PressPlaceLine'
import { ClockSessionsTable } from '../clock-sessions/ClockSessionsTable'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { val } from '../../lib/valuesInPlace'
import type { PressLine } from '../../lib/clock/pressPlaceLine'
import type { ClockSessionRow } from '../../types/clockSessions'

const ON_LOT: PressLine = { tone: 'on_lot', words: 'on the lot', said: null, next: null }
const UNSURE: PressLine = { tone: 'quiet', words: 'place not sure', said: null, next: null }
const AWAY: PressLine = {
  tone: 'away',
  words: `clocked in ${val('miles', '4 mi')} from the job`,
  said: 'said: at the supply house',
  next: `pressed On my way at ${val('time', '10:42 AM')}`,
}
// A made-up number in the range kept for examples.
const PHONE = '555-555-0142'

function phoneScreen(on: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: on, media: q, addEventListener: () => {}, removeEventListener: () => {} }))
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('PressPlaceLine', () => {
  it('draws one green word for a press on the lot, with no Call', () => {
    renderWithProviders(<PressPlaceLine line={ON_LOT} phone={PHONE} personName="ZZ Test Learner" />)
    expect(screen.getByTestId('press-place-on-lot').textContent).toBe('on the lot')
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('draws the amber line with what was said, what came next and Call', () => {
    phoneScreen(true)
    renderWithProviders(<PressPlaceLine line={AWAY} phone={PHONE} personName="ZZ Test Learner" />)
    const line = screen.getByTestId('press-place-away')
    expect(line.textContent).toContain('clocked in 4 mi from the job · said: at the supply house · pressed On my way at 10:42 AM')
    const call = screen.getByLabelText('Call ZZ Test Learner')
    expect(call.getAttribute('href')).toMatch(/^tel:/)
    expect(line.contains(call)).toBe(true)
  })

  it('draws the amber line without Call when no number is on file', () => {
    renderWithProviders(<PressPlaceLine line={AWAY} phone={null} personName="ZZ Test Learner" />)
    expect(screen.getByTestId('press-place-away')).toBeTruthy()
    expect(screen.queryByLabelText('Call ZZ Test Learner')).toBeNull()
  })

  it('draws small grey words for a place the phone was not sure of', () => {
    renderWithProviders(<PressPlaceLine line={UNSURE} />)
    expect(screen.getByTestId('press-place-unsure').textContent).toBe('place not sure')
  })
})

function row(id: string): ClockSessionRow {
  return {
    id,
    user_id: 'u-zz-1',
    clocked_in_at: '2026-12-01T14:00:00Z',
    clocked_out_at: '2026-12-01T18:00:00Z',
    work_date: '2026-12-01',
    notes: 'ZZ Test rough in',
    job_ledger_id: null,
    bid_id: null,
    clock_in_lat: 35.001,
    clock_in_lng: -76.6,
    clock_out_lat: null,
    clock_out_lng: null,
    clock_in_location_source: 'gps',
    clock_out_location_source: null,
    approved_at: null,
    rejected_at: null,
    revoked_at: null,
    users: { name: 'ZZ Test Learner' },
    jobs_ledger: null,
    bids: null,
  } as unknown as ClockSessionRow
}

const EMPTY = { main: 'Nothing waiting on you.' }

describe('ClockSessionsTable, where the clock in was pressed', () => {
  const lines = (s: ClockSessionRow) => (s.id === 'lot' ? <PressPlaceLine line={ON_LOT} /> : s.id === 'far' ? <PressPlaceLine line={AWAY} phone={null} /> : null)

  it('draws each row’s line under its pins on a computer, and nothing on a row that says nothing', () => {
    phoneScreen(false)
    renderWithProviders(<ClockSessionsTable sessions={[row('lot'), row('far'), row('quiet')]} empty={EMPTY} renderPressPlace={lines} />)
    expect(screen.getAllByTestId('press-place-on-lot')).toHaveLength(1)
    expect(screen.getAllByTestId('press-place-away')).toHaveLength(1)
    const cell = screen.getByTestId('press-place-on-lot').closest('td')
    expect(cell?.textContent).toContain('In:')
  })

  it('draws them on a phone’s cards too', () => {
    phoneScreen(true)
    renderWithProviders(<ClockSessionsTable sessions={[row('lot'), row('far')]} empty={EMPTY} renderPressPlace={lines} />)
    expect(screen.getAllByTestId('press-place-on-lot')).toHaveLength(1)
    expect(screen.getAllByTestId('press-place-away')).toHaveLength(1)
    expect(document.querySelector('table')).toBeNull()
  })

  it('draws no line when the page hands none in', () => {
    phoneScreen(false)
    renderWithProviders(<ClockSessionsTable sessions={[row('lot')]} empty={EMPTY} />)
    expect(screen.queryByTestId('press-place-on-lot')).toBeNull()
  })
})
