// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'

const loadOpen = vi.fn<() => Promise<unknown[]>>()

vi.mock('../lib/offers/offersIo', () => ({ supabaseOffersIo: () => ({ loadOpen }) }))
vi.mock('../lib/offers/offers', () => ({
  todaysSends: (rows: unknown[]) => rows,
  todaysSendsNeed: (rows: unknown[]) => (rows.length > 0 ? { count: rows.length } : null),
}))

import { useTodaysSends } from './useTodaysSends'

afterEach(() => {
  vi.unstubAllGlobals()
  loadOpen.mockReset()
})

describe('useTodaysSends', () => {
  it('reads the row when the line is on, and nothing when it is off', async () => {
    loadOpen.mockResolvedValue([{ id: 't1' }])
    const on = renderHook(() => useTodaysSends(true))
    await waitFor(() => expect(on.result.current.need).toEqual({ count: 1 }))
    loadOpen.mockClear()
    const off = renderHook(() => useTodaysSends(false))
    expect(off.result.current.need).toBeNull()
    expect(loadOpen).not.toHaveBeenCalled()
  })

  // A read that ends after its screen is gone sets nothing. In CI it ended after the test's page was torn down, the
  // set threw "window is not defined" as an unhandled rejection, and the run went red with every test passing.
  it('sets nothing when its read ends after the screen is gone', async () => {
    const thrown: unknown[] = []
    const onThrown = (e: unknown) => void thrown.push(e)
    process.on('unhandledRejection', onThrown)
    let fail: (e: Error) => void = () => {}
    loadOpen.mockImplementation(() => new Promise<unknown[]>((_, reject) => { fail = reject }))
    const { unmount } = renderHook(() => useTodaysSends(true))
    await waitFor(() => expect(loadOpen).toHaveBeenCalled())
    unmount()
    vi.stubGlobal('window', undefined)
    fail(new Error('lost'))
    await new Promise((r) => setTimeout(r, 20))
    vi.unstubAllGlobals()
    process.off('unhandledRejection', onThrown)
    expect(thrown).toEqual([])
  })
})
