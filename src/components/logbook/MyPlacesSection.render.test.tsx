// @vitest-environment jsdom
/**
 * Render smoke for *Where the app knows I was* (punch list #504, PR 4): the person's own clock presses by day,
 * a Map link on each press that kept a place, earlier days on a press, and a refusal named with no Retry.
 * Every name and place here is made up.
 */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'helpers' })
})
vi.mock('../../hooks/useIsMobile', () => ({ useIsMobile: () => false }))
vi.mock('../../lib/navClickTelemetry', () => ({ recordNavClick: vi.fn() }))

import { MyPlacesSection } from './MyPlacesSection'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { normalizeAddressForGeocodeKey } from '../../lib/map/normalizeAddressForGeocode'
import type { MyPlaceSession } from '../../lib/logbook/myPlaces'
import type { MyPlacesIo } from '../../lib/logbook/myPlacesIo'

const ADDRESS = '100 ZZ Test Way, Testville, TX 78000'

function session(over: Partial<MyPlaceSession> = {}): MyPlaceSession {
  return {
    id: 's1',
    user_id: 'me',
    work_date: '2026-12-10',
    clocked_in_at: '2026-12-10T13:10:00Z',
    clocked_out_at: null,
    job_ledger_id: 'j1',
    bid_id: null,
    clock_in_lat: 29.938,
    clock_in_lng: -97.94,
    clock_in_location_source: 'gps',
    clock_in_accuracy_m: 20,
    clock_in_away_answer: 'supply_house',
    clock_out_lat: null,
    clock_out_lng: null,
    clock_out_location_source: null,
    travel_started_at: '2026-12-10T16:42:00Z',
    arrived_at: null,
    arrived_lat: null,
    arrived_lng: null,
    arrived_location_source: null,
    arrived_accuracy_m: null,
    jobs_ledger: { job_name: 'ZZ Test Lofts', job_address: ADDRESS },
    bids: null,
    ...over,
  }
}

function io(over: Partial<MyPlacesIo> = {}): MyPlacesIo {
  return {
    readSessions: vi.fn(async () => [session()]),
    readFirstDay: vi.fn(async () => '2026-03-02'),
    readSetup: vi.fn(async () => ({ offLotMiles: 0.25, officeJobId: null, officePoint: null })),
    readJobPoints: vi.fn(async () => new Map([[normalizeAddressForGeocodeKey(ADDRESS), { lat: 29.88, lng: -97.94 }]])),
    ...over,
  }
}

describe('MyPlacesSection', () => {
  it('lists today’s presses with what each kept, counts the places, and links a kept place to a map', async () => {
    const seam = io()
    renderWithProviders(<MyPlacesSection userId="me" todayYmd="2026-12-10" io={seam} />)
    expect(screen.getByRole('heading', { name: 'Where the app knows I was' })).toBeTruthy()
    expect(screen.getByText('A place is kept only when you press. Nobody is followed between presses.')).toBeTruthy()
    const clockIn = await screen.findByTestId('my-places-clock_in')
    expect(clockIn.textContent).toContain('clocked in 4 mi from ZZ Test Lofts · you said: at the supply house')
    expect(clockIn.querySelector('a')?.getAttribute('href')).toBe('https://www.google.com/maps?q=29.938%2C-97.94')
    const way = screen.getByTestId('my-places-on_my_way')
    expect(way.textContent).toContain('pressed On my way, a time and no place')
    expect(way.querySelector('a')).toBeNull()
    expect(screen.getByTestId('my-places-day').textContent).toContain('Today')
    expect(screen.getByTestId('my-places-summary').textContent).toBe('1 place kept in the last 14 days, each from a press of yours.')
    // The person's own sessions, from 14 days back, and the saved point of the one job.
    expect(seam.readSessions).toHaveBeenCalledWith('me', '2026-11-27')
    expect(seam.readJobPoints).toHaveBeenCalledWith([normalizeAddressForGeocodeKey(ADDRESS)])
  })

  it('Show 30 earlier days reads further back, and says so once it reaches the first press', async () => {
    const seam = io({ readFirstDay: vi.fn(async () => '2026-11-01') })
    renderWithProviders(<MyPlacesSection userId="me" todayYmd="2026-12-10" io={seam} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Show 30 earlier days' }))
    await waitFor(() => expect(seam.readSessions).toHaveBeenLastCalledWith('me', '2026-10-28'))
    expect((await screen.findByTestId('my-places-start')).textContent).toMatch(/^That is every clock press since .*Nov 1.*\.$/)
    expect(screen.queryByRole('button', { name: 'Show 30 earlier days' })).toBeNull()
    expect(screen.getByTestId('my-places-summary').textContent).toBe('1 place kept in the last 44 days, each from a press of yours.')
  })

  it('with no press at all says so, and offers nothing earlier', async () => {
    renderWithProviders(<MyPlacesSection userId="me" todayYmd="2026-12-10" io={io({ readSessions: vi.fn(async () => []), readFirstDay: vi.fn(async () => null) })} />)
    expect((await screen.findByTestId('my-places-summary')).textContent).toBe('0 places kept in the last 14 days.')
    expect(screen.getByTestId('my-places-start').textContent).toBe('You have no clock press yet.')
    expect(screen.queryByTestId('my-places-day')).toBeNull()
  })

  it('a refusal names its reason and offers no Retry', async () => {
    const refused = Object.assign(new Error('permission denied for table clock_sessions'), { code: '42501' })
    renderWithProviders(<MyPlacesSection userId="me" todayYmd="2026-12-10" io={io({ readSessions: vi.fn(async () => Promise.reject(refused)) })} />)
    expect(await screen.findByText(/You don't have access to this record\./)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Retry/ })).toBeNull()
    expect(screen.queryByTestId('my-places-summary')).toBeNull()
  })
})
