import { describe, expect, it, vi } from 'vitest'
import type { BidDayEntry } from './bidDay'

const h = vi.hoisted(() => ({ rpc: vi.fn() }))
vi.mock('../supabase', () => ({ supabase: { rpc: h.rpc } }))

import { saveMyBidDay } from './bidDayIo'

const entry = (bid_id: string, state: BidDayEntry['state']): BidDayEntry => ({ bid_id, state, source: 'app', seen_seconds: 120, tabs: ['Counts'], changes: 0, seen: [], said_seconds: null })

describe('saveMyBidDay answers the bids left on the list, not the rows written (finding 1027)', () => {
  it('two take-offs are two rows written and no bid kept', async () => {
    // The server answers every row it wrote, a take-off included.
    h.rpc.mockResolvedValue({ data: 2, error: null })
    const entries = [entry('b1', 'off'), entry('b2', 'off')]
    expect(await saveMyBidDay('2026-12-07', entries)).toBe(0)
    expect(h.rpc).toHaveBeenCalledWith('save_my_bid_day', { p_work_date: '2026-12-07', p_entries: entries })
  })

  it('one kept beside one taken off is one bid', async () => {
    h.rpc.mockResolvedValue({ data: 2, error: null })
    expect(await saveMyBidDay('2026-12-07', [entry('b1', 'kept'), entry('b2', 'off')])).toBe(1)
  })

  it('a save that fails is still thrown, so no toast counts a list that was not kept', async () => {
    h.rpc.mockResolvedValue({ data: null, error: { message: 'permission denied', code: '42501' } })
    await expect(saveMyBidDay('2026-12-07', [entry('b1', 'kept')])).rejects.toBeTruthy()
  })
})
