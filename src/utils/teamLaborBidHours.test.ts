import { beforeEach, describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { __resetRecordedHoursTableForTests, loadTeamLaborDataForBids } from './teamLabor'
import { loadBidHoursForOpenBids, loadBidLaborWithHours, officeHourRate } from './teamLaborBidHours'

/**
 * Punch list #475: a bid's labor with the hours `list_bid_hours` answers folded in. The fake client is the one
 * `teamLabor.test.ts` uses, which caps an un-ranged read at 1,000 rows as PostgREST does. Made-up people and wages.
 */
function makeFakeSupabase(tables: Record<string, unknown[]>, rpcs: Record<string, unknown[]>): SupabaseClient {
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

const payFlagsRpc = [{ person_name: 'Al', person_id: 'p1', is_salary: false }]
const bidOne = { id: 'bid-1', bid_number: 'B7', project_name: 'Proj', address: '2 Oak Ave' }
const splitRow = (over: Record<string, unknown>) => ({ kind: 'split', bid_id: 'bid-1', user_id: 'u1', person_id: 'p1', person_name: 'Al', work_date: '2026-12-02', seconds: 7200, basis: 'timed', ...over })
const clockedRow = (over: Record<string, unknown>) => ({ kind: 'clocked', bid_id: 'bid-1', user_id: 'u1', person_id: 'p1', person_name: 'Al', work_date: isoDate(1200), seconds: 10800, basis: 'clocked', ...over })

beforeEach(() => __resetRecordedHoursTableForTests())

describe('officeHourRate', () => {
  it('is the office rate for a person paid two rates, else the one rate, and 0 for no pay row', () => {
    expect(officeHourRate({ hourly_wage: 10, office_hourly_wage: 8, is_salary: false })).toBe(8)
    expect(officeHourRate({ hourly_wage: 10, office_hourly_wage: null, is_salary: false })).toBe(10)
    // A salaried person is never paid two rates.
    expect(officeHourRate({ hourly_wage: 10, office_hourly_wage: 8, is_salary: true })).toBe(10)
    expect(officeHourRate(undefined)).toBe(0)
  })
})

describe('loadBidLaborWithHours', () => {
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
        get_bids_by_ids: [bidOne, { id: 'bid-2', bid_number: 'B8', project_name: 'Mill', address: '' }],
        list_bid_hours: [
          splitRow({}),
          splitRow({ person_id: 'p2', person_name: 'Bo', user_id: 'u2', seconds: 1800, basis: 'seen_only', work_date: '2026-11-20' }),
          splitRow({ bid_id: 'bid-2', seconds: 3600 }),
          // The clocked kind is the crew rows' own rule: a reader of crew rows does not take it twice.
          clockedRow({}),
        ],
      },
    )
    const rows = await loadBidLaborWithHours(supabase)
    const one = rows.find((r) => r.bidId === 'bid-1')!
    expect(one.manHours).toBeCloseTo(3 + 2 + 0.5, 6)
    expect(one.bidCost).toBeCloseTo(3 * 10 + 2 * 8 + 0.5 * 20, 6)
    expect(one.splitHours).toBeCloseTo(2.5, 6)
    expect(one.splitCost).toBeCloseTo(26, 6)
    expect(one.seenOnlyDays).toBe(1)
    expect([...one.people].sort()).toEqual(['Al', 'Bo'])
    // A bid with hours from the database alone gets its name and comes after the page's own.
    const two = rows.find((r) => r.bidId === 'bid-2')!
    expect([two.bidNumber, two.manHours, two.bidCost, two.splitHours, two.seenOnlyDays]).toEqual(['B8', 1, 8, 1, 0])
    expect(rows.map((r) => r.bidId)).toEqual(['bid-1', 'bid-2'])
  })

  it('leaves what the page worked out as it was: the split is added on top, to the cent', async () => {
    const tables = {
      bids: [{ id: 'bid-1' }],
      people_crew_bids: [{ work_date: isoDate(1200), person_name: 'Al', person_id: 'p1', bid_assignments: [{ bid_id: 'bid-1', pct: 50 }] }],
      people_hours: [{ person_name: 'Al', person_id: 'p1', work_date: isoDate(1200), hours: 4 }],
      people_pay_config: [{ person_name: 'Al', person_id: 'p1', hourly_wage: 10, office_hourly_wage: null }],
    }
    const rpcs = { list_people_pay_flags: payFlagsRpc, get_bids_by_ids: [bidOne] }
    const before = await loadTeamLaborDataForBids(makeFakeSupabase(tables, rpcs))
    const after = await loadBidLaborWithHours(makeFakeSupabase(tables, { ...rpcs, list_bid_hours: [splitRow({ seconds: 5400 })] }))
    expect([before[0]!.manHours, before[0]!.bidCost]).toEqual([2, 20])
    expect([after[0]!.manHours, after[0]!.bidCost, after[0]!.splitHours, after[0]!.splitCost]).toEqual([3.5, 35, 1.5, 15])
    expect(after[0]!.breakdown).toEqual([{ personName: 'Al', hours: 3.5, cost: 35 }])
  })

  it('gives a reader of no crew row and no wage both kinds of hours, with no dollars', async () => {
    const supabase = makeFakeSupabase(
      { bids: [{ id: 'bid-1' }], people_crew_bids: [], people_hours: [], people_pay_config: [] },
      {
        list_people_pay_flags: payFlagsRpc,
        get_bids_by_ids: [bidOne],
        list_bid_hours: [splitRow({}), clockedRow({ user_id: null, work_date: '2026-11-10', seconds: 14400 })],
      },
    )
    const rows = await loadBidLaborWithHours(supabase)
    expect(rows).toHaveLength(1)
    expect([rows[0]!.bidNumber, rows[0]!.manHours, rows[0]!.bidCost, rows[0]!.splitHours, rows[0]!.splitCost]).toEqual(['B7', 6, 0, 2, 0])
    expect(rows[0]!.breakdown).toEqual([{ personName: 'Al', hours: 6, cost: 0 }])
  })

  it('does not take the clocked kind twice for a reader of crew rows whose rows name no bid', async () => {
    const supabase = makeFakeSupabase(
      {
        bids: [{ id: 'bid-1' }],
        people_crew_bids: [{ work_date: isoDate(1200), person_name: 'Al', person_id: 'p1', bid_assignments: [] }],
        people_hours: [],
        people_pay_config: [{ person_name: 'Al', person_id: 'p1', hourly_wage: 10, office_hourly_wage: null }],
      },
      { list_people_pay_flags: payFlagsRpc, get_bids_by_ids: [bidOne], list_bid_hours: [clockedRow({})] },
    )
    expect(await loadBidLaborWithHours(supabase)).toEqual([])
  })

  it('leaves out a bid the reader cannot name', async () => {
    const supabase = makeFakeSupabase(
      { bids: [{ id: 'bid-9' }], people_crew_bids: [], people_hours: [], people_pay_config: [] },
      { list_people_pay_flags: payFlagsRpc, get_bids_by_ids: [], list_bid_hours: [splitRow({ bid_id: 'bid-9' })] },
    )
    expect(await loadBidLaborWithHours(supabase)).toEqual([])
  })

  it('draws the clocked labor it drew before when the read of hours fails', async () => {
    const base = makeFakeSupabase(
      {
        bids: [{ id: 'bid-1' }],
        people_crew_bids: [{ work_date: isoDate(1200), person_name: 'Al', person_id: 'p1', bid_assignments: [{ bid_id: 'bid-1', pct: 50 }] }],
        people_hours: [{ person_name: 'Al', person_id: 'p1', work_date: isoDate(1200), hours: 4 }],
        people_pay_config: [{ person_name: 'Al', person_id: 'p1', hourly_wage: 10 }],
      },
      { list_people_pay_flags: payFlagsRpc, get_bids_by_ids: [bidOne] },
    )
    const supabase = { ...base, rpc: (name: string) => (name === 'list_bid_hours' ? Promise.resolve({ data: null, error: { message: 'function not found' } }) : (base as unknown as { rpc: (n: string) => unknown }).rpc(name)) } as unknown as SupabaseClient
    const rows = await loadBidLaborWithHours(supabase)
    expect([rows[0]!.manHours, rows[0]!.bidCost, rows[0]!.splitHours]).toEqual([2, 20, 0])
  })
})

describe('loadBidHoursForOpenBids', () => {
  it('asks for the bids the reader can open and answers none when the read fails', async () => {
    const asked: unknown[] = []
    const base = makeFakeSupabase({ bids: [{ id: 'bid-1' }, { id: 'bid-2' }] }, {})
    const supabase = { ...base, rpc: (name: string, args: unknown) => { asked.push([name, args]); return Promise.resolve({ data: [splitRow({})], error: null }) } } as unknown as SupabaseClient
    const rows = await loadBidHoursForOpenBids(supabase)
    expect(asked).toEqual([['list_bid_hours', { p_bid_ids: ['bid-1', 'bid-2'] }]])
    expect(rows).toHaveLength(1)
    const failing = { from: () => { throw new Error('offline') } } as unknown as SupabaseClient
    expect(await loadBidHoursForOpenBids(failing)).toEqual([])
  })
})
