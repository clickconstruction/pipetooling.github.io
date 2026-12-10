import { beforeEach, describe, expect, it, vi } from 'vitest'
import { loadScheduleMoney, scheduleHoldsRead, scheduleHoldsState } from './scheduleIo'
import { loadGcCrewOnSite, loadGcDailyLogs } from './dailyLogIo'
import { loadGcSubmittals } from './submittalsIo'
import { loadGcRfis } from './rfisIo'
import { loadGcChangeOrdersOffice } from './changeOrderOfficeIo'
import { loadGcChangeOrderHoldsSoft } from './changeOrderHoldsIo'
import { NO_CHANGE_ORDER_HOLDS } from './changeOrderHolds'
import { chartHolds } from './schedule/chartHolds'
import { loadGcDraws } from './drawsIo'
import { loadGcBillingRows, loadGcChangeOrders } from './gcIo'
import { NO_DRAWS, withDraws, withTradeChanges, type DrawTables } from './drawRows'
import type { DailyLogRow } from './dailyLogRows'
import { initialGcState } from './schedule/testState'
import type { GcState } from './types'

vi.mock('./dailyLogIo', () => ({ loadGcDailyLogs: vi.fn(), loadGcCrewOnSite: vi.fn() }))
vi.mock('./submittalsIo', () => ({ loadGcSubmittals: vi.fn(() => Promise.resolve({ submittals: [], holds: [], rounds: [] })) }))
vi.mock('./rfisIo', () => ({ loadGcRfis: vi.fn(() => Promise.resolve({ rfis: [], holds: [] })) }))
vi.mock('./changeOrderOfficeIo', () => ({ loadGcChangeOrdersOffice: vi.fn(() => Promise.resolve([])) }))
vi.mock('./changeOrderHoldsIo', () => ({ loadGcChangeOrderHoldsSoft: vi.fn(() => Promise.resolve({ tables: { holds: [], lifts: [] }, problem: null })) }))
vi.mock('./drawsIo', () => ({ loadGcDraws: vi.fn() }))
vi.mock('./gcIo', () => ({ loadGcBillingRows: vi.fn(), loadGcChangeOrders: vi.fn() }))
vi.mock('./drawRows', async (importOriginal) => {
  const real = await importOriginal<typeof import('./drawRows')>()
  return { ...real, withDraws: vi.fn(real.withDraws), withTradeChanges: vi.fn(real.withTradeChanges) }
})

/** The board as the page reads it: Fair Oaks D with no logs laid yet. */
function board(): GcState {
  const s = initialGcState()
  return { ...s, projects: s.projects.map((p) => (p.id === 'fairoaksd' ? { ...p, dailyLogs: undefined } : p)) }
}
/** Tuesday Sep 29's log: rain, our plumbing crew typed as 3, the steel crew 4. */
const tuesday: DailyLogRow = {
  id: 'log-29', project_id: 'fairoaksd', log_date: '2026-09-29', sky: 'rain', high: 72, low: 61, weather_stop: false, done: 'Steel on the east bay.', visitors: '',
  photos_url: null, written_on: '2026-09-29', written_by: 'u1', created_at: '2026-09-29T22:00:00Z', updated_at: '2026-09-29T22:00:00Z',
  customer_line: null, customer_line_es: null,
  gc_daily_log_crews: [{ log_id: 'log-29', package_id: 'fplumb', workers: 3 }, { log_id: 'log-29', package_id: 'fsteel', workers: 4 }],
  gc_daily_log_delays: [{ id: 'd1', log_id: 'log-29', position: 0, package_id: 'fsteel', reason: 'weather', note: 'Rain until noon' }],
}
const fairOaks = (s: GcState) => s.projects.find((p) => p.id === 'fairoaksd')!
const TABLES: DrawTables = { ...NO_DRAWS, sows: [{ id: 'sow-1', package_id: 'fplumb' }] }
const packageIds = () => fairOaks(board()).packages.map((k) => k.id)

