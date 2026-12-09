/**
 * A GC sends their picks (punch list #404, step 10): `submit-portal-request`'s own `index.ts`, run here with its URL
 * imports stood in for and the fake database from `src/test/edgeFakeDb.ts`, so nothing reaches a database, a mail
 * service or another function. The GC is Northgate Sample Builders, sent the placeholder builder at revision 2. Every
 * name is made up.
 *
 * What it proves: the kind's routing and every rule of the write, in the order the function holds them. What it
 * cannot: the real table, its checks and the service role's own grants, which are the migration's bed.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeClient, makeFakeDb, type FakeDb, type FakeRow } from '../../test/edgeFakeDb'
import { BUILDER_PICKS_WORDS } from '../../../supabase/functions/_shared/documentBuilderPicks'
import { parsePaperDef } from './definition'
import { startSettings, withTopic, type PaperDef, type PaperSettings } from './documentBuilder'
import { SECRECY_PAPER_FIXTURE } from './secrecyPaper.fixture'

type Handler = (req: Request) => Promise<Response>
const box: { handlers: Handler[]; db: FakeDb; refuse: Set<string> } = { handlers: [], db: makeFakeDb(), refuse: new Set() }

vi.mock('https://deno.land/std@0.168.0/http/server.ts', () => ({ serve: (h: Handler) => void box.handlers.push(h) }))
// The function tells a job's people after an owner signs a change order (#494), so it reaches `web-push`, an `npm:`
// import only Deno resolves. No press here signs one: the sender stands in as the one with no VAPID keys.
vi.mock('../../../supabase/functions/_shared/webPushSend.ts', () => ({ webPushSender: () => null }))
vi.mock('https://esm.sh/@supabase/supabase-js@2', () => ({
  createClient: () => {
    const client = fakeClient(box.db, {}, () => null)
    return {
      ...client,
      // A table in `refuse` answers every read with a refusal, as a database before the migration's push would.
      from: (name: string) => {
        if (!box.refuse.has(name)) return client.from(name)
        const answer = { data: null, error: { message: `column ${name}.gc_picks does not exist` } }
        const chain: Record<string, unknown> = {}
        for (const m of ['select', 'eq', 'in', 'is', 'order', 'limit', 'insert']) chain[m] = () => chain
        chain.then = (resolve: (v: unknown) => unknown) => Promise.resolve(answer).then(resolve)
        chain.maybeSingle = () => Promise.resolve(answer)
        chain.single = () => Promise.resolve(answer)
        return chain
      },
    }
  },
}))

const ENV: Record<string, string> = { SUPABASE_URL: 'http://127.0.0.1:9', SUPABASE_ANON_KEY: 'anon-key', SUPABASE_SERVICE_ROLE_KEY: 'service-key' }
// A Deno file: loaded by path at run time, so the app's typecheck does not follow it into Deno's globals.
const FUNCTION_FILE = '../../../supabase/functions/submit-portal-request/index.ts'

const parsed = parsePaperDef(JSON.parse(JSON.stringify(SECRECY_PAPER_FIXTURE)))
if (!parsed.ok) throw new Error('the fixture is not a paper')
const DEF: PaperDef = parsed.def

const TOKEN = 'northgate-token-0123456789abcdef'
const NORTHGATE = '00000000-0000-4000-8000-0000000c0001'
const OTHER_GC = '00000000-0000-4000-8000-0000000c0002'
const SEND = '00000000-0000-4000-8000-00000000a001'
const SEND_OTHER = '00000000-0000-4000-8000-00000000a002'
const SEND_OFF = '00000000-0000-4000-8000-00000000a003'
const SEND_SHEET = '00000000-0000-4000-8000-00000000a004'
const NOW = '2026-11-28T18:00:00.000Z'
const TICKED = '2026-11-28T17:40:00.000Z'

beforeAll(async () => {
  ;(globalThis as unknown as { Deno: unknown }).Deno = { env: { get: (k: string) => ENV[k] } }
  await import(/* @vite-ignore */ FUNCTION_FILE)
})

