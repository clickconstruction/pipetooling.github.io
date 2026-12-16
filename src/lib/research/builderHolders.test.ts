import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { HOLDERS_DRAWN, holderBarPercent, holderBarsLabel, holdersBoard, holdersLongest, holdersWords } from './builderHolders'
import { builderShares } from './builderShare'
import type { BuilderRow } from './permitBuilders'

// Every company and number here is made up.
const row = (key: string, permits: number, declared: number | null, over: Partial<BuilderRow> = {}): BuilderRow => ({ key, name: key.toUpperCase(), sample_contact: null, kind: null, mark: null, mark_reason: null, mark_by_name: null, mark_at: null, permits, open: 0, last_permit_on: null, plumber: null, plumber_jobs: 0, bids: 0, won: 0, last_bid_on: null, declared, ...over })
const board = (rows: BuilderRow[], tied: string[] = [], howMany?: number) => holdersBoard(rows, builderShares(rows, new Set(tied)), howMany)

// 100 permits and 1,000,000 dollars on the list.
const ROWS: BuilderRow[] = [
  row('halden', 14, 290000, { bids: 4, won: 1 }),
  row('sable', 28, 300000),
  row('ridge', 8, 210000),
  row('nodollars', 30, null),
  row('small', 20, 200000),
]

describe('holdersBoard', () => {
  it('draws the names with the most dollars first, and counts the rest together', () => {
    const b = board(ROWS, ['ridge'], 3)
    expect(b.top.map((h) => `${h.name}:${h.ours ? 'ours' : 'not'}`)).toEqual(['SABLE:not', 'HALDEN:ours', 'RIDGE:ours'])
    expect(b.ours.names).toBe(2)
    expect(b.ours.dollarsShare).toBeCloseTo(0.5)
    expect(b.ours.permitsShare).toBeCloseTo(0.22)
    expect(b.notOurs).toMatchObject({ names: 1 })
    expect(b.notOurs.dollarsShare).toBeCloseTo(0.3)
    expect(b.notOurs.permitsShare).toBeCloseTo(0.28)
    // The rest is the name not drawn and the name that declares nothing.
    expect(b.rest.names).toBe(2)
    expect(b.rest.dollarsShare).toBeCloseTo(0.2)
    expect(b.rest.permitsShare).toBeCloseTo(0.5)
  })
  it('draws ten by default, and never a name that declares nothing', () => {
    expect(HOLDERS_DRAWN).toBe(10)
    const many = Array.from({ length: 14 }, (_, i) => row(`n${i}`, 1, 1000 * (i + 1)))
    const b = board([...many, row('nodollars', 50, null)])
    expect(b.top).toHaveLength(10)
    expect(b.top[0]?.key).toBe('n13')
    expect(b.top.some((h) => h.key === 'nodollars')).toBe(false)
    expect(b.rest.names).toBe(5)
  })
  it('keeps the order the list was read in for names level on dollars', () => {
    expect(board([row('a', 9, 5000), row('b', 7, 5000), row('c', 3, 9000)]).top.map((h) => h.key)).toEqual(['c', 'a', 'b'])
  })
  it('is empty when no name declares a dollar', () => {
    const b = board([row('a', 2, null), row('b', 1, 0)])
    expect(b.top).toEqual([])
    expect(holdersWords(b)).toBe('')
    expect(holdersLongest(b)).toBe(0)
  })
})

describe('holdersWords', () => {
  it('says what part is ours, what part is not, and how many names hold the rest', () => {
    expect(plainSentence(holdersWords(board(ROWS, ['ridge'], 3)))).toBe('2 of these 3 are ours. They hold 50.0% of the dollars declared and 22.0% of the permits. The 1 not ours yet holds 30.0% of the dollars declared and 28.0% of the permits. The rest is spread over 2 smaller names.')
  })
  it('says one of ours and several not', () => {
    expect(plainSentence(holdersWords(board(ROWS, [], 3)))).toBe('1 of these 3 is ours. It holds 29.0% of the dollars declared and 14.0% of the permits. The 2 not ours yet hold 51.0% of the dollars declared and 36.0% of the permits. The rest is spread over 2 smaller names.')
  })
  it('says when none is ours, and when all are', () => {
    const none = [row('a', 6, 600), row('b', 4, 400)]
    expect(plainSentence(holdersWords(board(none)))).toBe('None of these 2 is ours yet. They hold 100.0% of the dollars declared and 100.0% of the permits.')
    expect(plainSentence(holdersWords(board(none, ['a', 'b'])))).toBe('All 2 of these are ours. They hold 100.0% of the dollars declared and 100.0% of the permits.')
  })
  it('says a list of one name plainly', () => {
    expect(plainSentence(holdersWords(board([row('a', 6, 600), row('z', 4, null)])))).toBe('The one name here is not ours yet. It holds 100.0% of the dollars declared and 60.0% of the permits. The rest is spread over 1 smaller name.')
    expect(plainSentence(holdersWords(board([row('a', 6, 600, { bids: 1 })])))).toBe('The one name here is ours. It holds 100.0% of the dollars declared and 100.0% of the permits.')
  })
})

describe('the bars', () => {
  it('cuts every bar to the longest share on the board', () => {
    const b = board(ROWS, [], 3)
    expect(holdersLongest(b)).toBeCloseTo(0.3)
    expect(holderBarPercent(0.3, 0.3)).toBe(100)
    expect(holderBarPercent(0.15, 0.3)).toBe(50)
    expect(holderBarPercent(0.0001, 0.3)).toBe(2)
    expect(holderBarPercent(0, 0.3)).toBe(0)
    expect(holderBarPercent(0.2, 0)).toBe(0)
  })
  it('says a name’s two bars for a screen reader', () => {
    const b = board(ROWS, [], 3)
    expect(holderBarsLabel(b.top[1]!)).toBe('HALDEN: 29.0% of the dollars declared, 14.0% of the permits, ours')
    expect(holderBarsLabel(b.top[0]!)).toBe('SABLE: 30.0% of the dollars declared, 28.0% of the permits, not ours yet')
  })
})
