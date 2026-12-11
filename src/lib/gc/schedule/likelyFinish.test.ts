/**
 * A likely finish (punch list #505, PR 1), on made-up schedules: the fixture of `testState.ts` (Fair Oaks D), with
 * its look-ahead marks, waits, daily logs and moves swapped for the ones each test needs.
 */
import { describe, expect, it } from 'vitest'
import { plainSentence } from '../../valuesInPlace'
import { readFileSync } from 'node:fs'
import type { LikelyFinishMore, LikelyRange } from './likelyFinish'
import { LIKELY_FINISH_WEEKS, LIKELY_TRADE_WEEKS, likelyFinish, tradeRecordFromRows, tradeWeeks, verifiedWeeks } from './likelyFinish'
import { daysBetween } from './schedule'
import { initialGcState } from './testState'
import type { LookAheadMark, ScheduleMove } from './types'
import type { GcProject, GcState } from '../types'

const ID = 'fairoaksd'

/** A Friday the fixture's work is on its plan: the Projected finish is the plan's Dec 8, and the contract says Dec 11. */
const ON_PLAN = '2026-09-25'

const WEEKS = ['2026-08-24', '2026-08-31', '2026-09-07', '2026-09-14', '2026-09-21']

const job = (s: GcState) => s.projects.find((p) => p.id === ID)!

/** A verified mark on a trade's line: the package is the line's first word. */
const mark = (weekOf: string, lineId: string, done: boolean): LookAheadMark => ({ weekOf, lineId, packageId: lineId.split('-')[0] ?? '', done, markedOn: weekOf, verifiedOn: weekOf })

/** A trade's weeks, oldest first, as marks on one of its lines. */
const weeksOf = (lineId: string, done: boolean[]): LookAheadMark[] => done.map((d, i) => mark(WEEKS[i] ?? '', lineId, d))

/** The fixture on `today` with these marks, no waits, no log and no moves, then whatever the test changes. */
function made(marks: LookAheadMark[], change: (p: GcProject) => GcProject = (p) => p, today = ON_PLAN): GcState {
  const s = initialGcState()
  return {
    ...s,
    today,
    projects: s.projects.map((p) => (p.id !== ID || !p.schedule ? p : change({ ...p, waits: [], dailyLogs: [], schedule: { ...p.schedule, lookAhead: marks, moves: [] } }))),
  }
}

const read = (s: GcState, more?: LikelyFinishMore) => likelyFinish(s, job(s), more)

function range(s: GcState, more?: LikelyFinishMore): LikelyRange {
  const l = read(s, more)
  if (!l || l.kind !== 'range') throw new Error('not a range')
  return l
}

const factOf = (l: LikelyRange, key: string) => l.facts.find((f) => f.key === key)!

const plain = (l: LikelyRange) => ({ drawn: plainSentence(l.words.drawn), likely: plainSentence(l.words.likely), read: plainSentence(l.words.read) })

/** Mechanical keeps 3 weeks of 5, electrical 2 of 3 and our own crew 4 of 4. */
const MIXED = [...weeksOf('fhvac-2', [false, true, true, false, true]), ...weeksOf('felec-2', [true, false, true]), ...weeksOf('fplumb-2', [true, true, true, true])]

/** Every trade keeps every week. */
const GOOD = [...weeksOf('fhvac-2', [true, true, true, true]), ...weeksOf('felec-2', [true, true, true])]

/** The test and balance drawn to run up to the final inspection: mechanical is on the critical path. */
const onPath = (p: GcProject): GcProject => ({
  ...p,
  schedule: p.schedule && { ...p.schedule, activities: p.schedule.activities.map((a) => (a.lineId === 'fhvac-4' ? { ...a, start: '2026-11-30', finish: '2026-12-06' } : a)) },
})

describe('who it reads for', () => {
  it('is for a job being built with a schedule only', () => {
    const s = initialGcState()
    for (const p of s.projects.filter((x) => x.stage !== 'building' || !x.schedule)) expect(likelyFinish(s, p)).toBeNull()
  })

  it('reads nothing for a job that has closed', () => {
    expect(read(made(MIXED, (p) => onPath({ ...p, closedOn: '2026-09-24' })))).toBeNull()
  })

  it('changes nothing it reads', () => {
    const s = made(MIXED, onPath)
    const before = JSON.stringify(s)
    range(s)
    expect(JSON.stringify(s)).toBe(before)
  })
})

