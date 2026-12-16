// @vitest-environment jsdom
/**
 * Punch list #469, the week's office-job row on My time. The week's detail is one row a job. Where a day on the
 * office job kept a list of bids, that row reads 'Bids · 4' with the office job on hover, and opens to one line of
 * labels above the notes typed that week. Every job, bid and note here is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'

const OFFICE = '00000000-0000-0000-0000-00000000aaaa'
const FIELD = '00000000-0000-0000-0000-00000000bbbb'
const h = vi.hoisted(() => ({
  role: 'estimator',
  sessions: [] as Array<Record<string, unknown>>,
  kept: vi.fn(),
  names: vi.fn(),
  officeJob: vi.fn(),
}))

vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../test/renderSmokeMocks')
  const stub = makeSupabaseStub()
  const answer = (data: unknown) => {
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'is', 'gte', 'lte', 'in', 'order', 'range', 'limit']) b[m] = () => b
    b.then = (f?: (v: unknown) => unknown, r?: (e: unknown) => unknown) => Promise.resolve({ data, error: null }).then(f, r)
    return b
  }
  return {
    supabase: {
      ...stub,
      from: (table: string) => (table === 'clock_sessions' ? answer(h.sessions) : stub.from()),
      rpc: (name: string) =>
        name === 'get_jobs_ledger_by_ids'
          ? answer([
              { id: '00000000-0000-0000-0000-00000000aaaa', hcp_number: '100', click_number: '', job_name: 'ZZ Test Office', job_address: '1 Test St', service_type_id: null },
              { id: '00000000-0000-0000-0000-00000000bbbb', hcp_number: '502', click_number: '', job_name: 'ZZ Test Field Job', job_address: '2 Test St', service_type_id: null },
            ])
          : stub.rpc(),
    },
  }
})
vi.mock('../hooks/useAuth', async () => {
  const { makeUseAuthValue } = await import('../test/renderSmokeMocks')
  const useAuth = () => makeUseAuthValue({ role: h.role })
  return { useAuth, useOptionalAuth: useAuth }
})
vi.mock('../lib/clock/bidDayLabelsIo', () => ({ fetchKeptBidDays: h.kept, fetchBidLabelNames: h.names }))
vi.mock('../lib/overheadOfficeJobSettings', () => ({ fetchOverheadOfficeJobLedgerIdFromAppSettings: h.officeJob }))
vi.mock('../lib/bids/bidJobsOpenedIo', () => ({ loadJobsOpenedFromBids: async () => [] }))

import { renderWithProviders, SMOKE_AUTH_USER_ID } from '../test/renderSmokeMocks'
import { todayYmdInAppTz } from '../utils/dateUtils'
import DashboardMyTimeSection from './DashboardMyTimeSection'

const today = todayYmdInAppTz()
const session = (id: string, job: string, notes: string, hoursAgo: number) => ({
  id,
  clocked_in_at: new Date(Date.now() - hoursAgo * 3_600_000).toISOString(),
  clocked_out_at: new Date(Date.now() - (hoursAgo - 1) * 3_600_000).toISOString(),
  work_date: today,
  notes,
  job_ledger_id: job,
  bid_id: null,
  approved_at: null,
  origin: 'manual',
  salary_segment_index: null,
})
const bid = (n: number) => `0b1d0000-0000-4000-8000-0000000b${n}`
const keptRow = (n: number, over: Record<string, unknown> = {}) => ({ user_id: SMOKE_AUTH_USER_ID, work_date: today, bid_id: bid(n), state: 'kept', source: 'app', seen_seconds: 600 + n, tabs: ['pricing'], changes: 2, seen: null, ...over })
const nameRow = (n: number) => ({ id: bid(n), bid_number: `${n}`, project_name: `ZZ Test Bid ${n}`, service_type_id: null })

function draw() {
  renderWithProviders(<DashboardMyTimeSection userId={SMOKE_AUTH_USER_ID} hoursDaysCorrect={new Set()} />)
}

async function openDetail() {
  fireEvent.click(await screen.findByRole('button', { name: /This week detail/ }))
}

afterEach(() => {
  cleanup()
  h.role = 'estimator'
  h.sessions = []
  h.kept.mockReset()
  h.names.mockReset()
  h.officeJob.mockReset()
})

describe('DashboardMyTimeSection — the week’s office-job row reading as bids (punch list #469)', { timeout: 15_000 }, () => {
  it('says Bids · 4 in the office job’s place, with the job on hover, and draws the labels above the notes', async () => {
    h.sessions = [session('s1', OFFICE, 'Called the GC', 5), session('s2', FIELD, 'Set the tub', 3)]
    h.officeJob.mockResolvedValue(OFFICE)
    h.kept.mockResolvedValue([keptRow(412), keptRow(431), keptRow(398, { changes: 0, tabs: ['submission-followup'] }), keptRow(420, { source: 'person', seen_seconds: null, tabs: [], changes: 0 })])
    h.names.mockResolvedValue([nameRow(412), nameRow(431), nameRow(398), nameRow(420)])
    draw()
    await openDetail()
    const row = await screen.findByText('Bids · 4')
    expect(row.getAttribute('title')).toMatch(/^Bids · 4, on .*100.*ZZ Test Office/)
    // The field job's row keeps its job.
    expect(screen.getByText(/ZZ Test Field Job/)).toBeTruthy()

    const line = screen.getByTestId('my-time-week-bid-labels')
    const shown = [...line.querySelectorAll('[data-label-kind]')]
    expect(shown.map((l) => l.getAttribute('data-label-kind'))).toEqual(['changed', 'changed', 'opened'])
    expect(line.textContent).toContain('ZZ Test Bid 431')
    expect(line.textContent).toContain('priced')
    expect(line.textContent).not.toMatch(/hrs|minutes/)
    // The notes typed that week stay under the labels, with their hours.
    expect(screen.getByText('Called the GC')).toBeTruthy()

    fireEvent.click(within(line).getByRole('button', { name: 'All 4 bids' }))
    expect(line.querySelectorAll('[data-label-kind]')).toHaveLength(4)
    expect(within(line).getByRole('button', { name: 'Fewer' })).toBeTruthy()
    // One read of the kept rows for the weeks on screen, for this person alone.
    expect(h.kept).toHaveBeenCalledTimes(1)
    expect(h.kept.mock.calls[0]![0]).toEqual([SMOKE_AUTH_USER_ID])
  })

  it('leaves the row as the office job in a week that kept no list', async () => {
    h.sessions = [session('s1', OFFICE, 'Called the GC', 5)]
    h.officeJob.mockResolvedValue(OFFICE)
    h.kept.mockResolvedValue([])
    draw()
    await openDetail()
    await screen.findByText(/ZZ Test Office/)
    await waitFor(() => expect(h.kept).toHaveBeenCalled())
    expect(screen.queryByText(/^Bids · /)).toBeNull()
    expect(screen.queryByTestId('my-time-week-bid-labels')).toBeNull()
    expect(h.names).not.toHaveBeenCalled()
  })

  it('reads no kept list for a week with no day on the office job, or for a role that does not work on bids', async () => {
    h.sessions = [session('s2', FIELD, 'Set the tub', 3)]
    h.officeJob.mockResolvedValue(OFFICE)
    draw()
    await openDetail()
    await screen.findByText(/ZZ Test Field Job/)
    await waitFor(() => expect(h.officeJob).toHaveBeenCalled())
    expect(h.kept).not.toHaveBeenCalled()
    cleanup()

    h.officeJob.mockClear()
    h.role = 'helpers'
    h.sessions = [session('s1', OFFICE, 'Swept the shop', 5)]
    draw()
    await openDetail()
    await screen.findByText(/ZZ Test Office/)
    expect(h.officeJob).not.toHaveBeenCalled()
    expect(h.kept).not.toHaveBeenCalled()
  })
})
