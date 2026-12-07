import { describe, expect, it } from 'vitest'
import { MONTH_CELL_KINDS, monthCellKindColor, monthCellLines, monthCellWordsJoined, monthDayCountWords, type MonthCellCounts } from './calendarMonthCellWords'

const none: MonthCellCounts = { bids: 0, stages: 0, callbacks: 0, followups: 0, timeOff: '', noShow: false, planned: 0, workday: false, recorded: false }

describe('monthCellLines', () => {
  it('has no line for a day that holds nothing', () => {
    expect(monthCellLines(none)).toEqual([])
    expect(monthCellWordsJoined(monthCellLines(none))).toBe('')
  })

  it('says a count in words, one for one and many for more', () => {
    expect(monthCellLines({ ...none, bids: 1 }).map((l) => l.words)).toEqual(['1 bid due'])
    expect(monthCellLines({ ...none, bids: 3, stages: 1, callbacks: 2, followups: 1 }).map((l) => l.words)).toEqual([
      '3 bids due',
      '1 stage',
      '2 callbacks',
      '1 follow-up',
    ])
  })

  it('says a kind a day holds once with no number', () => {
    const lines = monthCellLines({ ...none, timeOff: 'PTO', noShow: true, workday: true, recorded: true, planned: 2 })
    expect(lines.map((l) => l.words)).toEqual(['time off', 'no-show', '2 planned', 'workday', 'recorded'])
    expect(lines.map((l) => l.count)).toEqual([1, 1, 2, 1, 1])
  })

  it('reads in the table’s order whatever the day holds', () => {
    const lines = monthCellLines({ bids: 2, stages: 1, callbacks: 1, followups: 1, timeOff: 'PTO', noShow: true, planned: 1, workday: true, recorded: true })
    expect(lines.map((l) => l.kind)).toEqual(MONTH_CELL_KINDS.map((k) => k.kind))
    expect(monthCellWordsJoined(lines)).toBe('2 bids due, 1 stage, 1 callback, 1 follow-up, time off, no-show, 1 planned, workday, recorded')
  })

  it('leaves out a count that is not a whole thing', () => {
    expect(monthCellLines({ ...none, bids: Number.NaN, stages: -1, planned: 0, timeOff: '  ' })).toEqual([])
  })

  it('colours every line with theme tokens, never a raw colour', () => {
    for (const k of MONTH_CELL_KINDS) {
      expect(k.background).toMatch(/^var\(--[a-z0-9-]+\)$/)
      expect(k.color).toMatch(/^var\(--[a-z0-9-]+\)$/)
    }
  })

  it('lists a row for what is due and for time off, and leaves the person’s own day to the day window', () => {
    const lines = monthCellLines({ bids: 1, stages: 1, callbacks: 1, followups: 1, timeOff: 'PTO', noShow: true, planned: 1, workday: true, recorded: true })
    expect(lines.filter((l) => l.listed).map((l) => l.kind)).toEqual(['bid', 'stage', 'callback', 'followup', 'timeOff'])
    expect(lines.filter((l) => !l.listed).map((l) => l.kind)).toEqual(['noShow', 'planned', 'workday', 'recorded'])
  })

  it('gives a row its kind’s colour', () => {
    expect(monthCellKindColor('bid')).toBe('var(--text-amber-800)')
    expect(monthCellKindColor('stage')).toBe('var(--text-blue-700)')
  })
})

describe('monthDayCountWords', () => {
  it('counts the day’s rows in words', () => {
    expect(monthDayCountWords(0)).toBe('')
    expect(monthDayCountWords(1)).toBe('1 thing')
    expect(monthDayCountWords(6)).toBe('6 things')
  })
})