describe('too early is a state', () => {
  it('says how many verified weeks it needs and how many the job has', () => {
    const s = initialGcState()
    const l = read(s)
    expect(l?.kind).toBe('early')
    if (l?.kind !== 'early') return
    expect({ weeks: l.weeks, needs: l.needs, drawn: l.drawn }).toEqual({ weeks: 3, needs: LIKELY_FINISH_WEEKS, drawn: '2026-12-11' })
    expect(plainSentence(l.words.drawn)).toBe('As drawn, the plan finishes Dec 11.')
    expect(plainSentence(l.words.likely)).toBe('Too early for a likely finish. It needs 4 verified weeks, and this job has 3.')
  })

  it('reads a range once the job has four', () => {
    expect(read(made(weeksOf('fhvac-2', [true, true, true])))?.kind).toBe('early')
    expect(read(made(weeksOf('fhvac-2', [true, true, true, true])))?.kind).toBe('range')
  })
})

describe('the weeks it counts', () => {
  it('counts a week once a mark in it is verified, and not a week still to come', () => {
    const waiting: LookAheadMark = { ...mark('2026-09-14', 'fhvac-2', true), verifiedOn: null }
    const coming = mark('2026-09-28', 'fhvac-2', true)
    const p = job(made([...weeksOf('fhvac-2', [true, true]), waiting, coming]))
    expect(verifiedWeeks(p, ON_PLAN)).toBe(2)
    expect(verifiedWeeks(p, '2026-10-02')).toBe(3)
  })

  it('calls a trade week done as planned only when every verified mark of the trade in it is done', () => {
    const corrected: LookAheadMark = { ...mark('2026-09-07', 'fhvac-2', true), verifiedDone: false }
    const p = job(made([mark('2026-08-24', 'fhvac-2', true), mark('2026-08-24', 'fhvac-1', false), mark('2026-08-31', 'fhvac-2', true), corrected, mark('2026-08-31', 'felec-2', true)]))
    expect(tradeWeeks(p, ON_PLAN)).toEqual([
      { packageId: 'fhvac', done: 1, of: 3 },
      { packageId: 'felec', done: 1, of: 1 },
    ])
  })
})

describe("a trade's weeks done as planned", () => {
  it('adds no days while spare days cover the record, and leads with nothing', () => {
    const l = range(made(MIXED))
    expect(plainSentence(factOf(l, 'trade').words)).toBe("Cool Breeze Mechanical's weeks done as planned: 3 of 5.")
    expect(factOf(l, 'trade').adds).toBe('adds no days')
    expect(l.lead).toBeNull()
    expect(plain(l)).toEqual({ drawn: 'As drawn, the plan finishes Dec 8.', likely: "Its record adds no days, inside the contract's Dec 11.", read: 'It read 5 verified weeks of this job.' })
    expect(l.read).toEqual({ weeks: 5, jobs: 0 })
  })

  it('stretches the work a trade has on the critical path, and leads with that trade', () => {
    const l = range(made(MIXED, onPath))
    expect(factOf(l, 'trade').days).toEqual({ from: 1, to: 3 })
    expect(plainSentence(factOf(l, 'trade').adds)).toBe('adds 1 to 3 days')
    expect(l.lead).toMatchObject({ packageId: 'fhvac', company: 'Cool Breeze Mechanical', trade: 'HVAC', lineId: 'fhvac-4', criticalDays: 7, weeks: { done: 3, of: 5 }, ours: false })
    expect(plainSentence(l.lead?.words.head ?? '')).toBe("What would bring it back: Cool Breeze Mechanical's test and balance.")
    expect(plainSentence(l.lead?.words.why ?? '')).toBe('It is on the critical path for 7 more days, and they have done 3 of 5 weeks as planned.')
    expect(plain(l).likely).toBe("More likely Dec 9 to Dec 11, inside the contract's Dec 11.")
  })

  it('narrows when the trade it reads has one more good week', () => {
    const before = range(made(MIXED, onPath))
    const after = range(made([...MIXED, mark('2026-08-17', 'fhvac-2', true)], onPath))
    expect(after.lead?.weeks).toEqual({ done: 4, of: 6 })
    expect(daysBetween(after.from, after.to)).toBeLessThan(daysBetween(before.from, before.to))
    expect(after.to < before.to).toBe(true)
  })

  it('reads the trade whose record moves the finish most, and says we for our own crew', () => {
    const l = range(made([...GOOD, ...weeksOf('fplumb-2', [false, false, true, false])]))
    expect(plainSentence(factOf(l, 'trade').words)).toBe("Our own crew's weeks done as planned: 1 of 4.")
    expect(factOf(l, 'trade').days).toEqual({ from: 0, to: 2 })
    expect(l.lead).toMatchObject({ packageId: 'fplumb', ours: true, criticalDays: 0, workDays: 17 })
    expect(plainSentence(l.lead?.words.head ?? '')).toBe("What would bring it back: our own crew's top out.")
    expect(plainSentence(l.lead?.words.why ?? '')).toBe('It has 17 days of work left, and we have done 1 of 4 weeks as planned.')
  })

  it('does not read a trade on fewer verified weeks than a record takes', () => {
    expect(LIKELY_TRADE_WEEKS).toBe(3)
    const thin = range(made([...weeksOf('fplumb-2', [true, true, true, true]), ...weeksOf('fhvac-2', [false, false])], onPath))
    expect(plainSentence(factOf(thin, 'trade').words)).toBe("Our own crew's weeks done as planned: 4 of 4.")
    expect(thin.lead).toBeNull()
    // Our own crew's last work is done, so nobody with work left has a record.
    const nobody = range(made(weeksOf('fsite-1', [true, true, true, true])))
    expect(plainSentence(factOf(nobody, 'trade').words)).toBe('No trade with work left has 3 verified weeks yet.')
  })
})

