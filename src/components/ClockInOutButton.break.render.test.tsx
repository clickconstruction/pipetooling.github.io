// @vitest-environment jsdom
/**
 * Punch list #473, step 1: a break in one press. An estimator asked for a Break button that stops her time in one
 * click. **Break** is a clock out with no window, and **Back to work** a clock in on the same job or bid with the same
 * plan (`lib/clock/clockBreak.ts`). These smokes cut the signal, so each press is kept on the phone, and read what the
 * kept press carries. Every name here is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { todayYmdInAppTz } from '../utils/dateUtils'

const net = { up: true }
/** The day's bids, as the clock out reads them (step 4). A read that fails draws no list, as before step 4. */
const bidDayIo = vi.hoisted(() => ({ fetchDay: vi.fn(), saveDay: vi.fn() }))
const salary = { on: false }
const clockedInAt = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString()
const session = { id: 's1', user_id: 'user-1', clocked_in_at: clockedInAt, clocked_out_at: null, work_date: todayYmdInAppTz(), notes: 'Takeoff at ZZ Test', job_ledger_id: null as string | null, bid_id: 'bid-1' as string | null, origin: 'user_punch' }

/** Every read answers while the signal is up and fails at the fetch layer while it is down. */
function table(rows: () => unknown[]) {
  const make = (single: boolean): Record<string, unknown> => {
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'neq', 'is', 'in', 'gte', 'lte', 'lt', 'gt', 'or', 'not', 'order', 'limit', 'range', 'update', 'insert', 'upsert', 'delete']) b[m] = () => b
    b.single = () => make(true)
    b.maybeSingle = () => make(true)
    const result = () => {
      if (!net.up) return Promise.resolve({ data: null, error: { message: 'TypeError: Failed to fetch', details: '', hint: '', code: '' }, status: 0 })
      const list = rows()
      return Promise.resolve(single ? { data: list[0] ?? null, error: null, status: 200 } : { data: list, error: null, status: 200 })
    }
    b.then = (ok?: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => result().then(ok, bad)
    return b
  }
  return make(false)
}

vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../test/renderSmokeMocks')
  const stub = makeSupabaseStub()
  return {
    supabase: {
      ...stub,
      from: (t: string) => (t === 'clock_sessions' ? table(() => [session]) : table(() => [])),
      rpc: () => table(() => []),
    },
  }
})
vi.mock('../utils/errorHandling', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils/errorHandling')>()
  return { ...actual, withSupabaseRetry: ((op: never, name: string) => actual.withSupabaseRetry(op, name, { maxRetries: 0, logRetries: false })) as typeof actual.withSupabaseRetry }
})
vi.mock('../lib/selfSalaryClockState', () => ({
  fetchSelfSalaryClockState: async () => ({ isSalary: salary.on, hasTemplate: salary.on, week: [0, 8, 8, 8, 8, 8, 0] }),
}))
vi.mock('../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'estimator', user: { id: 'user-1', email: 'dana@example.com' }, profileName: 'Dana' })
})
vi.mock('../contexts/DailyGoalsGateContext', () => ({ useDailyGoalsGate: () => ({ notifyFirstClockInOfDay: vi.fn() }) }))
vi.mock('../contexts/UpdateFocusOpenerBridgeContext', () => ({
  useUpdateFocusOpenerBridge: () => ({ registerUpdateFocusOpener: () => () => {}, registerUpdateFocusApplyDirect: () => () => {}, registerClockOutOpener: () => () => {}, notifySessionChanged: () => {} }),
}))
vi.mock('../contexts/LedgerDisplayPrefixContext', () => ({ useLedgerDisplayPrefixes: () => ({ prefixMap: new Map() }) }))
vi.mock('../lib/navClickTelemetry', () => ({ recordNavClick: () => {} }))
vi.mock('../lib/clock/bidDayIo', () => ({ fetchMyBidDay: bidDayIo.fetchDay, saveMyBidDay: bidDayIo.saveDay }))
vi.mock('../lib/bids/bidJobsOpenedIo', () => ({ loadJobsOpenedFromBids: async () => [] }))

import ClockInOutButton from './ClockInOutButton'
import { renderWithProviders } from '../test/renderSmokeMocks'
import { outbox } from '../lib/offline/outboxState'
import type { ClockInPayload, ClockOutPayload } from '../lib/offline/outbox'
import { clockBreakStorageKey, parseStoredBreak } from '../lib/clock/clockBreak'
import { ClockBreakDoorProvider, useClockBreakDoor } from '../contexts/ClockBreakDoorContext'

