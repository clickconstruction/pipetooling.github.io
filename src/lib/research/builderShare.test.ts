import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import type { BuilderRow } from './permitBuilders'
import {
  DEFAULT_BUILDER_SORT,
  ariaSortOf,
  barWidth,
  builderShares,
  buildersOfOurs,
  drawnWords,
  everyCityWords,
  isOurs,
  longestShare,
  oursCounts,
  pressSort,
  recordsStartWords,
  shareWords,
  sortBuilders,
  sortMark,
} from './builderShare'

/** Every name and number here is made up. */
function row(key: string, over: Partial<BuilderRow> = {}): BuilderRow {
  return { key, name: null, sample_contact: key, kind: null, mark: null, mark_reason: null, mark_by_name: null, mark_at: null, permits: 1, open: 0, last_permit_on: '2026-11-03', plumber: null, plumber_jobs: 0, bids: 0, won: 0, last_bid_on: null, declared: null, declared_permits: 0, cities: ['Austin'], ...over }
}
const HALDEN = row('Halden Commercial', { permits: 6, open: 3, declared: 600_000, declared_permits: 5, bids: 4, won: 1, plumber: 'Lone Oak Plumbing' })
const SABLE = row('Sable Creek Construction', { permits: 3, open: 2, declared: 300_000, declared_permits: 3 })
const CALDER = row('Calder & Finch', { permits: 9, open: 1, declared: 100_000, declared_permits: 2, plumber: 'Marlow Mechanical' })
const BEXLEY = row('Bexley Group', { permits: 2, open: 2 })
const ROWS = [CALDER, HALDEN, SABLE, BEXLEY]