describe('what the work waits on', () => {
  const rooftop = (expectedOn: string) => (p: GcProject): GcProject => ({
    ...p,
    waits: [{ id: 'w-1', kind: 'delivery', title: 'Rooftop units', packageId: 'fhvac', who: 'The supplier', lineIds: ['fhvac-1'], askedOn: '2026-09-01', expectedOn, doneOn: null }],
  })

  it('says so when nothing is late', () => {
    const l = range(made(GOOD, rooftop('2026-10-05')))
    expect(factOf(l, 'wait').words).toBe('Nothing the work waits on is expected late.')
    expect(factOf(l, 'wait').adds).toBe('adds no days')
  })

  it('adds no days while the spare days of the work cover a late delivery', () => {
    const l = range(made(GOOD, rooftop('2026-10-20')))
    expect(plainSentence(factOf(l, 'wait').words)).toBe('Rooftop units, expected 8 days after HVAC · Rooftop units starts.')
    expect(factOf(l, 'wait').days).toEqual({ from: 0, to: 0 })
    expect(l.watch).toBe(false)
  })

  it('adds the days the work cannot start once they run past the spare days, at both ends of the range', () => {
    const l = range(made(GOOD, rooftop('2026-11-20')))
    expect(plainSentence(factOf(l, 'wait').words)).toBe('Rooftop units, expected 39 days after HVAC · Rooftop units starts.')
    expect(factOf(l, 'wait').days).toEqual({ from: 12, to: 12 })
    expect(plainSentence(factOf(l, 'wait').adds)).toBe('adds 12 days')
    expect({ from: l.from, to: l.to }).toEqual({ from: '2026-12-20', to: '2026-12-20' })
    expect(plain(l).likely).toBe("More likely Dec 20, past the contract's Dec 11.")
    expect(l.contract).toEqual({ on: '2026-12-11', against: 'past' })
    expect(l.watch).toBe(true)
  })

  it('names one whose day passed with nothing in, and counts how many more are late', () => {
    const two = (p: GcProject): GcProject => ({
      ...p,
      waits: [
        ...(rooftop('2026-09-20')(p).waits ?? []),
        { id: 'w-2', kind: 'permit', title: 'Electrical service permit', packageId: 'felec', who: 'The city', lineIds: ['felec-5'], askedOn: '2026-09-01', expectedOn: '2026-10-21', doneOn: null },
      ],
    })
    const l = range(made(GOOD, two))
    expect(plainSentence(factOf(l, 'wait').words)).toBe('Electrical service permit, expected 2 days after Electrical · Site lighting starts. 1 more is late too.')
    const one = range(made(GOOD, rooftop('2026-09-20')))
    expect(plainSentence(factOf(one, 'wait').words)).toBe('Rooftop units, expected Sep 20 and not in.')
  })
})

