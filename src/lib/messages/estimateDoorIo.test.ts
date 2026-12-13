import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import { sha256Hex } from '../estimates/acceptLinkTie'
import { TEXT_DOOR_BODY_FILTER, loadTextDoors } from './estimateDoorIo'

vi.mock('../supabase', () => ({ supabase: {} }))

type Result = { data: unknown; error: { message: string; code?: string } | null }

/** A client whose reads record their filters and answer the table's rows. */
function fakeClient(answers: Record<string, Result>) {
  const calls: unknown[][] = []
  const client = {
    from(table: string) {
      calls.push(['from', table])
      const chain: Record<string, unknown> = {}
      for (const m of ['select', 'eq', 'or', 'in', 'ilike', 'order', 'limit']) {
        chain[m] = (...args: unknown[]) => {
          calls.push([table, m, ...args])
          return chain
        }
      }
      chain.then = (ok: (r: Result) => unknown, no: (e: unknown) => unknown) => Promise.resolve(answers[table] ?? { data: [], error: null }).then(ok, no)
      return chain
    },
  }
  return { client: client as unknown as SupabaseClient, calls }
}

// SHA-256("abc"), the published test vector: the emailed link's token.
const ABC = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
const NOW = Date.parse('2026-12-13T18:00:00Z')

const TEXTS = [
  { id: 'm-long', body: 'Evan, your estimate: https://clicktooling.com/estimate/accept?t=abc' },
  { id: 'm-short', body: 'Open it to approve the option you want: https://my.clickplumbing.com/e/FJ4NT3UD5N.' },
  { id: 'm-ran-out', body: 'https://my.clickplumbing.com/e/pmsk4zrr5u' },
  { id: 'm-unknown', body: 'https://my.clickplumbing.com/e/zzzz2222zz' },
  { id: 'm-prose', body: 'See the/e/thing on the truck' },
]

describe('loadTextDoors (v2.9733, punch list #512): both link shapes', () => {
  it('a text on the short link opens its estimate, beside the emailed link’s; a run-out or unknown link draws none', async () => {
    const live = (await sha256Hex('fj4nt3ud5n')) as string
    const ranOut = (await sha256Hex('pmsk4zrr5u')) as string
    const unknown = (await sha256Hex('zzzz2222zz')) as string
    const { client, calls } = fakeClient({
      messages: { data: TEXTS, error: null },
      estimates: { data: [{ estimate_number: 201, public_token_hash: ABC, doc_kind: 'estimate' }], error: null },
      estimate_share_links: {
        data: [
          { token_hash: live, expires_at: '2026-12-20T06:00:00+00:00', estimates: { estimate_number: 166, doc_kind: 'change_order' } },
          { token_hash: ranOut, expires_at: '2026-12-13T17:59:59+00:00', estimates: { estimate_number: 12, doc_kind: 'estimate' } },
        ],
        error: null,
      },
    })
    const doors = await loadTextDoors('c-evan', client, NOW)
    expect([...doors.entries()]).toEqual([
      ['m-long', { kind: 'estimate', number: 201, duplicate: false }],
      ['m-short', { kind: 'change-order', number: 166, duplicate: false }],
    ])
    // The body filter admits both shapes, so a text carrying only the short link is read at all.
    expect(calls).toContainEqual(['messages', 'or', TEXT_DOOR_BODY_FILTER])
    expect(TEXT_DOOR_BODY_FILTER).toBe('body.ilike.%/estimate/accept%,body.ilike.%/e/%')
    expect(calls.filter((c) => c[1] === 'ilike')).toEqual([])
    // Every token is asked of both tables: the short code lower-cased as the Worker forwards it, the prose hashed never.
    const asked = [ABC, live, ranOut, unknown]
    expect(calls).toContainEqual(['estimates', 'in', 'public_token_hash', asked])
    expect(calls).toContainEqual(['estimate_share_links', 'in', 'token_hash', asked])
  })

  it('a share link whose estimate the reader cannot see draws none, and a thread with no link reads no estimate', async () => {
    const live = (await sha256Hex('fj4nt3ud5n')) as string
    const hidden = fakeClient({
      messages: { data: [TEXTS[1]], error: null },
      estimate_share_links: { data: [{ token_hash: live, expires_at: '2026-12-20T06:00:00+00:00', estimates: null }], error: null },
    })
    expect((await loadTextDoors('c-evan', hidden.client, NOW)).size).toBe(0)
    const none = fakeClient({ messages: { data: [TEXTS[4]], error: null } })
    expect((await loadTextDoors('c-evan', none.client, NOW)).size).toBe(0)
    expect(none.calls.filter((c) => c[0] === 'from').map((c) => c[1])).toEqual(['messages'])
  })

  it('a refused share-link read names its reason', async () => {
    const { client } = fakeClient({
      messages: { data: [TEXTS[1]], error: null },
      estimate_share_links: { data: null, error: { message: 'permission denied for table estimate_share_links', code: '42501' } },
    })
    await expect(loadTextDoors('c-evan', client, NOW)).rejects.toThrow(/read texted links/)
  })
})
