import type { SupabaseClient } from '@supabase/supabase-js'
import { salariedFlatDayHours, salariedWeekOf } from '../lib/salariedEffectiveHours'
import { fetchAllRows } from '../lib/supabasePaging'
import { shouldUseDualRate } from '../lib/officeJobRateSplit'
import { bidHoursByBid, bidHoursCalls, readBidHours, type BidHoursRow } from '../lib/bids/bidHours'
import { localCalendarDayKey } from './dateUtils'

/**
 * Recorded time (v2.3179): job costing reads `people_hours_recorded` — people_hours
 * (approved + manual) plus closed clock sessions still awaiting approval — while
 * payroll keeps reading `people_hours`. The view lands with migration
 * 20260909022534; until it is pushed (or on a database without it) the readers
 * fall back to `people_hours`, so a client deployed ahead of the push shows the
 * old approved-only figures instead of an empty Labor column.
 */
type RecordedHoursTable = 'people_hours' | 'people_hours_recorded'
let recordedHoursTable: RecordedHoursTable | null = null
export async function resolveRecordedHoursTable(supabase: SupabaseClient): Promise<RecordedHoursTable> {
  if (recordedHoursTable) return recordedHoursTable
  try {
    const probe = await supabase.from('people_hours_recorded').select('work_date').limit(1)
    recordedHoursTable = probe.error ? 'people_hours' : 'people_hours_recorded'
  } catch {
    recordedHoursTable = 'people_hours'
  }
  return recordedHoursTable
}
/** Test seam: forget the probe result. */
export function __resetRecordedHoursTableForTests(): void {
  recordedHoursTable = null
}
export function hoursFrom(supabase: SupabaseClient, table: RecordedHoursTable) {
  // Both relations share the four columns the readers select; the view has
  // approved_hours / pending_hours on top (types regenerated after the
  // 20260909022534 push).
  return table === 'people_hours_recorded' ? supabase.from('people_hours_recorded') : supabase.from('people_hours')
}

export type CrewJobAssignment = { job_id: string; pct: number }
export type CrewJobRow = { job_assignments: CrewJobAssignment[] }

export type TeamLaborBreakdownEntry = {
  personName: string
  /** people.id when the crew rows carried it (Phase B backfill/triggers); null for legacy unresolved names. */
  personId?: string | null
  hours: number
  cost: number
  /** Allocated crew hours/cost per calendar work date (same math as totals). */
  byWorkDate: Array<{ workDate: string; hours: number; cost: number }>
}

export type TeamLaborRow = {
  jobId: string
  hcpNumber: string
  jobName: string
  jobAddress: string
  people: string[]
  manHours: number
  jobCost: number
  breakdown: TeamLaborBreakdownEntry[]
}

export type CrewBidAssignment = { bid_id: string; pct: number }
export type CrewBidRow = { bid_assignments: CrewBidAssignment[] }

export type TeamLaborBidRow = {
  bidId: string
  bidNumber: string
  projectName: string
  address: string
  people: string[]
  manHours: number
  bidCost: number
  breakdown: Array<{ personName: string; hours: number; cost: number }>
  /** Of `manHours`, the office hours split onto the bid from the days it was kept (punch list #475). */
  splitHours?: number
  /** Of `bidCost`, the dollars of those split hours, at the rate they were paid at. 0 for a reader who reads no wage. */
  splitCost?: number
  /** Person-days of the split kept before 2 Dec 2026, which hold seen time only. */
  seenOnlyDays?: number
}

/**
 * Pay-config map for labor math. `is_salary` comes from the list_people_pay_flags RPC (readable
 * by all staff since the v2.660 pay lockdown) so salaried HOURS stay correct for every viewer;
 * `hourly_wage` comes from a direct select that RLS empties for assistants, so labor DOLLARS
 * read $0 for them by design (surfaces that would show those dollars are role-gated anyway).
 */
/** One person's pay as the labor readers need it: the wage, the salaried flag and, for a salaried person, their week
 * (seven numbers, Sunday first, straight off `list_people_pay_flags`; `salariedWeekOf` reads it, 8 h Mon–Fri when missing). */
