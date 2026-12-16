// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { jobThreadsQuietKey } from '../lib/messages/jobThreads'
import type { JobThreadsIo, JobThreadsRead } from '../lib/messages/jobThreadsIo'
import { useJobThreadsCount } from './useJobThreadsCount'

vi.mock('../lib/messages/jobThreadsIo', () => ({ defaultJobThreadsIo: {} }))
afterEach(cleanup)

const ask = { enabled: true, userId: 'reader', storage: null, todayYmd: '2026-12-09' }
type Mine = JobThreadsRead['mine']
const mine = (...ids: string[]): Mine => ({
  notes: ids.map((jobId) => ({ jobId, createdAt: '2026-12-09T18:00:00Z', body: 'Ready.', authorUserId: 'other', authorName: 'Jo Field' })),
  blockJobIds: [],
  labels: {},
})

function pending() {
  let resolve!: (value: Mine) => void
  let reject!: (error: Error) => void
  const promise = new Promise<Mine>((yes, no) => {
    resolve = yes
    reject = no
  })
  const io: JobThreadsIo = { loadMine: vi.fn(() => promise), load: vi.fn() }
  return {
    io,
    finish: (...ids: string[]) => act(async () => resolve(mine(...ids))),
    fail: () => act(async () => reject(new Error('Read failed'))),
  }
}

for (const count of [2, 0]) {
  it(`keeps the open tab’s ${count} when a delayed one-job read finishes`, async () => {
    const read = pending()
    const { result, rerender } = renderHook(() => useJobThreadsCount({ ...ask, io: read.io }))
    const onCount = result.current[1]
    expect(result.current[0]).toBeNull()
    act(() => onCount(count))
    rerender()
    await read.finish('a')
    expect(result.current[0]).toBe(count)
    expect(result.current[1]).toBe(onCount)
    expect(read.io.loadMine).toHaveBeenCalledTimes(1)
    expect(read.io.load).not.toHaveBeenCalled()
  })
}

it('accepts a new count on reopening and ignores a late failure', async () => {
  const read = pending()
  const { result, rerender } = renderHook(() => useJobThreadsCount({ ...ask, io: read.io }))
  const onCount = result.current[1]
  act(() => onCount(2))
  act(() => onCount(0))
  rerender()
  act(() => result.current[1](3))
  await read.fail()
  expect(result.current[0]).toBe(3)
  expect(result.current[1]).toBe(onCount)
  expect(read.io.loadMine).toHaveBeenCalledTimes(1)
})

it('leaves the initial count blank on failure until the tab reports a count', async () => {
  const read = pending()
  const { result } = renderHook(() => useJobThreadsCount({ ...ask, io: read.io }))
  await read.fail()
  expect(result.current[0]).toBeNull()
  act(() => result.current[1](0))
  expect(result.current[0]).toBe(0)
})

it('counts distinct jobs with new notes, skips quiet jobs and accepts a later tab update', async () => {
  const read = pending()
  const storage = { getItem: (key: string) => key === jobThreadsQuietKey(ask.userId) ? '["b"]' : null, setItem: vi.fn() }
  const { result } = renderHook(() => useJobThreadsCount({ ...ask, storage, io: read.io }))
  await read.finish('a', 'a', 'b')
  expect(result.current[0]).toBe(1)
  act(() => result.current[1](0))
  expect(result.current[0]).toBe(0)
  expect(storage.setItem).not.toHaveBeenCalled()
})

it('lets a later background read win when requests finish out of order', async () => {
  const old = pending()
  const fresh = pending()
  const { result, rerender } = renderHook((io: JobThreadsIo) => useJobThreadsCount({ ...ask, io }), { initialProps: old.io })
  const onCount = result.current[1]
  act(() => onCount(3))
  rerender(fresh.io)
  await fresh.finish('a', 'b')
  await old.finish('a')
  expect(result.current[0]).toBe(2)
  expect(result.current[1]).toBe(onCount)
  expect(old.io.loadMine).toHaveBeenCalledTimes(1)
  expect(fresh.io.loadMine).toHaveBeenCalledTimes(1)
})

it('clears a closed tab’s old badge on return without a second background read', async ({ onTestFinished }) => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-10T05:59:59Z'))
  const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  onTestFinished(() => { visibility.mockRestore(); vi.useRealTimers() })
  const read = pending()
  const { result, unmount } = renderHook(() => useJobThreadsCount({ ...ask, todayYmd: undefined, io: read.io }))
  await read.finish('a')
  expect(result.current[0]).toBe(1)
  const change = (state: DocumentVisibilityState) => act(() => {
    visibility.mockReturnValue(state)
    document.dispatchEvent(new Event('visibilitychange'))
  })
  change('hidden')
  await act(async () => { await vi.advanceTimersByTimeAsync(2000) })
  expect(result.current[0]).toBe(1)
  change('visible')
  expect(result.current[0]).toBeNull()
  expect(read.io.loadMine).toHaveBeenCalledTimes(1)
  expect(read.io.load).not.toHaveBeenCalled()
  unmount()
  expect(vi.getTimerCount()).toBe(0)
})
