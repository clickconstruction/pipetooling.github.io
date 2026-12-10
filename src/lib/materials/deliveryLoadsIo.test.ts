/**
 * The reads and the write behind Materials → Deliveries (punch list #502, PR 2), over a made-up database: which
 * tables are read and with which ids, that nothing is read for a list of no ids, the loads that come out, and what
 * Set the day sends. The rules that turn rows into loads are `deliveryLoads.test.ts`. Every name and number is made up.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Row = Record<string, unknown>
type Call = { table: string; op: 'select' | 'update'; patch?: Row; filters: Array<[string, ...unknown[]]> }

const db = vi.hoisted(() => ({ tables: {} as Record<string, Array<Record<string, unknown>>>, updated: {} as Record<string, Array<Record<string, unknown>>>, calls: [] as Call[] }))

vi.mock('../supabase', () => {
  /** A query that answers like PostgREST for what the reader uses: `eq`, `in`, the order, a page, and an update's rows. */
  const from = (table: string) => {
    const call: Call = { table, op: 'select', filters: [] }
    db.calls.push(call)
    let page: [number, number] | null = null
    const filter = (name: string) => (...args: unknown[]) => {
      call.filters.push([name, ...args])
      return query
    }
    const answer = () => {
      if (call.op === 'update') return { data: db.updated[table] ?? [], error: null, status: 200 }
      let rows = db.tables[table] ?? []
      for (const [name, column, value] of call.filters) {
        if (name === 'eq') rows = rows.filter((r) => r[column as string] === value)
        if (name === 'in') rows = rows.filter((r) => (value as unknown[]).includes(r[column as string]))
      }
      return { data: page ? rows.slice(page[0], page[1] + 1) : rows, error: null, status: 200 }
    }
    const query: Record<string, unknown> = {
      select: () => query,
      update: (patch: Row) => {
        call.op = 'update'
        call.patch = patch
        return query
      },
      eq: filter('eq'),
      in: filter('in'),
      or: filter('or'),
      not: filter('not'),
      is: filter('is'),
      order: filter('order'),
      range: (a: number, b: number) => {
        page = [a, b]
        return query
      },
      then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => Promise.resolve(answer()).then(resolve, reject),
    }
    return query
  }
  return { supabase: { from } }
})

import { deliveriesByDay } from './deliveriesByDay'
import { DELIVERY_LINES_GONE, DELIVERY_NO_WRITE, DELIVERY_WAIT_GONE, supabaseDeliveryLoadsIo as io } from './deliveryLoadsIo'

const TODAY = '2026-12-08'
const tablesRead = () => db.calls.filter((c) => c.op === 'select').map((c) => c.table).sort()
const filterOf = (table: string, name: string) => db.calls.find((c) => c.table === table)?.filters.find((f) => f[0] === name)

beforeEach(() => {
  db.tables = {}
  db.updated = {}
  db.calls = []
})

