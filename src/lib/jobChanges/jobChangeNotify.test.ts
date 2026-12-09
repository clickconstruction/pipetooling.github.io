import { describe, expect, it } from 'vitest'
import { changeOrderSignedFacts, notifyChangeOrderSigned, notifyJobChange, theBidsOneJob } from '../../../supabase/functions/_shared/jobChangeNotify'
import { heldKind } from '../messages/whatWaited'
import { JOB_CHANGE_TEMPLATE } from './changePushWords'

/**
 * The sender behind a change on a job (punch list #494, PR 2), run over canned tables. Tue Dec 8, 2026, 2:13 PM in
 * Chicago (CST, UTC-6): the week is Mon Dec 7 to Sun Dec 13. Lee is on the team, Dana is on the schedule Friday, Ruth
 * was on it last week, Noel has left. Nothing here is a real row.
 */
const NOW = new Date(Date.UTC(2026, 11, 8, 20, 13))
const JOB = 'job-1'

type Row = Record<string, unknown>
type Tables = Record<string, Row[] | { error: { message: string } }>
type ReadError = { message: string } | null
/** The part of a query the sender uses. */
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
  upsert(rows: Row[], opts: { onConflict: string; ignoreDuplicates: boolean }): Promise<{ error: ReadError }>
  then(resolve: (v: { data: Row[] | null; error: ReadError }) => unknown): Promise<unknown>
}

const TABLES: Tables = {
  jobs_ledger: [
    { id: JOB, job_name: 'Cedar Hollow Lofts', bid_id: 'bid-1' },
    { id: 'job-2', job_name: 'Marsh Street Duplex', bid_id: 'bid-2' },
    { id: 'job-3', job_name: 'Marsh Street Duplex, unit B', bid_id: 'bid-2' },
  ],
  jobs_ledger_team_members: [
    { job_id: JOB, user_id: 'u-lee', created_at: '2026-12-01T15:00:00Z' },
    { job_id: JOB, user_id: 'u-noel', created_at: '2026-12-02T15:00:00Z' },
    { job_id: 'job-2', user_id: 'u-else', created_at: '2026-12-02T15:00:00Z' },
  ],
  job_schedule_blocks: [
    { job_id: JOB, assignee_user_id: 'u-dana', work_date: '2026-12-11' },
    { job_id: JOB, assignee_user_id: 'u-ruth', work_date: '2026-12-04' },
    { job_id: 'job-2', assignee_user_id: 'u-else', work_date: '2026-12-09' },
  ],
  users: [
    { id: 'u-lee', name: 'Lee Okafor', role: 'helpers', archived_at: null, is_digital_twin: false },
    { id: 'u-dana', name: 'Dana Whitlock', role: 'subcontractor', archived_at: null, is_digital_twin: false },
    { id: 'u-ruth', name: 'Ruth Avery', role: 'helpers', archived_at: null, is_digital_twin: false },
    { id: 'u-noel', name: 'Noel Park', role: 'helpers', archived_at: '2026-11-01T15:00:00Z', is_digital_twin: false },
    { id: 'u-else', name: 'Sam Ibarra', role: 'helpers', archived_at: null, is_digital_twin: false },
  ],
  user_push_hours: [],
  estimates: [
    { id: 'co-4', doc_kind: 'change_order', job_ledger_id: JOB, title: 'Add two hose bibs at the east wall', change_order_fields: { impact_on_schedule: '+1 working day' } },
    { id: 'est-1', doc_kind: 'estimate', job_ledger_id: JOB, title: 'Water heater', change_order_fields: null },
    { id: 'co-5', doc_kind: 'change_order', job_ledger_id: null, bid_id: null, title: 'No job and no bid', change_order_fields: null },
    // As every change order is at the instant it is signed: on a bid, and on no job until the office puts it on one.
    { id: 'co-6', doc_kind: 'change_order', job_ledger_id: null, bid_id: 'bid-1', title: 'Move the cleanout to the north wall', change_order_fields: null },
    { id: 'co-7', doc_kind: 'change_order', job_ledger_id: null, bid_id: 'bid-2', title: 'A bid with two jobs', change_order_fields: null },
    { id: 'co-8', doc_kind: 'change_order', job_ledger_id: null, bid_id: 'bid-9', title: 'A bid with no job', change_order_fields: null },
  ],
}

