/**
 * The read behind the Dashboard's Submittals cards (punch list #463, step 3): the loader answers the four counts
 * as it always did, a failed read taken for an empty one, and now keeps the first failure, so the Console can say
 * *This count could not be read.* in place of showing none.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const SHARED_AT = new Date(Date.now() - 9 * 86_400_000).toISOString()
const { tables, failing, asked } = vi.hoisted(() => ({
  tables: {} as Record<string, unknown[]>,
  failing: new Map<string, unknown>(),
  asked: [] as string[],
}))
vi.mock('../lib/supabase', () => ({
  supabase: {
    from: (table: string) => {
      asked.push(table)
      const chain: Record<string, unknown> = {}
      for (const m of ['select', 'in', 'or', 'order', 'limit', 'eq', 'not']) chain[m] = () => chain
      chain.then = (resolve: (v: unknown) => void) =>
        resolve(failing.has(table) ? { data: null, error: failing.get(table) } : { data: tables[table] ?? [], error: null })
      return chain
    },
  },
}))

const { loadSubmittalNudge, loadSubmittalNudgeOrThrow } = await import('./useSubmittalsNudge')

beforeEach(() => {
  failing.clear()
  asked.length = 0
  for (const key of Object.keys(tables)) delete tables[key]
  // One room shared nine days ago that nobody has opened since.
  tables.bid_submittal_rooms = [{ id: 'room1', bid_id: 'bid1', shared_at: SHARED_AT, status: 'open' }]
  tables.bids = [{ id: 'bid1', bid_number: '900', project_name: 'ZZ Test job', outcome: 'won', outcome_at: SHARED_AT, updated_at: SHARED_AT }]
  tables.bid_submittals = [{ id: 'rev1', bid_id: 'bid1', rev_number: 1, shared_at: SHARED_AT, status: 'shared' }]
})

describe('loadSubmittalNudge', () => {
  it('counts the shared room nobody has opened, and names no failure when every read answers', async () => {
    const { nudge, failure } = await loadSubmittalNudge()
    expect(failure).toBeNull()
    expect(nudge.unopened.count).toBe(1)
    expect(nudge.unopened.first?.days).toBe(9)
    expect(nudge.unopened.first?.bidLabel).toBe('B900 ZZ Test job')
  })

  it('takes a failed read for an empty one, as the Dashboard expects, and keeps the failure', async () => {
    const refused = { message: 'permission denied for table bid_submittal_rooms', code: '42501' }
    failing.set('bid_submittal_rooms', refused)
    const { nudge, failure } = await loadSubmittalNudge()
    expect(nudge.unopened.count).toBe(0)
    expect(failure).toBe(refused)
  })

  it('keeps the first failure of a later round too', async () => {
    const lost = { message: 'TypeError: Failed to fetch' }
    failing.set('bid_submittal_events', lost)
    const { nudge, failure } = await loadSubmittalNudge()
    // With the views unread the room still reads as unopened, which is why the Console must not draw this count.
    expect(nudge.unopened.count).toBe(1)
    expect(failure).toBe(lost)
  })
})

describe('loadSubmittalNudgeOrThrow', () => {
  it('answers the counts when every read answers', async () => {
    expect((await loadSubmittalNudgeOrThrow()).unopened.count).toBe(1)
  })

  it('throws the failure when any read failed', async () => {
    const lost = { message: 'TypeError: Failed to fetch' }
    failing.set('bid_submittal_people', lost)
    await expect(loadSubmittalNudgeOrThrow()).rejects.toBe(lost)
  })
})
