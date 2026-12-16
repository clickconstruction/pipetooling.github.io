import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import {
  backToLabel,
  backToTitle,
  holdMarginPct,
  marginBoxLine,
  liveTotalText,
  marginChangeKind,
  marginPauseSolves,
  openingMarginPct,
  parseMarginBox,
  scopeLiveTotal,
  targetTotalShown,
  typedTotalStands,
} from './marginBox'

// Made-up figures: 24 costed rows are stood in for by two, the no-cost rows by one.
const noCost = { id: 'n', rowCost: 0, group_tag: null, revenue: 30000 }
const rows = [
  { id: 'a', rowCost: 12000, group_tag: null, revenue: 30000 },
  { id: 'b', rowCost: 8000, group_tag: null, revenue: 20000 },
  noCost,
]

describe('marginBox: where the box opens', () => {
  it('opens at the margin the costed rows sit at, and the no-cost revenue stays out of it', () => {
    // $50,000 on costed rows over $20,000 of cost is 60%. The whole bid would read 75%.
    expect(openingMarginPct(rows, 'whole', [], 0)).toBe(60)
  })
  it('counts the overhead against the costed rows', () => {
    // $20,000 of rows and $5,000 of overhead: (50,000 − 25,000) / 50,000.
    expect(openingMarginPct(rows, 'whole', [], 5000)).toBe(50)
  })
  it('has no margin to read when no costed row has a price', () => {
    expect(openingMarginPct([{ id: 'a', rowCost: 500, group_tag: null, revenue: 0 }, noCost], 'whole', [], 0)).toBeNull()
    expect(openingMarginPct([], 'whole', [], 0)).toBeNull()
  })
  it('is held to 1 to 95, so a bid priced under its cost opens at 1', () => {
    expect(openingMarginPct([{ id: 'a', rowCost: 1000, group_tag: null, revenue: 800 }], 'whole', [], 0)).toBe(1)
    expect(openingMarginPct([{ id: 'a', rowCost: 10, group_tag: null, revenue: 10000 }], 'whole', [], 0)).toBe(95)
    expect(holdMarginPct(59.6)).toBe(60)
  })
  it('reads the scope the solve would price: the base leaves the alternate out', () => {
    const withAlt = [...rows, { id: 'k', rowCost: 5000, group_tag: 'Break room', revenue: 6000 }]
    expect(openingMarginPct(withAlt, 'base', ['Break room'], 0)).toBe(60)
    // The alternate alone: (6,000 − 5,000) / 6,000.
    expect(openingMarginPct(withAlt, { alternate: 'break room' }, ['Break room'], 0)).toBe(17)
    expect(scopeLiveTotal(withAlt, 'base', ['Break room'])).toBe(80000)
    expect(scopeLiveTotal(withAlt, 'whole', ['Break room'])).toBe(86000)
  })
})

describe('marginBox: a step or typing', () => {
  it('the box’s own arrows and the wheel press no key, and are a step', () => {
    expect(marginChangeKind(undefined, null)).toBe('step')
    expect(marginChangeKind('insertReplacementText', null)).toBe('step')
  })
  it('an arrow key is a step whatever the browser calls the edit', () => {
    expect(marginChangeKind(undefined, 'ArrowUp')).toBe('step')
    expect(marginChangeKind('insertText', 'ArrowDown')).toBe('step')
  })
  it('a digit, a delete and a paste are typing', () => {
    expect(marginChangeKind('insertText', '6')).toBe('typed')
    expect(marginChangeKind('deleteContentBackward', 'Backspace')).toBe('typed')
    expect(marginChangeKind('insertFromPaste', 'v')).toBe('typed')
    // A phone keyboard names no key and may give no word for the edit.
    expect(marginChangeKind(undefined, 'Unidentified')).toBe('typed')
    expect(marginChangeKind('insertText', null)).toBe('typed')
  })
  it('reads the box’s text as a margin, and an empty box as none yet', () => {
    expect(parseMarginBox('60')).toBe(60)
    expect(parseMarginBox(' 6 ')).toBe(6)
    expect(parseMarginBox('150')).toBe(95)
    expect(parseMarginBox('0')).toBe(1)
    expect(parseMarginBox('')).toBeNull()
    expect(parseMarginBox('-')).toBeNull()
  })
  it('the pause solves two digits or more, and never one digit alone (finding 1067)', () => {
    expect(marginPauseSolves('6')).toBe(false)
    expect(marginPauseSolves(' 6 ')).toBe(false)
    expect(marginPauseSolves('60')).toBe(true)
    expect(marginPauseSolves('06')).toBe(true)
    expect(marginPauseSolves('150')).toBe(true)
    expect(marginPauseSolves('')).toBe(false)
    expect(marginPauseSolves('-')).toBe(false)
  })
})

