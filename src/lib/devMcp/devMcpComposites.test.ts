import { describe, expect, it } from 'vitest'
import { ALL_ROWS_MAX, BID_LISTS, BID_MORE, bidPartsRefusal, shortBidReply, findBid, findCustomer, findJob, findPerson, getBid, getCustomer, getJob, getOnSite, jobNumberOf, onSiteBoxCode, readAllRows, readOnSiteMovements, type Reader, type Row, type RowsQuery } from '../../../supabase/functions/_shared/devMcpComposites'
import { boxCode } from '../materials/labels'
import { ADD_COUNT_NOTE, boxCountDue, containerLines, lastCountedAt, linesOf, type Movement } from '../materials/onSite'
import { effectiveJobLedgerNumber } from '../ledgerDisplayPrefixes'
import { catalogReader, noErrors } from './catalogReader'
import { jobCardChargesCountedFromLines, mercuryLinesFromRows } from '../../../supabase/functions/_shared/jobMaterialsCostLines'
import { buildJobProfitSummary } from '../../../supabase/functions/_shared/jobProfitSummary'
import { jobSubLaborInputsFromRows } from '../../../supabase/functions/_shared/jobSubLaborInputs'
import { overheadPartsAccountingBucketFromDefaultKey } from '../overheadPartsAccountingBuckets'

const JOB = '0e4dcd2b-a524-4056-b93c-16713041a6e7'
const CUSTOMER = '11111111-2222-4333-8444-555555555555'
const BID = '99999999-2222-4333-8444-555555555555'

describe('dev-mcp composites', () => {
  it('reads a job number the way the app does', () => {
    for (const [h, c] of [['1031', ''], ['', '1032'], [null, ' 7 '], ['A', 'B'], [null, null]] as const) expect(jobNumberOf(h, c)).toBe(effectiveJobLedgerNumber(h, c))
  })

  it('every read the resolvers make is one the door accepts', async () => {
    const reader = catalogReader({})
    await findJob(reader, 'J1032')
    await findBid(reader, 'b482')
    await findCustomer(reader, 'Acme (North), Inc*')
    await findPerson(reader, 'Rob')
    expect(reader.asked).toContain('rpc:search_jobs_ledger')
    expect(reader.asked).toContain('rows:users')
  })

  it('get_job: every read is accepted, and the money is the Job window kernels over those rows', async () => {
    const reader = catalogReader({
      rows: {
        jobs_ledger: [{ id: JOB, hcp_number: '', click_number: '1032', job_name: 'ZZ TEST', status: 'working', revenue: 1200, payments_made: 1, service_type_id: 'st1', materials: [{ description: 'permit', amount: '50' }], invoices: [], payments: [{ invoice_id: null, amount: 1, paid_on: '2026-09-19' }], team: [{ users: { name: 'Al', role: 'helpers' } }] }],
        service_types: [{ id: 'st1', ledger_job_prefix: null, ledger_bid_prefix: 'B' }],
        supply_house_invoice_job_allocations: [{ pct: 50, supply_house_invoices: { invoice_number: 'S1', invoice_date: '2026-09-01', amount: 200, is_paid: false, on_job_account: true, supply_houses: { name: 'Morrison' } } }],
        mercury_transaction_job_allocations: [{ id: 'a1', amount: -40, note: null, mercury_transactions: { posted_at: '2026-09-02', counterparty_name: 'HD', raw: null } }],
        people_labor_jobs: [{ id: 'sheet1', job_number: '1032', labor_rate: 50, distance_miles: 0 }],
        people_labor_job_items: [{ job_id: 'sheet1', count: 2, hrs_per_unit: 3, is_fixed: false, labor_rate: null, direct_labor_amount: null }],
        app_settings: [{ key: 'drive_mileage_cost', value_num: 0.7 }],
      },
      rpc: {
        get_invoice_amounts_for_jobs: [{ job_id: JOB, invoice_amount: '100' }],
        list_tally_parts_with_po: [{ id: 't1', job_id: JOB, quantity: 2, part_id: 'p', price_at_time: 10 }, { id: 't2', job_id: 'other', quantity: 9, part_id: 'p', price_at_time: 99 }],
        get_man_hours_by_job: [{ job_id: JOB, man_hours: 6 }, { job_id: 'other', man_hours: 1 }],
      },
    })
    const out = (await getJob(reader, JOB, '2026-09-20')) as Record<string, unknown>
    expect(noErrors(out)).toEqual([])
    const job = out.job as Record<string, unknown>
    expect(job.label).toBe('J1032')
    expect(job.team).toEqual(['Al'])
    expect(job).not.toHaveProperty('materials')
    const money = out.money as { parts: Record<string, number>; profit: { partsCost: number; laborCost: number; totalBill: number; profit: number } }
    expect(money.parts).toEqual({ supply_invoices: 100, card_charges: 40, tally_parts: 20, other_charges: 50 })
    expect(money.profit.partsCost).toBe(210)
    expect(money.profit.laborCost).toBe(300)
    expect(money.profit.profit).toBe(1200 - 210 - 300)
    expect(out.hours).toEqual([{ job_id: JOB, man_hours: 6 }])
  })

  it('get_job: a failed cost source is reported in place and takes only the money with it', async () => {
    const reader = catalogReader({ rows: { jobs_ledger: [{ id: JOB, click_number: '1032', revenue: 10, materials: [], invoices: [], payments: [], team: [] }] } })
    const rows = reader.rows
    reader.rows = async (table, q) => {
      if (table === 'mercury_transaction_job_allocations') throw new Error('timeout')
      return rows(table, q)
    }
    const out = (await getJob(reader, JOB, '2026-09-20')) as Record<string, unknown>
    expect((out.money as { error: string }).error).toContain('timeout')
    expect((out.job as Record<string, unknown>).label).toBe('J1032')
  })

  it('get_job: a text ref that matches several jobs asks for one id', async () => {
    const reader = catalogReader({ rpc: { search_jobs_ledger: [{ id: 'a', click_number: '10', job_name: 'A' }, { id: 'b', click_number: '100', job_name: 'B' }] } })
    const out = (await getJob(reader, 'test', '2026-09-20')) as { refused: string }
    expect(out.refused).toContain('matches 2 jobs')
  })

  it('get_customer and get_bid: every read is accepted; the bid says where its total is not', async () => {
    const reader = catalogReader({
      rows: {
        customers: [{ id: CUSTOMER, name: 'Acme' }],
        bids: [{ id: BID, bid_number: '482', service_type_id: 'st1', project_name: 'Tower' }],
        service_types: [{ id: 'st1', ledger_job_prefix: 'J', ledger_bid_prefix: null }],
        jobs_ledger: [{ id: JOB, click_number: '1032', hcp_number: '', status: 'working', revenue: 100, payments_made: 0, service_type_id: 'st1', invoices: [], payments: [] }],
      },
    })
    const customer = (await getCustomer(reader, CUSTOMER, '2026-09-20')) as Record<string, unknown>
    expect(noErrors(customer)).toEqual([])
    expect((customer.jobs as Row[])[0]).toMatchObject({ label: 'J1032' })
    expect((customer.jobs as Row[])[0]).not.toHaveProperty('invoices')
    const bid = (await getBid(reader, BID)) as Record<string, unknown>
    expect(noErrors(bid)).toEqual([])
    expect((bid.bid as Row).label).toBe('B482')
    expect(bid.totals).toMatchObject({ priced_revenue_usd: null, words: expect.stringContaining('No pricing') })
  })
})

