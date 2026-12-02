import { describe, expect, it } from 'vitest'
import {
  NOTHING_SET_ASIDE,
  hoursSetAside,
  parsePayCountingStart,
  payCountingStartChange,
  payCountingStartChangeWords,
  payCountingStartCheck,
  payCountingStartDayWords,
  payDayCounts,
  payWeekCounts,
  setAsideWeeksWords,
  setAsideWords,
} from './payCountingStart'

const wage = (name: string) => ({ Dana: 18, Marco: 20 })[name] ?? null
// Dana: two weeks in February on no report, one March week on a report, one April day on no report.
const dayHours = [
  { personName: 'Dana', workDate: '2026-02-02', hours: 8 },
  { personName: 'Dana', workDate: '2026-02-03', hours: 8 },
  { personName: 'Dana', workDate: '2026-02-10', hours: 6 },
  { personName: 'Dana', workDate: '2026-03-24', hours: 8 },
  { personName: 'Dana', workDate: '2026-04-02', hours: 5 },
  { personName: 'Marco', workDate: '2026-03-03', hours: 10 },
  { personName: 'Pat', workDate: '2026-03-04', hours: 4 },
  { personName: 'Marco', workDate: '2026-03-05', hours: 0 },
]
const payStubs = [{ person_name: 'Dana', period_start: '2026-03-22', period_end: '2026-03-28' }]

describe('parsePayCountingStart', () => {
  it('reads a real day and nothing else', () => {
    expect(parsePayCountingStart('2026-04-01')).toBe('2026-04-01')
    expect(parsePayCountingStart(' 2026-04-01 ')).toBe('2026-04-01')
    expect(parsePayCountingStart('')).toBeNull()
    expect(parsePayCountingStart(null)).toBeNull()
    expect(parsePayCountingStart('04/01/2026')).toBeNull()
    expect(parsePayCountingStart('2026-02-30')).toBeNull()
  })
})

describe('what counts', () => {
  it('counts everything with no day', () => {
    expect(payDayCounts('2020-01-01', null)).toBe(true)
    expect(payWeekCounts('2020-01-04', null)).toBe(true)
  })
  it('counts a day on or after the start, and a week that reaches it', () => {
    expect(payDayCounts('2026-03-31', '2026-04-01')).toBe(false)
    expect(payDayCounts('2026-04-01', '2026-04-01')).toBe(true)
    // The week of Mar 29 – Apr 4 straddles the day: it counts, for its April days.
    expect(payWeekCounts('2026-04-04', '2026-04-01')).toBe(true)
    expect(payWeekCounts('2026-03-28', '2026-04-01')).toBe(false)
  })
})

describe('payCountingStartCheck', () => {
  it('takes an empty day, a past day and today, and refuses the rest in words', () => {
    expect(payCountingStartCheck('', '2026-12-01')).toBeNull()
    expect(payCountingStartCheck('2026-04-01', '2026-12-01')).toBeNull()
    expect(payCountingStartCheck('2026-12-01', '2026-12-01')).toBeNull()
    expect(payCountingStartCheck('2026-12-02', '2026-12-01')).toBe('The start day cannot be after today.')
    expect(payCountingStartCheck('soon', '2026-12-01')).toBe('That is not a day.')
  })
})

describe('hoursSetAside', () => {
  it('sets nothing aside with no day', () => {
    expect(hoursSetAside({ dayHours, payStubs, start: null, wageForPerson: wage })).toEqual(NOTHING_SET_ASIDE)
  })
  it('counts the hours before the day that sit on no report, by person-week', () => {
    // Dana Feb 1 week 16 h, Feb 8 week 6 h; Marco 10 h; Pat 4 h with no wage. Dana's March day is on a report.
    expect(hoursSetAside({ dayHours, payStubs, start: '2026-04-01', wageForPerson: wage })).toEqual({ people: 3, weeks: 4, hours: 36, dollars: 596, unpriced: true })
  })
  it('never sets aside a day a report covers, or a day on or after the start', () => {
    const r = hoursSetAside({ dayHours, payStubs, start: '2026-04-03', wageForPerson: wage })
    // Now Dana's Apr 2 day is before the start too: 5 more hours, one more week.
    expect(r.hours).toBe(41)
    expect(r.weeks).toBe(5)
  })
  it('narrows to the days on or after another day', () => {
    expect(hoursSetAside({ dayHours, payStubs, start: '2026-04-01', from: '2026-03-01', wageForPerson: wage })).toEqual({ people: 2, weeks: 2, hours: 14, dollars: 200, unpriced: true })
  })
})

