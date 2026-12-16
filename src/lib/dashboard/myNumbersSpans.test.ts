import { describe, expect, it } from 'vitest'
import { buildPulseStats } from '../bids/estimatingPulse'
import { plainWordsFailures } from '../plainWords'
import type { TeamWeek } from '../people/utilization'
import { plainSentence } from '../valuesInPlace'
import { myNumberByKey, type MyNumber } from './myNumbers'
import { myNumberLine } from './myNumbersRead'
import { MY_NUMBERS_SPAN_WORDS, bidsSentReading, bidsSentStretches, crewInUseReading, doneAsPlannedReading, fieldContributionReading, milestonesMadeReading } from './myNumbersSpans'

const number = (key: string): MyNumber => myNumberByKey(key)!
const line = (key: string, reading: Parameters<typeof myNumberLine>[1]) => {
  const l = myNumberLine(number(key), reading)
  return { text: plainSentence(l.text), tone: l.tone }
}

describe('Bids sent', () => {
  // 2026-08-16 is a Sunday. Today is the Wednesday of that week: the card's four weeks run from Jul 26.
  const WEEK = '2026-08-16'
  const TODAY = '2026-08-19'
  const bid = (sent: string, value: number) => ({ bid_date_sent: sent, bid_value: value, outcome: null })
  const bids = [
    bid('2026-08-18', 40_000), // this week so far
    bid('2026-08-03', 60_000), // a full week of the four
    bid('2026-07-26', 20_000), // the first day of the four
    bid('2026-07-22', 10_000), // the Wednesday four weeks back: the last day of the earlier stretch
    bid('2026-07-23', 99_000), // the day after it: in neither stretch
    bid('2026-06-28', 5_000), // the first day of the earlier stretch
    bid('2026-06-27', 99_000), // before both
  ]

  it('now is the Bid Board’s card Last 4 weeks, by its own kernel', () => {
    const stats = buildPulseStats(bids, WEEK)
    expect(bidsSentStretches(bids, WEEK, TODAY).now).toEqual({ count: stats.last4Count, dollars: stats.last4Dollars })
    expect(bidsSentStretches(bids, WEEK, TODAY).now).toEqual({ count: 3, dollars: 120_000 })
  })

  it('before is the same stretch four weeks earlier, to the same day of the week', () => {
    expect(bidsSentStretches(bids, WEEK, TODAY).before).toEqual({ count: 2, dollars: 15_000 })
  })

  it('says the count, which way it moved, and the dollars sent', () => {
    const reading = bidsSentReading(bidsSentStretches(bids, WEEK, TODAY))
    expect(reading.value).toEqual({ kind: 'count', count: 3 })
    expect(line('bids-sent', reading)).toEqual({ text: 'up from 2 four weeks earlier · $120K sent', tone: 'good' })
  })

  it('reads down in red, and the same in grey', () => {
    const fewer = bidsSentReading({ now: { count: 1, dollars: 9_000 }, before: { count: 4, dollars: 80_000 } })
    expect(line('bids-sent', fewer)).toEqual({ text: 'down from 4 four weeks earlier · $9K sent', tone: 'bad' })
    const same = bidsSentReading({ now: { count: 0, dollars: 0 }, before: { count: 0, dollars: 0 } })
    expect(line('bids-sent', same)).toEqual({ text: 'the same as four weeks earlier · $0 sent', tone: 'flat' })
  })
})

describe('Crew in use', () => {
  const week = (start: string, worked: number, available: number, partial = false): TeamWeek => ({
    week: { start, end: start },
    partial,
    workedHours: worked,
    availableHours: available,
    pct: available > 0 ? Math.round((worked / available) * 100) : null,
    peopleOver: 0,
    peopleLight: 0,
    longDays: 0,
  })

  it('says last week’s percent against the week before, with Utilization’s own hours line', () => {
    const reading = crewInUseReading({ last: week('2026-11-01', 412, 480), before: week('2026-10-25', 360, 480) })
    expect(reading.value).toEqual({ kind: 'pct', pct: 86 })
    expect(line('crew-in-use', reading)).toEqual({ text: 'up from 75% the week before · 412 of 480 h', tone: 'good' })
  })

  it('says the hours alone when no week stands before', () => {
    expect(line('crew-in-use', crewInUseReading({ last: week('2026-11-01', 412, 480), before: null }))).toEqual({ text: '412 of 480 h', tone: 'flat' })
  })

  it('has no number for a week with no hours to work', () => {
    const reading = crewInUseReading({ last: week('2026-11-01', 0, 0), before: week('2026-10-25', 360, 480) })
    expect(reading).toEqual({ value: null, before: { kind: 'pct', pct: 75 }, fact: null })
    expect(crewInUseReading({ last: null, before: null })).toEqual({ value: null, before: null, fact: null })
  })
})

