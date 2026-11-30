import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { BIDS_READ_FAILED, bidBoardBody } from './bidBoardBody'

describe('bidBoardBody (finding 607)', () => {
  it('a first read still out draws the skeleton, never an empty board', () => {
    expect(bidBoardBody({ loading: true, readFailed: false, total: 0, shown: 0 })).toBe('reading')
  })

  it('a first read that failed draws its failure, never No bids yet', () => {
    expect(bidBoardBody({ loading: false, readFailed: true, total: 0, shown: 0 })).toBe('failed')
  })

  it('a read that answered no bids is an empty board', () => {
    expect(bidBoardBody({ loading: false, readFailed: false, total: 0, shown: 0 })).toBe('empty')
  })

  it('rows already drawn outlive a later read that fails', () => {
    expect(bidBoardBody({ loading: false, readFailed: true, total: 12, shown: 12 })).toBe('rows')
    // A search that hides every row is still an empty list of the board's own, with its own words.
    expect(bidBoardBody({ loading: false, readFailed: true, total: 12, shown: 0 })).toBe('empty')
  })

  it('bids in hand draw at once, whatever the flag says', () => {
    expect(bidBoardBody({ loading: true, readFailed: false, total: 3, shown: 3 })).toBe('rows')
  })

  it('the failure’s lead sentence is plain words', () => {
    expect(plainWordsFailures(BIDS_READ_FAILED)).toEqual([])
  })
})