/** Job Mode's card, as far as the break goes: it reads the door and asks. */
function CardAtTheDoor() {
  const door = useClockBreakDoor()
  return (
    <div data-testid="door" data-offered={door.state.offered ? 'yes' : 'no'} data-about={door.state.inHand?.about ?? ''} data-on-break={door.state.inHand ? 'yes' : 'no'}>
      <button type="button" onClick={() => door.requestBreak('ZZ Test bid, as the card names it')}>
        the card asks for a break
      </button>
      <button type="button" onClick={() => door.requestBackToWork()}>
        the card asks to go back
      </button>
    </div>
  )
}

function signal(up: boolean) {
  net.up = up
  if (up) delete (window.navigator as { onLine?: boolean }).onLine
  else Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => false })
  window.dispatchEvent(new Event(up ? 'online' : 'offline'))
}

const kept = (kind: 'clock-in' | 'clock-out') => outbox.presses().filter((p) => p.kind === kind)

async function onTheClockWithNoSignal() {
  renderWithProviders(<ClockInOutButton userId="user-1" userName="Dana" />)
  await screen.findByRole('button', { name: /Clock Out/i })
  await act(async () => {
    signal(false)
  })
}

async function press(name: string | RegExp) {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }))
  })
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20))
  })
}

beforeEach(() => {
  bidDayIo.fetchDay.mockReset()
  bidDayIo.fetchDay.mockRejectedValue(new Error('the day was not read'))
  bidDayIo.saveDay.mockReset()
  salary.on = false
  session.job_ledger_id = null
  session.bid_id = 'bid-1'
  localStorage.clear()
})

afterEach(async () => {
  cleanup()
  signal(true)
  await outbox.clear()
})

