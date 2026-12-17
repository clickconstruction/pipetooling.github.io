// @vitest-environment jsdom
/**
 * The Job Mode card's part of *On this job now* for a delivery (punch list #502, PR 3b): the line counts the loads
 * that arrive today on the job the card names, **It's here** is on the line, and the press opens the arrival sheet
 * with those loads. With no load the line says nothing of a delivery and has no press. The sheet has its own tests
 * (`DeliveryArrivalSheet.render.test.tsx`); this holds the card's wiring. Every name is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { forgetJobDeliveries } from '../../hooks/useJobDeliveries'
import { loadAhead } from '../../test/loadAhead'

// A host here draws this part lazily: it is read before the tests start, so no wait is on its first read.
loadAhead(() => import('../documentBuilder/DocumentBuilderFlow'))
loadAhead(() => import('../../lib/materials/deliveryArrivalIo'))

const JOB_C = '00000000-0000-0000-0000-00000000cccc'
const JOB_D = '00000000-0000-0000-0000-00000000dddd'
const viewer = { id: 'u1', readOnly: false }
const LOAD = { source: 'wait', wait_id: 'w-iron', line_ids: [], project_id: 'p-1', title: 'Cast iron, level 2', from: 'Larkspur Supply', expected_on: '2026-12-08', short: null }
const scenario: { openSession: Record<string, unknown> | null; role: string; tail: unknown[]; pending: unknown[]; siteBoxes: number; loads: unknown[]; pressed: Array<Record<string, unknown>> } = {
  openSession: { id: 'sess-1', job_ledger_id: JOB_C, bid_id: null },
  role: 'primary',
  tail: [],
  pending: [],
  siteBoxes: 0,
  loads: [LOAD],
  pressed: [],
}

vi.mock('../../lib/supabase', () => {
  function makeBuilder(table: string) {
    let single = false
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'insert', 'update', 'eq', 'neq', 'is', 'in', 'or', 'not', 'order', 'range', 'limit', 'abortSignal', 'filter']) builder[m] = () => builder
    builder.single = () => { single = true; return builder }
    builder.maybeSingle = () => { single = true; return builder }
    const result = () => {
      if (table === 'delivery_arrivals') return Promise.resolve({ data: scenario.pending, error: null })
      if (table === 'job_schedule_blocks') return Promise.resolve({ data: [{ id: 'blk-3', job_id: scenario.openSession?.job_ledger_id, time_start: '14:00', time_end: '17:00', jobs_ledger: { hcp_number: '503', click_number: null, job_name: 'Smoke Job 3', job_address: '3 Test St', service_type_id: null } }], error: null, count: 0 })
      if (table === 'clock_sessions') return single ? Promise.resolve({ data: scenario.openSession, error: null, count: 0 }) : Promise.resolve({ data: [], error: null, count: 0 })
      // The head count behind the Materials on site press: the live boxes on the job's site.
      if (table === 'job_containers') return Promise.resolve({ data: null, error: null, count: scenario.siteBoxes })
      if (table === 'job_contracts') return Promise.resolve({ data: [], error: null, count: 0 })
      if (table === 'jobs_ledger') return Promise.resolve({ data: single ? { customer_id: 'cust-dana' } : [], error: null, count: 0 })
      if (table === 'customers') return Promise.resolve({ data: single ? { name: 'Dana Whitfield' } : [], error: null, count: 0 })
      if (table === 'contacts') return Promise.resolve({ data: [{ id: 'contact-dana' }], error: null, count: 0 })
      if (table === 'messages') return Promise.resolve({ data: scenario.tail, error: null, count: 0 })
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
    return ch
  }
  return { supabase: { from: (t: string) => makeBuilder(t), channel, removeChannel: () => undefined, rpc: (name: string, args?: Record<string, unknown>) => { if (name === 'delivery_arrive') scenario.pressed.push(args ?? {}); return Promise.resolve({ data: name === 'delivery_loads_for_job' ? scenario.loads : name === 'delivery_arrive' ? 'arr-1' : null, error: null }) }, functions: { invoke: () => Promise.resolve({ data: { ok: true }, error: null }) }, auth: { getSession: () => Promise.resolve({ data: { session: null } }) } } }
})
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: { id: viewer.id }, readOnly: viewer.readOnly, role: scenario.role, profileName: 'Luis Ortega' }) }))
// The details and the look on arrival are their own components with their own tests.
vi.mock('./JobModeDetailsSection', () => ({ default: ({ jobId }: { jobId: string }) => <div data-testid="job-mode-details">{jobId}</div> }))
vi.mock('./JobModeArrivalCheck', () => ({ JobModeArrivalCheck: () => null }))

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  forgetJobDeliveries()
  viewer.id = 'u1'
  viewer.readOnly = false
  scenario.role = 'primary'
  scenario.openSession = { id: 'sess-1', job_ledger_id: JOB_C, bid_id: null }
  scenario.loads = [LOAD]
  scenario.pressed = []
  scenario.pending = []
})

async function mount() {
  const { renderWithProviders } = await import('../../test/renderSmokeMocks')
  const { UpdateFocusOpenerBridgeProvider, useUpdateFocusOpenerBridge } = await import('../../contexts/UpdateFocusOpenerBridgeContext')
  const { LedgerDisplayPrefixProvider } = await import('../../contexts/LedgerDisplayPrefixContext')
  const { default: DashboardJobModeCard } = await import('./DashboardJobModeCard')
  function RefreshDay() {
    const { notifySessionChanged } = useUpdateFocusOpenerBridge()
    return <button onClick={notifySessionChanged}>Refresh day</button>
  }
  const draw = () => (
    <UpdateFocusOpenerBridgeProvider>
      <RefreshDay />
      <LedgerDisplayPrefixProvider authUserId={viewer.id}>
        <DashboardJobModeCard userId={viewer.id} onLeaveReport={() => {}} onTurnaway={() => {}} canClockOut />
      </LedgerDisplayPrefixProvider>
    </UpdateFocusOpenerBridgeProvider>
  )
  const view = renderWithProviders(draw())
  return () => view.rerender(draw())
}

// The whole Job Mode card mounts in each case, so each case has 15 s rather than the default 5.
describe('DashboardJobModeCard — a delivery arrives today', { timeout: 15_000 }, () => {
  it('the line counts the load, and It’s here opens the arrival sheet on that job', async () => {
    await mount()
    await screen.findByLabelText('Leave Report')
    const line = await screen.findByTestId('job-mode-on-this-job-now')
    await waitFor(() => expect(line.textContent).toContain('1 load arrives today'))
    fireEvent.click(within(line).getByRole('button', { name: 'It’s here: say a delivery came' }))
    const sheet = await screen.findByTestId('delivery-arrival-sheet')
    expect(within(sheet).getByTestId('arrival-load-title').textContent).toBe('Cast iron, level 2')
    fireEvent.click(within(sheet).getByRole('button', { name: 'All of it is here' }))
    await within(sheet).findByTestId('arrival-kept')
    expect(scenario.pressed).toEqual([expect.objectContaining({ p_job_id: JOB_C, p_source: 'wait', p_wait_id: 'w-iron', p_answer: 'all' })])
  })

  it.each(['job', 'viewer', 'role', 'read-only', 'same view'])('keeps a delayed manual receipt only for its original view: %s', async (change) => {
    scenario.loads = [{ ...LOAD, source: 'order', wait_id: null, line_ids: ['item-1'] }]
    const { supabaseDeliveryArrivalIo: io } = await import('../../lib/materials/deliveryArrivalIo')
    const store = await import('../../lib/materials/onSiteStore')
    const refresh = vi.spyOn(store, 'loadJob').mockResolvedValue(undefined)
    let finish!: () => void
    const delayed = new Promise<null>((resolve) => { finish = () => resolve(null) })
    if (!io.receipt) throw new Error('The arrival sheet must check the receipt before retrying.')
    const receipt = vi.spyOn(io as Required<Pick<typeof io, 'receipt'>>, 'receipt').mockResolvedValueOnce(null).mockReturnValueOnce(delayed)
    const land = vi.spyOn(io, 'land').mockRejectedValueOnce(new Error('Lost reply')).mockResolvedValueOnce({ landed: 2, order: 'Test receipt', why: null })
    const redraw = await mount()
    const line = await screen.findByTestId('job-mode-on-this-job-now')
    fireEvent.click(await within(line).findByRole('button', { name: 'It’s here: say a delivery came' }))
    const sheet = await screen.findByTestId('delivery-arrival-sheet')
    fireEvent.click(within(sheet).getByRole('button', { name: 'All of it is here' }))
    const retry = await within(sheet).findByRole('button', { name: 'Retry inventory' })
    fireEvent.click(retry)
    expect(receipt).toHaveBeenCalledTimes(2)
    expect(land).toHaveBeenCalledTimes(1)
    expect(within(sheet).getByText('Checking the saved delivery…')).toBeTruthy()

    const same = change === 'same view'
    const target = screen.getByRole('button', { name: 'Refresh day' })
    async function transition(away: boolean) {
      if (change === 'job' || same) {
        const job = away && !same ? JOB_D : JOB_C
        scenario.openSession = { id: 'sess-1', job_ledger_id: job, bid_id: null }
        fireEvent.click(target)
        await waitFor(() => expect(screen.getByTestId('job-mode-details').textContent).toBe(job))
      } else {
        if (change === 'viewer') viewer.id = away ? 'u2' : 'u1'
        if (change === 'role') scenario.role = away ? 'master_technician' : 'primary'
        if (change === 'read-only') viewer.readOnly = away
        redraw()
      }
    }
    await transition(true)
    const presentAfterChange = sheet.isConnected
    if (!same) await transition(false)
    const pendingAfterReturn = screen.queryByText('Checking the saved delivery…') !== null
    target.focus()
    expect(document.activeElement).toBe(target)
    await act(async () => finish())
    expect({
      presentAfterChange, pendingAfterReturn, retryConnected: retry.isConnected,
      posts: land.mock.calls.length, refreshes: refresh.mock.calls.length,
      result: !!screen.queryByText(/Test receipt/), focusKept: document.activeElement === target,
    }).toEqual({
      presentAfterChange: same, pendingAfterReturn: same, retryConnected: false,
      posts: same ? 2 : 1, refreshes: same ? 1 : 0, result: same, focusKept: true,
    })
    expect(scenario.pressed).toHaveLength(1)
  })

  it('shows only my unfinished post on this job after the due list clears', async () => {
    scenario.loads = []
    const old = { id: 'a1', pending_inventory: 'PO-37', by_user: 'u1', job_id: JOB_C, arrived_on: '2026-11-02', arrived_at: '2026-11-02T15:00:00Z', source: 'order', answer: 'all', landed_at: null }
    // An over-broad response cannot turn an old, paid-in, short or someone else's receipt into a press.
    scenario.pending = [
      old,
      { ...old, id: 'a2', by_user: 'u2' },
      { ...old, id: 'a3', job_id: 'another-job' },
      { ...old, id: 'a4', pending_inventory: null },
      { ...old, id: 'a5', landed_at: old.arrived_at },
      { ...old, id: 'a6', answer: 'short' },
      { ...old, id: 'a7', source: 'wait' },
    ]
    await mount()
    await screen.findByText(/Delivery · Nov 2/)
    expect(screen.queryByText(/PO-37/)).toBeNull()
    expect(screen.getAllByRole('button', { name: 'Retry inventory' })).toHaveLength(1)
    expect(screen.queryByTestId('job-mode-line-press')).toBeNull()
    expect(scenario.pressed).toEqual([])
  })

  it('with no load the card says nothing of a delivery', async () => {
    scenario.loads = []
    await mount()
    await screen.findByLabelText('Leave Report')
    await screen.findByTestId('job-mode-details')
    expect(screen.queryByTestId('job-mode-line-press')).toBeNull()
    expect(screen.queryByTestId('job-mode-on-this-job-now')?.textContent ?? '').not.toContain('arrive')
  })
})
