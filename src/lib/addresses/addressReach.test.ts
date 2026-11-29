/** The jobs and bids at one address (punch list #439). Every address, name and number here is made up. */
import { describe, expect, it } from 'vitest'
import { ADDRESS_REACH_MAX, addressReach, type ReachBidRow, type ReachJobRow } from './addressReach'

const QUARRY = '118 Old Quarry Trl, Sampleton, TX'
const KEY_QUARRY = '118 old quarry trail sampleton tx'
const KEY_BARN = '118 old quarry trail barn sampleton tx'

const job = (id: string, address: string | null, over: Partial<ReachJobRow> = {}): ReachJobRow => ({ id, address, number: null, gcCustomerId: null, ...over })
const bid = (id: string, address: string | null): ReachBidRow => ({ id, address })

const JOBS = [
  job('j1', QUARRY, { number: '1340', gcCustomerId: 'c-1' }),
  // The same place, written another way: a zip, lower case, the suffix spelled out.
  job('j2', '118 old quarry trail, sampleton, tx 78600', { number: '1352' }),
  job('j3', '90 Example Ridge Rd, Placeholder, TX', { number: '1401', gcCustomerId: 'c-2' }),
  job('j4', '118 Old Quarry Trl Barn, Sampleton, TX'),
  job('j5', null),
  job('j6', '   '),
]
const BIDS = [bid('b1', QUARRY), bid('b2', '90 Example Ridge Rd, Placeholder, TX'), bid('b3', null)]

describe('addressReach', () => {
  it('takes every job and bid written at the address, however it was written, each with its number and its GC', () => {
    expect(addressReach(QUARRY, JOBS, BIDS)).toEqual({
      jobs: [
        { id: 'j1', number: '1340', gcCustomerId: 'c-1' },
        { id: 'j2', number: '1352', gcCustomerId: null },
      ],
      bidIds: ['b1'],
    })
  })

  it('takes a spelling answered Same place too, and leaves out one answered Not the same', () => {
    const same = [{ keyA: KEY_BARN, keyB: KEY_QUARRY, same: true, byName: 'Cora Sample', at: '2026-11-24T15:00:00Z' }]
    expect(addressReach(QUARRY, JOBS, BIDS, same).jobs.map((j) => j.id)).toEqual(['j1', 'j2', 'j4'])
    const apart = [{ ...same[0]!, same: false }]
    expect(addressReach(QUARRY, JOBS, BIDS, apart).jobs.map((j) => j.id)).toEqual(['j1', 'j2'])
  })

  it('reaches nothing for an address with no key, and for one nothing is written at', () => {
    for (const address of [null, undefined, '', '   ', ',,,']) expect(addressReach(address, JOBS, BIDS)).toEqual({ jobs: [], bidIds: [] })
    expect(addressReach('7 Nowhere Ln, Sampleton, TX', JOBS, BIDS)).toEqual({ jobs: [], bidIds: [] })
  })

  it('never takes a job or a bid with no address, even when the address asked for is blank', () => {
    expect(addressReach('', [job('j5', null), job('j6', '  ')], [bid('b3', null)])).toEqual({ jobs: [], bidIds: [] })
  })

  it('carries a bounded number of each, so the reads behind it stay small', () => {
    const many = Array.from({ length: ADDRESS_REACH_MAX + 25 }, (_, i) => job(`j${i}`, QUARRY))
    const manyBids = Array.from({ length: ADDRESS_REACH_MAX + 25 }, (_, i) => bid(`b${i}`, QUARRY))
    const reach = addressReach(QUARRY, many, manyBids)
    expect(reach.jobs).toHaveLength(ADDRESS_REACH_MAX)
    expect(reach.bidIds).toHaveLength(ADDRESS_REACH_MAX)
  })
})