describe('scheduleHoldsState (the schedule’s PR 16a)', () => {
  beforeEach(() => {
    vi.mocked(loadGcDailyLogs).mockReset().mockResolvedValue([tuesday])
    vi.mocked(loadGcCrewOnSite).mockReset().mockResolvedValue([{ package_id: 'fplumb', work_date: '2026-09-29', people: 5 }])
    vi.mocked(loadGcSubmittals).mockClear()
    vi.mocked(loadGcRfis).mockClear()
    vi.mocked(loadGcChangeOrdersOffice).mockReset().mockResolvedValue([])
    vi.mocked(loadGcChangeOrderHoldsSoft).mockReset().mockResolvedValue({ tables: NO_CHANGE_ORDER_HOLDS, problem: null })
    vi.mocked(loadGcDraws).mockReset().mockResolvedValue(TABLES)
    vi.mocked(withDraws).mockClear()
    vi.mocked(withTradeChanges).mockClear()
  })

  it('lays the job’s logs over the board, with our crew’s clock-ins in place of its typed count', async () => {
    const s = await scheduleHoldsState(board(), 'fairoaksd', { logs: true, today: '2026-10-02' })
    expect(loadGcDailyLogs).toHaveBeenCalledWith(['fairoaksd'])
    expect(loadGcCrewOnSite).toHaveBeenCalledWith('fairoaksd', '2026-07-01', '2026-10-02')
    const log = fairOaks(s).dailyLogs?.find((l) => l.date === '2026-09-29')
    expect(log?.crews).toEqual([{ packageId: 'fsteel', workers: 4 }, { packageId: 'fplumb', workers: 5 }])
    expect(log?.delays).toEqual([{ packageId: 'fsteel', reason: 'weather', note: 'Rain until noon' }])
    expect(loadGcSubmittals).toHaveBeenCalledWith(['fairoaksd'])
    expect(loadGcRfis).toHaveBeenCalledWith(['fairoaksd'])
  })

  it('reads no logs for a reader who may not, and the board’s job keeps none', async () => {
    const s = await scheduleHoldsState(board(), 'fairoaksd')
    expect(loadGcDailyLogs).not.toHaveBeenCalled()
    expect(loadGcCrewOnSite).not.toHaveBeenCalled()
    expect(fairOaks(s).dailyLogs).toBeUndefined()
  })

  it('reads no clock-ins on a job not started, and still lays its logs', async () => {
    const notStarted = board()
    const s0 = { ...notStarted, projects: notStarted.projects.map((p) => (p.id === 'fairoaksd' ? { ...p, startedOn: null } : p)) }
    const s = await scheduleHoldsState(s0, 'fairoaksd', { logs: true, today: '2026-10-02' })
    expect(loadGcCrewOnSite).not.toHaveBeenCalled()
    expect(fairOaks(s).dailyLogs?.find((l) => l.date === '2026-09-29')?.crews).toEqual([{ packageId: 'fsteel', workers: 4 }, { packageId: 'fplumb', workers: 3 }])
  })

  it('lays the job’s change orders through the office’s view for every reader, their money hidden (16b-ii)', async () => {
    vi.mocked(loadGcChangeOrdersOffice).mockResolvedValue([
      { id: 'co-1', project_id: 'fairoaksd', number: 1, description: 'Thicker slab', reason: 'plans', schedule_words: '', package_id: 'fconc', status: 'signed', sent_on: '2026-09-24', answered_on: '2026-09-26', days: 2, days_on_chart: null, signer_contact_id: null, source_message_id: null },
    ])
    const s = await scheduleHoldsState(board(), 'fairoaksd')
    expect(loadGcChangeOrdersOffice).toHaveBeenCalledWith(['fairoaksd'])
    expect(fairOaks(s).changeOrders?.map((c) => [c.number, c.days, c.price, c.cost, c.pctDone])).toEqual([[1, 2, 0, 0, 0]])
  })

  it('lays the trades’ reported percents only behind the draws gate (16c)', async () => {
    await scheduleHoldsState(board(), 'fairoaksd', { logs: true, today: '2026-10-02' })
    expect(loadGcDraws).not.toHaveBeenCalled()
    expect(withDraws).not.toHaveBeenCalled()
    await scheduleHoldsState(board(), 'fairoaksd', { draws: true })
    expect(loadGcDraws).toHaveBeenCalledWith(packageIds())
    expect(withDraws).toHaveBeenCalledWith(expect.anything(), TABLES)
    expect(withTradeChanges).toHaveBeenCalledWith(expect.anything(), TABLES)
  })
})

