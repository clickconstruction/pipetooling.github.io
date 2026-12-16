// @vitest-environment jsdom
/**
 * People · Hours on a phone, Who's in (punch list #504): a row says where its open clock in was pressed, in a
 * word. *on the lot* in green, or how far away in amber. Nothing on the viewer's own row. Every name is made up.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'

const rowsBox = vi.hoisted(() => ({ current: [] as unknown[] }))
const pressIo = vi.hoisted(() => ({ readSetup: vi.fn(), readJobPoints: vi.fn(), readPhones: vi.fn() }))

vi.mock('../../lib/supabase', () => {
  // Every list read of clock_sessions answers the open rows; nothing else is asked for here.
  const builder: Record<string, unknown> = {}
  for (const m of ['select', 'is', 'eq', 'not', 'order', 'limit', 'in', 'gte', 'lte']) builder[m] = () => builder
  builder.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: rowsBox.current, error: null }).then(ok)
  return { supabase: { from: () => builder } }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'assistant' })
})
vi.mock('../../lib/people/fetchAllPendingClockSessions', () => ({ PENDING_APPROVALS_FETCH_CAP: 2000, fetchAllPendingClockSessions: async () => [] }))
vi.mock('../../lib/clock/pressPlaceLineIo', () => ({ supabasePressLineIo: pressIo }))

import { installDomShims, renderWithProviders } from '../../test/renderSmokeMocks'
import { PeopleHoursPhoneView } from './PeopleHoursPhoneView'
import { normalizeAddressForGeocodeKey } from '../../lib/map/normalizeAddressForGeocode'

beforeAll(installDomShims)
afterEach(cleanup)

const ADDRESS = '100 ZZ Test Way, Testville, TX 78000'
const viewer = { role: 'assistant', isDev: false, canAccessPay: true, canAccessHours: true, canAccessVehicles: false, canAccessLicenses: false, canAccessContracts: false, readOnly: false }

function open(id: string, userId: string, name: string, lat: number) {
  return {
    id,
    user_id: userId,
    clocked_in_at: new Date(Date.now() - 3_600_000).toISOString(),
    clocked_out_at: null,
    work_date: '2026-12-10',
    notes: '',
    job_ledger_id: 'j1',
    bid_id: null,
    clock_in_lat: lat,
    clock_in_lng: -97.94,
    clock_in_location_source: 'gps',
    clock_in_accuracy_m: 20,
    clock_in_away_answer: null,
    users: { name },
    jobs_ledger: { hcp_number: '1184', click_number: null, job_name: 'ZZ Test Lofts', job_address: ADDRESS },
    bids: null,
  }
}

describe('PeopleHoursPhoneView — where a clock in was pressed (punch list #504)', () => {
  beforeEach(() => {
    pressIo.readSetup.mockResolvedValue({ offLotMiles: 0.25, officeJobId: null, officePoint: null })
    pressIo.readJobPoints.mockResolvedValue(new Map([[normalizeAddressForGeocodeKey(ADDRESS), { lat: 29.88, lng: -97.94 }]]))
    pressIo.readPhones.mockResolvedValue(new Map())
    rowsBox.current = [open('a', 'u-avery', 'ZZ Test Avery', 29.8801), open('b', 'u-blake', 'ZZ Test Blake', 29.938), open('me', 'u-1', 'ZZ Test Me', 29.938)]
  })

  it('a Who’s in row reads on the lot, or how far away, and the viewer’s own row reads nothing', async () => {
    renderWithProviders(<PeopleHoursPhoneView view="in" onView={() => {}} viewer={viewer} viewerUserId="u-1" reloadKey={0} onChanged={() => {}} />)
    const away = await screen.findByTestId('hours-phone-away')
    expect(away.textContent).toBe('4 mi away')
    expect(away.closest('[data-hours-phone-in]')?.getAttribute('data-hours-phone-in')).toBe('u-blake')
    const onLot = screen.getByTestId('hours-phone-on-lot')
    expect(onLot.textContent).toBe('on the lot')
    expect(onLot.closest('[data-hours-phone-in]')?.getAttribute('data-hours-phone-in')).toBe('u-avery')
    expect(screen.getAllByTestId(/hours-phone-(away|on-lot)/)).toHaveLength(2)
  })
})
