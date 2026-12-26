import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { plainSentence } from '../valuesInPlace'
import { TRUCK_GOAL_DEFAULT, TRUCK_PEOPLE_DEFAULT, TRUCK_WEEKLY_USD_DEFAULT, buildTruckLadder, parseTruckSetting, type TruckLadderInput } from './truckLadder'

/** Every figure here is made up: two people to a truck, $10k of work sold a week to keep one busy. */
const at = (over: Partial<TruckLadderInput> = {}) => buildTruckLadder({ soldPerWeekUsd: 43_000, fieldPeople: 8, peoplePerTruck: 2, weeklyUsdPerTruck: 10_000, unpricedJobs: 0, weeks: 8, ...over })

describe('the truck ladder (punch list #442, a spike)', () => {
  it('ships round placeholders, never a real figure', () => {
    expect([TRUCK_PEOPLE_DEFAULT, TRUCK_WEEKLY_USD_DEFAULT, TRUCK_GOAL_DEFAULT]).toEqual([2, 10_000, 10])
  })

  it('reads the trucks the work fills, the trucks the company runs, and the next step', () => {
    const l = at()
    expect(l.filled).toBe(4)
    expect(l.runs).toBe(4)
    expect(l.state).toBe('level')
    expect(l.next).toEqual({ trucks: 5, usd: 50_000, people: 10 })
    expect(l.toGoUsd).toBe(7_000)
    expect(plainSentence(l.line)).toBe('Work sold fills 4 trucks. Truck 5 at $50k a week, $7k to go.')
    expect(l.move).toBeNull()
  })

  it('turns close within one tenth of the next step', () => {
    expect(at({ soldPerWeekUsd: 44_900 }).state).toBe('level')
    expect(at({ soldPerWeekUsd: 45_000 }).state).toBe('close')
    expect(plainSentence(at({ soldPerWeekUsd: 46_500 }).line)).toBe('Work sold fills 4 trucks. Truck 5 at $50k a week, $3.5k to go.')
  })

  it('is ready when the work sold has stayed over the next step, and only then offers the move', () => {
    const l = at({ soldPerWeekUsd: 52_000 })
    expect(l.state).toBe('ready')
    expect(l.filled).toBe(5)
    expect(plainSentence(l.line)).toBe('Work sold fills 5 trucks. You run 4. Truck 5 is covered.')
    expect(l.move).toEqual({ title: 'Hire for truck 5', why: 'Sold $52k a week for 8 weeks. That fills a fifth truck: 2 people.' })
    for (const state of ['short', 'level', 'close'] as const) {
      const sold = state === 'short' ? 30_000 : state === 'level' ? 43_000 : 46_000
      expect(at({ soldPerWeekUsd: sold }).move).toBeNull()
    }
  })

  it('signals the other way when the work sold fills fewer trucks than the company runs', () => {
    const l = at({ soldPerWeekUsd: 31_000 })
    expect(l.state).toBe('short')
    expect(l.filled).toBe(3)
    expect(l.next).toEqual({ trucks: 4, usd: 40_000, people: 8 })
    expect(plainSentence(l.line)).toBe('Work sold fills 3 trucks. You run 4. Truck 4 needs $40k a week, $9k short.')
  })

  it('marks the line with ≈ while any job has no price, since those count as zero', () => {
    expect(at({ unpricedJobs: 3 }).approx).toBe(true)
    expect(plainSentence(at({ unpricedJobs: 3 }).line).startsWith('≈ Work sold fills 4 trucks.')).toBe(true)
    expect(at().approx).toBe(false)
  })

  it('draws the ladder from now to the goal: now, next, one more, then every second step, the goal always', () => {
    const rows = at().rows
    expect(rows.map((r) => r.trucks)).toEqual([4, 5, 6, 8, 10])
    expect(rows.map((r) => r.usd)).toEqual([40_000, 50_000, 60_000, 80_000, 100_000])
    expect(rows.map((r) => r.people)).toEqual([8, 10, 12, 16, 20])
    expect(rows.map((r) => r.mark)).toEqual(['now', 'next', null, null, 'goal'])
    // The bar: the step the company stands on is full, the next is how far the work sold reaches, the rest are empty.
    expect(rows[0]?.fill).toBe(1)
    expect(rows[1]?.fill).toBeCloseTo(0.86, 2)
    expect(rows.slice(2).every((r) => r.fill === 0)).toBe(true)
    expect(rows[1]?.hire).toBe(2)
    expect(rows[4]?.hire).toBe(12)
    expect(at().foot).toBe('Sold $43k a week over the last 8 weeks.')
  })

  it('holds for a company with one truck, and for one already at the goal', () => {
    expect(at({ fieldPeople: 2, soldPerWeekUsd: 12_000 }).rows.map((r) => r.trucks)).toEqual([1, 2, 3, 5, 7, 9, 10])
    const top = at({ fieldPeople: 20, soldPerWeekUsd: 104_000 })
    expect(top.rows.map((r) => r.trucks)).toEqual([10, 11])
    // One step past the goal is still a step: $6k from truck 11, within a tenth of it.
    expect(top.state).toBe('close')
  })

  it('reads nothing where there is nothing to read', () => {
    const none = at({ soldPerWeekUsd: null })
    expect(none.state).toBe('unread')
    expect(none.line).toBe('')
    expect(none.rows).toEqual([])
    expect(at({ weeklyUsdPerTruck: 0 }).state).toBe('unread')
    expect(at({ peoplePerTruck: 0 }).state).toBe('unread')
  })

  it('takes the two typed settings, and falls back to the placeholder on words that are not a number', () => {
    expect(parseTruckSetting('3', TRUCK_PEOPLE_DEFAULT, 20)).toBe(3)
    expect(parseTruckSetting(' $12,500 ', TRUCK_WEEKLY_USD_DEFAULT, 1_000_000)).toBe(12_500)
    expect(parseTruckSetting('', TRUCK_PEOPLE_DEFAULT, 20)).toBe(2)
    expect(parseTruckSetting('none', TRUCK_PEOPLE_DEFAULT, 20)).toBe(2)
    expect(parseTruckSetting('0', TRUCK_PEOPLE_DEFAULT, 20)).toBe(2)
    expect(parseTruckSetting('99', TRUCK_PEOPLE_DEFAULT, 20)).toBe(2)
  })

  it('is plain', () => {
    for (const l of [at(), at({ soldPerWeekUsd: 52_000 }), at({ soldPerWeekUsd: 31_000 }), at({ soldPerWeekUsd: 46_000 })]) {
      expect(plainWordsFailures(plainSentence(l.line))).toEqual([])
      if (l.move) expect(plainWordsFailures(l.move.why)).toEqual([])
      expect(plainWordsFailures(l.foot)).toEqual([])
    }
  })
})
