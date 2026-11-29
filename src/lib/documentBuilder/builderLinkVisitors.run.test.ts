/**
 * The same visitor twice, and a try at a closed link (punch list #416, parts 4 and 5): `document-builder-link`'s own
 * `index.ts`, run here with its URL imports stood in for and the fake database from `src/test/edgeFakeDb.ts`, so
 * nothing reaches a database or another service. The sheet is a made-up job's, and every address is from a range
 * kept for documents.
 *
 * What it proves: an open keeps the browser's mark, a try at a closed link is kept and opens nothing, the tab is
 * handed the opens grouped with no mark in the answer, and a database that does not have the two new columns yet
 * is read and written as before. What it cannot: the real table and its checks, which are the migration's own.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeClient, makeFakeDb, type FakeDb, type FakeRow } from '../../test/edgeFakeDb'

type Handler = (req: Request) => Promise<Response>
const box: { handlers: Handler[]; db: FakeDb; bearer: string | null; oldDatabase: boolean } = { handlers: [], db: makeFakeDb(), bearer: null, oldDatabase: false }

const NEW_COLUMNS = /\b(visitor|tried_closed)\b/
vi.mock('https://deno.land/std@0.168.0/http/server.ts', () => ({ serve: (h: Handler) => void box.handlers.push(h) }))
vi.mock('https://esm.sh/@supabase/supabase-js@2', () => ({
  createClient: () => {
    const client = fakeClient(box.db, { 'dev-token': 'dev-1' }, () => box.bearer)
    return {
      ...client,
      // A database before the migration's push has neither new column: a read or a write that names one is refused.
      from: (name: string) => {
        const real = client.from(name) as Record<string, (...args: unknown[]) => unknown>
        if (!box.oldDatabase || name !== 'document_builder_link_opens') return real
        const refused = () => {
          const answer = { data: null, error: { message: 'column document_builder_link_opens.visitor does not exist' }, count: null }
          const chain: Record<string, unknown> = {}
          for (const m of ['select', 'eq', 'neq', 'in', 'is', 'order', 'limit', 'range']) chain[m] = () => chain
          chain.then = (resolve: (v: unknown) => unknown) => Promise.resolve(answer).then(resolve)
          return chain
        }
        return {
          ...real,
          select: (columns: string, ...rest: unknown[]) => {
            if (NEW_COLUMNS.test(columns)) return refused()
            const chain = real.select!(columns, ...rest) as Record<string, (...args: unknown[]) => unknown>
            const eq = chain.eq!
            chain.eq = (column: unknown, value: unknown) => (NEW_COLUMNS.test(String(column)) ? refused() : eq(column, value))
            return chain
          },
          insert: (values: FakeRow) => (Object.keys(values).some((k) => NEW_COLUMNS.test(k)) ? refused() : real.insert!(values)),
        }
      },
    }
  },
}))

const ENV: Record<string, string> = { SUPABASE_URL: 'http://127.0.0.1:9', SUPABASE_ANON_KEY: 'anon-key', SUPABASE_SERVICE_ROLE_KEY: 'service-key', DOCUMENT_BUILDER_LINK_SECRET: 'a-made-up-secret-for-this-test-only' }
// Deno files: loaded by path at run time, so the app's typecheck does not follow them into Deno's globals.
const FUNCTION_FILE = '../../../supabase/functions/document-builder-link/index.ts'
const CODE_FILE = '../../../supabase/functions/_shared/documentBuilderLinkCode.ts'

const MARK = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const DEVICE = { language: 'en-US', timeZone: 'America/Chicago', screen: '1728x1117', platform: 'MacIntel', touch: 'no' }
const SHEET = '00000000-0000-4000-8000-00000000c001'
const OTHER_SHEET = '00000000-0000-4000-8000-00000000c002'
const LIVE = { id: 'link-live', nonce: '1'.repeat(32) }
const OLD = { id: 'link-old', nonce: '2'.repeat(32) }
const ELSEWHERE = { id: 'link-elsewhere', nonce: '3'.repeat(32) }
const codes: Record<string, string> = {}
const hashes: Record<string, string> = {}

beforeAll(async () => {
  ;(globalThis as unknown as { Deno: unknown }).Deno = { env: { get: (k: string) => ENV[k] } }
  await import(/* @vite-ignore */ FUNCTION_FILE)
  const code = (await import(/* @vite-ignore */ CODE_FILE)) as { documentBuilderLinkCodeOf: (id: string, nonce: string) => Promise<string>; documentBuilderSha256: (code: string) => Promise<string> }
  for (const link of [LIVE, OLD, ELSEWHERE]) {
    codes[link.id] = await code.documentBuilderLinkCodeOf(link.id, link.nonce)
    hashes[link.id] = await code.documentBuilderSha256(codes[link.id] as string)
  }
})

