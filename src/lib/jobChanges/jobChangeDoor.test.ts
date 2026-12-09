import { describe, expect, it } from 'vitest'
import { doorAskOf, doorRoleMay, tellOfChangeOrderOnJob } from '../../../supabase/functions/_shared/jobChangeDoor'

/**
 * The door a press of our own tells a job's people through (punch list #494, PR 3), run over canned tables.
 * Tue Dec 8, 2026, 2:13 PM in Chicago. Lee and Dana are on the job's team, and Pat is the office person who pressed.
 * Nothing here is a real row.
 */
const NOW = new Date(Date.UTC(2026, 11, 8, 20, 13))
const JOB = 'job-1'
const CO = '11111111-1111-4111-8111-111111111111'

type Row = Record<string, unknown>
type Tables = Record<string, Row[] | { error: { message: string } }>
type ReadError = { message: string } | null
interface Query {
  select(): Query
  eq(col: string, v: unknown): Query
  in(col: string, vs: unknown[]): Query
  gte(col: string, v: string): Query
  lte(col: string, v: string): Query
  order(): Query
  limit(n: number): Query
  maybeSingle(): Promise<{ data: Row | null; error: ReadError }>
  insert(rows: Row[]): Promise<{ error: null }>
  upsert(rows: Row[]): Promise<{ error: ReadError }>
  then(resolve: (v: { data: Row[] | null; error: ReadError }) => unknown): Promise<unknown>
}

function tables(over: Tables = {}): Tables {
  return {
    jobs_ledger: [{ id: JOB, job_name: 'Cedar Hollow Lofts' }],
    jobs_ledger_team_members: [
      { job_id: JOB, user_id: 'u-lee', created_at: '2026-12-01T15:00:00Z' },
      { job_id: JOB, user_id: 'u-dana', created_at: '2026-12-02T15:00:00Z' },
      { job_id: JOB, user_id: 'u-pat', created_at: '2026-12-03T15:00:00Z' },
    ],
    job_schedule_blocks: [],
    users: [
      { id: 'u-lee', name: 'Lee Okafor', role: 'helpers', archived_at: null, is_digital_twin: false },
      { id: 'u-dana', name: 'Dana Whitlock', role: 'subcontractor', archived_at: null, is_digital_twin: false },
      { id: 'u-pat', name: 'Pat Ibarra', role: 'assistant', archived_at: null, is_digital_twin: false },
    ],
    user_push_hours: [],
    job_change_receipts: [],
    estimates: [{ id: CO, doc_kind: 'change_order', status: 'customer_accepted', job_ledger_id: JOB, title: 'Add two hose bibs at the east wall', change_order_fields: null }],
    ...over,
  }
}

/** A service-role client over canned tables: the filters the door and the sender use, every write kept. */
function fakeAdmin(source: Tables) {
  const upserted: Array<{ table: string; rows: Row[] }> = []
  const from = (table: string) => {
    const t = source[table]
    let rows: Row[] = Array.isArray(t) ? [...t] : []
    const error: ReadError = Array.isArray(t) || !t ? null : t.error
    const keep = (test: (r: Row) => boolean): Query => {
      rows = rows.filter(test)
      return q
    }
    const q: Query = {
      select: () => q,
      eq: (col, v) => keep((r) => r[col] === v),
      in: (col, vs) => keep((r) => vs.includes(r[col])),
      gte: (col, v) => keep((r) => String(r[col]) >= v),
      lte: (col, v) => keep((r) => String(r[col]) <= v),
      order: () => q,
      limit: (n) => {
        rows = rows.slice(0, n)
        return q
      },
      maybeSingle: async () => ({ data: error ? null : (rows[0] ?? null), error }),
      insert: async () => ({ error: null }),
      upsert: async (toUpsert) => {
        if (error) return { error }
        upserted.push({ table, rows: toUpsert })
        return { error: null }
      },
      then: (resolve) => Promise.resolve({ data: error ? null : rows, error }).then(resolve),
    }
    return q
  }
  const rpc = async () => ({ data: false, error: null })
  return { admin: { from, rpc }, upserted }
}

function fakeSender() {
  const sent: string[] = []
  const sendTo = async (userId: string) => {
    sent.push(userId)
    return 1
  }
  return { sendTo, sent }
}

const quiet = () => undefined

describe('doorAskOf', () => {
  it('takes a kind it knows and a record’s id', () => {
    expect(doorAskOf({ kind: 'change_order_signed', id: ` ${CO} ` })).toEqual({ kind: 'change_order_signed', id: CO })
  })

  it('refuses a kind it does not know, a missing id and words in place of an id', () => {
    expect(doorAskOf({ kind: 'anything', id: CO })).toEqual({ error: 'Unknown kind of change', status: 400 })
    expect(doorAskOf({ kind: 'change_order_signed' })).toMatchObject({ status: 400 })
    expect(doorAskOf({ kind: 'change_order_signed', id: 'Tell everyone the job is off' })).toMatchObject({ status: 400 })
    expect(doorAskOf(null)).toMatchObject({ status: 400 })
    expect(doorAskOf([])).toMatchObject({ status: 400 })
  })
})