describe('the weather', () => {
  const stop = (date: string) => ({ date, sky: 'rain' as const, high: 70, low: 60, weatherStop: true, crews: [{ packageId: 'fhvac', workers: 3 }], done: '', delays: [], visitors: '', writtenOn: date })

  it('says so with no day lost', () => {
    const l = range(made(GOOD))
    expect(plainSentence(factOf(l, 'weather').words)).toBe('Weather: no days lost so far.')
    expect(factOf(l, 'weather').days).toEqual({ from: 0, to: 0 })
  })

  it('reads the daily log: the days lost so far as a rate, on the work left of the trades it stopped', () => {
    const wet = (p: GcProject): GcProject => onPath({ ...p, dailyLogs: ['2026-09-14', '2026-09-15', '2026-09-16', '2026-09-17', '2026-09-18', '2026-09-21', '2026-09-22', '2026-09-23'].map(stop) })
    const l = range(made(GOOD, wet))
    expect(plainSentence(factOf(l, 'weather').words)).toBe('Weather: 3 days lost a month so far, by the daily log.')
    expect(factOf(l, 'weather').days).toEqual({ from: 0, to: 1 })
    expect(plainSentence(factOf(l, 'weather').adds)).toBe('adds 0 to 1 day')
  })

  it("reads the schedule's weather moves where there is no log", () => {
    const move: ScheduleMove = { id: 'm-1', on: '2026-09-18', by: 'The office', lineId: 'fhvac-2', from: { start: '2026-09-14', finish: '2026-10-01' }, to: { start: '2026-09-14', finish: '2026-10-09' }, reason: 'weather', note: 'Rain all week.', pushed: [], finishFrom: '2026-12-08', finishTo: '2026-12-08' }
    const moved = (p: GcProject): GcProject => onPath({ ...p, schedule: p.schedule && { ...p.schedule, moves: [move] } })
    const l = range(made(GOOD, moved))
    expect(plainSentence(factOf(l, 'weather').words)).toBe("Weather: 3 days lost a month so far, by the schedule's moves.")
    const undone = range(made(GOOD, (p) => onPath({ ...p, schedule: p.schedule && { ...p.schedule, moves: [{ ...move, undoneOn: '2026-09-19' }] } })))
    expect(plainSentence(factOf(undone, 'weather').words)).toBe('Weather: no days lost so far.')
  })
})

describe('the range', () => {
  const late = (p: GcProject): GcProject =>
    onPath({
      ...p,
      waits: [{ id: 'w-1', kind: 'delivery', title: 'Rooftop units', packageId: 'fhvac', who: 'The supplier', lineIds: ['fhvac-1'], askedOn: '2026-09-01', expectedOn: '2026-11-10', doneOn: null }],
      dailyLogs: ['2026-09-21', '2026-09-22', '2026-09-23', '2026-09-24'].map((date) => ({ date, sky: 'rain' as const, high: 70, low: 60, weatherStop: true, crews: [{ packageId: 'fhvac', workers: 3 }], done: '', delays: [], visitors: '', writtenOn: date })),
    })

  it("is the three facts' days added to the drawn day, at each end", () => {
    for (const s of [made(MIXED), made(MIXED, onPath), made(MIXED, late), made(GOOD, late), made(MIXED, late, '2026-10-02')]) {
      const l = range(s)
      expect(daysBetween(l.drawn, l.from)).toBe(l.facts.reduce((n, f) => n + f.days.from, 0))
      expect(daysBetween(l.drawn, l.to)).toBe(l.facts.reduce((n, f) => n + f.days.to, 0))
      expect(l.from <= l.to).toBe(true)
      expect(l.facts.map((f) => f.key)).toEqual(['trade', 'wait', 'weather'])
    }
  })

  it("reads Watch once it reaches past the contract's day, and says where it sits", () => {
    const l = range(made(MIXED, late))
    expect(l.contract?.on).toBe('2026-12-11')
    expect(l.to > '2026-12-11').toBe(true)
    expect(l.watch).toBe(true)
    expect(plainSentence(l.words.likely)).toMatch(l.contract?.against === 'past' ? /, past the contract's Dec 11\.$/ : /, which reaches past the contract's Dec 11\.$/)
    expect(range(made(MIXED, onPath)).watch).toBe(false)
  })

  it('reads no contract where the schedule has no substantial completion', () => {
    const none = (p: GcProject): GcProject => onPath({ ...p, schedule: p.schedule && { ...p.schedule, milestones: p.schedule.milestones.filter((m) => !/substantial/i.test(m.label)) } })
    const l = range(made(MIXED, none))
    expect(l.contract).toBeNull()
    expect(l.watch).toBe(false)
    expect(plain(l).likely).toBe('More likely Dec 9 to Dec 11.')
  })
})

describe("a person's own word", () => {
  it('is a fact with its day, and moves nothing', () => {
    const s = made(MIXED, onPath)
    const without = range(s)
    const l = range(s, { said: { on: '2026-12-15', name: 'Dana Reyes' } })
    expect(l.said?.on).toBe('2026-12-15')
    expect(plainSentence(l.said?.words ?? '')).toBe('Dana Reyes says Dec 15.')
    expect({ ...l, said: null }).toEqual(without)
  })
})

