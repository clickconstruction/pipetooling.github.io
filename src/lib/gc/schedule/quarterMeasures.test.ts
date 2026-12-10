import { describe, expect, it } from 'vitest'
import { doneAsPlannedIn, milestonesMadeIn, quarterBefore, quarterOf } from './quarterMeasures'
import { lookAheadReliability, milestoneHitRate, milestoneRows } from './schedule'
import { initialGcState } from './testState'

describe('quarterOf', () => {
  it('finds the calendar quarter a day falls in', () => {
    expect(quarterOf('2026-10-02')).toEqual({ start: '2026-10-01', end: '2026-12-31' })
    expect(quarterOf('2026-03-31')).toEqual({ start: '2026-01-01', end: '2026-03-31' })
    expect(quarterOf('2026-06-15')).toEqual({ start: '2026-04-01', end: '2026-06-30' })
    expect(quarterOf('2026-09-01')).toEqual({ start: '2026-07-01', end: '2026-09-30' })
  })

  it('steps back a quarter, over the new year too', () => {
    expect(quarterBefore(quarterOf('2026-10-02'))).toEqual({ start: '2026-07-01', end: '2026-09-30' })
    expect(quarterBefore(quarterOf('2026-02-10'))).toEqual({ start: '2025-10-01', end: '2025-12-31' })
  })
})

describe('the schedule’s measures over a quarter', () => {
  // The made-up board reads on 2026-10-02: the fourth quarter is two days old, and the work so far fell in the third.
  const state = initialGcState()
  const fourth = quarterOf(state.today)
  const third = quarterBefore(fourth)

  it('counts a milestone in the quarter it is due, once it is decided', () => {
    // Slab poured (due Aug 28, met) and Dry-in (due Sep 25, late) are the third quarter's. Rough-in is still due.
    expect(milestonesMadeIn(state, state.projects, third)).toEqual({ hit: 1, of: 2 })
    expect(milestonesMadeIn(state, state.projects, fourth)).toEqual({ hit: 0, of: 0 })
  })

  it('agrees with the Schedule tab when one quarter holds every decided milestone', () => {
    const whole = state.projects.reduce(
      (sum, p) => {
        const r = milestoneHitRate(milestoneRows(state, p))
        return { hit: sum.hit + r.hit, of: sum.of + r.of }
      },
      { hit: 0, of: 0 },
    )
    expect(milestonesMadeIn(state, state.projects, third)).toEqual(whole)
  })

  it('counts a verified mark in the quarter its week falls in', () => {
    const whole = state.projects.reduce(
      (sum, p) => {
        const r = lookAheadReliability(state, p)
        return { done: sum.done + r.done, of: sum.of + r.of }
      },
      { done: 0, of: 0 },
    )
    // Every marked week (Sep 14, 21 and 28) is in the third quarter, and inside the Schedule tab's last weeks.
    expect(doneAsPlannedIn(state, state.projects, third)).toEqual(whole)
    expect(doneAsPlannedIn(state, state.projects, fourth)).toEqual({ done: 0, of: 0 })
  })

  it('leaves out a week still ahead', () => {
    const earlier = { ...state, today: '2026-09-22' }
    const counted = doneAsPlannedIn(earlier, earlier.projects, third)
    expect(counted.of).toBeLessThan(doneAsPlannedIn(state, state.projects, third).of)
  })

  it('reads nothing from a project with no schedule', () => {
    const bare = state.projects.map((p) => ({ ...p, schedule: undefined }))
    expect(milestonesMadeIn(state, bare, third)).toEqual({ hit: 0, of: 0 })
    expect(doneAsPlannedIn(state, bare, third)).toEqual({ done: 0, of: 0 })
  })
})