describe('scheduleHoldsRead: the work the change orders hold (punch list #507)', () => {
  /** Change order 3, sent and not signed, as the office's view reads it. */
  const sent = { id: 'co-3', project_id: 'fairoaksd', number: 3, description: 'Two added hose bibs', reason: 'owner', schedule_words: '', package_id: 'fplumb', status: 'sent', sent_on: '2026-09-28', answered_on: null, days: 0, days_on_chart: null, signer_contact_id: null, source_message_id: null }
  beforeEach(() => {
    vi.mocked(loadGcChangeOrdersOffice).mockReset().mockResolvedValue([sent])
    vi.mocked(loadGcChangeOrderHoldsSoft).mockReset().mockResolvedValue({ tables: NO_CHANGE_ORDER_HOLDS, problem: null })
    vi.mocked(loadGcDraws).mockReset().mockResolvedValue(TABLES)
  })

  it('reads the holds of the change orders the view answered, by their ids, and lays them where the chart reads them', async () => {
    vi.mocked(loadGcChangeOrderHoldsSoft).mockResolvedValue({ tables: { holds: [{ change_order_id: 'co-3', scope_item_id: 'fplumb-4' }], lifts: [] }, problem: null })
    const read = await scheduleHoldsRead(board(), 'fairoaksd')
    expect(loadGcChangeOrderHoldsSoft).toHaveBeenCalledWith(['co-3'])
    expect(read.changeOrderHoldsProblem).toBeNull()
    expect(fairOaks(read.state).changeOrders?.map((c) => [c.number, c.holds])).toEqual([[3, ['fplumb-4']]])
    expect(chartHolds(read.state, fairOaks(read.state)).get('fplumb-4')).toEqual({ kind: 'change_order', words: "change order 3, not signed yet, the customer's move", late: false })
    // The same state, by the older name the window's tests read.
    expect(fairOaks(await scheduleHoldsState(board(), 'fairoaksd')).changeOrders?.[0]?.holds).toEqual(['fplumb-4'])
  })

  it('honours a lift row: a change order the office let start holds nothing', async () => {
    vi.mocked(loadGcChangeOrderHoldsSoft).mockResolvedValue({
      tables: { holds: [{ change_order_id: 'co-3', scope_item_id: 'fplumb-4' }], lifts: [{ change_order_id: 'co-3', lifted_on: '2026-10-01', lifted_by_name: 'The office', reason: 'Said yes by phone.' }] },
      problem: null,
    })
    const read = await scheduleHoldsRead(board(), 'fairoaksd')
    expect(fairOaks(read.state).changeOrders?.[0]?.holdLift?.on).toBe('2026-10-01')
    expect(chartHolds(read.state, fairOaks(read.state)).has('fplumb-4')).toBe(false)
  })

  it('keeps the schedule whole when the holds do not read: none from a change order, the problem said, every other hold as before', async () => {
    vi.mocked(loadGcChangeOrderHoldsSoft).mockResolvedValue({ tables: NO_CHANGE_ORDER_HOLDS, problem: 'The work the change orders hold did not load.' })
    const read = await scheduleHoldsRead(board(), 'fairoaksd')
    expect(read.changeOrderHoldsProblem).toBe('The work the change orders hold did not load.')
    expect(fairOaks(read.state).changeOrders?.map((c) => [c.number, c.holds])).toEqual([[3, undefined]])
    const holds = chartHolds(read.state, fairOaks(read.state))
    expect([...holds.values()].some((h) => h.kind === 'change_order')).toBe(false)
    // Every other hold is what a read with no hold row gives.
    vi.mocked(loadGcChangeOrderHoldsSoft).mockResolvedValue({ tables: NO_CHANGE_ORDER_HOLDS, problem: null })
    const whole = await scheduleHoldsRead(board(), 'fairoaksd')
    expect([...holds]).toEqual([...chartHolds(whole.state, fairOaks(whole.state))])
    expect(holds.size).toBeGreaterThan(0)
  })
})

describe('loadScheduleMoney (the schedule’s PR 16c)', () => {
  it('reads the job’s bills, its full change orders and its trades’ money, and nothing of the chart', async () => {
    const bills = { terms: [], contract: [], billing: new Map(), names: {}, payDays: {} }
    vi.mocked(loadGcBillingRows).mockResolvedValue(bills as never)
    vi.mocked(loadGcChangeOrders).mockResolvedValue([])
    vi.mocked(loadGcDraws).mockReset().mockResolvedValue(TABLES)
    const money = await loadScheduleMoney('fairoaksd', ['fplumb', 'fsteel'])
    expect(loadGcBillingRows).toHaveBeenCalledWith(['fairoaksd'])
    expect(loadGcChangeOrders).toHaveBeenCalledWith(['fairoaksd'])
    expect(loadGcDraws).toHaveBeenCalledWith(['fplumb', 'fsteel'])
    expect(money).toEqual({ bills, changeOrders: [], draws: TABLES })
  })
})
