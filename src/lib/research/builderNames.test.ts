import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import {
  companyKeys,
  foldBuilderRows,
  foldConfirmWords,
  foldedByWords,
  foldedCountWords,
  keysOfRow,
  leavesWith,
  likelyNames,
  namePairKey,
  namesBook,
  rowOfKey,
  takeBackConfirmWords,
  tiesOfName,
  type BuilderNameAnswerRow,
} from './builderNames'
import type { BuilderRow } from './permitBuilders'

let n = 0
const said = (builder_key: string, other_key: string, answer: BuilderNameAnswerRow['answer'], at: string, by = 'u1'): BuilderNameAnswerRow => ({
  id: `a${++n}`.padStart(4, '0'),
  builder_key,
  other_key,
  answer,
  name: `Name ${builder_key}`,
  other_name: `Name ${other_key}`,
  answered_by: by,
  answered_at: at,
})

const row = (key: string, over: Partial<BuilderRow> = {}): BuilderRow => ({
  key,
  name: null,
  sample_contact: `${key} co`,
  kind: null,
  mark: null,
  mark_reason: null,
  mark_by_name: null,
  mark_at: null,
  permits: 1,
  open: 0,
  last_permit_on: null,
  plumber: null,
  plumber_jobs: 0,
  bids: 0,
  won: 0,
  last_bid_on: null,
  ...over,
})

describe('namesBook', () => {
  it('holds a pair a person said is one company, whichever way round it was written', () => {
    const book = namesBook([said('b', 'a', 'same', '2026-12-07T10:00:00Z')])
    expect(book.same.map((p) => p.pair)).toEqual(['a|b'])
    expect(companyKeys(book, 'a')).toEqual(['a', 'b'])
    expect(companyKeys(book, 'b')).toEqual(['a', 'b'])
    expect(companyKeys(book, 'z')).toEqual(['z'])
  })

  it('takes the newest row of a pair, and a take-back from the other side clears it', () => {
    const book = namesBook([said('a', 'b', 'same', '2026-12-07T10:00:00Z'), said('b', 'a', 'taken_back', '2026-12-07T11:00:00Z')])
    expect(book.same).toEqual([])
    expect(book.companyOf.size).toBe(0)
    const again = namesBook([said('a', 'b', 'same', '2026-12-07T10:00:00Z'), said('b', 'a', 'taken_back', '2026-12-07T11:00:00Z'), said('a', 'b', 'same', '2026-12-07T12:00:00Z')])
    expect(companyKeys(again, 'a')).toEqual(['a', 'b'])
  })

  it('reads the rows in the order they were said, not the order they came in', () => {
    const book = namesBook([said('b', 'a', 'taken_back', '2026-12-07T11:00:00Z'), said('a', 'b', 'same', '2026-12-07T10:00:00Z')])
    expect(book.same).toEqual([])
  })

  it('follows same through: three names tied two at a time are one company', () => {
    const book = namesBook([said('a', 'b', 'same', '2026-12-07T10:00:00Z'), said('c', 'b', 'same', '2026-12-07T10:05:00Z'), said('x', 'y', 'same', '2026-12-07T10:06:00Z')])
    expect(companyKeys(book, 'c')).toEqual(['a', 'b', 'c'])
    expect(companyKeys(book, 'y')).toEqual(['x', 'y'])
  })

  it('keeps a pair said to be two companies apart, and ties nothing by it', () => {
    const book = namesBook([said('a', 'b', 'not_same', '2026-12-07T10:00:00Z')])
    expect(book.apart.has(namePairKey('b', 'a'))).toBe(true)
    expect(companyKeys(book, 'a')).toEqual(['a'])
  })

  it('leaves out a row that names one key twice, and keeps the names as last drawn', () => {
    const book = namesBook([said('a', 'a', 'same', '2026-12-07T10:00:00Z'), said('a', 'b', 'same', '2026-12-07T10:01:00Z')])
    expect(book.same.length).toBe(1)
    expect(book.names.get('b')).toBe('Name b')
  })
})