/**
 * A service-role client over canned tables: the filters the sender uses, every insert kept, the papers lock by id.
 * An upsert is kept with its rule of once, and a table that is down refuses it.
 */
function fakeAdmin(tables: Tables = TABLES, papersOwedBy: string[] = []) {
  const inserted: Array<{ table: string; rows: Row[] }> = []
  const upserted: Array<{ table: string; rows: Row[]; onConflict: string; ignoreDuplicates: boolean }> = []
  const from = (table: string) => {
    const source = tables[table]
    let rows: Row[] = Array.isArray(source) ? [...source] : []
    const error: ReadError = Array.isArray(source) || !source ? null : source.error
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
      insert: async (toInsert) => {
        inserted.push({ table, rows: toInsert })
        return { error: null }
      },
      upsert: async (toUpsert, opts) => {
        if (error) return { error }
        upserted.push({ table, rows: toUpsert, ...opts })
        return { error: null }
      },
      then: (resolve) => Promise.resolve({ data: error ? null : rows, error }).then(resolve),
    }
    return q
  }
  const rpc = async (_fn: string, args?: Record<string, unknown>) => ({ data: papersOwedBy.includes(String(args?.p_user_id)), error: null })
  return { admin: { from, rpc }, inserted, upserted }
}

/** A sender that reaches one device of everyone but the ids given, and keeps what it sent. */
function fakeSender(noDevice: string[] = []) {
  const sent: Array<{ userId: string; payload: { title: string; body: string; url: string; tag: string } }> = []
  const sendTo = async (userId: string, payload: string) => {
    if (noDevice.includes(userId)) return 0
    sent.push({ userId, payload: JSON.parse(payload) })
    return 1
  }
  return { sendTo, sent }
}

const quiet = () => undefined

describe('changeOrderSignedFacts', () => {
  it('reads a change order on a job: its title and its own schedule words', () => {
    expect(changeOrderSignedFacts({ id: 'co-4', doc_kind: 'change_order', job_ledger_id: JOB, title: ' Add two hose bibs ', change_order_fields: { impact_on_schedule: ' +1 working day ' } })).toEqual({
      jobId: JOB,
      facts: { kind: 'change_order_signed', changeId: 'co-4', what: 'Add two hose bibs', scheduleImpact: '+1 working day' },
    })
  })

  it('takes the first line of the description when there is no title', () => {
    const got = changeOrderSignedFacts({ id: 'co-4', doc_kind: 'change_order', job_ledger_id: JOB, title: '', change_order_fields: { description_of_change: '\n  Move the cleanout  \nto the north wall' } })
    expect(got?.facts).toMatchObject({ what: 'Move the cleanout', scheduleImpact: null })
  })

  it('takes the bid’s one job when the row names none, and the row’s own job first', () => {
    expect(changeOrderSignedFacts({ id: 'co-6', doc_kind: 'change_order', job_ledger_id: null, title: 'x' }, JOB)?.jobId).toBe(JOB)
    expect(changeOrderSignedFacts({ id: 'co-4', doc_kind: 'change_order', job_ledger_id: JOB, title: 'x' }, 'job-2')?.jobId).toBe(JOB)
    expect(changeOrderSignedFacts({ id: 'est-1', doc_kind: 'estimate', job_ledger_id: null, title: 'x' }, JOB)).toBeNull()
  })

  it('is null for an estimate, for a change order on no job and for no row', () => {
    expect(changeOrderSignedFacts({ id: 'est-1', doc_kind: 'estimate', job_ledger_id: JOB, title: 'x' })).toBeNull()
    expect(changeOrderSignedFacts({ id: 'co-5', doc_kind: 'change_order', job_ledger_id: null, title: 'x' })).toBeNull()
    expect(changeOrderSignedFacts(null)).toBeNull()
  })
})

describe('theBidsOneJob', () => {
  it('is the job when the bid has exactly one, and nothing for none or several', () => {
    expect(theBidsOneJob([JOB])).toBe(JOB)
    expect(theBidsOneJob([JOB, JOB])).toBe(JOB)
    expect(theBidsOneJob([])).toBeNull()
    expect(theBidsOneJob([JOB, 'job-2'])).toBeNull()
    expect(theBidsOneJob([null, ''])).toBeNull()
  })
})

