// @vitest-environment jsdom
/**
 * Punch list #507, PR 3b: the Job Mode card's read of the work on hold on its job. One read when the card names the
 * job, the answer kept for the visit, and a read that fails says nothing.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import type { CrewJobHold } from '../lib/gc/crewJobHolds'
import { forgetCrewJobHolds, useCrewJobHolds } from './useCrewJobHolds'

afterEach(() => {
  cleanup()
  forgetCrewJobHolds()
})

const HOLD: CrewJobHold = { status: 'sent', description: 'Two added hose bibs' }

describe('useCrewJobHolds (punch list #507, PR 3b)', () => {
  it('reads the job’s holds once and keeps them for the card’s next draw', async () => {
    const fetchFor = vi.fn(async () => [HOLD])
    const first = renderHook(() => useCrewJobHolds('job-1', fetchFor))
    expect(first.result.current).toEqual([])
    await waitFor(() => expect(first.result.current).toEqual([HOLD]))
    first.unmount()
    // The card comes back: the answer is there at once, and nothing is read again while it is fresh.
    const second = renderHook(() => useCrewJobHolds('job-1', fetchFor))
    expect(second.result.current).toEqual([HOLD])
    expect(fetchFor).toHaveBeenCalledTimes(1)
  })

  it('reads nothing with no job, and says nothing when the read fails', async () => {
    const fetchFor = vi.fn(async (): Promise<CrewJobHold[]> => {
      throw new Error('the database does not know the function yet')
    })
    expect(renderHook(() => useCrewJobHolds(null, fetchFor)).result.current).toEqual([])
    expect(fetchFor).not.toHaveBeenCalled()
    const read = renderHook(() => useCrewJobHolds('job-1', fetchFor))
    await waitFor(() => expect(fetchFor).toHaveBeenCalledTimes(1))
    expect(read.result.current).toEqual([])
  })
})
