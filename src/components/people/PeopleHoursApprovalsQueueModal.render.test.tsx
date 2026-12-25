// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderSettled, settle } from '../../test/renderSmokeMocks'
import type { TypedStamp, TypedWaitingRow } from '../../lib/clock/typedHours'
import type { ClockSessionRow } from '../../types/clockSessions'

// Three pending sessions for one person: a punch, a session the office typed for them (someone
// else's typing, waiting on the viewer's look) and one the viewer typed (held).
const stampsBox: { current: Map<string, TypedStamp> } = { current: new Map() }
const rowsBox: { current: ClockSessionRow[] } = { current: [] }
const approveMock = vi.fn()

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'controller' })
})
vi.mock('../../hooks/useTypedStamps', () => ({
  useTypedStamps: () => ({ stamps: stampsBox.current, reload: () => {} }),
}))
vi.mock('../../lib/people/fetchAllPendingClockSessions', () => ({
  PENDING_APPROVALS_FETCH_CAP: 2000,
  fetchAllPendingClockSessions: async () => rowsBox.current,
}))
const waitingBox: { current: TypedWaitingRow[] } = { current: [] }
// v2.5223: the dispatch schedule over the pending days, for the on-the-schedule rule.
const blocksBox: { current: Array<{ assignee_user_id: string; work_date: string; job_id: string | null; time_start: string; time_end: string }> } = { current: [] }
vi.mock('../../lib/people/fetchScheduleBlocks', () => ({
  fetchScheduleBlocksForRange: async () => blocksBox.current,
}))
const confirmMock = vi.fn()
vi.mock('../../lib/clock/loadTypedHoursWaiting', () => ({
  loadTypedHoursWaiting: async () => waitingBox.current,
  confirmTypedEntry: (id: string) => confirmMock(id),
}))
vi.mock('../../lib/approveClockSessions', async (orig) => {
  const actual = await orig<typeof import('../../lib/approveClockSessions')>()
  return { ...actual, approveClockSessions: (ids: string[]) => approveMock(ids) }
})

// The nights the app carried past midnight: the session it opened at 12:00 AM and the session that follows.
const carryBox: { current: Array<{ id: string; carried_from_session_id: string }> } = { current: [] }
vi.mock('../../lib/clock/clockCarryIo', () => ({
  fetchClockCarryPairs: async () => carryBox.current,
}))

// Where each clock in was pressed (punch list #504): the reads are the hook's seam, stood in for here.
const pressIo = vi.hoisted(() => ({ readSetup: vi.fn(), readJobPoints: vi.fn(), readPhones: vi.fn() }))
vi.mock('../../lib/clock/pressPlaceLineIo', () => ({ supabasePressLineIo: pressIo }))

import { PeopleHoursApprovalsQueueModal } from './PeopleHoursApprovalsQueueModal'
import { normalizeAddressForGeocodeKey } from '../../lib/map/normalizeAddressForGeocode'

function session(id: string, inIso: string, outIso: string, notes: string): ClockSessionRow {
  return {
    id,
    user_id: 'michael',
    clocked_in_at: inIso,
    clocked_out_at: outIso,
    work_date: inIso.slice(0, 10),
    notes,
    job_ledger_id: 'job-1',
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
    users: { name: 'Michael A' },
    approved_by_user: null,
    rejected_by_user: null,
    revoked_by_user: null,
  } as ClockSessionRow
}

function typed(name: string, hold: TypedStamp['hold']): TypedStamp {
  return {
    hold,
    entries: [
      {
        id: `e-${name}`, kind: 'added', typedBy: name, typedByName: name, typedAt: new Date().toISOString(),
        seconds: 14400, daySecondsBefore: 0, daySecondsAfter: 14400, self: false, confirmedByName: null, confirmedAt: null,
      },
    ],
  }
}

async function mount() {
  await renderSettled(
    <PeopleHoursApprovalsQueueModal onClose={() => {}} onChanged={() => {}} onEditSession={() => {}} authUserId="viewer" reloadKey={0} />,
    { loaded: () => screen.findByText('Michael A') },
  )
}