describe('Field contribution', () => {
  it('says the last four weeks’ average in the Bridge’s short form, against the four before', () => {
    const reading = fieldContributionReading({ recentUsd: 41_512, beforeUsd: 38_240, waitingHours: 0 })
    expect(reading.value).toEqual({ kind: 'usdShort', amount: 41_512 })
    expect(line('field-contribution', reading)).toEqual({ text: 'up from $38.2k the four pay weeks before', tone: 'good' })
  })

  it('reads down in red, and two averages that print alike as the same', () => {
    expect(line('field-contribution', fieldContributionReading({ recentUsd: 30_000, beforeUsd: 38_240, waitingHours: 0 })).tone).toBe('bad')
    expect(line('field-contribution', fieldContributionReading({ recentUsd: 41_512, beforeUsd: 41_540, waitingHours: 0 }))).toEqual({ text: 'the same as the four pay weeks before', tone: 'flat' })
  })

  it('while a closed week’s hours wait on approval: the average in grey, the hours that wait, and no direction', () => {
    const reading = fieldContributionReading({ recentUsd: 41_512, beforeUsd: 38_240, waitingHours: 212.4 })
    expect(reading.value).toEqual({ kind: 'usdShort', amount: 41_512 })
    expect(line('field-contribution', reading)).toEqual({ text: '212 hours wait on approval', tone: 'flat' })
    expect(MY_NUMBERS_SPAN_WORDS.waitOnApproval(1)).toBe('1 hour waits on approval')
  })

  it('has no number with no field hours to read', () => {
    expect(fieldContributionReading({ recentUsd: null, beforeUsd: null, waitingHours: 0 })).toEqual({ value: null, before: null, fact: null })
  })
})

describe('Milestones made and Done as planned', () => {
  it('Milestones made says the share met on time, against last quarter, with the count', () => {
    const reading = milestonesMadeReading({ hit: 7, of: 9 }, { hit: 5, of: 9 })
    expect(reading.value).toEqual({ kind: 'pct', pct: (7 / 9) * 100 })
    expect(line('milestones-made', reading)).toEqual({ text: 'up from 56% last quarter · 7 of 9', tone: 'good' })
  })

  it('Done as planned reads down in red', () => {
    expect(line('done-as-planned', doneAsPlannedReading({ done: 8, of: 11 }, { done: 10, of: 11 }))).toEqual({ text: 'down from 91% last quarter · 8 of 11', tone: 'bad' })
  })

  it('a quarter with nothing decided has no number, and one with no quarter before says its count alone', () => {
    expect(milestonesMadeReading({ hit: 0, of: 0 }, { hit: 1, of: 2 })).toEqual({ value: null, before: { kind: 'pct', pct: 50 }, fact: null })
    expect(line('done-as-planned', doneAsPlannedReading({ done: 3, of: 4 }, { done: 0, of: 0 }))).toEqual({ text: '3 of 4', tone: 'flat' })
  })
})

describe('the words', () => {
  it('are plain, each fact by itself', () => {
    const facts = [
      bidsSentReading({ now: { count: 3, dollars: 120_000 }, before: { count: 2, dollars: 15_000 } }).fact,
      milestonesMadeReading({ hit: 7, of: 9 }, { hit: 5, of: 9 }).fact,
      MY_NUMBERS_SPAN_WORDS.sent(0),
      MY_NUMBERS_SPAN_WORDS.waitOnApproval(212),
    ]
    for (const text of facts) expect(plainWordsFailures(text ?? ''), text ?? '').toEqual([])
  })
})
