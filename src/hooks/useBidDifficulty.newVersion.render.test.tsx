// @vitest-environment jsdom
/**
 * v2.8775: the Pricing tab has a door to Pricing rules, so a new version of the price list can be saved with a bid
 * open under it. The bid's lines are pinned to the version that priced them (`bid_difficulty.price_version_id`), and
 * a newer version never rewrites them: nothing is written, the pin keeps its version, and the strip is not told the
 * bid is out of date. Only a press (*Read the new rating in*) prices a bid again.
 */
import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { BidDifficulty } from '../lib/bids/bidDifficulty'
import type { BidDifficultyIo } from '../lib/bids/bidDifficultyIo'
import { DIFFICULTY_CRITERIA_V1 } from '../lib/bids/difficultyCriteria'
import { DIFFICULTY_PRICE_V1 } from '../lib/bids/difficultyPrice'
import type { DifficultyPriceVersion } from '../lib/bids/difficultyPriceIo'
import { gcDifficultyStanding, type GcDifficultyRating } from '../lib/bids/gcDifficultyRating'
import { useBidDifficulty, type BidDifficultyOnScreen } from './useBidDifficulty'

vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

const CRITERIA = { id: 'v1', version: 1, body: DIFFICULTY_CRITERIA_V1 }
const RATING: GcDifficultyRating = { id: 'r1', customerId: 'c1', criteriaVersionId: 'v1', picks: { field: 2, office: 1 }, pickReasons: {}, note: '', ratedByName: 'Robert', ratedAt: '2026-11-14T20:00:00Z' }
const STANDING = gcDifficultyStanding(RATING, [CRITERIA], CRITERIA)

const PRICE_V1: DifficultyPriceVersion = { id: 'p1', version: 1, status: 'published', body: DIFFICULTY_PRICE_V1, note: '', publishedAt: '2026-11-15T10:00:00Z', publishedByName: 'the app', updatedAt: '2026-11-15T10:00:00Z' }
/** Version 2 doubles what a field point costs: priced again, the bid's lines would move. */
const PRICE_V2: DifficultyPriceVersion = { ...PRICE_V1, id: 'p2', version: 2, body: { ...DIFFICULTY_PRICE_V1, fieldPctPerPoint: 10 }, publishedAt: '2026-11-28T09:00:00Z', publishedByName: 'Taunya' }

const PIN: BidDifficulty = {
  id: 'pin1',
  bidId: 'b1',
  costEstimateId: 'ce1',
  ratingId: 'r1',
  criteriaVersionId: 'v1',
  priceVersionId: 'p1',
  picks: { field: 2, office: 1 },
  lines: [
    { key: 'field', name: 'Field and superintendent', points: 2, hours: 48, rate: 80, amount: 3840, sentence: '', words: '10% of 480 field hours at $80' },
    { key: 'office', name: 'Their office', points: 1, hours: 12, rate: 80, amount: 960, sentence: '', words: '12 office hours at $80' },
  ],
  rowIds: ['o1', 'o2'],
  removed: [],
  points: 3,
  totalUsd: 4800,
  fieldHours: 480,
  laborRate: 80,
  ownCostUsd: 114266,
  carriedUsd: 172400,
  pricedByName: 'Micah',
  pricedAt: '2026-11-15T10:00:00Z',
}

/** A bid the Workbench may price: costed, not sent, its own GC's price on screen. */
const ON_SCREEN: BidDifficultyOnScreen = {
  bidId: 'b1',
  costEstimateId: 'ce1',
  fieldHours: 480,
  laborRate: 80,
  totalCost: 119066,
  totalRevenue: 172400,
  otherRows: [
    { id: 'o1', rough_in: 3840, top_out: 0, trim_set: 0, sequence_order: 1 },
    { id: 'o2', rough_in: 960, top_out: 0, trim_set: 0, sequence_order: 2 },
  ],
  laborRows: [],
  sent: false,
  mayWrite: true,
}