const linkRow = (link: { id: string; nonce: string }, over: FakeRow = {}): FakeRow => ({ id: link.id, builder_key: 'insurance', sheet_id: SHEET, nonce: link.nonce, code_hash: hashes[link.id], made_at: '2026-11-20T15:00:00Z', ended_at: null, ended_why: null, opened_at: null, last_opened_at: null, open_count: 0, ...over })
const openRow = (over: FakeRow = {}): FakeRow => ({ link_id: LIVE.id, opened_at: '2026-11-21T21:02:00Z', viewer: 'outside', user_id: null, client_ip: '203.0.113.7', user_agent: MAC, device: DEVICE, visitor: MARK, tried_closed: false, revision: 7, ...over })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-26T18:00:00Z') })
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'log').mockImplementation(() => {})
  box.db = makeFakeDb()
  box.bearer = null
  box.oldDatabase = false
  box.db.tables.users = [{ id: 'dev-1', role: 'dev', name: 'ZZ Test Dana Dev', email: 'dana@example.test', read_only: false, is_digital_twin: false, archived_at: null }]
  box.db.tables.projects = [{ id: 'project-one', name: 'ZZ Test job one' }, { id: 'project-two', name: 'ZZ Test job two' }]
  box.db.tables.document_builder_sheets = [
    { id: SHEET, revision: 7, published_sheet: { co: 'A made-up company' }, project_id: 'project-one' },
    { id: OTHER_SHEET, revision: 2, published_sheet: { co: 'A made-up company' }, project_id: 'project-two' },
  ]
  box.db.tables.document_builder_links = [linkRow(LIVE), linkRow(OLD, { made_at: '2026-11-10T15:00:00Z', ended_at: '2026-11-20T15:00:00Z', ended_why: 'replaced' }), linkRow(ELSEWHERE, { sheet_id: OTHER_SHEET })]
  box.db.tables.document_builder_link_opens = []
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

let ipCount = 0
async function call(body: Record<string, unknown>, opts: { dev?: boolean } = {}): Promise<{ status: number; json: Record<string, unknown> }> {
  const handler = box.handlers[0]
  if (!handler) throw new Error('the function registered no handler')
  box.bearer = opts.dev ? 'dev-token' : null
  ipCount += 1
  // Each call from its own address: the function's rate limit lives in memory for the whole file.
  const headers: Record<string, string> = { 'Content-Type': 'application/json', 'user-agent': MAC, 'x-forwarded-for': `203.0.113.${(ipCount % 200) + 1}`, apikey: 'anon-key' }
  if (opts.dev) headers.Authorization = 'Bearer dev-token'
  const res = await handler(new Request('http://127.0.0.1:9/functions/v1/document-builder-link', { method: 'POST', headers, body: JSON.stringify(body) }))
  return { status: res.status, json: (await res.json()) as Record<string, unknown> }
}
const opens = () => box.db.tables.document_builder_link_opens ?? []
const inserts = () => box.db.writes.filter((w) => w.table === 'document_builder_link_opens' && w.op === 'insert').map((w) => w.values)
type Visits = { visitors: Array<Record<string, unknown>>; visitorsTotal: number; opensRead: number; opensTotal: number; tries: { count: number; lastAt: string } | null }
const visitsOf = (json: Record<string, unknown>) => (json.link as { visits?: Visits }).visits

describe('an open of a link', () => {
  it('keeps the browser’s mark with the open of someone outside', async () => {
    const got = await call({ action: 'open', code: codes[LIVE.id], device: DEVICE, visitor: MARK })
    expect(got.status).toBe(200)
    expect(got.json).toMatchObject({ kind: 'sheet', revision: 7, job: 'ZZ Test job one' })
    expect(inserts()).toHaveLength(1)
    expect(inserts()[0]).toMatchObject({ link_id: LIVE.id, viewer: 'outside', revision: 7, visitor: MARK, tried_closed: false, user_agent: MAC, device: DEVICE })
    expect(box.db.tables.document_builder_links?.find((l) => l.id === LIVE.id)?.open_count).toBe(1)
  })

  it('keeps no mark that is not one, and none at all from a page that sent none', async () => {
    await call({ action: 'open', code: codes[LIVE.id], visitor: '<script>' })
    await call({ action: 'open', code: codes[LIVE.id] })
    expect(inserts().map((r) => r.visitor)).toEqual([null, null])
  })

  it('on a database that has no mark column yet, keeps the open as before', async () => {
    box.oldDatabase = true
    expect((await call({ action: 'open', code: codes[LIVE.id], device: DEVICE, visitor: MARK })).status).toBe(200)
    expect(inserts()).toHaveLength(1)
    expect(Object.keys(inserts()[0] as FakeRow).sort()).toEqual(['client_ip', 'device', 'link_id', 'revision', 'user_agent', 'user_id', 'viewer'])
  })
})

