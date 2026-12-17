import { describe, expect, it, vi } from 'vitest'

vi.mock('../supabase', () => ({ supabase: {} }))

import { planSetReader } from './planSetReader'

describe('one reading of a plan set', () => {
  const set = new Blob(['%PDF'])
  it('asks once for everyone who reads it', async () => {
    const ask = vi.fn(async () => set)
    const reader = planSetReader('b1', ask)
    expect(await Promise.all([reader.read(), reader.read()])).toEqual([set, set])
    expect(ask).toHaveBeenCalledTimes(1)
  })
  it('asks again after a failure, and when a copy would not open', async () => {
    const ask = vi.fn(async () => set)
    ask.mockRejectedValueOnce(new Error('offline'))
    const reader = planSetReader('b1', ask)
    await expect(reader.read()).rejects.toThrow('offline')
    await reader.read()
    await reader.read(true)
    expect(ask).toHaveBeenCalledTimes(3)
  })
  it('stops the download when the screen closes, and can start over', async () => {
    const signals: AbortSignal[] = []
    const reader = planSetReader('b1', async (_bid, signal) => {
      signals.push(signal!)
      return set
    })
    void reader.read()
    reader.stop()
    expect(signals[0]!.aborted).toBe(true)
    await reader.read()
    expect(signals.map((s) => s.aborted)).toEqual([true, false])
  })
})