describe('the read', () => {
  it('with no wait and no ordered line, reads the three lists and nothing behind them', async () => {
    expect(await io.read(TODAY)).toEqual([])
    expect(tablesRead()).toEqual(['bid_procurement_items', 'gc_schedule_waits', 'supply_houses'])
  })

  it('asks for what is not in, or came today', async () => {
    await io.read(TODAY)
    expect(filterOf('gc_schedule_waits', 'eq')).toEqual(['eq', 'kind', 'delivery'])
    expect(filterOf('gc_schedule_waits', 'or')).toEqual(['or', 'done_on.is.null,done_on.eq.2026-12-08'])
    expect(filterOf('bid_procurement_items', 'not')).toEqual(['not', 'ordered_on', 'is', null])
    expect(filterOf('bid_procurement_items', 'or')).toEqual(['or', 'delivered_on.is.null,delivered_on.eq.2026-12-08'])
  })

  it('refuses a today that is not a day, since it goes into a filter', async () => {
    await expect(io.read('today')).rejects.toThrow(/today’s date/)
    expect(db.calls).toEqual([])
  })

  it('a delivery wait and an ordered line come out as two loads, each with its job, what it holds and its rep', async () => {
    db.tables = {
      supply_houses: [{ id: 'h-lark', name: 'Larkspur Supply' }, { id: 'h-pecan', name: 'Pecan Supply Co' }],
      gc_schedule_waits: [{ id: 'w1', project_id: 'proj-cedar', kind: 'delivery', title: 'Cast iron, level 2', who: 'Larkspur Supply', package_id: 'pkg-plumb', asked_on: '2026-12-01', expected_on: TODAY, shipped_on: null, done_on: null }],
      gc_schedule_wait_holds: [{ wait_id: 'w1', activity_id: 'bar-rough' }, { wait_id: 'w-other', activity_id: 'bar-far' }],
      gc_projects: [{ project_id: 'proj-cedar', billing_job_id: 'job-cedar', closed_on: null, lost_on: null }],
      projects: [{ id: 'proj-cedar', name: 'Cedar Hollow Lofts' }, { id: 'proj-far', name: 'Another job' }],
      gc_schedule_activities: [{ id: 'bar-rough', start: '2026-12-09', label: null, kind: 'line', package_id: 'pkg-plumb' }, { id: 'bar-far', start: '2026-12-01', label: 'Far away', kind: 'added', package_id: null }],
      gc_trade_packages: [{ id: 'pkg-plumb', trade: 'Plumbing' }],
      gc_scope_items: [{ id: 'bar-rough', label: 'Rough-in, level 2' }],
      gc_sow_lines: [],
      bid_procurement_items: [{ id: 'l1', bid_id: 'bid-1', label: '', tag: 'WH-1', part_key: null, po_ref: 'PO-118', stage: 'trim_set', ordered_on: '2026-12-03', expected_on: '2026-12-10', delivered_on: null, sort_order: 0, created_at: '2026-12-03T15:00:00Z' }],
      jobs_ledger: [{ id: 'job-tam', bid_id: 'bid-1', hcp_number: '', click_number: '9002', job_name: 'Tamarack Court', created_at: '2026-11-01T15:00:00Z' }],
      jobs_ledger_fixtures: [{ id: 'fx-trim', job_id: 'job-tam', name: 'Trim', stage_kind: 'order' }],
      job_stage_windows: [{ id: 'win-1', job_id: 'job-tam', fixture_id: 'fx-trim', window_start: '2026-12-14' }],
      bid_submittals: [{ id: 'rev-1', bid_id: 'bid-1', rev_number: 1 }],
      bid_submittal_items: [{ id: 'i1', submittal_id: 'rev-1', tag: 'WH-1', supply_house_id: 'h-pecan', submitted_manufacturer: 'Brightwell', submitted_model: 'BW-50', submitted_label: null, specified_manufacturer: null, specified_model: null, specified_description: null }],
      job_supply_house_accounts: [{ id: 'acc-1', job_id: 'job-cedar', supply_house_id: 'h-lark', rep_contact_id: 'c-rep' }],
      supply_house_contacts: [
        { id: 'c-rep', supply_house_id: 'h-lark', name: 'Dana Whitlow', phone: '(512) 555-0142', is_default: false, archived_at: null },
        { id: 'c-desk', supply_house_id: 'h-pecan', name: 'Counter desk', phone: '512-555-0100', is_default: true, archived_at: null },
      ],
    }
    const loads = await io.read(TODAY)
    expect(loads).toEqual([
      {
        id: 'wait:w1',
        source: 'wait',
        title: 'Cast iron, level 2',
        job: 'Cedar Hollow Lofts',
        jobId: 'job-cedar',
        projectId: 'proj-cedar',
        lineIds: [],
        from: 'Larkspur Supply',
        orderedOn: '2026-12-01',
        expectedOn: TODAY,
        shippedOn: null,
        arrival: null,
        holds: [{ name: 'Plumbing · Rough-in, level 2', start: '2026-12-09' }],
        rep: { name: 'Dana Whitlow', phone: '(512) 555-0142' },
      },
      {
        id: 'order:l1',
        source: 'order',
        title: 'Brightwell BW-50',
        job: '9002 · Tamarack Court',
        jobId: 'job-tam',
        projectId: null,
        lineIds: ['l1'],
        from: 'Pecan Supply Co',
        orderedOn: '2026-12-03',
        expectedOn: '2026-12-10',
        shippedOn: null,
        arrival: null,
        holds: [{ name: 'Trim Set', start: '2026-12-14' }],
        rep: { name: 'Counter desk', phone: '512-555-0100' },
      },
    ])
    expect(deliveriesByDay(loads, TODAY).map((s) => s.key)).toEqual(['call', 'day:2026-12-10'])
    // Only the bars the waits hold, and only the rows of the bid's own submittals, are asked for.
    expect(filterOf('gc_schedule_activities', 'in')).toEqual(['in', 'id', ['bar-rough']])
    expect(filterOf('bid_submittal_items', 'in')).toEqual(['in', 'submittal_id', ['rev-1']])
    expect(filterOf('supply_house_contacts', 'in')).toEqual(['in', 'supply_house_id', ['h-lark', 'h-pecan']])
    // No line is a part's line, so the parts are not read.
    expect(tablesRead()).not.toContain('bid_submittal_item_parts')
  })

  it('a line typed by hand names itself, so no submittal is read for it', async () => {
    db.tables = { bid_procurement_items: [{ id: 'l1', bid_id: 'bid-1', label: 'Backflow preventers', tag: null, part_key: null, po_ref: '', stage: null, ordered_on: '2026-12-03', expected_on: null, delivered_on: null, sort_order: 0, created_at: '2026-12-03T15:00:00Z' }] }
    const loads = await io.read(TODAY)
    expect(loads.map((l) => [l.title, l.job, l.rep])).toEqual([['Backflow preventers', '', null]])
    // The bid is read too, since no job came back for it: its number and name stand in (finding 1085).
    expect(tablesRead()).toEqual(['bid_procurement_items', 'bids', 'gc_schedule_waits', 'jobs_ledger', 'supply_houses'])
  })
})