function fakeIo(pin: BidDifficulty | null, write: BidDifficultyIo['write'] = vi.fn(async () => PIN)): BidDifficultyIo {
  return { load: vi.fn(async () => pin), loadByCostEstimate: vi.fn(async () => pin), write, takeOff: vi.fn(async () => PIN) }
}

function open(io: BidDifficultyIo, onScreen: BidDifficultyOnScreen = ON_SCREEN) {
  const reload = vi.fn(async () => {})
  const onWrote = vi.fn()
  const latest = { current: onScreen as BidDifficultyOnScreen | null }
  const hook = renderHook(({ price }: { price: DifficultyPriceVersion | null }) => useBidDifficulty({ bidId: 'b1', standing: STANDING, price, ready: true, latest, reload, onWrote, io }), { initialProps: { price: PRICE_V1 as DifficultyPriceVersion | null } })
  return { hook, reload, onWrote }
}

describe('useBidDifficulty: a new version of the price list saved under an open bid', () => {
  it('a bid priced under version 1 keeps its lines and its version; nothing is written and nothing reads as out of date', async () => {
    const io = fakeIo(PIN)
    const { hook, reload, onWrote } = open(io)
    await waitFor(() => expect(hook.result.current.loaded).toBe(true))
    expect(hook.result.current.pin).toEqual(PIN)

    // Version 2 is saved in the window; the tab's read of the published list hands the hook the new one.
    hook.rerender({ price: PRICE_V2 })
    await act(async () => {
      await Promise.resolve()
    })
    expect(io.write).not.toHaveBeenCalled()
    expect(io.takeOff).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
    expect(onWrote).not.toHaveBeenCalled()
    expect(hook.result.current.pin).toEqual(PIN)
    expect(hook.result.current.pin?.priceVersionId).toBe('p1')
    expect(hook.result.current.stale).toBeNull()
    expect(hook.result.current.busy).toBeNull()
    // The pin was read once, when the bid opened.
    expect(io.load).toHaveBeenCalledTimes(1)
  })

  it('a bid whose first write was refused is not tried again because a version was saved', async () => {
    const write = vi.fn(async () => {
      throw new Error('refused')
    })
    const io = fakeIo(null, write)
    const { hook } = open(io)
    await waitFor(() => expect(write).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(hook.result.current.failed).not.toBeNull())
    hook.rerender({ price: PRICE_V2 })
    await act(async () => {
      await Promise.resolve()
    })
    expect(write).toHaveBeenCalledTimes(1)
    expect(hook.result.current.pin).toBeNull()
  })

  it('a sent bid with no lines stays without them', async () => {
    const io = fakeIo(null)
    const { hook } = open(io, { ...ON_SCREEN, sent: true })
    await waitFor(() => expect(hook.result.current.loaded).toBe(true))
    hook.rerender({ price: PRICE_V2 })
    await act(async () => {
      await Promise.resolve()
    })
    expect(io.write).not.toHaveBeenCalled()
  })

  it('only a press prices the bid again, and then under the version that is published', async () => {
    const write = vi.fn(async (body: Parameters<BidDifficultyIo['write']>[0]) => ({ ...PIN, ...body, id: 'pin1', rowIds: ['o3', 'o4'], pricedByName: 'Micah', pricedAt: '2026-11-28T10:00:00Z' }))
    const io = fakeIo(PIN, write)
    const { hook } = open(io)
    await waitFor(() => expect(hook.result.current.loaded).toBe(true))
    hook.rerender({ price: PRICE_V2 })
    expect(write).not.toHaveBeenCalled()
    await act(async () => {
      await hook.result.current.readIn()
    })
    expect(write).toHaveBeenCalledTimes(1)
    expect(write.mock.calls[0]![0].priceVersionId).toBe('p2')
    expect(hook.result.current.pin?.priceVersionId).toBe('p2')
  })
})
