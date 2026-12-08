/**
 * dev-mcp's own handler, run here for plan_change_order → apply_change_order (v2.9502): the function's index.ts with
 * its three URL imports stood in for, and one `fetch` behind which sits a recording fake database. Nothing reaches a
 * network. The proof that matters most is the first: a plan writes nothing. Every bid and name here is made up.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { bridgedChangeOrderRow, buildBridgedChangeOrderDraft } from '../bidDocuments/changeOrderBridge'
import { summarizeChangeOrderContract } from '../bidDocuments/changeOrderContract'
import { changeOrderTermsText } from '../bidDocuments/changeOrderTerms'

type Handler = (req: Request) => Promise<Response>
type Row = Record<string, unknown>
const box: { handler: Handler | null } = { handler: null }

const DEV = 'ffffffff-2222-4222-8222-222222222222'
const OWNER = 'aaaaaaaa-1111-4111-8111-111111111111'
const BID = '77777777-1111-4111-8111-111111111111'
const BARE = '77777777-2222-4222-8222-222222222222'
const CUSTOMER = '66666666-1111-4111-8111-111111111111'
const BASE = 'http://127.0.0.1:9'

const world = {
  tables: {} as Record<string, Row[]>,
  writes: [] as Array<{ method: string; table: string; query: string; body: unknown; prefer: string }>,
  log: [] as Row[],
  /** The words PostgREST would answer when the table refuses the insert. */
  refuseInsert: '' as string,
  /** The insert answers no row, as RLS answers one it will not let through. */
  hideInsert: false,
  made: 0,
}

function matches(row: Row, key: string, expr: string): boolean {
  const v = row[key]
  if (expr === 'is.null') return v === null || v === undefined
  if (expr.startsWith('eq.')) return String(v ?? '') === expr.slice(3)
  if (expr.startsWith('in.(')) return expr.slice(4, -1).split(',').map((s) => s.replace(/^"|"$/g, '')).includes(String(v ?? ''))
  throw new Error(`fake REST: no filter "${expr}"`)
}
const RESERVED = ['select', 'order', 'limit']
function filtered(table: string, query: string): Row[] {
  const all = [...new URLSearchParams(query).entries()].filter(([k]) => !RESERVED.includes(k))
  return (world.tables[table] ?? []).filter((r) => all.every(([k, expr]) => matches(r, k, expr)))
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

async function fakeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(String(input))
  const method = (init?.method ?? 'GET').toUpperCase()
  const path = decodeURIComponent(url.pathname)
  const query = url.search.slice(1)
  if (path.startsWith('/rest/v1/')) {
    const table = path.slice('/rest/v1/'.length)
    if (method === 'GET') return json(filtered(table, query))
    const body = init?.body ? JSON.parse(String(init.body)) : null
    const prefer = String((init?.headers as Record<string, string> | undefined)?.Prefer ?? '')
    world.writes.push({ method, table, query, body, prefer })
    if (method === 'POST' && table === 'estimates') {
      if (world.refuseInsert) return json({ message: world.refuseInsert, code: '42501' }, 403)
      if (world.hideInsert) return json([])
      // The table's own defaults and its number trigger.
      const made: Row & { id: string; estimate_number: number; status: string } = { id: `made-${++world.made}`, estimate_number: 1200 + world.made, status: 'draft', ...(body as Row) }
      world.tables[table] = [...(world.tables[table] ?? []), made]
      return json([{ id: made.id, estimate_number: made.estimate_number, status: made.status, total_cents: made.total_cents }], 201)
    }
  }
  throw new Error(`fake fetch: no route for ${method} ${path}`)
}

function adminTable(name: string) {
  const eqs: Array<[string, unknown]> = []
  const chain = {
    select: () => chain,
    eq: (k: string, v: unknown) => (eqs.push([k, v]), chain),
    order: () => chain,
    limit: () => chain,
    update: () => chain,
    insert: async (row: Row) => {
      if (name === 'dev_mcp_calls') world.log.push({ ...row, created_at: '2026-12-07T18:00:00Z' })
      return { error: null }
    },
    maybeSingle: async () => {
      if (name === 'dev_mcp_credentials') return { data: { id: 'cred-1', user_id: DEV, revoked_at: null }, error: null }
      if (name === 'users') return { data: { id: DEV, email: 'dev@example.test', name: 'Dev Person', role: 'dev', archived_at: null, is_digital_twin: false }, error: null }
      return { data: null, error: null }
    },
    then: (resolve: (v: { data: Row[] }) => unknown, reject?: (e: unknown) => unknown) => {
      const want = Object.fromEntries(eqs)
      const rows = name === 'dev_mcp_calls' ? world.log.filter((r) => r.verb === want.verb && r.status === want.status && (r.args as Row | undefined)?.plan_hash === want['args->>plan_hash']) : []
      return Promise.resolve({ data: rows }).then(resolve, reject)
    },
  }
  return chain
}