export type LaborPayConfig = { hourly_wage: number; is_salary: boolean; salaried_week_hours?: readonly number[] | null; office_hourly_wage?: number | null }

/**
 * The rate a person's office hours were paid at (punch list #475, the person's answer P8): the office rate for a
 * person paid two rates, else the one rate. 0 where the reader reads no wage.
 */
export function officeHourRate(cfg: LaborPayConfig | undefined): number {
  if (!cfg) return 0
  return shouldUseDualRate(cfg) ? cfg.office_hourly_wage ?? 0 : cfg.hourly_wage ?? 0
}

/** A crew day's hours for cost: a salaried person's day in their own week, an hourly person's recorded hours. */
export function laborDayHours(cfg: Pick<LaborPayConfig, 'is_salary' | 'salaried_week_hours'> | undefined, workDate: string, recordedHours: number): number {
  return cfg?.is_salary ? salariedFlatDayHours(workDate, salariedWeekOf(cfg)) : recordedHours
}

export async function fetchLaborPayConfigMap(
  supabase: SupabaseClient,
  personNames?: string[],
): Promise<Record<string, LaborPayConfig>> {
  const wageQuery = supabase.from('people_pay_config').select('person_name, person_id, hourly_wage, office_hourly_wage')
  const [flagsRes, wageRes] = await Promise.all([
    supabase.rpc('list_people_pay_flags'),
    personNames ? wageQuery.in('person_name', personNames) : wageQuery,
  ])
  const map: Record<string, LaborPayConfig> = {}
  // v2.1123 (identity C1-2): the flags RPC returns person_id — seed the
  // 'id:<uuid>' entries directly so salary flags resolve id-first too (a
  // roster-vs-pay-config name disagreement can no longer drop the 8/0 rule).
  for (const f of (flagsRes.data ?? []) as Array<{ person_name: string; person_id: string | null; is_salary: boolean | null; salaried_week_hours?: readonly number[] | null }>) {
    map[f.person_name] = { hourly_wage: 0, is_salary: f.is_salary ?? false, salaried_week_hours: f.salaried_week_hours ?? null }
    if (f.person_id) {
      map[`id:${f.person_id}`] = { hourly_wage: 0, is_salary: f.is_salary ?? false, salaried_week_hours: f.salaried_week_hours ?? null }
    }
  }
  // v2.1012 (identity Phase C-4): wages also indexed by person_id under 'id:<uuid>'
  // keys — crew rows carry person_id post-Phase-B, so a renamed pay-config row
  // still matches. Name keys remain for flags + fallback. The merge preserves
  // an id-seeded is_salary from the flags loop (C1-2); the name-row flag is
  // only the default for wage rows whose person_id the RPC did not return.
  for (const w of (wageRes.data ?? []) as Array<{ person_name: string; person_id: string | null; hourly_wage: number | null; office_hourly_wage?: number | null }>) {
    const cur: LaborPayConfig = map[w.person_name] ?? { hourly_wage: 0, is_salary: false }
    cur.hourly_wage = w.hourly_wage ?? 0
    cur.office_hourly_wage = w.office_hourly_wage ?? null
    map[w.person_name] = cur
    if (w.person_id) {
      const viaId: LaborPayConfig = map[`id:${w.person_id}`] ?? { hourly_wage: 0, is_salary: cur.is_salary, salaried_week_hours: cur.salaried_week_hours ?? null }
      viaId.hourly_wage = w.hourly_wage ?? 0
      viaId.office_hourly_wage = w.office_hourly_wage ?? null
      map[`id:${w.person_id}`] = viaId
    }
  }
  return map
}


/**
 * C1-6 (identity): people_hours keyed by person_id (when the row carries it,
 * ~97% post-Phase-B) AND by name. Crew rows resolve id-first so a
 * people_hours-vs-crew name divergence (partial rename cascade, name variant)
 * no longer zeroes an hourly person's hours in costing.
 */
export function buildHoursMap(rows: Array<{ person_name: string; person_id?: string | null; work_date: string; hours: number }>): Record<string, number> {
  const map: Record<string, number> = {}
  for (const h of rows) {
    map[`${h.person_name}:${h.work_date}`] = h.hours
    if (h.person_id) map[`id:${h.person_id}:${h.work_date}`] = h.hours
  }
  return map
}

