// @vitest-environment jsdom
/**
 * The clock button on a page left open over midnight. At 11:59 PM the database closes every open session, and for
 * a person whose clock carries past midnight it opens a new one at 12:00 AM (`lib/clock/clockCarry.ts`). The button
 * read its sessions when it was drawn and never again, so it kept last night's session and a Clock out after
 * midnight was refused as already closed. It now reads again when the company day turns: at the turn, after the
 * first carry has had its minute, and after the carry's window has shut. With no signal it makes no read to fail.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act } from '@testing-library/react'

const net = { up: true, clockReads: 0 }
// On the clock since 9:00 PM Central on Tuesday the 3rd of March.
const session = { id: 's1', user_id: 'user-1', clocked_in_at: '2026-03-04T03:00:00Z', clocked_out_at: null, work_date: '2026-03-03', notes: 'Bids for the clinic', job_ledger_id: 'job-1', bid_id: null, origin: 'user_punch' }

/** Every read answers while the signal is up and fails at the fetch layer, as supabase-js reports a rejected fetch, while it is down. */
function table(rows: unknown[], onRead?: () => void) {
  const make = (single: boolean): Record<string, unknown> => {
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'neq', 'is', 'in', 'gte', 'lte', 'lt', 'gt', 'or', 'not', 'order', 'limit', 'range', 'update', 'insert', 'upsert', 'delete']) b[m] = () => b
    b.single = () => make(true)
    b.maybeSingle = () => make(true)
    const result = () => {
      onRead?.()
      if (!net.up) return Promise.resolve({ data: null, error: { message: 'TypeError: Failed to fetch', details: '', hint: '', code: '' }, status: 0 })
      return Promise.resolve(single ? { data: rows[0] ?? null, error: null, status: 200 } : { data: rows, error: null, status: 200 })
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
      from: (t: string) => (t === 'clock_sessions' ? table([session], () => (net.clockReads += 1)) : table([])),
      rpc: () => table([]),
    },
  }
})
// The real reader, once: a lost signal is classed as the app classes it, without the retry backoff's wait.
vi.mock('../utils/errorHandling', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils/errorHandling')>()
  return { ...actual, withSupabaseRetry: ((op: never, name: string) => actual.withSupabaseRetry(op, name, { maxRetries: 0, logRetries: false })) as typeof actual.withSupabaseRetry }
})
vi.mock('../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'helpers', user: { id: 'user-1', email: 'nora@example.com' }, profileName: 'Nora' })
})
vi.mock('../contexts/DailyGoalsGateContext', () => ({ useDailyGoalsGate: () => ({ notifyFirstClockInOfDay: vi.fn() }) }))
vi.mock('../contexts/UpdateFocusOpenerBridgeContext', () => ({
  useUpdateFocusOpenerBridge: () => ({ registerUpdateFocusOpener: () => () => {}, registerUpdateFocusApplyDirect: () => () => {}, registerClockOutOpener: () => () => {}, notifySessionChanged: () => {} }),
}))
vi.mock('../contexts/LedgerDisplayPrefixContext', () => ({ useLedgerDisplayPrefixes: () => ({ prefixMap: new Map() }) }))
vi.mock('../lib/navClickTelemetry', () => ({ recordNavClick: () => {} }))

import ClockInOutButton from './ClockInOutButton'
import { renderWithProviders } from '../test/renderSmokeMocks'
import { outbox } from '../lib/offline/outboxState'

function signal(up: boolean) {
  net.up = up
  if (up) delete (window.navigator as { onLine?: boolean }).onLine
  else Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => false })
}

const pass = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })

afterEach(async () => {
  vi.useRealTimers()
  signal(true)
  await outbox.clear()
})

/** Drawn at 11:59:45 PM Central on the 3rd of March 2026, fifteen seconds before the company day turns. */
async function drawBeforeMidnight() {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date'] })
  vi.setSystemTime(new Date('2026-03-04T05:59:45Z'))
  net.clockReads = 0
  renderWithProviders(<ClockInOutButton userId="user-1" userName="Nora" />)
  await pass(2_000)
}

describe('ClockInOutButton on a page left open over midnight', () => {
  it('reads the clock again at the turn of the day, after the first carry and after the last', async () => {
    await drawBeforeMidnight()
    const drawn = net.clockReads
    expect(drawn).toBeGreaterThan(0)

    // Still the 3rd: the button looks at the calendar and reads nothing.
    await pass(10_000)
    expect(net.clockReads).toBe(drawn)

    // Past midnight: the next look sees the new day and reads at once.
    await pass(30_000)
    const atTheTurn = net.clockReads
    expect(atTheTurn).toBeGreaterThan(drawn)

    // A minute and a quarter on, the first carry has run.
    await pass(80_000)
    const afterFirstCarry = net.clockReads
    expect(afterFirstCarry).toBeGreaterThan(atTheTurn)

    // Past the carry's five minutes: the last read. After it the button is quiet for the rest of the day.
    await pass(260_000)
    const afterLastCarry = net.clockReads
    expect(afterLastCarry).toBeGreaterThan(afterFirstCarry)
    await pass(600_000)
    expect(net.clockReads).toBe(afterLastCarry)
  })

  it('makes no read at the turn with no signal', async () => {
    await drawBeforeMidnight()
    const drawn = net.clockReads
    signal(false)
    await pass(400_000)
    expect(net.clockReads).toBe(drawn)
  })
})