vi.mock('https://deno.land/std@0.168.0/http/server.ts', () => ({ serve: (h: Handler) => void (box.handler = h) }))
vi.mock('https://esm.sh/pdf-lib@1.17.1', () => ({ PDFDocument: {} }))
vi.mock('https://esm.sh/@supabase/supabase-js@2', () => ({
  createClient: () => ({
    auth: {
      admin: { generateLink: async () => ({ data: { properties: { hashed_token: 'hashed' } }, error: null }) },
      verifyOtp: async () => ({ data: { session: { access_token: 'jwt-dev', expires_at: 4102444800 } }, error: null }),
    },
    from: (name: string) => adminTable(name),
  }),
}))

const ENV: Record<string, string> = { SUPABASE_URL: BASE, SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service' }
const FUNCTION_FILE = '../../../supabase/functions/dev-mcp/index.ts'
const realFetch = globalThis.fetch

beforeAll(async () => {
  ;(globalThis as unknown as { Deno: unknown }).Deno = { env: { get: (k: string) => ENV[k] } }
  globalThis.fetch = fakeFetch as typeof fetch
  await import(/* @vite-ignore */ FUNCTION_FILE)
}, 120_000)
afterAll(() => {
  globalThis.fetch = realFetch
})


const COST = ['Labor $1,200.00', 'Materials $1,640.00', 'Net change to contract: $2,450.00'].join('\n')
const CO: Row = { bid_id: BID, description: 'Reroute the condensate line to the east wall.', reason: 'The owner moved the air handler.', impact_on_cost: COST, impact_on_schedule: 'Two more working days.', response_by: '2099-01-15' }

beforeEach(() => {
  world.tables = {
    bids: [
      { id: BID, bid_number: '482', project_name: 'ZZ Test Maple Court', address: '100 Example Way', customer_id: CUSTOMER, outcome: 'won', submitted_to: 'ZZ Test Builders', agreed_value: 48000, bid_value: null },
      { id: BARE, bid_number: '483', project_name: null, address: null, customer_id: null, outcome: 'won', submitted_to: null, agreed_value: null, bid_value: null },
    ],
    customers: [{ id: CUSTOMER, name: 'ZZ Test Builders', master_user_id: OWNER }],
    estimates: [],
    app_settings: [],
    users: [],
  }
  world.writes = []
  world.log = []
  world.refuseInsert = ''
  world.hideInsert = false
  world.made = 0
})

async function call(name: string, args: Row): Promise<{ isError: boolean; text: string; body: Row | null }> {
  const res = await box.handler!(new Request('http://fn/dev-mcp', { method: 'POST', headers: { 'X-Dev-Token': 'ptd_test', 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) }))
  const out = (await res.json()) as { result?: { content?: Array<{ text?: string }>; isError?: boolean } }
  const text = out.result?.content?.[0]?.text ?? ''
  let body: Row | null = null
  try {
    body = JSON.parse(text) as Row
  } catch {
    body = null
  }
  return { isError: out.result?.isError === true, text, body }
}


const drafts = () => world.tables.estimates ?? []
const lastLog = () => world.log[world.log.length - 1]!

describe('plan_change_order', () => {
  it('writes nothing, and answers the draft as it would read with a hash', async () => {
    const plan = await call('plan_change_order', { change_order: CO })
    expect(plan.isError).toBe(false)
    expect(world.writes).toEqual([])
    expect(drafts()).toEqual([])
    expect(plan.body!.plan_hash).toMatch(/^[0-9a-f]{64}$/)
    expect(plan.body!.net_change).toMatchObject({ amount: '$2,450.00', cents: 245000 })
    expect(plan.body!.draft).toMatchObject({ title: 'Change order No. 1 — ZZ Test Maple Court', number_on_bid: 1, for_address: '100 Example Way', total: '$2,450.00', response_requested_by: '2099-01-15' })
    expect(String(plan.body!.sends)).toMatch(/^Nothing is sent/)
    expect(lastLog()).toMatchObject({ verb: 'plan_change_order', status: 'ok', target: BID })
  })

  it('says the same plan twice: the hash holds while the bid\'s change orders do', async () => {
    const one = await call('plan_change_order', { change_order: CO })
    const two = await call('plan_change_order', { change_order: CO })
    expect(two.body!.plan_hash).toBe(one.body!.plan_hash)
  })

  it('refuses in words, writing nothing: no bid, no number to read, a credit, a field the form lacks', async () => {
    const cases: Array<[Row, RegExp]> = [
      [{ ...CO, bid_id: '99999999-1111-4111-8111-111111111111' }, /^No bid 99999999/],
      [{ ...CO, impact_on_cost: 'Labor $1,200.00\nMaterials $1,640.00' }, /^impact_on_cost holds no single dollar figure/],
      [{ ...CO, net_change: -390 }, /is a credit\. The database holds an estimate's total at \$0 or more/],
      [{ ...CO, send_for_signature: true }, /change_order has no field "send_for_signature"/],
    ]
    for (const [change_order, words] of cases) {
      const res = await call('plan_change_order', { change_order })
      expect(res.isError).toBe(true)
      expect(res.text).toMatch(words)
    }
    expect(world.writes).toEqual([])
  })
})

describe('apply_change_order', () => {
  it('needs the plan: no hash is refused, and a hash of another payload writes nothing', async () => {
    const bare = await call('apply_change_order', { change_order: CO })
    expect(bare.text).toContain('needs plan_hash')
    const plan = await call('plan_change_order', { change_order: CO })
    const other = await call('apply_change_order', { change_order: { ...CO, net_change: 3000 }, plan_hash: plan.body!.plan_hash })
    expect(other.isError).toBe(true)
    expect(other.text).toMatch(/^Nothing written: the plan you quoted/)
    expect(world.writes).toEqual([])
  })

  it("inserts the one row the tab's Create draft inserts, as the dev, and answers its number", async () => {
    const plan = await call('plan_change_order', { change_order: CO })
    const done = await call('apply_change_order', { change_order: CO, plan_hash: plan.body!.plan_hash })
    expect(done.isError).toBe(false)
    expect(world.writes.map((w) => `${w.method} ${w.table} ${w.query}`)).toEqual(['POST estimates select=id,estimate_number,status,total_cents'])
    // The row the tab builds from the same form and the same bid, with the tab's own two calls.
    const draft = buildBridgedChangeOrderDraft({
      form: { detailedDescriptionOfChange: String(CO.description), reasonForChange: String(CO.reason), impactOnSchedule: String(CO.impact_on_schedule), impactOnCost: COST, responseRequestDate: '2099-01-15', submittedTo: '' },
      netChangeCents: 245000,
      contract: summarizeChangeOrderContract({ bid: { agreed_value: 48000, bid_value: null }, prior: [], thisCents: 245000 }),
      projectName: 'ZZ Test Maple Court',
    })
    expect(world.writes[0]!.body).toEqual(bridgedChangeOrderRow({ bid: { id: BID, address: '100 Example Way', customer_id: CUSTOMER }, masterUserId: OWNER, createdBy: DEV, draft }))
    expect(world.writes[0]!.body).toMatchObject({ title: 'Change order No. 1 — ZZ Test Maple Court', terms_snapshot: changeOrderTermsText() })
    // Never a send: no token, no sent stamp and no status in the insert, so the table's own default makes it a draft.
    const body = world.writes[0]!.body as Row
    for (const key of ['status', 'sent_at', 'public_token_hash', 'public_token_expires_at', 'customer_email']) expect(body).not.toHaveProperty(key)
    expect(done.body).toMatchObject({ estimate_id: 'made-1', estimate_number: 1201, status: 'draft', opens: '/estimates/1201', done: 'Change order draft #1201 made for b482 ZZ Test Maple Court: net change $2,450.00.', not_sent: 'It is a draft. Nothing was sent to anyone, and it is not out for signature.' })
    expect(done.body!.on_this_bid).toEqual([{ estimate_number: 1201, status: 'draft', title: 'Change order No. 1 — ZZ Test Maple Court', total: '$2,450.00' }])
    expect(lastLog()).toMatchObject({ verb: 'apply_change_order', status: 'ok', target: 'made-1' })
  })

  it("inserts the form's priced cost lines as the draft's lines, their sum as its total, with the days and the revised date", async () => {
    const co = { bid_id: BID, description: 'Add two floor drains.', cost_lines: [{ item: 'Floor drain', quantity: 2, unit_price: 612.5 }, { item: 'Core drilling' }], schedule_days: 14, revised_completion_date: '2099-03-01' }
    const plan = await call('plan_change_order', { change_order: co })
    expect(plan.body!.net_change).toEqual({ amount: '$1,225.00', cents: 122500, from: 'the priced cost_lines, added up' })
    const done = await call('apply_change_order', { change_order: co, plan_hash: plan.body!.plan_hash })
    expect(done.isError).toBe(false)
    const body = world.writes[0]!.body as Row
    expect(body.total_cents).toBe(122500)
    expect(body.line_items_snapshot).toEqual([{ line_item: 'Floor drain', description: '', quantity: 2, unit_price_cents: 61250, amount_cents: 122500 }])
    expect((body.change_order_fields as Row).impact_on_schedule).toBe('Change in contract time: 14 days added\nRevised completion date: March 1, 2099')
    expect(String((body.change_order_fields as Row).description_of_change)).toContain('Not yet priced\n- Core drilling')
    expect(String(body.internal_notes)).toContain('Contract when drafted: original contract price $48,000.00; earlier signed change orders (0) $0.00; this change order $1,225.00; revised contract price $49,225.00.')
  })

  it('cannot land twice: the bid holds the draft now, so the same call is refused and writes nothing', async () => {
    const plan = await call('plan_change_order', { change_order: CO })
    await call('apply_change_order', { change_order: CO, plan_hash: plan.body!.plan_hash })
    const again = await call('apply_change_order', { change_order: CO, plan_hash: plan.body!.plan_hash })
    expect(again.isError).toBe(true)
    expect(again.text).toMatch(/^Nothing written: the plan you quoted/)
    expect(world.writes).toHaveLength(1)
    expect(drafts()).toHaveLength(1)
    // A new plan names the draft that is there, and may land: a second change order on a bid is a real act.
    const next = await call('plan_change_order', { change_order: CO })
    expect((next.body!.look_twice as string[])[0]).toBe('b482 ZZ Test Maple Court already holds a change order, listed under on_this_bid. This makes one more, No. 2.')
    expect((next.body!.draft as Row).title).toBe('Change order No. 2 — ZZ Test Maple Court')
  })

  it('refuses when a change order landed on the bid since the plan, whoever made it', async () => {
    const plan = await call('plan_change_order', { change_order: CO })
    world.tables.estimates = [{ id: 'theirs', estimate_number: 1190, status: 'draft', title: 'Change order — ZZ Test Maple Court', total_cents: 9000, bid_id: BID, doc_kind: 'change_order' }]
    const late = await call('apply_change_order', { change_order: CO, plan_hash: plan.body!.plan_hash })
    expect(late.text).toMatch(/^Nothing written: the plan you quoted/)
    expect(world.writes).toEqual([])
  })

  it('leaves an estimate that is no change order, and another bid\'s change order, out of the count', async () => {
    world.tables.estimates = [
      { id: 'est', estimate_number: 1100, status: 'draft', title: 'ZZ Test estimate', total_cents: 100, bid_id: BID, doc_kind: 'estimate' },
      { id: 'other', estimate_number: 1101, status: 'draft', title: 'Change order', total_cents: 100, bid_id: BARE, doc_kind: 'change_order' },
    ]
    const plan = await call('plan_change_order', { change_order: CO })
    expect(plan.body!.on_this_bid).toEqual([])
    expect(plan.body!.look_twice).toBeUndefined()
  })

  it("stamps the company owner account and no customer on a bid with none, as the tab's rule does", async () => {
    world.tables.app_settings = [{ key: 'company_owner_user_id', value_text: OWNER }]
    const co = { bid_id: BARE, description: 'Hold the trim two weeks.', net_change: 0 }
    const plan = await call('plan_change_order', { change_order: co })
    const done = await call('apply_change_order', { change_order: co, plan_hash: plan.body!.plan_hash })
    expect(done.isError).toBe(false)
    expect(world.writes[0]!.body).toMatchObject({ master_user_id: OWNER, created_by: DEV, customer_id: null, bid_id: BARE, title: 'Change order No. 1', for_address: null, total_cents: 0, line_items_snapshot: [], internal_notes: 'Created from Bids → Change Order.' })
    expect(done.body!.done).toBe('Change order draft #1201 made for b483: net change $0.00.')
  })

  it("answers an error, not a change, when the table refuses the row or RLS lets none through", async () => {
    const plan = await call('plan_change_order', { change_order: CO })
    world.refuseInsert = 'new row violates row-level security policy for table "estimates"'
    const refused = await call('apply_change_order', { change_order: CO, plan_hash: plan.body!.plan_hash })
    expect(refused.isError).toBe(true)
    expect(refused.text).toContain('row-level security policy')
    expect(lastLog()).toMatchObject({ verb: 'apply_change_order', status: 'error', target: BID })
    world.refuseInsert = ''
    world.hideInsert = true
    const hidden = await call('apply_change_order', { change_order: CO, plan_hash: plan.body!.plan_hash })
    expect(hidden.isError).toBe(true)
    expect(hidden.text).toMatch(/^The insert answered with no row/)
    expect(drafts()).toEqual([])
  })
})