/**
 * A door over one table's rows that answers as PostgREST does: the `eq` / `in` / `gt` / `gte` filters, the order, and the
 * door's own cut at 200 rows a read (`clampLimit`). What the catalog reader checks, this one serves.
 */
function pagingReader(rowsByTable: Record<string, Row[]>, base: Reader): Reader & { reads: Record<string, number> } {
  const reads: Record<string, number> = {}
  return {
    reads,
    rpc: base.rpc,
    rows: async (table: string, query: RowsQuery) => {
      await base.rows(table, query)
      reads[table] = (reads[table] ?? 0) + 1
      let rows = [...(rowsByTable[table] ?? [])]
      for (const f of query.filters ?? []) {
        if (f.op === 'eq') rows = rows.filter((r) => r[f.column] === f.value)
        else if (f.op === 'in') rows = rows.filter((r) => (f.value as unknown[]).includes(r[f.column]))
        else if (f.op === 'gt') rows = rows.filter((r) => String(r[f.column]) > String(f.value))
        else if (f.op === 'gte') rows = rows.filter((r) => String(r[f.column]) >= String(f.value))
        else throw new Error(`pagingReader: no ${f.op}`)
      }
      for (const o of [...(query.order ?? [])].reverse()) rows.sort((a, b) => (String(a[o.column]) < String(b[o.column]) ? -1 : String(a[o.column]) > String(b[o.column]) ? 1 : 0) * (o.ascending === false ? -1 : 1))
      return rows.slice(0, Math.min(query.limit ?? 50, 200))
    },
  }
}

const pad = (n: number) => String(n).padStart(4, '0')