describe('a try at a link that is off', () => {
  it('answers gone, opens nothing, and is kept as a try', async () => {
    const got = await call({ action: 'open', code: codes[OLD.id], device: DEVICE, visitor: MARK })
    expect(got.status).toBe(404)
    expect(got.json.error).toBe('gone')
    expect(inserts()).toHaveLength(1)
    expect(inserts()[0]).toMatchObject({ link_id: OLD.id, viewer: 'outside', revision: null, visitor: MARK, tried_closed: true })
    // The link's own count does not move.
    expect(box.db.writes.filter((w) => w.table === 'document_builder_links')).toEqual([])
  })

  it('a code no link ever had writes nothing', async () => {
    const wrong = (codes[LIVE.id] as string).split('').reverse().join('')
    expect((await call({ action: 'open', code: wrong })).status).toBe(404)
    expect((await call({ action: 'open', code: 'short' })).status).toBe(404)
    expect(box.db.writes).toEqual([])
  })

  it('a teammate’s try is not kept', async () => {
    expect((await call({ action: 'open', code: codes[OLD.id] }, { dev: true })).status).toBe(404)
    expect(inserts()).toEqual([])
  })

  it('on a database that has no try column yet, answers gone and writes nothing', async () => {
    box.oldDatabase = true
    expect((await call({ action: 'open', code: codes[OLD.id], visitor: MARK })).status).toBe(404)
    expect(box.db.writes).toEqual([])
  })

  it('stops keeping tries once a link holds many', async () => {
    box.db.tables.document_builder_link_opens = Array.from({ length: 500 }, (_, i) => openRow({ id: `try-${i}`, link_id: OLD.id, tried_closed: true, revision: null }))
    expect((await call({ action: 'open', code: codes[OLD.id], visitor: MARK })).status).toBe(404)
    expect(inserts()).toEqual([])
  })
})

describe('what the tab is handed', () => {
  beforeEach(() => {
    box.db.tables.document_builder_link_opens = [
      openRow({ id: 'o1', opened_at: '2026-11-21T21:02:00Z' }),
      openRow({ id: 'o2', opened_at: '2026-11-21T21:18:00Z' }),
      openRow({ id: 'o3', opened_at: '2026-11-23T15:40:00Z' }),
      openRow({ id: 'o4', opened_at: '2026-11-22T20:05:00Z', viewer: 'staff', user_id: 'dev-1', client_ip: null, user_agent: null, device: {}, visitor: null }),
      // The same browser opened another job's sheet, by that sheet's own link.
      openRow({ id: 'o5', link_id: ELSEWHERE.id, opened_at: '2026-11-22T16:00:00Z' }),
      // Two tries at the old link of this sheet, and one at another sheet's.
      openRow({ id: 't1', link_id: OLD.id, opened_at: '2026-11-24T15:00:00Z', tried_closed: true, revision: null }),
      openRow({ id: 't2', link_id: OLD.id, opened_at: '2026-11-25T15:00:00Z', tried_closed: true, revision: null }),
    ]
  })

  it('the opens grouped into visitors, with what else the browser opened and the tries at an old link', async () => {
    const got = await call({ action: 'desk.state', builderKey: 'insurance', sheetId: SHEET }, { dev: true })
    expect(got.status).toBe(200)
    const visits = visitsOf(got.json) as Visits
    expect(visits).toMatchObject({ visitorsTotal: 2, opensRead: 4, opensTotal: 4, tries: { count: 2, lastAt: '2026-11-25T15:00:00Z' } })
    expect(visits.visitors[0]).toMatchObject({ kind: 'outside', match: 'mark', times: 3, firstAt: '2026-11-21T21:02:00Z', lastAt: '2026-11-23T15:40:00Z', browser: 'Chrome on Mac', ip: '203.0.113.7', also: [{ kind: 'sheet', job: 'ZZ Test job two' }] })
    expect(visits.visitors[1]).toMatchObject({ kind: 'account', name: 'ZZ Test Dana Dev', times: 1, match: null, also: [] })
    // The opens beside them are as before: the opens of this link alone, and no try among them.
    const link = got.json.link as { opens: Array<{ at: string }>; opensTotal: number }
    expect(link.opens.map((o) => o.at).sort()).toEqual(['2026-11-21T21:02:00Z', '2026-11-21T21:18:00Z', '2026-11-22T20:05:00Z', '2026-11-23T15:40:00Z'])
    expect(link.opensTotal).toBe(4)
  })

  it('never hands the tab a mark', async () => {
    const got = await call({ action: 'desk.state', builderKey: 'insurance', sheetId: SHEET }, { dev: true })
    expect(JSON.stringify(got.json)).not.toContain(MARK)
  })

  it('says nothing of visitors on a database that has no mark column yet, and lists the opens as before', async () => {
    box.oldDatabase = true
    const got = await call({ action: 'desk.state', builderKey: 'insurance', sheetId: SHEET }, { dev: true })
    expect(got.status).toBe(200)
    expect(visitsOf(got.json)).toBeUndefined()
    expect((got.json.link as { opens: unknown[] }).opens.length).toBeGreaterThan(0)
  })

  it('is a dev’s alone, as before', async () => {
    expect((await call({ action: 'desk.state', builderKey: 'insurance', sheetId: SHEET })).status).toBe(403)
  })
})