export function hoursForCrewRow(
  map: Record<string, number>,
  r: { person_name: string; person_id?: string | null; work_date: string },
): number {
  return (r.person_id ? map[`id:${r.person_id}:${r.work_date}`] : undefined) ?? map[`${r.person_name}:${r.work_date}`] ?? 0
}

export async function loadTeamLaborData(
  supabase: SupabaseClient
): Promise<TeamLaborRow[]> {
  const twoYearsAgo = new Date()
  twoYearsAgo.setFullYear(twoYearsAgo.getFullYear() - 2)
  const startDate = localCalendarDayKey(twoYearsAgo)
  // Company-wide + 2-year fetches cross PostgREST's silent 1000-row cap
  // (people_crew_jobs alone is past it) — page them or the tab aggregates an
  // arbitrary subset with no error.
  const hoursTable = await resolveRecordedHoursTable(supabase)
  const [crewData, hoursData, configMap] = await Promise.all([
    fetchAllRows(
      (from, to) => supabase.from('people_crew_jobs').select('work_date, person_name, person_id, job_assignments').order('work_date').order('person_name').range(from, to),
      'load team labor crew days',
    ),
    fetchAllRows(
      (from, to) => hoursFrom(supabase, hoursTable).select('person_name, person_id, work_date, hours').gte('work_date', startDate).order('work_date').order('person_name').range(from, to),
      'load team labor hours',
    ),
    fetchLaborPayConfigMap(supabase),
  ])
  const crewRows = crewData as Array<{
    work_date: string
    person_name: string
    person_id: string | null
    job_assignments: CrewJobAssignment[]
  }>
  // v2.1010 (identity Phase C-1): first non-null person_id seen per name — crew
  // rows are ~100% keyed post-Phase-B, so this resolves everyone with a row.
  const personIdByName: Record<string, string> = {}
  for (const r of crewRows) {
    if (r.person_id && !personIdByName[r.person_name]) personIdByName[r.person_name] = r.person_id
  }
  const hoursMap = buildHoursMap(
    hoursData as Array<{ person_name: string; person_id: string | null; work_date: string; hours: number }>,
  )
  const crewByDatePerson: Record<string, CrewJobRow> = {}
  for (const r of crewRows) {
    crewByDatePerson[`${r.work_date}:${r.person_name}`] = {
      job_assignments: Array.isArray(r.job_assignments) ? r.job_assignments : [],
    }
  }
  function getCrewJobAssignments(personName: string, workDate: string): CrewJobAssignment[] {
    return crewByDatePerson[`${workDate}:${personName}`]?.job_assignments ?? []
  }
  const jobAgg: Record<
    string,
    { people: Set<string>; hoursByPerson: Record<string, number>; costByPerson: Record<string, number> }
  > = {}
  /** jobId -> personName -> workDate -> allocated hours/cost for that day */
  const jobDetailByPersonDate: Record<string, Record<string, Record<string, { hours: number; cost: number }>>> = {}
  for (const r of crewRows) {
    const assignments = getCrewJobAssignments(r.person_name, r.work_date)
    const cfg = ('person_id' in r && r.person_id ? configMap[`id:${r.person_id}`] : undefined) ?? configMap[r.person_name]
    const hours = laborDayHours(cfg, r.work_date, hoursForCrewRow(hoursMap, r))
    const rate = cfg?.hourly_wage ?? 0
    for (const a of assignments) {
      if (!jobAgg[a.job_id]) jobAgg[a.job_id] = { people: new Set(), hoursByPerson: {}, costByPerson: {} }
      const agg = jobAgg[a.job_id]!
      agg.people.add(r.person_name)
      const pctHrs = hours * (a.pct / 100)
      const costPart = pctHrs * rate
      agg.hoursByPerson[r.person_name] = (agg.hoursByPerson[r.person_name] ?? 0) + pctHrs
      agg.costByPerson[r.person_name] = (agg.costByPerson[r.person_name] ?? 0) + costPart
      if (!jobDetailByPersonDate[a.job_id]) jobDetailByPersonDate[a.job_id] = {}
      const byPerson = jobDetailByPersonDate[a.job_id]!
      if (!byPerson[r.person_name]) byPerson[r.person_name] = {}
      const byDate = byPerson[r.person_name]!
      const prev = byDate[r.work_date] ?? { hours: 0, cost: 0 }
      byDate[r.work_date] = { hours: prev.hours + pctHrs, cost: prev.cost + costPart }
    }
  }
  const jobIds = Object.keys(jobAgg)
  if (jobIds.length === 0) return []
  const { data: jobsData } = await supabase.rpc('get_jobs_ledger_by_ids', { p_job_ids: jobIds })
  const jobsMap: Record<string, { hcp_number: string; job_name: string; job_address: string }> = {}
  for (const j of (jobsData ?? []) as {
    id: string
    hcp_number: string
    job_name: string
    job_address: string
  }[]) {
    jobsMap[j.id] = { hcp_number: j.hcp_number ?? '', job_name: j.job_name ?? '', job_address: j.job_address ?? '' }
  }
  return jobIds.map((jobId) => {
    const agg = jobAgg[jobId]!
    const info = jobsMap[jobId] ?? { hcp_number: '', job_name: '', job_address: '' }
    const people = [...agg.people]
    const manHours = Object.values(agg.hoursByPerson).reduce((s, h) => s + h, 0)
    const jobCost = Object.values(agg.costByPerson).reduce((s, c) => s + c, 0)
    const byPersonDate = jobDetailByPersonDate[jobId] ?? {}
    const breakdown: TeamLaborBreakdownEntry[] = people.map((p) => {
      const hours = agg.hoursByPerson[p] ?? 0
      const cost = agg.costByPerson[p] ?? 0
      const dateMap = byPersonDate[p] ?? {}
      const byWorkDate = Object.keys(dateMap)
        .sort()
        .map((wd) => ({
          workDate: wd,
          hours: dateMap[wd]!.hours,
          cost: dateMap[wd]!.cost,
        }))
      return { personName: p, personId: personIdByName[p] ?? null, hours, cost, byWorkDate }
    })
    return {
      jobId,
      hcpNumber: info.hcp_number,
      jobName: info.job_name,
      jobAddress: info.job_address,
      people,
      manHours,
      jobCost,
      breakdown,
    }
  })
}

