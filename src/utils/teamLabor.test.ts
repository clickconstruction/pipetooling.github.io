import { beforeEach, describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { __resetRecordedHoursTableForTests, fetchTeamLaborBreakdownForJob, loadTeamLaborData, loadTeamLaborDataForBids, resolveRecordedHoursTable } from './teamLabor'

/**
 * Fake client that mimics PostgREST's silent `max_rows` cap: un-ranged
 * queries return at most 1000 rows with NO error, ranged queries slice.
 * Guards the paging in loadTeamLaborData/loadTeamLaborDataForBids —
 * people_crew_jobs and the 2-year people_hours window are both past the cap
 * in prod, so an un-paged fetch silently aggregates an arbitrary subset.
 */
function makeFakeSupabase(
  tables: Record<string, unknown[]>,
  rpcs: Record<string, unknown[]>,
): SupabaseClient {
  function builder(table: string) {
    let range: [number, number] | null = null
    const b = {
      select: () => b,
      gte: () => b,
      lte: () => b,
      in: () => b,
      order: () => b,
      contains: () => b,
      range: (from: number, to: number) => {
        range = [from, to]
        return b
      },
      then: (resolve: (r: { data: unknown[]; error: null }) => unknown, reject?: (e: unknown) => unknown) => {
        const rows = tables[table] ?? []
        const data = range ? rows.slice(range[0], range[1] + 1) : rows.slice(0, 1000)
        return Promise.resolve({ data, error: null }).then(resolve, reject)
      },
    }
    return b
  }
  return {
    from: (table: string) => builder(table),
    rpc: (name: string) => Promise.resolve({ data: rpcs[name] ?? [], error: null }),
  } as unknown as SupabaseClient
}

/** i days after 2025-01-01, as YYYY-MM-DD. */
function isoDate(i: number): string {
  return new Date(Date.UTC(2025, 0, 1) + i * 86400000).toISOString().slice(0, 10)
}

const payConfigTable = [{ person_name: 'Al', person_id: 'p1', hourly_wage: 10 }]
const payFlagsRpc = [{ person_name: 'Al', person_id: 'p1', is_salary: false }]

beforeEach(() => __resetRecordedHoursTableForTests())

describe('loadTeamLaborData', () => {
  it('pages past the 1000-row cap on crew days and hours', async () => {
    const days = 1500
    const supabase = makeFakeSupabase(
      {
        people_crew_jobs: Array.from({ length: days }, (_, i) => ({
          work_date: isoDate(i),
          person_name: 'Al',
          person_id: 'p1',
          job_assignments: [{ job_id: 'job-1', pct: 100 }],
        })),
        people_hours: Array.from({ length: days }, (_, i) => ({
          person_name: 'Al',
          person_id: 'p1',
          work_date: isoDate(i),
          hours: 1,
        })),
        people_pay_config: payConfigTable,
      },
      {
        list_people_pay_flags: payFlagsRpc,
        get_jobs_ledger_by_ids: [{ id: 'job-1', hcp_number: 'J100', job_name: 'Job One', job_address: '1 Main St' }],
      },
    )
    const rows = await loadTeamLaborData(supabase)
    expect(rows).toHaveLength(1)
    // Un-paged fetches would cap both tables at 1000 rows → 1000 hours.
    expect(rows[0]!.manHours).toBe(days)
    expect(rows[0]!.jobCost).toBe(days * 10)
    expect(rows[0]!.hcpNumber).toBe('J100')
  })
})

describe('loadTeamLaborDataForBids', () => {
  it('pages the hours fetch so crew-bid days past the cap still cost out', async () => {
    // Few crew-bid days, but they fall AFTER the 1000th hours row — an
    // un-paged hours fetch would zero them.
    const supabase = makeFakeSupabase(
      {
        people_crew_bids: Array.from({ length: 5 }, (_, i) => ({
          work_date: isoDate(1200 + i),
          person_name: 'Al',
          person_id: 'p1',
          bid_assignments: [{ bid_id: 'bid-1', pct: 100 }],
        })),
        people_hours: Array.from({ length: 1500 }, (_, i) => ({
          person_name: 'Al',
          person_id: 'p1',
          work_date: isoDate(i),
          hours: 1,
        })),
        people_pay_config: payConfigTable,
      },
      {
        list_people_pay_flags: payFlagsRpc,
        get_bids_by_ids: [{ id: 'bid-1', bid_number: 'B7', project_name: 'Proj', address: '2 Oak Ave' }],
      },
    )
    const rows = await loadTeamLaborDataForBids(supabase)
    expect(rows).toHaveLength(1)
    expect(rows[0]!.manHours).toBe(5)
    expect(rows[0]!.bidCost).toBe(50)
  })

  // Punch list #475: the office hours split onto a bid, as list_bid_hours answers them.
  const splitRow = (over: Record<string, unknown>) => ({ kind: 'split', bid_id: 'bid-1', user_id: 'u1', person_id: 'p1', person_name: 'Al', work_date: '2026-12-02', seconds: 7200, basis: 'timed', ...over })

  it('adds the split hours to a bid, costed at the office rate for a person paid two rates', async () => {
    const supabase = makeFakeSupabase(
      {
        bids: [{ id: 'bid-1' }, { id: 'bid-2' }],
        people_crew_bids: [{ work_date: isoDate(1200), person_name: 'Al', person_id: 'p1', bid_assignments: [{ bid_id: 'bid-1', pct: 100 }] }],
        people_hours: [{ person_name: 'Al', person_id: 'p1', work_date: isoDate(1200), hours: 3 }],
        people_pay_config: [{ person_name: 'Al', person_id: 'p1', hourly_wage: 10, office_hourly_wage: 8 }, { person_name: 'Bo', person_id: 'p2', hourly_wage: 20, office_hourly_wage: null }],
      },
      {
        list_people_pay_flags: [...payFlagsRpc, { person_name: 'Bo', person_id: 'p2', is_salary: false }],
        get_bids_by_ids: [{ id: 'bid-1', bid_number: 'B7', project_name: 'Proj', address: '2 Oak Ave' }, { id: 'bid-2', bid_number: 'B8', project_name: 'Mill', address: '' }],
        list_bid_hours: [
          splitRow({}),
          splitRow({ person_id: 'p2', person_name: 'Bo', user_id: 'u2', seconds: 1800, basis: 'seen_only', work_date: '2026-11-20' }),
          splitRow({ bid_id: 'bid-2', seconds: 3600 }),
          // The clocked kind is the crew rows' own rule: a reader of crew rows does not take it twice.
          { kind: 'clocked', bid_id: 'bid-1', user_id: 'u1', person_id: 'p1', person_name: 'Al', work_date: isoDate(1200), seconds: 10800, basis: 'clocked' },
        ],
      },
    )
    const rows = await loadTeamLaborDataForBids(supabase)
    const one = rows.find((r) => r.bidId === 'bid-1')!
    expect(one.manHours).toBeCloseTo(3 + 2 + 0.5, 6)
    expect(one.bidCost).toBeCloseTo(3 * 10 + 2 * 8 + 0.5 * 20, 6)
    expect(one.splitHours).toBeCloseTo(2.5, 6)
    expect(one.splitCost).toBeCloseTo(26, 6)
    expect(one.seenOnlyDays).toBe(1)
    expect([...one.people].sort()).toEqual(['Al', 'Bo'])
    const two = rows.find((r) => r.bidId === 'bid-2')!
    expect([two.manHours, two.bidCost, two.splitHours, two.seenOnlyDays]).toEqual([1, 8, 1, 0])
  })

  it('gives a reader of no crew row and no wage both kinds of hours, with no dollars', async () => {
    const supabase = makeFakeSupabase(
      { bids: [{ id: 'bid-1' }], people_crew_bids: [], people_hours: [], people_pay_config: [] },
      {
        list_people_pay_flags: payFlagsRpc,
        get_bids_by_ids: [{ id: 'bid-1', bid_number: 'B7', project_name: 'Proj', address: '2 Oak Ave' }],
        list_bid_hours: [splitRow({}), { kind: 'clocked', bid_id: 'bid-1', user_id: null, person_id: 'p1', person_name: 'Al', work_date: '2026-11-10', seconds: 14400, basis: 'clocked' }],
      },
    )
    const rows = await loadTeamLaborDataForBids(supabase)
    expect(rows).toHaveLength(1)
    expect([rows[0]!.manHours, rows[0]!.bidCost, rows[0]!.splitHours, rows[0]!.splitCost]).toEqual([6, 0, 2, 0])
    expect(rows[0]!.breakdown).toEqual([{ personName: 'Al', hours: 6, cost: 0 }])
  })

  it('draws the clocked labor it drew before when the read of hours fails', async () => {
    const base = makeFakeSupabase(
      {
        bids: [{ id: 'bid-1' }],
        people_crew_bids: [{ work_date: isoDate(1200), person_name: 'Al', person_id: 'p1', bid_assignments: [{ bid_id: 'bid-1', pct: 50 }] }],
        people_hours: [{ person_name: 'Al', person_id: 'p1', work_date: isoDate(1200), hours: 4 }],
        people_pay_config: payConfigTable,
      },
      { list_people_pay_flags: payFlagsRpc, get_bids_by_ids: [{ id: 'bid-1', bid_number: 'B7', project_name: 'Proj', address: '2 Oak Ave' }] },
    )
    const supabase = { ...base, rpc: (name: string) => (name === 'list_bid_hours' ? Promise.resolve({ data: null, error: { message: 'function not found' } }) : (base as unknown as { rpc: (n: string) => unknown }).rpc(name)) } as unknown as SupabaseClient
    const rows = await loadTeamLaborDataForBids(supabase)
    expect([rows[0]!.manHours, rows[0]!.bidCost, rows[0]!.splitHours]).toEqual([2, 20, 0])
  })
})

/**
 * Recorded time (v2.3179): the readers probe `people_hours_recorded` once and
 * fall back to `people_hours` when the view is missing (client ahead of the
 * push) or the client cannot even build the query (the paging fake above has
 * no `.limit`, which is why the tests above still read `people_hours`).
 */
function makeProbeSupabase(opts: { viewExists: boolean; viewRows?: unknown[]; hoursRows?: unknown[] }): { supabase: SupabaseClient; tablesRead: string[] } {
  const tablesRead: string[] = []
  const rows: Record<string, unknown[]> = {
    people_hours_recorded: opts.viewRows ?? [],
    people_hours: opts.hoursRows ?? [],
    people_crew_jobs: [{ work_date: '2026-09-08', person_name: 'Al', person_id: 'p1', job_assignments: [{ job_id: 'job-1', pct: 100 }] }],
    people_pay_config: payConfigTable,
  }
  function builder(table: string) {
    tablesRead.push(table)
    const b = {
      select: () => b,
      gte: () => b,
      lte: () => b,
      in: () => b,
      order: () => b,
      contains: () => b,
      limit: () => b,
      range: () => b,
      then: (resolve: (r: { data: unknown[] | null; error: { code: string } | null }) => unknown, reject?: (e: unknown) => unknown) => {
        const r =
          table === 'people_hours_recorded' && !opts.viewExists
            ? { data: null, error: { code: '42P01' } }
            : { data: rows[table] ?? [], error: null }
        return Promise.resolve(r).then(resolve, reject)
      },
    }
    return b
  }
  return {
    supabase: { from: (table: string) => builder(table), rpc: () => Promise.resolve({ data: payFlagsRpc, error: null }) } as unknown as SupabaseClient,
    tablesRead,
  }
}

describe('resolveRecordedHoursTable (v2.3179)', () => {
  it('reads recorded hours from the view when it exists — a pending 4 h day costs out', async () => {
    const { supabase, tablesRead } = makeProbeSupabase({
      viewExists: true,
      viewRows: [{ person_name: 'Al', person_id: 'p1', work_date: '2026-09-08', hours: 4 }],
      hoursRows: [],
    })
    expect(await resolveRecordedHoursTable(supabase)).toBe('people_hours_recorded')
    const breakdown = await fetchTeamLaborBreakdownForJob(supabase, 'job-1')
    expect(breakdown).toEqual([{ personName: 'Al', hours: 4, cost: 40, byWorkDate: [{ workDate: '2026-09-08', hours: 4, cost: 40 }] }])
    expect(tablesRead).toContain('people_hours_recorded')
    expect(tablesRead.filter((t) => t === 'people_hours')).toHaveLength(0)
  })

  it('falls back to people_hours when the view is missing, and remembers the answer', async () => {
    const { supabase, tablesRead } = makeProbeSupabase({
      viewExists: false,
      hoursRows: [{ person_name: 'Al', person_id: 'p1', work_date: '2026-09-08', hours: 2 }],
    })
    expect(await resolveRecordedHoursTable(supabase)).toBe('people_hours')
    const breakdown = await fetchTeamLaborBreakdownForJob(supabase, 'job-1')
    expect(breakdown[0]).toMatchObject({ personName: 'Al', hours: 2, cost: 20 })
    // one probe, then straight to people_hours
    expect(tablesRead.filter((t) => t === 'people_hours_recorded')).toHaveLength(1)
    expect(await resolveRecordedHoursTable(supabase)).toBe('people_hours')
    expect(tablesRead.filter((t) => t === 'people_hours_recorded')).toHaveLength(1)
  })
})

describe('a salaried crew day reads the person\'s own week', () => {
  // 2026-10-26 is a Monday, 2026-10-30 a Friday, 2026-10-31 a Saturday.
  it('pays that weekday\'s hours, whatever was recorded', async () => {
    const { laborDayHours } = await import('./teamLabor')
    const shortFriday = { is_salary: true, salaried_week_hours: [0, 6, 6, 6, 6, 4, 0] }
    expect(laborDayHours(shortFriday, '2026-10-26', 9.5)).toBe(6)
    expect(laborDayHours(shortFriday, '2026-10-30', 9.5)).toBe(4)
    expect(laborDayHours(shortFriday, '2026-10-31', 9.5)).toBe(0)
    expect(laborDayHours({ is_salary: true, salaried_week_hours: [0, 0, 8, 8, 8, 8, 8] }, '2026-10-31', 0)).toBe(8)
  })

  it('a salaried row with no week is 8 on a weekday, and an hourly row is its recorded hours', async () => {
    const { laborDayHours } = await import('./teamLabor')
    expect(laborDayHours({ is_salary: true }, '2026-10-26', 9.5)).toBe(8)
    expect(laborDayHours({ is_salary: true, salaried_week_hours: null }, '2026-10-31', 9.5)).toBe(0)
    expect(laborDayHours({ is_salary: false, salaried_week_hours: [0, 6, 6, 6, 6, 4, 0] }, '2026-10-26', 9.5)).toBe(9.5)
    expect(laborDayHours(undefined, '2026-10-26', 9.5)).toBe(9.5)
  })
})
