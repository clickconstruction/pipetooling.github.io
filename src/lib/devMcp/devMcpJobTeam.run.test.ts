/**
 * dev-mcp's own handler, run here for plan_job_team → apply_job_team (v2.9444): the function's index.ts with its
 * three URL imports stood in for, and one `fetch` behind which sits a recording fake database. Nothing reaches a
 * network. The proof that matters most is the first: a plan writes nothing. Every job and name here is made up.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

type Handler = (req: Request) => Promise<Response>
type Row = Record<string, unknown>
const box: { handler: Handler | null } = { handler: null }

const DEV = 'ffffffff-2222-4222-8222-222222222222'
const ANA = 'aaaaaaaa-1111-4111-8111-111111111111'
const BEN = 'bbbbbbbb-1111-4111-8111-111111111111'
const CAL = 'cccccccc-1111-4111-8111-111111111111'
const HAL = 'dddddddd-1111-4111-8111-111111111111'
const GONE = 'eeeeeeee-1111-4111-8111-111111111111'
const JOB = '77777777-1111-4111-8111-111111111111'
const BILLS = '77777777-2222-4222-8222-222222222222'
const PAPER = '55555555-1111-4111-8111-111111111111'
const HAL_FILE = '44444444-1111-4111-8111-111111111111'
const BASE = 'http://127.0.0.1:9'

const world = {
  tables: {} as Record<string, Row[]>,
  writes: [] as Array<{ method: string; table: string; query: string; body: unknown; prefer: string }>,
  log: [] as Row[],
  /** A person whose team row the table refuses, with the words PostgREST would answer. */
  refuseAdd: {} as Record<string, string>,
  /** A person whose insert never reaches the database: the fetch itself throws. */
  dropAdd: '' as string,
  /** Every delete answers no row, as RLS answers one it hides. */
  hideDeletes: false,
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
    if (method === 'POST' && table === 'jobs_ledger_team_members') {
      const row = body as Row
      const who = String(row.user_id)
      if (world.dropAdd === who) throw new TypeError('fetch failed')
      if (world.refuseAdd[who]) return json({ message: world.refuseAdd[who], code: '42501' }, 403)
      const made = { id: `made-${++world.made}`, created_at: `2026-12-07T18:00:0${world.made}Z`, ...row }
      world.tables[table] = [...(world.tables[table] ?? []), made]
      return json([{ id: made.id }], 201)
    }
    if (method === 'DELETE' && table === 'jobs_ledger_team_members') {
      if (world.hideDeletes) return json([])
      const hit = filtered(table, query)
      world.tables[table] = (world.tables[table] ?? []).filter((r) => !hit.includes(r))
      return json(hit.map((r) => ({ id: r.id })))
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

const person = (id: string, name: string, role: string, over: Row = {}): Row => ({ id, name, role, archived_at: null, is_digital_twin: false, is_sample: false, is_walk_tester: false, ...over })
const seat = (id: string, user: string, at: string, job = JOB): Row => ({ id, job_id: job, user_id: user, created_at: at })

beforeEach(() => {
  world.tables = {
    users: [
      person(DEV, 'Dev Person', 'dev'),
      person(ANA, 'ZZ Ana Field', 'master_technician'),
      person(BEN, 'ZZ Ben Field', 'assistant'),
      person(CAL, 'ZZ Cal Field', 'estimator'),
      person(HAL, 'ZZ Hal Helper', 'helpers'),
      person(GONE, 'ZZ Gone Away', 'helpers', { archived_at: '2026-06-01T00:00:00Z' }),
    ],
    jobs_ledger: [
      { id: JOB, click_number: '901', hcp_number: null, job_name: 'ZZ Test Maple Court', billing_only: false, account_manager_user_id: BEN },
      { id: BILLS, click_number: '902', hcp_number: null, job_name: 'ZZ Test Maple Court bills', billing_only: true, account_manager_user_id: null },
    ],
    jobs_ledger_team_members: [seat('seat-ana', ANA, '2026-12-01T15:00:00Z'), seat('seat-ben', BEN, '2026-12-02T15:00:00Z')],
    job_required_papers: [],
    people: [{ id: HAL_FILE, account_user_id: HAL, archived_at: null }],
    person_contract_documents: [],
  }
  world.writes = []
  world.log = []
  world.refuseAdd = {}
  world.dropAdd = ''
  world.hideDeletes = false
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

const teamIds = () => (world.tables.jobs_ledger_team_members ?? []).filter((r) => r.job_id === JOB).map((r) => r.user_id)
const names = (v: unknown) => (v as Array<{ name: string }>).map((x) => x.name)
const lastLog = () => world.log[world.log.length - 1]!
const TEAM: Row = { job_id: JOB, add: [CAL, HAL], remove: [BEN] }

describe('plan_job_team', () => {
  it('writes nothing, and answers the team before and after by name with a hash', async () => {
    const plan = await call('plan_job_team', { team: TEAM })
    expect(plan.isError).toBe(false)
    expect(world.writes).toEqual([])
    expect(teamIds()).toEqual([ANA, BEN])
    expect(plan.body!.plan_hash).toMatch(/^[0-9a-f]{64}$/)
    expect(names(plan.body!.team_before)).toEqual(['ZZ Ana Field', 'ZZ Ben Field'])
    expect(names(plan.body!.team_after)).toEqual(['ZZ Ana Field', 'ZZ Cal Field', 'ZZ Hal Helper'])
    expect((plan.body!.add as Array<{ name: string; role: string }>).map((x) => `${x.name} (${x.role})`)).toEqual(['ZZ Cal Field (estimator)', 'ZZ Hal Helper (helpers)'])
    expect((plan.body!.remove as Array<{ then: string[] }>)[0]!.then[0]).toBe("They are JP901's Account Man, and the database clears that when they leave the team.")
    expect(String(plan.body!.sends)).toMatch(/^Nothing is sent/)
    expect(lastLog()).toMatchObject({ verb: 'plan_job_team', status: 'ok', target: JOB })
  })

  it('says the same plan twice: the hash holds while the team does', async () => {
    const one = await call('plan_job_team', { team: TEAM })
    const two = await call('plan_job_team', { team: TEAM })
    expect(two.body!.plan_hash).toBe(one.body!.plan_hash)
  })

  it('refuses in words, writing nothing: no job, an archived person, a billing-only job, nothing to change', async () => {
    const noJob = await call('plan_job_team', { team: { job_id: '77777777-9999-4999-8999-999999999999', add: [CAL] } })
    expect(noJob.isError).toBe(true)
    expect(noJob.text).toMatch(/^No job 77777777-9999/)
    const archived = await call('plan_job_team', { team: { job_id: JOB, add: [CAL, GONE] } })
    expect(archived.text).toBe("ZZ Gone Away is archived, and the Team row's picker does not list someone who has left. Nobody was added and nobody taken off.")
    const bills = await call('plan_job_team', { team: { job_id: BILLS, add: [CAL] } })
    expect(bills.text).toContain("That job only carries a GC job's bills. Pick the job the work is on.")
    const same = await call('plan_job_team', { team: { job_id: JOB, add: [ANA], remove: [CAL] } })
    expect(same.text).toBe('Nothing to change on JP901: ZZ Ana Field is already on the team and ZZ Cal Field is not on the team. The team reads: ZZ Ana Field and ZZ Ben Field.')
    const shape = await call('plan_job_team', { team: { job_id: JOB, add: ['ZZ Cal Field'] } })
    expect(shape.text).toContain('which is not a users id')
    expect(world.writes).toEqual([])
    expect(world.log.map((l) => l.status)).toEqual(['refused', 'refused', 'refused', 'refused', 'refused'])
  })

  it('reads the papers gate for a field person: the job is shut to them until the paper is signed', async () => {
    world.tables.job_required_papers = [{ id: PAPER, job_id: JOB, paper_name: 'ZZ Site rules', site_secrecy_id: null, removed_at: null }]
    const owes = await call('plan_job_team', { team: { job_id: JOB, add: [HAL, CAL] } })
    const then = (i: number) => (owes.body!.add as Array<{ then: string[] }>)[i]!.then
    expect(then(0)).toContain('JP901 is shut to them until they sign ZZ Site rules: until then every list shows them its number alone, with no name and no address.')
    // An estimator is a field role to the gate too; the office roles are never held.
    expect(then(1).join(' ')).toContain('shut to them until they sign ZZ Site rules')
    expect((owes.body!.follows as string[]).join(' ')).toContain('no worker is named there')
    world.tables.person_contract_documents = [{ person_id: HAL_FILE, job_required_paper_id: PAPER, status: 'signed' }]
    const signed = await call('plan_job_team', { team: { job_id: JOB, add: [HAL] } })
    expect((signed.body!.add as Array<{ then: string[] }>)[0]!.then.join(' ')).toContain('so the job is open to them')
    expect(world.writes).toEqual([])
  })
})

describe('apply_job_team', () => {
  it('needs the plan: no hash is refused, and a hash of another payload writes nothing', async () => {
    const bare = await call('apply_job_team', { team: TEAM })
    expect(bare.text).toContain('needs plan_hash')
    const plan = await call('plan_job_team', { team: TEAM })
    const other = await call('apply_job_team', { team: { job_id: JOB, add: [CAL] }, plan_hash: plan.body!.plan_hash })
    expect(other.isError).toBe(true)
    expect(other.text).toMatch(/^Nothing written: the plan you quoted/)
    expect(world.writes).toEqual([])
  })

  it("writes the form's rows one at a time as the dev, the inserts and then the deletes, and reads the team back", async () => {
    const plan = await call('plan_job_team', { team: TEAM })
    const done = await call('apply_job_team', { team: TEAM, plan_hash: plan.body!.plan_hash })
    expect(done.isError).toBe(false)
    expect(world.writes.map((w) => `${w.method} ${w.table} ${w.query}`)).toEqual([
      'POST jobs_ledger_team_members select=id',
      'POST jobs_ledger_team_members select=id',
      `DELETE jobs_ledger_team_members job_id=eq.${JOB}&user_id=eq.${BEN}`,
    ])
    expect(world.writes.slice(0, 2).map((w) => w.body)).toEqual([{ job_id: JOB, user_id: CAL }, { job_id: JOB, user_id: HAL }])
    expect(teamIds()).toEqual([ANA, CAL, HAL])
    expect(done.body).toMatchObject({ job_id: JOB, added: ['ZZ Cal Field', 'ZZ Hal Helper'], removed: ['ZZ Ben Field'], done: "JP901's team: Added ZZ Cal Field and ZZ Hal Helper. Took off ZZ Ben Field." })
    expect(done.body!.held).toBeUndefined()
    expect(names(done.body!.team_now)).toEqual(['ZZ Ana Field', 'ZZ Cal Field', 'ZZ Hal Helper'])
    expect(lastLog()).toMatchObject({ verb: 'apply_job_team', status: 'ok', target: JOB })
  })

  it('cannot land twice: the team the plan read is gone, so the same call is refused and writes nothing', async () => {
    const plan = await call('plan_job_team', { team: TEAM })
    await call('apply_job_team', { team: TEAM, plan_hash: plan.body!.plan_hash })
    const before = world.writes.length
    const again = await call('apply_job_team', { team: TEAM, plan_hash: plan.body!.plan_hash })
    expect(again.isError).toBe(true)
    expect(again.text).toMatch(/^Nothing to change on JP901/)
    expect(world.writes).toHaveLength(before)
    // A plan that only partly held is refused by its hash: one person came back off since.
    world.tables.jobs_ledger_team_members = world.tables.jobs_ledger_team_members!.filter((r) => r.user_id !== CAL)
    const partly = await call('apply_job_team', { team: TEAM, plan_hash: plan.body!.plan_hash })
    expect(partly.text).toMatch(/^Nothing written: the plan you quoted/)
    expect(world.writes).toHaveLength(before)
  })

  it('refuses when the team changed since the plan, whoever changed it', async () => {
    const plan = await call('plan_job_team', { team: TEAM })
    world.tables.jobs_ledger_team_members!.push(seat('seat-dev', DEV, '2026-12-03T15:00:00Z'))
    const late = await call('apply_job_team', { team: TEAM, plan_hash: plan.body!.plan_hash })
    expect(late.isError).toBe(true)
    expect(late.text).toMatch(/^Nothing written: the plan you quoted/)
    expect(late.text).toContain('Call plan_job_team again')
    expect(world.writes).toEqual([])
    expect(lastLog()).toMatchObject({ status: 'refused', target: JOB })
  })

  it('keeps going past a row the table refuses and one that never arrives, and names each with its reason', async () => {
    world.refuseAdd = { [CAL]: 'new row violates row-level security policy for table "jobs_ledger_team_members"' }
    const plan = await call('plan_job_team', { team: TEAM })
    const done = await call('apply_job_team', { team: TEAM, plan_hash: plan.body!.plan_hash })
    expect(done.isError).toBe(false)
    expect(teamIds()).toEqual([ANA, HAL])
    expect(done.body).toMatchObject({ added: ['ZZ Hal Helper'], removed: ['ZZ Ben Field'] })
    const held = done.body!.held as Array<{ name: string; was_to: string; why: string }>
    expect(held).toHaveLength(1)
    expect(held[0]).toMatchObject({ name: 'ZZ Cal Field', was_to: 'be added' })
    expect(held[0]!.why).toContain('row-level security')
    expect(String(done.body!.done)).toContain('1 held, named under held with the reason.')
    expect(String(done.body!.next)).toContain('Plan again for the people held')

    world.refuseAdd = {}
    world.dropAdd = CAL
    const second = await call('plan_job_team', { team: { job_id: JOB, add: [CAL, BEN] } })
    const dropped = await call('apply_job_team', { team: { job_id: JOB, add: [CAL, BEN] }, plan_hash: second.body!.plan_hash })
    expect(dropped.body).toMatchObject({ added: ['ZZ Ben Field'] })
    expect((dropped.body!.held as Array<{ why: string }>)[0]!.why).toBe('The call did not reach the database: fetch failed')
    expect(teamIds()).toEqual([ANA, HAL, BEN])
  })

  it('answers an error, not a change, when no row landed', async () => {
    world.hideDeletes = true
    const plan = await call('plan_job_team', { team: { job_id: JOB, remove: [BEN] } })
    const done = await call('apply_job_team', { team: { job_id: JOB, remove: [BEN] }, plan_hash: plan.body!.plan_hash })
    expect(done.isError).toBe(true)
    expect(done.body).toMatchObject({ added: [], removed: [], done: "JP901's team: Nothing landed. 1 held, named under held with the reason." })
    expect((done.body!.held as Array<{ why: string }>)[0]!.why).toBe('No row went: RLS let none through, or it was already gone.')
    expect(names(done.body!.team_now)).toEqual(['ZZ Ana Field', 'ZZ Ben Field'])
    expect(lastLog()).toMatchObject({ verb: 'apply_job_team', status: 'error', error: 'no team row landed' })
  })

  it('takes a person off a billing-only job, which refuses only the add', async () => {
    world.tables.jobs_ledger_team_members!.push(seat('seat-bills', ANA, '2026-12-01T15:00:00Z', BILLS))
    const plan = await call('plan_job_team', { team: { job_id: BILLS, remove: [ANA] } })
    const done = await call('apply_job_team', { team: { job_id: BILLS, remove: [ANA] }, plan_hash: plan.body!.plan_hash })
    expect(done.isError).toBe(false)
    expect(done.body).toMatchObject({ removed: ['ZZ Ana Field'], team_now: [] })
    expect(teamIds()).toEqual([ANA, BEN])
  })
})