describe('foldBuilderRows', () => {
  const book = namesBook([said('big', 'small', 'same', '2026-12-07T10:00:00Z')])

  it('hands back every row as it was when no answer stands', () => {
    const rows = [row('a'), row('b')]
    expect(foldBuilderRows(rows, namesBook([]))).toEqual(rows)
  })

  it('adds the rows of one company up, under the name with the most permits, where the first stood', () => {
    const rows = [
      row('small', { permits: 2, open: 1, last_permit_on: '2026-12-01', bids: 1, won: 1, last_bid_on: '2026-11-01', declared: 100, declared_permits: 1, cities: ['Elm City'] }),
      row('other', { permits: 9 }),
      row('big', { permits: 5, open: 2, last_permit_on: '2026-11-20', bids: 2, won: 0, last_bid_on: '2026-10-01', declared: 400, declared_permits: 2, cities: ['Fern City', 'Elm City'], name: 'Big Build' }),
    ]
    const out = foldBuilderRows(rows, book)
    expect(out.map((r) => r.key)).toEqual(['big', 'other'])
    const big = out[0]
    expect(big).toMatchObject({ name: 'Big Build', permits: 7, open: 3, last_permit_on: '2026-12-01', bids: 3, won: 1, last_bid_on: '2026-11-01', declared: 500, declared_permits: 3, cities: ['Elm City', 'Fern City'] })
    expect(big?.keys).toEqual(['big', 'small'])
    expect(big?.folded).toEqual([{ key: 'small', name: 'small co', permits: 2, open: 1 }])
    expect(out[1]).toBe(rows[1])
  })

  it('keeps dollars null when no name declares any, and adds no facts a one-city read does not carry', () => {
    const out = foldBuilderRows([row('big', { permits: 3, declared: null, declared_permits: 0 }), row('small', { declared: null, declared_permits: 0 })], book)
    expect(out[0]?.declared).toBeNull()
    const plain = foldBuilderRows([row('big', { permits: 3 }), row('small')], book)
    expect(plain[0]).not.toHaveProperty('declared')
    expect(plain[0]).not.toHaveProperty('cities')
  })

  it('names the plumber the company uses most, the same plumber under two names counted once over', () => {
    const out = foldBuilderRows([row('big', { permits: 5, plumber: 'Heron Plumbing', plumber_jobs: 2 }), row('small', { plumber: 'Quill Plumbing', plumber_jobs: 3 })], book)
    expect(out[0]).toMatchObject({ plumber: 'Quill Plumbing', plumber_jobs: 3 })
    const both = foldBuilderRows([row('big', { permits: 5, plumber: 'Heron Plumbing', plumber_jobs: 2 }), row('small', { plumber: 'Heron Plumbing', plumber_jobs: 3 })], book)
    expect(both[0]).toMatchObject({ plumber: 'Heron Plumbing', plumber_jobs: 5 })
  })

  it('shows the newest mark on any of its names, so an Avoid on a folded name stays in sight', () => {
    const out = foldBuilderRows(
      [row('big', { permits: 5, mark: 'good', mark_reason: 'Pays.', mark_at: '2026-11-01T00:00:00Z' }), row('small', { mark: 'avoid', mark_reason: 'Slow to pay.', mark_by_name: 'Dana', mark_at: '2026-12-01T00:00:00Z' })],
      book,
    )
    expect(out[0]).toMatchObject({ mark: 'avoid', mark_reason: 'Slow to pay.', mark_by_name: 'Dana' })
  })

  it('carries a folded name with no permit on the list, by the name the answer drew', () => {
    const out = foldBuilderRows([row('big', { permits: 5 })], book)
    expect(out[0]?.keys).toEqual(['big', 'small'])
    expect(out[0]?.folded).toEqual([{ key: 'small', name: 'Name small', permits: 0, open: 0 }])
  })

  it('opens the company from any of its names', () => {
    const out = foldBuilderRows([row('big', { permits: 5 }), row('small'), row('other')], book)
    expect(rowOfKey(out, 'small')?.key).toBe('big')
    expect(rowOfKey(out, 'other')?.key).toBe('other')
    expect(rowOfKey(out, 'gone')).toBeNull()
    expect(keysOfRow(out[0] as BuilderRow)).toEqual(['big', 'small'])
    expect(keysOfRow(row('other'))).toEqual(['other'])
  })
})