const fetchMock = vi.fn()
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(NOW) })
  fetchMock.mockReset()
  fetchMock.mockResolvedValue(new Response('{"ok":true}', { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'log').mockImplementation(() => {})
  box.db = makeFakeDb()
  box.refuse = new Set()
  box.db.tables.customer_portal_links = [{ id: 'link-northgate', customer_id: NORTHGATE, audience: 'gc', created_by: 'office-1', revoked_at: null, token: TOKEN }]
  box.db.tables.document_builders = [{ key: 'sub-nda', revision: 2, published: JSON.parse(JSON.stringify(SECRECY_PAPER_FIXTURE)), gc_picks: true }]
  box.db.tables.document_builder_sends = [
    { id: SEND, builder_key: 'sub-nda', customer_id: NORTHGATE, sheet_id: null, taken_off_at: null },
    { id: SEND_OTHER, builder_key: 'sub-nda', customer_id: OTHER_GC, sheet_id: null, taken_off_at: null },
    { id: SEND_OFF, builder_key: 'sub-nda', customer_id: NORTHGATE, sheet_id: null, taken_off_at: '2026-11-20T15:00:00Z' },
    { id: SEND_SHEET, builder_key: 'sub-nda', customer_id: NORTHGATE, sheet_id: 'sheet-1', taken_off_at: null },
  ]
  box.db.tables.document_builder_picks = []
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const PICKED: PaperSettings = withTopic(DEF, startSettings(DEF), 'photos', 'gov')
const body = (over: Record<string, unknown> = {}) => ({ token: TOKEN, kind: 'builder_picks', sendId: SEND, revision: 2, settings: PICKED, noticeReadAt: TICKED, ...over })

async function press(sent: Record<string, unknown>): Promise<{ status: number; json: Record<string, unknown> }> {
  const handler = box.handlers[0]
  if (!handler) throw new Error('the function registered no handler')
  const res = await handler(new Request('http://127.0.0.1:9/functions/v1/submit-portal-request', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sent) }))
  return { status: res.status, json: (await res.json()) as Record<string, unknown> }
}

const picksWritten = () => box.db.writes.filter((w) => w.table === 'document_builder_picks')
const nothingWritten = () => {
  expect(box.db.writes).toEqual([])
  expect(box.db.tables.document_builder_picks).toEqual([])
}

