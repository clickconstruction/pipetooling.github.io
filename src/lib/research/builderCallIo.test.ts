import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ResearchPermitRow } from './permitResearch'

/**
 * The call's writers (punch list #465, step 3), over a database that only records what it was asked.
 * What is held here: which table each write lands on, with which columns, and that a refusal is thrown
 * with its reason. Every name is made up.
 */
type Asked = { table: string; verb: 'select' | 'insert' | 'update'; row?: unknown; filters: Array<[string, string, unknown]> }
const db = vi.hoisted(() => ({
  asked: [] as Asked[],
  /** What each ask answers, by table and verb. */
  answers: {} as Record<string, { data?: unknown; error?: { message: string } | null }>,
}))
const verdicts = vi.hoisted(() => ({ recordVerdict: vi.fn() }))
const marketIo = vi.hoisted(() => ({ recordCallAnswer: vi.fn() }))

vi.mock('../supabase', () => {
  const from = (table: string) => {
    const ask: Asked = { table, verb: 'select', filters: [] }
    const answer = () => Promise.resolve({ data: null, error: null, ...(db.answers[`${ask.table}.${ask.verb}`] ?? {}) })
    const chain: Record<string, unknown> = {}
    const note = (name: string) => (column: string, value?: unknown) => {
      ask.filters.push([name, column, value])
      return chain
    }
    Object.assign(chain, {
      select: () => chain,
      insert: (row: unknown) => {
        ask.verb = 'insert'
        ask.row = row
        return chain
      },
      update: (row: unknown) => {
        ask.verb = 'update'
        ask.row = row
        return chain
      },
      eq: note('eq'),
      ilike: note('ilike'),
      is: note('is'),
      order: note('order'),
      limit: note('limit'),
      single: () => answer(),
      maybeSingle: () => answer(),
      then: (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => answer().then(ok, bad),
    })
    db.asked.push(ask)
    return chain
  }
  return { supabase: { from } }
})
vi.mock('../companyOwner', () => ({ resolveCompanyOwnerUserId: vi.fn().mockResolvedValue('owner-1') }))
vi.mock('./permitResearchIo', () => verdicts)
vi.mock('./permitMarketIo', () => marketIo)

import { CALL_LEAD_NOTE, builderCallWriters } from './builderCallIo'

const permit = (id: string, over: Partial<ResearchPermitRow> = {}): ResearchPermitRow =>
  ({ id, city: 'Austin', zip: '78701', stage: 'applied', permit_number: `BP-${id}`, permit_type: 'Commercial building', project_name: null, work_type: 'New commercial', area_sf: 6200, address: '900 Tanner Row', filed_on: '2026-11-05', declared_value: 2_400_000, contact: 'Dana Whitlock, Sable Creek Construction', plumber: null, plumber_permit_on: null, verdict: null, verdict_reason_code: null, verdict_for_user: null, ...over }) as ResearchPermitRow
const PERMITS = [permit('a'), permit('b', { verdict_for_user: 'u7' })]
const make = (role: 'gc' | 'owner' = 'gc') => builderCallWriters({ name: 'Sable Creek Construction', builderKey: 'sablecreekconstruction', role, userId: 'u1', todayYmd: '2026-12-04', permits: PERMITS, note: 'Called about 2 jobs. Open to us: 900 Tanner Row.' })
const writes = () => db.asked.filter((a) => a.verb !== 'select')

beforeEach(() => {
  db.asked.length = 0
  db.answers = {}
  verdicts.recordVerdict.mockReset().mockResolvedValue(undefined)
  marketIo.recordCallAnswer.mockReset().mockResolvedValue(undefined)
})

describe('The lead', () => {
  it('an open lead of the same name on the role’s deck is reused, the oldest first, and nothing is written', async () => {
    db.answers['prospects.select'] = { data: [{ id: 'lead-7' }] }
    expect(await make('gc').lead()).toEqual({ prospectId: 'lead-7', made: false })
    expect(db.asked[0]?.filters).toEqual([
      ['eq', 'kind', 'customer'],
      ['ilike', 'company_name', 'Sable Creek Construction'],
      ['is', 'prospect_fit_status', null],
      ['order', 'created_at', { ascending: true }],
      ['order', 'id', { ascending: true }],
      ['limit', 1, undefined],
    ])
    expect(writes()).toEqual([])
  })

  it('with none, a lead is made under the company’s name on that deck, with the call as its note and no site as its address', async () => {
    db.answers['prospects.select'] = { data: [] }
    db.answers['prospects.insert'] = { data: { id: 'lead-new' } }
    expect(await make('owner').lead()).toEqual({ prospectId: 'lead-new', made: true })
    expect(db.asked[0]?.filters[0]).toEqual(['eq', 'kind', 'gc_lead'])
    const made = writes()[0]
    expect(made?.table).toBe('prospects')
    expect(made?.row).toMatchObject({ kind: 'gc_lead', company_name: 'Sable Creek Construction', company_role: 'owner', source: 'A permit', master_user_id: 'owner-1', created_by: 'u1', notes: CALL_LEAD_NOTE, address: null, warmth_count: 0 })
  })

  it('a refusal is thrown with its reason', async () => {
    db.answers['prospects.select'] = { error: { message: 'permission denied for table prospects' } }
    await expect(make().lead()).rejects.toThrow('Could not look for the company on Prospects: permission denied for table prospects')
    db.answers['prospects.select'] = { data: [] }
    db.answers['prospects.insert'] = { error: { message: 'new row violates row-level security policy' } }
    await expect(make().lead()).rejects.toThrow('Could not make the lead: new row violates row-level security policy')
  })
})

describe('The call’s line', () => {
  it('is one Answered on the lead, as the calling deck writes one, and the lead is stamped and warmed by one', async () => {
    db.answers['prospects.select'] = { data: { warmth_count: 2 } }
    await make().logCall('lead-7')
    const [line, stamp] = writes()
    expect(line).toMatchObject({ table: 'prospect_comments', verb: 'insert', row: { prospect_id: 'lead-7', created_by: 'u1', comment_text: 'Called about 2 jobs. Open to us: 900 Tanner Row.', interaction_type: 'answered' } })
    expect(stamp).toMatchObject({ table: 'prospects', verb: 'update', filters: [['eq', 'id', 'lead-7']] })
    expect(stamp?.row).toMatchObject({ warmth_count: 3 })
    expect(typeof (stamp?.row as { last_contact?: unknown }).last_contact).toBe('string')
  })

  it('a refused line is thrown with its reason, and the lead is not stamped', async () => {
    db.answers['prospect_comments.insert'] = { error: { message: 'no signal' } }
    await expect(make().logCall('lead-7')).rejects.toThrow('Could not log the call on the lead: no signal')
    expect(writes().length).toBe(1)
  })
})

describe('An answer on a job', () => {
  it('open to us on the Customers deck: the permit is a note on the lead, then the job is pursued with the lead', async () => {
    await make('gc').pursue('a', 'lead-7')
    const [note] = writes()
    expect(note).toMatchObject({ table: 'prospect_comments', verb: 'insert', row: { prospect_id: 'lead-7', created_by: 'u1', interaction_type: 'user_comment' } })
    expect((note?.row as { comment_text: string }).comment_text).toContain('From the permit ledger: Commercial building BP-a')
    expect(verdicts.recordVerdict).toHaveBeenCalledWith({ permitId: 'a', verdict: 'approach', reason: 'Open to us, said on a call about all their jobs.', lookAgainOn: null, prospectId: 'lead-7', userId: 'u1', pursueFor: 'this_job', forUserId: 'u1' })
  })

  it('open to us on Jobs to GC: the permit is a job on the lead, and the person it was handed to keeps it', async () => {
    await make('owner').pursue('b', 'lead-7')
    const [jobRow] = writes()
    expect(jobRow).toMatchObject({ table: 'prospect_jobs', verb: 'insert', row: { prospect_id: 'lead-7', created_by: 'u1', status: 'open', address: '900 Tanner Row, Austin, 78701' } })
    expect(verdicts.recordVerdict).toHaveBeenCalledWith(expect.objectContaining({ permitId: 'b', verdict: 'approach', prospectId: 'lead-7', forUserId: 'u7' }))
  })

  it('a permit that will not go on the lead leaves the job where it is', async () => {
    db.answers['prospect_comments.insert'] = { error: { message: 'no signal' } }
    await expect(make('gc').pursue('a', 'lead-7')).rejects.toThrow('Could not put the permit on the lead: no signal')
    expect(verdicts.recordVerdict).not.toHaveBeenCalled()
  })

  it('has a plumber closes the job, and writes nothing on a lead', async () => {
    await make().close('a')
    expect(writes()).toEqual([])
    expect(verdicts.recordVerdict).toHaveBeenCalledWith({ permitId: 'a', verdict: 'taken', reason: 'Has a plumber, said on a call about all their jobs.', lookAgainOn: null, prospectId: null, userId: 'u1' })
  })

  it('not out to bid yet sends the job to Investigating with a day to look again', async () => {
    await make().look('b')
    expect(writes()).toEqual([])
    expect(verdicts.recordVerdict).toHaveBeenCalledWith({ permitId: 'b', verdict: 'look', reason: 'Not out to bid yet, said on a call about all their jobs.', lookAgainOn: '2026-12-18', prospectId: null, userId: 'u1', forUserId: 'u7' })
  })

  it('a job open to us answers the name on Market’s call list as Pursuing, about that job and on the call’s lead', async () => {
    await make().market('a', 'lead-7')
    expect(writes()).toEqual([])
    expect(verdicts.recordVerdict).not.toHaveBeenCalled()
    // The row Market's own Pursue press appends: a quarter out, the city of the job, the lead and the permit.
    expect(marketIo.recordCallAnswer).toHaveBeenCalledWith({ builderKey: 'sablecreekconstruction', answer: 'pursue', reason: 'Open to us, said on a call about all their jobs.', lookAgainOn: '2027-03-04', city: 'Austin', prospectId: 'lead-7', permitId: 'a' })
  })

  it('a refusal on Market’s call list is thrown with its reason', async () => {
    marketIo.recordCallAnswer.mockRejectedValue(new Error('Failed to keep the answer: refused'))
    await expect(make().market('a', 'lead-7')).rejects.toThrow('Failed to keep the answer: refused')
  })

  it('a job that left the page is refused in words, and nothing is written', async () => {
    await expect(make().close('gone')).rejects.toThrow('This job is no longer on the page. Read the page again.')
    expect(verdicts.recordVerdict).not.toHaveBeenCalled()
  })
})
