import { describe, expect, it } from 'vitest'
import { BID_LOSS_CATEGORIES } from '../bidLossCategories'
import { plainSentence } from '../valuesInPlace'
import { LOSS_BUCKET_WORDS, LOSS_NO_MARK_WORDS, contactLosses, lossWords, lossesByKey, lostBidBucket, type LostBid, type LostVersion } from './ourLosses'
import type { ContactHistory } from './permitResearch'

// Every name and number here is made up.
const TODAY = '2026-11-10'

function bid(over: Partial<LostBid> = {}): LostBid {
  return { id: 'b1', projectName: 'Sample Clinic', bidOn: '2026-06-01', customerId: 'c1', customerName: 'Ridgeway Builders', gcName: null, lossCategory: 'price', ...over }
}

describe('lostBidBucket', () => {
  it("reads the bid's own bucket first", () => {
    const versions: LostVersion[] = [{ bidId: 'b1', customerId: null, lossCategory: 'gc_lost' }]
    expect(lostBidBucket(bid(), versions)).toBe('price')
  })

  it("takes the bucket on a lost version of the bid's own GC when the bid holds none", () => {
    expect(lostBidBucket(bid({ lossCategory: null }), [{ bidId: 'b1', customerId: null, lossCategory: 'gc_lost' }])).toBe('gc_lost')
    expect(lostBidBucket(bid({ lossCategory: null }), [{ bidId: 'b1', customerId: 'c1', lossCategory: 'other_sub' }])).toBe('other_sub')
  })

  it("leaves another GC's reason, another bid's, and a word that is no bucket", () => {
    expect(lostBidBucket(bid({ lossCategory: null }), [{ bidId: 'b1', customerId: 'c9', lossCategory: 'price' }])).toBeNull()
    expect(lostBidBucket(bid({ lossCategory: null }), [{ bidId: 'b2', customerId: null, lossCategory: 'price' }])).toBeNull()
    expect(lostBidBucket(bid({ lossCategory: 'because' }), [])).toBeNull()
  })
})

describe('lossesByKey', () => {
  it('counts a lost bid under its customer and under the old builders list name, once each', () => {
    const out = lossesByKey([bid({ gcName: 'Halden Commercial' }), bid({ id: 'b2', lossCategory: 'gc_lost' }), bid({ id: 'b3', lossCategory: null })], [], TODAY)
    expect(out.get('ridgewaybuilders')).toEqual({ lost: 3, buckets: { price: 1, gc_lost: 1 }, unsaid: 1 })
    expect(out.get('haldencommercial')).toEqual({ lost: 1, buckets: { price: 1 }, unsaid: 0 })
  })

  it('counts a bid whose two names are one name once', () => {
    const out = lossesByKey([bid({ gcName: 'RIDGEWAY BUILDERS' })], [], TODAY)
    expect(out.get('ridgewaybuilders')?.lost).toBe(1)
  })

  it('counts a bid read twice once', () => {
    expect(lossesByKey([bid(), bid()], [], TODAY).get('ridgewaybuilders')?.lost).toBe(1)
  })

  it('leaves out what the one rule leaves out: a practice bid, a bid older than two years, a name that is no company', () => {
    const out = lossesByKey(
      [bid({ id: 'zz', projectName: 'ZZ Sample Clinic' }), bid({ id: 'old', bidOn: '2024-11-09' }), bid({ id: 'bucket', customerName: 'PlanHub' }), bid({ id: 'nobody', customerName: null }), bid({ id: 'edge', bidOn: '2024-11-10' })],
      [],
      TODAY,
    )
    expect([...out.keys()]).toEqual(['ridgewaybuilders'])
    expect(out.get('ridgewaybuilders')?.lost).toBe(1)
  })
})

describe('contactLosses', () => {
  const history = (rows: ContactHistory[]) => new Map(rows.map((r) => [r.key, r]))
  const losses = new Map([
    ['ridgewaybuilders', { lost: 3, buckets: { price: 3 }, unsaid: 0 }],
    ['ridgeway', { lost: 1, buckets: {}, unsaid: 1 }],
  ])

  it("reads the key the contact's record stands on: the one with the most bids", () => {
    const h = history([
      { key: 'ridgeway', bids: 1, won: 0, last_bid_on: null, on_deck: false },
      { key: 'ridgewaybuildersdana', bids: 0, won: 0, last_bid_on: null, on_deck: false },
      { key: 'ridgewaybuilders', bids: 4, won: 1, last_bid_on: null, on_deck: false },
    ])
    expect(contactLosses('Ridgeway Builders', h, losses)?.lost).toBe(3)
    expect(contactLosses('Ridgeway, Ridgeway Builders', h, losses)?.lost).toBe(3)
  })

  it('answers null with no bid under the name, or nothing lost', () => {
    expect(contactLosses('Ridgeway Builders', history([]), losses)).toBeNull()
    expect(contactLosses('Ridgeway Builders', history([{ key: 'ridgewaybuilders', bids: 2, won: 2, last_bid_on: null, on_deck: false }]), new Map())).toBeNull()
    expect(contactLosses(null, history([]), losses)).toBeNull()
  })
})

describe('lossWords', () => {
  const say = (tally: Parameters<typeof lossWords>[0]) => {
    const words = lossWords(tally)
    return words == null ? null : plainSentence(words)
  }

  it('says the buckets with their counts, the most first, and that a GC losing the project is no mark', () => {
    expect(say({ lost: 3, buckets: { price: 1, gc_lost: 2 }, unsaid: 0 })).toBe(`3 lost: 2 the GC lost the project, 1 on price. ${LOSS_NO_MARK_WORDS}`)
  })

  it("keeps the office's order on a tie and says the ones with no reason last", () => {
    expect(say({ lost: 4, buckets: { other_sub: 1, price: 1 }, unsaid: 2 })).toBe('4 lost: 1 on price, 1 to another sub, 2 with no reason kept.')
  })

  it('says one bucket alone without a second count', () => {
    expect(say({ lost: 1, buckets: { price: 1 }, unsaid: 0 })).toBe('1 lost: on price.')
    expect(say({ lost: 3, buckets: { price: 3 }, unsaid: 0 })).toBe('3 lost: all on price.')
    expect(say({ lost: 2, buckets: {}, unsaid: 2 })).toBe('2 lost: all with no reason kept.')
    expect(say({ lost: 1, buckets: { gc_lost: 1 }, unsaid: 0 })).toBe(`1 lost: the GC lost the project. ${LOSS_NO_MARK_WORDS}`)
  })

  it('marks each count as a value', () => {
    expect(lossWords({ lost: 3, buckets: { price: 1, gc_lost: 2 }, unsaid: 0 })).toContain('⟪lost|3⟫ lost: ⟪gc_lost|2⟫ the GC lost the project, ⟪price|1⟫ on price.')
  })

  it('says nothing with nothing lost', () => {
    expect(say(null)).toBeNull()
    expect(say({ lost: 0, buckets: {}, unsaid: 0 })).toBeNull()
  })

  it('has words for every bucket the office keeps', () => {
    expect(Object.keys(LOSS_BUCKET_WORDS).sort()).toEqual(BID_LOSS_CATEGORIES.map((c) => c.key).sort())
  })
})