describe('notifyChangeOrderSigned', () => {
  it('tells the job’s team and whoever is on its schedule this week, each in their own words', async () => {
    const { admin, inserted } = fakeAdmin()
    const { sendTo, sent } = fakeSender()
    const result = await notifyChangeOrderSigned(admin, 'co-4', sendTo, { now: NOW, log: quiet })
    expect(result).toMatchObject({ people: ['u-lee', 'u-dana'], sent: ['u-lee', 'u-dana'], held: [], noDevice: [], papersOwed: [], devices: 2 })
    expect(result?.leftOut).toEqual([{ userId: 'u-noel', name: 'Noel Park', reason: 'archived' }])
    expect(sent.map((s) => [s.userId, s.payload.title, s.payload.body, s.payload.url, s.payload.tag])).toEqual([
      ['u-lee', 'Cedar Hollow Lofts · the work changed', 'Add two hose bibs at the east wall. Signed by the customer. Schedule: +1 working day.', '/dashboard', 'job-change-co-4'],
      ['u-dana', 'Cedar Hollow Lofts · the work changed', 'Add two hose bibs at the east wall. Signed by the customer. Schedule: +1 working day. You are on this job Friday.', '/dashboard', 'job-change-co-4'],
    ])
    const rows = inserted.filter((i) => i.table === 'notification_history').flatMap((i) => i.rows)
    expect(rows.map((r) => [r.recipient_user_id, r.template_type, r.channel])).toEqual([
      ['u-lee', 'job_change_order_signed', 'push'],
      ['u-dana', 'job_change_order_signed', 'push'],
    ])
  })

  it('tells the people on the bid’s one job of a change order signed before it is on any job', async () => {
    const { admin, upserted } = fakeAdmin()
    const { sendTo, sent } = fakeSender()
    const result = await notifyChangeOrderSigned(admin, 'co-6', sendTo, { now: NOW, log: quiet })
    expect(result).toMatchObject({ people: ['u-lee', 'u-dana'], sent: ['u-lee', 'u-dana'], devices: 2, receipts: 2 })
    expect(sent.map((s) => [s.userId, s.payload.title, s.payload.tag])).toEqual([
      ['u-lee', 'Cedar Hollow Lofts · the work changed', 'job-change-co-6'],
      ['u-dana', 'Cedar Hollow Lofts · the work changed', 'job-change-co-6'],
    ])
    const receipts = upserted.filter((u) => u.table === 'job_change_receipts').flatMap((u) => u.rows)
    expect(receipts.map((r) => [r.job_id, r.change_id, r.user_id])).toEqual([
      [JOB, 'co-6', 'u-lee'],
      [JOB, 'co-6', 'u-dana'],
    ])
  })

  it('tells nobody when the bid has several jobs, no job, or the change order names no bid', async () => {
    const { admin, inserted, upserted } = fakeAdmin()
    const { sendTo, sent } = fakeSender()
    expect(await notifyChangeOrderSigned(admin, 'co-7', sendTo, { now: NOW, log: quiet })).toBeNull()
    expect(await notifyChangeOrderSigned(admin, 'co-8', sendTo, { now: NOW, log: quiet })).toBeNull()
    expect(await notifyChangeOrderSigned(admin, 'co-5', sendTo, { now: NOW, log: quiet })).toBeNull()
    expect(sent).toEqual([])
    expect(inserted).toEqual([])
    expect(upserted).toEqual([])
  })

  it('says a failed read of the bid’s jobs and tells nobody, without throwing', async () => {
    const said: string[] = []
    const { admin } = fakeAdmin({ ...TABLES, jobs_ledger: { error: { message: 'jobs are down' } } })
    expect(await notifyChangeOrderSigned(admin, 'co-6', fakeSender().sendTo, { now: NOW, log: (m) => said.push(m) })).toBeNull()
    expect(said.join(' ')).toContain('jobs are down')
  })

  it('tells nobody of an estimate, or of a change order on no job', async () => {
    const { admin, inserted } = fakeAdmin()
    const { sendTo, sent } = fakeSender()
    expect(await notifyChangeOrderSigned(admin, 'est-1', sendTo, { now: NOW, log: quiet })).toBeNull()
    expect(await notifyChangeOrderSigned(admin, 'co-5', sendTo, { now: NOW, log: quiet })).toBeNull()
    expect(await notifyChangeOrderSigned(admin, 'nope', sendTo, { now: NOW, log: quiet })).toBeNull()
    expect(sent).toEqual([])
    expect(inserted).toEqual([])
  })

  it('says a failed read and tells nobody, without throwing', async () => {
    const said: string[] = []
    const { admin } = fakeAdmin({ ...TABLES, estimates: { error: { message: 'boom' } } })
    expect(await notifyChangeOrderSigned(admin, 'co-4', fakeSender().sendTo, { now: NOW, log: (m) => said.push(m) })).toBeNull()
    expect(said.join(' ')).toContain('boom')
  })
})