describe('doorRoleMay', () => {
  it('lets the office and the estimators tell of a change order, and nobody else', () => {
    expect(['dev', 'master_technician', 'assistant', 'controller', 'estimator'].map((r) => doorRoleMay(r, 'change_order_signed'))).toEqual([true, true, true, true, true])
    expect(['helpers', 'subcontractor', 'primary', 'superintendent', null, undefined].map((r) => doorRoleMay(r, 'change_order_signed'))).toEqual([false, false, false, false, false, false])
  })
})

describe('tellOfChangeOrderOnJob', () => {
  it('tells the people on the job the paper was put on, and not the person who pressed', async () => {
    const { admin, upserted } = fakeAdmin(tables())
    const { sendTo, sent } = fakeSender()
    const answer = await tellOfChangeOrderOnJob(admin, CO, 'u-pat', sendTo, { now: NOW, log: quiet })
    expect(answer).toEqual({ success: true, told: 2, pushed: 2, held: 0, already: false })
    expect(sent).toEqual(['u-lee', 'u-dana'])
    const receipts = upserted.filter((u) => u.table === 'job_change_receipts').flatMap((u) => u.rows)
    expect(receipts.map((r) => [r.job_id, r.change_kind, r.change_id, r.user_id])).toEqual([
      [JOB, 'change_order_signed', CO, 'u-lee'],
      [JOB, 'change_order_signed', CO, 'u-dana'],
    ])
  })

  it('tells nobody again when the job’s people were told at the signature', async () => {
    const { admin, upserted } = fakeAdmin(tables({ job_change_receipts: [{ id: 'r1', job_id: JOB, change_kind: 'change_order_signed', change_id: CO, user_id: 'u-lee' }] }))
    const { sendTo, sent } = fakeSender()
    expect(await tellOfChangeOrderOnJob(admin, CO, 'u-pat', sendTo, { now: NOW, log: quiet })).toEqual({ success: true, told: 0, pushed: 0, held: 0, already: true })
    expect(sent).toEqual([])
    expect(upserted).toEqual([])
  })

  it('tells the job it was put on when another job was told before', async () => {
    const { admin } = fakeAdmin(tables({ job_change_receipts: [{ id: 'r1', job_id: 'job-9', change_kind: 'change_order_signed', change_id: CO, user_id: 'u-else' }] }))
    const { sendTo, sent } = fakeSender()
    expect(await tellOfChangeOrderOnJob(admin, CO, 'u-pat', sendTo, { now: NOW, log: quiet })).toMatchObject({ told: 2, already: false })
    expect(sent).toEqual(['u-lee', 'u-dana'])
  })

  it('refuses a paper the customer has not signed, an estimate and an id that is no row', async () => {
    const { sendTo, sent } = fakeSender()
    const sentPaper = fakeAdmin(tables({ estimates: [{ id: CO, doc_kind: 'change_order', status: 'sent', job_ledger_id: JOB, title: 'x', change_order_fields: null }] }))
    expect(await tellOfChangeOrderOnJob(sentPaper.admin, CO, 'u-pat', sendTo, { now: NOW, log: quiet })).toEqual({ error: 'The customer has not signed this change order', status: 409 })
    const estimate = fakeAdmin(tables({ estimates: [{ id: CO, doc_kind: 'estimate', status: 'customer_accepted', job_ledger_id: JOB, title: 'x', change_order_fields: null }] }))
    expect(await tellOfChangeOrderOnJob(estimate.admin, CO, 'u-pat', sendTo, { now: NOW, log: quiet })).toEqual({ error: 'No change order with that id', status: 404 })
    const none = fakeAdmin(tables({ estimates: [] }))
    expect(await tellOfChangeOrderOnJob(none.admin, CO, 'u-pat', sendTo, { now: NOW, log: quiet })).toMatchObject({ status: 404 })
    expect(sent).toEqual([])
  })

  it('tells nobody of a signed paper on no job, and of a job with nobody on it', async () => {
    const { sendTo, sent } = fakeSender()
    const noJob = fakeAdmin(tables({ estimates: [{ id: CO, doc_kind: 'change_order', status: 'customer_accepted', job_ledger_id: null, title: 'x', change_order_fields: null }] }))
    expect(await tellOfChangeOrderOnJob(noJob.admin, CO, 'u-pat', sendTo, { now: NOW, log: quiet })).toEqual({ success: true, told: 0, pushed: 0, held: 0, already: false, why: 'The change order is on no job yet.' })
    const noTeam = fakeAdmin(tables({ jobs_ledger_team_members: [] }))
    expect(await tellOfChangeOrderOnJob(noTeam.admin, CO, 'u-pat', sendTo, { now: NOW, log: quiet })).toEqual({ success: true, told: 0, pushed: 0, held: 0, already: false, why: 'Nobody is on this job to tell.' })
    expect(sent).toEqual([])
  })

  it('says a read that failed, and tells nobody', async () => {
    const { sendTo, sent } = fakeSender()
    const down = fakeAdmin(tables({ estimates: { error: { message: 'timeout' } } }))
    expect(await tellOfChangeOrderOnJob(down.admin, CO, 'u-pat', sendTo, { now: NOW, log: quiet })).toEqual({ error: 'Could not read the change order: timeout', status: 500 })
    const receiptsDown = fakeAdmin(tables({ job_change_receipts: { error: { message: 'timeout' } } }))
    expect(await tellOfChangeOrderOnJob(receiptsDown.admin, CO, 'u-pat', sendTo, { now: NOW, log: quiet })).toEqual({ error: 'Could not read who was told: timeout', status: 500 })
    expect(sent).toEqual([])
  })
})
