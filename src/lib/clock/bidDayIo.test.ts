import { describe, expect, it, vi } from 'vitest'
import type { BidDayEntry } from './bidDay'

const h = vi.hoisted(() => ({ rpc: vi.fn() }))
vi.mock('../supabase', () => ({ supabase: { rpc: h.rpc } }))

import { saveMyBidDay } from './bidDayIo'
import { bidDayNotKeptReason } from './bidDayNotKept'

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

describe('bidDayNotKeptReason says the function’s own reason (finding 1044)', () => {
  /** The error the app throws for a refused keep: the real path through `saveMyBidDay`. */
  const refused = async (error: { message: string; code?: string }) => {
    h.rpc.mockResolvedValue({ data: null, error })
    return saveMyBidDay('2026-12-07', [entry('b1', 'kept')]).then(
      () => null,
      (e: unknown) => e,
    )
  }

  it('a dev who looks as a person reads why, not that they lack permission', async () => {
    const e = await refused({ code: '42501', message: 'The list is the person\'s own. It is not kept while you look as them.' })
    expect(bidDayNotKeptReason(e)).toBe('The list is the person\'s own. It is not kept while you look as them.')
  })

  it('the function’s other sentences read as written, under each code it raises', async () => {
    expect(bidDayNotKeptReason(await refused({ code: '42501', message: 'This account cannot keep a list of bids.' }))).toBe('This account cannot keep a list of bids.')
    expect(bidDayNotKeptReason(await refused({ code: '22023', message: 'Only today\'s list and yesterday\'s can be kept.' }))).toBe('Only today\'s list and yesterday\'s can be kept.')
  })

  it('a refusal a policy or a grant wrote keeps the app’s words, and so does any other failure', async () => {
    expect(bidDayNotKeptReason(await refused({ code: '42501', message: 'new row violates row-level security policy for table "bid_day_entries"' }))).toBe("You don't have permission to keep the bids of the day.")
    expect(bidDayNotKeptReason(await refused({ code: '42501', message: 'permission denied for function save_my_bid_day' }))).toBe("You don't have permission to keep the bids of the day.")
    expect(bidDayNotKeptReason(await refused({ code: '23505', message: 'duplicate key value' }))).toBe('Failed to keep the bids of the day: duplicate key value')
    expect(bidDayNotKeptReason(new Error('boom'))).toBe('boom')
    expect(bidDayNotKeptReason(null)).toBe('the save did not go through')
  })
})