describe('marginBox: what "or total" reads', () => {
  it('reads the live total when she has typed nothing', () => {
    expect(liveTotalText(80000)).toBe('80,000')
    expect(liveTotalText(79999.6)).toBe('80,000')
    expect(liveTotalText(0)).toBe('')
    expect(targetTotalShown(null, '80,000', false)).toBe('80,000')
    expect(targetTotalShown(null, '80,000', true)).toBe('80,000')
  })
  it('keeps her typing while she is in the field, whatever the total does', () => {
    const typed = { text: '75', live: '80,000' }
    expect(targetTotalShown(typed, '70,000', true)).toBe('75')
  })
  it('keeps a typed total after she leaves the field, until the total moves', () => {
    const typed = { text: '75,000', live: '80,000' }
    expect(typedTotalStands(typed, '80,000', false)).toBe(true)
    expect(targetTotalShown(typed, '80,000', false)).toBe('75,000')
    expect(typedTotalStands(typed, '75,005', false)).toBe(false)
    expect(targetTotalShown(typed, '75,005', false)).toBe('75,005')
  })
})

describe('marginBox: where the price stands', () => {
  const plain = (line: string[]) => line.map(plainSentence).join(' · ')
  const at = { savedRevenue: 80000, savedCostedPct: 60, savedWholeMargin: 0.75, costedRows: 24 }
  it('as opened it names the price and both margins', () => {
    expect(plain(marginBoxLine({ ...at, drafts: false }))).toBe('This price is $80,000.00 · 60% on the 24 costed rows · 75% on the whole bid')
    expect(plain(marginBoxLine({ ...at, drafts: false, costedRows: 1 }))).toContain('60% on the 1 costed row ·')
  })
  it('under drafts it says nothing is saved and names the price she started at', () => {
    expect(plain(marginBoxLine({ ...at, drafts: true }))).toBe('Drafts. Nothing is saved yet. · You started at $80,000.00 · 60% on costed rows')
  })
  it('marks every value, so the screen can draw it apart from the words', () => {
    const line = marginBoxLine({ ...at, drafts: false })
    expect(line).toHaveLength(3)
    expect(line[0]).not.toBe(plainSentence(line[0] ?? ''))
    expect(plainSentence(line[1] ?? '')).toBe('60% on the 24 costed rows')
  })
  it('leaves out a margin there is none to read, and says so when no row has a cost', () => {
    expect(plain(marginBoxLine({ ...at, drafts: false, savedCostedPct: null, savedWholeMargin: null }))).toBe('This price is $80,000.00')
    expect(marginBoxLine({ ...at, drafts: true, costedRows: 0 })).toEqual(['No row has a cost yet, so there is nothing to solve.'])
  })
  it('the press is named for the price it goes back to, in whole dollars', () => {
    expect(backToLabel(80000)).toBe('↩ Back to $80,000')
    expect(backToLabel(79999.6)).toBe('↩ Back to $80,000')
    expect(backToTitle(80000)).toBe('Drop the drafts. Nothing was saved, so the price is $80,000.00 as before.')
  })
})