describe('the reads a big job outgrows (v2.6463)', () => {
  it('readAllRows takes every row a page at a time in key order, none twice, none skipped', async () => {
    const rows = Array.from({ length: 498 }, (_, i) => ({ id: `a${pad((i * 37) % 498)}`, job_id: JOB, amount: -1 }))
    const reader = pagingReader({ mercury_transaction_job_allocations: rows }, catalogReader({}))
    const read = await readAllRows(reader, 'mercury_transaction_job_allocations', { select: 'id,amount', filters: [{ column: 'job_id', op: 'eq', value: JOB }] })
    expect(read.capped).toBe(false)
    expect(read.rows).toHaveLength(498)
    expect(new Set(read.rows.map((r) => r.id)).size).toBe(498)
    expect(reader.reads.mercury_transaction_job_allocations).toBe(3)
  })

  it('a read that reaches the cap stops and says so; a select without the key cannot page', async () => {
    const rows = Array.from({ length: 450 }, (_, i) => ({ id: `a${pad(i)}`, job_id: JOB }))
    const reader = pagingReader({ mercury_transaction_job_allocations: rows }, catalogReader({}))
    const capped = await readAllRows(reader, 'mercury_transaction_job_allocations', { select: 'id', filters: [] }, 'id', 400)
    expect(capped).toMatchObject({ capped: true })
    expect(capped.rows).toHaveLength(400)
    const keyless = pagingReader({ mercury_transaction_job_allocations: rows.map(({ job_id }) => ({ job_id, amount: -1 })) }, catalogReader({}))
    await expect(readAllRows(keyless, 'mercury_transaction_job_allocations', { select: 'amount', filters: [] })).rejects.toThrow('cannot page')
    expect(ALL_ROWS_MAX).toBe(5000)
    expect(reader.reads.mercury_transaction_job_allocations).toBe(3) // two full pages, then the look past them that found a row
  })

  it('a read of exactly the cap is whole, not capped: a full last page is followed by one look past it (v2.6488)', async () => {
    const rows = Array.from({ length: 400 }, (_, i) => ({ id: `a${pad(i)}`, job_id: JOB }))
    const reader = pagingReader({ mercury_transaction_job_allocations: rows }, catalogReader({}))
    const read = await readAllRows(reader, 'mercury_transaction_job_allocations', { select: 'id', filters: [] }, 'id', 400)
    expect(read.capped).toBe(false)
    expect(read.rows).toHaveLength(400)
    expect(reader.reads.mercury_transaction_job_allocations).toBe(3) // two full pages, then the look past them that found none
    // Through get_job: exactly ALL_ROWS_MAX card lines are counted whole, with no "stopped read" over the totals.
    const header = { id: JOB, click_number: '1032', revenue: 100000, materials: [], invoices: [], payments: [], team: [] }
    const card = Array.from({ length: ALL_ROWS_MAX }, (_, i) => ({ id: `c${pad(i)}`, job_id: JOB, amount: -2, note: null, mercury_transaction_id: `t${i}`, mercury_transactions: { posted_at: '2026-09-02', counterparty_name: 'HD', amount: -2 } }))
    const job = pagingReader({ jobs_ledger: [header], service_types: [], mercury_transaction_job_allocations: card, supply_house_invoice_job_allocations: [], people_labor_jobs: [], people_labor_job_items: [], app_settings: [] }, catalogReader({ rows: { jobs_ledger: [header] }, rpc: { get_invoice_amounts_for_jobs: [] } }))
    const out = (await getJob(job, JOB, '2026-09-20')) as Record<string, unknown>
    expect(noErrors(out)).toEqual([])
    const money = out.money as { counts: Record<string, number>; parts: Record<string, number>; stopped_reads?: string[] }
    expect(money.counts.card_lines).toBe(ALL_ROWS_MAX)
    expect(money.parts.card_charges).toBe(2 * ALL_ROWS_MAX)
    expect(money).not.toHaveProperty('stopped_reads')
  })

  it('get_job counts every card line, supply invoice and sheet item past the door’s 200', async () => {
    const card = Array.from({ length: 498 }, (_, i) => ({ id: `c${pad(i)}`, job_id: JOB, amount: -2, note: null, mercury_transaction_id: `t${i}`, mercury_transactions: { posted_at: '2026-09-02', counterparty_name: 'HD', amount: -2 } }))
    const supply = Array.from({ length: 230 }, (_, i) => ({ invoice_id: `i${pad(i)}`, job_id: JOB, pct: 100, supply_house_invoices: { invoice_number: `S${i}`, invoice_date: '2026-09-01', amount: 10, is_paid: true, on_job_account: false, supply_houses: { name: 'Morrison' } } }))
    const sheets = Array.from({ length: 120 }, (_, i) => ({ id: `s${pad(i)}`, job_ledger_id: JOB, job_number: '1032', labor_rate: 50, distance_miles: 0 }))
    const items = sheets.flatMap((s, i) => [0, 1].map((k) => ({ id: `it${pad(i)}${k}`, job_id: s.id, count: 1, hrs_per_unit: 1, is_fixed: false, labor_rate: null, direct_labor_amount: null })))
    const base = catalogReader({
      rows: { jobs_ledger: [{ id: JOB, click_number: '1032', revenue: 100000, materials: [], invoices: [], payments: [], team: [] }] },
      rpc: { get_invoice_amounts_for_jobs: [{ job_id: JOB, invoice_amount: '2300' }] },
    })
    const reader = pagingReader({ jobs_ledger: [{ id: JOB, click_number: '1032', revenue: 100000, materials: [], invoices: [], payments: [], team: [] }], service_types: [], mercury_transaction_job_allocations: card, supply_house_invoice_job_allocations: supply, people_labor_jobs: sheets, people_labor_job_items: items, app_settings: [] }, base)
    const out = (await getJob(reader, JOB, '2026-09-20')) as Record<string, unknown>
    expect(noErrors(out)).toEqual([])
    const money = out.money as { parts: Record<string, number>; counts: Record<string, number>; profit: { laborCost: number }; stopped_reads?: string[] }
    expect(money.counts).toMatchObject({ card_lines: 498, supply_invoice_lines: 230, sub_labor_sheets: 120 })
    expect(money.parts.card_charges).toBe(996)
    expect(money.profit.laborCost).toBe(120 * 2 * 50)
    expect(money).not.toHaveProperty('stopped_reads')
    // the sheet items go in reads of a hundred sheets, each one paged
    expect(reader.reads.people_labor_job_items).toBe(2 + 1)
  })
})

