import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import {
  MONTH_LINE_COUNT_WORDS,
  isOpeningView,
  lastMonthRow,
  monthLine,
  monthLineWords,
  monthName,
  monthOfDay,
  monthYearWords,
  monthsBefore,
  movedCell,
  ourMovedWords,
  parseMonthPlaces,
  parseScoreMonths,
  placesMoved,
  showsMoved,
  sparkName,
  sparkPoints,
  tabPill,
  tabPillName,
  type ScoreMonth,
} from './scoreboardMonths'

// Every place and count here is made up.
const TODAY = '2026-12-07'
const row = (month: string, place: number | null, plumbers = 212): ScoreMonth => ({ month, asOf: `${month.slice(0, 8)}20`, place, plumbers })

describe('the rows of scoreboard_months as the page holds them', () => {
  it('reads the shape, the oldest first, and leaves out what is not a row', () => {
    const rows = parseScoreMonths([
      { month: '2026-12-01', as_of: '2026-12-07', place: 14, plumbers: 212 },
      { month: '2026-10-01', as_of: '2026-10-31', place: null, plumbers: 198 },
      { month: '2026-11-01', as_of: '2026-11-30T00:00:00', place: 17, plumbers: 205 },
      { month: '2026-11-15', as_of: '2026-11-15', place: 3, plumbers: 1 },
      { month: 7, place: 3 },
      { month: '2026-09-01', place: 0, plumbers: 'many' },
      null,
      'x',
    ])
    expect(rows).toEqual([
      { month: '2026-09-01', asOf: '2026-09-01', place: null, plumbers: 0 },
      { month: '2026-10-01', asOf: '2026-10-31', place: null, plumbers: 198 },
      { month: '2026-11-01', asOf: '2026-11-30', place: 17, plumbers: 205 },
      { month: '2026-12-01', asOf: '2026-12-07', place: 14, plumbers: 212 },
    ])
    for (const raw of [null, undefined, 'x', {}, 4]) expect(parseScoreMonths(raw)).toEqual([])
  })

  it('reads a month’s places by key, and nothing from anything else', () => {
    expect(parseMonthPlaces({ '::ours': 14, marlowmechanical: 1, bad: 0, worse: 'x', half: 2.5 })).toEqual({ '::ours': 14, marlowmechanical: 1 })
    for (const raw of [null, undefined, [], 'x', 3]) expect(parseMonthPlaces(raw)).toEqual({})
  })
})

describe('months', () => {
  it('steps back over a year’s edge', () => {
    expect(monthOfDay('2026-12-07')).toBe('2026-12-01')
    expect(monthsBefore('2026-12-01', 1)).toBe('2026-11-01')
    expect(monthsBefore('2027-01-01', 1)).toBe('2026-12-01')
    expect(monthsBefore('2027-02-01', 11)).toBe('2026-03-01')
    expect(monthsBefore('2026-12-01', 0)).toBe('2026-12-01')
    expect(monthsBefore('2026-03-01', 27)).toBe('2023-12-01')
    expect(monthName('2026-11-01')).toBe('November')
    expect(monthYearWords('2027-01-01')).toBe('January 2027')
  })
})

describe('the line of twelve months', () => {
  const rows = [row('2026-08-01', 22), row('2026-09-01', 21), row('2026-10-01', null), row('2026-11-01', 17), row('2026-12-01', 14), row('2025-11-01', 40)]

  it('ends with today’s month, with a gap for a month not kept or not placed', () => {
    const line = monthLine(rows, TODAY)
    expect(line).toHaveLength(12)
    expect(line[0]).toEqual({ month: '2026-01-01', place: null })
    expect(line.slice(7)).toEqual([
      { month: '2026-08-01', place: 22 },
      { month: '2026-09-01', place: 21 },
      { month: '2026-10-01', place: null },
      { month: '2026-11-01', place: 17 },
      { month: '2026-12-01', place: 14 },
    ])
  })

  it('draws up as better, and no line from one month alone', () => {
    const spark = sparkPoints(monthLine(rows, TODAY), 110, 34)
    expect(spark?.points).toBe('70,30 80,26.8 100,13.8 110,4')
    expect(spark?.last).toEqual({ x: 110, y: 4 })
    expect(sparkPoints(monthLine([row('2026-12-01', 14)], TODAY), 110, 34)).toBeNull()
    expect(sparkPoints(monthLine([], TODAY), 110, 34)).toBeNull()
    // Two months at one place draw a flat line, not a division by nothing.
    expect(sparkPoints(monthLine([row('2026-11-01', 9), row('2026-12-01', 9)], TODAY), 110, 34)?.points).toBe('100,4 110,4')
    expect(sparkName(monthLine(rows, TODAY))).toBe('Our place by month: August #22, September #21, November #17, December #14')
    expect(sparkName(monthLine([], TODAY))).toBe('Our place by month')
  })

  it('says where the line starts, or why there is none', () => {
    expect(plainSentence(monthLineWords(monthLine(rows, TODAY), rows))).toBe('#22 in August 2026. Up is better.')
    const one = [row('2026-12-01', 14)]
    expect(plainSentence(monthLineWords(monthLine(one, TODAY), one))).toBe('#14 in December 2026. The line draws from the second month on record.')
    const unplaced = [row('2026-12-01', null)]
    expect(monthLineWords(monthLine(unplaced, TODAY), unplaced)).toBe('No month on record names us yet. A month is kept each morning the permits are read.')
    expect(monthLineWords(monthLine([], TODAY), [])).toBe('No month is on record yet. The first is kept the next morning the permits are read.')
    expect(MONTH_LINE_COUNT_WORDS).toBe('By every plumbing permit, twelve months, all five cities.')
  })
})

