// @vitest-environment jsdom
/**
 * A likely finish in the Schedule window's measures (punch list #505, PR 3): the range beside the Projected finish,
 * with what it read one fact a line and the days each adds. On the made-up fixture of `testState.ts`.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { Measures } from './GcScheduleMeasures'
import type { LikelyRange } from '../../lib/gc/schedule/likelyFinish'
import { likelyFinishFor } from '../../lib/gc/schedule/likelyFinishReads'
import { scheduleMeasures } from '../../lib/gc/schedule/schedule'
import { initialGcState } from '../../lib/gc/schedule/testState'
import type { GcState } from '../../lib/gc/types'

afterEach(cleanup)

const WEEKS = ['2026-08-24', '2026-08-31', '2026-09-07', '2026-09-14', '2026-09-21']
const base = initialGcState()
const made = (): GcState => ({
  ...base,
  today: '2026-09-25',
  projects: base.projects.map((p) =>
    p.id !== 'fairoaksd' || !p.schedule
      ? p
      : {
          ...p,
          waits: [],
          schedule: {
            ...p.schedule,
            moves: [],
            lookAhead: [false, true, true, false, true].map((done, i) => ({ weekOf: WEEKS[i] ?? '', lineId: 'fhvac-2', packageId: 'fhvac', done, markedOn: WEEKS[i] ?? '', verifiedOn: WEEKS[i] ?? '' })),
            activities: p.schedule.activities.map((a) => (a.lineId === 'fhvac-4' ? { ...a, start: '2026-11-30', finish: '2026-12-06' } : a)),
          },
        },
  ),
})
const job = (s: GcState) => s.projects.find((p) => p.id === 'fairoaksd')!
const card = () => document.querySelector('[data-tour="gc-likely-finish"]') as HTMLElement

describe('A likely finish, among the measures', () => {
  it('gives the range, the three facts with their days, the saying and what it read', () => {
    const s = made()
    const likely = likelyFinishFor(s, job(s), { said: { on: '2026-12-14', name: 'Ines Marlow' } }) as LikelyRange
    render(<Measures m={scheduleMeasures(s, job(s))} likely={likely} />)
    expect(document.body.textContent).toContain('A likely finish')
    expect(document.body.textContent).toContain('Dec 9 to Dec 11')
    expect(document.body.textContent).toContain('inside the contract')
    const text = card().textContent ?? ''
    expect(text).toContain("More likely Dec 9 to Dec 11, inside the contract's Dec 11.")
    expect(text).toContain("Cool Breeze Mechanical's weeks done as planned: 3 of 5.")
    expect(text).toContain('adds 1 to 3 days')
    expect(text).toContain('Nothing the work waits on is expected late.')
    expect(text).toContain('Weather: no days lost so far.')
    expect(text).toContain('Ines Marlow says Dec 14.')
    expect(text).toContain('It read 5 verified weeks of this job.')
    // One fact a line, the days in a column.
    expect(card().querySelectorAll('[data-value-lines] .vipLineLabel')).toHaveLength(4)
    expect(card().querySelector('[data-gc-likely-said]')?.textContent).toBe('Ines Marlow says Dec 14.')
  })

  it('a job too young says so and lists no facts', () => {
    const likely = likelyFinishFor(base, job(base))
    render(<Measures m={scheduleMeasures(base, job(base))} likely={likely} />)
    expect(document.body.textContent).toContain('Too early')
    expect(document.body.textContent).toContain('3 of 4 verified weeks')
    expect(card().textContent).toContain('Too early for a likely finish. It needs 4 verified weeks, and this job has 3.')
    expect(card().querySelector('[data-value-lines]')).toBeNull()
  })

  it('draws no such measure when none was read', () => {
    render(<Measures m={scheduleMeasures(base, job(base))} />)
    expect(document.body.textContent).not.toContain('A likely finish')
  })
})
