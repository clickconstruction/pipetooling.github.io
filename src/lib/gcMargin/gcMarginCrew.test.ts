import { describe, expect, it } from 'vitest'
import { crewWagesByJob, payOfTheDayMap, type MarginCrewDayRow } from './gcMarginCrew'

// Every person, job, hour and wage here is made up.

const day = (work_date: string, person_name: string, person_id: string | null, jobs: Array<[string, number]>): MarginCrewDayRow => ({
  work_date,
  person_name,
  person_id,
  job_assignments: jobs.map(([job_id, pct]) => ({ job_id, pct })),
})
const hours = (work_date: string, person_name: string, person_id: string | null, h: number) => ({ work_date, person_name, person_id, hours: h })
const paid = (work_date: string, person_name: string, person_id: string | null, rate_at_time: number | null, job_rate: number | null = null) => ({ work_date, person_name, person_id, rate_at_time, job_rate })

describe("a job's crew hours at the pay of the day", () => {
  it('costs each day at what the person was paid for it, so a raise changes the hours after it and none before', () => {
    const out = crewWagesByJob({
      jobIds: ['a'],
      crewRows: [day('2026-06-01', 'Made-up Pat', 'p1', [['a', 100]]), day('2026-07-06', 'Made-up Pat', 'p1', [['a', 100]])],
      hoursRows: [hours('2026-06-01', 'Made-up Pat', 'p1', 8), hours('2026-07-06', 'Made-up Pat', 'p1', 8)],
      config: { 'id:p1': { hourly_wage: 30, is_salary: false } },
      payDays: [paid('2026-06-01', 'Made-up Pat', 'p1', 20), paid('2026-07-06', 'Made-up Pat', 'p1', 25)],
    })
    expect(out.get('a')).toEqual({ hours: 16, wages: 8 * 20 + 8 * 25, hoursAtTodaysWage: 0, hoursNoPay: 0 })
  })

  it("splits a crew day over its jobs by each assignment's percent, and leaves another company's job out", () => {
    const out = crewWagesByJob({
      jobIds: ['a', 'b'],
      crewRows: [day('2026-06-01', 'Made-up Pat', 'p1', [['a', 50], ['b', 25], ['elsewhere', 25]])],
      hoursRows: [hours('2026-06-01', 'Made-up Pat', 'p1', 8)],
      config: {},
      payDays: [paid('2026-06-01', 'Made-up Pat', 'p1', 20)],
    })
    expect(out.get('a')).toEqual({ hours: 4, wages: 80, hoursAtTodaysWage: 0, hoursNoPay: 0 })
    expect(out.get('b')).toEqual({ hours: 2, wages: 40, hoursAtTodaysWage: 0, hoursNoPay: 0 })
    expect(out.has('elsewhere')).toBe(false)
  })

  it("costs a day no pay report holds yet at the person's wage today, and counts those hours apart", () => {
    const out = crewWagesByJob({
      jobIds: ['a'],
      crewRows: [day('2026-12-01', 'Made-up Pat', 'p1', [['a', 100]])],
      hoursRows: [hours('2026-12-01', 'Made-up Pat', 'p1', 6)],
      config: { 'id:p1': { hourly_wage: 30, is_salary: false } },
      payDays: [],
    })
    expect(out.get('a')).toEqual({ hours: 6, wages: 180, hoursAtTodaysWage: 6, hoursNoPay: 0 })
  })

  it('counts an hour with no pay on file as an hour that costs nothing', () => {
    const out = crewWagesByJob({
      jobIds: ['a'],
      crewRows: [day('2026-06-01', 'Made-up Lee', null, [['a', 100]])],
      hoursRows: [hours('2026-06-01', 'Made-up Lee', null, 5)],
      config: {},
      payDays: [],
    })
    expect(out.get('a')).toEqual({ hours: 5, wages: 0, hoursAtTodaysWage: 0, hoursNoPay: 5 })
  })

  it("gives a salaried person's day their own week's hours, at the wage on their pay setup", () => {
    // 1 June 2026 is a Monday. A pay report's salaried day carries no hourly rate.
    const out = crewWagesByJob({
      jobIds: ['a'],
      crewRows: [day('2026-06-01', 'Made-up Sal', 'p2', [['a', 100]])],
      hoursRows: [],
      config: { 'id:p2': { hourly_wage: 40, is_salary: true } },
      payDays: [paid('2026-06-01', 'Made-up Sal', 'p2', 0)],
    })
    expect(out.get('a')).toEqual({ hours: 8, wages: 320, hoursAtTodaysWage: 8, hoursNoPay: 0 })
  })

  it('reads a crew row once, though it comes back for every job it names', () => {
    const row = day('2026-06-01', 'Made-up Pat', 'p1', [['a', 50], ['b', 50]])
    const out = crewWagesByJob({ jobIds: ['a', 'b'], crewRows: [row, { ...row }], hoursRows: [hours('2026-06-01', 'Made-up Pat', 'p1', 8)], config: {}, payDays: [paid('2026-06-01', 'Made-up Pat', 'p1', 10)] })
    expect(out.get('a')?.hours).toBe(4)
    expect(out.get('b')?.wages).toBe(40)
  })

  it('answers a job with no crew day with zeros, never nothing', () => {
    expect(crewWagesByJob({ jobIds: ['a'], crewRows: [], hoursRows: [], config: {}, payDays: [] }).get('a')).toEqual({ hours: 0, wages: 0, hoursAtTodaysWage: 0, hoursNoPay: 0 })
  })
})

describe('the pay of the day', () => {
  it("reads the job rate where a pay report split the day in two, else the day's one rate", () => {
    const map = payOfTheDayMap([paid('2026-06-01', 'Made-up Pat', 'p1', 22, 26), paid('2026-06-02', 'Made-up Pat', 'p1', 22)])
    expect(map.get('id:p1:2026-06-01')).toBe(26)
    expect(map.get('id:p1:2026-06-02')).toBe(22)
  })
  it('matches an older day by name when the row carries no person', () => {
    const out = crewWagesByJob({
      jobIds: ['a'],
      crewRows: [day('2025-06-02', 'Made-up Pat', 'p1', [['a', 100]])],
      hoursRows: [hours('2025-06-02', 'Made-up Pat', 'p1', 8)],
      config: {},
      payDays: [paid('2025-06-02', 'Made-up Pat', null, 18)],
    })
    expect(out.get('a')?.wages).toBe(144)
  })
  it('skips a day with no rate', () => {
    expect(payOfTheDayMap([paid('2026-06-01', 'Made-up Pat', 'p1', null), paid('2026-06-02', 'Made-up Pat', 'p1', 0)]).size).toBe(0)
  })
})
