import { describe, expect, it } from 'vitest'
import { countSheetSummary, type CountSheetRow } from './countSheet'
import { countSheetFacts, countSheetNoPageWords } from './countSheetFacts'

const row = (id: string, fixture: string, count: number, page: string | null, group_tag: string | null = null, unit: string | null = null): CountSheetRow => ({ id, fixture, count, page, group_tag, unit })

describe('countSheetFacts', () => {
  it('keeps counts and line feet apart and words each total', () => {
    const s = countSheetSummary([
      row('1', 'WC-1', 7, '5'),
      row('2', 'Lav-1', 6, '5'),
      row('3', 'ft of 2in CW', 120.5, '3'),
      row('4', 'FD', 1, null),
    ])
    const facts = countSheetFacts(s, 2)
    expect(facts.map((f) => `${f.value} ${f.words}`)).toEqual(['4 items', '14 ea · 3 items', '120.5 ft · 1 line type', '2 plan pages'])
    expect(facts.every((f) => !f.quiet)).toBe(true)
  })

  it('draws an empty kind quiet and says one of a thing in the singular', () => {
    const facts = countSheetFacts(countSheetSummary([row('1', 'WC-1', 2, '5')]), 1)
    expect(facts.map((f) => `${f.value} ${f.words}`)).toEqual(['1 item', '2 ea · 1 item', '0 ft · 0 line types', '1 plan page'])
    expect(facts.find((f) => f.key === 'ft')?.quiet).toBe(true)
    expect(facts.find((f) => f.key === 'ea')?.quiet).toBe(false)
  })

  it('adds square feet, unscaled lines and alternates only when the sheet holds some', () => {
    const rows = [
      row('1', 'WC-1', 2, '5', 'Alt 1'),
      row('2', 'Slab', 300, '2', null, 'sqft'),
      row('3', 'Run', 812, '2', null, 'px'),
    ]
    const facts = countSheetFacts(countSheetSummary(rows, ['Alt 1']), 2)
    expect(facts.map((f) => f.key)).toEqual(['items', 'ea', 'ft', 'sqft', 'px', 'pages', 'alternates'])
    expect(facts.find((f) => f.key === 'px')).toMatchObject({ words: 'px unscaled · 1 run', tone: 'red' })
    expect(facts.find((f) => f.key === 'alternates')).toMatchObject({ value: '1', words: 'alternate', tone: 'amber' })
  })
})

describe('countSheetNoPageWords', () => {
  it('counts the rows with no page, and says nothing when every row has one', () => {
    expect(countSheetNoPageWords(9)).toBe('9 with no page')
    expect(countSheetNoPageWords(1)).toBe('1 with no page')
    expect(countSheetNoPageWords(0)).toBeNull()
  })

  it('says how to lift the filter while it is on, even after the last such row is fixed', () => {
    expect(countSheetNoPageWords(3, true)).toBe('3 with no page · show all')
    expect(countSheetNoPageWords(0, true)).toBe('Show all rows')
  })
})
