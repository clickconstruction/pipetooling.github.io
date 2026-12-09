import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'
import type { Database } from '../../types/database'
import { markChangeSeen, readMyChangeReceipts, readMyUnseenChangeReceipts } from './changeReceiptsIo'

/**
 * The reads and the one write of a change's receipts, over a canned client that keeps every call it was asked.
 * Nothing here is a real row.
 */
type Call = [string, ...unknown[]]

const ROW = { id: 'r1', job_id: 'job-1', change_kind: 'change_order_signed', change_id: 'co-1', user_id: 'ann', title: 'ZZ Test Job · the work changed', body: 'Add a floor drain.', told_at: '2026-12-09T20:13:00Z', push: 'sent', seen_at: null }

function fakeDb(answer: { data: unknown; error: { message: string; code?: string } | null }) {
  const calls: Call[] = []
  const q: Record<string, unknown> = {}
  for (const name of ['select', 'eq', 'is', 'order', 'limit', 'update']) {
    q[name] = (...args: unknown[]) => {
      calls.push([name, ...args])
      return q
    }
  }
  q.then = (resolve: (v: typeof answer) => unknown) => Promise.resolve(answer).then(resolve)
  const db = {
    from: (table: string) => {
      calls.push(['from', table])
      return q
    },
  } as unknown as SupabaseClient<Database>
  return { db, calls }
}

describe('a person’s own receipts', () => {
  it('reads one job’s rows, the newest first, as receipts', async () => {
    const { db, calls } = fakeDb({ data: [ROW, { id: 'bad' }], error: null })
    const receipts = await readMyChangeReceipts(db, 'ann', 'job-1')
    expect(receipts.map((r) => [r.id, r.jobId, r.seenAt])).toEqual([['r1', 'job-1', null]])
    expect(calls).toContainEqual(['from', 'job_change_receipts'])
    expect(calls).toContainEqual(['eq', 'user_id', 'ann'])
    expect(calls).toContainEqual(['eq', 'job_id', 'job-1'])
    expect(calls).toContainEqual(['order', 'told_at', { ascending: false }])
  })

  it('reads every job’s unseen rows for the Job Mode card', async () => {
    const { db, calls } = fakeDb({ data: [ROW], error: null })
    expect(await readMyUnseenChangeReceipts(db, 'ann')).toHaveLength(1)
    expect(calls).toContainEqual(['is', 'seen_at', null])
    expect(calls.some((c) => c[0] === 'eq' && c[1] === 'job_id')).toBe(false)
  })

  it('reads no rows as no receipts', async () => {
    const { db } = fakeDb({ data: null, error: null })
    expect(await readMyChangeReceipts(db, 'ann')).toEqual([])
  })
})

describe('I saw it', () => {
  it('stamps the person’s own row and answers the time the table kept', async () => {
    const { db, calls } = fakeDb({ data: [{ id: 'r1', seen_at: '2026-12-09T20:30:00Z' }], error: null })
    expect(await markChangeSeen(db, 'r1', '2026-12-09T22:00:00Z')).toBe('2026-12-09T20:30:00Z')
    expect(calls).toContainEqual(['update', { seen_at: '2026-12-09T22:00:00Z' }])
    expect(calls).toContainEqual(['eq', 'id', 'r1'])
  })

  it('refuses in words when no row took the stamp', async () => {
    const { db } = fakeDb({ data: [], error: null })
    await expect(markChangeSeen(db, 'r1')).rejects.toThrow('That change is not yours to mark')
  })
})
