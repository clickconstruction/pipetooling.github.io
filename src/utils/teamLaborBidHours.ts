import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAllRows } from '../lib/supabasePaging'
import { shouldUseDualRate } from '../lib/officeJobRateSplit'
import { bidHoursByBid, bidHoursCalls, readBidHours, type BidHoursRow } from '../lib/bids/bidHours'
import { loadTeamLaborDataForBids, type TeamLaborBidRow } from './teamLabor'

/**
 * A bid's labor with the hours the database works out folded in (punch list #475): the office hours split onto the
 * bid from the days it was kept, and for a reader who reads no crew row the hours clocked straight onto it.
 *
 * This is a file of its own, beside `teamLabor.ts` and not inside it, on purpose. `teamLabor.ts` is copied into the
 * edge functions (`npm run gen:edge-kernels`), which read a job's labor and never a bid's hours. A change there
 * changes those functions and owes each one a deploy. So `loadTeamLaborDataForBids` stays as it was, and this file
 * reads it and adds to what it answers.
 */

/** A bid's labor row with what the split added to it. */
export type BidLaborRow = TeamLaborBidRow & {
  /** Of `manHours`, the office hours split onto the bid from the days it was kept. */
  splitHours?: number
  /** Of `bidCost`, the dollars of those split hours, at the rate they were paid at. 0 for a reader who reads no wage. */
  splitCost?: number
  /** Person-days of the split kept before 2 Dec 2026, which hold seen time only. */
  seenOnlyDays?: number
}

/** A pay row as the office rate needs it. */
export type OfficeRatePay = { hourly_wage?: number | null; office_hourly_wage?: number | null; is_salary?: boolean | null }

/**
 * The rate a person's office hours were paid at (punch list #475, Taunya's answer P8): the office rate for a person
 * paid two rates, else the one rate. 0 where the reader reads no wage.
 */
export function officeHourRate(cfg: OfficeRatePay | undefined): number {
  if (!cfg) return 0
  return shouldUseDualRate(cfg) ? cfg.office_hourly_wage ?? 0 : cfg.hourly_wage ?? 0
}

/**
 * Every bid's hours as `list_bid_hours` answers them, for the bids the reader can open. The ids are read from
 * `bids` under the reader's own rules and asked for a call at a time. A failed read answers none, so the pages draw
 * the clocked labor they drew before.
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

type PayRow = OfficeRatePay & { person_name: string | null; person_id: string | null }

/** Each person's office rate, by `id:<person id>` and by name. Empty for a reader who reads no pay row. */
async function loadOfficeRates(supabase: SupabaseClient): Promise<Map<string, number>> {
  const rates = new Map<string, number>()
  try {
    const rows = (await fetchAllRows(
      (from, to) => supabase.from('people_pay_config').select('person_name, person_id, hourly_wage, office_hourly_wage, is_salary').order('person_name').range(from, to),
      'load the office rates for bid hours',
    )) as PayRow[]
    for (const r of rows) {
      const rate = officeHourRate(r)
      if (r.person_name) rates.set(r.person_name, rate)
      if (r.person_id) rates.set(`id:${r.person_id}`, rate)
    }
  } catch {
    // No rate is no dollars: the hours still draw.
  }
  return rates
}

/** True when the reader reads any crew row of a bid, and so has worked out the clocked labor in the page already. */
async function readsAnyCrewRow(supabase: SupabaseClient): Promise<boolean> {
  const { data } = await supabase.from('people_crew_bids').select('work_date').range(0, 0)
  return ((data as unknown[] | null) ?? []).length > 0
}

type Built = TeamLaborBidRow & { splitHours: number; splitCost: number; seenOnlyDays: number }

/**
 * A bid's clocked labor: the hours clocked straight onto it, and the office hours split onto it from the days it
 * was kept. The split's dollars are its hours at the rate they were paid at (`officeHourRate`). The clocked kind is
 * the same rule as `loadTeamLaborDataForBids` works out in the page, so it is taken from the database only by a
 * reader who reads no crew row (an estimator), with no dollars.
 */
export async function loadBidLaborWithHours(supabase: SupabaseClient): Promise<BidLaborRow[]> {
  const [base, bidHours] = await Promise.all([loadTeamLaborDataForBids(supabase), loadBidHoursForOpenBids(supabase)])
  const rows: Built[] = base.map((r) => ({ ...r, people: [...r.people], breakdown: r.breakdown.map((b) => ({ ...b })), splitHours: 0, splitCost: 0, seenOnlyDays: 0 }))
  if (bidHours.length === 0) return rows

  const [readsCrew, rates] = await Promise.all([
    base.length > 0 ? Promise.resolve(true) : readsAnyCrewRow(supabase),
    bidHours.some((h) => h.kind === 'split') ? loadOfficeRates(supabase) : Promise.resolve(new Map<string, number>()),
  ])
  const byBid = new Map(rows.map((r) => [r.bidId, r]))
  /** Bids the page's own labor did not hold: they have hours from the database alone. */
  const fresh: Built[] = []
  for (const h of bidHours) {
    if (h.kind === 'clocked' && readsCrew) continue
    let row = byBid.get(h.bidId)
    if (!row) {
      row = { bidId: h.bidId, bidNumber: '', projectName: '', address: '', people: [], manHours: 0, bidCost: 0, breakdown: [], splitHours: 0, splitCost: 0, seenOnlyDays: 0 }
      byBid.set(h.bidId, row)
      fresh.push(row)
    }
    const hrs = h.seconds / 3600
    const cost = h.kind === 'split' ? hrs * ((h.personId ? rates.get(`id:${h.personId}`) : undefined) ?? rates.get(h.personName) ?? 0) : 0
    let line = row.breakdown.find((b) => b.personName === h.personName)
    if (!line) {
      line = { personName: h.personName, hours: 0, cost: 0 }
      row.breakdown.push(line)
      row.people.push(h.personName)
    }
    line.hours += hrs
    line.cost += cost
    row.manHours += hrs
    row.bidCost += cost
    if (h.kind === 'split') {
      row.splitHours += hrs
      row.splitCost += cost
    }
  }
  const seenOnly = bidHoursByBid(bidHours)
  for (const row of byBid.values()) row.seenOnlyDays = seenOnly.get(row.bidId)?.seenOnlyDays ?? 0
  if (fresh.length === 0) return rows

  // A bid the reader cannot name is left out, as `loadTeamLaborDataForBids` leaves it out.
  const { data: bidsData } = await supabase.rpc('get_bids_by_ids', { p_bid_ids: fresh.map((r) => r.bidId) })
  const named = new Map(((bidsData ?? []) as Array<{ id: string; bid_number: string | null; project_name: string | null; address: string | null }>).map((b) => [b.id, b]))
  for (const row of fresh) {
    const info = named.get(row.bidId)
    if (!info) continue
    row.bidNumber = info.bid_number ?? ''
    row.projectName = info.project_name ?? ''
    row.address = info.address ?? ''
    rows.push(row)
  }
  return rows
}