describe("a trade's weeks on the jobs we have finished", () => {
  const hvacPartner = (s: GcState) => {
    const pkg = job(s).packages.find((k) => k.id === 'fhvac')
    return pkg?.invites.find((i) => i.id === pkg.awardedInviteId)?.partnerId ?? ''
  }

  it('join the weeks of this job, and the fact says how many finished jobs it read', () => {
    const s = made(MIXED, onPath)
    const l = range(s, { record: [{ partnerId: hvacPartner(s), done: 3, of: 5, jobs: 2 }] })
    expect(plainSentence(factOf(l, 'trade').words)).toBe("Cool Breeze Mechanical's weeks done as planned: 6 of 10, with 2 finished jobs.")
    expect(l.lead).toMatchObject({ weeks: { done: 6, of: 10 }, jobs: 2 })
    expect(plainSentence(l.lead?.words.why ?? '')).toBe('It is on the critical path for 7 more days, and they have done 6 of 10 weeks as planned.')
    expect(l.read).toEqual({ weeks: 5, jobs: 2 })
  })

  it('read a trade that has no verified week on this job yet', () => {
    const s = made(weeksOf('fplumb-2', [true, true, true, true]), onPath)
    expect(range(s).lead).toBeNull()
    const l = range(s, { record: [{ partnerId: hvacPartner(s), done: 1, of: 4, jobs: 1 }] })
    expect(plainSentence(factOf(l, 'trade').words)).toBe("Cool Breeze Mechanical's weeks done as planned: 1 of 4, with 1 finished job.")
    expect(l.lead?.packageId).toBe('fhvac')
    expect(factOf(l, 'trade').days.to).toBeGreaterThan(0)
  })

  it('count for our own crew through the row with no company, and for nobody else', () => {
    const s = made(GOOD, onPath)
    const ours = range(s, { record: [{ partnerId: null, done: 0, of: 6, jobs: 3 }] })
    expect(plainSentence(factOf(ours, 'trade').words)).toBe("Our own crew's weeks done as planned: 0 of 6, with 3 finished jobs.")
    expect(ours.lead?.ours).toBe(true)
    const stranger = range(s, { record: [{ partnerId: 'another-company', done: 0, of: 6, jobs: 3 }] })
    expect(stranger).toEqual(range(s))
  })

  it('are read from the rows of the function, and a row that is not one is left out', () => {
    expect(
      tradeRecordFromRows([
        { company_id: 'c-1', ours: false, jobs: 2, weeks: 9, weeks_done: 7 },
        { company_id: null, ours: true, jobs: 1, weeks: 4, weeks_done: 4 },
        { company_id: null, ours: false, jobs: 1, weeks: 4, weeks_done: 4 },
        { company_id: 'c-2', ours: false, jobs: 1, weeks: 0, weeks_done: 0 },
        { company_id: 'c-3', ours: false, jobs: 1, weeks: 2, weeks_done: 5 },
        null,
      ]),
    ).toEqual([
      { partnerId: 'c-1', done: 7, of: 9, jobs: 2 },
      { partnerId: null, done: 4, of: 4, jobs: 1 },
      { partnerId: 'c-3', done: 2, of: 2, jobs: 1 },
    ])
    expect(tradeRecordFromRows(null)).toEqual([])
  })

  it('are answered by a function for the office team alone, in counts only, that says its own seals', () => {
    const sql = readFileSync('supabase/migrations/20261210202000_gc_trade_weeks_on_closed_jobs.sql', 'utf8')
    const body = sql.slice(sql.indexOf('AS $fn$'), sql.indexOf('$fn$;'))
    expect(sql.startsWith("SET lock_timeout = '3s';")).toBe(true)
    expect(sql).toContain('SECURITY DEFINER')
    expect(sql).toContain('RETURNS TABLE (company_id uuid, ours boolean, jobs integer, weeks integer, weeks_done integer)')
    for (const seal of ['(SELECT public.gc_office_team())', 'NOT public.is_digital_twin()', 'NOT public.caller_is_archived()', "p.stage = 'closed'", 'm.verified_on IS NOT NULL']) expect(body).toContain(seal)
    // A correction is the mark that counts, and a week is done only when every mark in it is.
    expect(body).toContain('bool_and(COALESCE(m.verified_done, m.done))')
    expect(sql).toContain('REVOKE ALL ON FUNCTION public.gc_trade_weeks_on_closed_jobs() FROM anon;')
  })
})
