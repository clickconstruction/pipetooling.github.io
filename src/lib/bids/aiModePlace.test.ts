// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import {
  aiDetailsIn, aiListPlaceFor, aiListPlaceKey, aiModeKey, aiModeOn, aiOpenBidIn, asksForHumanBoard, emptyAiListPlace, readAiListPlace, readAiMode,
  withAiDetails, withAiMode, withAiOpenBid, withoutAiPlans, writeAiListPlace, writeAiMode,
} from './aiModePlace'

const q = (s: string) => new URLSearchParams(s)

describe('is AI mode on', () => {
  it('starts in Human on a first visit', () => expect(aiModeOn('?tab=bid-board', null, null)).toBe(false))
  it('follows what the device remembers', () => {
    expect(aiModeOn('?tab=bid-board', null, true)).toBe(true)
    expect(aiModeOn('?tab=bid-board', null, false)).toBe(false)
  })
  it('the address comes before the device, and a press before both', () => {
    expect(aiModeOn('?tab=bid-board&mode=ai', null, false)).toBe(true)
    expect(aiModeOn('?tab=bid-board&mode=ai', false, true)).toBe(false)
    expect(aiModeOn('?tab=bid-board', true, false)).toBe(true)
  })
  it.each(['development=d1', 'rules=1', 'person=u1', 'lostSummary=1'])('a link for %s is Human’s, whatever else says', (param) => {
    expect(asksForHumanBoard(`?tab=bid-board&${param}`)).toBe(true)
    expect(aiModeOn(`?tab=bid-board&mode=ai&${param}`, true, true)).toBe(false)
  })
})

describe('the open bid in the address', () => {
  it('needs the mode, a bid and a tab AI mode has', () => {
    expect(aiOpenBidIn('?tab=counts&bidId=b1&mode=ai')).toEqual({ id: 'b1', view: 'counts' })
    expect(aiOpenBidIn('?tab=plans&bidId=b1&mode=ai')).toEqual({ id: 'b1', view: 'plans' })
    for (const s of ['?tab=counts&bidId=b1', '?tab=counts&mode=ai', '?tab=bid-board&bidId=b1&mode=ai', '?tab=submission-followup&bidId=b1&mode=ai'])
      expect(aiOpenBidIn(s), s).toBeNull()
  })
  it('is written and read back the same', () => {
    const open = { id: 'b1', view: 'cover-letter' as const }
    expect(aiOpenBidIn(withAiOpenBid(q('tab=bid-board'), open).toString())).toEqual(open)
  })
  it('Plans with no AI mode to draw it goes to the bid on the board', () => {
    expect(withoutAiPlans(q('tab=plans&bidId=b1&mode=ai'), false)?.toString()).toBe('tab=bid-board&bidId=b1')
    expect(withoutAiPlans(q('tab=plans&bidId=b1'), true)?.toString()).toBe('tab=bid-board&bidId=b1')
    expect(withoutAiPlans(q('tab=plans&bidId=b1&mode=ai'), true)).toBeNull()
    expect(withoutAiPlans(q('tab=counts&bidId=b1&mode=ai'), false)).toBeNull()
  })
  it('the details over the list are named too, and stay named under a bid opened from them', () => {
    const board = withAiDetails(q('tab=bid-board&bidId=b9'), 'b1')
    expect(board.toString()).toBe('tab=bid-board&mode=ai&details=b1')
    expect(aiDetailsIn(board.toString())).toBe('b1')
    expect(aiDetailsIn('?tab=bid-board&details=b1')).toBeNull()
    const opened = withAiOpenBid(board, { id: 'b1', view: 'counts' }).toString()
    expect([aiDetailsIn(opened), aiOpenBidIn(opened)?.id]).toEqual(['b1', 'b1'])
    expect(withAiDetails(board, null).toString()).toBe('tab=bid-board&mode=ai')
  })
  it('the details leave the address with the mode', () => {
    for (const ai of [true, false]) expect(withAiMode(q('tab=bid-board&mode=ai&details=b1'), ai).has('details')).toBe(false)
    expect(withoutAiPlans(q('tab=plans&bidId=b1&mode=ai&details=b1'), false)?.toString()).toBe('tab=bid-board&bidId=b1')
  })
  it('a press on the switch writes the board’s address, and AI mode drops what only Human draws', () => {
    expect(withAiMode(q('tab=bid-board&development=d1'), true).toString()).toBe('tab=bid-board&mode=ai')
    expect(withAiMode(q('tab=bid-board&mode=ai'), false).toString()).toBe('tab=bid-board')
  })
})

describe('what is kept', () => {
  afterEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })
  it('the list’s place belongs to one trade', () => {
    const kept = { trade: 'plumbing', query: 'elm', person: 'Sam', choice: 'b1', filter: 'needs' as const }
    expect(aiListPlaceFor('plumbing', kept)).toBe(kept)
    expect(aiListPlaceFor('hvac', kept)).toEqual(emptyAiListPlace('hvac'))
  })
  it('the browser tab keeps the list’s place for each person, the filter with it', () => {
    expect(readAiListPlace('u1')).toBeNull()
    const kept = { trade: 'plumbing', query: 'elm', person: 'Sam', choice: 'b1', filter: 'needs' as const }
    writeAiListPlace('u1', kept)
    expect(readAiListPlace('u1')).toEqual(kept)
    expect([readAiListPlace('u2'), readAiListPlace(null)]).toEqual([null, null])
    // A filter no press has touched stays untouched, so the board still starts where the rule says.
    writeAiListPlace('u1', emptyAiListPlace('plumbing'))
    expect(readAiListPlace('u1')?.filter).toBeNull()
  })
  it('drops what it cannot read', () => {
    for (const odd of ['{', '7', 'null', '{"query":"elm"}']) {
      sessionStorage.setItem(aiListPlaceKey('u1'), odd)
      expect(readAiListPlace('u1'), odd).toBeNull()
    }
    sessionStorage.setItem(aiListPlaceKey('u1'), '{"trade":"plumbing","query":4,"filter":"gone"}')
    expect(readAiListPlace('u1')).toEqual(emptyAiListPlace('plumbing'))
  })
  it('the device keeps the mode for each person', () => {
    expect(readAiMode('u1')).toBeNull()
    writeAiMode('u1', true)
    expect([readAiMode('u1'), readAiMode('u2'), readAiMode(null)]).toEqual([true, null, null])
    writeAiMode('u1', false)
    expect(readAiMode('u1')).toBe(false)
    localStorage.setItem(aiModeKey('u1'), 'odd')
    expect(readAiMode('u1')).toBeNull()
  })
})