describe('a GC sends their picks', () => {
  it('writes the picks as one row and nothing else: no inbox line, no email, no other function', async () => {
    const got = await press(body())
    expect(got).toEqual({ status: 200, json: { ok: true, sentAt: NOW, sentOn: '2026-11-28' } })
    expect(box.db.writes).toHaveLength(1)
    expect(picksWritten()[0]).toMatchObject({ op: 'insert', values: { send_id: SEND, revision: 2, settings: PICKED, notice_read_at: TICKED, sent_at: NOW } })
    expect(box.db.calls.filter((c) => /dispatch_requests|estimator_requests|app_settings|customers$/.test(c))).toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('needs no words typed, and a page for a customer and their GC jobs sends too', async () => {
    box.db.tables.customer_portal_links![0]!.audience = 'all'
    expect((await press(body())).status).toBe(200)
  })

  it('writes the picks cleaned: the builder’s own topics in its own order, and nothing else the page sent', async () => {
    const shuffled = Object.fromEntries([...Object.entries(PICKED.topics)].reverse())
    expect((await press(body({ settings: { ...PICKED, topics: { ...shuffled, made_up: 'gov' }, note: 'not kept' } }))).status).toBe(200)
    const kept = picksWritten()[0]?.values.settings as PaperSettings
    expect(kept).toEqual(PICKED)
    expect(Object.keys(kept.topics)).toEqual(DEF.topics.map((t) => t.key))
  })
})

describe('what a send of picks is held to', () => {
  it('a page that is the customer’s own, and not a contractor’s, sends none', async () => {
    box.db.tables.customer_portal_links![0]!.audience = 'customer'
    expect(await press(body())).toEqual({ status: 403, json: { error: BUILDER_PICKS_WORDS.notThisPage } })
    nothingWritten()
  })

  it('a link that was turned off sends none', async () => {
    box.db.tables.customer_portal_links![0]!.revoked_at = '2026-11-27T00:00:00Z'
    expect((await press(body())).status).toBe(404)
    nothingWritten()
  })

  it('a body that is not a send of picks is refused before any send is read', async () => {
    for (const bad of [body({ sendId: 'not-a-uuid' }), body({ revision: 0 }), body({ settings: null })]) {
      expect(await press(bad)).toEqual({ status: 400, json: { error: BUILDER_PICKS_WORDS.bad } })
    }
    expect(box.db.calls.filter((c) => c.includes('document_builder'))).toEqual([])
    nothingWritten()
  })

  it('another GC’s send, one taken off the page, a job’s sheet and one that is not there are all gone', async () => {
    for (const sendId of [SEND_OTHER, SEND_OFF, SEND_SHEET, '00000000-0000-4000-8000-00000000afff']) {
      expect(await press(body({ sendId }))).toEqual({ status: 404, json: { error: BUILDER_PICKS_WORDS.gone, code: 'gone' } })
    }
    nothingWritten()
  })

  it('a builder that is to look at takes none, whether the switch is off or was never set', async () => {
    for (const gc_picks of [false, null, undefined, 'true']) {
      box.db.tables.document_builders![0]!.gc_picks = gc_picks
      expect(await press(body())).toEqual({ status: 403, json: { error: BUILDER_PICKS_WORDS.lookOnly, code: 'lookOnly' } })
    }
    nothingWritten()
  })

  it('a builder that is not published, or is gone, is gone', async () => {
    box.db.tables.document_builders![0]!.revision = 0
    box.db.tables.document_builders![0]!.published = null
    expect((await press(body())).json.code).toBe('gone')
    box.db.tables.document_builders = []
    expect((await press(body())).json.code).toBe('gone')
    nothingWritten()
  })

  it('picks made on a revision that is no longer live are refused, older or newer', async () => {
    for (const revision of [1, 3]) expect(await press(body({ revision }))).toEqual({ status: 409, json: { error: BUILDER_PICKS_WORDS.changed, code: 'changed' } })
    nothingWritten()
  })

  it('the box on the first page must have been ticked', async () => {
    for (const noticeReadAt of [null, '', 'ticked']) expect(await press(body({ noticeReadAt }))).toEqual({ status: 400, json: { error: BUILDER_PICKS_WORDS.tick } })
    nothingWritten()
  })

  it('picks the builder does not have, and a paper that is off, are refused in their own words', async () => {
    expect(await press(body({ settings: { ...PICKED, basis: 'platinum' } }))).toEqual({ status: 400, json: { error: BUILDER_PICKS_WORDS.bad } })
    expect(await press(body({ settings: { ...PICKED, topics: { ...PICKED.topics, term: 'off' } } }))).toEqual({ status: 400, json: { error: BUILDER_PICKS_WORDS.bad } })
    expect(await press(body({ settings: { ...PICKED, off: true } }))).toEqual({ status: 400, json: { error: BUILDER_PICKS_WORDS.off } })
    nothingWritten()
  })

  it('six sends in the hour from one send stop the seventh, and older ones do not count', async () => {
    const at = (minutesAgo: number): FakeRow => ({ id: `old-${minutesAgo}`, send_id: SEND, sent_at: new Date(Date.parse(NOW) - minutesAgo * 60_000).toISOString() })
    box.db.tables.document_builder_picks = [5, 10, 20, 30, 40, 61, 90, 300].map(at)
    expect((await press(body())).status).toBe(200)
    expect(await press(body())).toEqual({ status: 429, json: { error: BUILDER_PICKS_WORDS.tooMany, code: 'tooMany' } })
    expect(picksWritten()).toHaveLength(1)
  })

  it('another send’s picks do not count against this one', async () => {
    box.db.tables.document_builder_picks = Array.from({ length: 9 }, (_, i): FakeRow => ({ id: `other-${i}`, send_id: SEND_OTHER, sent_at: NOW }))
    expect((await press(body())).status).toBe(200)
  })

  it('a database that cannot answer the builder, as before the migration’s push, writes nothing and says try again', async () => {
    box.refuse = new Set(['document_builders'])
    expect(await press(body())).toEqual({ status: 500, json: { error: BUILDER_PICKS_WORDS.failed } })
    nothingWritten()
    box.refuse = new Set(['document_builder_picks'])
    expect(await press(body())).toEqual({ status: 500, json: { error: BUILDER_PICKS_WORDS.failed } })
    expect(box.db.writes).toEqual([])
  })

  it('a robot’s filled trap field answers ok and writes nothing', async () => {
    expect(await press(body({ website: 'https://example.test' }))).toEqual({ status: 200, json: { ok: true } })
    nothingWritten()
  })

  it('the kinds beside it are as they were: a visit with no words is still asked for more', async () => {
    const got = await press({ token: TOKEN, kind: 'visit', description: '' })
    expect(got.status).toBe(400)
    expect(String(got.json.error)).toContain('tell us a little more')
  })
})