describe('setAsideWords', () => {
  it('says who and how much is before the day, or nothing', () => {
    expect(setAsideWords({ people: 3, weeks: 11, hours: 402.6, dollars: 0, unpriced: false }, '2026-04-01')).toBe('Before Apr 1, 2026: 3 people, 11 weeks, 402.6 h. Not counted.')
    expect(setAsideWords({ people: 1, weeks: 1, hours: 8, dollars: 0, unpriced: false }, '2026-04-01')).toBe('Before Apr 1, 2026: 1 person, 1 week, 8 h. Not counted.')
    expect(setAsideWords(NOTHING_SET_ASIDE, '2026-04-01')).toBeNull()
    expect(setAsideWords({ people: 3, weeks: 11, hours: 402.6, dollars: 0, unpriced: false }, null)).toBeNull()
  })
})

describe('setAsideWeeksWords', () => {
  it('speaks for one person, with no head count', () => {
    expect(setAsideWeeksWords({ people: 1, weeks: 7, hours: 281.21, dollars: 0, unpriced: false }, '2026-04-01')).toBe('Before Apr 1, 2026: 7 weeks, 281.21 h. Not counted.')
    expect(setAsideWeeksWords(NOTHING_SET_ASIDE, '2026-04-01')).toBeNull()
  })
})

describe('a change of the day', () => {
  const base = { dayHours, payStubs, wageForPerson: wage }
  it('brings hours back when the day moves earlier', () => {
    const c = payCountingStartChange({ ...base, now: '2026-04-01', to: '2026-03-01' })
    expect(c.direction).toBe('back')
    expect(c.moved).toEqual({ people: 2, weeks: 2, hours: 14, dollars: 200, unpriced: true })
    expect(payCountingStartChangeWords('2026-03-01', c)).toBe('Moving the start to Mar 1, 2026 brings back 2 people, 2 weeks and about $200.00 of hours with no report. Some of those hours have no wage on file, so the amount is short.')
  })
  it('sets hours aside when the day moves later, and when one is set for the first time', () => {
    const later = payCountingStartChange({ ...base, now: '2026-03-01', to: '2026-04-01' })
    expect(later.direction).toBe('aside')
    expect(later.moved.hours).toBe(14)
    const first = payCountingStartChange({ ...base, now: null, to: '2026-04-01' })
    expect(first.direction).toBe('aside')
    expect(first.moved).toEqual({ people: 3, weeks: 4, hours: 36, dollars: 596, unpriced: true })
  })
  it('brings everything back when the day is cleared', () => {
    const c = payCountingStartChange({ ...base, now: '2026-04-01', to: null })
    expect(c.direction).toBe('back')
    expect(c.moved.hours).toBe(36)
    expect(payCountingStartChangeWords(null, c)).toMatch(/^With no start day, every hour on file is counted\. That brings back 3 people, 4 weeks and about \$596\.00/)
  })
  it('says so when nothing moves', () => {
    const same = payCountingStartChange({ ...base, now: '2026-04-01', to: '2026-04-01' })
    expect(same.direction).toBe('none')
    const empty = payCountingStartChange({ ...base, now: '2026-06-01', to: '2026-07-01' })
    expect(empty.direction).toBe('none')
    expect(payCountingStartChangeWords('2026-07-01', empty)).toBe('Moving the start to Jul 1, 2026 changes nothing. No hours on file fall between the two days.')
  })
  it('says hours when no one in the change has a wage', () => {
    const c = payCountingStartChange({ dayHours: [{ personName: 'Pat', workDate: '2026-03-04', hours: 4 }], payStubs: [], wageForPerson: () => null, now: null, to: '2026-04-01' })
    expect(payCountingStartChangeWords('2026-04-01', c)).toBe('Moving the start to Apr 1, 2026 sets aside 1 person, 1 week and 4 h of hours with no report.')
  })
})

describe('payCountingStartDayWords', () => {
  it('reads a day as a person writes it', () => {
    expect(payCountingStartDayWords('2026-04-01')).toBe('Apr 1, 2026')
  })
})