describe('builderShare', () => {
  it('gives every name its part of the dollars and of the permits, and the parts add up to the whole', () => {
    const shares = builderShares(ROWS)
    expect(shares.get(HALDEN.key)).toMatchObject({ dollars: 600_000, dollarsShare: 0.6, permitsShare: 0.3, dollarsRank: 1, permitsRank: 2, ours: true })
    expect(shares.get(CALDER.key)).toMatchObject({ dollarsShare: 0.1, permitsShare: 0.45, dollarsRank: 3, permitsRank: 1, ours: false })
    const all = [...shares.values()]
    expect(all.reduce((n, s) => n + (s.dollarsShare ?? 0), 0)).toBeCloseTo(1)
    expect(all.reduce((n, s) => n + s.permitsShare, 0)).toBeCloseTo(1)
  })

  it('a name whose permits declare nothing has a permits share and no dollars share', () => {
    const shares = builderShares(ROWS)
    expect(shares.get(BEXLEY.key)).toMatchObject({ dollars: null, dollarsShare: null, dollarsRank: null, permitsShare: 0.1, permitsRank: 4 })
    // A zero, and a number that came as text, read the same way.
    expect(builderShares([row('a', { declared: 0 }), row('b', { declared: '250000.50' as unknown as number })]).get('a')?.dollarsShare).toBeNull()
    expect(builderShares([row('b', { declared: '250000.50' as unknown as number })]).get('b')).toMatchObject({ dollars: 250000.5, dollarsShare: 1 })
    // The old read gives no dollars at all: every name has the permits bar alone.
    expect(builderShares([row('c', { declared: undefined })]).get('c')).toMatchObject({ dollarsShare: null, permitsShare: 1 })
  })

  it('names level with each other share a rank', () => {
    const shares = builderShares([row('a', { permits: 4, declared: 10 }), row('b', { permits: 4, declared: 10 }), row('c', { permits: 1, declared: 5 })])
    expect([shares.get('a')?.permitsRank, shares.get('b')?.permitsRank, shares.get('c')?.permitsRank]).toEqual([1, 1, 3])
    expect([shares.get('a')?.dollarsRank, shares.get('c')?.dollarsRank]).toEqual([1, 3])
  })

  it('ours is a bid from us in two years, or a name a person tied to a customer', () => {
    expect(isOurs(HALDEN, new Set())).toBe(true)
    expect(isOurs(SABLE, new Set())).toBe(false)
    expect(isOurs(SABLE, new Set([SABLE.key]))).toBe(true)
    const shares = builderShares(ROWS, new Set([SABLE.key]))
    expect(buildersOfOurs(ROWS, shares, 'ours').map((r) => r.key)).toEqual([HALDEN.key, SABLE.key])
    expect(buildersOfOurs(ROWS, shares, 'not_ours').map((r) => r.key)).toEqual([CALDER.key, BEXLEY.key])
    expect(buildersOfOurs(ROWS, shares, 'everyone')).toHaveLength(4)
    expect(oursCounts(ROWS, shares)).toEqual({ everyone: 4, ours: 2, not_ours: 2 })
  })

  it('says a share in one decimal, a sliver as under a tenth, and no dollars in words', () => {
    expect(shareWords(0.128)).toBe('12.8%')
    expect(shareWords(1)).toBe('100.0%')
    expect(shareWords(0.0004)).toBe('under 0.1%')
    expect(shareWords(0)).toBe('0.0%')
    expect(shareWords(null)).toBe('none declared')
  })

  it('cuts both bars of every row to the longest share drawn', () => {
    const shares = builderShares(ROWS)
    const longest = longestShare(shares.values())
    expect(longest).toBe(0.6)
    expect(barWidth(0.6, longest)).toBe(90)
    expect(barWidth(0.3, longest)).toBe(45)
    expect(barWidth(0.0001, longest)).toBe(2)
    expect(barWidth(null, longest)).toBe(0)
    expect(barWidth(0.5, 0)).toBe(0)
  })

  it('opens on the most dollars, and a name with none goes last whichever way the column runs', () => {
    const shares = builderShares(ROWS)
    expect(sortBuilders(ROWS, shares, DEFAULT_BUILDER_SORT).map((r) => r.key)).toEqual([HALDEN.key, SABLE.key, CALDER.key, BEXLEY.key])
    expect(sortBuilders(ROWS, shares, { by: 'dollars', down: false }).map((r) => r.key)).toEqual([CALDER.key, SABLE.key, HALDEN.key, BEXLEY.key])
  })

  it('sorts on any column', () => {
    const shares = builderShares(ROWS)
    const keys = (by: Parameters<typeof pressSort>[1], down: boolean) => sortBuilders(ROWS, shares, { by, down }).map((r) => r.key)
    expect(keys('name', false)).toEqual([BEXLEY.key, CALDER.key, HALDEN.key, SABLE.key])
    expect(keys('permits', true)).toEqual([CALDER.key, HALDEN.key, SABLE.key, BEXLEY.key])
    expect(keys('permit_share', true)).toEqual(keys('permits', true))
    expect(keys('open', true)).toEqual([HALDEN.key, SABLE.key, BEXLEY.key, CALDER.key])
    expect(keys('bids', true)).toEqual([HALDEN.key, CALDER.key, SABLE.key, BEXLEY.key])
    // No plumber named goes last, in the order the list was read.
    expect(keys('plumber', false)).toEqual([HALDEN.key, CALDER.key, SABLE.key, BEXLEY.key])
    expect(keys('plumber', true)).toEqual([CALDER.key, HALDEN.key, SABLE.key, BEXLEY.key])
  })

  it('a press on the lit heading turns it round, and another heading starts the way it reads best', () => {
    expect(pressSort(DEFAULT_BUILDER_SORT, 'dollars')).toEqual({ by: 'dollars', down: false })
    expect(pressSort(DEFAULT_BUILDER_SORT, 'name')).toEqual({ by: 'name', down: false })
    expect(pressSort({ by: 'name', down: false }, 'permits')).toEqual({ by: 'permits', down: true })
    expect(sortMark(DEFAULT_BUILDER_SORT, 'dollars')).toBe(' ▾')
    expect(sortMark({ by: 'dollars', down: false }, 'dollars')).toBe(' ▴')
    expect(sortMark(DEFAULT_BUILDER_SORT, 'name')).toBe('')
    expect(ariaSortOf(DEFAULT_BUILDER_SORT, 'dollars')).toBe('descending')
    expect(ariaSortOf({ by: 'name', down: false }, 'name')).toBe('ascending')
    expect(ariaSortOf(DEFAULT_BUILDER_SORT, 'name')).toBe('none')
  })

  it('says how many are drawn of how many', () => {
    expect(plainSentence(drawnWords(10, 1212))).toBe('10 drawn here of 1,212 companies')
    expect(plainSentence(drawnWords(1, 1))).toBe('1 drawn here of 1 company')
  })

  it('names the picker for every city by how many there are', () => {
    expect(everyCityWords(5)).toBe('All five cities')
    expect(everyCityWords(12)).toBe('All 12 cities')
  })

  it('says where the records start, a city at a time, and nothing while no start is known', () => {
    const today = '2026-12-02'
    expect(recordsStartWords([{ city: 'Austin', startYmd: null }], today)).toBeNull()
    expect(recordsStartWords([{ city: 'Austin', startYmd: '2025-01-01' }, { city: 'Seguin', startYmd: null }], today)).toBe('Every count here covers the last year.')
    expect(plainSentence(recordsStartWords([{ city: 'Austin', startYmd: '2025-01-01' }, { city: 'San Antonio', startYmd: '2026-08-26' }], today) ?? '')).toBe(
      'The records here start in San Antonio on Aug 26. A count covers a year at most, and less where the records start later.',
    )
    expect(plainSentence(recordsStartWords([{ city: 'Seguin', startYmd: '2026-03-01' }, { city: 'San Antonio', startYmd: '2026-08-26' }, { city: 'Austin', startYmd: '2026-09-01' }], today) ?? '')).toBe(
      'The records here start in Seguin on Mar 1, San Antonio on Aug 26 and Austin on Sep 1. A count covers a year at most, and less where the records start later.',
    )
  })
})
