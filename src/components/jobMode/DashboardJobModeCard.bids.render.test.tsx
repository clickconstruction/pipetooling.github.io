// @vitest-environment jsdom
/**
 * Punch list #469, the Job Mode step. While the clock is on the office job, or on no job, the card's header counts
 * the bids of the day so far where the job's name was, for a role that works on bids. A press on the count opens the
 * day's list in a window with one press that keeps it. The supabase stub is the press bar smoke's. Every name and
 * bid here is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'

const OFFICE = '00000000-0000-0000-0000-00000000aaaa'
const JOB_B = '00000000-0000-0000-0000-00000000bbbb'
const B412 = '0b1d0000-0000-4000-8000-00000000b412'

const scenario: {
  blocks: Array<Record<string, unknown>>
  openSession: Record<string, unknown> | null
  visited: Array<{ job_ledger_id: string }>
  role: string
  phone: boolean
} = { blocks: [], openSession: null, visited: [], role: 'estimator', phone: false }

const h = vi.hoisted(() => ({ fetchDay: vi.fn(), saveDay: vi.fn(), officeJob: vi.fn() }))

function ledgerJoin(n: number, name: string) {
  return { hcp_number: `${n}`, click_number: null, job_name: name, job_address: `${n} Test St`, service_type_id: null }
}

function makeBlocks(): Array<Record<string, unknown>> {
  return [
    { id: 'blk-1', job_id: OFFICE, time_start: '08:00', time_end: '12:00', jobs_ledger: ledgerJoin(100, 'ZZ Test Office') },
    { id: 'blk-2', job_id: JOB_B, time_start: '13:00', time_end: '17:00', jobs_ledger: ledgerJoin(502, 'Smoke Job 2') },
  ]
}

vi.mock('../../lib/supabase', () => {
  function makeBuilder(table: string) {
    let single = false
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'insert', 'update', 'eq', 'neq', 'is', 'in', 'or', 'not', 'order', 'range', 'limit', 'abortSignal', 'filter']) builder[m] = () => builder
    builder.single = () => { single = true; return builder }
    builder.maybeSingle = () => { single = true; return builder }
    const result = () => {
      if (table === 'job_schedule_blocks') return Promise.resolve({ data: scenario.blocks, error: null, count: 0 })
      if (table === 'clock_sessions') {
        return single
          ? Promise.resolve({ data: scenario.openSession, error: null, count: 0 })
          : Promise.resolve({ data: scenario.visited, error: null, count: 0 })
      }
      if (table === 'jobs_ledger' && single) return Promise.resolve({ data: { pct_complete: 40, status: 'working' }, error: null, count: 0 })
      return Promise.resolve({ data: single ? null : [], error: null, count: 0 })
    }
    builder.then = (f?: (v: unknown) => unknown, r?: (e: unknown) => unknown) => result().then(f, r)
    builder.catch = (r?: (e: unknown) => unknown) => result().catch(r)
    builder.finally = (f?: () => void) => result().finally(f)
    return builder
  }
  const channel = () => {
    const ch: Record<string, unknown> = {}
    ch.on = () => ch
    ch.subscribe = () => ch
    ch.unsubscribe = () => Promise.resolve('ok')
    return ch
  }
  return {
    supabase: {
      from: (table: string) => makeBuilder(table),
      rpc: () => makeBuilder('__rpc__'),
      channel,
      removeChannel: () => {},
      functions: { invoke: () => Promise.resolve({ data: null, error: null }) },
      auth: {
        getSession: () => Promise.resolve({ data: { session: null }, error: null }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      },
    },
  }
})

vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1' }, role: scenario.role, profileName: 'Dana Whitlock' }) }))
vi.mock('../../hooks/useNarrowViewport640', () => ({ useNarrowViewport640: () => scenario.phone }))
vi.mock('../../lib/clock/bidDayIo', () => ({ fetchMyBidDay: h.fetchDay, saveMyBidDay: h.saveDay }))
vi.mock('../../lib/overheadOfficeJobSettings', () => ({ fetchOverheadOfficeJobLedgerIdFromAppSettings: h.officeJob }))
vi.mock('../../lib/bids/bidJobsOpenedIo', () => ({ loadJobsOpenedFromBids: async () => [] }))
vi.mock('../../lib/fetchWorkingBoardClockBidPicks', () => ({ fetchWorkingBoardClockBidPicks: async () => [] }))

import { renderWithProviders } from '../../test/renderSmokeMocks'
import { UpdateFocusOpenerBridgeProvider } from '../../contexts/UpdateFocusOpenerBridgeContext'
import { LedgerDisplayPrefixProvider } from '../../contexts/LedgerDisplayPrefixContext'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import DashboardJobModeCard from './DashboardJobModeCard'

const clockIn = new Date(Date.now() - 3 * 60 * 60 * 1000)
const at = (minutes: number) => new Date(Math.floor((clockIn.getTime() + minutes * 60_000) / 300_000) * 300_000).toISOString()
const emptyDay = {
  day: todayYmdInAppTz(),
  from: new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString(),
  to: new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(),
  now: new Date().toISOString(),
  changes: [],
  beats: [],
  kept: [],
  sessions: [{ in: clockIn.toISOString(), out: null }],
  bids: [],
}
const day = {
  ...emptyDay,
  changes: [{ bid_id: B412, at: at(30), own: 4, app: 0, tables: ['bid_pricing_assignments'] }],
  beats: [{ bid_id: B412, tab: 'pricing', at: at(30), seconds: 300 }],
  bids: [{ id: B412, bid_number: '412', project_name: 'ZZ Test Ridgeway Clinic', service_type_id: null }],
}

function renderCard() {
  return renderWithProviders(
    <UpdateFocusOpenerBridgeProvider>
      <LedgerDisplayPrefixProvider authUserId="u1">
        <DashboardJobModeCard userId="u1" onLeaveReport={() => {}} onTurnaway={() => {}} canClockOut />
      </LedgerDisplayPrefixProvider>
    </UpdateFocusOpenerBridgeProvider>,
  )
}

function viewport(width: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: width })
  scenario.phone = width <= 640
}

const onTheClock = (over: { job?: string | null; bid?: string | null; role?: string } = {}) =>
  Object.assign(scenario, {
    blocks: makeBlocks(),
    openSession: { id: 'sess-1', job_ledger_id: over.job === undefined ? OFFICE : over.job, bid_id: over.bid ?? null },
    visited: [],
    role: over.role ?? 'estimator',
  })

afterEach(() => {
  cleanup()
  h.fetchDay.mockReset()
  h.saveDay.mockReset()
  h.officeJob.mockReset()
  document.documentElement.style.removeProperty('--job-mode-press-bar')
})

describe('DashboardJobModeCard — the bids of the day so far (punch list #469)', { timeout: 15_000 }, () => {
  it('on the office job, the header counts the day’s bids where the job’s name was, with the job under it', async () => {
    viewport(1280)
    onTheClock()
    h.officeJob.mockResolvedValue(OFFICE)
    h.fetchDay.mockResolvedValue(day)
    renderCard()
    const press = await screen.findByTestId('job-mode-bids-press')
    expect(press.textContent).toBe('Bids · 1 ›')
    expect(press.getAttribute('aria-label')).toBe('Bids · 1. Open your bids today.')
    expect(screen.getByTestId('job-mode-bids-under').textContent).toMatch(/^On .*100 · ZZ Test Office$/)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('a press opens the day’s list in a window, and Keep my list keeps it and reads the count again', async () => {
    viewport(375)
    onTheClock()
    h.officeJob.mockResolvedValue(OFFICE)
    h.fetchDay.mockResolvedValue(day)
    h.saveDay.mockResolvedValue(1)
    renderCard()
    fireEvent.click(await screen.findByTestId('job-mode-bids-press'))
    const win = await screen.findByRole('dialog', { name: 'Your bids today' })
    expect(win.textContent).toContain('The bids you worked on so far today.')
    const keep = await screen.findByRole('button', { name: 'Keep my list · 1 bid' })
    const readsBefore = h.fetchDay.mock.calls.length
    fireEvent.click(keep)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const [workDate, entries] = h.saveDay.mock.calls[0] as [string, Array<{ bid_id: string; state: string }>]
    expect(workDate).toBe(day.day)
    expect(entries.map((e) => `${e.bid_id}:${e.state}`)).toEqual([`${B412}:kept`])
    await waitFor(() => expect(h.fetchDay.mock.calls.length).toBeGreaterThan(readsBefore))
  })

  it('the window says so while the day is read and when it cannot be, and Close closes it', async () => {
    viewport(1280)
    onTheClock()
    h.officeJob.mockResolvedValue(OFFICE)
    h.fetchDay.mockResolvedValueOnce(day).mockRejectedValue(new Error('offline'))
    renderCard()
    fireEvent.click(await screen.findByTestId('job-mode-bids-press'))
    const win = await screen.findByRole('dialog', { name: 'Your bids today' })
    await waitFor(() => expect(win.textContent).toContain('Your day could not be read. Close this and open it again.'))
    expect((screen.getByTestId('job-mode-bids-keep') as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('on no job at all, the header counts the bids and says so, and the office job is never read', async () => {
    viewport(1280)
    onTheClock({ job: null })
    h.fetchDay.mockResolvedValue(day)
    renderCard()
    expect((await screen.findByTestId('job-mode-bids-press')).textContent).toBe('Bids · 1 ›')
    expect(screen.getByTestId('job-mode-bids-under').textContent).toBe('Clocked in with no job')
    expect(h.officeJob).not.toHaveBeenCalled()
  })

  it('keeps the job’s own header on a day with no bid yet, and when the day cannot be read', async () => {
    viewport(1280)
    onTheClock()
    h.officeJob.mockResolvedValue(OFFICE)
    h.fetchDay.mockResolvedValue(emptyDay)
    const first = renderCard()
    await screen.findByText('ZZ Test Office')
    await waitFor(() => expect(h.fetchDay).toHaveBeenCalled())
    expect(screen.queryByTestId('job-mode-bids-press')).toBeNull()
    first.unmount()

    h.fetchDay.mockReset()
    h.fetchDay.mockRejectedValue(new Error('offline'))
    renderCard()
    await screen.findByText('ZZ Test Office')
    await waitFor(() => expect(h.fetchDay).toHaveBeenCalled())
    expect(screen.queryByTestId('job-mode-bids-press')).toBeNull()
  })

  it('reads nothing on a job in the field, on a bid, or for a role that does not work on bids', async () => {
    viewport(1280)
    h.officeJob.mockResolvedValue(OFFICE)
    h.fetchDay.mockResolvedValue(day)

    onTheClock({ job: JOB_B })
    const field = renderCard()
    await screen.findByText('Smoke Job 2')
    await waitFor(() => expect(h.officeJob).toHaveBeenCalled())
    expect(h.fetchDay).not.toHaveBeenCalled()
    expect(screen.queryByTestId('job-mode-bids-press')).toBeNull()
    field.unmount()

    h.officeJob.mockClear()
    onTheClock({ role: 'helpers' })
    renderCard()
    await screen.findByText('ZZ Test Office')
    expect(h.officeJob).not.toHaveBeenCalled()
    expect(h.fetchDay).not.toHaveBeenCalled()
    expect(screen.queryByTestId('job-mode-bids-press')).toBeNull()
  })
})