describe('places moved since last month', () => {
  const rows = [row('2026-11-01', 17), row('2026-12-01', 14)]

  it('is the place then less the place now, so up is above nothing', () => {
    expect(placesMoved(14, 17)).toBe(3)
    expect(placesMoved(17, 14)).toBe(-3)
    expect(placesMoved(5, 5)).toBe(0)
    expect(placesMoved(null, 5)).toBeNull()
    expect(placesMoved(5, undefined)).toBeNull()
    expect(lastMonthRow(rows, TODAY)?.place).toBe(17)
    expect(lastMonthRow(rows, '2027-02-03')).toBeNull()
  })

  it('says it under our place, on the opening count alone', () => {
    const say = (nowPlace: number | null, opening = true, held = rows) => {
      const words = ourMovedWords({ nowPlace, rows: held, todayYmd: TODAY, opening })
      return words == null ? null : plainSentence(words)
    }
    expect(say(14)).toBe('Up 3 places since November.')
    expect(say(16)).toBe('Up 1 place since November.')
    expect(say(19)).toBe('Down 2 places since November.')
    expect(say(17)).toBe('The same place as November.')
    expect(say(14, true, [row('2026-12-01', 14)])).toBe('No place of ours is on record for November.')
    expect(say(14, true, [row('2026-11-01', null)])).toBe('No place of ours is on record for November.')
    expect(say(14, false)).toBeNull()
    expect(say(null)).toBeNull()
  })

  it('draws a row’s cell as an arrow and a count, or a dot', () => {
    expect(movedCell(2)).toEqual({ words: '▲ 2', tone: 'up', name: 'Up 2' })
    expect(movedCell(-1)).toEqual({ words: '▼ 1', tone: 'down', name: 'Down 1' })
    expect(movedCell(0)).toEqual({ words: '·', tone: 'none', name: 'No change' })
    expect(movedCell(null)).toEqual({ words: '·', tone: 'none', name: 'Not on last month’s list' })
  })

  it('draws the column only on the opening count, with a last month on record', () => {
    expect(isOpeningView('permits', 'year', null)).toBe(true)
    expect(isOpeningView('jobs', 'year', null)).toBe(false)
    expect(isOpeningView('permits', 'ninety', null)).toBe(false)
    expect(isOpeningView('permits', 'year', 'Austin')).toBe(false)
    expect(showsMoved(true, { a: 1 })).toBe(true)
    expect(showsMoved(true, {})).toBe(false)
    expect(showsMoved(false, { a: 1 })).toBe(false)
  })
})

describe('the value on the Scoreboard’s tab', () => {
  it('keeps the current place and name, then dates the same reading in the next month', () => {
    const reading = row('2026-11-01', 1203)
    const current = tabPill(reading, '2026-11-30')!
    expect(current.text).toBe('#1,203')
    expect(tabPillName('The Scoreboard', current)).toBe('The Scoreboard, our place #1,203')
    const previous = tabPill(reading, TODAY)!
    expect(previous.text).toBe('Nov #1,203')
    expect(tabPillName('The Scoreboard', previous)).toBe('The Scoreboard, our place in November 2026 was #1,203')
    expect(tabPill(reading, '2027-01-01')).toBeNull()
  })

  it('names December of the previous year in January', () => {
    const pill = tabPill(row('2026-12-01', 9), '2027-01-01')!
    expect(pill.text).toBe('Dec #9')
    expect(tabPillName('The Scoreboard', pill)).toBe('The Scoreboard, our place in December 2026 was #9')
  })

  it('hides missing places and readings outside the two allowed months', () => {
    expect(tabPill(row('2026-10-01', 14), TODAY)).toBeNull()
    expect(tabPill(row('2027-01-01', 14), TODAY)).toBeNull()
    expect(tabPill(row('2026-12-01', null), TODAY)).toBeNull()
    expect(tabPill(row('2026-11-01', null), TODAY)).toBeNull()
    expect(tabPill(null, TODAY)).toBeNull()
    expect(tabPill(undefined, TODAY)).toBeNull()
  })
})
