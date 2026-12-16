import { describe, expect, it } from 'vitest'
import { notifyProjectChange } from '../../../supabase/functions/_shared/jobChangeNotify.ts'
import { dayIsSoon, dayMovesOf, doorAskOf, doorRoleMay, gcChangeOrderSignedFacts, netBlockMove, rfiAnsweredFacts, tellOfChange, tellOfChangeOrderOnJob, tellOfDayMoved, tellOfGcChangeOrderSigned, tellOfRfiAnswered } from '../../../supabase/functions/_shared/jobChangeDoor'

/**
 * The door a press of our own tells a job's people through (punch list #494, PR 3), run over canned tables.
 * Tue Dec 8, 2026, 2:13 PM in Chicago. Lee and Dana are on the job's team, and Pat is the office person who pressed.
 * Nothing here is a real row.
 */
const NOW = new Date(Date.UTC(2026, 11, 8, 20, 13))
const JOB = 'job-1'
const PROJECT = 'proj-3'
const CO = '11111111-1111-4111-8111-111111111111'
const GC_CO = '22222222-2222-4222-8222-222222222222'
const RFI = '33333333-3333-4333-8333-333333333333'
const BLOCK = '44444444-4444-4444-8444-444444444444'
const GROUP = '55555555-5555-4555-8555-555555555555'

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
  delete(): Query
  then(resolve: (v: { data: Row[] | null; error: ReadError }) => unknown): Promise<unknown>
}

