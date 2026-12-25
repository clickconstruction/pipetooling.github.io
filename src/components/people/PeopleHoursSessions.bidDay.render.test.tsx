// @vitest-environment jsdom
/**
 * People → Hours, the bids of a day as labels (punch list #469). The section makes one read of the kept rows for the
 * sessions it shows, and a session whose day has them draws labels where its note was. On the office job the job's
 * place says Bids. A rejected session keeps its note as written, and the search finds a session by a bid on its
 * labels. Every person, bid and time here is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { stubPhoneWidth } from '../../test/phoneWidth'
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
const OFFICE_JOB = 'job-office'
const fetchKept = vi.hoisted(() => vi.fn())

vi.mock('../../lib/clock/bidDayLabelsIo', () => ({
  fetchKeptBidDays: fetchKept,
  fetchBidLabelNames: async () => [
    { id: 'b1', bid_number: '901', project_name: 'ZZ Test Medical Office', service_type_id: null },
    { id: 'b2', bid_number: '902', project_name: 'ZZ Test Warehouse', service_type_id: null },
  ],
}))
vi.mock('../../lib/bids/bidJobsOpenedIo', () => ({ loadJobsOpenedFromBids: async () => [] }))
const fetchSaid = vi.hoisted(() => vi.fn(async (): Promise<unknown[]> => []))
vi.mock('../../lib/clock/bidDaySaidIo', () => ({ fetchSaidStretches: fetchSaid, saveSaidStretch: async () => undefined }))
vi.mock('../../lib/overheadOfficeJobSettings', () => ({ fetchOverheadOfficeJobLedgerIdFromAppSettings: async () => 'job-office' }))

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

const keptRow = (bidId: string, changes: number, seen: unknown = null) => ({
  user_id: 'u-Dana Sample',
  work_date: DAY,
  bid_id: bidId,
  state: 'kept',
  source: 'app',
  seen_seconds: 900,
  tabs: ['pricing'],
  changes,
  seen,
})

function props(search: string): PeopleHoursSessionsProps {
  return {
    open: true,
    onToggle: vi.fn(),
    canAccessPay: true,
    authUserId: 'u-lead',
    activeClockSessions: [],
    pendingApprovalClockSessions: [
      row('p1', 'Dana Sample', 'Called the supplier back.', { job_ledger_id: OFFICE_JOB }),
      row('p2', 'Ben Other', 'cleanup'),
    ],
    approvedClockSessions: [],
    rejectedClockSessions: [row('r1', 'Dana Sample', 'a note left as written', { rejected_at: `${DAY}T20:00:00Z` })],
    hoursClockSessionsSearch: search,
    setHoursClockSessionsSearch: vi.fn(),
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

afterEach(() => {
  cleanup()
  fetchKept.mockReset()
  fetchSaid.mockReset()
  fetchSaid.mockResolvedValue([])
})

describe('PeopleHoursSessions, the bids of a day as labels', () => {
  it('draws the labels where the note was, says Bids in the office job’s place, and reads once', async () => {
    fetchKept.mockResolvedValue([keptRow('b1', 4), keptRow('b2', 0)])
    const { container } = renderWithProviders(<PeopleHoursSessions {...props('')} />)
    fireEvent.click(screen.getByRole('button', { name: /Pending sessions/ }))
    await waitFor(() => expect(container.querySelector('[data-session-bid-labels]')).toBeTruthy())

    // One read for the lists together: the people on screen, and the one day they share.
    expect(fetchKept).toHaveBeenCalledTimes(1)
    expect(fetchKept.mock.calls[0]).toEqual([['u-Ben Other', 'u-Dana Sample'], DAY, DAY])

    const labels = container.querySelector('[data-session-bid-labels]')!
    expect(labels.textContent).toContain('2 bids.')
    expect(labels.querySelectorAll('[data-label-kind]').length).toBe(2)
    expect(labels.querySelector('[data-typed-note]')?.textContent).toBe('Dana wrote: Called the supplier back.')
    expect(screen.getByText('Bids · 2')).toBeTruthy()

    // The other person's row and the rejected row read as they always have.
    expect(container.querySelectorAll('[data-session-bid-labels]').length).toBe(1)
    expect(screen.getByText('cleanup')).toBeTruthy()
    expect(screen.getByText('a note left as written')).toBeTruthy()
  })

  it('draws the bar of the day when the rows hold their stretches', async () => {
    // Two stretches apart from each other, inside the session's two hours (14:00 to 16:00 UTC that day).
    const start = Date.parse(`${DAY}T14:30:00Z`) / 1000
    fetchKept.mockResolvedValue([keptRow('b1', 4, [[start, 300], [start + 1800, 200]]), keptRow('b2', 0, [])])
    const { container } = renderWithProviders(<PeopleHoursSessions {...props('')} />)
    fireEvent.click(screen.getByRole('button', { name: /Pending sessions/ }))
    await waitFor(() => expect(container.querySelector('[data-bid-day-bar]')).toBeTruthy())
    expect(container.querySelectorAll('[data-bid-day-bar] [role="img"] > span:not([data-likely-block]):not([data-said-block])').length).toBe(2)
    expect(container.querySelector('[data-session-bid-labels]')?.textContent).toContain('Seen 8 min of 2 h.')
  })

  it('spreads the whole office session over its bids, the seen and the likely apart (punch list #475)', async () => {
    // The session is two hours on the office job. One bid is seen at 14:30, the other at 15:30, five minutes each.
    const secs = (hm: string) => Date.parse(`${DAY}T${hm}:00Z`) / 1000
    fetchKept.mockResolvedValue([keptRow('b1', 4, [[secs('14:30'), 300]]), keptRow('b2', 0, [[secs('15:30'), 300]])])
    const { container } = renderWithProviders(<PeopleHoursSessions {...props('')} />)
    fireEvent.click(screen.getByRole('button', { name: /Pending sessions/ }))
    await waitFor(() => expect(container.querySelector('[data-bid-day-bar]')).toBeTruthy())
    const labels = container.querySelector('[data-session-bid-labels]')!
    expect(labels.textContent).toContain('2 bids. Seen 10 min of 2 h. The other 1 h 50 m is likely time.')
    // The rule is not a session's to repeat. A pressed label says it.
    expect(labels.textContent).not.toContain('A quiet stretch goes to the bid opened next.')
    const chips = [...labels.querySelectorAll('[data-label-kind]')].map((el) => el.textContent ?? '')
    // Up to its last touch at 14:35 the time is the first bid's. From there to the clock out it is the second's.
    expect(chips.find((c) => c.includes('ZZ Test Medical Office'))).toContain('seen 5 min · likely 35 min')
    expect(chips.find((c) => c.includes('ZZ Test Warehouse'))).toContain('seen 5 min · likely 1 h 25 m')
    // Two blocks the app saw, and three lighter ones around them.
    expect(labels.querySelectorAll('[data-bid-day-bar] [role="img"] > span:not([data-likely-block]):not([data-said-block])').length).toBe(2)
    expect(labels.querySelectorAll('[data-likely-block]').length).toBe(3)
    expect(labels.querySelector('[data-bid-day-bar] [role="img"]')?.getAttribute('aria-label')).toContain('A lighter block is likely time.')
  })

  it('draws what the person said of a quiet stretch, and offers no press to change it here (punch list #475, pick 3)', async () => {
    const secs = (hm: string) => Date.parse(`${DAY}T${hm}:00Z`) / 1000
    fetchKept.mockResolvedValue([keptRow('b1', 4, [[secs('14:30'), 300]]), keptRow('b2', 0, [[secs('15:30'), 300]])])
    // The person said the 55 minutes after the first bid stayed on it, and the last 25 were on no bid.
    fetchSaid.mockResolvedValue([
      { user_id: 'u-Dana Sample', work_date: DAY, from_at: `${DAY}T14:35:00Z`, to_at: `${DAY}T15:30:00Z`, bid_id: 'b1' },
      { user_id: 'u-Dana Sample', work_date: DAY, from_at: `${DAY}T15:35:00Z`, to_at: `${DAY}T16:00:00Z`, bid_id: null },
    ])
    const { container } = renderWithProviders(<PeopleHoursSessions {...props('')} />)
    fireEvent.click(screen.getByRole('button', { name: /Pending sessions/ }))
    await waitFor(() => expect(container.querySelector('[data-said-block]')).toBeTruthy())
    expect(fetchSaid.mock.calls[0]).toEqual([['u-Ben Other', 'u-Dana Sample'], DAY, DAY])
    const labels = container.querySelector('[data-session-bid-labels]')!
    expect(labels.textContent).toContain(
      '2 bids. Seen 10 min of 2 h. The other 1 h 25 m is likely time. 55 min of it was placed by hand. 25 min was marked as not on a bid.',
    )
    const chips = [...labels.querySelectorAll('[data-label-kind]')].map((el) => el.textContent ?? '')
    expect(chips.find((c) => c.includes('ZZ Test Medical Office'))).toContain('seen 5 min · said 55 min · likely 1 h 30 m')
    expect(chips.find((c) => c.includes('ZZ Test Warehouse'))).toContain('seen 5 min · likely 5 min')
    expect(labels.querySelectorAll('[data-said-block="bid"]').length).toBe(1)
    expect(labels.querySelectorAll('[data-said-block="none"]').length).toBe(1)
    expect(labels.querySelector('[data-bid-day-bar] [role="img"]')?.getAttribute('aria-label')).toContain('A thin strong band is time placed by hand.')
    // The office reads the result. The press is the person's, in My Time.
    expect(container.querySelector('[data-quiet-lines]')).toBeNull()
  })

  it('the search finds a session by a bid on its labels', async () => {
    fetchKept.mockResolvedValue([keptRow('b1', 4), keptRow('b2', 0)])
    const { container } = renderWithProviders(<PeopleHoursSessions {...props('warehouse')} />)
    await waitFor(() => expect(container.querySelector('[data-session-bid-labels]')).toBeTruthy())
    expect(screen.getByText('Pending sessions (1 of 2 matching)')).toBeTruthy()
  })

  it('a read that fails leaves every row with its note', async () => {
    fetchKept.mockRejectedValue(new Error('offline'))
    const { container } = renderWithProviders(<PeopleHoursSessions {...props('')} />)
    fireEvent.click(screen.getByRole('button', { name: /Pending sessions/ }))
    await waitFor(() => expect(fetchKept).toHaveBeenCalled())
    expect(container.querySelector('[data-session-bid-labels]')).toBeNull()
    expect(screen.getByText('Called the supplier back.')).toBeTruthy()
  })
})

// Punch list #523, PR 5: on the office job a day of bids says Bids in the job's place, and the job was a hover away.
describe('PeopleHoursSessions on a phone, the job behind a day of bids', () => {
  const office = { hcp_number: '9000', click_number: null, job_name: 'ZZ Test Office', job_address: '1 Made Up Way', service_type_id: null }
  function withOfficeJob(): PeopleHoursSessionsProps {
    const p = props('')
    p.pendingApprovalClockSessions = [
      row('p1', 'Dana Sample', 'Called the supplier back.', { job_ledger_id: OFFICE_JOB, jobs_ledger: office } as Partial<ClockSessionRow>),
    ]
    return p
  }

  it('a phone draws the job under Bids, and the section carries the pay windows’ mark', async () => {
    stubPhoneWidth(true)
    try {
      fetchKept.mockResolvedValue([keptRow('b1', 4), keptRow('b2', 0)])
      const { container } = renderWithProviders(<PeopleHoursSessions {...withOfficeJob()} />)
      expect(container.querySelector('#people-hours-sessions')?.hasAttribute('data-pay-window')).toBe(true)
      fireEvent.click(screen.getByRole('button', { name: /Pending sessions/ }))
      await waitFor(() => expect(screen.getByText('Bids · 2')).toBeTruthy())
      expect(container.querySelector('[data-job-behind]')?.textContent).toContain('ZZ Test Office')
    } finally {
      stubPhoneWidth(false)
    }
  })

  it('a desk keeps the job on the hover', async () => {
    fetchKept.mockResolvedValue([keptRow('b1', 4), keptRow('b2', 0)])
    const { container } = renderWithProviders(<PeopleHoursSessions {...withOfficeJob()} />)
    fireEvent.click(screen.getByRole('button', { name: /Pending sessions/ }))
    await waitFor(() => expect(screen.getByText('Bids · 2')).toBeTruthy())
    expect(container.querySelector('[data-job-behind]')).toBeNull()
    expect(screen.getByText('Bids · 2').getAttribute('title')).toContain('ZZ Test Office')
  })
})