describe('notifyJobChange', () => {
  const facts = { kind: 'change_order_signed' as const, changeId: 'co-4', what: 'Add two hose bibs at the east wall', scheduleImpact: null }

  it('holds a person outside their Push me hours with a row and no push', async () => {
    // Lee is pushed mornings only, so at 2:13 PM he is off.
    const { admin, inserted } = fakeAdmin({ ...TABLES, user_push_hours: [{ user_id: 'u-lee', days: [0, 1, 2, 3, 4, 5, 6], opens: '06:00', closes: '12:00' }] })
    const { sendTo, sent } = fakeSender()
    const result = await notifyJobChange(admin, { jobId: JOB, facts, now: NOW, log: quiet }, sendTo)
    expect(result).toMatchObject({ sent: ['u-dana'], held: ['u-lee'], devices: 1 })
    expect(sent.map((s) => s.userId)).toEqual(['u-dana'])
    const rows = inserted.flatMap((i) => i.rows)
    expect(rows.find((r) => r.recipient_user_id === 'u-lee')).toMatchObject({ channel: 'held', template_type: 'job_change_order_signed' })
  })

  it('pushes nobody at 9 PM who set no hours: each is held with a row, back at 6 AM', async () => {
    const night = new Date(Date.UTC(2026, 11, 9, 3, 0))
    const { admin, inserted } = fakeAdmin()
    const { sendTo, sent } = fakeSender()
    const result = await notifyJobChange(admin, { jobId: JOB, facts, now: night, log: quiet }, sendTo)
    expect(result).toMatchObject({ people: ['u-lee', 'u-dana'], sent: [], held: ['u-lee', 'u-dana'], devices: 0 })
    expect(sent).toEqual([])
    expect(inserted.flatMap((i) => i.rows).map((r) => [r.recipient_user_id, r.channel])).toEqual([
      ['u-lee', 'held'],
      ['u-dana', 'held'],
    ])
  })

  it('pushes a person at 9 PM whose own hours run that late', async () => {
    const night = new Date(Date.UTC(2026, 11, 9, 3, 0))
    const { admin } = fakeAdmin({ ...TABLES, user_push_hours: [{ user_id: 'u-lee', days: [0, 1, 2, 3, 4, 5, 6], opens: '06:00', closes: '23:00' }] })
    const result = await notifyJobChange(admin, { jobId: JOB, facts, now: night, log: quiet }, fakeSender().sendTo)
    expect(result).toMatchObject({ sent: ['u-lee'], held: ['u-dana'] })
  })

  it('leaves out a person who still owes the job a paper, and tells the rest', async () => {
    const { admin } = fakeAdmin(TABLES, ['u-dana'])
    const { sendTo, sent } = fakeSender()
    const result = await notifyJobChange(admin, { jobId: JOB, facts, now: NOW, log: quiet }, sendTo)
    expect(result).toMatchObject({ people: ['u-lee', 'u-dana'], sent: ['u-lee'], papersOwed: ['u-dana'] })
    expect(sent.map((s) => s.userId)).toEqual(['u-lee'])
  })

  it('leaves out the person who made the change', async () => {
    const { admin } = fakeAdmin()
    const result = await notifyJobChange(admin, { jobId: JOB, facts, madeBy: 'u-lee', now: NOW, log: quiet }, fakeSender().sendTo)
    expect(result.people).toEqual(['u-dana'])
    expect(result.leftOut).toContainEqual({ userId: 'u-lee', name: 'Lee Okafor', reason: 'made_the_change' })
  })

  it('names a person with no device, and writes no sent row for them', async () => {
    const { admin, inserted } = fakeAdmin()
    const result = await notifyJobChange(admin, { jobId: JOB, facts, now: NOW, log: quiet }, fakeSender(['u-dana']).sendTo)
    expect(result).toMatchObject({ sent: ['u-lee'], noDevice: ['u-dana'], devices: 1 })
    expect(inserted.flatMap((i) => i.rows).map((r) => r.recipient_user_id)).toEqual(['u-lee'])
  })

  it('pushes nobody with no sender, and still counts the people', async () => {
    const { admin } = fakeAdmin()
    const result = await notifyJobChange(admin, { jobId: JOB, facts, now: NOW, log: quiet }, null)
    expect(result).toMatchObject({ people: ['u-lee', 'u-dana'], sent: [], noDevice: ['u-lee', 'u-dana'], devices: 0 })
  })

  it('tells nobody on a job with no team and nobody scheduled', async () => {
    const { admin, inserted } = fakeAdmin({ ...TABLES, jobs_ledger_team_members: [], job_schedule_blocks: [] })
    const { sendTo, sent } = fakeSender()
    expect(await notifyJobChange(admin, { jobId: JOB, facts, now: NOW, log: quiet }, sendTo)).toMatchObject({ people: [], sent: [], devices: 0 })
    expect(sent).toEqual([])
    expect(inserted).toEqual([])
  })

  it('says a failed read and tells nobody, without throwing', async () => {
    for (const table of ['jobs_ledger', 'jobs_ledger_team_members', 'job_schedule_blocks', 'users']) {
      const said: string[] = []
      const { admin } = fakeAdmin({ ...TABLES, [table]: { error: { message: `${table} is down` } } })
      const { sendTo, sent } = fakeSender()
      expect(await notifyJobChange(admin, { jobId: JOB, facts, now: NOW, log: (m) => said.push(m) }, sendTo)).toMatchObject({ people: [], sent: [] })
      expect(said.join(' ')).toContain(`${table} is down`)
      expect(sent).toEqual([])
    }
  })

  it('tells nobody of a job that is not there', async () => {
    const { admin } = fakeAdmin()
    expect(await notifyJobChange(admin, { jobId: 'job-9', facts, now: NOW, log: quiet }, fakeSender().sendTo)).toMatchObject({ people: [], sent: [] })
  })
})

