import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../supabase', () => ({ supabase: {} }))

import type { PartLowMark } from './lowMark'
import { LOW_MARKS_STALE_MS, forgetLowMarks, lowMarksKept, readLowMarksShared } from './lowMarkIo'

/**
 * The marks as the Running low lists read them (punch list #503, call 2): one read shared by every list of a visit,
 * read again at five minutes, and never kept when it failed.
 */
const answer = (parts: PartLowMark[], error: string | null = null) => vi.fn(async () => ({ parts, error }))
const T0 = 1_000_000

describe('the marks’ one shared read', () => {
  beforeEach(() => forgetLowMarks())

  it('reads once for every list that asks inside five minutes', async () => {
    const read = answer([{ id: 'p1', low_mark: 10 }])
    expect(lowMarksKept()).toBeNull()
    expect(await readLowMarksShared(T0, read)).toEqual({ parts: [{ id: 'p1', low_mark: 10 }], error: null })
    expect(await readLowMarksShared(T0 + LOW_MARKS_STALE_MS - 1, read)).toEqual({ parts: [{ id: 'p1', low_mark: 10 }], error: null })
    expect(read).toHaveBeenCalledTimes(1)
    expect(lowMarksKept()).toEqual([{ id: 'p1', low_mark: 10 }])
  })

  it('shares a read that is on its way', async () => {
    const read = answer([{ id: 'p1', low_mark: 10 }])
    const [a, b] = await Promise.all([readLowMarksShared(T0, read), readLowMarksShared(T0, read)])
    expect(a).toEqual(b)
    expect(read).toHaveBeenCalledTimes(1)
  })

  it('reads again once the last read is five minutes old', async () => {
    const first = answer([{ id: 'p1', low_mark: 10 }])
    const second = answer([{ id: 'p1', low_mark: 12 }])
    await readLowMarksShared(T0, first)
    expect((await readLowMarksShared(T0 + LOW_MARKS_STALE_MS, second)).parts).toEqual([{ id: 'p1', low_mark: 12 }])
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('keeps no read that failed, so the next list asks again', async () => {
    const lost = answer([], 'The low marks could not be read.')
    expect((await readLowMarksShared(T0, lost)).error).toBe('The low marks could not be read.')
    expect(lowMarksKept()).toBeNull()
    const back = answer([{ id: 'p1', low_mark: 10 }])
    expect((await readLowMarksShared(T0 + 1, back)).parts).toHaveLength(1)
    expect(back).toHaveBeenCalledTimes(1)
  })

  it('a failed read leaves the marks read before it as they were', async () => {
    await readLowMarksShared(T0, answer([{ id: 'p1', low_mark: 10 }]))
    await readLowMarksShared(T0 + LOW_MARKS_STALE_MS, answer([], 'lost'))
    expect(lowMarksKept()).toEqual([{ id: 'p1', low_mark: 10 }])
  })

  it('forgets what was read, as keeping a mark does, and keeps no read that was on its way', async () => {
    let done: (r: { parts: PartLowMark[]; error: string | null }) => void = () => {}
    const slow = vi.fn(() => new Promise<{ parts: PartLowMark[]; error: string | null }>((ok) => { done = ok }))
    const onItsWay = readLowMarksShared(T0, slow)
    forgetLowMarks()
    done({ parts: [{ id: 'p1', low_mark: 10 }], error: null })
    await onItsWay
    expect(lowMarksKept()).toBeNull()
    const read = answer([{ id: 'p1', low_mark: 12 }])
    expect((await readLowMarksShared(T0 + 1, read)).parts).toEqual([{ id: 'p1', low_mark: 12 }])
    expect(read).toHaveBeenCalledTimes(1)
  })
})
