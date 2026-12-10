// @vitest-environment jsdom
/**
 * Punch list #502, PR 3b: the Job Mode card's read of the loads that arrive today on its job. One read when the card
 * names the job, the answer kept for the visit, a read at once after a press, and a read that fails says nothing.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import type { JobLoad } from '../lib/materials/deliveryArrival'
import { forgetJobDeliveries, useJobDeliveries } from './useJobDeliveries'

afterEach(() => {
  cleanup()
  forgetJobDeliveries()
})

const LOAD: JobLoad = { key: 'wait:w-1', source: 'wait', waitId: 'w-1', lineIds: [], title: 'Cast iron, level 2', from: 'Larkspur Supply', expectedOn: '2026-12-08', short: null }

describe('useJobDeliveries (punch list #502, PR 3b)', () => {
  it('reads the job’s loads once and keeps them for the card’s next draw', async () => {
    const fetchFor = vi.fn(async () => [LOAD])
    const first = renderHook(() => useJobDeliveries('job-1', fetchFor))
    expect(first.result.current.loads).toEqual([])
    await waitFor(() => expect(first.result.current.loads).toEqual([LOAD]))
    first.unmount()
    // The card comes back: the answer is there at once, and nothing is read again while it is fresh.
    const second = renderHook(() => useJobDeliveries('job-1', fetchFor))
    expect(second.result.current.loads).toEqual([LOAD])
    expect(fetchFor).toHaveBeenCalledTimes(1)
  })

  it('reads again at once after a press, whatever the last read’s age', async () => {
    let answer: JobLoad[] = [LOAD]
    const fetchFor = vi.fn(async () => answer)
    const hook = renderHook(() => useJobDeliveries('job-1', fetchFor))
    await waitFor(() => expect(hook.result.current.loads).toEqual([LOAD]))
    answer = []
    act(() => hook.result.current.reload())
    await waitFor(() => expect(hook.result.current.loads).toEqual([]))
    expect(fetchFor).toHaveBeenCalledTimes(2)
  })

  it('reads nothing with no job, and says nothing when the read fails', async () => {
    const fetchFor = vi.fn(async (): Promise<JobLoad[]> => {
      throw new Error('no signal')
    })
    expect(renderHook(() => useJobDeliveries(null, fetchFor)).result.current.loads).toEqual([])
    expect(fetchFor).not.toHaveBeenCalled()
    const read = renderHook(() => useJobDeliveries('job-1', fetchFor))
    await waitFor(() => expect(fetchFor).toHaveBeenCalledTimes(1))
    expect(read.result.current.loads).toEqual([])
  })
})
