/**
 * A likely finish's reads (punch list #505, PR 3), on the made-up fixture of `testState.ts` (Fair Oaks D): what the
 * card and the Schedule window hand the kernel, so the two give one range.
 */
import { describe, expect, it } from 'vitest'
import type { FinishCall } from '../../jobMode/finishCall'
import { plainSentence } from '../../valuesInPlace'
import { stageHealth } from '../stageHealth'
import type { GcProject, GcState } from '../types'
import { likelyFinish, type LikelyRange } from './likelyFinish'
import { likelyFinishFor, likelyMeasure, likelyWatchWords, newestFinishWord } from './likelyFinishReads'
import { initialGcState } from './testState'
import type { LookAheadMark } from './types'

const ID = 'fairoaksd'
const ON_PLAN = '2026-09-25'
const WEEKS = ['2026-08-24', '2026-08-31', '2026-09-07', '2026-09-14', '2026-09-21']
const weeksOf = (lineId: string, done: boolean[]): LookAheadMark[] =>
  done.map((d, i) => ({ weekOf: WEEKS[i] ?? '', lineId, packageId: lineId.split('-')[0] ?? '', done: d, markedOn: WEEKS[i] ?? '', verifiedOn: WEEKS[i] ?? '' }))

/** Mechanical keeps 3 weeks of 5, with its test and balance drawn onto the critical path. */
function made(change: (p: GcProject) => GcProject = (p) => p): GcState {
  const s = initialGcState()
  return {
    ...s,
    today: ON_PLAN,
    projects: s.projects.map((p) =>
      p.id !== ID || !p.schedule
        ? p
        : change({
            ...p,
            waits: [],
            dailyLogs: [],
            schedule: {
              ...p.schedule,
              lookAhead: weeksOf('fhvac-2', [false, true, true, false, true]),
              moves: [],
              activities: p.schedule.activities.map((a) => (a.lineId === 'fhvac-4' ? { ...a, start: '2026-11-30', finish: '2026-12-06' } : a)),
            },
          }),
    ),
  }
}
const job = (s: GcState) => s.projects.find((p) => p.id === ID)!
const call = (userName: string | null, finishOn: string, createdAt: string): FinishCall => ({ userId: 'u', userName, finishOn, planWas: null, why: null, createdAt })

describe('My finish date, read for a GC project', () => {
  it('takes the newest saying across the jobs of its own-crew trades', () => {
    const byJob = new Map([
      ['job-a', [call('Ines Marlow', '2026-12-14', '2026-09-20T15:00:00Z'), call('Ines Marlow', '2026-12-10', '2026-09-01T15:00:00Z')]],
      ['job-b', [call('Otto Brandt', '2026-12-16', '2026-09-22T15:00:00Z')]],
      ['job-c', [call('Somebody Else', '2026-12-30', '2026-09-24T15:00:00Z')]],
    ])
    expect(newestFinishWord(['job-a', 'job-b'], byJob)).toEqual({ on: '2026-12-16', name: 'Otto Brandt' })
    expect(newestFinishWord(['job-a'], byJob)).toEqual({ on: '2026-12-14', name: 'Ines Marlow' })
  })

  it('reads nothing for a project with no linked job, or with nothing said', () => {
    expect(newestFinishWord([], new Map([['job-a', [call('Ines Marlow', '2026-12-14', '2026-09-20T15:00:00Z')]]]))).toBeNull()
    expect(newestFinishWord(['job-a'], new Map())).toBeNull()
  })

  it('names the crew when the saying carries no name', () => {
    expect(newestFinishWord(['job-a'], new Map([['job-a', [call(null, '2026-12-14', '2026-09-20T15:00:00Z')]]]))?.name).toBe('The crew')
  })
})