function tables(over: Tables = {}): Tables {
  return {
    jobs_ledger: [{ id: JOB, job_name: 'Cedar Hollow Lofts', billing_only: false, project_id: null, created_at: '2026-11-01T15:00:00Z' }],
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
      { id: 'u-sam', name: 'Sam Adeyemi', role: 'superintendent', archived_at: null, is_digital_twin: false },
      { id: 'u-rio', name: 'Rio Castellan', role: 'superintendent', archived_at: null, is_digital_twin: false },
    ],
    user_push_hours: [],
    job_change_receipts: [],
    estimates: [{ id: CO, doc_kind: 'change_order', status: 'customer_accepted', job_ledger_id: JOB, title: 'Add two hose bibs at the east wall', change_order_fields: null }],
    // proj-1 bills a job a combine made a crew job. proj-2 names nobody of ours. proj-3 has its own people and no job.
    gc_projects: [
      { project_id: 'proj-1', billing_job_id: JOB, project_manager_user_id: null, superintendent_user_id: null },
      { project_id: 'proj-2', billing_job_id: null, project_manager_user_id: null, superintendent_user_id: null },
      { project_id: PROJECT, billing_job_id: null, project_manager_user_id: 'u-pat', superintendent_user_id: 'u-sam' },
    ],
    projects: [
      { id: 'proj-1', name: 'Cedar Hollow Lofts (GC)' },
      { id: 'proj-2', name: 'Alder Court' },
      { id: PROJECT, name: 'Birch Row Annex' },
    ],
    project_superintendents: [
      { project_id: PROJECT, superintendent_id: 'u-sam' },
      { project_id: PROJECT, superintendent_id: 'u-rio' },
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
  const deleted: Array<{ table: string; rows: Row[] }> = []
  const from = (table: string) => {
    const t = source[table]
    let rows: Row[] = Array.isArray(t) ? [...t] : []
    let unknownColumn: ReadError = null
    let deleting = false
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
      delete: () => {
        deleting = true
        return q
      },
      then: (resolve) => {
        // A delete takes the rows its filters kept out of the table, as the database would.
        if (deleting && !err() && Array.isArray(t)) {
          deleted.push({ table, rows })
          for (const r of rows) t.splice(t.indexOf(r), 1)
        }
        return Promise.resolve({ data: err() ? null : rows, error: err() }).then(resolve)
      },
    }
    return q
  }
  const rpc = async () => ({ data: false, error: null })
  return { admin: { from, rpc }, upserted, deleted }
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

  it('tells the people on the job the project bills when that job takes a crew, in words that say the office accepted it', async () => {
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

  it('tells nobody twice, nobody of one that is not signed, and nobody on a project that names nobody of ours', async () => {
    const { sendTo, sent } = fakeSender()
    const told = fakeAdmin(tables({ job_change_receipts: [{ id: 'r1', job_id: JOB, change_kind: 'change_order_signed', change_id: GC_CO, user_id: 'u-lee' }] }))
    expect(await tellOfGcChangeOrderSigned(told.admin, GC_CO, 'u-pat', sendTo, { now: NOW, log: quiet })).toMatchObject({ told: 0, already: true })
    const declined = fakeAdmin(tables({ gc_change_orders: [{ id: GC_CO, project_id: 'proj-1', status: 'declined', description: 'x', schedule_words: '', days: 0, answered_how: 'office' }] }))
    expect(await tellOfGcChangeOrderSigned(declined.admin, GC_CO, 'u-pat', sendTo, { now: NOW, log: quiet })).toEqual({ error: 'The customer has not signed this change order', status: 409 })
    const noJob = fakeAdmin(tables({ gc_change_orders: [{ id: GC_CO, project_id: 'proj-2', status: 'signed', description: 'x', schedule_words: '', days: 0, answered_how: 'office' }] }))
    expect(await tellOfGcChangeOrderSigned(noJob.admin, GC_CO, 'u-pat', sendTo, { now: NOW, log: quiet })).toMatchObject({ told: 0, already: false, why: 'Nobody of ours is named on this project to tell.' })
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

  it('tells nobody twice, nobody of a question with no answer, and nobody on a project that names nobody of ours', async () => {
    const { sendTo, sent } = fakeSender()
    const told = fakeAdmin(tables({ job_change_receipts: [{ id: 'r1', job_id: JOB, change_kind: 'rfi_answered', change_id: RFI, user_id: 'u-lee' }] }))
    expect(await tellOfRfiAnswered(told.admin, RFI, 'u-pat', sendTo, { now: NOW, log: quiet })).toMatchObject({ told: 0, already: true })
    const open = fakeAdmin(tables({ gc_rfis: [{ id: RFI, project_id: 'proj-1', number: 7, answer_text: null, answered_on: null, recorded_by: 'u-lee' }] }))
    expect(await tellOfRfiAnswered(open.admin, RFI, 'u-pat', sendTo, { now: NOW, log: quiet })).toEqual({ error: 'That question is not answered yet', status: 409 })
    const noJob = fakeAdmin(tables({ gc_rfis: [{ id: RFI, project_id: 'proj-2', number: 7, answer_text: 'Yes.', answered_on: '2026-12-08', recorded_by: null }] }))
    expect(await tellOfRfiAnswered(noJob.admin, RFI, 'u-pat', sendTo, { now: NOW, log: quiet })).toMatchObject({ told: 0, why: 'Nobody of ours is named on this project to tell.' })
    expect(sent).toEqual([])
  })
})

/**
 * A GC project's own people (the person's pick of 2026-12-10). Birch Row Annex bills no job. Sam and Rio are its
 * superintendents, Pat is its project manager, and Lee asked RFI 7.
 */
describe('a GC project’s own people', () => {
  const onProject = (over: Tables = {}) =>
    tables({
      gc_change_orders: [{ id: GC_CO, project_id: PROJECT, status: 'signed', description: 'Add a roof drain at grid C4', schedule_words: '', days: 2, answered_how: 'office' }],
      gc_rfis: [{ id: RFI, project_id: PROJECT, number: 7, answer_text: 'Use the 3-inch sleeve.', answered_on: '2026-12-08', recorded_by: 'u-lee' }],
      gc_rfi_holds: [],
      ...over,
    })
  const receiptsOf = (upserted: Array<{ table: string; rows: Row[] }>) => upserted.filter((u) => u.table === 'job_change_receipts').flatMap((u) => u.rows)

  it('tells the superintendents of a signed change order, each once, on a receipt that names the project and no job', async () => {
    const { admin, upserted } = fakeAdmin(onProject())
    const { sendTo, sent, words } = fakeSender()
    // Pat is the project manager and pressed it, so Pat is not told. Sam is named twice and told once.
    expect(await tellOfGcChangeOrderSigned(admin, GC_CO, 'u-pat', sendTo, { now: NOW, log: quiet })).toEqual({ success: true, told: 2, pushed: 2, held: 0, already: false })
    expect(sent).toEqual(['u-sam', 'u-rio'])
    expect(words[0]).toEqual({ userId: 'u-sam', title: 'Birch Row Annex · the work changed', body: 'Add a roof drain at grid C4. Accepted by the office. Schedule: +2 days.' })
    expect(receiptsOf(upserted).map((r) => [r.job_id, r.project_id, r.change_kind, r.change_id, r.user_id])).toEqual([
      [null, PROJECT, 'change_order_signed', GC_CO, 'u-sam'],
      [null, PROJECT, 'change_order_signed', GC_CO, 'u-rio'],
    ])
  })

  it('tells the project manager too when the owner signed in their portal', async () => {
    const { admin } = fakeAdmin(onProject())
    const { sendTo, sent } = fakeSender()
    expect(await tellOfGcChangeOrderSigned(admin, GC_CO, null, sendTo, { now: NOW, log: quiet })).toMatchObject({ told: 3, already: false })
    expect(sent).toEqual(['u-sam', 'u-rio', 'u-pat'])
  })

  it('tells the person who asked an RFI with them, in words that say the question was theirs', async () => {
    const { admin, upserted } = fakeAdmin(onProject())
    const { sendTo, words } = fakeSender()
    expect(await tellOfRfiAnswered(admin, RFI, 'u-pat', sendTo, { now: NOW, log: quiet })).toMatchObject({ told: 3, pushed: 3 })
    expect(words.map((w) => [w.userId, w.title])).toEqual([
      ['u-sam', 'Birch Row Annex · a question is answered'],
      ['u-rio', 'Birch Row Annex · a question is answered'],
      ['u-lee', 'Birch Row Annex · your question is answered'],
    ])
    expect(receiptsOf(upserted).every((r) => r.job_id === null && r.project_id === PROJECT)).toBe(true)
  })

  it('tells the people on a crew job under the project on their job, and nobody twice', async () => {
    const { admin, upserted } = fakeAdmin(
      onProject({
        jobs_ledger: [
          { id: 'job-2', job_name: 'Birch Row plumbing', billing_only: false, project_id: PROJECT, created_at: '2026-11-02T15:00:00Z' },
          // A billing-only job takes no crew, so it is not read for one.
          { id: 'job-3', job_name: 'Birch Row Annex (GC)', billing_only: true, project_id: PROJECT, created_at: '2026-11-03T15:00:00Z' },
        ],
        jobs_ledger_team_members: [
          { job_id: 'job-2', user_id: 'u-lee', created_at: '2026-12-01T15:00:00Z' },
          { job_id: 'job-2', user_id: 'u-sam', created_at: '2026-12-02T15:00:00Z' },
          { job_id: 'job-3', user_id: 'u-dana', created_at: '2026-12-02T15:00:00Z' },
        ],
      }),
    )
    const { sendTo, sent, words } = fakeSender()
    expect(await tellOfGcChangeOrderSigned(admin, GC_CO, 'u-pat', sendTo, { now: NOW, log: quiet })).toMatchObject({ told: 3, pushed: 3 })
    // Sam is on the crew job and is a superintendent of the project: told on the job, and not again.
    expect(sent).toEqual(['u-lee', 'u-sam', 'u-rio'])
    expect(words[0]?.title).toBe('Birch Row plumbing · the work changed')
    expect(receiptsOf(upserted).map((r) => [r.job_id, r.project_id ?? null, r.user_id])).toEqual([
      ['job-2', null, 'u-lee'],
      ['job-2', null, 'u-sam'],
      [null, PROJECT, 'u-rio'],
    ])
  })

  it('tells the project’s people once: a second ask tells nobody', async () => {
    const { admin } = fakeAdmin(onProject({ job_change_receipts: [{ id: 'r1', job_id: null, change_kind: 'change_order_signed', change_id: GC_CO, user_id: 'u-sam' }] }))
    const { sendTo, sent } = fakeSender()
    expect(await tellOfGcChangeOrderSigned(admin, GC_CO, 'u-pat', sendTo, { now: NOW, log: quiet })).toEqual({ success: true, told: 0, pushed: 0, held: 0, already: true })
    expect(sent).toEqual([])
  })

  it('leaves out a person who left, and tells nobody when the project does not read', async () => {
    const left = fakeAdmin(onProject({ users: [{ id: 'u-sam', name: 'Sam Adeyemi', role: 'superintendent', archived_at: '2026-11-30T00:00:00Z', is_digital_twin: false }, { id: 'u-rio', name: 'Rio Castellan', role: 'superintendent', archived_at: null, is_digital_twin: false }] }))
    const a = fakeSender()
    expect(await tellOfGcChangeOrderSigned(left.admin, GC_CO, 'u-pat', a.sendTo, { now: NOW, log: quiet })).toMatchObject({ told: 1 })
    expect(a.sent).toEqual(['u-rio'])

    const said: string[] = []
    const b = fakeSender()
    const unread = await notifyProjectChange(fakeAdmin(onProject({ project_superintendents: { error: { message: 'timeout' } } })).admin, { projectId: PROJECT, facts: { kind: 'change_order_signed', changeId: GC_CO, what: 'x', scheduleImpact: null }, now: NOW, log: (m) => said.push(m) }, b.sendTo)
    expect(unread.people).toEqual([])
    expect(b.sent).toEqual([])
    expect(said[0]).toContain('project_superintendents read error')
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

/**
 * A moved day (PR 4). Today is Tuesday Dec 8. Pat moved Lee's block on the job from Wednesday to Thursday a minute ago,
 * and the schedule's ledger holds the move with Pat as the one who made it.
 */
const MOVED_AT = '2026-12-08T20:12:00+00:00'
const lee = (day: string) => ({ work_date: day, assignee_user_id: 'u-lee', time_start: '07:00', time_end: '15:30' })
const dana = (day: string) => ({ work_date: day, assignee_user_id: 'u-dana', time_start: '07:00', time_end: '15:30' })
const event = (id: number, change: string, old: Row, next: Row, over: Row = {}): Row => ({ id, block_id: BLOCK, change, old, new: next, actor_user_id: 'u-pat', occurred_at: MOVED_AT, ...over })
const block = (over: Row = {}): Row => ({ id: BLOCK, job_id: JOB, assignee_user_id: 'u-lee', work_date: '2026-12-10', shared_block_group_id: null, ...over })
const moved = (over: Tables = {}): Tables =>
  tables({
    job_schedule_blocks: [block()],
    schedule_block_events: [event(1, 'moved', lee('2026-12-09'), lee('2026-12-10'))],
    ...over,
  })

describe('a moved day, the kernels', () => {
  const place = (userId: string, day: string) => ({ userId, day })

  it('reads a run of moves as where the block sat before the first and after the last', () => {
    expect(netBlockMove([{ old: lee('2026-12-09'), new: lee('2026-12-10') }])).toEqual({ from: place('u-lee', '2026-12-09'), to: place('u-lee', '2026-12-10') })
    expect(netBlockMove([{ old: lee('2026-12-09'), new: lee('2026-12-10') }, { old: lee('2026-12-10'), new: dana('2026-12-11') }])).toEqual({ from: place('u-lee', '2026-12-09'), to: place('u-dana', '2026-12-11') })
  })

  it('reads a drag there and back, and a change of hours alone, as nothing', () => {
    expect(netBlockMove([{ old: lee('2026-12-09'), new: lee('2026-12-10') }, { old: lee('2026-12-10'), new: lee('2026-12-09') }])).toBeNull()
    expect(netBlockMove([{ old: lee('2026-12-09'), new: { ...lee('2026-12-09'), time_start: '09:00' } }])).toBeNull()
    expect(netBlockMove([])).toBeNull()
    expect(netBlockMove([{ old: null, new: lee('2026-12-09') }])).toBeNull()
  })

  it('counts today through seven days out as soon', () => {
    expect(dayIsSoon('2026-12-08', '2026-12-08')).toBe(true)
    expect(dayIsSoon('2026-12-15', '2026-12-08')).toBe(true)
    expect(dayIsSoon('2026-12-16', '2026-12-08')).toBe(false)
    expect(dayIsSoon('2026-12-07', '2026-12-08')).toBe(false)
    expect(dayIsSoon('soon', '2026-12-08')).toBe(false)
  })

  it('moves one person’s day when the block kept its person', () => {
    expect(dayMovesOf({ from: place('u-lee', '2026-12-09'), to: place('u-lee', '2026-12-10') }, [], '2026-12-08')).toEqual([{ userId: 'u-lee', was: '2026-12-09', now: '2026-12-10' }])
  })

  it('takes a day off one person and gives one to another when the block changed hands', () => {
    expect(dayMovesOf({ from: place('u-lee', '2026-12-09'), to: place('u-dana', '2026-12-09') }, [], '2026-12-08')).toEqual([
      { userId: 'u-lee', was: '2026-12-09', now: null },
      { userId: 'u-dana', was: null, now: '2026-12-09' },
    ])
  })

  it('leaves a day alone that the person still has, or already had, on another block of the job', () => {
    const others = [{ assignee_user_id: 'u-lee', work_date: '2026-12-09' }]
    expect(dayMovesOf({ from: place('u-lee', '2026-12-09'), to: place('u-lee', '2026-12-10') }, others, '2026-12-08')).toEqual([{ userId: 'u-lee', was: null, now: '2026-12-10' }])
    expect(dayMovesOf({ from: place('u-dana', '2026-12-10'), to: place('u-lee', '2026-12-09') }, others, '2026-12-08')).toEqual([{ userId: 'u-dana', was: '2026-12-10', now: null }])
    expect(dayMovesOf({ from: place('u-lee', '2026-12-09'), to: place('u-lee', '2026-12-09') }, others, '2026-12-08')).toEqual([])
  })

  it('tells nobody of a move with neither day soon, and each person only of a day that is', () => {
    expect(dayMovesOf({ from: place('u-lee', '2026-12-21'), to: place('u-lee', '2026-12-22') }, [], '2026-12-08')).toEqual([])
    expect(dayMovesOf({ from: place('u-lee', '2026-12-09'), to: place('u-lee', '2026-12-22') }, [], '2026-12-08')).toEqual([{ userId: 'u-lee', was: '2026-12-09', now: '2026-12-22' }])
    expect(dayMovesOf({ from: place('u-lee', '2026-12-22'), to: place('u-dana', '2026-12-09') }, [], '2026-12-08')).toEqual([{ userId: 'u-dana', was: null, now: '2026-12-09' }])
  })
})

describe('a moved day, the tell', () => {
  it('is asked by anyone signed in, with the block’s id', () => {
    expect(doorAskOf({ kind: 'day_moved', id: BLOCK })).toEqual({ kind: 'day_moved', id: BLOCK })
    for (const role of ['helpers', 'primary', 'assistant', 'dev']) expect(doorRoleMay(role, 'day_moved')).toBe(true)
    expect(doorRoleMay(null, 'day_moved')).toBe(false)
    expect(doorRoleMay('', 'day_moved')).toBe(false)
  })

  it('tells only the person whose day moved, in words about their own day', async () => {
    const { admin, upserted } = fakeAdmin(moved())
    const { sendTo, sent, words } = fakeSender()
    expect(await tellOfDayMoved(admin, BLOCK, 'u-pat', sendTo, { now: NOW, log: quiet })).toEqual({ success: true, told: 1, pushed: 1, held: 0, already: false })
    expect(sent).toEqual(['u-lee'])
    expect(words).toEqual([{ userId: 'u-lee', title: 'Cedar Hollow Lofts · your day moved', body: 'Your Wednesday is now Thursday.' }])
    const receipts = upserted.filter((u) => u.table === 'job_change_receipts').flatMap((u) => u.rows)
    expect(receipts.map((r) => [r.job_id, r.change_kind, r.change_id, r.user_id])).toEqual([[JOB, 'day_moved', BLOCK, 'u-lee']])
  })

  it('tells the person who lost the day and the one who gained it when the block changed hands', async () => {
    const { admin } = fakeAdmin(moved({ job_schedule_blocks: [block({ assignee_user_id: 'u-dana', work_date: '2026-12-09' })], schedule_block_events: [event(1, 'reassigned', lee('2026-12-09'), dana('2026-12-09'))] }))
    const { sendTo, words } = fakeSender()
    expect(await tellOfDayMoved(admin, BLOCK, 'u-pat', sendTo, { now: NOW, log: quiet })).toMatchObject({ told: 2, pushed: 2 })
    expect(words.map((w) => [w.userId, w.body])).toEqual([
      ['u-lee', 'You are off this job tomorrow.'],
      ['u-dana', 'You are now on this job tomorrow.'],
    ])
  })

  it('reads three drags in a minute as one move, from the first place to the last', async () => {
    const { admin } = fakeAdmin(moved({ job_schedule_blocks: [block({ work_date: '2026-12-11' })], schedule_block_events: [event(1, 'moved', lee('2026-12-09'), lee('2026-12-10')), event(2, 'moved', lee('2026-12-10'), lee('2026-12-14')), event(3, 'moved', lee('2026-12-14'), lee('2026-12-11'))] }))
    const { sendTo, words } = fakeSender()
    expect(await tellOfDayMoved(admin, BLOCK, 'u-pat', sendTo, { now: NOW, log: quiet })).toMatchObject({ told: 1 })
    expect(words.map((w) => w.body)).toEqual(['Your Wednesday is now Friday.'])
  })

  it('tells nobody twice of one move, and tells a later move in its own words over the older receipt', async () => {
    const { sendTo, sent, words } = fakeSender()
    const receipt = { id: 'r1', job_id: JOB, change_kind: 'day_moved', change_id: BLOCK, user_id: 'u-lee', told_at: '2026-12-08T20:12:05+00:00' }
    const told = fakeAdmin(moved({ job_change_receipts: [receipt] }))
    expect(await tellOfDayMoved(told.admin, BLOCK, 'u-pat', sendTo, { now: NOW, log: quiet })).toEqual({ success: true, told: 0, pushed: 0, held: 0, already: true })
    expect(sent).toEqual([])

    const again = fakeAdmin(moved({ job_change_receipts: [receipt], job_schedule_blocks: [block({ work_date: '2026-12-11' })], schedule_block_events: [event(1, 'moved', lee('2026-12-09'), lee('2026-12-10')), event(2, 'moved', lee('2026-12-10'), lee('2026-12-11'), { occurred_at: '2026-12-08T20:12:40+00:00' })] }))
    expect(await tellOfDayMoved(again.admin, BLOCK, 'u-pat', sendTo, { now: NOW, log: quiet })).toMatchObject({ told: 1, already: false })
    expect(words.map((w) => w.body)).toEqual(['Your Thursday is now Friday.'])
    expect(again.deleted.map((d) => [d.table, d.rows.map((r) => r.id)])).toEqual([['job_change_receipts', ['r1']]])
  })

  it('tells nobody of a move someone else made, of an old one, or of a new or removed block', async () => {
    const { sendTo, sent } = fakeSender()
    const why = 'The schedule holds no move of this block by you in the last ten minutes.'
    expect(await tellOfDayMoved(fakeAdmin(moved()).admin, BLOCK, 'u-lee', sendTo, { now: NOW, log: quiet })).toMatchObject({ told: 0, already: false, why })
    const old = fakeAdmin(moved({ schedule_block_events: [event(1, 'moved', lee('2026-12-09'), lee('2026-12-10'), { occurred_at: '2026-12-08T19:50:00+00:00' })] }))
    expect(await tellOfDayMoved(old.admin, BLOCK, 'u-pat', sendTo, { now: NOW, log: quiet })).toMatchObject({ told: 0, why })
    const added = fakeAdmin(moved({ schedule_block_events: [event(1, 'added', {}, lee('2026-12-10'))] }))
    expect(await tellOfDayMoved(added.admin, BLOCK, 'u-pat', sendTo, { now: NOW, log: quiet })).toMatchObject({ told: 0, why })
    expect(sent).toEqual([])
  })

  it('tells nobody of a change of hours, a move far out, or a block on no job', async () => {
    const { sendTo, sent } = fakeSender()
    const hours = fakeAdmin(moved({ schedule_block_events: [event(1, 'moved', lee('2026-12-10'), { ...lee('2026-12-10'), time_start: '09:00' })] }))
    expect(await tellOfDayMoved(hours.admin, BLOCK, 'u-pat', sendTo, { now: NOW, log: quiet })).toMatchObject({ told: 0, why: 'Nobody’s day changed.' })
    const far = fakeAdmin(moved({ job_schedule_blocks: [block({ work_date: '2026-12-22' })], schedule_block_events: [event(1, 'moved', lee('2026-12-21'), lee('2026-12-22'))] }))
    expect(await tellOfDayMoved(far.admin, BLOCK, 'u-pat', sendTo, { now: NOW, log: quiet })).toMatchObject({ told: 0, why: 'Nobody’s day in the next seven days changed.' })
    const bid = fakeAdmin(moved({ job_schedule_blocks: [block({ job_id: null })] }))
    expect(await tellOfDayMoved(bid.admin, BLOCK, 'u-pat', sendTo, { now: NOW, log: quiet })).toMatchObject({ told: 0, why: 'The block is on no job.' })
    expect(sent).toEqual([])
  })

  it('does not take a day off a person who still has another block on the job that day', async () => {
    const other = { id: 'b-2', job_id: JOB, assignee_user_id: 'u-lee', work_date: '2026-12-09', shared_block_group_id: null }
    const { admin } = fakeAdmin(moved({ job_schedule_blocks: [block(), other] }))
    const { sendTo, words } = fakeSender()
    expect(await tellOfDayMoved(admin, BLOCK, 'u-pat', sendTo, { now: NOW, log: quiet })).toMatchObject({ told: 1 })
    expect(words.map((w) => w.body)).toEqual(['You are now on this job Thursday.'])
  })

  it('tells a person the move puts on the job next week, who is on no team and no block of this week', async () => {
    const { admin } = fakeAdmin(
      moved({
        jobs_ledger_team_members: [],
        job_schedule_blocks: [block({ assignee_user_id: 'u-dana', work_date: '2026-12-14' })],
        schedule_block_events: [event(1, 'reassigned', lee('2026-12-21'), dana('2026-12-14'))],
      }),
    )
    const { sendTo, words } = fakeSender()
    expect(await tellOfDayMoved(admin, BLOCK, 'u-pat', sendTo, { now: NOW, log: quiet })).toMatchObject({ told: 1, pushed: 1 })
    expect(words.map((w) => [w.userId, w.body])).toEqual([['u-dana', 'You are now on this job Monday.']])
  })

  it('takes a linked group’s id and tells for each of its blocks', async () => {
    const second = '66666666-6666-4666-8666-666666666666'
    const { admin } = fakeAdmin(
      moved({
        job_schedule_blocks: [block({ shared_block_group_id: GROUP }), block({ id: second, assignee_user_id: 'u-dana', shared_block_group_id: GROUP })],
        schedule_block_events: [event(1, 'moved', lee('2026-12-09'), lee('2026-12-10')), event(2, 'moved', dana('2026-12-09'), dana('2026-12-10'), { block_id: second })],
      }),
    )
    const { sendTo, sent } = fakeSender()
    expect(await tellOfDayMoved(admin, GROUP, 'u-pat', sendTo, { now: NOW, log: quiet })).toEqual({ success: true, told: 2, pushed: 2, held: 0, already: false })
    expect([...sent].sort()).toEqual(['u-dana', 'u-lee'])
  })

  it('refuses a block that is not there, a caller who is nobody, and a ledger that does not read', async () => {
    const { sendTo } = fakeSender()
    expect(await tellOfDayMoved(fakeAdmin(moved({ job_schedule_blocks: [] })).admin, BLOCK, 'u-pat', sendTo, { now: NOW, log: quiet })).toEqual({ error: 'No block of the schedule with that id', status: 404 })
    expect(await tellOfDayMoved(fakeAdmin(moved()).admin, BLOCK, null, sendTo, { now: NOW, log: quiet })).toMatchObject({ status: 400 })
    const down = fakeAdmin(moved({ schedule_block_events: { error: { message: 'timeout' } } }))
    expect(await tellOfDayMoved(down.admin, BLOCK, 'u-pat', sendTo, { now: NOW, log: quiet })).toEqual({ error: 'Could not read the move: timeout', status: 500 })
  })

  it('goes through the one dispatcher', async () => {
    const { admin } = fakeAdmin(moved())
    const { sendTo, sent } = fakeSender()
    expect(await tellOfChange(admin, { kind: 'day_moved', id: BLOCK }, 'u-pat', sendTo, { now: NOW, log: quiet })).toMatchObject({ told: 1 })
    expect(sent).toEqual(['u-lee'])
  })
})