describe('Set the day', () => {
  const waitLoad = { id: 'wait:w1', source: 'wait' as const, title: 'Cast iron, level 2', job: 'Cedar Hollow Lofts', jobId: null, projectId: 'proj-cedar', lineIds: [], from: '', orderedOn: null, expectedOn: TODAY, shippedOn: null, arrival: null, holds: [], rep: null }
  const orderLoad = { ...waitLoad, id: 'order:l1', source: 'order' as const, projectId: null, lineIds: ['l1', 'l2'] }

  it('a wait: its expected day, on its project, as the Schedule window\'s own step', async () => {
    db.updated = { gc_schedule_waits: [{ id: 'w1' }] }
    await io.setDay(waitLoad, '2026-12-11')
    expect(db.calls).toEqual([{ table: 'gc_schedule_waits', op: 'update', patch: { expected_on: '2026-12-11' }, filters: [['eq', 'project_id', 'proj-cedar'], ['eq', 'id', 'w1']] }])
  })

  it('an order: the expected day of every line of the load', async () => {
    db.updated = { bid_procurement_items: [{ id: 'l1' }, { id: 'l2' }] }
    await io.setDay(orderLoad, '2026-12-11')
    expect(db.calls).toEqual([{ table: 'bid_procurement_items', op: 'update', patch: { expected_on: '2026-12-11' }, filters: [['in', 'id', ['l1', 'l2']]] }])
  })

  it('a row that is gone, or not this person\'s to change, is said in words', async () => {
    await expect(io.setDay(waitLoad, '2026-12-11')).rejects.toThrow(DELIVERY_WAIT_GONE)
    db.updated = { bid_procurement_items: [{ id: 'l1' }] }
    await expect(io.setDay(orderLoad, '2026-12-11')).rejects.toThrow(DELIVERY_LINES_GONE)
  })

  it('a load with nothing to write to sends nothing', async () => {
    await expect(io.setDay({ ...waitLoad, projectId: null }, '2026-12-11')).rejects.toThrow(DELIVERY_NO_WRITE)
    expect(db.calls).toEqual([])
  })
})