describe('PeopleHoursApprovalsQueueModal — typed hours', () => {
  beforeEach(() => {
    waitingBox.current = []
    confirmMock.mockReset()
    confirmMock.mockResolvedValue(null)
    approveMock.mockReset()
    approveMock.mockResolvedValue({ data: [{ approved_count: 1, error_message: null, held_own: 0, held_typed: 0 }], error: null })
    // Monday to Wednesday of one week, 8:00 AM to noon Central.
    rowsBox.current = [
      session('punch', '2026-09-28T13:00:00Z', '2026-09-28T17:00:00Z', 'Rough in'),
      session('typed-by-taunya', '2026-09-29T13:00:00Z', '2026-09-29T17:00:00Z', 'App would not clock him in'),
      session('typed-by-me', '2026-09-30T13:00:00Z', '2026-09-30T17:00:00Z', 'His text'),
    ]
    stampsBox.current = new Map([
      ['typed-by-taunya', typed('Taunya', null)],
      ['typed-by-me', typed('Viewer', 'typed')],
    ])
  })

  // Empty states (punch list #184, sweep C): Flagged only hiding every session offers Clear the filters.
  it('Flagged only with nothing flagged says so, and Clear the filters brings the sessions back', async () => {
    await mount()
    const flagged = screen.getByLabelText('Flagged only') as HTMLInputElement
    fireEvent.click(flagged)
    await settle()
    expect(document.querySelector('[data-empty-state]')?.textContent).toBe('No flagged sessions. Everything left looks ordinary. Clear the filters')
    fireEvent.click(screen.getByRole('button', { name: 'Clear the filters' }))
    await settle()
    expect(flagged.checked).toBe(false)
    expect(document.querySelector('[data-empty-state]')).toBeNull()
  })

  it('a batch button takes the punches only, and says how many it left', async () => {
    await mount()
    expect(screen.getByRole('button', { name: /Approve 1 of 3 · 4h/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Approve the punches · 1 · 4h/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Approve 1 of 3 · 4h/ }))
    const confirm = await screen.findByRole('button', { name: 'Approve 1' })
    expect(screen.getByText(/2 typed by hand or held are left out/)).toBeTruthy()
    fireEvent.click(confirm)
    await waitFor(() => expect(approveMock).toHaveBeenCalledWith(['punch']))
  })

  it('the Typed by hand filter opens those rows: the stamp, an Approve for someone else’s typing, the reason on the viewer’s own', async () => {
    await mount()
    fireEvent.click(screen.getByLabelText(/Typed by hand · 2/))
    await settle()
    const stamps = await screen.findAllByTestId('typed-hours-stamp')
    expect(stamps).toHaveLength(2)
    expect(screen.queryByText('“Rough in”')).toBeNull()

    const theirs = screen.getByText('“App would not clock him in”').closest('div[style*="grid"]') as HTMLElement
    expect(within(theirs).getByTestId('typed-hours-stamp').textContent).toContain('typed by Taunya')
    fireEvent.click(within(theirs).getByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(approveMock).toHaveBeenCalledWith(['typed-by-taunya']))

    const mine = screen.getByText('“His text”').closest('div[style*="grid"]') as HTMLElement
    expect(within(mine).getByTestId('typed-hours-hold').textContent).toBe('You typed these — waiting on a second person')
    expect(within(mine).queryByRole('button', { name: 'Approve' })).toBeNull()
  })

  it('an approve the database held is a warning, not a "zero-length skipped"', async () => {
    approveMock.mockResolvedValue({ data: [{ approved_count: 2, error_message: null, held_own: 0, held_typed: 1 }], error: null })
    stampsBox.current = new Map()
    await mount()
    fireEvent.click(screen.getByRole('button', { name: /Approve all 3/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Approve 3' }))
    expect(await screen.findByText('Approved 2 sessions — added to payroll. 1 left for someone else: you typed it.')).toBeTruthy()
    expect(screen.queryByText(/zero-length/)).toBeNull()
  })

  it('hours typed onto approved time get a Looks right — from someone who did not type them', async () => {
    const base: TypedWaitingRow = {
      entryId: 'w1', userId: 'paige', personName: 'Paige', workDate: '2026-09-24', typedBy: 'taunya', typedByName: 'Taunya',
      typedAt: new Date().toISOString(), seconds: 9000, daySecondsBefore: 23400, daySecondsAfter: 32400, selfTyped: false,
      state: 'approved', sessionIds: ['x'], canAct: true,
    }
    waitingBox.current = [base, { ...base, entryId: 'w2', personName: 'Isiah', userId: 'isiah', typedBy: 'viewer', typedByName: 'Viewer', canAct: false }]
    await mount()
    const section = await screen.findByTestId('typed-onto-approved')
    expect(within(section).getByText('Typed onto hours already approved · 2')).toBeTruthy()
    expect(within(section).getAllByTestId('typed-hours-stamp')[0]?.textContent).toContain('6.5h → 9.0h')
    // the viewer typed the second one: the reason, no button
    expect(within(section).getByTestId('typed-hours-hold').textContent).toBe('You typed these — waiting on a second person')
    expect(within(section).getAllByRole('button', { name: 'Looks right' })).toHaveLength(1)

    fireEvent.click(within(section).getByRole('button', { name: 'Looks right' }))
    await waitFor(() => expect(confirmMock).toHaveBeenCalledWith('w1'))
    await waitFor(() => expect(within(screen.getByTestId('typed-onto-approved')).getByText('Typed onto hours already approved · 1')).toBeTruthy())
  })

  it('opens on the Typed by hand filter when asked to', async () => {
    await renderSettled(
      <PeopleHoursApprovalsQueueModal onClose={() => {}} onChanged={() => {}} onEditSession={() => {}} authUserId="viewer" reloadKey={0} startTypedOnly />,
      { loaded: () => screen.findAllByTestId('typed-hours-stamp') },
    )
    expect((screen.getByLabelText(/Typed by hand · 2/) as HTMLInputElement).checked).toBe(true)
    expect(screen.queryByText('“Rough in”')).toBeNull()
  })
})

describe('PeopleHoursApprovalsQueueModal — on the schedule (v2.5223)', () => {
  beforeEach(() => {
    waitingBox.current = []
    confirmMock.mockReset()
    approveMock.mockReset()
    approveMock.mockResolvedValue({ data: [{ approved_count: 1, error_message: null, held_own: 0, held_typed: 0 }], error: null })
    stampsBox.current = new Map()
    rowsBox.current = [
      session('punch', '2026-09-28T13:00:00Z', '2026-09-28T17:00:00Z', 'Rough in'), // 4h, dispatch had 4h
      session('long-day', '2026-09-29T13:00:00Z', '2026-09-29T17:00:00Z', 'Trim'), // 4h, dispatch had 8h
      session('unscheduled', '2026-09-30T13:00:00Z', '2026-09-30T17:00:00Z', 'Call'), // nothing on the schedule
    ]
    blocksBox.current = [
      { assignee_user_id: 'michael', work_date: '2026-09-28', job_id: 'job-1', time_start: '08:00:00', time_end: '12:00:00' },
      { assignee_user_id: 'michael', work_date: '2026-09-29', job_id: 'job-1', time_start: '08:00:00', time_end: '16:00:00' },
    ]
  })

  it('marks the rows dispatch had on that job within an hour, and approves them in one press', async () => {
    await mount()
    fireEvent.click(screen.getByRole('button', { name: 'Expand all' }))
    await settle()
    expect(await screen.findAllByTestId('on-schedule-chip')).toHaveLength(1)
    expect(screen.getAllByTestId('off-schedule-chip')).toHaveLength(1)
    expect(screen.getByTestId('off-schedule-chip').getAttribute('title')).toContain('8h, but 4h clocked')
    expect(screen.getByText(/1 on the dispatch schedule/)).toBeTruthy()
    fireEvent.click(screen.getByTestId('approve-on-schedule'))
    fireEvent.click(await screen.findByRole('button', { name: 'Approve 1' }))
    await waitFor(() => expect(approveMock).toHaveBeenCalledWith(['punch']))
  })

  it('offers no button when nothing is on the schedule', async () => {
    blocksBox.current = []
    await mount()
    expect(screen.queryByTestId('approve-on-schedule')).toBeNull()
    expect(screen.queryByText(/on the dispatch schedule/)).toBeNull()
  })
})

describe('PeopleHoursApprovalsQueueModal — where a clock in was pressed (punch list #504)', () => {
  const ADDRESS = '100 ZZ Test Way, Testville, TX 78000'

  beforeEach(() => {
    waitingBox.current = []
    blocksBox.current = []
    stampsBox.current = new Map()
    pressIo.readSetup.mockReset()
    pressIo.readSetup.mockResolvedValue({ offLotMiles: 0.25, officeJobId: null, officePoint: null })
    pressIo.readJobPoints.mockResolvedValue(new Map([[normalizeAddressForGeocodeKey(ADDRESS), { lat: 29.88, lng: -97.94 }]]))
    pressIo.readPhones.mockResolvedValue(new Map([['michael', '555-555-0142']]))
    const job = { hcp_number: '1184', click_number: null, job_name: 'ZZ Test Lofts', job_address: ADDRESS }
    rowsBox.current = [
      // Pressed about 4 miles north of the job, with the phone's own place and its error kept, and answered.
      { ...session('away', '2026-09-28T13:00:00Z', '2026-09-28T17:00:00Z', 'Rough in'), jobs_ledger: job, clock_in_lat: 29.938, clock_in_lng: -97.94, clock_in_location_source: 'gps', clock_in_accuracy_m: 20, clock_in_away_answer: 'shop' } as ClockSessionRow,
      // Pressed on the lot.
      { ...session('on-lot', '2026-09-29T13:00:00Z', '2026-09-29T17:00:00Z', 'Trim'), jobs_ledger: job, clock_in_lat: 29.8801, clock_in_lng: -97.94, clock_in_location_source: 'gps', clock_in_accuracy_m: 20 } as ClockSessionRow,
      // No place: no word.
      session('no-place', '2026-09-30T13:00:00Z', '2026-09-30T17:00:00Z', 'Call'),
    ]
  })

  it('a row clocked in away from the job carries the amber line with Call, a row on the lot the green word, and a row with no place nothing', async () => {
    await mount()
    fireEvent.click(screen.getByRole('button', { name: 'Expand all' }))
    const away = await screen.findByTestId('press-place-away')
    expect(away.textContent).toContain('clocked in 4 mi from the job · said: at the shop')
    expect(screen.getAllByTestId('press-place-away')).toHaveLength(1)
    expect(screen.getAllByTestId('press-place-on-lot')).toHaveLength(1)
    await waitFor(() => expect(screen.getByLabelText('Call Michael A — copies the number')).toBeTruthy())
  })

  it('draws no line on the viewer’s own rows', async () => {
    rowsBox.current = rowsBox.current.map((r) => ({ ...r, user_id: 'viewer' }))
    await mount()
    fireEvent.click(screen.getByRole('button', { name: 'Expand all' }))
    await settle()
    expect(screen.queryByTestId('press-place-away')).toBeNull()
    expect(screen.queryByTestId('press-place-on-lot')).toBeNull()
    expect(pressIo.readSetup).not.toHaveBeenCalled()
  })
})

describe('PeopleHoursApprovalsQueueModal — a clock that carries past midnight', () => {
  beforeEach(() => {
    stampsBox.current = new Map()
    waitingBox.current = []
    blocksBox.current = []
    // Monday 9:00 PM to 11:59 PM Central, closed by the app; Tuesday 12:00 AM to 1:30 AM, opened by it; and a
    // Wednesday session nobody clocked out of.
    rowsBox.current = [
      session('mon-night', '2026-09-29T02:00:00Z', '2026-09-29T04:59:59.999Z', 'Bids'),
      { ...session('tue-midnight', '2026-09-29T05:00:00Z', '2026-09-29T06:30:00Z', 'Bids'), work_date: '2026-09-29' },
      session('wed-forgot', '2026-09-30T20:00:00Z', '2026-10-01T04:59:59.999Z', 'Shop'),
    ]
    rowsBox.current[0] = { ...rowsBox.current[0]!, work_date: '2026-09-28' }
    carryBox.current = [{ id: 'tue-midnight', carried_from_session_id: 'mon-night' }]
  })

  it('marks both halves of the night, and keeps the warning for a clock out nobody made', async () => {
    await mount()
    fireEvent.click(screen.getByRole('button', { name: 'Expand all' }))
    expect(await screen.findByText('carried on past midnight')).toBeTruthy()
    expect(screen.getByText('started by the app at midnight')).toBeTruthy()
    // One warning, on Wednesday's session: Monday's 11:59 PM end is no forgotten clock out.
    expect(screen.getAllByText('still clocked in at midnight')).toHaveLength(1)
  })

  it('reads as before when no night was carried', async () => {
    carryBox.current = []
    await mount()
    fireEvent.click(screen.getByRole('button', { name: 'Expand all' }))
    await settle()
    expect(screen.queryByText('carried on past midnight')).toBeNull()
    expect(screen.getAllByText('still clocked in at midnight')).toHaveLength(2)
  })
})