/**
 * One-job variant of `loadTeamLaborData`'s allocation for modal surfaces — crew days that
 * include the job (jsonb containment), hours only for those person-days, pay config only for
 * those people. The math MUST stay in parity with `loadTeamLaborData` above: salaried = 8h
 * Mon–Fri, hourly = people_hours, each crew day split by assignment pct.
 */
export async function fetchTeamLaborBreakdownForJob(
  supabase: SupabaseClient,
  jobId: string,
): Promise<TeamLaborBreakdownEntry[]> {
  const crewRes = await supabase
    .from('people_crew_jobs')
    .select('work_date, person_name, person_id, job_assignments')
    .contains('job_assignments', JSON.stringify([{ job_id: jobId }]))
  const crewRows = (crewRes.data ?? []) as Array<{
    work_date: string
    person_name: string
    person_id: string | null
    job_assignments: CrewJobAssignment[]
  }>
  if (crewRows.length === 0) return []
  const persons = [...new Set(crewRows.map((r) => r.person_name))]
  const dates = [...new Set(crewRows.map((r) => r.work_date))]
  const hoursTable = await resolveRecordedHoursTable(supabase)
  const [hoursRes, configRes] = await Promise.all([
    hoursFrom(supabase, hoursTable)
      .select('person_name, person_id, work_date, hours')
      .in('person_name', persons)
      .in('work_date', dates),
    fetchLaborPayConfigMap(supabase, persons),
  ])
  const hoursMap = buildHoursMap(
    (hoursRes.data ?? []) as Array<{ person_name: string; person_id: string | null; work_date: string; hours: number }>,
  )
  const configMap = configRes
  /** personName -> workDate -> allocated hours/cost */
  const byPersonDate: Record<string, Record<string, { hours: number; cost: number }>> = {}
  for (const r of crewRows) {
    const assignments = Array.isArray(r.job_assignments) ? r.job_assignments : []
    const cfg = ('person_id' in r && r.person_id ? configMap[`id:${r.person_id}`] : undefined) ?? configMap[r.person_name]
    const hours = laborDayHours(cfg, r.work_date, hoursForCrewRow(hoursMap, r))
    const rate = cfg?.hourly_wage ?? 0
    for (const a of assignments) {
      if (a.job_id !== jobId) continue
      const pctHrs = hours * (a.pct / 100)
      const costPart = pctHrs * rate
      if (!byPersonDate[r.person_name]) byPersonDate[r.person_name] = {}
      const byDate = byPersonDate[r.person_name]!
      const prev = byDate[r.work_date] ?? { hours: 0, cost: 0 }
      byDate[r.work_date] = { hours: prev.hours + pctHrs, cost: prev.cost + costPart }
    }
  }
  return Object.keys(byPersonDate).map((personName) => {
    const dateMap = byPersonDate[personName]!
    const byWorkDate = Object.keys(dateMap)
      .sort()
      .map((wd) => ({ workDate: wd, hours: dateMap[wd]!.hours, cost: dateMap[wd]!.cost }))
    return {
      personName,
      hours: byWorkDate.reduce((s, d) => s + d.hours, 0),
      cost: byWorkDate.reduce((s, d) => s + d.cost, 0),
      byWorkDate,
    }
  })
}