describe('likelyNames', () => {
  const rows = [
    row('brooklinebuild', { name: 'Brookline Build', permits: 5 }),
    row('brooklinebuildllc', { name: 'Brookline Build Texas', permits: 2, open: 1 }),
    row('brooklinebuilders', { name: 'Brookline Builders', permits: 4 }),
    row('harborfitouts', { name: 'Harbor Fitouts', permits: 9 }),
  ]

  it('offers the names that look like this one, the closest first, and never its own', () => {
    const out = likelyNames(rows[0] as BuilderRow, rows, namesBook([]))
    expect(out.map((l) => l.key)).toContain('brooklinebuildllc')
    expect(out.map((l) => l.key)).not.toContain('harborfitouts')
    expect(out.map((l) => l.key)).not.toContain('brooklinebuild')
    expect(out[0]?.likeness.grade).toBeGreaterThanOrEqual(out[out.length - 1]?.likeness.grade ?? 0)
  })

  it('never offers a name a person said is another company, nor one already folded in', () => {
    const apart = namesBook([said('brooklinebuildllc', 'brooklinebuild', 'not_same', '2026-12-07T10:00:00Z')])
    expect(likelyNames(rows[0] as BuilderRow, rows, apart).map((l) => l.key)).not.toContain('brooklinebuildllc')
    const tied = namesBook([said('brooklinebuild', 'brooklinebuildllc', 'same', '2026-12-07T10:00:00Z')])
    const folded = foldBuilderRows(rows, tied)
    expect(likelyNames(rowOfKey(folded, 'brooklinebuild') as BuilderRow, folded, tied).map((l) => l.key)).not.toContain('brooklinebuildllc')
  })

  it('holds the offer to a few', () => {
    const many = [row('acmebuild', { name: 'Acme Build' }), ...Array.from({ length: 9 }, (_, i) => row(`acmebuild${i}`, { name: `Acme Build ${'abcdefghi'[i]}x` }))]
    expect(likelyNames(many[0] as BuilderRow, many, namesBook([])).length).toBeLessThanOrEqual(5)
  })
})

describe('a take-back', () => {
  const book = namesBook([said('a', 'b', 'same', '2026-12-07T10:00:00Z'), said('b', 'c', 'same', '2026-12-07T10:05:00Z', 'u2'), said('a', 'd', 'same', '2026-12-07T10:06:00Z')])

  it('writes on every tie of the name that stands', () => {
    expect(tiesOfName(book, 'b').map((p) => p.pair)).toEqual(['a|b', 'b|c'])
    expect(tiesOfName(book, 'd').map((p) => p.pair)).toEqual(['a|d'])
  })

  it('says which names leave: the name, and any name tied only through it', () => {
    expect(leavesWith(book, 'a', 'b')).toEqual(['b', 'c'])
    expect(leavesWith(book, 'a', 'd')).toEqual(['d'])
    expect(leavesWith(book, 'a', 'c')).toEqual(['c'])
  })
})

describe('the words', () => {
  it('counts a folded name', () => {
    expect(plainSentence(foldedCountWords({ permits: 4, open: 2 }))).toBe('4 permits, 2 open')
    expect(plainSentence(foldedCountWords({ permits: 1, open: 0 }))).toBe('1 permit')
    expect(foldedCountWords({ permits: 0, open: 0 })).toBe('no permit on this list')
  })

  it('says who folded a name in, and when', () => {
    const book = namesBook([said('a', 'b', 'same', '2026-12-07T18:00:00Z', 'u1')])
    expect(plainSentence(foldedByWords(book, 'b', '2026-12-08', new Map([['u1', 'Dana Whitlock']])) ?? '')).toBe('Folded in by Dana Whitlock, Dec 7.')
    expect(plainSentence(foldedByWords(book, 'b', '2026-12-08', new Map()) ?? '')).toBe('Folded in, Dec 7.')
    expect(foldedByWords(book, 'z', '2026-12-08', new Map())).toBeNull()
  })

  it('names the act on both confirm windows', () => {
    expect(foldConfirmWords('Brookline Build', { name: 'Brookline Builders', permits: 4, open: 2 })).toEqual({
      title: 'Is Brookline Builders the same company?',
      body: 'Brookline Builders has 4 permits, 2 open. They will count under Brookline Build, on this page and on the Builders list. You can take it back.',
      confirmLabel: 'Fold in Brookline Builders',
    })
    expect(takeBackConfirmWords('Brookline Build', 'Brookline Builders', []).body).toBe('Brookline Builders will stand apart from Brookline Build again, with a page of its own.')
    expect(takeBackConfirmWords('Brookline Build', 'Brookline Builders', ['Brookline Texas']).body).toContain('Brookline Texas was tied through it and leaves too.')
    expect(takeBackConfirmWords('Brookline Build', 'Brookline Builders', ['x', 'y']).confirmLabel).toBe('Take Brookline Builders back')
  })
})