describe('a moved day', () => {
  // Ruth is on no block of this week and on no team: her Thursday here was her only day, and it went to Sam, who is
  // on another job's team alone. Neither is on this job by the team or by this week's schedule.
  const facts = {
    kind: 'day_moved' as const,
    changeId: 'block-7',
    moves: [
      { userId: 'u-ruth', was: '2026-12-10', now: null },
      { userId: 'u-else', was: null, now: '2026-12-14' },
    ],
  }

  it('tells the people it moves, on the team or not, and nobody else on the job', async () => {
    const { admin, upserted } = fakeAdmin()
    const { sendTo, sent } = fakeSender()
    const result = await notifyJobChange(admin, { jobId: JOB, facts, now: NOW, log: quiet }, sendTo)
    expect(sent.map((p) => p.userId).sort()).toEqual(['u-else', 'u-ruth'])
    expect(result.receipts).toBe(2)
    expect(Object.fromEntries(sent.map((p) => [p.userId, [p.payload.title, p.payload.body]]))).toEqual({
      'u-ruth': ['Cedar Hollow Lofts · your day moved', 'You are off this job Thursday.'],
      'u-else': ['Cedar Hollow Lofts · your day moved', 'You are now on this job Monday.'],
    })
    expect(upserted.flatMap((u) => u.rows).map((r) => r.user_id).sort()).toEqual(['u-else', 'u-ruth'])
  })

  it('leaves out the person who made the move, and a person moved who has left', async () => {
    const { admin } = fakeAdmin()
    const { sendTo, sent } = fakeSender()
    await notifyJobChange(admin, { jobId: JOB, facts: { ...facts, moves: [...facts.moves, { userId: 'u-noel', was: '2026-12-09', now: null }] }, madeBy: 'u-else', now: NOW, log: quiet }, sendTo)
    expect(sent.map((p) => p.userId)).toEqual(['u-ruth'])
  })
})