/**
 * Every bid's hours as `list_bid_hours` answers them, for the bids the reader can open (punch list #475). The ids
 * are read from `bids` under the reader's own rules and asked for a call at a time. A failed read answers none, so
 * the pages draw the clocked labor they drew before.
 */
export async function loadBidHoursForOpenBids(supabase: SupabaseClient): Promise<BidHoursRow[]> {
  try {
    const ids = (await fetchAllRows(
      (from, to) => supabase.from('bids').select('id').order('id').range(from, to),
      'load the bids to read hours for',
    )) as Array<{ id: string }>
    const calls = bidHoursCalls(ids.map((b) => b.id))
    const answered = await Promise.all(calls.map((p_bid_ids) => supabase.rpc('list_bid_hours', { p_bid_ids })))
    return answered.flatMap((res) => (res.error ? [] : readBidHours(res.data)))
  } catch {
    return []
  }
}

/**
 * A bid's clocked labor: the hours clocked straight onto it, and since punch list #475 the office hours split onto
 * it from the days it was kept. The split's dollars are its hours at the rate they were paid at (`officeHourRate`).
 * A reader who reads no crew row (an estimator) is given the clocked hours by `list_bid_hours` too, with no dollars.
 */
export async function loadTeamLaborDataForBids(
  supabase: SupabaseClient
): Promise<TeamLaborBidRow[]> {
  const twoYearsAgo = new Date()
  twoYearsAgo.setFullYear(twoYearsAgo.getFullYear() - 2)
  const startDate = localCalendarDayKey(twoYearsAgo)
  // Same 1000-row-cap hazard as loadTeamLaborData — the 2-year hours fetch is
  // well past the cap even when the crew-bids table itself is small.
  const hoursTable = await resolveRecordedHoursTable(supabase)
  const [crewData, hoursData, configMap, bidHours] = await Promise.all([
    fetchAllRows(
      (from, to) => supabase.from('people_crew_bids').select('work_date, person_name, person_id, bid_assignments').order('work_date').order('person_name').range(from, to),
      'load bid labor crew days',
    ),
    fetchAllRows(
      (from, to) => hoursFrom(supabase, hoursTable).select('person_name, person_id, work_date, hours').gte('work_date', startDate).order('work_date').order('person_name').range(from, to),
      'load bid labor hours',
    ),
    fetchLaborPayConfigMap(supabase),
    loadBidHoursForOpenBids(supabase),
  ])
  const crewRows = crewData as Array<{
    work_date: string
    person_name: string
    person_id: string | null
    bid_assignments: CrewBidAssignment[]
  }>
  const hoursMap = buildHoursMap(
    hoursData as Array<{ person_name: string; person_id: string | null; work_date: string; hours: number }>,
  )
  const crewByDatePerson: Record<string, CrewBidRow> = {}
  for (const r of crewRows) {
    crewByDatePerson[`${r.work_date}:${r.person_name}`] = {
      bid_assignments: Array.isArray(r.bid_assignments) ? r.bid_assignments : [],
    }
  }
  function getCrewBidAssignments(personName: string, workDate: string): CrewBidAssignment[] {
    return crewByDatePerson[`${workDate}:${personName}`]?.bid_assignments ?? []
  }
  const bidAgg: Record<
    string,
    { people: Set<string>; hoursByPerson: Record<string, number>; costByPerson: Record<string, number>; splitHours: number; splitCost: number }
  > = {}
  const aggFor = (bidId: string) => (bidAgg[bidId] ??= { people: new Set(), hoursByPerson: {}, costByPerson: {}, splitHours: 0, splitCost: 0 })
  for (const r of crewRows) {
    const assignments = getCrewBidAssignments(r.person_name, r.work_date)
    const cfg = ('person_id' in r && r.person_id ? configMap[`id:${r.person_id}`] : undefined) ?? configMap[r.person_name]
    const hours = laborDayHours(cfg, r.work_date, hoursForCrewRow(hoursMap, r))
    const rate = cfg?.hourly_wage ?? 0
    for (const a of assignments) {
      const agg = aggFor(a.bid_id)
      agg.people.add(r.person_name)
      const pctHrs = hours * (a.pct / 100)
      agg.hoursByPerson[r.person_name] = (agg.hoursByPerson[r.person_name] ?? 0) + pctHrs
      agg.costByPerson[r.person_name] = (agg.costByPerson[r.person_name] ?? 0) + pctHrs * rate
    }
  }
  // The hours the database works out (punch list #475). The split is added for every reader. The clocked kind is
  // the same rule as the loop above, so it is taken only by a reader who read no crew row and so has none yet.
  const readsCrew = crewRows.length > 0
  for (const h of bidHours) {
    if (h.kind === 'clocked' && readsCrew) continue
    const agg = aggFor(h.bidId)
    const hrs = h.seconds / 3600
    agg.people.add(h.personName)
    agg.hoursByPerson[h.personName] = (agg.hoursByPerson[h.personName] ?? 0) + hrs
    if (h.kind !== 'split') continue
    const cost = hrs * officeHourRate((h.personId ? configMap[`id:${h.personId}`] : undefined) ?? configMap[h.personName])
    agg.costByPerson[h.personName] = (agg.costByPerson[h.personName] ?? 0) + cost
    agg.splitHours += hrs
    agg.splitCost += cost
  }
  const seenOnlyByBid = bidHoursByBid(bidHours)
  const bidIds = Object.keys(bidAgg)
  if (bidIds.length === 0) return []
  const { data: bidsData } = await supabase.rpc('get_bids_by_ids', { p_bid_ids: bidIds })
  const bidsMap: Record<string, { bid_number: string; project_name: string; address: string }> = {}
  for (const b of (bidsData ?? []) as {
    id: string
    bid_number: string
    project_name: string
    address: string
  }[]) {
    bidsMap[b.id] = { bid_number: b.bid_number ?? '', project_name: b.project_name ?? '', address: b.address ?? '' }
  }
  const validBidIds = bidIds.filter((id) => bidsMap[id] != null)
  return validBidIds.map((bidId) => {
    const agg = bidAgg[bidId]!
    const info = bidsMap[bidId] ?? { bid_number: '', project_name: '', address: '' }
    const people = [...agg.people]
    const manHours = Object.values(agg.hoursByPerson).reduce((s, h) => s + h, 0)
    const bidCost = Object.values(agg.costByPerson).reduce((s, c) => s + c, 0)
    const breakdown = people.map((p) => ({
      personName: p,
      hours: agg.hoursByPerson[p] ?? 0,
      cost: agg.costByPerson[p] ?? 0,
    }))
    return {
      bidId,
      bidNumber: info.bid_number,
      projectName: info.project_name,
      address: info.address,
      people,
      manHours,
      bidCost,
      breakdown,
      splitHours: agg.splitHours,
      splitCost: agg.splitCost,
      seenOnlyDays: seenOnlyByBid.get(bidId)?.seenOnlyDays ?? 0,
    }
  })
}
