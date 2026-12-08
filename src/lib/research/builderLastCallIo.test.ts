import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * The read behind *Never called* (punch list #465, step 3's leftover), over a database that only records what
 * it was asked. What is held here: the gate is asked first, the leads are matched as the page's call matches
 * its lead, the calls are the deck's two kinds, and a refusal is thrown with its reason. Every name is made up.
 */
type Asked = { table: string; filters: Array<[string, string, unknown]> }
const db = vi.hoisted(() => ({
  asked: [] as Asked[],
  rpcs: [] as string[],
  mayRead: { data: true as unknown, error: null as { message: string; code?: string } | null },
  answers: {} as Record<string, { data?: unknown; error?: { message: string; code?: string } | null }>,
}))

vi.mock('../supabase', () => {
  const from = (table: string) => {
    const ask: Asked = { table, filters: [] }
    const answer = () => Promise.resolve({ data: null, error: null, ...(db.answers[table] ?? {}) })
    const chain: Record<string, unknown> = {}
    const note = (name: string) => (column: string, value?: unknown) => {
      ask.filters.push([name, column, value])
      return chain
    }
    Object.assign(chain, {
      select: () => chain,
      ilike: note('ilike'),
      in: note('in'),
      order: note('order'),
      limit: note('limit'),
      then: (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => answer().then(ok, bad),
    })
    db.asked.push(ask)
    return chain
  }
  const rpc = (name: string) => {
    db.rpcs.push(name)
    return Promise.resolve(db.mayRead)
  }
  return { supabase: { from, rpc } }
})

import { CALLS_READ_MAX, LEADS_READ_MAX, loadBuilderCalls } from './builderLastCallIo'

const asksOf = (table: string) => db.asked.filter((a) => a.table === table)

beforeEach(() => {
  db.asked.length = 0
  db.rpcs.length = 0
  db.mayRead = { data: true, error: null }
  db.answers = {}
})

describe('the calls logged on a company’s leads', () => {
  it('is null for a reader who may not read leads, and reads no table', async () => {
    db.mayRead = { data: false, error: null }
    expect(await loadBuilderCalls('Sable Creek Construction')).toBeNull()
    expect(db.rpcs).toEqual(['user_has_prospects_staff_access'])
    expect(db.asked).toEqual([])
  })

  it('is no lead and no call when no lead holds the name, and never asks for calls', async () => {
    db.answers.prospects = { data: [] }
    expect(await loadBuilderCalls('Sable Creek Construction')).toEqual({ leads: 0, calls: 0, last: null })
    expect(asksOf('prospect_comments')).toEqual([])
  })

  it('matches the lead by the whole name, any case, on either deck', async () => {
    db.answers.prospects = { data: [] }
    await loadBuilderCalls('  Sable Creek Construction  ')
    expect(asksOf('prospects')[0]?.filters).toEqual([
      ['ilike', 'company_name', 'Sable Creek Construction'],
      ['limit', LEADS_READ_MAX, undefined],
    ])
  })

  it('reads a name’s own percent sign or underscore as itself, never as a wildcard', async () => {
    db.answers.prospects = { data: [] }
    await loadBuilderCalls('100% Build_Co')
    expect(asksOf('prospects')[0]?.filters[0]).toEqual(['ilike', 'company_name', '100\\% Build\\_Co'])
  })

  it('counts the calls on every lead of the name and hands back the newest', async () => {
    db.answers.prospects = { data: [{ id: 'lead-1' }, { id: 'lead-2' }] }
    const newest = { interaction_type: 'answered', created_at: '2026-12-04T16:20:00Z', created_by: 'u1' }
    db.answers.prospect_comments = { data: [newest, { interaction_type: 'didnt_answer', created_at: '2026-11-20T18:00:00Z', created_by: 'u2' }] }
    expect(await loadBuilderCalls('Sable Creek Construction')).toEqual({ leads: 2, calls: 2, last: newest })
    expect(asksOf('prospect_comments')[0]?.filters).toEqual([
      ['in', 'prospect_id', ['lead-1', 'lead-2']],
      ['in', 'interaction_type', ['didnt_answer', 'answered']],
      ['order', 'created_at', { ascending: false }],
      ['limit', CALLS_READ_MAX, undefined],
    ])
  })

  it('reads the leads of each name a person folded in too, one read a name, and a lead once', async () => {
    db.answers.prospects = { data: [{ id: 'lead-1' }] }
    db.answers.prospect_comments = { data: [] }
    expect(await loadBuilderCalls('Sable Creek Construction', ['SCC Builders, LLC', ' sable creek construction ', ''])).toEqual({ leads: 1, calls: 0, last: null })
    expect(asksOf('prospects').map((a) => a.filters[0])).toEqual([
      ['ilike', 'company_name', 'Sable Creek Construction'],
      // The comma is escaped the way the page's own call escapes it, and still reads as a comma.
      ['ilike', 'company_name', 'SCC Builders\\, LLC'],
    ])
    expect(asksOf('prospect_comments')[0]?.filters[0]).toEqual(['in', 'prospect_id', ['lead-1']])
  })

  it('is a lead with no call when the leads hold none', async () => {
    db.answers.prospects = { data: [{ id: 'lead-1' }] }
    db.answers.prospect_comments = { data: [] }
    expect(await loadBuilderCalls('Sable Creek Construction')).toEqual({ leads: 1, calls: 0, last: null })
  })

  it('reads nothing for a name that is blank', async () => {
    expect(await loadBuilderCalls('   ')).toEqual({ leads: 0, calls: 0, last: null })
    expect(db.rpcs).toEqual([])
  })

  it('throws a refusal with its reason', async () => {
    db.answers.prospects = { error: { message: 'permission denied for table prospects', code: '42501' } }
    await expect(loadBuilderCalls('Sable Creek Construction')).rejects.toThrow(/permission denied/)
  })
})
