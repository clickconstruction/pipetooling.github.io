/**
 * A window's code is ended as the person who made it (finding 798, v2.9171). View as changes who the tab is, the
 * window goes away, and its end used to be sent as the account being viewed, which the function leaves alone. Every
 * id and token here is made up.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Session = { user: { id: string }; access_token: string } | null
const auth = vi.hoisted(() => {
  const state: { session: Session; heard: Array<(event: string, session: Session) => void> } = { session: null, heard: [] }
  return state
})

vi.mock('../supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: auth.session } }),
      onAuthStateChange: (heard: (event: string, session: Session) => void) => {
        auth.heard.push(heard)
        return { data: { subscription: { unsubscribe: () => {} } } }
      },
    },
  },
}))

import { endSigningCode, makeSigningCode } from './signingCodeIo'

const LEADER = { user: { id: 'leader-1' }, access_token: 'leader-token-1' }
const VIEWED = { user: { id: 'sample-1' }, access_token: 'sample-token-1' }

/** What each post to the function carried: who signed it and what it asked. */
const posts: Array<{ as: string; action: unknown; code: unknown; keepalive: boolean }> = []
let nextCode = 0
/** Tokens the function refuses, as an expired one is. */
const refused = new Set<string>()

beforeEach(() => {
  posts.length = 0
  refused.clear()
  auth.session = LEADER
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { action?: string; code_id?: string }
      const as = String((init.headers as Record<string, string>).Authorization).replace('Bearer ', '')
      posts.push({ as, action: body.action, code: body.code_id, keepalive: init.keepalive === true })
      if (refused.has(as)) return { ok: false, status: 401, json: async () => ({ error: 'Unauthorized' }) } as Response
      if (body.action === 'make') {
        nextCode += 1
        return { ok: true, status: 200, json: async () => ({ ok: true, code_id: `code-${nextCode}`, url: 'HTTPS://PRTS.CO/G/S/0123456789ABCDE', ends_at: '2026-12-02T14:00:00.000Z', document_name: 'Site secrecy agreement' }) } as Response
      }
      return { ok: true, status: 200, json: async () => ({ ok: true }) } as Response
    }),
  )
})

const show = () => makeSigningCode({ bookDocumentId: 'book-1', site: null })
const ends = () => posts.filter((p) => p.action === 'end')

describe('a window’s code is ended as its maker', () => {
  it('ends as the maker when the tab is still theirs', async () => {
    const code = await show()
    await endSigningCode(code.codeId)
    expect(ends()).toEqual([{ as: 'leader-token-1', action: 'end', code: code.codeId, keepalive: false }])
  })

  it('ends as the maker after View as made the tab someone else (finding 798)', async () => {
    const code = await show()
    auth.session = VIEWED
    for (const heard of auth.heard) heard('SIGNED_IN', VIEWED)
    await endSigningCode(code.codeId, true)
    expect(ends()).toEqual([{ as: 'leader-token-1', action: 'end', code: code.codeId, keepalive: true }])
  })

  it('uses the maker’s newest token, and never a token of whoever the tab became', async () => {
    const code = await show()
    const fresh = { user: { id: 'leader-1' }, access_token: 'leader-token-2' }
    for (const heard of auth.heard) heard('TOKEN_REFRESHED', fresh)
    auth.session = VIEWED
    for (const heard of auth.heard) heard('SIGNED_IN', VIEWED)
    for (const heard of auth.heard) heard('TOKEN_REFRESHED', { user: { id: 'sample-1' }, access_token: 'sample-token-2' })
    await endSigningCode(code.codeId)
    expect(ends().map((p) => p.as)).toEqual(['leader-token-2'])
  })

  it('ends as the maker when nobody is signed in any more', async () => {
    const code = await show()
    auth.session = null
    for (const heard of auth.heard) heard('SIGNED_OUT', null)
    await endSigningCode(code.codeId)
    expect(ends().map((p) => p.as)).toEqual(['leader-token-1'])
  })

  it('tries once more as whoever is signed in when the maker’s token no longer takes', async () => {
    const code = await show()
    refused.add('leader-token-1')
    auth.session = { user: { id: 'leader-1' }, access_token: 'leader-token-9' }
    await endSigningCode(code.codeId)
    expect(ends().map((p) => p.as)).toEqual(['leader-token-1', 'leader-token-9'])
  })

  it('a code this tab did not make is ended as whoever is signed in, as before', async () => {
    await endSigningCode('code-from-elsewhere')
    expect(ends()).toEqual([{ as: 'leader-token-1', action: 'end', code: 'code-from-elsewhere', keepalive: false }])
  })

  it('forgets the maker once the code is ended, and never throws', async () => {
    const code = await show()
    await endSigningCode(code.codeId)
    auth.session = VIEWED
    await endSigningCode(code.codeId)
    expect(ends().map((p) => p.as)).toEqual(['leader-token-1', 'sample-token-1'])
    refused.add('sample-token-1')
    await expect(endSigningCode('code-x')).resolves.toBeUndefined()
  })
})
