// @vitest-environment jsdom
/**
 * Finding 644: six hooks read on demand (`await import(…)`, then the read) and set state when the
 * read lands. A read that landed after its page was taken down set state all the same, and once a
 * test's page is gone React throws `window is not defined` on a set: every test passed and the run
 * still failed. Each hook now asks `useTakenDown()` after each await. Held here for a read that
 * lands late and for one that fails late.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, renderHook, waitFor } from '@testing-library/react'

interface Held<T> {
  promise: Promise<T>
  land: (value: T) => void
  fail: (reason: Error) => void
}
function hold<T>(): Held<T> {
  let land!: (value: T) => void
  let fail!: (reason: Error) => void
  const promise = new Promise<T>((resolve, reject) => {
    land = resolve
    fail = reject
  })
  return { promise, land, fail }
}

const reads = vi.hoisted(() => ({
  customers: vi.fn(),
  gc: vi.fn(),
  clauses: vi.fn(),
  waited: vi.fn(),
  station: vi.fn(),
  lowOwed: vi.fn(),
}))

vi.mock('../lib/supabase', () => ({ supabase: {} }))
vi.mock('./useAuth', () => ({ useAuth: () => ({ role: 'dev' }) }))
vi.mock('./useMessagesLive', () => ({ useMessagesLive: () => {} }))
vi.mock('../lib/followUp/customerCountsIo', () => ({ loadCustomerMessagesCounts: reads.customers }))
vi.mock('../lib/gc/followUpNeedsIo', () => ({ loadGcFollowUpNeeds: reads.gc }))
vi.mock('../lib/contracts/clausesIo', () => ({ loadClauseNeeds: reads.clauses }))
vi.mock('../lib/messages/whatWaitedIo', () => ({ loadWhatWaited: reads.waited }))
vi.mock('../lib/quickfill/messagesStationIo', () => ({ loadMessagesStation: reads.station }))
vi.mock('../lib/ratings/ratingsOfficeIo', () => ({ supabaseRatingsOfficeIo: () => ({ lowOwed: reads.lowOwed, jobWord: async () => null }) }))

import { useClauseNeeds } from './useClauseNeeds'
import { useCustomerMessagesCounts } from './useCustomerMessagesCounts'
import { useGcFollowUpNeeds } from './useGcFollowUpNeeds'
import { useLowRatings } from './useLowRatings'
import { useQuickfillMessages } from './useQuickfillMessages'
import { useWhileOff } from './useWhileOff'

/** Each hook, the read it waits on, and what that read answers when nothing waits. */
const HOOKS: { name: string; useIt: () => unknown; read: ReturnType<typeof vi.fn>; nothing: unknown }[] = [
  { name: 'useCustomerMessagesCounts', useIt: () => useCustomerMessagesCounts(true), read: reads.customers, nothing: null },
  { name: 'useLowRatings', useIt: () => useLowRatings(true), read: reads.lowOwed, nothing: [] },
  { name: 'useGcFollowUpNeeds', useIt: () => useGcFollowUpNeeds(true), read: reads.gc, nothing: null },
  { name: 'useClauseNeeds', useIt: () => useClauseNeeds(true), read: reads.clauses, nothing: [] },
  { name: 'useWhileOff', useIt: () => useWhileOff(true, 'u-1'), read: reads.waited, nothing: null },
  { name: 'useQuickfillMessages', useIt: () => useQuickfillMessages(true), read: reads.station, nothing: { station: null, ledger: null, todaysSends: 0 } },
]

const thrown: unknown[] = []
const keep = (reason: unknown) => {
  thrown.push(reason)
}
beforeAll(() => {
  process.on('unhandledRejection', keep)
})
afterAll(() => {
  process.off('unhandledRejection', keep)
})
afterEach(() => {
  cleanup()
  thrown.length = 0
  for (const read of Object.values(reads)) read.mockReset()
})

/** Takes the page away as a finished test file does, lets the held read land, then puts it back. */
async function landWithThePageGone(settleRead: () => void): Promise<void> {
  const g = globalThis as Record<string, unknown>
  const page = g.window
  delete g.window
  try {
    settleRead()
    await new Promise((resolve) => setTimeout(resolve, 0))
    await new Promise((resolve) => setTimeout(resolve, 0))
  } finally {
    g.window = page
  }
}

describe('a read on demand that lands after its page is gone sets nothing (finding 644)', () => {
  it.each(HOOKS)('$name: a read that lands late', async ({ useIt, read, nothing }) => {
    const held = hold<unknown>()
    read.mockReturnValue(held.promise)
    const { unmount } = renderHook(useIt)
    await waitFor(() => expect(read).toHaveBeenCalledTimes(1))
    unmount()
    await landWithThePageGone(() => held.land(nothing))
    expect(thrown).toEqual([])
  })

  it.each(HOOKS)('$name: a read that fails late', async ({ useIt, read }) => {
    const held = hold<unknown>()
    read.mockReturnValue(held.promise)
    const { unmount } = renderHook(useIt)
    await waitFor(() => expect(read).toHaveBeenCalledTimes(1))
    unmount()
    await landWithThePageGone(() => held.fail(new Error('the read failed')))
    expect(thrown).toEqual([])
  })

  it.each(HOOKS)('$name: a read that lands while the page stands still draws', async ({ useIt, read, nothing }) => {
    read.mockResolvedValue(nothing)
    const { result } = renderHook(useIt)
    await waitFor(() => expect(read).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(result.current).toBeDefined())
    expect(thrown).toEqual([])
  })
})