describe('a break in one press (punch list #473)', () => {
  it('Break sends one clock out on the session’s own bid, with no words and no window', async () => {
    await onTheClockWithNoSignal()
    await press('Break')
    expect(screen.queryByRole('heading', { name: 'Clock out' })).toBeNull()
    const outs = kept('clock-out')
    expect(outs).toHaveLength(1)
    // No words: the server keeps the session's own note when a clock out sends none.
    expect(outs[0]!.payload as ClockOutPayload).toMatchObject({ sessionId: 's1', jobLedgerId: null, bidId: 'bid-1', notes: '' })
    expect(kept('clock-in')).toHaveLength(0)
    // The bar says so, and the device remembers what Back to work goes back to.
    expect(document.querySelector('[data-clock-on-break] [role="status"]')?.textContent).toMatch(/^On a break since .+ · \d+:\d\d:\d\d · not on the clock$/)
    expect(screen.getByRole('button', { name: 'Back to work' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Clock Out/i })).toBeNull()
    expect(parseStoredBreak(localStorage.getItem(clockBreakStorageKey('user-1')))).toMatchObject({ sessionId: 's1', bidId: 'bid-1', jobLedgerId: null, notes: 'Takeoff at ZZ Test' })
  })

  it('Back to work sends one clock in on the same bid with the same plan, and no window', async () => {
    await onTheClockWithNoSignal()
    await press('Break')
    await press('Back to work')
    expect(screen.queryByRole('heading', { name: /Clock in/i })).toBeNull()
    const ins = kept('clock-in')
    expect(ins).toHaveLength(1)
    expect(ins[0]!.payload as ClockInPayload).toEqual({ jobLedgerId: null, bidId: 'bid-1', notes: 'Takeoff at ZZ Test', travel: null })
    // On the clock again: Break is back beside Clock Out, and the break is forgotten.
    expect(screen.getByRole('button', { name: /Clock Out/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Break' })).toBeTruthy()
    expect(localStorage.getItem(clockBreakStorageKey('user-1'))).toBeNull()
  })

  it('Done for the day puts the bar back to plain Clock In and sends nothing more', async () => {
    await onTheClockWithNoSignal()
    await press('Break')
    await press('Done for the day')
    expect(screen.queryByRole('button', { name: 'Back to work' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Clock In' })).toBeTruthy()
    expect(kept('clock-in')).toHaveLength(0)
    expect(kept('clock-out')).toHaveLength(1)
    expect(localStorage.getItem(clockBreakStorageKey('user-1'))).toBeNull()
    // The day was asked for and could not be read, so no list stands in the way.
    expect(bidDayIo.fetchDay).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog', { name: 'Your bids today' })).toBeNull()
  })

  it('step 4: Done for the day ends the break at once, then offers the day’s list of bids to keep', async () => {
    const stamp = new Date(Math.floor((Date.now() - 60 * 60 * 1000) / 300_000) * 300_000).toISOString()
    bidDayIo.fetchDay.mockResolvedValue({
      day: todayYmdInAppTz(),
      from: new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString(),
      to: new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(),
      now: new Date().toISOString(),
      changes: [{ bid_id: 'bid-1', at: stamp, own: 3, app: 0, tables: ['bid_pricing_assignments'] }],
      beats: [{ bid_id: 'bid-1', tab: 'pricing', at: stamp, seconds: 300 }],
      kept: [],
      sessions: [{ in: clockedInAt, out: new Date().toISOString() }],
      bids: [{ id: 'bid-1', bid_number: '412', project_name: 'ZZ Test Ridgeway Clinic', service_type_id: null }],
    })
    bidDayIo.saveDay.mockResolvedValue(1)
    await onTheClockWithNoSignal()
    await press('Break')
    expect(bidDayIo.fetchDay).not.toHaveBeenCalled()
    await press('Done for the day')
    // The break is over whatever the list does: the bar is plain again and nothing more was sent.
    expect(screen.getByRole('button', { name: 'Clock In' })).toBeTruthy()
    expect(localStorage.getItem(clockBreakStorageKey('user-1'))).toBeNull()
    expect(kept('clock-in')).toHaveLength(0)
    const win = await screen.findByRole('dialog', { name: 'Your bids today' })
    expect(win.textContent).toContain('ZZ Test Ridgeway Clinic')
    await press('Keep my list · 1 bid')
    expect(bidDayIo.saveDay).toHaveBeenCalledTimes(1)
    expect((bidDayIo.saveDay.mock.calls[0] as [string, Array<{ bid_id: string }>])[1].map((e) => e.bid_id)).toEqual(['bid-1'])
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Your bids today' })).toBeNull())
  })

  it('on the phone’s one line, Break sits with Focus and Clock out', async () => {
    renderWithProviders(<ClockInOutButton userId="user-1" userName="Dana" oneLine />)
    await screen.findByRole('button', { name: 'Clock out' })
    expect(screen.getByRole('button', { name: 'Break' })).toBeTruthy()
  })

  it('step 3: with the bar out of sight, Job Mode’s card asks through the door and the same two presses go', async () => {
    renderWithProviders(
      <ClockBreakDoorProvider>
        <div style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }} aria-hidden="true">
          <ClockInOutButton userId="user-1" userName="Dana" embedded />
        </div>
        <CardAtTheDoor />
      </ClockBreakDoorProvider>,
    )
    const door = await screen.findByTestId('door')
    await waitFor(() => expect(door.dataset.offered).toBe('yes'))
    await act(async () => {
      signal(false)
    })
    await press('the card asks for a break')
    const outs = kept('clock-out')
    expect(outs).toHaveLength(1)
    expect(outs[0]!.payload as ClockOutPayload).toMatchObject({ sessionId: 's1', bidId: 'bid-1', notes: '' })
    // The door says a break is in hand, under the words the card gave for the job or bid.
    expect(door.dataset.onBreak).toBe('yes')
    expect(door.dataset.offered).toBe('no')
    expect(door.dataset.about).toBe('ZZ Test bid, as the card names it')
    await press('the card asks to go back')
    const ins = kept('clock-in')
    expect(ins).toHaveLength(1)
    expect(ins[0]!.payload as ClockInPayload).toEqual({ jobLedgerId: null, bidId: 'bid-1', notes: 'Takeoff at ZZ Test', travel: null })
    expect(door.dataset.onBreak).toBe('no')
    expect(door.dataset.offered).toBe('yes')
  })

  it('step 3: with no clock bar mounted the door is shut, and a press asked of it answers false', async () => {
    let answered: boolean | null = null
    function Asks() {
      const door = useClockBreakDoor()
      return (
        <button type="button" onClick={() => (answered = door.requestBreak())}>
          ask
        </button>
      )
    }
    renderWithProviders(
      <ClockBreakDoorProvider>
        <Asks />
      </ClockBreakDoorProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'ask' }))
    expect(answered).toBe(false)
    expect(kept('clock-out')).toHaveLength(0)
  })

  it('a salaried person has no Clock Out, and no Break', async () => {
    salary.on = true
    renderWithProviders(<ClockInOutButton userId="user-1" userName="Dana" />)
    await screen.findByRole('button', { name: 'Update Focus' })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    expect(screen.queryByRole('button', { name: /Clock Out/i })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Break' })).toBeNull()
  })
})