describe('one range for the card and the Schedule window', () => {
  it('lays the waits the card read over a project that carries none', () => {
    const s = made()
    const { waits: _waits, ...bare } = job(made((p) => ({ ...p, waits: [{ id: 'w1', kind: 'delivery', title: 'Rooftop units', who: 'Supplier', askedOn: null, expectedOn: '2026-12-03', lineIds: ['fhvac-4'] }] }) as GcProject))
    const waits = job(made((p) => ({ ...p, waits: [{ id: 'w1', kind: 'delivery', title: 'Rooftop units', who: 'Supplier', askedOn: null, expectedOn: '2026-12-03', lineIds: ['fhvac-4'] }] }) as GcProject)).waits ?? []
    const without = likelyFinishFor(s, bare as GcProject)
    const withWaits = likelyFinishFor(s, bare as GcProject, { waits })
    expect(without?.kind).toBe('range')
    expect(withWaits).toEqual(likelyFinish(s, { ...(bare as GcProject), waits }))
    expect((withWaits as LikelyRange).to > (without as LikelyRange).to).toBe(true)
  })

  it('leaves the daily log out for every reader until #495 opens it', () => {
    const s = made()
    const logged = { ...job(s), dailyLogs: [{ date: '2026-09-21', weather: 'rain', note: 'Rained out', stopped: ['fhvac'] }] } as unknown as GcProject
    expect(likelyFinishFor(s, logged)).toEqual(likelyFinishFor(s, job(s)))
  })

  it('hands the kernel the saying and the record', () => {
    const s = made()
    const l = likelyFinishFor(s, job(s), { said: { on: '2026-12-14', name: 'Ines Marlow' }, record: [] })
    expect(l?.kind === 'range' && plainSentence(l.said?.words ?? '')).toBe('Ines Marlow says Dec 14.')
  })
})

describe('the measure in the Schedule window', () => {
  it('says too early with its count', () => {
    const s = initialGcState()
    const l = likelyFinishFor(s, job(s))
    expect(l && likelyMeasure(l)).toEqual({ value: 'Too early', chip: '3 of 4 verified weeks', tone: 'grey' })
  })

  it('gives the range as its value and where it sits against the contract', () => {
    const l = likelyFinishFor(made(), job(made())) as LikelyRange
    expect(likelyMeasure(l)).toEqual({ value: 'Dec 9 to Dec 11', chip: 'inside the contract', tone: 'green' })
    expect(likelyMeasure({ ...l, to: '2026-12-14', contract: { on: '2026-12-11', against: 'reaches' } })).toEqual({ value: 'Dec 9 to Dec 14', chip: 'reaches past the contract', tone: 'amber' })
    expect(likelyMeasure({ ...l, from: '2026-12-14', to: '2026-12-14', contract: { on: '2026-12-11', against: 'past' } })).toEqual({ value: 'Dec 14', chip: 'past the contract', tone: 'amber' })
    expect(likelyMeasure({ ...l, contract: null })).toMatchObject({ chip: 'no contract day', tone: 'grey' })
  })
})

describe("the chip on the project's card", () => {
  const l = likelyFinishFor(made(), job(made())) as LikelyRange
  const reaches: LikelyRange = { ...l, watch: true, contract: { on: '2026-12-11', against: 'reaches' } }
  const past: LikelyRange = { ...l, watch: true, contract: { on: '2026-12-11', against: 'past' } }

  it('says why only for a range that reaches past the contract', () => {
    expect(likelyWatchWords(l)).toBeNull()
    expect(likelyWatchWords(null)).toBeNull()
    expect(likelyWatchWords(reaches)).toBe("Its record may put the finish past the contract's day.")
    expect(likelyWatchWords(past)).toBe("Its record puts the finish past the contract's day.")
  })

  /** The fixture on its plan with no inspection failed: On track. */
  const onTrack = (): GcState => {
    const s = made((p) => ({ ...p, schedule: p.schedule && { ...p.schedule, activities: p.schedule.activities.map((a) => (a.inspection ? { ...a, inspection: { ...a.inspection, failed: [] } } : a)) } }))
    const h = stageHealth(s, job(s))
    if (h?.verdict !== 'on track') throw new Error(`the fixture reads ${h?.verdict}: ${h?.why}`)
    return s
  }

  it('turns On track to Watch, and says the record is why', () => {
    const s = onTrack()
    expect(stageHealth(s, job(s), { likely: l })?.verdict).toBe('on track')
    const h = stageHealth(s, job(s), { likely: past })
    expect(h?.verdict).toBe('watch')
    expect(h?.why).toMatch(/^On the plan: \d+% done\. Its record puts the finish past the contract's day\.$/)
  })

  it('leaves a job that is already Watch or Behind with its own reason', () => {
    const s = initialGcState()
    const before = stageHealth(s, job(s))
    expect(stageHealth(s, job(s), { likely: past })).toEqual(before)
  })
})
