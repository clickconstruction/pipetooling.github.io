import { describe, expect, it } from 'vitest'
import { doorAskOf, doorRoleMay, gcChangeOrderSignedFacts, rfiAnsweredFacts, tellOfChange, tellOfChangeOrderOnJob, tellOfGcChangeOrderSigned, tellOfRfiAnswered } from '../../../supabase/functions/_shared/jobChangeDoor'

/**
 * The door a press of our own tells a job's people through (punch list #494, PR 3), run over canned tables.
 * Tue Dec 8, 2026, 2:13 PM in Chicago. Lee and Dana are on the job's team, and Pat is the office person who pressed.
 * Nothing here is a real row.
 */
const NOW = new Date(Date.UTC(2026, 11, 8, 20, 13))
const JOB = 'job-1'
const CO = '11111111-1111-4111-8111-111111111111'
const GC_CO = '22222222-2222-4222-8222-222222222222'
const RFI = '33333333-3333-4333-8333-333333333333'

type Row = Record<string, unknown>
type Tables = Record<string, Row[] | { error: { message: string } }>
type ReadError = { message: string } | null
interface Query {
  select(cols?: string): Query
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
    gc_projects: [
      { project_id: 'proj-1', billing_job_id: JOB },
      { project_id: 'proj-2', billing_job_id: null },
    ],
    gc_change_orders: [{ id: GC_CO, project_id: 'proj-1', status: 'signed', description: 'Add a roof drain at grid C4\nPer the owner’s walk', schedule_words: '', days: 2, answered_how: 'office' }],
    gc_rfis: [{ id: RFI, project_id: 'proj-1', number: 7, answer_text: 'Use the 3-inch sleeve.', answered_on: '2026-12-08', recorded_by: 'u-lee' }],
    gc_rfi_holds: [
      { rfi_id: RFI, scope_item_id: 'item-2' },
      { rfi_id: RFI, scope_item_id: 'item-1' },
    ],
    gc_scope_items: [
      { id: 'item-1', label: 'Underground rough', position: 1 },
      { id: 'item-2', label: 'Sleeves at the slab', position: 2 },
    ],
    ...over,
  }
}

/** A service-role client over canned tables: the filters the door and the sender use, every write kept. */
function fakeAdmin(source: Tables) {
  const upserted: Array<{ table: string; rows: Row[] }> = []
  const from = (table: string) => {
    const t = source[table]
    let rows: Row[] = Array.isArray(t) ? [...t] : []
    let unknownColumn: ReadError = null
    const tableError: ReadError = Array.isArray(t) || !t ? null : t.error
    const err = (): ReadError => tableError ?? unknownColumn
    const keep = (test: (r: Row) => boolean): Query => {
      rows = rows.filter(test)
      return q
    }
    const q: Query = {
      // A column the table does not hold is refused, as PostgREST refuses it: `gc_projects` has no `id`.
      select: (cols) => {
        const first = Array.isArray(t) ? t[0] : undefined
        const missing = first && typeof cols === 'string' ? cols.split(',').map((c) => c.trim()).find((c) => c && c !== '*' && !(c in first)) : undefined
        if (missing) unknownColumn = { message: `column ${table}.${missing} does not exist` }
        return q
      },
      eq: (col, v) => keep((r) => r[col] === v),
      in: (col, vs) => keep((r) => vs.includes(r[col])),
      gte: (col, v) => keep((r) => String(r[col]) >= v),
      lte: (col, v) => keep((r) => String(r[col]) <= v),
      order: () => q,
      limit: (n) => {
        rows = rows.slice(0, n)
        return q
      },
      maybeSingle: async () => ({ data: err() ? null : (rows[0] ?? null), error: err() }),
      insert: async () => ({ error: null }),
      upsert: async (toUpsert) => {
        const error = err()
        if (error) return { error }
        upserted.push({ table, rows: toUpsert })
        return { error: null }
      },
      then: (resolve) => Promise.resolve({ data: err() ? null : rows, error: err() }).then(resolve),
    }
    return q
  }
  const rpc = async () => ({ data: false, error: null })
  return { admin: { from, rpc }, upserted }
}

