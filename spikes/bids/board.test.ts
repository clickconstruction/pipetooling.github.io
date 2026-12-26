import { describe, it, expect, vi } from 'vitest'
import {
  decide,
  load,
  seed,
  estimate,
  phase,
  revise,
  tick,
  nextReview,
  newBid,
  offset,
  status,
  type Board,
} from './board'

describe('Bids spike', () => {
  it('opens Human on first visit and remembers an explicit AI selection', () => {
    const getItem = vi
      .fn()
      .mockReturnValueOnce(null)
      .mockReturnValueOnce(JSON.stringify({ ...seed(), human: false }))
    vi.stubGlobal('localStorage', { getItem })
    try {
      expect(load().human).toBe(true)
      expect(load().human).toBe(false)
    } finally {
      vi.unstubAllGlobals()
    }
  })
  it('orders pending reviews by deadline and cycles them', () => {
    const b = seed()
    b.bids.push(newBid(224, 'Clinic', 'Test', offset(0, 11)))
    expect(nextReview(b)).toBe(208)
    expect(nextReview({ ...b, selected: 219 })).toBe(224)
    expect(decide(b, 1).selected).toBe(224)
  })
  it('waits for the estimator at every step and never sends', () => {
    let b: Board = {
      ...seed(),
      bids: [newBid(214, 'Clinic', 'Test', offset(1, 16))],
    }
    for (const i of [0, 1, 2, 3, 4]) {
      expect(phase(b.bids[0]!)).toBe(i)
      expect(status(b.bids[0]!)).toBe('review')
      b = decide(b, 0)
      if (i === 4) break
      expect(status(b.bids[0]!)).toBe('working')
      expect(decide(b, 0)).toBe(b)
      for (let n = 0; n < 15; n++) b = tick(b)
    }
    expect(status(b.bids[0]!)).toBe('ready')
    expect(decide(b, 0)).toBe(b)
    expect(tick(b)).toBe(b)
  })
  it('respects pause and human mode', () => {
    const b = seed()
    const paused = { ...b, paused: true },
      human = { ...b, human: true }
    expect(tick(paused)).toBe(paused)
    expect(tick(human)).toBe(human)
    expect(tick(b).bids[3]!.remaining).toBe(b.bids[3]!.remaining - 1)
  })
  it('recalculates quantity and price and discards downstream approvals', () => {
    const bid = seed().bids[1]!
    expect(estimate(bid).total).toBe(128640)
    const updated = { ...bid, decisions: [0, 1, 0, 1, 0] }
    expect(estimate(updated)).toMatchObject({
      total: 128640 + 860 + 282,
      count: 57,
    })
    expect(revise(updated, 1).decisions).toEqual([0])
    expect(estimate(revise(updated, 1)).total).toBe(128640)
  })
})
