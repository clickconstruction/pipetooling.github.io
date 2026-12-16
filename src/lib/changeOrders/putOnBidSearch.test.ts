import { describe, expect, it } from 'vitest'
import { PUT_ON_BID_LIST, putOnBidAsk, putOnBidRows } from './putOnBidSearch'
import type { LedgerPrefixMap } from '../ledgerDisplayPrefixes'

const PREFIXES: LedgerPrefixMap = { plumbing: { job: 'JP', bid: 'BP' }, electrical: { job: 'JE', bid: 'BE' } }
const bid = (bid_number: string | null, project_name: string, service_type_id: string | null = 'plumbing') => ({ bid_number, project_name, service_type_id })

// Finding 1072: the field says *A bid's number or name*, `BP651` found nothing and `651` found the bid.
describe('what the bids are asked for the words typed', () => {
  it('reads a number typed as it is printed back into the bare one', () => {
    expect(putOnBidAsk('BP651', PREFIXES)).toEqual({ words: 'BP651', number: '651' })
    expect(putOnBidAsk(' bp 651 ', PREFIXES)).toEqual({ words: 'bp 651', number: '651' })
    expect(putOnBidAsk('BP-651', PREFIXES)).toEqual({ words: 'BP-651', number: '651' })
    expect(putOnBidAsk('BE12', PREFIXES)).toEqual({ words: 'BE12', number: '12' })
  })

  it('reads the plain B of a bid with no trade', () => {
    expect(putOnBidAsk('B430', {})).toEqual({ words: 'B430', number: '430' })
    expect(putOnBidAsk('B430', PREFIXES)).toEqual({ words: 'B430', number: '430' })
  })

  it('takes the longest prefix that leads the words', () => {
    expect(putOnBidAsk('BP7', PREFIXES)?.number).toBe('7')
  })

  it('carries no number for a bare number, a name, or a prefix no trade has', () => {
    expect(putOnBidAsk('651', PREFIXES)).toEqual({ words: '651', number: null })
    expect(putOnBidAsk('Maple', PREFIXES)).toEqual({ words: 'Maple', number: null })
    expect(putOnBidAsk('Bldg C', PREFIXES)).toEqual({ words: 'Bldg C', number: null })
    expect(putOnBidAsk('BX651', PREFIXES)).toEqual({ words: 'BX651', number: null })
    expect(putOnBidAsk('BP', PREFIXES)).toEqual({ words: 'BP', number: null })
  })

  it('asks nothing under two letters', () => {
    expect(putOnBidAsk('', PREFIXES)).toBeNull()
    expect(putOnBidAsk(' B ', PREFIXES)).toBeNull()
  })

  it('keeps nothing a filter would read as its own in the number', () => {
    expect(putOnBidAsk('BP6,5(1)', PREFIXES)?.number).toBeNull()
    expect(putOnBidAsk('BP6%', PREFIXES)?.number).toBeNull()
  })
})

describe('the rows the search lists', () => {
  const ask = putOnBidAsk('BP651', PREFIXES)!

  it('keeps the bid whose printed number was typed, and drops another trade’s bid of the same bare number', () => {
    const mine = bid('651', 'ZZ Test Walker Bid')
    const other = bid('651', 'Riverside Lofts', 'electrical')
    expect(putOnBidRows([other, mine], ask, PREFIXES)).toEqual([mine])
  })

  it('keeps a longer number under the same prefix, as the bare search does', () => {
    const longer = bid('6512', 'Cedar Hollow')
    expect(putOnBidRows([longer], ask, PREFIXES)).toEqual([longer])
  })

  it('keeps a bid whose name holds the words', () => {
    const named = bid('12', 'Annex BP651 rework', 'electrical')
    expect(putOnBidRows([named], ask, PREFIXES)).toEqual([named])
  })

  it('reads the number through a space or a dash typed inside it', () => {
    const mine = bid('651', 'ZZ Test Walker Bid')
    expect(putOnBidRows([mine], putOnBidAsk('bp 651', PREFIXES)!, PREFIXES)).toEqual([mine])
    expect(putOnBidRows([mine], putOnBidAsk('BP-651', PREFIXES)!, PREFIXES)).toEqual([mine])
  })

  it('drops a bid with no number and no matching name, and lists eight at most', () => {
    expect(putOnBidRows([bid(null, 'Riverside Lofts')], ask, PREFIXES)).toEqual([])
    const many = Array.from({ length: 12 }, (_, i) => bid(`651${i}`, `Bid ${i}`))
    expect(putOnBidRows(many, ask, PREFIXES)).toHaveLength(PUT_ON_BID_LIST)
  })
})