describe('get_job counts the card charges as the Job window does (v2.6468)', () => {
  const tx = (i: number) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`
  const IT_LABEL = 'aaaaaaaa-0000-4000-8000-000000000001'
  const FUEL_LABEL = 'aaaaaaaa-0000-4000-8000-000000000002'
  const line = (i: number, amount: number) => ({ id: `c${pad(i)}`, job_id: JOB, amount, note: null, mercury_transaction_id: tx(i), mercury_transactions: { posted_at: '2026-09-02', counterparty_name: 'HD', amount } })
  // A purchase that counts, an Internal Transfer, a charge also on a supply-house invoice, a fuel charge that counts, a refund that nets.
  const card = [line(1, -100), line(2, -40), line(3, -25), line(4, -10), line(5, 15)]
  const tables = {
    jobs_ledger: [{ id: JOB, click_number: '1032', revenue: 1000, materials: [{ description: 'permit', amount: '50' }], invoices: [], payments: [], team: [] }],
    service_types: [],
    mercury_transaction_job_allocations: card,
    mercury_transaction_drag_sort_assignments: [{ mercury_transaction_id: tx(2), label_id: IT_LABEL }, { mercury_transaction_id: tx(4), label_id: FUEL_LABEL }, { mercury_transaction_id: tx(9), label_id: IT_LABEL }],
    mercury_drag_sort_labels: [{ id: IT_LABEL, default_key: 'internal_transfers' }, { id: FUEL_LABEL, default_key: 'fuel_gas' }],
    mercury_transaction_supply_house_invoice_links: [{ id: 'l1', mercury_transaction_id: tx(3) }, { id: 'l2', mercury_transaction_id: tx(9) }],
    supply_house_invoice_job_allocations: [],
    people_labor_jobs: [],
    app_settings: [],
  }
  const rpc = { get_invoice_amounts_for_jobs: [{ job_id: JOB, invoice_amount: '200' }] }
  type CardRule = { attached: number; internal_transfer: { lines: number; cost: number }; invoice_linked: { lines: number; cost: number }; counted: number; note?: string }
  type Money = { parts: Record<string, number>; profit: ReturnType<typeof buildJobProfitSummary>; card_rule: CardRule }

  it('leaves out an Internal Transfer and counts a charge also on an invoice once, so its profit is the window’s', async () => {
    const reader = pagingReader(tables, catalogReader({ rpc }))
    const out = (await getJob(reader, JOB, '2026-09-20')) as Record<string, unknown>
    expect(noErrors(out)).toEqual([])
    const money = out.money as Money
    expect(money.card_rule).toMatchObject({ attached: 160, internal_transfer: { lines: 1, cost: 40 }, invoice_linked: { lines: 1, cost: 25 }, counted: 95 })
    expect(money.card_rule.note).toBeUndefined()
    expect(money.parts.card_charges).toBe(95)
    // The window: the snapshot's lines and the exclusions `loadCardChargeExclusions` builds, through the same kernels.
    const exclusions = { bucketByTxId: new Map([[tx(2), overheadPartsAccountingBucketFromDefaultKey('internal_transfers')], [tx(4), overheadPartsAccountingBucketFromDefaultKey('fuel_gas')]]), invoiceLinkedTxIds: new Set([tx(3)]) }
    const windowCard = jobCardChargesCountedFromLines(mercuryLinesFromRows(card), exclusions)
    const labor = jobSubLaborInputsFromRows([], [], [])
    const windowProfit = buildJobProfitSummary({ revenue: 1000, supplyInvoiceTotal: 200, cardChargesTotal: windowCard, tallyPartsTotal: 0, otherChargesTotal: 50, ...labor })
    expect(money.parts.card_charges).toBe(windowCard)
    expect(money.profit).toEqual(windowProfit)
    expect(money.profit.partsCost).toBe(200 + 95 + 50)
  })

  it('reads the lookups in reads of a hundred transactions, each paged, and every URL fits the door', async () => {
    // 250 transactions: three reads of each lookup. An invoice link in the first and the last, an Internal Transfer in the middle one.
    const many = Array.from({ length: 250 }, (_, i) => line(i + 1, -2))
    const labelled = many.map((l) => ({ mercury_transaction_id: l.mercury_transaction_id, label_id: l.mercury_transaction_id === tx(150) ? IT_LABEL : FUEL_LABEL }))
    const links = [{ id: 'l1', mercury_transaction_id: tx(3) }, { id: 'l9', mercury_transaction_id: tx(250) }]
    const reader = pagingReader({ ...tables, mercury_transaction_job_allocations: many, mercury_transaction_drag_sort_assignments: labelled, mercury_transaction_supply_house_invoice_links: links }, catalogReader({ rpc }))
    const out = (await getJob(reader, JOB, '2026-09-20')) as Record<string, unknown>
    expect(noErrors(out)).toEqual([])
    expect((out.money as Money).card_rule).toMatchObject({ attached: 500, internal_transfer: { lines: 1, cost: 2 }, invoice_linked: { lines: 2, cost: 4 }, counted: 494 })
    expect(reader.reads.mercury_transaction_drag_sort_assignments).toBe(3)
    expect(reader.reads.mercury_transaction_supply_house_invoice_links).toBe(3)
    expect(reader.reads.mercury_drag_sort_labels).toBe(1)
  })

  it('a lookup that cannot be read counts what it would have left out, as the window does, and says so', async () => {
    const reader = pagingReader(tables, catalogReader({ rpc }))
    const rows = reader.rows
    reader.rows = async (table, q) => {
      if (table === 'mercury_transaction_supply_house_invoice_links') throw new Error('permission denied')
      return rows(table, q)
    }
    const out = (await getJob(reader, JOB, '2026-09-20')) as Record<string, unknown>
    const money = out.money as Money
    expect(money.card_rule).toMatchObject({ internal_transfer: { lines: 1, cost: 40 }, invoice_linked: { lines: 0, cost: 0 }, counted: 120 })
    expect(money.card_rule.note).toContain('supply-house invoice links could not be read (permission denied)')
    expect(money.parts.card_charges).toBe(120)
  })

  it('asks get_man_hours_by_job for the one job, on the server', async () => {
    const reader = catalogReader({ rows: { jobs_ledger: tables.jobs_ledger }, rpc: { get_man_hours_by_job: [{ job_id: JOB, man_hours: 6, person_name: 'Al' }, { job_id: 'other', man_hours: 1, person_name: 'Bo' }] } })
    const rpcRead = reader.rpc
    const asked: unknown[] = []
    reader.rpc = async (name, args, limit, filters) => {
      if (name === 'get_man_hours_by_job') asked.push(filters)
      return rpcRead(name, args, limit, filters)
    }
    const out = (await getJob(reader, JOB, '2026-09-20')) as Record<string, unknown>
    expect(asked).toEqual([[{ column: 'job_id', op: 'eq', value: JOB }]])
    expect(out.hours).toEqual([{ job_id: JOB, man_hours: 6, person_name: 'Al' }])
  })

  it('the fake door refuses a result filter on a column the RPC does not answer with, or on an argument', async () => {
    const reader = catalogReader({})
    await expect(reader.rpc('get_man_hours_by_job', {}, undefined, [{ column: 'job_name', op: 'eq', value: 'x' }])).rejects.toThrow('no column job_name')
    await expect(reader.rpc('list_job_stage_progress', { p_job_id: JOB }, undefined, [{ column: 'p_job_id', op: 'eq', value: JOB }])).rejects.toThrow('named like an argument')
  })
})

describe('read_on_site (v2.6367, punch list #209)', () => {
  const A2 = 'a2a2a2a2-0000-4000-8000-000000000a2a'
  const UNSORTED = 'c0c0c0c0-0000-4000-8000-00000000c0c0'
  const PLACE = 'd0d0d0d0-0000-4000-8000-00000000d0d0'
  const PART = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  const mv = (id: string, over: Record<string, unknown>): Row => ({ id, job_id: JOB, part_id: PART, part_name: '3/4" copper 90', manufacturer: 'Nibco', quantity: 1, reason: 'used', from_container_id: null, to_container_id: null, note: '', source: null, item_id: null, by_user_id: null, by_name: 'Mateo', ...over })
  const movements = [
    mv('m1', { reason: 'delivered', quantity: 25, at: '2026-10-24T20:30:00Z', to_container_id: UNSORTED, by_name: 'Carla', source: 'INV-10422' }),
    mv('m2', { reason: 'moved', quantity: 25, at: '2026-10-27T13:00:00Z', from_container_id: UNSORTED, to_container_id: A2 }),
    mv('m3', { reason: 'used', quantity: 11, at: '2026-10-27T15:00:00Z', from_container_id: A2 }),
    mv('m4', { reason: 'counted', quantity: 12, at: '2026-10-28T18:48:00Z', from_container_id: A2, by_name: 'Jordan' }),
    mv('m5', { reason: 'delivered', quantity: 2, at: '2026-10-29T10:00:00Z', to_container_id: UNSORTED, part_id: null, part_name: '50 gal water heater', manufacturer: null, by_name: 'the receiving robot · MCP as Stephen', source: 'INV-10500' }),
  ]
  const rows = {
    jobs_ledger: [{ id: JOB, hcp_number: '9003', click_number: '', job_name: 'ZZ Test job', job_address: '1 Test Way', service_type_id: 'st1' }],
    service_types: [{ id: 'st1', ledger_job_prefix: 'J', ledger_bid_prefix: 'B' }],
    job_places: [{ id: PLACE, job_id: JOB, name: 'Level 2', created_at: '2026-10-24T00:00:00Z' }],
    job_containers: [
      { id: UNSORTED, job_id: JOB, label: 'Unsorted', kind: 'unsorted', where_note: '', place_id: null, lat: null, lng: null, retired_at: null, created_at: '2026-10-24T20:00:00Z' },
      { id: A2, job_id: JOB, label: 'A2', kind: 'cage', where_note: 'by the north stair', place_id: PLACE, lat: 30.1, lng: -97.7, retired_at: null, created_at: '2026-10-24T21:00:00Z' },
      { id: 'b1b1b1b1-0000-4000-8000-0000000000b1', job_id: JOB, label: 'B1', kind: 'box', where_note: '', place_id: null, lat: null, lng: null, retired_at: '2026-10-30T00:00:00Z', created_at: '2026-10-25T00:00:00Z' },
    ],
    job_material_movements: movements,
  }
  type Loose = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
  it('every read is one the door accepts, and the numbers are the kernel\'s: a count resets the line, Unsorted holds what nobody put away, a shortfall reads missing', async () => {
    const reader = catalogReader({ rows })
    const out = (await getOnSite(reader, JOB, new Date('2026-11-02T17:00:00Z'))) as Loose
    expect(noErrors(out)).toEqual([])
    expect(reader.asked).toEqual(expect.arrayContaining(['rows:jobs_ledger', 'rows:job_containers', 'rows:job_places', 'rows:job_material_movements']))
    expect(out.job.label).toBe('J9003')
    expect(out.summary).toMatchObject({ containers: 1, retired: 1, lines_on_site: 2, waiting_in_unsorted: 1, due_a_count: [], missing_last_30_days: 1, ledger_rows: 5 })
    expect(out.summary.ledger_capped).toBeUndefined()
    const a2 = out.boxes.find((b: Loose) => b.container === 'A2')
    expect(a2).toMatchObject({ kind: 'cage', code: 'A2A2A2A2', place: 'Level 2', where: 'by the north stair', pinned: true, count_due: false, last_count: { at: '2026-10-28T18:48:00Z', by: 'Jordan' } })
    expect(a2.lines).toEqual([{ part: '3/4" copper 90 · Nibco', part_id: PART, on_hand: 12, last_touched: { at: '2026-10-28T18:48:00Z', by: 'Jordan' }, last_count_diff: -2, cannot_find_since_count: undefined }])
    const unsorted = out.boxes.find((b: Loose) => b.kind === 'unsorted')
    expect(unsorted.place).toBeNull()
    expect(unsorted.lines.map((l: Loose) => [l.part, l.on_hand])).toEqual([['50 gal water heater', 2]])
    expect(out.boxes.map((b: Loose) => b.container)).toEqual(['Unsorted', 'A2']) // the retired B1 is left out, Unsorted first
    expect(out.missing.counts_short).toEqual([{ container: 'A2', part: '3/4" copper 90 · Nibco', expected: 14, counted: 12, missing: 2, at: '2026-10-28T18:48:00Z', by: 'Jordan' }])
    expect(out.recent[0]).toMatchObject({ reason: 'delivered', to: 'Unsorted', by: 'the receiving robot · MCP as Stephen', source: 'INV-10500' })
    expect(out.recent).toHaveLength(5)
    // The same ledger through the screen's own kernel reads the same numbers.
    const kernel = containerLines(movements.map((r): Movement => ({ id: String(r.id), jobId: JOB, partId: (r.part_id as string | null) ?? null, partName: String(r.part_name), manufacturer: (r.manufacturer as string | null) ?? null, quantity: Number(r.quantity), reason: r.reason as Movement['reason'], fromContainerId: (r.from_container_id as string | null) ?? null, toContainerId: (r.to_container_id as string | null) ?? null, note: '', byUserId: null, byName: String(r.by_name), at: String(r.at), source: null, itemId: null })))
    expect(kernel.find((l) => l.containerId === A2)?.onHand).toBe(12)
    expect(onSiteBoxCode(A2)).toBe(boxCode(A2))
  })
  it('lists the retired boxes newest first with the screens\' own Bring back verdict: free, or the live box that carries the stencil now (v2.6406)', async () => {
    const oldA2 = { id: 'a0a0a0a0-0000-4000-8000-0000000000a0', job_id: JOB, label: 'a 2', kind: 'box', where_note: '', place_id: null, lat: null, lng: null, retired_at: '2026-10-20T00:00:00Z', created_at: '2026-10-01T00:00:00Z' }
    const out = (await getOnSite(catalogReader({ rows: { ...rows, job_containers: [...rows.job_containers, oldA2] } }), JOB, new Date('2026-11-02T17:00:00Z'))) as Loose
    expect(noErrors(out)).toEqual([])
    expect(out.summary.retired).toBe(2)
    expect(out.retired).toEqual([
      { container: 'B1', kind: 'box', id: 'b1b1b1b1-0000-4000-8000-0000000000b1', retired_at: '2026-10-30T00:00:00Z', bring_back: 'plan_container { action: bring_back }' },
      { container: 'a 2', kind: 'box', id: oldA2.id, retired_at: '2026-10-20T00:00:00Z', bring_back: 'A live cage on this job already carries a 2. Retire it first, or give it another stencil.' },
    ])
    expect(out.boxes.map((b: Loose) => b.container)).toEqual(['Unsorted', 'A2'])
    expect(out.writes).toContain('bring a retired one back')
    // Every pair the agent's door opens is named, the three newer ones too (v2.7264), each with a meaning of its own.
    for (const pair of ['plan_container → apply_container', 'plan_delivery → apply_delivery', 'plan_movement → apply_movement', 'plan_count → apply_count', 'plan_materials_move → apply_materials_move', 'plan_container_edit → apply_container_edit', 'plan_part_rename → apply_part_rename']) {
      expect(out.writes).toMatch(new RegExp(`${pair} \\([^)]+\\)`))
    }
  })
  it('a box 15 days past its count is due; a job with no boxes reads empty, not an error', async () => {
    const out = (await getOnSite(catalogReader({ rows: { ...rows, job_material_movements: movements.slice(0, 3) } }), JOB, new Date('2026-11-12T17:00:00Z'))) as Loose
    expect(out.summary.due_a_count).toEqual(['A2'])
    const empty = (await getOnSite(catalogReader({ rows: { jobs_ledger: rows.jobs_ledger, service_types: rows.service_types } }), JOB, new Date())) as Loose
    expect(noErrors(empty)).toEqual([])
    expect(empty.boxes).toEqual([])
    expect(empty.summary.containers).toBe(0)
  })
  it('reads the ledger whole when 200 rows share one stamp (a 200-line delivery) and rows follow them (v2.6488)', async () => {
    // Before v2.6488 the read paged by `at`: every page from the shared stamp on answered the same 200 rows, so the
    // loop stopped and the 150 rows after the stamp were lost with `capped` still false — a box read short.
    const mmss = (k: number) => `${String(Math.floor(k / 60)).padStart(2, '0')}:${String(k % 60).padStart(2, '0')}`
    const stampOf = (i: number) => (i < 100 ? `2026-10-01T00:${mmss(i)}Z` : i < 300 ? '2026-10-02T12:00:00Z' : `2026-10-03T00:${mmss(i - 300)}Z`)
    const all = Array.from({ length: 450 }, (_, i) => mv(`r${pad(i)}`, { at: stampOf(i), to_container_id: A2, reason: 'delivered' }))
    const reader = pagingReader({ job_material_movements: all }, catalogReader({}))
    const { movements: got, capped } = await readOnSiteMovements(reader, JOB)
    expect(got).toHaveLength(450)
    expect(new Set(got.map((m) => m.id)).size).toBe(450)
    expect(capped).toBe(false)
    expect(reader.reads.job_material_movements).toBe(3)
    // The box reads what every row put in it, through the whole composite; the boxes and places page the same way.
    const whole = pagingReader({ ...rows, job_material_movements: all }, catalogReader({}))
    const out = (await getOnSite(whole, JOB, new Date('2026-11-02T17:00:00Z'))) as Loose
    expect(noErrors(out)).toEqual([])
    expect(out.summary.ledger_rows).toBe(450)
    expect(out.summary.ledger_capped).toBeUndefined()
    expect(out.boxes.find((b: Loose) => b.container === 'A2').lines).toEqual([expect.objectContaining({ on_hand: 450, last_touched: { at: '2026-10-03T00:02:29Z', by: 'Mateo' } })])
    expect(out.recent[0].at).toBe('2026-10-03T00:02:29Z')
    expect(whole.reads.job_containers).toBe(1)
    expect(whole.reads.job_places).toBe(1)
  })
  it('a box is due a count only when it holds a line to count, as every screen rules it (v2.8687, the rule of v2.8612)', async () => {
    // Until v2.8687 the seat asked `countIsDue` alone, so an empty box past 14 days read due here and nowhere else.
    const now = new Date('2026-11-26T17:00:00Z')
    const DAYS_20 = '2026-11-06T17:00:00Z'
    const DAYS_14 = '2026-11-12T17:00:00Z'
    const YESTERDAY = '2026-11-25T17:00:00Z'
    const idOf = (label: string) => `${label.toLowerCase().repeat(4)}-0000-4000-8000-0000000000${label.toLowerCase()}`
    const box = (label: string, over: Record<string, unknown> = {}): Row => ({ id: idOf(label), job_id: JOB, label, kind: 'box', where_note: '', place_id: null, lat: null, lng: null, retired_at: null, created_at: '2026-10-01T00:00:00Z', ...over })
    const stock = (label: string, n: number) => mv(`${label}-in`, { reason: 'delivered', quantity: n, at: '2026-10-02T12:00:00Z', to_container_id: idOf(label) })
    const count = (label: string, n: number, at: string, over: Record<string, unknown> = {}) => mv(`${label}-count`, { reason: 'counted', quantity: n, at, from_container_id: idOf(label), by_name: 'Jordan', ...over })
    // One box a case: the label, its ledger, and whether the app calls it due.
    const cases: Array<{ label: string; ledger: Row[]; due: boolean; why: string }> = [
      { label: 'E1', ledger: [], due: false, why: 'empty and never counted' },
      { label: 'E2', ledger: [stock('E2', 4), count('E2', 4, DAYS_20), mv('E2-out', { reason: 'used', quantity: 4, at: '2026-11-07T12:00:00Z', from_container_id: idOf('E2') })], due: false, why: 'empty, its last count 20 days old' },
      { label: 'Z1', ledger: [stock('Z1', 3), mv('Z1-out', { reason: 'used', quantity: 3, at: '2026-10-03T12:00:00Z', from_container_id: idOf('Z1') })], due: false, why: 'its one line is used down to none, never counted' },
      { label: 'L1', ledger: [stock('L1', 6), count('L1', 6, DAYS_20)], due: true, why: 'holds a line, its last count 20 days old' },
      { label: 'L2', ledger: [stock('L2', 6), count('L2', 6, YESTERDAY)], due: false, why: 'holds a line, counted yesterday' },
      { label: 'L3', ledger: [stock('L3', 6)], due: true, why: 'holds a line, never counted' },
      { label: 'L4', ledger: [stock('L4', 6), count('L4', 6, DAYS_14)], due: true, why: 'holds a line, counted 14 days ago to the hour' },
      { label: 'C1', ledger: [stock('C1', 2), count('C1', 2, DAYS_20), mv('C1-gone', { reason: 'cannot_find', quantity: 2, at: '2026-11-07T12:00:00Z', from_container_id: idOf('C1') })], due: true, why: 'none left, a Can\'t find since its last count 20 days ago' },
      {
        label: 'A1',
        ledger: [stock('A1', 5), count('A1', 5, DAYS_20), mv('A1-add', { reason: 'delivered', quantity: 1, at: YESTERDAY, to_container_id: idOf('A1'), part_id: null, part_name: 'ZZ test tee', manufacturer: null, note: 'added on site' }), mv('A1-add-count', { reason: 'counted', quantity: 1, at: YESTERDAY, from_container_id: idOf('A1'), part_id: null, part_name: 'ZZ test tee', manufacturer: null, note: ADD_COUNT_NOTE })],
        due: true,
        why: 'counted by hand 20 days ago; a part added yesterday counts its own line only',
      },
    ]
    const UNSORTED_ROW = rows.job_containers[0] as Row
    const retired = box('R1', { retired_at: '2026-11-01T00:00:00Z' })
    const ledger = [...cases.flatMap((c) => c.ledger), stock('R1', 9), mv('u-in', { reason: 'delivered', quantity: 7, at: '2026-10-02T12:00:00Z', to_container_id: UNSORTED })]
    const out = (await getOnSite(catalogReader({ rows: { ...rows, job_containers: [UNSORTED_ROW, ...cases.map((c) => box(c.label)), retired], job_material_movements: ledger } }), JOB, now)) as Loose
    expect(noErrors(out)).toEqual([])
    const seat = Object.fromEntries(out.boxes.map((b: Loose) => [b.container, b.count_due]))
    for (const c of cases) expect(seat[c.label], `${c.label}: ${c.why}`).toBe(c.due)
    // Unsorted is the app's own row and never due, whatever it holds; a retired box is not a live box at all.
    expect(seat.Unsorted).toBe(false)
    expect(out.boxes.find((b: Loose) => b.kind === 'unsorted').lines).toHaveLength(1)
    expect(seat.R1).toBeUndefined()
    expect(out.summary.due_a_count).toEqual(['A1', 'C1', 'L1', 'L3', 'L4'])
    expect(out.summary.count_due_after_days).toBe(14)
    // The hand count is the box's last count, never the added part's own.
    expect(out.boxes.find((b: Loose) => b.container === 'A1').last_count).toEqual({ at: DAYS_20, by: 'Jordan' })
    // The same ledger through the screens' own kernel (src, never the functions' copy) gives the same answer box by box.
    const kernelRows = ledger.map((r): Movement => ({ id: String(r.id), jobId: JOB, partId: (r.part_id as string | null) ?? null, partName: String(r.part_name), manufacturer: (r.manufacturer as string | null) ?? null, quantity: Number(r.quantity), reason: r.reason as Movement['reason'], fromContainerId: (r.from_container_id as string | null) ?? null, toContainerId: (r.to_container_id as string | null) ?? null, note: String(r.note ?? ''), byUserId: null, byName: String(r.by_name), at: String(r.at), source: null, itemId: null }))
    const kernelLines = containerLines(kernelRows)
    for (const b of out.boxes as Loose[]) {
      expect(b.count_due, `${b.container} against the kernel`).toBe(boxCountDue({ kind: b.kind, last: lastCountedAt(kernelRows, b.id), lines: linesOf(kernelLines, b.id) }, now))
    }
  })
})

describe('get_job and get_customer on a job an in-kind deal pays (punch list #301)', () => {
  const bill = { id: 'i1', status: 'billed', amount: 1000, billed_at: null, estimated_bill_date: '2026-01-05', sequence_order: 1 }
  const jobRow = (p: Row): Row => ({ id: JOB, click_number: '1032', hcp_number: '', status: 'billed', revenue: 1000, payments_made: 0, service_type_id: 'st1', materials: [], invoices: [bill], payments: [], team: [], ...p })
  const base = { service_types: [{ id: 'st1', ledger_job_prefix: 'J', ledger_bid_prefix: null }], customers: [{ id: CUSTOMER, name: 'Acme' }] }

  it('get_job: the open bill is scheduled and carries no age', async () => {
    const out = (await getJob(catalogReader({ rows: { ...base, jobs_ledger: [jobRow({ in_kind_arrangement_id: 'deal-1' })] } }), JOB, '2026-09-20')) as Record<string, unknown>
    expect(noErrors(out)).toEqual([])
    expect((out.money as { billing: Row }).billing).toMatchObject({ openBilled: 1000, scheduledInKind: true, ageDays: null })
  })

  it('get_job: an ordinary late bill still ages', async () => {
    const out = (await getJob(catalogReader({ rows: { ...base, jobs_ledger: [jobRow({})] } }), JOB, '2026-09-20')) as Record<string, unknown>
    expect((out.money as { billing: Row }).billing).toMatchObject({ openBilled: 1000, scheduledInKind: false, ageDays: 258 })
  })

  it('get_customer: the open balance on a deal is scheduled in kind, not in the 90-day aging', async () => {
    const out = (await getCustomer(catalogReader({ rows: { ...base, jobs_ledger: [jobRow({ in_kind_arrangement_id: 'deal-1' })] } }), CUSTOMER, '2026-09-20')) as Record<string, unknown>
    expect(noErrors(out)).toEqual([])
    expect((out.money as { stats: Row }).stats).toMatchObject({ openBalance: 1000, scheduledInKind: 1000, aging: { count90: 0, sum90: 0 } })
  })
})

describe('get_bid, short first (punch list #484, mend 2)', () => {
  const whole = {
    bid: { label: 'B482', id: 'b1', project_name: 'ZZ Test Ridgeway Clinic' },
    header: [{ id: 'b1' }],
    totals: { priced_revenue_usd: 1200 },
    count_rows: Array.from({ length: 120 }, (_, i) => ({ id: `c${i}`, fixture: `ZZ Test fixture ${i}`, count: i })),
    pricing_assignments: [{ id: 'p1' }, { id: 'p2' }],
    versions: [{ id: 'v1' }],
    sends: [],
    submission_ledger: { error: 'the ledger could not be read' },
    account_strip: [{ bid_id: 'b1' }],
  }

  it('counts each long list and keeps the bid, its header, totals, versions and strip whole', () => {
    const short = shortBidReply(whole)
    expect(short.bid).toBe(whole.bid)
    expect(short.header).toBe(whole.header)
    expect(short.totals).toBe(whole.totals)
    expect(short.versions).toBe(whole.versions)
    expect(short.account_strip).toBe(whole.account_strip)
    expect(short.count_rows).toEqual({ rows: 120 })
    expect(short.pricing_assignments).toEqual({ rows: 2 })
    expect(short.sends).toEqual({ rows: 0 })
    expect(short.more).toBe(BID_MORE)
    expect(JSON.stringify(short).length).toBeLessThan(JSON.stringify(whole).length / 5)
  })

  it('keeps the reason of a list that could not be read', () => {
    expect(shortBidReply(whole).submission_ledger).toEqual({ error: 'the ledger could not be read' })
  })

  it('answers the lists asked for whole, and counts the rest', () => {
    const some = shortBidReply(whole, { parts: ['count_rows'] })
    expect(some.count_rows).toBe(whole.count_rows)
    expect(some.pricing_assignments).toEqual({ rows: 2 })
    expect(some.more).toBe(BID_MORE)
  })

  it('answers the whole reply on detail, as it was', () => {
    expect(shortBidReply(whole, { detail: true })).toBe(whole)
    const all = shortBidReply(whole, { parts: [...BID_LISTS] })
    expect(all.count_rows).toBe(whole.count_rows)
    expect(all.more).toBeUndefined()
  })

  it('refuses a part the bid read does not have, before it reads', async () => {
    expect(bidPartsRefusal({ parts: ['count_rows'] })).toBeNull()
    expect(bidPartsRefusal({})).toBeNull()
    expect(bidPartsRefusal({ parts: ['photos'] })).toBe('No part "photos" on a bid: the parts are count_rows, pricing_assignments, sends, submission_ledger.')
    const asked: string[] = []
    const reader = { rows: async (t: string) => (asked.push(t), []), rpc: async (n: string) => (asked.push(n), []) } as unknown as Reader
    expect(await getBid(reader, 'b482', { parts: ['photos'] })).toEqual({ refused: expect.stringContaining('No part "photos"') })
    expect(asked).toEqual([])
  })
})
