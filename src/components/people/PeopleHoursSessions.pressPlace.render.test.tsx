// @vitest-environment jsdom
/**
 * People → Hours, where each clock in was pressed (punch list #504, PR 3): a green word on a row pressed on the
 * lot, an amber line with Call on a row pressed away from the job, and nothing on the viewer's own row. The reads
 * are the section's seam (`pressPlaceLineIo`), stood in for here.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { normalizeAddressForGeocodeKey } from '../../lib/map/normalizeAddressForGeocode'
import type { ClockSessionRow } from '../../types/clockSessions'

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})

vi.mock('../../lib/supabase', () => {
  function builder(): Record<string, unknown> {
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'in', 'is', 'or', 'order', 'limit', 'gte', 'lte', 'range', 'maybeSingle', 'single']) b[m] = () => b
    b.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(res, rej)
    return b
  }
  return { supabase: { from: () => builder(), rpc: () => Promise.resolve({ data: [], error: null }) } }
})

// Made-up address, points and number.
const JOB_ADDRESS = '100 ZZ Test Way, Testville, NC 27000'
const JOB_KEY = normalizeAddressForGeocodeKey(JOB_ADDRESS)
const io = vi.hoisted(() => ({
  readSetup: vi.fn(),
  readJobPoints: vi.fn(),
  readPhones: vi.fn(),
}))
vi.mock('../../lib/clock/pressPlaceLineIo', () => ({ supabasePressLineIo: io }))

import { PeopleHoursSessions, type PeopleHoursSessionsProps } from './PeopleHoursSessions'

const DAY = '2026-12-01'

function row(id: string, userId: string, name: string, extra: Partial<ClockSessionRow> = {}): ClockSessionRow {
  return {
    id,
    user_id: userId,
    clocked_in_at: `${DAY}T14:00:00Z`,
    clocked_out_at: `${DAY}T18:00:00Z`,
    work_date: DAY,
    notes: 'ZZ Test rough in',
    job_ledger_id: 'job-zz',
    bid_id: null,
    clock_in_lat: 35.001,
    clock_in_lng: -76.6,
    clock_out_lat: null,
    clock_out_lng: null,
    clock_in_location_source: 'gps',
    clock_out_location_source: null,
    clock_in_accuracy_m: 20,
    approved_at: null,
    approved_by: null,
    rejected_at: null,
    rejected_by: null,
    revoked_at: null,
    revoked_by: null,
    users: { name },
    approved_by_user: null,
    rejected_by_user: null,
    revoked_by_user: null,
    jobs_ledger: { hcp_number: null, job_name: 'ZZ Test job', job_address: JOB_ADDRESS },
    bids: null,
    ...extra,
  } as ClockSessionRow
}

// About 4 miles north of the job.
const FAR = { clock_in_lat: 35.058, clock_in_away_answer: 'supply_house' }

function props(over: Partial<PeopleHoursSessionsProps> = {}): PeopleHoursSessionsProps {
  return {
    open: true,
    onToggle: vi.fn(),
    canAccessPay: true,
    authUserId: 'u-lead',
    activeClockSessions: [],
    pendingApprovalClockSessions: [row('lot', 'u-a', 'ZZ Test Ana'), row('far', 'u-b', 'ZZ Test Ben', FAR), row('mine', 'u-lead', 'ZZ Test Lead', FAR)],
    approvedClockSessions: [],
    rejectedClockSessions: [],
    hoursClockSessionsSearch: 'ZZ',
    setHoursClockSessionsSearch: vi.fn(),
    showSalariedWorkdaysHoursButton: false,
    onOpenSalariedWorkdays: vi.fn(),
    prefixMap: {} as PeopleHoursSessionsProps['prefixMap'],
    openHoursMyTimeFromSession: vi.fn(),
    setEditClockSession: vi.fn(),
    setError: vi.fn(),
    reloadSessions: vi.fn(),
    reloadHours: vi.fn(),
    rejectedSectionOpen: false,
    onToggleRejected: vi.fn(),
    ...over,
  }
}

function answers() {
  io.readSetup.mockResolvedValue({ offLotMiles: 0.25, officeJobId: null, officePoint: null })
  io.readJobPoints.mockResolvedValue(new Map([[JOB_KEY, { lat: 35.0, lng: -76.6 }]]))
  io.readPhones.mockResolvedValue(new Map([['u-b', '555-555-0142']]))
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

describe('PeopleHoursSessions, where each clock in was pressed', () => {
  it('draws the green word, the amber line with Call, and nothing on the viewer’s own row', async () => {
    answers()
    renderWithProviders(<PeopleHoursSessions {...props()} />)
    await waitFor(() => expect(screen.getAllByTestId('press-place-away')).toHaveLength(1))
    expect(screen.getAllByTestId('press-place-on-lot')).toHaveLength(1)
    expect(screen.getByTestId('press-place-away').textContent).toContain('clocked in 4 mi from the job · said: at the supply house')
    // On a computer the Call press shows the number and copies it, since a tel: link does nothing there.
    await waitFor(() => expect(screen.getByLabelText('Call ZZ Test Ben — copies the number')).toBeTruthy())
    // One read of the points for the one address, and the number of the one person away from the job.
    expect(io.readJobPoints).toHaveBeenCalledTimes(1)
    expect(io.readJobPoints).toHaveBeenCalledWith([JOB_KEY])
    expect(io.readPhones).toHaveBeenCalledWith(['u-b'])
  })

  it('reads nothing while the section is closed, and nothing when only the viewer’s own rows are on screen', async () => {
    answers()
    renderWithProviders(<PeopleHoursSessions {...props({ open: false })} />)
    renderWithProviders(<PeopleHoursSessions {...props({ pendingApprovalClockSessions: [row('mine', 'u-lead', 'ZZ Test Lead', FAR)] })} />)
    await Promise.resolve()
    expect(io.readSetup).not.toHaveBeenCalled()
    expect(screen.queryByTestId('press-place-away')).toBeNull()
  })

  it('draws no word when the job has no saved point', async () => {
    answers()
    io.readJobPoints.mockResolvedValue(new Map())
    renderWithProviders(<PeopleHoursSessions {...props()} />)
    await waitFor(() => expect(io.readJobPoints).toHaveBeenCalled())
    await Promise.resolve()
    expect(screen.queryByTestId('press-place-away')).toBeNull()
    expect(screen.queryByTestId('press-place-on-lot')).toBeNull()
  })
})
