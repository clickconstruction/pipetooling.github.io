// @vitest-environment jsdom
/**
 * Job Summary's hours and the kept ledger (finding 491). **Hours · days** read the job day ledger from a one-hour
 * session cache and nothing else, while the Labor beside it is read again each time the tab is entered. A clock
 * session cut from ten hours to eight showed eight hours of labor beside 10.0 h, read twice a minute apart.
 *
 * The kept ledger still draws at once. A fresh read now follows behind it each time the tab is entered.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { buildJobDayLedger, type JobDayLedger } from '../lib/jobs/jobDayLedger'
import { jobDayLedgerCacheKey, writeCachedJobDayLedger } from '../lib/jobs/jobDayLedgerSessionCache'
import { ymdAddDays } from '../utils/dateUtils'

const START = '2026-06-01'
const END = '2026-06-03'
/** What the read of the ledger answers next, and how often it was asked. */
const read = vi.hoisted(() => ({ asked: 0, answer: null as null | (() => Promise<unknown>) }))
vi.mock('../lib/jobs/loadJobDayLedger', () => ({
  loadJobDayLedger: () => {
    read.asked += 1
    return read.answer ? read.answer() : Promise.resolve(null)
  },
}))
vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

import { useJobDayLedgerWindow } from './useJobSummaryView'

/** One job with one session of `hours` on the window's first day. */
function ledger(hours: number): JobDayLedger {
  return buildJobDayLedger({
    startYmd: START,
    endYmd: END,
    officeJobLedgerId: 'office',
    fieldDetailByDay: new Map([[START, [{ sessionId: 's1', workDate: START, userName: 'A', hours, laborUsd: hours * 20, missingWage: false, jobLedgerId: 'j1', notes: null }]]]),
    poolUsdByDay: new Map([[START, 80]]),
    addDays: ymdAddDays,
  })
}
const keep = (hours: number) => writeCachedJobDayLedger(jobDayLedgerCacheKey('u1', START, END), ledger(hours))
const args = (enabled = true) => ({ enabled, userId: 'u1', startYmd: START, endYmd: END, reloadTick: 0 })
const hoursOf = (l: JobDayLedger | null) => l?.jobs.get('j1')?.hours ?? null

beforeEach(() => {
  sessionStorage.clear()
  read.asked = 0
  read.answer = null
})
afterEach(cleanup)

describe('useJobDayLedgerWindow, the kept ledger and the fresh read (finding 491)', () => {
  it('draws the kept hours at once and replaces them with the hours read now', async () => {
    keep(10)
    read.answer = () => Promise.resolve(ledger(8))
    const { result } = renderHook(() => useJobDayLedgerWindow(args()))
    // No wait and no loading line: the kept ledger is the first thing drawn.
    expect(hoursOf(result.current.ledger)).toBe(10)
    expect(result.current.loading).toBe(false)
    await waitFor(() => expect(hoursOf(result.current.ledger)).toBe(8))
    expect(read.asked).toBe(1)
    expect(result.current.loading).toBe(false)
    expect(result.current.error).toBeNull()
  })

  it('reads again each time the tab is entered, as the labor beside it does', async () => {
    keep(10)
    read.answer = () => Promise.resolve(ledger(8))
    const { result, rerender } = renderHook((p: { enabled: boolean }) => useJobDayLedgerWindow(args(p.enabled)), { initialProps: { enabled: true } })
    await waitFor(() => expect(hoursOf(result.current.ledger)).toBe(8))
    // Another tab, a session cut again, and back.
    rerender({ enabled: false })
    read.answer = () => Promise.resolve(ledger(6))
    rerender({ enabled: true })
    await waitFor(() => expect(hoursOf(result.current.ledger)).toBe(6))
    expect(read.asked).toBe(2)
  })

  it('a fresh read that fails leaves the kept hours on the screen and says nothing', async () => {
    keep(10)
    read.answer = () => Promise.reject(new Error('boom'))
    const { result } = renderHook(() => useJobDayLedgerWindow(args()))
    await waitFor(() => expect(read.asked).toBe(1))
    await new Promise((r) => setTimeout(r, 20))
    expect(hoursOf(result.current.ledger)).toBe(10)
    expect(result.current.error).toBeNull()
  })

  it('with nothing kept it says it is loading, and a failure then says why', async () => {
    read.answer = () => Promise.reject(new Error('boom'))
    const { result } = renderHook(() => useJobDayLedgerWindow(args()))
    expect(result.current.loading).toBe(true)
    await waitFor(() => expect(result.current.error).toBe('boom'))
    expect(result.current.ledger).toBeNull()
    expect(result.current.loading).toBe(false)
  })
})