function fakeSender() {
  const sent: string[] = []
  const words: Array<{ userId: string; title: string; body: string }> = []
  const sendTo = async (userId: string, payload: string) => {
    sent.push(userId)
    const p = JSON.parse(payload) as { title: string; body: string }
    words.push({ userId, title: p.title, body: p.body })
    return 1
  }
  return { sendTo, sent, words }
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
  it('lets the office and the estimators tell of each kind, and nobody else', () => {
    for (const kind of ['change_order_signed', 'gc_change_order_signed', 'rfi_answered'] as const) {
      expect(['dev', 'master_technician', 'assistant', 'controller', 'estimator'].map((r) => doorRoleMay(r, kind))).toEqual([true, true, true, true, true])
      expect(['helpers', 'subcontractor', 'primary', 'superintendent', null, undefined].map((r) => doorRoleMay(r, kind))).toEqual([false, false, false, false, false, false])
    }
  })

  it('takes the two GC desk kinds as asks', () => {
    expect(doorAskOf({ kind: 'gc_change_order_signed', id: GC_CO })).toEqual({ kind: 'gc_change_order_signed', id: GC_CO })
    expect(doorAskOf({ kind: 'rfi_answered', id: RFI })).toEqual({ kind: 'rfi_answered', id: RFI })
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

describe('the GC desk’s change order', () => {
  it('reads what changed, the days it adds and that the office recorded it', () => {
    expect(gcChangeOrderSignedFacts({ id: GC_CO, status: 'signed', description: '\n Add a roof drain \nmore', schedule_words: '', days: 2, answered_how: 'office' })).toEqual({ kind: 'change_order_signed', changeId: GC_CO, what: 'Add a roof drain', scheduleImpact: '+2 days', by: 'office' })
    expect(gcChangeOrderSignedFacts({ id: GC_CO, status: 'signed', description: 'x', schedule_words: ' Pushes trim a week ', days: 5, answered_how: 'portal' })).toMatchObject({ scheduleImpact: 'Pushes trim a week', by: 'customer' })
    expect(gcChangeOrderSignedFacts({ id: GC_CO, status: 'signed', description: 'x', schedule_words: '', days: 1, answered_how: 'office' })?.scheduleImpact).toBe('+1 day')
    expect(gcChangeOrderSignedFacts({ id: GC_CO, status: 'signed', description: 'x', schedule_words: '', days: 0, answered_how: 'office' })?.scheduleImpact).toBeNull()
  })

  it('is null for one that is sent, declined or a draft', () => {
    for (const status of ['sent', 'declined', 'draft']) expect(gcChangeOrderSignedFacts({ id: GC_CO, status, description: 'x' })).toBeNull()
    expect(gcChangeOrderSignedFacts(null)).toBeNull()
  })

  it('tells the people on the project’s Pipeline job, in words that say the office accepted it', async () => {
    const { admin, upserted } = fakeAdmin(tables())
    const { sendTo, sent, words } = fakeSender()
    expect(await tellOfGcChangeOrderSigned(admin, GC_CO, 'u-pat', sendTo, { now: NOW, log: quiet })).toEqual({ success: true, told: 2, pushed: 2, held: 0, already: false })
    expect(sent).toEqual(['u-lee', 'u-dana'])
    expect(words[0]).toEqual({ userId: 'u-lee', title: 'Cedar Hollow Lofts · the work changed', body: 'Add a roof drain at grid C4. Accepted by the office. Schedule: +2 days.' })
    const receipts = upserted.filter((u) => u.table === 'job_change_receipts').flatMap((u) => u.rows)
    expect(receipts.map((r) => [r.job_id, r.change_kind, r.change_id, r.user_id])).toEqual([
      [JOB, 'change_order_signed', GC_CO, 'u-lee'],
      [JOB, 'change_order_signed', GC_CO, 'u-dana'],
    ])
  })

  it('tells them the customer signed when the owner signed in their portal, with no caller of ours', async () => {
    const { admin } = fakeAdmin(tables({ gc_change_orders: [{ id: GC_CO, project_id: 'proj-1', status: 'signed', description: 'Add a roof drain at grid C4', schedule_words: '', days: 0, answered_how: 'portal' }] }))
    const { sendTo, sent, words } = fakeSender()
    // Nobody of ours pressed it, so nobody on the job is left out.
    expect(await tellOfGcChangeOrderSigned(admin, GC_CO, null, sendTo, { now: NOW, log: quiet })).toEqual({ success: true, told: 3, pushed: 3, held: 0, already: false })
    expect([...sent].sort()).toEqual(['u-dana', 'u-lee', 'u-pat'])
    expect(words[0]!.body).toBe('Add a roof drain at grid C4. Signed by the customer.')
  })

  it('tells nobody twice, nobody of one that is not signed, and nobody on a project that bills no Pipeline job', async () => {
    const { sendTo, sent } = fakeSender()
    const told = fakeAdmin(tables({ job_change_receipts: [{ id: 'r1', job_id: JOB, change_kind: 'change_order_signed', change_id: GC_CO, user_id: 'u-lee' }] }))
    expect(await tellOfGcChangeOrderSigned(told.admin, GC_CO, 'u-pat', sendTo, { now: NOW, log: quiet })).toMatchObject({ told: 0, already: true })
    const declined = fakeAdmin(tables({ gc_change_orders: [{ id: GC_CO, project_id: 'proj-1', status: 'declined', description: 'x', schedule_words: '', days: 0, answered_how: 'office' }] }))
    expect(await tellOfGcChangeOrderSigned(declined.admin, GC_CO, 'u-pat', sendTo, { now: NOW, log: quiet })).toEqual({ error: 'The customer has not signed this change order', status: 409 })
    const noJob = fakeAdmin(tables({ gc_change_orders: [{ id: GC_CO, project_id: 'proj-2', status: 'signed', description: 'x', schedule_words: '', days: 0, answered_how: 'office' }] }))
    expect(await tellOfGcChangeOrderSigned(noJob.admin, GC_CO, 'u-pat', sendTo, { now: NOW, log: quiet })).toMatchObject({ told: 0, already: false, why: 'The project bills no Pipeline job, so nobody of ours is on it to tell.' })
    const none = fakeAdmin(tables({ gc_change_orders: [] }))
    expect(await tellOfGcChangeOrderSigned(none.admin, GC_CO, 'u-pat', sendTo, { now: NOW, log: quiet })).toMatchObject({ status: 404 })
    expect(sent).toEqual([])
  })
})

describe('an answered RFI', () => {
  it('reads the answer, who asked and the work it held', () => {
    expect(rfiAnsweredFacts({ id: RFI, number: 7, answer_text: ' Use the 3-inch sleeve. ', answered_on: '2026-12-08', recorded_by: 'u-lee' }, ['Underground rough', 'Sleeves at the slab', 'Underground rough', ''])).toEqual({
      kind: 'rfi_answered',
      changeId: RFI,
      number: 7,
      answer: 'Use the 3-inch sleeve.',
      askedBy: 'u-lee',
      clears: 'Underground rough and Sleeves at the slab',
    })
    expect(rfiAnsweredFacts({ id: RFI, number: 7, answer_text: 'Yes.', answered_on: '2026-12-08', recorded_by: null }, ['A', 'B', 'C'])).toMatchObject({ askedBy: null, clears: 'A, B and C' })
    expect(rfiAnsweredFacts({ id: RFI, number: 7, answer_text: 'Yes.', answered_on: '2026-12-08', recorded_by: null })?.clears).toBeNull()
  })

  it('is null for a question with no answer', () => {
    expect(rfiAnsweredFacts({ id: RFI, number: 7, answer_text: null, answered_on: null, recorded_by: 'u-lee' })).toBeNull()
    expect(rfiAnsweredFacts(null)).toBeNull()
  })

  it('tells everyone on the job, and the person who asked reads that the question was theirs', async () => {
    const { admin, upserted } = fakeAdmin(tables())
    const { sendTo, words } = fakeSender()
    expect(await tellOfRfiAnswered(admin, RFI, 'u-pat', sendTo, { now: NOW, log: quiet })).toEqual({ success: true, told: 2, pushed: 2, held: 0, already: false })
    expect(words).toEqual([
      { userId: 'u-lee', title: 'Cedar Hollow Lofts · your question is answered', body: 'RFI-007: Use the 3-inch sleeve. Underground rough and Sleeves at the slab is clear to run.' },
      { userId: 'u-dana', title: 'Cedar Hollow Lofts · a question is answered', body: 'RFI-007: Use the 3-inch sleeve. Underground rough and Sleeves at the slab is clear to run.' },
    ])
    const receipts = upserted.filter((u) => u.table === 'job_change_receipts').flatMap((u) => u.rows)
    expect(receipts.map((r) => [r.change_kind, r.change_id, r.user_id])).toEqual([
      ['rfi_answered', RFI, 'u-lee'],
      ['rfi_answered', RFI, 'u-dana'],
    ])
  })

  it('still tells when the held work does not read, and says less', async () => {
    const { admin } = fakeAdmin(tables({ gc_rfi_holds: { error: { message: 'timeout' } } }))
    const { sendTo, words } = fakeSender()
    expect(await tellOfRfiAnswered(admin, RFI, 'u-pat', sendTo, { now: NOW, log: quiet })).toMatchObject({ told: 2 })
    expect(words[1]?.body).toBe('RFI-007: Use the 3-inch sleeve.')
  })

  it('tells nobody twice, nobody of a question with no answer, and nobody on a project that bills no Pipeline job', async () => {
    const { sendTo, sent } = fakeSender()
    const told = fakeAdmin(tables({ job_change_receipts: [{ id: 'r1', job_id: JOB, change_kind: 'rfi_answered', change_id: RFI, user_id: 'u-lee' }] }))
    expect(await tellOfRfiAnswered(told.admin, RFI, 'u-pat', sendTo, { now: NOW, log: quiet })).toMatchObject({ told: 0, already: true })
    const open = fakeAdmin(tables({ gc_rfis: [{ id: RFI, project_id: 'proj-1', number: 7, answer_text: null, answered_on: null, recorded_by: 'u-lee' }] }))
    expect(await tellOfRfiAnswered(open.admin, RFI, 'u-pat', sendTo, { now: NOW, log: quiet })).toEqual({ error: 'That question is not answered yet', status: 409 })
    const noJob = fakeAdmin(tables({ gc_rfis: [{ id: RFI, project_id: 'proj-2', number: 7, answer_text: 'Yes.', answered_on: '2026-12-08', recorded_by: null }] }))
    expect(await tellOfRfiAnswered(noJob.admin, RFI, 'u-pat', sendTo, { now: NOW, log: quiet })).toMatchObject({ told: 0, why: 'The project bills no Pipeline job, so nobody of ours is on it to tell.' })
    expect(sent).toEqual([])
  })
})

describe('tellOfChange', () => {
  it('sends each kind to its own record', async () => {
    const { sendTo } = fakeSender()
    expect(await tellOfChange(fakeAdmin(tables()).admin, { kind: 'change_order_signed', id: CO }, 'u-pat', sendTo, { now: NOW, log: quiet })).toMatchObject({ told: 2 })
    expect(await tellOfChange(fakeAdmin(tables()).admin, { kind: 'gc_change_order_signed', id: GC_CO }, 'u-pat', sendTo, { now: NOW, log: quiet })).toMatchObject({ told: 2 })
    expect(await tellOfChange(fakeAdmin(tables()).admin, { kind: 'rfi_answered', id: RFI }, 'u-pat', sendTo, { now: NOW, log: quiet })).toMatchObject({ told: 2 })
    // A kind's id is read in its own table: a change order's id is no RFI.
    expect(await tellOfChange(fakeAdmin(tables()).admin, { kind: 'rfi_answered', id: CO }, 'u-pat', sendTo, { now: NOW, log: quiet })).toMatchObject({ status: 404 })
  })
})