describe('the receipt of a change', () => {
  const facts = { kind: 'change_order_signed' as const, changeId: 'co-4', what: 'Add two hose bibs at the east wall', scheduleImpact: null }

  it('keeps one row for each person told, with the words of their own push', async () => {
    const { admin, upserted } = fakeAdmin()
    const { sendTo } = fakeSender()
    const result = await notifyJobChange(admin, { jobId: JOB, facts, now: NOW, log: quiet }, sendTo)
    expect(result.receipts).toBe(2)
    expect(upserted).toHaveLength(1)
    // Once for a change and a person: a second run adds nothing and takes no I saw it back.
    expect(upserted[0]).toMatchObject({ table: 'job_change_receipts', onConflict: 'change_kind,change_id,user_id', ignoreDuplicates: true })
    expect(upserted[0]?.rows).toEqual([
      { job_id: JOB, change_kind: 'change_order_signed', change_id: 'co-4', user_id: 'u-lee', title: 'Cedar Hollow Lofts · the work changed', body: 'Add two hose bibs at the east wall. Signed by the customer.', push: 'sent' },
      { job_id: JOB, change_kind: 'change_order_signed', change_id: 'co-4', user_id: 'u-dana', title: 'Cedar Hollow Lofts · the work changed', body: 'Add two hose bibs at the east wall. Signed by the customer. You are on this job Friday.', push: 'sent' },
    ])
  })

  it('keeps a row for a person held, for one with no device and for one who owes the job a paper', async () => {
    // At 9 PM Lee, who set no hours, is held. Dana still owes the job a paper.
    const held = fakeAdmin(TABLES, ['u-dana'])
    await notifyJobChange(held.admin, { jobId: JOB, facts, now: new Date(Date.UTC(2026, 11, 9, 3, 0)), log: quiet }, fakeSender().sendTo)
    expect(held.upserted[0]?.rows.map((r) => [r.user_id, r.push])).toEqual([['u-lee', 'held'], ['u-dana', 'papers_owed']])

    const none = fakeAdmin()
    await notifyJobChange(none.admin, { jobId: JOB, facts, now: NOW, log: quiet }, fakeSender(['u-lee']).sendTo)
    expect(none.upserted[0]?.rows.map((r) => [r.user_id, r.push])).toEqual([['u-lee', 'no_device'], ['u-dana', 'sent']])
  })

  it('keeps no row for the person who made the change, and none on a job with nobody', async () => {
    const made = fakeAdmin()
    await notifyJobChange(made.admin, { jobId: JOB, facts, madeBy: 'u-lee', now: NOW, log: quiet }, fakeSender().sendTo)
    expect(made.upserted[0]?.rows.map((r) => r.user_id)).toEqual(['u-dana'])

    const nobody = fakeAdmin({ ...TABLES, jobs_ledger_team_members: [], job_schedule_blocks: [] })
    const result = await notifyJobChange(nobody.admin, { jobId: JOB, facts, now: NOW, log: quiet }, fakeSender().sendTo)
    expect(result.receipts).toBe(0)
    expect(nobody.upserted).toEqual([])
  })

  it('says a failed write and still tells the people', async () => {
    const said: string[] = []
    const { admin } = fakeAdmin({ ...TABLES, job_change_receipts: { error: { message: 'receipts are down' } } })
    const { sendTo, sent } = fakeSender()
    const result = await notifyJobChange(admin, { jobId: JOB, facts, now: NOW, log: (m) => said.push(m) }, sendTo)
    expect(result).toMatchObject({ sent: ['u-lee', 'u-dana'], receipts: 0 })
    expect(sent.map((s) => s.userId)).toEqual(['u-lee', 'u-dana'])
    expect(said.join(' ')).toContain('job_change_receipts write error, no receipt kept: receipts are down')
  })
})

describe('the Dashboard’s While you were off line', () => {
  it('names each kind of change a held push was for', () => {
    expect(heldKind(JOB_CHANGE_TEMPLATE.change_order_signed)).toBe('change on a job')
    expect(heldKind(JOB_CHANGE_TEMPLATE.rfi_answered)).toBe('answered question')
    expect(heldKind(JOB_CHANGE_TEMPLATE.day_moved)).toBe('moved day')
  })
})
