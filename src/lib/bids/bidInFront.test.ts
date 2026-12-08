import { describe, expect, it } from 'vitest'
import { BID_BEAT_IDLE_MS, beatSeconds, bidInFrontFromLocation, bidInFrontKey, bidInFrontOf, bidOpenOnBidsPage, bidWindowInFront, isAtWork, setBidWindowInFront, subscribeBidWindowInFront } from './bidInFront'

const BID = '0b1d0000-0000-4000-8000-00000000b412'

describe('bidInFrontFromLocation', () => {
  it('reads the bid and the tab off the Bids page', () => {
    expect(bidInFrontFromLocation('/bids', `?tab=pricing&bidId=${BID}`)).toEqual({ bidId: BID, tab: 'pricing' })
  })
  it('lower-cases the id and cleans the tab', () => {
    expect(bidInFrontFromLocation('/bids/', `?bidId=${BID.toUpperCase()}&tab=Cover-Letter!`)).toEqual({ bidId: BID, tab: 'cover-letter' })
  })
  it('has no tab when the address names none', () => {
    expect(bidInFrontFromLocation('/bids', `?bidId=${BID}`)).toEqual({ bidId: BID, tab: '' })
  })
  it('is null with no bid, a broken id or another page', () => {
    expect(bidInFrontFromLocation('/bids', '?tab=bid-board')).toBeNull()
    expect(bidInFrontFromLocation('/bids', '?bidId=412')).toBeNull()
    expect(bidInFrontFromLocation('/jobs', `?bidId=${BID}`)).toBeNull()
    expect(bidInFrontFromLocation('', '')).toBeNull()
  })
  it('keys a bid in front by its id and tab', () => {
    expect(bidInFrontKey({ bidId: BID, tab: 'counts' })).toBe(`${BID}:counts`)
    expect(bidInFrontKey(null)).toBe('')
  })
})

describe('beatSeconds', () => {
  const t0 = 1_000_000
  it('is a whole minute for a minute at work', () => {
    expect(beatSeconds(t0, t0 + 50_000, t0 + 60_000)).toBe(60)
  })
  it('is the part of a minute on leaving', () => {
    expect(beatSeconds(t0, t0 + 20_000, t0 + 23_400)).toBe(23)
  })
  it('is nothing for a glance under five seconds', () => {
    expect(beatSeconds(t0, t0, t0 + 4_900)).toBe(0)
  })
  it('stops at the idle limit past the last press', () => {
    const lastInput = t0 - BID_BEAT_IDLE_MS + 10_000
    expect(beatSeconds(t0, lastInput, t0 + 60_000)).toBe(10)
    expect(beatSeconds(t0, t0 - BID_BEAT_IDLE_MS - 1, t0 + 60_000)).toBe(0)
  })
  it('says whether the person is still at work', () => {
    expect(isAtWork(t0, t0 + BID_BEAT_IDLE_MS)).toBe(true)
    expect(isAtWork(t0, t0 + BID_BEAT_IDLE_MS + 1)).toBe(false)
  })
})

describe('the bid the Bids page has open (finding 1034)', () => {
  const OTHER = BID.replace(/^./, (c) => (c === 'a' ? 'b' : 'a'))

  it('is the bid open on a working tab once a tab press has dropped it from the address', () => {
    const onTab = { counts: BID, takeoffs: BID, labor: BID, pricing: BID }
    for (const tab of ['counts', 'takeoffs', 'labor', 'pricing']) expect(bidOpenOnBidsPage({ windowBidId: null, activeTab: tab, onTab })).toEqual({ bidId: BID, tab })
    // The address names no bid after the press, so the page's word is what the beat reads.
    expect(bidInFrontOf('/bids', '?tab=takeoffs', bidOpenOnBidsPage({ windowBidId: null, activeTab: 'takeoffs', onTab }))).toEqual({ bidId: BID, tab: 'takeoffs' })
  })

  it('is the Bid window’s bid while the window is open, whatever the tab holds', () => {
    expect(bidOpenOnBidsPage({ windowBidId: OTHER, activeTab: 'bid-board', onTab: { counts: BID } })).toEqual({ bidId: OTHER, tab: 'bid-board' })
    expect(bidOpenOnBidsPage({ windowBidId: OTHER, activeTab: 'counts', onTab: { counts: BID } })).toEqual({ bidId: OTHER, tab: 'counts' })
  })

  it('is nothing with no bid open, or on a tab a bid is not worked on', () => {
    expect(bidOpenOnBidsPage({ windowBidId: null, activeTab: 'takeoffs', onTab: {} })).toBeNull()
    expect(bidOpenOnBidsPage({ windowBidId: null, activeTab: 'takeoffs', onTab: { takeoffs: null, counts: BID } })).toBeNull()
    expect(bidOpenOnBidsPage({ windowBidId: null, activeTab: 'bid-board', onTab: { counts: BID, takeoffs: BID } })).toBeNull()
    expect(bidOpenOnBidsPage({ windowBidId: null, activeTab: 'rfi', onTab: { counts: BID } })).toBeNull()
  })
})

describe('the bid whose window is open (punch list #469, call W1)', () => {
  it('keeps the Bids page’s word, tidied, and tells whoever listens once for a change', () => {
    let told = 0
    const stop = subscribeBidWindowInFront(() => { told += 1 })
    setBidWindowInFront({ bidId: BID.toUpperCase(), tab: 'Bid-Board' })
    expect(bidWindowInFront()).toEqual({ bidId: BID, tab: 'bid-board' })
    setBidWindowInFront({ bidId: BID, tab: 'bid-board' })
    expect(told).toBe(1)
    setBidWindowInFront({ bidId: BID, tab: 'followup' })
    expect(told).toBe(2)
    setBidWindowInFront(null)
    expect(bidWindowInFront()).toBeNull()
    expect(told).toBe(3)
    // Not a whole bid id: nothing is kept.
    setBidWindowInFront({ bidId: 'new', tab: 'bid-board' })
    expect(bidWindowInFront()).toBeNull()
    stop()
  })

  it('counts the open window on the Bids page when the address names no bid, and the address first', () => {
    const win = { bidId: BID, tab: 'followup' }
    expect(bidInFrontOf('/bids', '?tab=followup', win)).toEqual(win)
    expect(bidInFrontOf('/bids', '', null)).toBeNull()
    const other = '9a8b7c6d-1e2f-4a3b-8c4d-5e6f7a8b9c0d'
    expect(bidInFrontOf('/bids', `?tab=pricing&bidId=${other}`, win)).toEqual({ bidId: other, tab: 'pricing' })
    // A word left behind by a page that is gone counts for nothing.
    expect(bidInFrontOf('/jobs', '', win)).toBeNull()
  })
})
