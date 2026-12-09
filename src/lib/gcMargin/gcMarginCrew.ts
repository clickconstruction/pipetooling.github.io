/**
 * A GC's margin report (punch list #485, step 5, the card's call 3): our own crew's wages on a job. Clocked
 * hours at the pay of the day.
 *
 * The hours are the Job window's own (`utils/teamLabor.ts`, as `developments/siteLabor.ts` keeps them): a crew
 * day is split over its jobs by each assignment's percent, an hourly person's day is the recorded hours and a
 * salaried person's day is their own week's. What is new here is the price of an hour. The Job window costs
 * every hour at the person's wage today. This report costs each day at what the person was paid for that day:
 *
 *   1. the day's line on a pay report (`pay_stub_days`: the job rate where the person has two, else the rate),
 *   2. else the person's wage today, for a day no pay report holds yet, counted apart so the page can say so,
 *   3. else nothing: the hours are counted as hours and cost nothing, and the page says how many.
 *
 * Pure. `fetchGcMarginCrew.ts` reads the rows, under the reader's own policies.
 */
import { buildHoursMap, hoursForCrewRow, laborDayHours, type CrewBidAssignment, type CrewJobAssignment, type LaborPayConfig } from '../../utils/teamLabor'

export type MarginCrewDayRow = {
  work_date: string
  person_name: string
  person_id: string | null
  job_assignments: CrewJobAssignment[] | null
}

/** A person's day on bids: the same row for the time spent bidding (`people_crew_bids`). */
export type MarginCrewBidDayRow = {
  work_date: string
  person_name: string
  person_id: string | null
  bid_assignments: CrewBidAssignment[] | null
}

export type MarginCrewHoursRow = { person_name: string; person_id: string | null; work_date: string; hours: number }

/** One day of one person on a pay report. A salaried person's day carries no hourly rate. */
export type MarginPayDayRow = {
  person_name: string
  person_id: string | null
  work_date: string
  rate_at_time: number | string | null
  job_rate: number | string | null
}

/** One job's crew: its hours, what they cost, and the two parts of the hours no pay report prices. */
export type MarginJobCrew = { hours: number; wages: number; hoursAtTodaysWage: number; hoursNoPay: number }

const rateOf = (v: number | string | null | undefined): number => {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : 0
}

/**
 * What a person was paid an hour on each day a pay report holds, by person id and by name: the job rate where the
 * report split the day in two, else its one rate. A day on two reports keeps the later row's rate.
 */
export function payOfTheDayMap(rows: ReadonlyArray<MarginPayDayRow>): Map<string, number> {
  const map = new Map<string, number>()
  for (const r of rows) {
    const rate = rateOf(r.job_rate) || rateOf(r.rate_at_time)
    if (!(rate > 0)) continue
    map.set(`${r.person_name}:${r.work_date}`, rate)
    if (r.person_id) map.set(`id:${r.person_id}:${r.work_date}`, rate)
  }
  return map
}

type CrewDay = { work_date: string; person_name: string; person_id: string | null; shares: ReadonlyArray<{ id: string; pct: number }> }

/** The split and the price, for jobs and for bids alike: each day once, its hours shared by percent, at the pay of the day. */
function wagesBy(ids: ReadonlyArray<string>, days: ReadonlyArray<CrewDay>, hoursRows: ReadonlyArray<MarginCrewHoursRow>, config: Readonly<Record<string, LaborPayConfig>>, payDays: ReadonlyArray<MarginPayDayRow>): Map<string, MarginJobCrew> {
  const out = new Map<string, MarginJobCrew>()
  for (const id of ids) out.set(id, { hours: 0, wages: 0, hoursAtTodaysWage: 0, hoursNoPay: 0 })
  const hoursMap = buildHoursMap([...hoursRows])
  const payMap = payOfTheDayMap(payDays)
  // A crew row holds a whole day's assignments, so the same row can come back more than once: keep it once.
  const seen = new Set<string>()
  for (const r of days) {
    const key = `${r.work_date}:${r.person_name}`
    if (seen.has(key)) continue
    seen.add(key)
    const cfg = (r.person_id ? config[`id:${r.person_id}`] : undefined) ?? config[r.person_name]
    const dayHours = laborDayHours(cfg, r.work_date, hoursForCrewRow(hoursMap, r))
    if (!(dayHours > 0)) continue
    const paid = (r.person_id ? payMap.get(`id:${r.person_id}:${r.work_date}`) : undefined) ?? payMap.get(`${r.person_name}:${r.work_date}`) ?? 0
    const today = rateOf(cfg?.hourly_wage)
    const rate = paid > 0 ? paid : today
    for (const a of r.shares) {
      const one = out.get(a.id)
      if (!one) continue
      const hours = dayHours * ((Number(a.pct) || 0) / 100)
      if (!(hours > 0)) continue
      one.hours += hours
      one.wages += hours * rate
      if (!(paid > 0)) {
        if (today > 0) one.hoursAtTodaysWage += hours
        else one.hoursNoPay += hours
      }
    }
  }
  return out
}

/**
 * Every job's crew hours and wages. A job with no crew day is in the answer with zeros, so the page can tell
 * "no crew hours" from "not read".
 */
export function crewWagesByJob(args: {
  jobIds: ReadonlyArray<string>
  crewRows: ReadonlyArray<MarginCrewDayRow>
  hoursRows: ReadonlyArray<MarginCrewHoursRow>
  config: Readonly<Record<string, LaborPayConfig>>
  payDays: ReadonlyArray<MarginPayDayRow>
}): Map<string, MarginJobCrew> {
  const days = args.crewRows.map((r) => ({ ...r, shares: (Array.isArray(r.job_assignments) ? r.job_assignments : []).map((a) => ({ id: a.job_id, pct: a.pct })) }))
  return wagesBy(args.jobIds, days, args.hoursRows, args.config, args.payDays)
}

/** Every bid's hours and wages (the card's call 4, the measured part), the same way. A bid nobody clocked on answers zeros. */
export function crewWagesByBid(args: {
  bidIds: ReadonlyArray<string>
  crewRows: ReadonlyArray<MarginCrewBidDayRow>
  hoursRows: ReadonlyArray<MarginCrewHoursRow>
  config: Readonly<Record<string, LaborPayConfig>>
  payDays: ReadonlyArray<MarginPayDayRow>
}): Map<string, MarginJobCrew> {
  const days = args.crewRows.map((r) => ({ ...r, shares: (Array.isArray(r.bid_assignments) ? r.bid_assignments : []).map((a) => ({ id: a.bid_id, pct: a.pct })) }))
  return wagesBy(args.bidIds, days, args.hoursRows, args.config, args.payDays)
}
