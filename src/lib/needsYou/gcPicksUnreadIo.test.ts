/**
 * The reads behind *a GC sent their picks* (punch list #404, step 10). The client is a stub that answers each table
 * and keeps what was asked of it. Every name is made up.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({ tables: {} as Record<string, unknown[]>, asked: [] as string[] }))

vi.mock('../supabase', () => {
  function builder(table: string) {
    const b: Record<string, unknown> = {}
    const say = (what: string) => {
      db.asked.push(`${table} ${what}`)
      return b
    }
    b.select = (columns: string) => say(`select ${columns}`)
    b.is = (column: string, value: unknown) => say(`is ${column} ${String(value)}`)
    b.in = (column: string, values: unknown[]) => say(`in ${column} ${values.join(',')}`)
    for (const m of ['eq', 'order', 'range', 'limit']) b[m] = () => b
    b.then = (f?: (v: unknown) => unknown, r?: (e: unknown) => unknown) => Promise.resolve({ data: db.tables[table] ?? [], error: null, status: 200 }).then(f, r)
    return b
  }
  return { supabase: { from: (table: string) => builder(table) } }
})

import { gcPicksUnreadIo } from './gcPicksUnreadIo'

beforeEach(() => {
  db.tables = {}
  db.asked = []
})

describe('gcPicksUnreadIo', () => {
  it('reads the picks nobody has read, then their sends, then the GCs', async () => {
    db.tables = {
      document_builder_picks: [{ id: 'p1', send_id: 's1', sent_at: '2026-11-26T15:00:00Z' }, { id: 'p2', send_id: 's1', sent_at: '2026-11-28T15:00:00Z' }],
      document_builder_sends: [{ id: 's1', builder_key: 'sub-nda', customer_id: 'c1' }],
      customers: [{ id: 'c1', name: 'ZZ Test Northgate Builders' }],
    }
    const sources = await gcPicksUnreadIo.fetchSources()
    expect(sources.picks.map((p) => p.id)).toEqual(['p1', 'p2'])
    expect(sources.sends).toEqual([{ id: 's1', builder_key: 'sub-nda', customer_id: 'c1' }])
    expect(sources.customers).toEqual([{ id: 'c1', name: 'ZZ Test Northgate Builders' }])
    expect(db.asked).toEqual([
      'document_builder_picks select id, send_id, sent_at',
      'document_builder_picks is read_at null',
      'document_builder_sends select id, builder_key, customer_id',
      'document_builder_sends in id s1',
      'customers select id, name',
      'customers in id c1',
    ])
  })

  it('with nothing unread, reads the picks alone', async () => {
    const sources = await gcPicksUnreadIo.fetchSources()
    expect(sources).toEqual({ picks: [], sends: [], customers: [] })
    expect(db.asked).toEqual(['document_builder_picks select id, send_id, sent_at', 'document_builder_picks is read_at null'])
  })

  it('a send with no GC asks for no customer', async () => {
    db.tables = { document_builder_picks: [{ id: 'p1', send_id: 's1', sent_at: '2026-11-26T15:00:00Z' }], document_builder_sends: [{ id: 's1', builder_key: 'sub-nda', customer_id: null }] }
    const sources = await gcPicksUnreadIo.fetchSources()
    expect(sources.customers).toEqual([])
    expect(db.asked.some((a) => a.startsWith('customers'))).toBe(false)
  })
})
