/**
 * gmail-mine's own handler, run here (punch list #230 PR 2) on the fakes in `gmailMineFakes.ts`: the caller's gates (a
 * sample, the switch off, an address off the Workspace refused at Google's token exchange), a page of the list with a
 * tagged row, a row the boxes already hold, guessed rows and a folded one, an open, a tag of a three-mail conversation
 * with one file, a second tag that writes nothing twice, a tag onto another job, and an untag. Since PR 4 the tag's grey
 * line on the thread, the untag's `keptForMatter`, and the cron's follow: a later reply landing by itself, a box's line
 * tied, the window and the order, a person whose switch is off, a token Google refuses, a conversation gone from Gmail,
 * the run's limit, and the door the cron alone opens; since its follow-up, the newest mail the window keys on, kept by
 * the tag and moved on by the follow, a conversation tagged with old mail, and a failed row read again in its turn
 * past a run's worth of healthy ones. Since v2.6292: an untag that keeps the lines the office wrote on, marks its row
 * first so the follow lands nothing back, unties the lines its row records and no line tied by hand, and counts the
 * label it could not take off; a tag and a follow that skip a mail under a label the person leaves out, put each
 * written line's person on the job's people, find a mail with no Message-ID by its Gmail id, take back the copies no
 * line holds, and read the person's mail sent from an alias as theirs. The token is signed by the real
 * `_shared/googleToken.ts` with a key made for the run; Google answers from the fake behind `fetch`.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { MY_MAIL_NOT_SIGN_IN_WORDS } from './imitation'
import { MY_MAIL_REFUSAL_WORDS } from './contract'
import { FakeDb, FakeGoogle, fakeServiceAccountJson, type FakeMail, type Row } from './gmailMineFakes'
import { FOLLOW_ROWS_PER_RUN, LABEL_CLEANUP_KEY, LABEL_CLEANUP_PER_RUN, LABEL_CLEANUP_TRIES, MY_MAIL_FOLLOW_GONE, MY_MAIL_TAGGED_PAGE } from './mineFunction'

type Handler = (req: Request) => Promise<Response>
const box: { handler: Handler | null } = { handler: null }
const db = new FakeDb()
const google = new FakeGoogle()

vi.mock('https://deno.land/std@0.168.0/http/server.ts', () => ({ serve: (h: Handler) => void (box.handler = h) }))
vi.mock('https://esm.sh/@supabase/supabase-js@2', () => ({
  createClient: (_url: string, key: string, opts?: { global?: { headers?: Record<string, string> } }) =>
    db.client(key === 'service-key' ? 'admin' : 'caller', (opts?.global?.headers?.Authorization ?? '').replace(/^Bearer\s+/i, '') || null),
}))

const ENV: Record<string, string> = {
  SUPABASE_URL: 'http://127.0.0.1:9',
  SUPABASE_SERVICE_ROLE_KEY: 'service-key',
  SUPABASE_ANON_KEY: 'anon-key',
  GMAIL_IMPERSONATE_USER: 'bids@clickplumbing.example',
  EMAIL_FROM: 'ClickTooling <team@noreply.clicktooling.example>',
  CRON_SECRET: 'cron-secret-for-the-run',
}
// A Deno file: loaded by path at run time, so the app's typecheck does not follow it into Deno's globals.
const FUNCTION_FILE = '../../../supabase/functions/gmail-mine/index.ts'
const realFetch = globalThis.fetch
const logged: string[] = []

// The tag files a mail more than 14 days old (v2.7027, punch list #324), so the run's clock is held on the day of the
// fixtures' mail. Only Date is faked: every await and timer runs as it would.
const RUN_NOW = '2026-11-02T18:00:00.000Z'
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(RUN_NOW) })
})
afterAll(() => {
  vi.useRealTimers()
})

beforeAll(async () => {
  ENV.GOOGLE_SERVICE_ACCOUNT_JSON = await fakeServiceAccountJson()
  ;(globalThis as unknown as { Deno: unknown }).Deno = { env: { get: (k: string) => ENV[k] } }
  globalThis.fetch = google.fetch as typeof fetch
  vi.spyOn(console, 'log').mockImplementation((...a: unknown[]) => void logged.push(a.map(String).join(' ')))
  vi.spyOn(console, 'warn').mockImplementation((...a: unknown[]) => void logged.push(a.map(String).join(' ')))
  await import(/* @vite-ignore */ FUNCTION_FILE)
}, 30_000)
afterAll(() => {
  globalThis.fetch = realFetch
  vi.restoreAllMocks()
})

// Made-up people, jobs and mail. Marisol Vega is the estimator whose box it is; Dale Okafor at Ridgeway Builders is on
// 4 Elm Ct (JP1077) and starred on 19 Harbor Ln (JP1081); Priya Nair is on the Cedar Bend HOA's clubhouse bid (BP523);
// the HOA's one open Pipeline job is 7 Mill Rd (JP1090).
const ELM = '0f6c1a3e-2b4d-4e8f-9a1b-1c2d3e4f5a01'
const HARBOR = '0f6c1a3e-2b4d-4e8f-9a1b-1c2d3e4f5a02'
const CLUB = '0f6c1a3e-2b4d-4e8f-9a1b-1c2d3e4f5a03'
const MILL = '0f6c1a3e-2b4d-4e8f-9a1b-1c2d3e4f5a05'
const GONE = '0f6c1a3e-2b4d-4e8f-9a1b-1c2d3e4f5a09'
const MARISOL = 'marisol@clickplumbing.example'
const LABEL = 'Tagged in ClickTooling'

const account = { read_only: false, is_sample: false, is_digital_twin: false, is_walk_tester: false, my_mail_on: true, my_mail_hidden_labels: [] as string[] }
const USERS: Row[] = [
  { ...account, id: 'u-marisol', name: 'Marisol Vega', role: 'estimator', email: MARISOL, my_mail_hidden_labels: ['Personal'] },
  { ...account, id: 'u-rosa', name: 'Rosa Diaz', role: 'assistant', email: 'rosa@clickplumbing.example' },
  { ...account, id: 'u-sample', name: 'Sample estimator', role: 'estimator', email: 'sample-estimator@samples.pipetooling.local', is_sample: true },
  { ...account, id: 'u-twin', name: 'Twin Estimator 1', role: 'estimator', email: 'twin-1@twins.pipetooling.local', is_digital_twin: true },
  { ...account, id: 'u-tester', name: 'ZZ Walk tester', role: 'assistant', email: 'walk-tester@walk.pipetooling.local', read_only: true, is_walk_tester: true },
  { ...account, id: 'u-off', name: 'Olive Ortiz', role: 'assistant', email: 'olive@clickplumbing.example', my_mail_on: false },
  { ...account, id: 'u-trainee', name: 'Trainee Tam', role: 'assistant', email: 'tam@clickplumbing.example', read_only: true },
  { ...account, id: 'u-dev', name: 'Robert', role: 'dev', email: 'robert@douglasmining.example' },
  { ...account, id: 'u-sub', name: 'Sub Sam', role: 'subcontractor', email: 'sam@subs.example' },
]
const pipelineJob = (id: string, hcp: string, name: string, customer: string): Row => ({ id, hcp_number: hcp, click_number: '', job_name: name, service_type_id: 'st-plumb', status: 'working', customer_id: customer, gc_customer_id: null })

const mail = (id: string, threadId: string, at: string, headers: Record<string, string>, text: string, over: Partial<FakeMail> = {}): FakeMail => ({
  id,
  threadId,
  at,
  labelIds: ['INBOX', 'CATEGORY_PERSONAL'],
  headers: { To: MARISOL, ...headers },
  text,
  ...over,
})
const DALE = 'Dale Okafor <dale@ridgeway.example>'
const SPEC = new Uint8Array(2000).fill(37)

/** The conversation the tag reads: Dale (copied to bids@, which took it), Marisol's own answer, Ana with the spec sheet, and a draft. */
const elmThread = (): FakeMail[] => [
  mail('g-dale-1', 't-elm', '2026-10-30T15:00:00.000Z', { From: DALE, Cc: 'bids@clickplumbing.example', Subject: 'Re: 4 Elm Ct water heater', 'Message-ID': '<dale-1@ridgeway.example>' }, 'Owner wants the 50-gal, not the 40.'),
  mail('g-marisol-1', 't-elm', '2026-10-31T09:30:00.000Z', { From: `Marisol Vega <${MARISOL}>`, To: DALE, Subject: 'Re: 4 Elm Ct water heater', 'Message-ID': '<marisol-1@clickplumbing.example>' }, '$340 more for the 50.', { labelIds: ['SENT'] }),
  mail(
    'g-ana-1',
    't-elm',
    '2026-11-01T08:15:00.000Z',
    { From: 'Ana Ruiz <ana@ridgeway.example>', Cc: DALE, Subject: 'Re: 4 Elm Ct water heater', 'Message-ID': '<ana-1@ridgeway.example>' },
    'Here is the spec sheet for the 50.',
    {
      html: '<p>Here is the <b>spec sheet</b> for the 50.</p>',
      files: [
        { partId: '1', name: 'elm-ct-spec-sheet.pdf', mime: 'application/pdf', bytes: SPEC, attachmentId: 'att-spec' },
        { partId: '2', name: 'logo.png', mime: 'image/png', bytes: new Uint8Array(100), attachmentId: 'att-logo', inline: true },
      ],
    },
  ),
  mail('g-draft-elm', 't-elm', '2026-11-01T09:00:00.000Z', { From: MARISOL, To: 'ana@ridgeway.example', Subject: 'Re: 4 Elm Ct water heater' }, 'Thanks Ana', { labelIds: ['DRAFT'] }),
]

/** One page of Marisol's Inbox and Sent, newest first, and a draft Gmail should never have listed. */
const listPage = (): FakeMail[] => [
  mail('g-news', 't-news', '2026-11-01T16:00:00.000Z', { From: 'Trade Weekly <news@tradeweekly.example>', Subject: 'This week in plumbing', 'List-Unsubscribe': '<mailto:u@tradeweekly.example>', 'Message-ID': '<news-1@tradeweekly.example>' }, 'Read more.'),
  mail('g-dale-3', 't-dale-3', '2026-11-01T15:00:00.000Z', { From: DALE, Subject: 'Thursday', 'Message-ID': '<dale-3@ridgeway.example>' }, 'Thursday works for the walk.'),
  mail('g-sam', 't-sam', '2026-11-01T14:00:00.000Z', { From: 'Sam Lee <sam@leesupply.example>', Subject: 'Quote for JP1077', 'Message-ID': '<sam-1@leesupply.example>' }, 'Attached is the quote.'),
  mail('g-priya-1', 't-priya', '2026-11-01T13:00:00.000Z', { From: 'Priya Nair <priya@cedarbend.example>', Cc: 'bids@clickplumbing.example', Subject: 'Clubhouse walk', 'Message-ID': '<priya-1@cedarbend.example>' }, 'The board meets Tuesday.'),
  mail('g-board', 't-board', '2026-11-01T12:00:00.000Z', { From: 'Cedar Bend Treasurer <treasurer@cedarbend.example>', Subject: 'Monday', 'Message-ID': '<board-1@cedarbend.example>' }, 'Is the crew on for Monday?'),
  mail('g-elm-old', 't-tagged', '2026-11-01T11:00:00.000Z', { From: DALE, Subject: 'Re: water heater', 'Message-ID': '<elm-old@ridgeway.example>' }, 'Go ahead.'),
  mail('g-jo', 't-jo', '2026-11-01T10:00:00.000Z', { From: 'Jo Park <jo@parkfamily.example>', Subject: 'Hello', 'Message-ID': '<jo-1@parkfamily.example>' }, 'Hi there.'),
  mail('g-draft', 't-jo', '2026-11-01T17:00:00.000Z', { From: MARISOL, To: 'jo@parkfamily.example', Subject: 'Re: Hello' }, 'Draft words.', { labelIds: ['DRAFT'] }),
]

beforeEach(() => {
  db.reset()
  google.reset()
  logged.length = 0
  for (const u of USERS) db.sessions[`${String(u.id).slice(2)}-jwt`] = String(u.id)
  for (const id of ['u-marisol', 'u-rosa', 'u-off', 'u-trainee', 'u-dev']) db.office.add(id)
  db.tables = {
    users: USERS.map((u) => ({ ...u })),
    app_settings: [
      { key: 'messages_boxes_v1', value_text: JSON.stringify({ bids: { address: 'bids@clickplumbing.example' }, team: { address: 'team@clickplumbing.example' } }) },
      // The old label's one-time clean-up has finished (its own tests take this row out), so no run here looks in a box for it.
      { key: LABEL_CLEANUP_KEY, value_text: JSON.stringify({ boxes: {}, finished_at: '2026-11-12T20:00:00.000Z' }) },
    ],
    email_left_out_senders: [{ value: 'statements@harlanfreight.example', kind: 'address', mailbox: null }],
    service_types: [{ id: 'st-plumb', ledger_job_prefix: 'JP', ledger_bid_prefix: 'BP' }],
    jobs_ledger: [pipelineJob(ELM, '1077', '4 Elm Ct', 'cust-ridgeway'), pipelineJob(HARBOR, '1081', '19 Harbor Ln', 'cust-harbor'), pipelineJob(MILL, '1090', '7 Mill Rd', 'cust-cedar')],
    bids: [{ id: CLUB, bid_number: '523', project_name: 'Cedar Bend clubhouse', service_type_id: 'st-plumb', outcome: null }],
    projects: [],
    gc_projects: [],
    customers: [
      { id: 'cust-ridgeway', name: 'Ridgeway Builders', contact_info: { email: 'office@ridgeway.example' }, billing_email: null, archived_at: null },
      { id: 'cust-cedar', name: 'Cedar Bend HOA', contact_info: { email: 'board@cedarbend.example' }, billing_email: null, archived_at: null },
      { id: 'cust-harbor', name: 'Harbor Dental', contact_info: null, billing_email: null, archived_at: null },
    ],
    customer_contact_persons: [
      { customer_id: 'cust-ridgeway', email: 'dale@ridgeway.example' },
      { customer_id: 'cust-cedar', email: 'priya@cedarbend.example' },
    ],
    contacts: [
      { id: 'c-dale', kind: 'customer', name: 'Dale Okafor' },
      { id: 'c-priya', kind: 'customer', name: 'Priya Nair' },
    ],
    contact_channels: [
      { id: 'ch-dale', contact_id: 'c-dale', kind: 'email', value: 'dale@ridgeway.example', key: 'dale@ridgeway.example' },
      { id: 'ch-priya', contact_id: 'c-priya', kind: 'email', value: 'priya@cedarbend.example', key: 'priya@cedarbend.example' },
    ],
    contact_jobs: [{ contact_id: 'c-dale', bid_id: null, project_id: null, jobs_ledger_id: HARBOR, is_default: true }],
    messages: [],
    message_attachments: [],
    email_tag_threads: [],
  }
  google.boxes[MARISOL] = { mails: [], labels: [{ id: 'INBOX', name: 'INBOX' }, { id: 'SENT', name: 'SENT' }] }
})

async function post(bearer: string | null, body: unknown): Promise<{ status: number; body: Record<string, unknown>; headers: Headers }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (bearer) headers.Authorization = `Bearer ${bearer}`
  const res = await box.handler!(new Request('http://localhost/functions/v1/gmail-mine', { method: 'POST', headers, body: JSON.stringify(body) }))
  return { status: res.status, body: (await res.json()) as Record<string, unknown>, headers: res.headers }
}

/** A post as the dev seat makes it: the dev's own session and the seat header. */
async function seat(body: unknown, bearer = 'dev-jwt'): Promise<{ status: number; body: Record<string, unknown> }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Authorization: `Bearer ${bearer}`, 'X-Dev-Seat': 'dev-mcp' }
  const res = await box.handler!(new Request('http://localhost/functions/v1/gmail-mine', { method: 'POST', headers, body: JSON.stringify(body) }))
  return { status: res.status, body: (await res.json()) as Record<string, unknown> }
}

/** A post as the cron makes it: its secret in `X-Cron-Secret` and no session. */
async function cron(body: unknown, secret: string = ENV.CRON_SECRET!, bearer: string | null = null): Promise<{ status: number; body: Record<string, unknown> }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', 'X-Cron-Secret': secret }
  if (bearer) headers.Authorization = `Bearer ${bearer}`
  const res = await box.handler!(new Request('http://localhost/functions/v1/gmail-mine', { method: 'POST', headers, body: JSON.stringify(body) }))
  return { status: res.status, body: (await res.json()) as Record<string, unknown> }
}

/** Every Gmail call that is not a read: what the function changed in someone's mailbox. */
const gmailChanges = () => google.calls.filter((c) => !/ GET \//.test(c))

// The app leaves no mark in a personal mailbox (v2.7035): whatever a test did, tag, untag, follow or the Sent read, the
// only call that is not a read is the one-time clean-up's delete of the old label.
afterEach(() => {
  for (const call of gmailChanges()) expect(call, call).toMatch(/ DELETE \/labels\/[^/?]+$/)
})

const writes = () => db.calls.filter((c) => / (insert|upsert|update|delete) /.test(c) || c.includes(' storage upload') || c.includes(' storage remove'))
const rpcs = (fn: string) => db.rpcCalls.filter((c) => c.fn === fn)
const lines = () => db.rows('messages')

describe('gmail-mine: the caller', () => {
  it('answers the browser’s preflight with the CORS headers, and every answer carries them', async () => {
    const res = await box.handler!(new Request('http://localhost/functions/v1/gmail-mine', { method: 'OPTIONS' }))
    expect(res.status).toBe(200)
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*')
    expect(res.headers.get('Access-Control-Allow-Headers')).toContain('authorization')
    const refused = await post(null, { action: 'list' })
    expect(refused).toMatchObject({ status: 401, body: { ok: false, error: 'signIn', words: MY_MAIL_REFUSAL_WORDS.signIn } })
    expect(refused.headers.get('Access-Control-Allow-Origin')).toBe('*')
  })

  it('refuses a sample, a twin and the walk tester before anything reaches Google', async () => {
    for (const jwt of ['sample-jwt', 'twin-jwt', 'tester-jwt']) {
      expect(await post(jwt, { action: 'list', view: 'toTag' }), jwt).toMatchObject({ status: 403, body: { ok: false, error: 'readOnly', words: MY_MAIL_REFUSAL_WORDS.readOnly } })
    }
    expect(google.subs).toEqual([])
  })

  it('refuses someone off the office team, and an office member whose switch is off', async () => {
    expect(await post('sub-jwt', { action: 'list' })).toMatchObject({ status: 403, body: { error: 'officeOnly', words: MY_MAIL_REFUSAL_WORDS.officeOnly } })
    expect(await post('off-jwt', { action: 'list' })).toMatchObject({ status: 403, body: { ok: false, error: 'off', words: MY_MAIL_REFUSAL_WORDS.off } })
    expect(google.subs).toEqual([])
  })

  it('asks Google for the caller’s own address alone, and an address off the Workspace answers with Google’s reason', async () => {
    google.refuse['robert@douglasmining.example'] = {
      status: 401,
      body: { error: 'unauthorized_client', error_description: 'Client is unauthorized to retrieve access tokens using this method, or client not authorized for any of the scopes requested.' },
    }
    const res = await post('dev-jwt', { action: 'list', view: 'toTag' })
    expect(res).toMatchObject({
      status: 403,
      body: {
        ok: false,
        error: 'offWorkspace',
        words: `${MY_MAIL_REFUSAL_WORDS.offWorkspace} Google said: Client is unauthorized to retrieve access tokens using this method, or client not authorized for any of the scopes requested.`,
      },
    })
    expect(google.subs).toEqual(['robert@douglasmining.example'])
    expect(google.calls).toEqual([])
  })

  it('refuses a request it cannot read, and lets a training account read but never tag', async () => {
    expect(await post('marisol-jwt', { action: 'list', view: 'inbox' })).toMatchObject({ status: 400, body: { error: 'badRequest', words: MY_MAIL_REFUSAL_WORDS.badRequest } })
    google.boxes['tam@clickplumbing.example'] = { mails: [], labels: [] }
    expect(await post('trainee-jwt', { action: 'list', view: 'all' })).toMatchObject({ status: 200, body: { ok: true, address: 'tam@clickplumbing.example', rows: [], nextPageToken: null, folded: 0 } })
    expect(await post('trainee-jwt', { action: 'tag', threadId: 't-elm', job: { kind: 'pipeline', id: ELM } })).toMatchObject({ status: 403, body: { error: 'readOnly' } })
    expect(await post('trainee-jwt', { action: 'untag', threadId: 't-elm' })).toMatchObject({ status: 403, body: { error: 'readOnly' } })
    expect(google.subs).toEqual(['tam@clickplumbing.example'])
  })
})

describe('gmail-mine: a session Imitate or View as opened, and the address it reads', () => {
  // A magic-link sign-in at 16:10:06 on 2026-11-01, as GoTrue stamps it in the token's amr, in seconds.
  const SIGNED_IN = Math.floor(Date.parse('2026-11-01T16:10:06.000Z') / 1000)
  const at = (seconds: number) => new Date(seconds * 1000).toISOString()
  const part = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  /** A session's token shaped as GoTrue signs one, refreshed after the sign-in, its amr saying how it signed in. */
  const session = (userId: string, amr: unknown): string => {
    const token = `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: userId, role: 'authenticated', aal: 'aal1', amr, iat: SIGNED_IN + 600, exp: SIGNED_IN + 36600 })}.signature`
    db.sessions[token] = userId
    return token
  }
  /** An imitation login-as-user recorded: Rosa's by default. */
  const imitated = (target: string, createdAt: string, operator = 'u-rosa') => db.rows('user_imitations').push({ id: `imitation-${db.nextId++}`, operator_id: operator, target_id: target, created_at: createdAt })

  it('refuses a magic-link session that follows an imitation of the person, on every action, before Google is asked for a token', async () => {
    imitated('u-marisol', at(SIGNED_IN - 20))
    for (const method of ['otp', 'magiclink']) {
      expect(await post(session('u-marisol', [{ method, timestamp: SIGNED_IN }]), { action: 'list', view: 'toTag' }), method).toMatchObject({
        status: 403,
        body: { ok: false, error: 'imitated', words: MY_MAIL_REFUSAL_WORDS.imitated },
      })
    }
    const token = session('u-marisol', [{ method: 'otp', timestamp: SIGNED_IN }])
    for (const body of [{ action: 'open', gmailId: 'g-ana-1' }, { action: 'tag', threadId: 't-elm', job: { kind: 'pipeline', id: ELM } }, { action: 'untag', threadId: 't-elm' }]) {
      expect(await post(token, body), body.action).toMatchObject({ status: 403, body: { error: 'imitated' } })
    }
    expect(google.subs).toEqual([])
    expect(google.calls).toEqual([])
    expect(writes()).toEqual([])
    // The record is read as the service role: nobody signed in reads it but a dev.
    expect(db.calls).toContain('admin select user_imitations')
    expect(db.calls).not.toContain('caller select user_imitations')
    expect(logged.some((l) => l.includes('"event":"gmail_mine_refused"') && l.includes('"error":"imitated"'))).toBe(true)
  })

  it('lets the same magic-link session through when no imitation of the person is in the window', async () => {
    imitated('u-marisol', at(SIGNED_IN - 86400 - 60)) // more than a day before the sign-in
    imitated('u-marisol', at(SIGNED_IN + 3600)) // an hour after it, so not the one that opened it
    imitated('u-rosa', at(SIGNED_IN - 20), 'u-dev') // someone else's
    const res = await post(session('u-marisol', [{ method: 'otp', timestamp: SIGNED_IN }]), { action: 'list', view: 'toTag' })
    expect(res).toMatchObject({ status: 200, body: { ok: true, address: MARISOL } })
    expect(google.subs).toEqual([MARISOL])
  })

  it('lets a password session through with an imitation of the person on record, and never reads the record for it', async () => {
    imitated('u-marisol', at(SIGNED_IN - 20))
    const res = await post(session('u-marisol', [{ method: 'password', timestamp: SIGNED_IN }]), { action: 'list', view: 'toTag' })
    expect(res).toMatchObject({ status: 200, body: { ok: true, address: MARISOL } })
    expect(db.calls.some((c) => c.includes('user_imitations'))).toBe(false)
  })

  it('refuses when the record cannot be read, and logs why', async () => {
    db.refuse['admin select user_imitations'] = 'relation "public.user_imitations" does not exist'
    const res = await post(session('u-marisol', [{ method: 'otp', timestamp: SIGNED_IN }]), { action: 'list', view: 'toTag' })
    expect(res).toMatchObject({ status: 403, body: { ok: false, error: 'imitated', words: MY_MAIL_REFUSAL_WORDS.imitated } })
    expect(google.subs).toEqual([])
    expect(logged.some((l) => l.includes('"event":"gmail_mine_imitations_unread"'))).toBe(true)
  })

  it('reads only the address the person signs in with: a users.email that is not it is refused before Google', async () => {
    db.authEmails['u-marisol'] = 'marisol.vega@clickplumbing.example'
    expect(await post('marisol-jwt', { action: 'list', view: 'toTag' })).toMatchObject({ status: 403, body: { ok: false, error: 'offWorkspace', words: MY_MAIL_NOT_SIGN_IN_WORDS } })
    db.authEmails['u-marisol'] = null
    expect(await post('marisol-jwt', { action: 'list' })).toMatchObject({ status: 403, body: { error: 'offWorkspace', words: MY_MAIL_NOT_SIGN_IN_WORDS } })
    expect(google.subs).toEqual([])
    // The same address in another case, with a space around it, is the same address.
    db.authEmails['u-marisol'] = '  Marisol@ClickPlumbing.example '
    expect(await post('marisol-jwt', { action: 'list', view: 'toTag' })).toMatchObject({ status: 200, body: { ok: true, address: MARISOL } })
    expect(google.subs).toEqual([MARISOL])
  })
})

describe('gmail-mine: list', () => {
  beforeEach(() => {
    const page = listPage()
    google.boxes[MARISOL] = { mails: page, labels: [{ id: 'INBOX', name: 'INBOX' }], pages: { '': { ids: page.map((m) => m.id), next: 'page-2' } } }
    // bids@ read Priya's mail and the office tied it to the clubhouse bid; an earlier tag put the Elm conversation on JP1077.
    db.tables.messages = [
      { id: 'm-box-club', contact_id: 'c-priya', gmail_id: 'bx-priya-1', rfc_message_id: '<priya-1@cedarbend.example>', mailbox: 'bids', mail_user_id: null, bid_id: CLUB, project_id: null, jobs_ledger_id: null },
      { id: 'm-mine-elm', contact_id: 'c-dale', gmail_id: 'g-elm-old', rfc_message_id: '<elm-old@ridgeway.example>', mailbox: 'mine', mail_user_id: 'u-marisol', bid_id: null, project_id: null, jobs_ledger_id: ELM, gmail_thread_id: 't-tagged' },
    ]
    db.tables.email_tag_threads = [{ id: 'tag-1', user_id: 'u-marisol', gmail_thread_id: 't-tagged', bid_id: null, project_id: null, jobs_ledger_id: ELM, tagged_by: 'u-marisol' }]
  })

  const elmChip = { kind: 'pipeline', id: ELM, key: `pipeline:${ELM}`, num: 'JP1077', name: '4 Elm Ct' }

  it('reads a page as the person, fills each row from the database, and answers every row of All, the folded one last with its kind', async () => {
    const res = await post('marisol-jwt', { action: 'list', view: 'all' })
    expect(res.status).toBe(200)
    const rows = res.body.rows as Row[]
    // The rows the view draws, then the newsletter behind the fold line, flagged, so the tab draws the line (v2.6292;
    // until then the folded rows never left the function).
    expect(rows.map((r) => r.gmailId)).toEqual(['g-dale-3', 'g-sam', 'g-priya-1', 'g-board', 'g-elm-old', 'g-jo', 'g-news'])
    expect(res.body).toMatchObject({ ok: true, address: MARISOL, nextPageToken: 'page-2', folded: 1 })
    const by = Object.fromEntries(rows.map((r) => [r.gmailId, r]))
    expect(by['g-news']).toMatchObject({ folded: 'bulk', who: { address: 'news@tradeweekly.example' }, tagged: null, guess: null, inMessages: null })
    expect(rows.filter((r) => r.folded !== null).map((r) => r.gmailId)).toEqual(['g-news'])
    // Dale's starred job; the job the subject names; a customer's domain with one open job.
    expect(by['g-dale-3']).toMatchObject({ direction: 'in', who: { name: 'Dale Okafor', address: 'dale@ridgeway.example' }, guess: { kind: 'pipeline', id: HARBOR, num: 'JP1081', why: 'Dale Okafor is on this job' }, tagged: null, inMessages: null })
    expect(by['g-sam']!.guess).toEqual({ ...elmChip, why: 'the subject names JP1077' })
    expect(by['g-board']!.guess).toEqual({ kind: 'pipeline', id: MILL, key: `pipeline:${MILL}`, num: 'JP1090', name: '7 Mill Rd', why: 'cedarbend.example is Cedar Bend HOA' })
    // A mail bids@ already holds, tied by the office: its line and job, no guess.
    expect(by['g-priya-1']).toMatchObject({ inMessages: { messageId: 'm-box-club', jobKey: `bid:${CLUB}` }, guess: null, tagged: null })
    // A tagged conversation: the job's chip with this mail's line, no guess; the person's own tag line is theirs,
    // never a line someone else holds (`inMessages`), so the tab can offer Untag.
    expect(by['g-elm-old']).toMatchObject({ tagged: { ...elmChip, messageId: 'm-mine-elm' }, inMessages: null, guess: null })
    expect(by['g-jo']).toMatchObject({ guess: null, tagged: null, inMessages: null, folded: null })
  })

  it('guesses the job a mail’s own conversation is on already, before the subject, the party and the domain (punch list #263 PR C)', async () => {
    // Priya's reply in the clubhouse conversation: bids@ holds the first mail, tied to the clubhouse bid. Her domain alone
    // would have guessed Cedar Bend HOA's one open Pipeline job; the conversation says the bid outright.
    const page = listPage()
    page.splice(
      1,
      0,
      mail('g-priya-2', 't-priya', '2026-11-01T15:30:00.000Z', { From: 'Priya Nair <priya@cedarbend.example>', Subject: 'Re: Clubhouse walk', 'Message-ID': '<priya-2@cedarbend.example>' }, 'Tuesday at 9 then.'),
    )
    google.boxes[MARISOL] = { mails: page, labels: [{ id: 'INBOX', name: 'INBOX' }], pages: { '': { ids: page.map((m) => m.id) } } }
    const res = await post('marisol-jwt', { action: 'list', view: 'all' })
    expect(res.status).toBe(200)
    const by = Object.fromEntries((res.body.rows as Row[]).map((r) => [r.gmailId, r]))
    expect(by['g-priya-2']).toMatchObject({ inMessages: null, tagged: null, guess: { kind: 'bid', id: CLUB, key: `bid:${CLUB}`, num: 'BP523', name: 'Cedar Bend clubhouse', why: 'a mail of this conversation is on BP523 already' } })
    // The held mail itself still reads as the boxes' line, with no guess; the board's mail, in no held conversation, still guesses by its domain.
    expect(by['g-priya-1']).toMatchObject({ inMessages: { messageId: 'm-box-club', jobKey: `bid:${CLUB}` }, guess: null })
    expect(by['g-board']!.guess).toMatchObject({ id: MILL, why: 'cedarbend.example is Cedar Bend HOA' })
    // Opened, the reply carries the same guess, read from its conversation's rows.
    const opened = await post('marisol-jwt', { action: 'open', gmailId: 'g-priya-2' })
    expect(opened.status).toBe(200)
    expect((opened.body.mail as Row).guess).toMatchObject({ id: CLUB, why: 'a mail of this conversation is on BP523 already' })
    expect(writes()).toEqual([])
  })

  it('never draws a mail under a label the person leaves out that the search let past, held by Gmail’s id (v2.6296)', async () => {
    // Gmail's search left Jo's mail on the page though it carries Personal, a label Marisol leaves out.
    google.boxes[MARISOL]!.labels.push({ id: 'Label_7', name: 'Personal' })
    google.boxes[MARISOL]!.mails.find((m) => m.id === 'g-jo')!.labelIds.push('Label_7')
    const res = await post('marisol-jwt', { action: 'list', view: 'all' })
    expect(res.status).toBe(200)
    expect((res.body.rows as Row[]).map((r) => r.gmailId)).toEqual(['g-dale-3', 'g-sam', 'g-priya-1', 'g-board', 'g-elm-old', 'g-news'])
    expect(google.calls).toContain(`${MARISOL} GET /labels`)
  })

  it('answers To tag without what is on a job or folded, and searches with the fence and the person’s hidden label', async () => {
    const res = await post('marisol-jwt', { action: 'list', view: 'toTag' })
    // What is left to tag, then the newsletter behind the fold line with its kind.
    expect((res.body.rows as Row[]).map((r) => [r.gmailId, r.folded])).toEqual([
      ['g-dale-3', null],
      ['g-sam', null],
      ['g-board', null],
      ['g-jo', null],
      ['g-news', 'bulk'],
    ])
    expect(res.body.folded).toBe(1)
    // Tagged has no fold: what is on a job alone.
    expect((await post('marisol-jwt', { action: 'list', view: 'tagged' })).body).toMatchObject({ folded: 0, rows: [expect.objectContaining({ gmailId: 'g-elm-old', folded: null })] })
    // To tag names no label of the app's: the database's own record hides what is tagged. Tagged searches Gmail for
    // nothing: it reads the tagged conversation itself, by the app's record.
    expect(google.queries).toEqual(['(in:inbox OR in:sent) -in:drafts -in:spam -in:trash -in:chats -label:"Personal"'])
    expect(google.calls[0]).toBe(`${MARISOL} GET /messages?q=${encodeURIComponent(google.queries[0]!)}&maxResults=50`)
    expect(google.calls.filter((c) => c.includes(' GET /threads/t-tagged'))).toHaveLength(1)
  })

  it('reads Tagged from the app’s own record: each tagged conversation whole, the newest first, a page at a time', async () => {
    // Twenty saved conversations of one mail each, the newest mail the highest number, and none carrying any label of ours.
    const n = MY_MAIL_TAGGED_PAGE + 5
    const at = (i: number) => `2026-10-${String(i + 1).padStart(2, '0')}T12:00:00.000Z`
    google.boxes[MARISOL]!.mails = Array.from({ length: n }, (_, i) => mail(`g-t${i}`, `t-t${i}`, at(i), { From: DALE, Subject: `Note ${i}`, 'Message-ID': `<t${i}@ridgeway.example>` }, 'Words.', i === 3 ? { labelIds: [] } : {}))
    db.tables.email_tag_threads = Array.from({ length: n }, (_, i) => ({ id: `tag-t${i}`, user_id: 'u-marisol', gmail_thread_id: `t-t${i}`, bid_id: null, project_id: null, jobs_ledger_id: ELM, person_id: null, untagging_at: null, tagged_by: 'u-marisol', tagged_at: at(i), last_mail_at: at(i) }))
    const first = await post('marisol-jwt', { action: 'list', view: 'tagged' })
    expect((first.body.rows as Row[]).map((r) => r.gmailId)).toEqual(Array.from({ length: MY_MAIL_TAGGED_PAGE }, (_, i) => `g-t${n - 1 - i}`))
    expect(first.body).toMatchObject({ ok: true, folded: 0, nextPageToken: String(MY_MAIL_TAGGED_PAGE) })
    expect((first.body.rows as Row[]).every((r) => (r.tagged as Row | null)?.key === `pipeline:${ELM}`)).toBe(true)
    // The second page is what is left, an archived mail among it (no Inbox, no Sent), and there is no third.
    const second = await post('marisol-jwt', { action: 'list', view: 'tagged', pageToken: String(MY_MAIL_TAGGED_PAGE) })
    expect((second.body.rows as Row[]).map((r) => r.gmailId)).toEqual(['g-t4', 'g-t3', 'g-t2', 'g-t1', 'g-t0'])
    expect(second.body.nextPageToken).toBeNull()
    // No search was made, and nothing in the mailbox changed.
    expect(google.queries).toEqual([])
    expect(gmailChanges()).toEqual([])
  })

  it('passes by a tagged conversation gone from Gmail, one an untag is taking off and one on an HR file, and keeps to the boxes asked for', async () => {
    const elm = google.boxes[MARISOL]!.mails.find((m) => m.id === 'g-elm-old')!
    db.tables.email_tag_threads = [
      { id: 'tag-1', user_id: 'u-marisol', gmail_thread_id: 't-tagged', bid_id: null, project_id: null, jobs_ledger_id: ELM, person_id: null, untagging_at: null, tagged_by: 'u-marisol', last_mail_at: elm.at },
      { id: 'tag-gone', user_id: 'u-marisol', gmail_thread_id: 't-not-in-gmail', bid_id: null, project_id: null, jobs_ledger_id: ELM, person_id: null, untagging_at: null, tagged_by: 'u-marisol', last_mail_at: '2026-11-02T00:00:00.000Z' },
      { id: 'tag-off', user_id: 'u-marisol', gmail_thread_id: 't-jo', bid_id: null, project_id: null, jobs_ledger_id: ELM, person_id: null, untagging_at: '2026-11-02T00:00:00.000Z', tagged_by: 'u-marisol', last_mail_at: '2026-11-02T00:00:00.000Z' },
      { id: 'tag-file', user_id: 'u-marisol', gmail_thread_id: 't-sam', bid_id: null, project_id: null, jobs_ledger_id: null, person_id: '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d', untagging_at: null, tagged_by: 'u-dev', last_mail_at: '2026-11-02T00:00:00.000Z' },
      { id: 'tag-rosa', user_id: 'u-rosa', gmail_thread_id: 't-board', bid_id: null, project_id: null, jobs_ledger_id: ELM, person_id: null, untagging_at: null, tagged_by: 'u-rosa', last_mail_at: '2026-11-02T00:00:00.000Z' },
    ]
    const res = await post('marisol-jwt', { action: 'list', view: 'tagged' })
    expect((res.body.rows as Row[]).map((r) => r.gmailId)).toEqual(['g-elm-old'])
    expect(res.body.nextPageToken).toBeNull()
    // Asked for Sent alone, an Inbox mail is left out; asked for both, or for neither, it shows.
    expect(((await post('marisol-jwt', { action: 'list', view: 'tagged', labels: ['SENT'] })).body.rows as Row[]).map((r) => r.gmailId)).toEqual([])
    expect(((await post('marisol-jwt', { action: 'list', view: 'tagged', labels: ['INBOX', 'SENT'] })).body.rows as Row[]).map((r) => r.gmailId)).toEqual(['g-elm-old'])
  })

  it('searches Tagged as it searches All when the person types a search, and keeps what is tagged', async () => {
    const res = await post('marisol-jwt', { action: 'list', view: 'tagged', q: 'water heater' })
    expect((res.body.rows as Row[]).map((r) => r.gmailId)).toEqual(['g-elm-old'])
    expect(google.queries).toEqual(['(in:inbox OR in:sent) -in:drafts -in:spam -in:trash -in:chats -label:"Personal" (water heater)'])
  })

  it('draws a mail a stale label is left on in To tag, since no tag row holds its conversation', async () => {
    // The Elm conversation's job was deleted, and its tag row with it; its mail still carries the label in Gmail.
    db.tables.email_tag_threads = []
    google.boxes[MARISOL]!.labels.push({ id: 'Label_tag', name: LABEL })
    google.boxes[MARISOL]!.mails.find((m) => m.id === 'g-elm-old')!.labelIds.push('Label_tag')
    const res = await post('marisol-jwt', { action: 'list', view: 'toTag' })
    expect((res.body.rows as Row[]).map((r) => r.gmailId)).toContain('g-elm-old')
  })

  it('leaves the domain step out when its read fails, and still answers the page with the other guesses', async () => {
    db.refuse['admin select customer_contact_persons'] = 'failed to parse logic tree'
    const res = await post('marisol-jwt', { action: 'list', view: 'toTag' })
    expect(res.status).toBe(200)
    const by = Object.fromEntries((res.body.rows as Row[]).map((r) => [r.gmailId, r]))
    expect(by['g-board']!.guess).toBeNull()
    expect(by['g-sam']!.guess).toMatchObject({ id: ELM, why: 'the subject names JP1077' })
    expect(logged.some((l) => l.includes('"event":"gmail_mine_guess_missed"'))).toBe(true)
  })

  it('reads as the person’s own address alone, never draws a draft, and keeps nothing', async () => {
    await post('marisol-jwt', { action: 'list', view: 'all', q: 'from:dale', pageToken: 'page-1' })
    expect(google.subs).toEqual([MARISOL])
    expect(google.queries[0]).toBe('(in:inbox OR in:sent) -in:drafts -in:spam -in:trash -in:chats -label:"Personal" (from:dale)')
    expect(google.calls.every((c) => c.startsWith(`${MARISOL} GET `))).toBe(true)
    expect(writes()).toEqual([])
    const res = await post('marisol-jwt', { action: 'list', view: 'all' })
    expect((res.body.rows as Row[]).some((r) => r.gmailId === 'g-draft')).toBe(false)
  })
})

describe('gmail-mine: open', () => {
  beforeEach(() => {
    google.boxes[MARISOL]!.mails = elmThread()
    db.tables.messages = [{ id: 'm-box-1', contact_id: 'c-dale', gmail_id: 'bx-dale-1', rfc_message_id: '<dale-1@ridgeway.example>', mailbox: 'bids', mail_user_id: null, bid_id: null, project_id: null, jobs_ledger_id: null, tied_by: null }]
  })

  it('reads one mail whole with its conversation as rows, and keeps nothing', async () => {
    const res = await post('marisol-jwt', { action: 'open', gmailId: 'g-ana-1' })
    expect(res.status).toBe(200)
    const m = res.body.mail as Row
    expect(m).toMatchObject({
      gmailId: 'g-ana-1',
      threadId: 't-elm',
      direction: 'in',
      who: { name: 'Ana Ruiz', address: 'ana@ridgeway.example' },
      subject: 'Re: 4 Elm Ct water heater',
      files: 1,
      tagged: null,
      inMessages: null,
      guess: { kind: 'pipeline', id: ELM, num: 'JP1077', why: 'ridgeway.example is Ridgeway Builders' },
      to: [{ name: '', address: MARISOL }],
      cc: [{ name: 'Dale Okafor', address: 'dale@ridgeway.example' }],
      bodyText: 'Here is the spec sheet for the 50.',
      bodyHtml: '<p>Here is the <b>spec sheet</b> for the 50.</p>',
      fileList: [{ name: 'elm-ct-spec-sheet.pdf', mime: 'application/pdf', size: 2000 }],
      threadCount: 3,
    })
    const thread = m.threadRows as Row[]
    expect(thread.map((r) => r.gmailId)).toEqual(['g-dale-1', 'g-marisol-1'])
    expect(thread[0]).toMatchObject({ inMessages: { messageId: 'm-box-1', jobKey: null }, guess: null })
    expect(thread[1]).toMatchObject({ direction: 'out', who: { name: 'Dale Okafor', address: 'dale@ridgeway.example' } })
    expect(google.calls).toContain(`${MARISOL} GET /threads/t-elm?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Cc&metadataHeaders=Subject&metadataHeaders=Date&metadataHeaders=Message-ID&metadataHeaders=List-Unsubscribe&metadataHeaders=List-Id&metadataHeaders=Precedence&metadataHeaders=Auto-Submitted`)
    expect(writes()).toEqual([])
  })

  it('answers not there for a mail Gmail does not have, and for a draft', async () => {
    expect(await post('marisol-jwt', { action: 'open', gmailId: 'g-nope' })).toMatchObject({ status: 404, body: { ok: false, error: 'notFound', words: MY_MAIL_REFUSAL_WORDS.notFound } })
    expect(await post('marisol-jwt', { action: 'open', gmailId: 'g-draft-elm' })).toMatchObject({ status: 404, body: { error: 'notFound' } })
  })

  it('never shows a mail under a label the person leaves out: not in the conversation, and not there when opened (v2.6296)', async () => {
    // Marisol leaves out Personal; her box spells it personal, and her own reply in the Elm conversation carries it.
    google.boxes[MARISOL]!.labels.push({ id: 'Label_7', name: 'personal' })
    google.boxes[MARISOL]!.mails.find((m) => m.id === 'g-marisol-1')!.labelIds.push('Label_7')
    const res = await post('marisol-jwt', { action: 'open', gmailId: 'g-ana-1' })
    expect(res.status).toBe(200)
    const m = res.body.mail as Row
    expect((m.threadRows as Row[]).map((r) => r.gmailId)).toEqual(['g-dale-1'])
    expect(m.threadCount).toBe(2)
    expect(await post('marisol-jwt', { action: 'open', gmailId: 'g-marisol-1' })).toMatchObject({ status: 404, body: { ok: false, error: 'notFound' } })
    expect(writes()).toEqual([])
  })

  it('stops an open when Gmail will not list the labels the person leaves out, and shows nothing', async () => {
    google.labelsDown = true
    expect(await post('marisol-jwt', { action: 'open', gmailId: 'g-ana-1' })).toMatchObject({ status: 502, body: { ok: false, error: 'google' } })
  })
})

describe('gmail-mine: tag and untag', () => {
  beforeEach(() => {
    google.boxes[MARISOL]!.mails = elmThread()
    // bids@ was copied on Dale's first mail and took it; nobody tied it.
    db.tables.messages = [{ id: 'm-box-1', contact_id: 'c-dale', gmail_id: 'bx-dale-1', gmail_thread_id: 'bx-t-1', rfc_message_id: '<dale-1@ridgeway.example>', mailbox: 'bids', mail_user_id: null, bid_id: null, project_id: null, jobs_ledger_id: null, tied_by: null }]
  })

  const tagElm = { action: 'tag', threadId: 't-elm', job: { kind: 'pipeline', id: ELM } }
  const mine = () => lines().filter((l) => l.mail_user_id === 'u-marisol')
  const labelOf = () => google.boxes[MARISOL]!.labels.find((l) => l.name === LABEL)?.id
  const labelled = () => google.boxes[MARISOL]!.mails.filter((m) => m.labelIds.includes(labelOf() ?? '-')).map((m) => m.id)

  it('tags a three-mail conversation with one file: two lines written, the boxes’ line tied, the raw kept, and nothing changed in Gmail', async () => {
    const res = await post('marisol-jwt', tagElm)
    expect(res.status).toBe(200)
    const newContact = db.rows('contacts').find((c) => c.name === 'Ana Ruiz')
    expect(res.body).toEqual({ ok: true, jobKey: `pipeline:${ELM}`, lines: 2, tied: 1, files: 1, contactId: 'c-dale', unknownSender: { contactId: newContact?.id, address: 'ana@ridgeway.example', name: 'Ana Ruiz' }, filed: 0 })
    expect(newContact).toMatchObject({ kind: 'unknown' })

    // The line bids@ held is tied as the caller, who is stamped; the job joins Dale's jobs.
    expect(rpcs('tie_message')).toEqual([{ who: 'caller', fn: 'tie_message', args: { p_message_id: 'm-box-1', p_job_kind: 'pipeline', p_job_id: ELM }, uid: 'u-marisol' }])
    expect(lines().find((l) => l.id === 'm-box-1')).toMatchObject({ jobs_ledger_id: ELM, tied_by: 'u-marisol', mail_user_id: null })
    expect(db.rows('contact_jobs')).toContainEqual(expect.objectContaining({ contact_id: 'c-dale', jobs_ledger_id: ELM }))

    // Marisol's own answer, as ours to Dale; Ana's mail on Ana. Both from her box, on the job, never the draft.
    expect(rpcs('email_write_line').map((c) => c.who)).toEqual(['admin', 'admin'])
    const [out, ana] = mine()
    expect(out).toMatchObject({
      gmail_id: 'g-marisol-1',
      direction: 'out',
      contact_id: 'c-dale',
      channel_id: 'ch-dale',
      who_user_id: 'u-marisol',
      who_text: "Marisol Vega <marisol@clickplumbing.example> to Dale Okafor <dale@ridgeway.example> · from Marisol Vega's mail",
      body: '$340 more for the 50.',
      gmail_thread_id: 't-elm',
      mailbox: 'mine',
      rfc_message_id: '<marisol-1@clickplumbing.example>',
      mail_user_id: 'u-marisol',
      jobs_ledger_id: ELM,
      bid_id: null,
      project_id: null,
      invitation: null,
    })
    expect(ana).toMatchObject({ gmail_id: 'g-ana-1', direction: 'in', contact_id: newContact?.id, who_user_id: null, mailbox: 'mine', jobs_ledger_id: ELM, rfc_message_id: '<ana-1@ridgeway.example>' })
    expect(lines().some((l) => l.gmail_id === 'g-draft-elm' || l.gmail_id === 'g-dale-1')).toBe(false)

    // The spec sheet copied under her and the mail (the signature's logo left out), its row on Ana's line.
    const specPath = 'mine/u-marisol/g-ana-1/1-elm-ct-spec-sheet.pdf'
    expect(db.rows('message_attachments')).toEqual([expect.objectContaining({ message_id: ana!.id, kind: 'file', name: 'elm-ct-spec-sheet.pdf', mime: 'application/pdf', size_bytes: 2000, bucket_path: specPath, paper: null })])
    expect(db.files[`message-attachments/${specPath}`]!.bytes).toEqual(SPEC)
    // The court-ready copy of each written line, raw, as received.
    for (const l of [out!, ana!]) {
      const eml = db.files[`message-attachments/mine/${l.id}.eml`]
      expect(eml?.contentType).toBe('message/rfc822')
      expect(new TextDecoder().decode(eml!.bytes)).toContain(`Message-ID: ${l.rfc_message_id}`)
    }

    // The conversation's row. In Gmail nothing changed: no label was made, and none is on any mail.
    expect(db.rows('email_tag_threads')).toEqual([expect.objectContaining({ user_id: 'u-marisol', gmail_thread_id: 't-elm', bid_id: null, project_id: null, jobs_ledger_id: ELM, tagged_by: 'u-marisol' })])
    expect(labelled()).toEqual([])
    expect(google.boxes[MARISOL]!.labels.map((l) => l.name)).toEqual(['INBOX', 'SENT'])
    expect(gmailChanges()).toEqual([])

    // One line of counts in the log, and never a subject, a body or an address in any line.
    expect(logged.filter((l) => l.includes('"event":"gmail_mine_tag"'))).toHaveLength(1)
    for (const line of logged) for (const secret of ['water heater', '50-gal', 'spec sheet', 'ridgeway.example', MARISOL]) expect(line, line).not.toContain(secret)
  })

  it('writes nothing twice on a second tag of the same conversation', async () => {
    await post('marisol-jwt', tagElm)
    const before = { lines: lines().length, files: Object.keys(db.files).length, writes: rpcs('email_write_line').length, places: rpcs('email_place_address').length, ties: rpcs('tie_message').length }
    const again = await post('marisol-jwt', tagElm)
    expect(again.body).toEqual({ ok: true, jobKey: `pipeline:${ELM}`, lines: 0, tied: 0, files: 0, contactId: 'c-dale', unknownSender: null, filed: 0 })
    expect({ lines: lines().length, files: Object.keys(db.files).length, writes: rpcs('email_write_line').length, places: rpcs('email_place_address').length, ties: rpcs('tie_message').length }).toEqual(before)
    expect(db.calls.filter((c) => c.includes('storage upload'))).toHaveLength(3)
    expect(db.rows('email_tag_threads')).toHaveLength(1)
  })

  it('moves the person’s own lines with a second tag onto another job, the box’s line the first tag tied, and the row with them', async () => {
    await post('marisol-jwt', tagElm)
    expect(db.rows('email_tag_threads')).toEqual([expect.objectContaining({ tied_line_ids: ['m-box-1'] })])
    const moved = await post('marisol-jwt', { ...tagElm, job: { kind: 'pipeline', id: HARBOR } })
    expect(moved.body).toMatchObject({ ok: true, jobKey: `pipeline:${HARBOR}`, lines: 0, tied: 3, files: 0 })
    expect(mine().map((l) => l.jobs_ledger_id)).toEqual([HARBOR, HARBOR])
    // The boxes' line the first tag tied is the tag's own (its row records it), so it moves too; v2.6292. Until then it
    // stayed on 4 Elm Ct, and an untag after the move left it there.
    expect(lines().find((l) => l.id === 'm-box-1')).toMatchObject({ jobs_ledger_id: HARBOR, tied_by: 'u-marisol' })
    expect(db.rows('email_tag_threads')).toEqual([expect.objectContaining({ gmail_thread_id: 't-elm', jobs_ledger_id: HARBOR, tied_line_ids: ['m-box-1'] })])
    await post('marisol-jwt', { action: 'untag', threadId: 't-elm' })
    expect(lines().find((l) => l.id === 'm-box-1')).toMatchObject({ jobs_ledger_id: null })
  })

  it('keeps the conversation’s newest mail on its row for the follow’s window: a draft left out, the tag’s own time when no mail has one', async () => {
    await post('marisol-jwt', tagElm)
    const [row] = db.rows('email_tag_threads')
    // Ana's spec sheet at 08:15 is the newest mail; Marisol's draft at 09:00 is not mail.
    expect(row).toMatchObject({ last_mail_at: '2026-11-01T08:15:00.000Z', last_read_at: null, last_error: null })
    expect(Date.now() - Date.parse(String(row!.tagged_at))).toBeLessThan(60_000)
    // A conversation whose one mail carries no time: the tag's own time stands in.
    google.boxes[MARISOL]!.mails.push(mail('g-undated', 't-undated', '', { From: DALE, Subject: 'Hello', 'Message-ID': '<undated@ridgeway.example>' }, 'No time on this one.'))
    await post('marisol-jwt', { ...tagElm, threadId: 't-undated' })
    const undated = db.rows('email_tag_threads').find((r) => r.gmail_thread_id === 't-undated')
    expect(undated?.last_mail_at).toBe(undated?.tagged_at)
  })

  it('answers not there for a job that is not, before reading the conversation', async () => {
    expect(await post('marisol-jwt', { ...tagElm, job: { kind: 'pipeline', id: GONE } })).toMatchObject({ status: 404, body: { error: 'notFound' } })
    expect(google.calls.some((c) => c.includes('/threads/'))).toBe(false)
    expect(writes()).toEqual([])
  })

  it('untags: the person’s lines, files and raw copies go, the boxes’ line is untied and the row goes, with no call to Gmail', async () => {
    await post('marisol-jwt', tagElm)
    google.calls.length = 0
    const res = await post('marisol-jwt', { action: 'untag', threadId: 't-elm' })
    expect(res).toMatchObject({ status: 200, body: { ok: true, removed: 2, keptForMatter: false } })
    // The lines are the app's own copies: an untag reads nothing from Gmail and changes nothing there.
    expect(google.calls).toEqual([])
    expect(mine()).toEqual([])
    expect(db.rows('message_attachments')).toEqual([])
    expect(Object.keys(db.files)).toEqual([])
    // Untied as a person unties it on the thread, as the caller.
    expect(rpcs('tie_message').slice(-1)[0]).toEqual({ who: 'caller', fn: 'tie_message', args: { p_message_id: 'm-box-1', p_job_kind: null, p_job_id: null }, uid: 'u-marisol' })
    expect(lines()).toEqual([expect.objectContaining({ id: 'm-box-1', jobs_ledger_id: null })])
    expect(db.rows('email_tag_threads')).toEqual([])
    expect(labelled()).toEqual([])
  })

  it('leaves a line the database will not let go, with its files, and still takes the tag off', async () => {
    await post('marisol-jwt', tagElm)
    db.refuse['admin delete messages'] = 'update or delete on table "messages" violates foreign key constraint "contact_owed_done_note_message_id_fkey"'
    const res = await post('marisol-jwt', { action: 'untag', threadId: 't-elm' })
    expect(res.body).toEqual({ ok: true, removed: 0, keptForMatter: false, held: 2 })
    expect(mine()).toHaveLength(2)
    expect(Object.keys(db.files)).toHaveLength(3)
    expect(db.rows('email_tag_threads')).toEqual([])
  })

  const events = () => lines().filter((l) => l.channel === 'event')

  it('files a conversation that is all old mail for the record: each line marked, the grey line saying so (v2.7027, punch list #324)', async () => {
    // The same conversation, tagged three weeks on.
    vi.setSystemTime(new Date('2026-11-23T18:00:00.000Z'))
    try {
      const res = await post('marisol-jwt', tagElm)
      expect(res.body).toMatchObject({ ok: true, lines: 2, filed: 2 })
      const written = lines().filter((l) => l.mailbox === 'mine')
      expect(written.length).toBe(2)
      expect(written.every((l) => l.history === true)).toBe(true)
      expect(events().map((e) => e.body)).toEqual(['Marisol Vega saved this conversation from their mail. This is old mail, filed for the record. Nothing went on Follow up. Later mail in it lands here by itself.'])
    } finally {
      vi.setSystemTime(new Date(RUN_NOW))
    }
  })

  it('writes no mark on mail from this week', async () => {
    await post('marisol-jwt', tagElm)
    expect(lines().filter((l) => l.mailbox === 'mine').some((l) => l.history === true)).toBe(false)
  })

  it('writes one grey line in the other party’s thread, tied to the job, and the untag takes it off', async () => {
    await post('marisol-jwt', tagElm)
    const [row] = db.rows('email_tag_threads')
    expect(events()).toEqual([
      expect.objectContaining({
        contact_id: 'c-dale',
        channel: 'event',
        direction: 'team',
        who_text: 'The app',
        body: 'Marisol Vega saved this conversation from their mail. Later mail in it lands here by itself.',
        quo_id: `mytag:${row!.id}`,
        jobs_ledger_id: ELM,
        bid_id: null,
        project_id: null,
      }),
    ])
    // A second tag writes no second line.
    await post('marisol-jwt', tagElm)
    expect(events()).toHaveLength(1)
    await post('marisol-jwt', { action: 'untag', threadId: 't-elm' })
    expect(events()).toEqual([])
  })

  it('moves the grey line with a tag onto another job, and clears the follow’s place for its next run', async () => {
    await post('marisol-jwt', tagElm)
    Object.assign(db.rows('email_tag_threads')[0]!, { last_read_at: '2026-11-01T15:00:00.000Z', last_error: 'Google did not answer the app.' })
    await post('marisol-jwt', { ...tagElm, job: { kind: 'pipeline', id: HARBOR } })
    expect(events()).toEqual([expect.objectContaining({ jobs_ledger_id: HARBOR, contact_id: 'c-dale' })])
    expect(db.rows('email_tag_threads')).toEqual([expect.objectContaining({ jobs_ledger_id: HARBOR, last_read_at: null, last_error: null })])
  })

  it('says the matter keeps its copy when the Legal desk made a live document from one of the lines, and not otherwise', async () => {
    const untagWith = async (doc: Row | null) => {
      await post('marisol-jwt', tagElm)
      const ana = mine().find((l) => l.gmail_id === 'g-ana-1')!
      db.tables.legal_matter_documents = doc ? [{ id: 'doc-1', matter_id: 'matter-1', source_message_id: ana.id, ...doc }] : []
      return post('marisol-jwt', { action: 'untag', threadId: 't-elm' })
    }
    expect((await untagWith({ voided_at: null })).body).toEqual({ ok: true, removed: 2, keptForMatter: true, held: 0 })
    // The matter's copy stays (ON DELETE SET NULL in the database); the line is gone from the thread.
    expect(mine()).toEqual([])
    expect((await untagWith({ voided_at: '2026-11-01T12:00:00.000Z' })).body).toEqual({ ok: true, removed: 2, keptForMatter: false, held: 0 })
    expect((await untagWith(null)).body).toEqual({ ok: true, removed: 2, keptForMatter: false, held: 0 })
  })

  it('reads no matter copies before the Legal desk’s column is pushed, and still untags', async () => {
    await post('marisol-jwt', tagElm)
    db.refuse['admin select legal_matter_documents'] = { message: 'column legal_matter_documents.source_message_id does not exist', code: '42703' }
    const res = await post('marisol-jwt', { action: 'untag', threadId: 't-elm' })
    expect(res).toMatchObject({ status: 200, body: { ok: true, removed: 2, keptForMatter: false } })
    expect(mine()).toEqual([])
    expect(logged.some((l) => l.includes('"event":"gmail_mine_matters_unread"') && l.includes('"code":"42703"'))).toBe(true)
  })

  // ---------- v2.6292: the review's findings ----------

  it('keeps the lines the office wrote on, a promise and a highlight, with their files, and still takes the tag off', async () => {
    await post('marisol-jwt', tagElm)
    const [out, ana] = mine()
    db.tables.message_promises = [{ id: 'mp-1', message_id: ana!.id, kind: 'payment', state: 'written', day: '2026-11-06' }]
    db.tables.message_highlights = [{ id: 'mh-1', message_id: out!.id, text: '$340 more for the 50.' }]
    const res = await post('marisol-jwt', { action: 'untag', threadId: 't-elm' })
    expect(res.body).toEqual({ ok: true, removed: 0, keptForMatter: false, held: 2 })
    expect(mine().map((l) => l.id)).toEqual([out!.id, ana!.id])
    // What the office wrote stands (a line's delete takes both with it), and so do the spec sheet and both raw copies.
    expect(db.rows('message_promises')).toHaveLength(1)
    expect(db.rows('message_highlights')).toHaveLength(1)
    expect(Object.keys(db.files)).toHaveLength(3)
    expect(db.rows('email_tag_threads')).toEqual([])
    expect(labelled()).toEqual([])
  })

  it('holds a line what we owe was done by, as the database refuses its delete, and removes the rest', async () => {
    await post('marisol-jwt', tagElm)
    const [out] = mine()
    db.tables.contact_owed = [{ id: 'co-1', contact_id: 'c-dale', what: 'The price for the 50', done_at: '2026-11-01T10:00:00.000Z', done_how: 'message', done_note_message_id: out!.id }]
    const res = await post('marisol-jwt', { action: 'untag', threadId: 't-elm' })
    expect(res.body).toEqual({ ok: true, removed: 1, keptForMatter: false, held: 1 })
    expect(mine().map((l) => l.id)).toEqual([out!.id])
    // Its raw copy stays; Ana's line goes with its spec sheet and its raw copy.
    expect(Object.keys(db.files)).toEqual([`message-attachments/mine/${out!.id}.eml`])
  })

  it('marks the row before it takes anything off: the follow lands nothing back on a stopped untag, and the next untag finishes it', async () => {
    await post('marisol-jwt', tagElm)
    const [row] = db.rows('email_tag_threads')
    db.refuse['admin delete email_tag_threads'] = 'canceling statement due to statement timeout'
    const from = db.calls.length
    const stopped = await post('marisol-jwt', { action: 'untag', threadId: 't-elm' })
    expect(stopped).toMatchObject({ status: 500, body: { ok: false, error: 'google' } })
    expect(stopped.body.words).toContain('Taking it off the job stopped before the save came off.')
    const calls = db.calls.slice(from)
    expect(calls.indexOf('admin update email_tag_threads')).toBeGreaterThanOrEqual(0)
    expect(calls.indexOf('admin update email_tag_threads')).toBeLessThan(calls.indexOf('admin delete messages'))
    expect(mine()).toEqual([])
    expect(db.rows('email_tag_threads')).toEqual([expect.objectContaining({ id: row!.id, untagging_at: expect.any(String) })])

    // A run of the follow passes the marked row by: Gmail still holds every mail, and none lands back.
    const written = rpcs('email_write_line').length
    expect((await cron({ action: 'follow' })).body).toEqual({ ok: true, rows: 0, lines: 0, tied: 0, failed: 0, entries: 0 })
    expect(rpcs('email_write_line')).toHaveLength(written)
    expect(mine()).toEqual([])

    // The next untag finds the row, marked, and finishes.
    delete db.refuse['admin delete email_tag_threads']
    expect(await post('marisol-jwt', { action: 'untag', threadId: 't-elm' })).toMatchObject({ status: 200, body: { ok: true, removed: 0 } })
    expect(db.rows('email_tag_threads')).toEqual([])
    expect(labelled()).toEqual([])
  })

  it('clears the mark when the conversation is tagged again after a stopped untag, so the follow reads it again', async () => {
    await post('marisol-jwt', tagElm)
    db.refuse['admin delete email_tag_threads'] = 'canceling statement due to statement timeout'
    await post('marisol-jwt', { action: 'untag', threadId: 't-elm' })
    delete db.refuse['admin delete email_tag_threads']
    expect(await post('marisol-jwt', tagElm)).toMatchObject({ status: 200, body: { ok: true, lines: 2, tied: 1 } })
    expect(db.rows('email_tag_threads')).toEqual([expect.objectContaining({ untagging_at: null, tied_line_ids: ['m-box-1'] })])
    expect((await cron({ action: 'follow' })).body).toEqual({ ok: true, rows: 1, lines: 0, tied: 0, failed: 0, entries: 0 })
  })

  it('never copies a mail under a label the person leaves out, the name read case-blind from their box’s labels', async () => {
    // Marisol leaves out Personal; her box spells it personal, and Ana's mail with the spec sheet carries it.
    google.boxes[MARISOL]!.labels.push({ id: 'Label_7', name: 'personal' })
    google.boxes[MARISOL]!.mails.find((m) => m.id === 'g-ana-1')!.labelIds.push('Label_7')
    const res = await post('marisol-jwt', tagElm)
    expect(res.body).toEqual({ ok: true, jobKey: `pipeline:${ELM}`, lines: 1, tied: 1, files: 0, contactId: 'c-dale', unknownSender: null, filed: 0 })
    expect(lines().some((l) => l.gmail_id === 'g-ana-1')).toBe(false)
    expect(db.rows('contacts').some((c) => c.name === 'Ana Ruiz')).toBe(false)
    expect(Object.keys(db.files).some((k) => k.includes('g-ana-1'))).toBe(false)
    expect(labelled()).toEqual([])
  })

  it('stops a tag before anything is written when Gmail will not list the labels the person leaves out', async () => {
    google.labelsDown = true
    const res = await post('marisol-jwt', tagElm)
    expect(res).toMatchObject({ status: 502, body: { ok: false, error: 'google' } })
    expect(writes()).toEqual([])
    expect(lines()).toEqual([expect.objectContaining({ id: 'm-box-1', jobs_ledger_id: null })])
  })

  it('puts each written line’s person on the job’s people once, as a tie does, so their thread draws the job', async () => {
    await post('marisol-jwt', tagElm)
    const ana = db.rows('contacts').find((c) => c.name === 'Ana Ruiz')!
    expect(db.rows('contact_jobs').filter((j) => j.jobs_ledger_id === ELM).map((j) => j.contact_id).sort()).toEqual([ana.id, 'c-dale'].sort())
    // Dale was on it by the tie of the box's line: the insert for his own line stood back on the unique index.
    expect(db.calls.filter((c) => c === 'admin insert contact_jobs')).toHaveLength(2)
    expect(logged.filter((l) => l.includes('"event":"gmail_mine_tag"'))).toEqual([expect.stringContaining('"listed":1,"unlisted":0')])
    await post('marisol-jwt', tagElm)
    expect(db.rows('contact_jobs').filter((j) => j.jobs_ledger_id === ELM)).toHaveLength(2)
  })

  it('unties on an untag the lines its row records, and never one the person tied by hand before the tag', async () => {
    // Before the tag Marisol tied the box's copy of Ana's mail to 4 Elm Ct on the thread herself.
    db.rows('messages').push({ id: 'm-box-ana', contact_id: 'c-dale', gmail_id: 'bx-ana-1', gmail_thread_id: 'bx-t-3', rfc_message_id: '<ana-1@ridgeway.example>', mailbox: 'bids', mail_user_id: null, bid_id: null, project_id: null, jobs_ledger_id: ELM, tied_by: 'u-marisol' })
    await post('marisol-jwt', tagElm)
    expect(db.rows('email_tag_threads')).toEqual([expect.objectContaining({ tied_line_ids: ['m-box-1'] })])
    await post('marisol-jwt', { action: 'untag', threadId: 't-elm' })
    expect(lines().find((l) => l.id === 'm-box-1')).toMatchObject({ jobs_ledger_id: null })
    expect(lines().find((l) => l.id === 'm-box-ana')).toMatchObject({ jobs_ledger_id: ELM, tied_by: 'u-marisol' })
    expect(rpcs('tie_message').map((c) => [c.args.p_message_id, c.args.p_job_id])).toEqual([
      ['m-box-1', ELM],
      ['m-box-1', null],
    ])
  })

  it('leaves a recorded line someone has placed since where they put it, on a tag onto another job and on an untag', async () => {
    await post('marisol-jwt', tagElm)
    Object.assign(lines().find((l) => l.id === 'm-box-1')!, { jobs_ledger_id: null, bid_id: CLUB, tied_by: 'u-rosa' })
    await post('marisol-jwt', { ...tagElm, job: { kind: 'pipeline', id: HARBOR } })
    expect(lines().find((l) => l.id === 'm-box-1')).toMatchObject({ bid_id: CLUB, jobs_ledger_id: null, tied_by: 'u-rosa' })
    await post('marisol-jwt', { action: 'untag', threadId: 't-elm' })
    expect(lines().find((l) => l.id === 'm-box-1')).toMatchObject({ bid_id: CLUB, tied_by: 'u-rosa' })
  })

  it('lists and tags the person’s mail sent from an alias as theirs, going out to the customer', async () => {
    google.boxes[MARISOL]!.mails = [
      mail('g-alias', 't-alias', '2026-11-01T09:00:00.000Z', { From: 'Click Estimating <estimating@clickplumbing.example>', To: DALE, Subject: 'Elm Ct numbers', 'Message-ID': '<alias-1@clickplumbing.example>' }, 'Numbers for the 50.', {
        labelIds: ['SENT'],
      }),
    ]
    const listed = await post('marisol-jwt', { action: 'list', view: 'all' })
    expect(listed.body.rows).toEqual([expect.objectContaining({ gmailId: 'g-alias', direction: 'out', who: { name: 'Dale Okafor', address: 'dale@ridgeway.example' }, folded: null })])
    await post('marisol-jwt', { action: 'tag', threadId: 't-alias', job: { kind: 'pipeline', id: ELM } })
    expect(mine()).toEqual([expect.objectContaining({ gmail_id: 'g-alias', direction: 'out', contact_id: 'c-dale', who_user_id: 'u-marisol' })])
    expect(db.rows('contacts').some((c) => c.name === 'Click Estimating')).toBe(false)
  })

  it('leaves a box that still carries the old label as it is, on a tag and on an untag: the clean-up alone takes it out', async () => {
    google.boxes[MARISOL]!.labels.push({ id: 'Label_old', name: LABEL })
    google.boxes[MARISOL]!.mails.find((m) => m.id === 'g-dale-1')!.labelIds.push('Label_old')
    await post('marisol-jwt', tagElm)
    const res = await post('marisol-jwt', { action: 'untag', threadId: 't-elm' })
    expect(res.body).toEqual({ ok: true, removed: 2, keptForMatter: false, held: 0 })
    expect(labelled()).toEqual(['g-dale-1'])
    expect(gmailChanges()).toEqual([])
  })

  it('finds the line of a mail with no Message-ID by its Gmail id, so a tag onto another job moves it and copies nothing again', async () => {
    google.boxes[MARISOL]!.mails = [
      mail('g-bare', 't-bare', '2026-11-01T10:00:00.000Z', { From: DALE, Subject: 'Closet photos' }, 'Two photos of the closet.', {
        files: [{ partId: '1', name: 'closet.jpg', mime: 'image/jpeg', bytes: SPEC, attachmentId: 'att-closet' }],
      }),
    ]
    await post('marisol-jwt', { action: 'tag', threadId: 't-bare', job: { kind: 'pipeline', id: ELM } })
    const [bare] = mine()
    expect(bare).toMatchObject({ gmail_id: 'g-bare', rfc_message_id: null, jobs_ledger_id: ELM })
    const uploads = db.calls.filter((c) => c.includes('storage upload')).length
    const moved = await post('marisol-jwt', { action: 'tag', threadId: 't-bare', job: { kind: 'pipeline', id: HARBOR } })
    expect(moved.body).toMatchObject({ ok: true, lines: 0, tied: 1, files: 0 })
    expect(mine()).toEqual([expect.objectContaining({ id: bare!.id, jobs_ledger_id: HARBOR })])
    expect(rpcs('email_write_line')).toHaveLength(1)
    expect(db.calls.filter((c) => c.includes('storage upload'))).toHaveLength(uploads)
  })

  it('takes back the copies when a box wrote the line a moment before, as no line names them', async () => {
    const path = 'mine/u-marisol/g-ana-1/1-elm-ct-spec-sheet.pdf'
    // bids@ takes Ana's mail between the tag's read and its write.
    db.onRpc = (fn, args) => {
      if (fn !== 'email_write_line' || args.p_gmail_id !== 'g-ana-1' || lines().some((l) => l.id === 'm-box-ana')) return
      db.rows('messages').push({ id: 'm-box-ana', contact_id: 'c-dale', gmail_id: 'bx-ana-1', gmail_thread_id: 'bx-t-3', rfc_message_id: '<ana-1@ridgeway.example>', mailbox: 'bids', mail_user_id: null, bid_id: null, project_id: null, jobs_ledger_id: null, tied_by: null })
      db.rows('message_attachments').push({ id: 'ma-box', message_id: 'm-box-ana', kind: 'file', name: 'elm-ct-spec-sheet.pdf', bucket_path: 'bx-ana-1/1-elm-ct-spec-sheet.pdf' })
    }
    const res = await post('marisol-jwt', tagElm)
    expect(res.body).toMatchObject({ ok: true, lines: 1, tied: 1, files: 0 })
    expect(db.files[`message-attachments/${path}`]).toBeUndefined()
    expect(db.calls).toContain('admin storage remove 1')
    expect(logged.filter((l) => l.includes('"event":"gmail_mine_tag"'))).toEqual([expect.stringContaining('"copiesRemoved":1,"copiesLeft":0')])
  })

  it('keeps every copy the line that stood names, when this person’s own write landed the same mail a moment before', async () => {
    const path = 'mine/u-marisol/g-ana-1/1-elm-ct-spec-sheet.pdf'
    db.onRpc = (fn, args) => {
      if (fn !== 'email_write_line' || args.p_gmail_id !== 'g-ana-1' || lines().some((l) => l.id === 'm-mine-ana')) return
      db.rows('messages').push({ id: 'm-mine-ana', contact_id: 'c-ana', gmail_id: 'g-ana-1', gmail_thread_id: 't-elm', rfc_message_id: '<ana-1@ridgeway.example>', mailbox: 'mine', mail_user_id: 'u-marisol', bid_id: null, project_id: null, jobs_ledger_id: ELM, tied_by: null })
      db.rows('message_attachments').push({ id: 'ma-mine', message_id: 'm-mine-ana', kind: 'file', name: 'elm-ct-spec-sheet.pdf', bucket_path: path })
    }
    await post('marisol-jwt', tagElm)
    expect(db.files[`message-attachments/${path}`]?.bytes).toEqual(SPEC)
    expect(db.calls.some((c) => c.startsWith('admin storage remove'))).toBe(false)
  })
})

describe('gmail-mine: follow, the cron’s', () => {
  const tagElm = { action: 'tag', threadId: 't-elm', job: { kind: 'pipeline', id: ELM } }
  const ROSA = 'rosa@clickplumbing.example'
  const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()
  const tagRow = (id: string, userId: string, threadId: string, over: Row = {}): Row => ({
    id,
    user_id: userId,
    gmail_thread_id: threadId,
    bid_id: null,
    project_id: null,
    jobs_ledger_id: ELM,
    tagged_by: userId,
    tagged_at: ago(1),
    last_mail_at: null,
    last_read_at: null,
    last_error: null,
    ...over,
  })
  const threadReads = () => google.calls.filter((c) => c.includes(' GET /threads/')).map((c) => /\/threads\/([^?]+)/.exec(c)![1])
  const fullReads = () => google.calls.filter((c) => /GET \/messages\/[^/?]+\?format=full/.test(c)).map((c) => /\/messages\/([^?]+)/.exec(c)![1])
  const rowOf = (id: string) => db.rows('email_tag_threads').find((r) => r.id === id)
  const labelOf = () => google.boxes[MARISOL]!.labels.find((l) => l.name === LABEL)?.id

  describe('after a tag', () => {
    beforeEach(async () => {
      google.boxes[MARISOL]!.mails = elmThread()
      db.tables.messages = [{ id: 'm-box-1', contact_id: 'c-dale', gmail_id: 'bx-dale-1', gmail_thread_id: 'bx-t-1', rfc_message_id: '<dale-1@ridgeway.example>', mailbox: 'bids', mail_user_id: null, bid_id: null, project_id: null, jobs_ledger_id: null, tied_by: null }]
      await post('marisol-jwt', tagElm)
      // Later: Dale answers in Marisol's box alone; Ana writes again with bids@ copied, which took it first and left it on no job.
      google.boxes[MARISOL]!.mails.push(
        mail('g-dale-2', 't-elm', '2026-11-01T16:00:00.000Z', { From: DALE, Subject: 'Re: 4 Elm Ct water heater', 'Message-ID': '<dale-2@ridgeway.example>' }, 'Go with the 50 then.'),
        mail('g-ana-2', 't-elm', '2026-11-01T16:30:00.000Z', { From: 'Ana Ruiz <ana@ridgeway.example>', Cc: 'bids@clickplumbing.example', Subject: 'Re: 4 Elm Ct water heater', 'Message-ID': '<ana-2@ridgeway.example>' }, 'Delivery is Friday.'),
      )
      const ana = db.rows('contacts').find((c) => c.name === 'Ana Ruiz')!
      db.rows('messages').push({ id: 'm-box-2', contact_id: ana.id, gmail_id: 'bx-ana-2', gmail_thread_id: 'bx-t-2', rfc_message_id: '<ana-2@ridgeway.example>', mailbox: 'bids', mail_user_id: null, bid_id: null, project_id: null, jobs_ledger_id: null, tied_by: null })
      google.calls.length = 0
      logged.length = 0
    })

    it('lands a new reply on the job by itself, ties the one a box holds, and passes over what is already a line', async () => {
      const writesBefore = rpcs('email_write_line').length
      const res = await cron({ action: 'follow' })
      expect(res).toEqual({ status: 200, body: { ok: true, rows: 1, lines: 1, tied: 1, failed: 0, entries: 0 } })

      // Dale's reply, as the tag writes a mail: on Dale, from Marisol's box, on the job, with its raw copy.
      const dale2 = lines().find((l) => l.gmail_id === 'g-dale-2')
      expect(dale2).toMatchObject({
        direction: 'in',
        contact_id: 'c-dale',
        channel_id: 'ch-dale',
        who_text: "Dale Okafor <dale@ridgeway.example> to Marisol Vega's mail",
        body: 'Go with the 50 then.',
        gmail_thread_id: 't-elm',
        mailbox: 'mine',
        rfc_message_id: '<dale-2@ridgeway.example>',
        mail_user_id: 'u-marisol',
        jobs_ledger_id: ELM,
      })
      expect(db.files[`message-attachments/mine/${dale2!.id}.eml`]?.contentType).toBe('message/rfc822')
      expect(rpcs('email_write_line')).toHaveLength(writesBefore + 1)

      // The box's line of Ana's mail is tied as the service role, stamped with who tagged it; the job joins Ana's jobs.
      expect(rpcs('tie_message').slice(-1)).toEqual([{ who: 'admin', fn: 'tie_message', args: { p_message_id: 'm-box-2', p_job_kind: 'pipeline', p_job_id: ELM }, uid: null }])
      expect(lines().find((l) => l.id === 'm-box-2')).toMatchObject({ jobs_ledger_id: ELM, tied_by: 'u-marisol', mail_user_id: null })
      expect(lines().some((l) => l.gmail_id === 'g-ana-2')).toBe(false)

      // Read by the headers, and only the new mail whole. The follow puts no label on, and changes nothing in Gmail.
      expect(threadReads()).toEqual(['t-elm'])
      expect(google.calls.find((c) => c.includes('/threads/t-elm'))).toContain('format=metadata&metadataHeaders=From')
      expect(fullReads()).toEqual(['g-dale-2'])
      expect(labelOf()).toBeUndefined()
      expect(gmailChanges()).toEqual([])

      // The row's place moves, and nothing is wrong with it.
      const row = db.rows('email_tag_threads')[0]!
      expect(row.last_error).toBeNull()
      expect(Date.now() - Date.parse(String(row.last_read_at))).toBeLessThan(60_000)

      // One line of counts, never a subject, a body or an address.
      expect(logged.filter((l) => l.includes('"event":"gmail_mine_follow"'))).toEqual([expect.stringContaining('"rows":1,"people":1,"lines":1,"tied":1,"failed":0')])
      for (const line of logged) for (const secret of ['water heater', 'Go with the 50', 'Delivery', 'ridgeway.example', MARISOL]) expect(line, line).not.toContain(secret)

      // The next run finds every mail a line and writes nothing.
      const again = await cron({ action: 'follow' })
      expect(again.body).toEqual({ ok: true, rows: 1, lines: 0, tied: 0, failed: 0, entries: 0 })
      expect(rpcs('email_write_line')).toHaveLength(writesBefore + 1)
    })

    it('moves the newest mail on when later mail comes, and never back when none does or a mail is gone', async () => {
      const row = db.rows('email_tag_threads')[0]!
      expect(row.last_mail_at).toBe('2026-11-01T08:15:00.000Z')
      await cron({ action: 'follow' })
      // Dale's reply landed at 16:00 and Ana's mail at 16:30 was tied: Ana's is the newest.
      expect(row.last_mail_at).toBe('2026-11-01T16:30:00.000Z')
      // A run with nothing new moves the read and leaves the newest mail.
      row.last_read_at = '2026-11-01T16:45:00.000Z'
      expect((await cron({ action: 'follow' })).body).toEqual({ ok: true, rows: 1, lines: 0, tied: 0, failed: 0, entries: 0 })
      expect(row).toMatchObject({ last_mail_at: '2026-11-01T16:30:00.000Z', last_error: null })
      expect(row.last_read_at).not.toBe('2026-11-01T16:45:00.000Z')
      // Ana's last mail deleted from Gmail since: the window stays where that mail put it.
      google.boxes[MARISOL]!.mails = google.boxes[MARISOL]!.mails.filter((m) => m.id !== 'g-ana-2')
      await cron({ action: 'follow' })
      expect(row.last_mail_at).toBe('2026-11-01T16:30:00.000Z')
    })

    it('never moves a line a person placed: one the office untied, one tied elsewhere, the person’s own moved by hand', async () => {
      Object.assign(lines().find((l) => l.id === 'm-box-2')!, { tied_by: 'u-rosa' })
      Object.assign(lines().find((l) => l.id === 'm-box-1')!, { jobs_ledger_id: null, bid_id: CLUB, tied_by: 'u-rosa' })
      Object.assign(lines().find((l) => l.gmail_id === 'g-marisol-1')!, { jobs_ledger_id: HARBOR, tied_by: 'u-rosa' })
      google.boxes[MARISOL]!.mails = google.boxes[MARISOL]!.mails.filter((m) => m.id !== 'g-dale-2')
      const ties = rpcs('tie_message').length
      const res = await cron({ action: 'follow' })
      expect(res.body).toEqual({ ok: true, rows: 1, lines: 0, tied: 0, failed: 0, entries: 0 })
      expect(rpcs('tie_message')).toHaveLength(ties)
      expect(lines().find((l) => l.id === 'm-box-2')).toMatchObject({ jobs_ledger_id: null, tied_by: 'u-rosa' })
      expect(lines().find((l) => l.gmail_id === 'g-marisol-1')).toMatchObject({ jobs_ledger_id: HARBOR })
    })

    it('records the box’s line it ties on the row, so an untag unties it, and puts a new person of later mail on the job', async () => {
      google.boxes[MARISOL]!.mails.push(
        mail('g-lee', 't-elm', '2026-11-01T17:00:00.000Z', { From: 'Lee Tran <lee@ridgeway.example>', Subject: 'Re: 4 Elm Ct water heater', 'Message-ID': '<lee-1@ridgeway.example>' }, 'Adding Lee for the install.'),
      )
      await cron({ action: 'follow' })
      // Recorded before the tie, beside the tag's own.
      expect(db.rows('email_tag_threads')[0]).toMatchObject({ tied_line_ids: ['m-box-1', 'm-box-2'] })
      const lee = db.rows('contacts').find((c) => c.name === 'Lee Tran')!
      expect(db.rows('contact_jobs')).toContainEqual(expect.objectContaining({ contact_id: lee.id, jobs_ledger_id: ELM }))
      await post('marisol-jwt', { action: 'untag', threadId: 't-elm' })
      expect(lines().filter((l) => l.mailbox === 'bids').map((l) => [l.id, l.jobs_ledger_id])).toEqual([
        ['m-box-1', null],
        ['m-box-2', null],
      ])
    })

    it('passes over later mail under a label the person leaves out, held by a box’s line or not', async () => {
      google.boxes[MARISOL]!.labels.push({ id: 'Label_7', name: 'Personal' })
      for (const id of ['g-dale-2', 'g-ana-2']) google.boxes[MARISOL]!.mails.find((m) => m.id === id)!.labelIds.push('Label_7')
      expect((await cron({ action: 'follow' })).body).toEqual({ ok: true, rows: 1, lines: 0, tied: 0, failed: 0, entries: 0 })
      expect(lines().some((l) => l.gmail_id === 'g-dale-2')).toBe(false)
      expect(lines().find((l) => l.id === 'm-box-2')).toMatchObject({ jobs_ledger_id: null, tied_by: null })
      expect(fullReads()).toEqual([])
    })

    it('marks a person’s rows as a failed read when Gmail will not list the labels they leave out', async () => {
      google.labelsDown = true
      expect((await cron({ action: 'follow' })).body).toEqual({ ok: true, rows: 1, lines: 0, tied: 0, failed: 1, entries: 0 })
      expect(db.rows('email_tag_threads')[0]).toMatchObject({ last_error: expect.stringContaining(MY_MAIL_REFUSAL_WORDS.google), last_read_at: expect.any(String) })
      expect(threadReads()).toEqual([])
    })
  })

  it('reads the least recently read first in the window, skips a switch that is off, and runs on past a failure, marking it read', async () => {
    google.boxes[MARISOL]!.mails = elmThread()
    google.refuse[ROSA] = { status: 401, body: { error: 'unauthorized_client', error_description: 'Client is unauthorized to retrieve access tokens using this method.' } }
    const [errAt, rosaAt, oldAt] = [ago(4), ago(3), ago(70)]
    db.tables.email_tag_threads = [
      tagRow('tag-elm', 'u-marisol', 't-elm', { tagged_at: ago(1) }),
      tagRow('tag-err', 'u-marisol', 't-err', { tagged_at: ago(20), last_read_at: errAt, last_error: 'Google did not answer the app.' }),
      tagRow('tag-gone', 'u-marisol', 't-gone', { tagged_at: ago(5) }),
      tagRow('tag-rosa', 'u-rosa', 't-rosa', { tagged_at: ago(10), last_read_at: rosaAt }),
      tagRow('tag-old', 'u-marisol', 't-old', { tagged_at: ago(90), last_read_at: oldAt }),
      tagRow('tag-olive', 'u-off', 't-olive', { tagged_at: ago(1) }),
    ]
    const res = await cron({ action: 'follow' })
    // The Elm conversation's three mails land (no line held them); the gone ones and Rosa's fail, and the run goes on.
    expect(res.body).toEqual({ ok: true, rows: 4, lines: 3, tied: 0, failed: 3, entries: 0 })
    expect(google.subs).toEqual([MARISOL, ROSA])
    expect(threadReads()).toEqual(['t-gone', 't-elm', 't-err'])

    // A failed read is a read: its time moves with its reason, so it waits its turn again behind the rest.
    expect(rowOf('tag-gone')).toMatchObject({ last_read_at: expect.any(String), last_error: MY_MAIL_FOLLOW_GONE })
    expect(rowOf('tag-elm')).toMatchObject({ last_read_at: expect.any(String), last_error: null })
    expect(rowOf('tag-err')).toMatchObject({ last_error: MY_MAIL_FOLLOW_GONE })
    expect(rowOf('tag-err')!.last_read_at).not.toBe(errAt)
    expect(rowOf('tag-rosa')).toMatchObject({
      last_read_at: expect.any(String),
      last_error: `${MY_MAIL_REFUSAL_WORDS.offWorkspace} Google said: Client is unauthorized to retrieve access tokens using this method.`,
    })
    expect(rowOf('tag-rosa')!.last_read_at).not.toBe(rosaAt)
    // Out of the window, and a person whose switch is off: never read, never marked.
    expect(rowOf('tag-old')).toMatchObject({ last_read_at: oldAt, last_error: null })
    expect(rowOf('tag-olive')).toMatchObject({ last_read_at: null, last_error: null })
    expect(google.subs).not.toContain('olive@clickplumbing.example')
    expect(lines().filter((l) => l.mail_user_id === 'u-marisol')).toHaveLength(3)
  })

  it('stops 60 days after a conversation’s newest mail however lately it was read, and 60 days after a tag with nothing new', async () => {
    const [quietAt, dormantAt, liveAt, readAt] = [ago(61), ago(90), ago(59), ago(1)]
    google.boxes[MARISOL]!.mails = [
      mail('g-quiet', 't-quiet', quietAt, { From: DALE, Subject: 'Old walk', 'Message-ID': '<quiet@ridgeway.example>' }, 'See you then.'),
      mail('g-dormant', 't-dormant', dormantAt, { From: DALE, Subject: 'Older walk', 'Message-ID': '<dormant@ridgeway.example>' }, 'Thanks.'),
      mail('g-live', 't-live', liveAt, { From: DALE, Subject: 'Elm punch list', 'Message-ID': '<live@ridgeway.example>' }, 'Two items left.'),
    ]
    db.tables.email_tag_threads = [
      // Read yesterday, as PR 4 read it for good, but its newest mail is 61 days old and its tag older: quiet.
      tagRow('tag-quiet', 'u-marisol', 't-quiet', { tagged_at: ago(70), last_mail_at: quietAt, last_read_at: readAt }),
      // Tagged 61 days ago onto a conversation whose newest mail was older, and nothing since: the tag's 60 days ran out.
      tagRow('tag-dormant', 'u-marisol', 't-dormant', { tagged_at: ago(61), last_mail_at: dormantAt, last_read_at: readAt }),
      // Its newest mail 59 days old: still followed.
      tagRow('tag-live', 'u-marisol', 't-live', { tagged_at: ago(70), last_mail_at: liveAt, last_read_at: readAt }),
    ]
    const res = await cron({ action: 'follow' })
    expect(res.body).toEqual({ ok: true, rows: 1, lines: 1, tied: 0, failed: 0, entries: 0 })
    expect(threadReads()).toEqual(['t-live'])
    expect(rowOf('tag-live')).toMatchObject({ last_mail_at: liveAt, last_error: null })
    expect(rowOf('tag-live')!.last_read_at).not.toBe(readAt)
    for (const id of ['tag-quiet', 'tag-dormant']) expect(rowOf(id), id).toMatchObject({ last_read_at: readAt, last_error: null })
    expect([rowOf('tag-quiet')!.last_mail_at, rowOf('tag-dormant')!.last_mail_at]).toEqual([quietAt, dormantAt])
  })

  it('follows a conversation tagged today whose newest mail is 90 days old, so a reply after the tag lands', async () => {
    const [firstAt, answerAt] = [ago(95), ago(90)]
    google.boxes[MARISOL]!.mails = [
      mail('g-old-1', 't-old', firstAt, { From: DALE, Subject: 'Harbor Ln sewer line', 'Message-ID': '<old-1@ridgeway.example>' }, 'Can you scope the sewer line?'),
      mail('g-old-2', 't-old', answerAt, { From: `Marisol Vega <${MARISOL}>`, To: DALE, Subject: 'Re: Harbor Ln sewer line', 'Message-ID': '<old-2@clickplumbing.example>' }, 'Next month works.', { labelIds: ['SENT'] }),
    ]
    await post('marisol-jwt', { action: 'tag', threadId: 't-old', job: { kind: 'pipeline', id: HARBOR } })
    const row = db.rows('email_tag_threads')[0]!
    expect(row).toMatchObject({ gmail_thread_id: 't-old', last_mail_at: answerAt })
    // The tag's grey line says later mail lands by itself, so the tag holds the conversation for 60 days: Dale answers
    // after the tag, and the next run lands his reply and moves the window on from it.
    const replyAt = ago(0.001)
    google.boxes[MARISOL]!.mails.push(mail('g-old-3', 't-old', replyAt, { From: DALE, Subject: 'Re: Harbor Ln sewer line', 'Message-ID': '<old-3@ridgeway.example>' }, 'Still want it done. Thursday?'))
    google.calls.length = 0
    const res = await cron({ action: 'follow' })
    expect(res.body).toEqual({ ok: true, rows: 1, lines: 1, tied: 0, failed: 0, entries: 0 })
    expect(threadReads()).toEqual(['t-old'])
    expect(lines().find((l) => l.gmail_id === 'g-old-3')).toMatchObject({ jobs_ledger_id: HARBOR, mail_user_id: 'u-marisol', direction: 'in' })
    expect(row.last_mail_at).toBe(replyAt)
  })

  it('reads in turn past a run’s worth: a row Google stumbled on is read again the next run, never starved by healthy ones', async () => {
    // A run's worth of healthy conversations, every mail a line already, and one older than all of them.
    const box = google.boxes[MARISOL]!
    for (let i = 0; i < FOLLOW_ROWS_PER_RUN; i++) {
      const rfc = `<steady-${i}@ridgeway.example>`
      box.mails.push(mail(`g-steady-${i}`, `t-steady-${i}`, ago(2), { From: DALE, Subject: `Punch item ${i}`, 'Message-ID': rfc }, 'Done.'))
      db.rows('messages').push({ id: `m-steady-${i}`, contact_id: 'c-dale', gmail_id: `g-steady-${i}`, gmail_thread_id: `t-steady-${i}`, rfc_message_id: rfc, mailbox: 'mine', mail_user_id: 'u-marisol', bid_id: null, project_id: null, jobs_ledger_id: ELM, tied_by: null })
    }
    box.mails.push(mail('g-blip', 't-blip', ago(2), { From: DALE, Subject: 'Walk on Friday', 'Message-ID': '<blip@ridgeway.example>' }, 'Friday at nine works.'))
    db.tables.email_tag_threads = [
      tagRow('tag-blip', 'u-marisol', 't-blip', { tagged_at: ago(30) }),
      ...Array.from({ length: FOLLOW_ROWS_PER_RUN }, (_, i) => tagRow(`tag-steady-${i}`, 'u-marisol', `t-steady-${i}`, { tagged_at: ago(29 - i * 0.01) })),
    ]
    const last = `tag-steady-${FOLLOW_ROWS_PER_RUN - 1}`

    // The first run: Google stumbles on the oldest conversation, and the newest healthy one waits for the next run.
    google.down.add('t-blip')
    expect((await cron({ action: 'follow' })).body).toEqual({ ok: true, rows: FOLLOW_ROWS_PER_RUN, lines: 0, tied: 0, failed: 1, entries: 0 })
    expect(threadReads()[0]).toBe('t-blip')
    expect(rowOf('tag-blip')).toMatchObject({ last_read_at: expect.any(String), last_error: expect.stringContaining(MY_MAIL_REFUSAL_WORDS.google), last_mail_at: null })
    expect(rowOf('tag-blip')!.last_error).toContain('Backend Error')
    expect(rowOf(last)).toMatchObject({ last_read_at: null })

    // The next run, Google back: the one never read first, then the stumbled one in its turn, ahead of the rows read
    // after it, so Dale's mail lands and the reason clears. Ordered failed-last, a run's worth of healthy rows would
    // have kept it out of every run.
    google.down.delete('t-blip')
    google.calls.length = 0
    expect((await cron({ action: 'follow' })).body).toEqual({ ok: true, rows: FOLLOW_ROWS_PER_RUN, lines: 1, tied: 0, failed: 0, entries: 0 })
    expect(threadReads().slice(0, 2)).toEqual([`t-steady-${FOLLOW_ROWS_PER_RUN - 1}`, 't-blip'])
    expect(rowOf('tag-blip')).toMatchObject({ last_error: null })
    expect(lines().find((l) => l.gmail_id === 'g-blip')).toMatchObject({ jobs_ledger_id: ELM, mail_user_id: 'u-marisol' })
  })

  it('reads at most a run’s worth of conversations, and leaves the newest for the next run', async () => {
    db.tables.email_tag_threads = Array.from({ length: FOLLOW_ROWS_PER_RUN + 2 }, (_, i) => tagRow(`tag-${i}`, 'u-marisol', `t-none-${i}`, { tagged_at: ago(30 - i * 0.01) }))
    const res = await cron({ action: 'follow' })
    expect(res.body).toEqual({ ok: true, rows: FOLLOW_ROWS_PER_RUN, lines: 0, tied: 0, failed: FOLLOW_ROWS_PER_RUN, entries: 0 })
    expect(threadReads()).toHaveLength(FOLLOW_ROWS_PER_RUN)
    expect(google.subs).toEqual([MARISOL])
    expect([rowOf(`tag-${FOLLOW_ROWS_PER_RUN}`), rowOf(`tag-${FOLLOW_ROWS_PER_RUN + 1}`)]).toEqual([
      expect.objectContaining({ last_error: null }),
      expect.objectContaining({ last_error: null }),
    ])
  })

  it('puts a person of later mail on each job whose conversation they write in, in one run', async () => {
    const LEE = 'Lee Tran <lee@ridgeway.example>'
    google.boxes[MARISOL]!.mails = [
      mail('g-lee-elm', 't-lee-elm', ago(1), { From: LEE, Subject: 'Elm install', 'Message-ID': '<lee-elm@ridgeway.example>' }, 'Elm is Tuesday.'),
      mail('g-lee-harbor', 't-lee-harbor', ago(1), { From: LEE, Subject: 'Harbor install', 'Message-ID': '<lee-harbor@ridgeway.example>' }, 'Harbor is Thursday.'),
    ]
    db.tables.email_tag_threads = [tagRow('tag-elm', 'u-marisol', 't-lee-elm', { tagged_at: ago(2) }), tagRow('tag-harbor', 'u-marisol', 't-lee-harbor', { tagged_at: ago(1), jobs_ledger_id: HARBOR })]
    expect((await cron({ action: 'follow' })).body).toEqual({ ok: true, rows: 2, lines: 2, tied: 0, failed: 0, entries: 0 })
    const lee = db.rows('contacts').find((c) => c.name === 'Lee Tran')!
    expect(db.rows('contact_jobs').filter((j) => j.contact_id === lee.id).map((j) => j.jobs_ledger_id)).toEqual([ELM, HARBOR])
  })

  it('passes by a row an untag marks after the run picked it, before its read or before anything lands', async () => {
    google.boxes[MARISOL]!.mails = ['a', 'b', 'c'].map((x) => mail(`g-${x}`, `t-${x}`, ago(1), { From: DALE, Subject: `Walk ${x}`, 'Message-ID': `<${x}@ridgeway.example>` }, 'See you there.'))
    db.tables.email_tag_threads = [tagRow('tag-a', 'u-marisol', 't-a', { tagged_at: ago(3) }), tagRow('tag-b', 'u-marisol', 't-b', { tagged_at: ago(2) }), tagRow('tag-c', 'u-marisol', 't-c', { tagged_at: ago(1) })]
    // Marisol presses Untag on B while the run reads A, and on C while the run reads C itself.
    google.onThreadRead = (id) => {
      if (id === 't-a') rowOf('tag-b')!.untagging_at = new Date().toISOString()
      if (id === 't-c') rowOf('tag-c')!.untagging_at = new Date().toISOString()
    }
    const res = await cron({ action: 'follow' })
    expect(res.body).toEqual({ ok: true, rows: 3, lines: 1, tied: 0, failed: 0, entries: 0 })
    expect(threadReads()).toEqual(['t-a', 't-c'])
    expect(lines().map((l) => l.gmail_id)).toEqual(['g-a'])
    for (const id of ['tag-b', 'tag-c']) expect(rowOf(id), id).toMatchObject({ last_read_at: null, last_error: null })
    expect(logged.filter((l) => l.includes('"event":"gmail_mine_follow"'))).toEqual([expect.stringContaining('"untagging":2')])
  })

  it('opens to the cron’s secret alone: a signed-in person and a wrong secret are refused, and the secret runs nothing else', async () => {
    db.tables.email_tag_threads = [tagRow('tag-elm', 'u-marisol', 't-elm')]
    expect(await post('marisol-jwt', { action: 'follow' })).toMatchObject({ status: 400, body: { ok: false, error: 'badRequest', words: MY_MAIL_REFUSAL_WORDS.badRequest } })
    expect(await cron({ action: 'follow' }, 'not-the-secret')).toMatchObject({ status: 401, body: { ok: false, error: 'signIn' } })
    expect(await cron({ action: 'follow' }, 'not-the-secret', 'marisol-jwt')).toMatchObject({ status: 400, body: { error: 'badRequest' } })
    expect(await cron({ action: 'list', view: 'all' })).toMatchObject({ status: 400, body: { error: 'badRequest' } })
    expect(google.subs).toEqual([])
    expect(writes()).toEqual([])
    expect(rowOf('tag-elm')).toMatchObject({ last_read_at: null, last_error: null })
  })
})

describe('gmail-mine: the old Gmail label comes out of every mailbox, once (v2.7035)', () => {
  const ROSA = 'rosa@clickplumbing.example'
  const OLIVE = 'olive@clickplumbing.example'
  const TAM = 'tam@clickplumbing.example'
  const FIELD = 'field@clickplumbing.example'
  const marker = () => {
    const row = db.rows('app_settings').find((r) => r.key === LABEL_CLEANUP_KEY)
    return row ? (JSON.parse(String(row.value_text)) as { boxes: Record<string, { outcome: string; tries: number; reason?: string }>; finished_at: string | null }) : null
  }
  const cleanupLog = () => logged.filter((l) => l.includes('"event":"gmail_mine_label_cleanup"')).map((l) => JSON.parse(l) as Row)
  const labelsOf = (address: string) => google.boxes[address]!.labels.map((l) => l.name)
  const withOldLabel = (address: string, mails: FakeMail[] = []) => {
    google.boxes[address] = { mails, labels: [{ id: 'INBOX', name: 'INBOX' }, { id: 'SENT', name: 'SENT' }, { id: 'Label_7', name: 'Personal' }, { id: 'Label_old', name: LABEL }] }
    for (const m of mails) m.labelIds.push('Label_old')
  }

  beforeEach(() => {
    // The clean-up has not run: no marker.
    db.tables.app_settings = db.rows('app_settings').filter((r) => r.key !== LABEL_CLEANUP_KEY)
    // A field-role login who has left, whose box the dev seat once tagged out of: no My email tab, and still covered.
    db.rows('users').push({ ...account, id: 'u-field', name: 'Field Fern', role: 'helper', email: FIELD, my_mail_on: false, archived_at: '2026-11-10T00:00:00.000Z' })
    withOldLabel(MARISOL, elmThread())
    withOldLabel(ROSA)
    withOldLabel(OLIVE)
    withOldLabel(FIELD)
    google.boxes[TAM] = { mails: [], labels: [{ id: 'INBOX', name: 'INBOX' }] }
  })

  it('deletes the label in every mailbox on the Workspace that has it, office team or not, and reads no mail to do it', async () => {
    expect((await cron({ action: 'follow' })).status).toBe(200)
    // Gone from every box, and off every mail that carried it; every other label is as it was.
    for (const address of [MARISOL, ROSA, OLIVE, FIELD]) expect(labelsOf(address)).toEqual(['INBOX', 'SENT', 'Personal'])
    expect(google.boxes[MARISOL]!.mails.some((m) => m.labelIds.includes('Label_old'))).toBe(false)
    expect(google.boxes[MARISOL]!.mails).toHaveLength(4)
    // One delete a box that had it, and nothing else that changes a mailbox.
    expect(gmailChanges().sort()).toEqual([FIELD, MARISOL, OLIVE, ROSA].map((a) => `${a} DELETE /labels/Label_old`))
    // Every login on the Workspace's own domain was looked in, the training account too; never the dev on another
    // domain, a sample, a twin or the walk tester.
    for (const address of [MARISOL, ROSA, OLIVE, TAM, FIELD]) expect(google.calls).toContain(`${address} GET /labels`)
    for (const off of ['robert@douglasmining.example', 'sample-estimator@samples.pipetooling.local', 'twin-1@twins.pipetooling.local', 'walk-tester@walk.pipetooling.local']) expect(google.subs).not.toContain(off)
    // The record: each box settled, and the clean-up finished.
    const kept = marker()!
    expect(Object.fromEntries(Object.entries(kept.boxes).map(([id, m]) => [id, m.outcome]))).toEqual({ 'u-marisol': 'deleted', 'u-rosa': 'deleted', 'u-off': 'deleted', 'u-field': 'deleted', 'u-trainee': 'none' })
    expect(kept.finished_at).toEqual(expect.any(String))
    // One line of counts, and never an address in any line.
    expect(cleanupLog()).toEqual([expect.objectContaining({ mailboxes: 5, checked: 5, deleted: 4, none: 1, failed: 0, left: 0, finished: true, reasons: [] })])
    for (const line of logged) for (const address of [MARISOL, ROSA, OLIVE, TAM, FIELD]) expect(line, line).not.toContain(address)
  })

  it('touches no saved conversation: the lines, the files and the tag rows stay', async () => {
    db.rows('app_settings').push({ key: LABEL_CLEANUP_KEY, value_text: JSON.stringify({ boxes: {}, finished_at: '2026-11-12T20:00:00.000Z' }) })
    db.tables.messages = [{ id: 'm-box-1', contact_id: 'c-dale', gmail_id: 'bx-dale-1', gmail_thread_id: 'bx-t-1', rfc_message_id: '<dale-1@ridgeway.example>', mailbox: 'bids', mail_user_id: null, bid_id: null, project_id: null, jobs_ledger_id: null, tied_by: null }]
    await post('marisol-jwt', { action: 'tag', threadId: 't-elm', job: { kind: 'pipeline', id: ELM } })
    const before = { lines: JSON.stringify(lines()), files: Object.keys(db.files).sort(), tags: JSON.stringify(db.rows('email_tag_threads').map((r) => ({ ...r, last_read_at: null }))) }
    db.tables.app_settings = db.rows('app_settings').filter((r) => r.key !== LABEL_CLEANUP_KEY)
    await cron({ action: 'follow' })
    expect(labelsOf(MARISOL)).not.toContain(LABEL)
    expect(JSON.stringify(lines())).toBe(before.lines)
    expect(Object.keys(db.files).sort()).toEqual(before.files)
    expect(JSON.stringify(db.rows('email_tag_threads').map((r) => ({ ...r, last_read_at: null })))).toBe(before.tags)
  })

  it('runs once: when every box is settled it looks in none again', async () => {
    await cron({ action: 'follow' })
    const done = JSON.stringify(marker())
    google.calls.length = 0
    google.subs.length = 0
    logged.length = 0
    // Someone makes a label of that name by hand afterwards: it is theirs, and the app leaves it.
    google.boxes[ROSA]!.labels.push({ id: 'Label_again', name: LABEL })
    await cron({ action: 'follow' })
    expect(gmailChanges()).toEqual([])
    expect(google.subs).not.toContain(FIELD)
    expect(labelsOf(ROSA)).toContain(LABEL)
    expect(JSON.stringify(marker())).toBe(done)
    expect(cleanupLog()).toEqual([])
  })

  it('looks in a run’s worth of boxes at a time, and finishes on a later run', async () => {
    const extra = Array.from({ length: LABEL_CLEANUP_PER_RUN + 2 }, (_, i) => `crew${i}@clickplumbing.example`)
    extra.forEach((address, i) => {
      db.rows('users').push({ ...account, id: `u-crew-${i}`, name: `Crew ${i}`, role: 'helper', email: address, my_mail_on: false })
      withOldLabel(address)
    })
    await cron({ action: 'follow' })
    expect(gmailChanges()).toHaveLength(LABEL_CLEANUP_PER_RUN - 1) // one of the ten had no label: the training account, or it is among the next run's
    expect(cleanupLog()[0]).toMatchObject({ mailboxes: 5 + extra.length, checked: LABEL_CLEANUP_PER_RUN, finished: false, left: extra.length + 5 - LABEL_CLEANUP_PER_RUN })
    expect(marker()!.finished_at).toBeNull()
    await cron({ action: 'follow' })
    expect(cleanupLog()[1]).toMatchObject({ checked: 5 + extra.length, deleted: 4 + extra.length, none: 1, left: 0, finished: true })
    for (const address of extra) expect(labelsOf(address)).not.toContain(LABEL)
  })

  it('asks a box Google will not open three times, then leaves it, with Google’s reason and never an address', async () => {
    google.refuse[ROSA] = { status: 400, body: { error: 'invalid_grant', error_description: `Invalid email or User ID ${ROSA}` } }
    google.labelDeleteRefused.add(OLIVE)
    for (let run = 1; run <= LABEL_CLEANUP_TRIES; run++) {
      await cron({ action: 'follow' })
      const kept = marker()!
      expect(kept.boxes['u-rosa']).toMatchObject({ outcome: 'failed', tries: run })
      expect(kept.boxes['u-off']).toMatchObject({ outcome: 'failed', tries: run })
      expect(kept.finished_at === null).toBe(run < LABEL_CLEANUP_TRIES)
    }
    // The other boxes were settled on the first run and never asked again; the two failures are counted, with why.
    expect(google.calls.filter((c) => c === `${MARISOL} DELETE /labels/Label_old`)).toHaveLength(1)
    const last = cleanupLog().slice(-1)[0]!
    expect(last).toMatchObject({ mailboxes: 5, deleted: 2, none: 1, failed: 2, left: 0, finished: true })
    expect(String(marker()!.boxes['u-off']!.reason)).toContain('Insufficient Permission')
    expect(JSON.stringify(marker())).not.toContain('@')
    for (const line of logged.filter((l) => l.includes('label_cleanup'))) expect(line, line).not.toContain('@')
    // Left as they were: the clean-up could not reach them.
    expect(labelsOf(OLIVE)).toContain(LABEL)
  })

  it('never stops the follow: a clean-up that cannot read its place is logged, and the run goes on', async () => {
    db.refuse['admin select app_settings'] = 'the settings could not be read'
    const res = await cron({ action: 'follow' })
    expect(res).toMatchObject({ status: 200, body: { ok: true } })
    expect(logged.some((l) => l.includes('"event":"gmail_mine_label_cleanup_missed"'))).toBe(true)
    expect(gmailChanges()).toEqual([])
  })
})

describe('gmail-mine: a tag onto a job through the dev seat names the dev, never the person', () => {
  const seatTag = { action: 'tag', threadId: 't-elm', job: { kind: 'pipeline', id: ELM }, as: MARISOL }
  const ownTag = { action: 'tag', threadId: 't-elm', job: { kind: 'pipeline', id: ELM } }
  const SEAT_WORDS = "Robert saved this conversation from Marisol Vega's mail, through the dev seat. Later mail in it lands here by itself."
  const OWN_WORDS = 'Marisol Vega saved this conversation from their mail. Later mail in it lands here by itself.'
  const events = () => lines().filter((l) => l.channel === 'event')
  const tagRows = () => db.rows('email_tag_threads')
  const boxLine = () => lines().find((l) => l.id === 'm-box-1')

  beforeEach(() => {
    google.boxes[MARISOL]!.mails = elmThread()
    db.tables.messages = [{ id: 'm-box-1', contact_id: 'c-dale', gmail_id: 'bx-dale-1', gmail_thread_id: 'bx-t-1', rfc_message_id: '<dale-1@ridgeway.example>', mailbox: 'bids', mail_user_id: null, bid_id: null, project_id: null, jobs_ledger_id: null, tied_by: null }]
  })

  it('keeps the box as the person’s and stamps the dev as the tagger, on the row, the tie and the grey line', async () => {
    const res = await seat(seatTag)
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ ok: true, lines: 2, tied: 1 })
    // The row: whose box, and who tagged. The lines still come from Marisol's mail.
    expect(tagRows()).toEqual([expect.objectContaining({ user_id: 'u-marisol', gmail_thread_id: 't-elm', jobs_ledger_id: ELM, tagged_by: 'u-dev', placed_by_app: false })])
    expect(lines().filter((l) => l.mailbox === 'mine').map((l) => l.mail_user_id)).toEqual(['u-marisol', 'u-marisol'])
    // The box's line is tied as the dev, whose press it was.
    expect(boxLine()).toMatchObject({ jobs_ledger_id: ELM, tied_by: 'u-dev' })
    // The thread says who really tagged, and how.
    expect(events().map((e) => e.body)).toEqual([SEAT_WORDS])
    expect(logged.filter((l) => l.includes('"event":"gmail_mine_tag"') && l.includes('"dev":"u-dev"'))).toHaveLength(1)
  })

  it('writes nothing and names nobody on the seat’s plan', async () => {
    const res = await seat({ ...seatTag, plan: true })
    expect(res.body).toMatchObject({ ok: true, plan: true })
    expect(tagRows()).toEqual([])
    expect(events()).toEqual([])
  })

  it('lets the person untag what the seat tagged: the line the seat tied comes off the job with the rest', async () => {
    await seat(seatTag)
    expect(tagRows()[0]).toMatchObject({ tied_line_ids: ['m-box-1'] })
    const res = await post('marisol-jwt', { action: 'untag', threadId: 't-elm' })
    expect(res.status).toBe(200)
    expect(boxLine()).toMatchObject({ jobs_ledger_id: null })
    expect(tagRows()).toEqual([])
    expect(events()).toEqual([])
  })

  it('keeps the first tagger on a second tag onto the same job, whoever makes it, on the row and on the line', async () => {
    await seat(seatTag)
    await post('marisol-jwt', ownTag)
    expect(tagRows()).toEqual([expect.objectContaining({ tagged_by: 'u-dev' })])
    expect(events().map((e) => e.body)).toEqual([SEAT_WORDS])
    await post('marisol-jwt', { action: 'untag', threadId: 't-elm' })
    // The other way round: the person pressed it first, and the seat's second tag changes neither.
    await post('marisol-jwt', ownTag)
    await seat(seatTag)
    expect(tagRows()).toEqual([expect.objectContaining({ tagged_by: 'u-marisol' })])
    expect(events().map((e) => e.body)).toEqual([OWN_WORDS])
  })

  it('names whoever moves the conversation onto another job: the person after the seat, the seat after the person', async () => {
    await seat(seatTag)
    await post('marisol-jwt', { ...ownTag, job: { kind: 'pipeline', id: HARBOR } })
    expect(tagRows()).toEqual([expect.objectContaining({ jobs_ledger_id: HARBOR, tagged_by: 'u-marisol' })])
    expect(events()).toEqual([expect.objectContaining({ jobs_ledger_id: HARBOR, body: OWN_WORDS })])
    // The line the seat tied moved with her tag, and is hers now.
    expect(boxLine()).toMatchObject({ jobs_ledger_id: HARBOR, tied_by: 'u-marisol' })
    await seat(seatTag)
    expect(tagRows()).toEqual([expect.objectContaining({ jobs_ledger_id: ELM, tagged_by: 'u-dev' })])
    expect(events()).toEqual([expect.objectContaining({ jobs_ledger_id: ELM, body: SEAT_WORDS })])
    expect(boxLine()).toMatchObject({ jobs_ledger_id: ELM, tied_by: 'u-dev' })
  })

  it('ties what the follow brings later as the dev who tagged, so the untag still takes it off', async () => {
    // The seat tags before bids@ has Dale's mail; the box takes its copy afterwards, on no job.
    db.tables.messages = []
    await seat(seatTag)
    db.rows('messages').push({ id: 'm-box-late', contact_id: 'c-dale', gmail_id: 'bx-late', gmail_thread_id: 'bx-t-9', rfc_message_id: '<late-1@ridgeway.example>', mailbox: 'bids', mail_user_id: null, bid_id: null, project_id: null, jobs_ledger_id: null, tied_by: null })
    google.boxes[MARISOL]!.mails.push(mail('g-late', 't-elm', '2026-11-02T10:00:00.000Z', { From: DALE, Cc: 'bids@clickplumbing.example', Subject: 'Re: 4 Elm Ct water heater', 'Message-ID': '<late-1@ridgeway.example>' }, 'One more thing.'))
    expect((await cron({ action: 'follow' })).status).toBe(200)
    expect(lines().find((l) => l.id === 'm-box-late')).toMatchObject({ jobs_ledger_id: ELM, tied_by: 'u-dev' })
    await post('marisol-jwt', { action: 'untag', threadId: 't-elm' })
    expect(lines().find((l) => l.id === 'm-box-late')).toMatchObject({ jobs_ledger_id: null })
  })

  it('reads a person’s own press as before: the row and the line name the person', async () => {
    await post('marisol-jwt', ownTag)
    expect(tagRows()).toEqual([expect.objectContaining({ user_id: 'u-marisol', tagged_by: 'u-marisol' })])
    expect(boxLine()).toMatchObject({ tied_by: 'u-marisol' })
    expect(events().map((e) => e.body)).toEqual([OWN_WORDS])
  })
})

describe('gmail-mine: the dev seat untags a conversation the seat tagged, and no other', () => {
  const PERSON = '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'
  const seatTag = { action: 'tag', threadId: 't-elm', job: { kind: 'pipeline', id: ELM }, as: MARISOL }
  const seatUntag = { action: 'untag', threadId: 't-elm', as: MARISOL }
  const events = () => lines().filter((l) => l.channel === 'event')
  const tagRows = () => db.rows('email_tag_threads')
  const boxLine = () => lines().find((l) => l.id === 'm-box-1')
  const mine = () => lines().filter((l) => l.mail_user_id === 'u-marisol')
  const labelOf = () => google.boxes[MARISOL]!.labels.find((l) => l.name === LABEL)?.id
  const labelled = () => google.boxes[MARISOL]!.mails.filter((m) => m.labelIds.includes(labelOf() ?? '-')).map((m) => m.id)
  const ana = () => db.rows('contacts').find((c) => c.name === 'Ana Ruiz')
  /** The seat's own record of its tag, as dev-mcp logs an ok apply_mail_tag: the dev, the box, the conversation and the job. */
  const logSeatTag = (job: string = ELM) =>
    db.rows('dev_mcp_calls').push({ id: `call-${db.rows('dev_mcp_calls').length + 1}`, verb: 'apply_mail_tag', status: 'ok', user_id: 'u-dev', created_at: new Date().toISOString(), args: { tag: { account: 'Marisol@ClickPlumbing.example', thread_id: 't-elm', job: { jobs_ledger_id: job } }, plan_hash: 'h' } })
  const tagThroughSeat = async () => {
    expect((await seat(seatTag)).status).toBe(200)
    logSeatTag()
  }

  beforeEach(() => {
    google.boxes[MARISOL]!.mails = elmThread()
    db.tables.messages = [{ id: 'm-box-1', contact_id: 'c-dale', gmail_id: 'bx-dale-1', gmail_thread_id: 'bx-t-1', rfc_message_id: '<dale-1@ridgeway.example>', mailbox: 'bids', mail_user_id: null, bid_id: null, project_id: null, jobs_ledger_id: null, tied_by: null }]
    db.tables.dev_mcp_calls = []
    db.tables.contact_owed = []
    db.tables.message_promises = []
    db.tables.message_highlights = []
    db.tables.people = [{ id: PERSON, name: 'ZZ Test Person' }]
    db.tables.person_file_entries = []
  })

  it('plans the untag and writes nothing: what goes, what comes off the job, the files, the label, and what would be left', async () => {
    await tagThroughSeat()
    const before = writes().length
    const res = await seat({ ...seatUntag, plan: true })
    expect(res.status).toBe(200)
    expect(writes()).toHaveLength(before)
    expect(tagRows()[0]).toMatchObject({ untagging_at: null })
    const [out, in2] = mine()
    expect(res.body).toEqual({
      ok: true,
      plan: true,
      threadId: 't-elm',
      account: MARISOL,
      jobKey: `pipeline:${ELM}`,
      taggedAt: tagRows()[0]!.tagged_at,
      remove: [out!.id, in2!.id].sort(),
      held: [],
      untie: ['m-box-1'],
      files: 1,
      keptForMatter: 0,
      greyLine: true,
      // Dale and Ana were put on 4 Elm Ct's people by the tag, and Ana was made by it: none would keep a line there.
      sweep: { ties: db.rows('contact_jobs').filter((j) => j.jobs_ledger_id === ELM).map((j) => String(j.id)).sort(), tiesLeft: 0, contacts: [String(ana()!.id)], contactsLeftEmpty: 0 },
    })
    expect((res.body.sweep as { ties: string[] }).ties).toHaveLength(2)
    // The log carries counts and ids of ours, never a subject or an address.
    expect(logged.filter((l) => l.includes('"event":"gmail_mine_untag_plan"'))).toHaveLength(1)
    for (const line of logged) for (const secret of ['water heater', 'ridgeway.example', MARISOL]) expect(line, line).not.toContain(secret)
  })

  it('takes off what the seat tagged: the lines, files and raw copies, the tie, the grey line, the row and the label', async () => {
    await tagThroughSeat()
    const res = await seat(seatUntag)
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ ok: true, removed: 2, keptForMatter: false, held: 0, untied: 1, swept: { ties: 2, tiesLeft: 0, contacts: 1, contactsLeftEmpty: 0 } })
    expect(mine()).toEqual([])
    expect(db.rows('message_attachments')).toEqual([])
    expect(Object.keys(db.files).filter((k) => k.startsWith('message-attachments/mine/'))).toEqual([])
    expect(boxLine()).toMatchObject({ jobs_ledger_id: null })
    expect(events()).toEqual([])
    expect(tagRows()).toEqual([])
    expect(labelled()).toEqual([])
    // Nothing still shows who was written to: nobody is left on the job's people, and the sender nobody knew is gone.
    expect(db.rows('contact_jobs').filter((j) => j.jobs_ledger_id === ELM)).toEqual([])
    expect(ana()).toBeUndefined()
    expect(db.rows('contact_channels').some((c) => c.value === 'ana@ridgeway.example')).toBe(false)
    // Dale was known before, and his star on 19 Harbor Ln is not the tag's.
    expect(db.rows('contacts').some((c) => c.id === 'c-dale')).toBe(true)
    expect(db.rows('contact_jobs')).toEqual([expect.objectContaining({ contact_id: 'c-dale', jobs_ledger_id: HARBOR, is_default: true })])
  })

  it('leaves it off: the follow lands nothing back, the app’s Sent read passes it by, and it may go onto an HR file after', async () => {
    await tagThroughSeat()
    await seat(seatUntag)
    expect(db.rows('email_tag_threads_off')).toEqual([expect.objectContaining({ user_id: 'u-marisol', gmail_thread_id: 't-elm' })])
    google.boxes[MARISOL]!.mails.push(mail('g-late', 't-elm', '2026-11-02T10:00:00.000Z', { From: DALE, Subject: 'Re: 4 Elm Ct water heater', 'Message-ID': '<late-1@ridgeway.example>' }, 'One more thing.'))
    expect((await cron({ action: 'follow' })).status).toBe(200)
    expect(mine()).toEqual([])
    expect(tagRows()).toEqual([])
    // One target a conversation: with the job tag gone, the seat's person tag is taken.
    const onFile = await seat({ action: 'tag', threadId: 't-elm', person: { personId: PERSON }, as: MARISOL })
    expect(onFile.body).toMatchObject({ ok: true, personId: PERSON })
    expect(tagRows()).toEqual([expect.objectContaining({ person_id: PERSON, jobs_ledger_id: null })])
    expect(mine()).toEqual([])
  })

  it('refuses a tag the seat did not make: a person’s own press, one the person moved since, and no tag at all', async () => {
    // Marisol pressed it herself: nothing in the seat's log.
    await post('marisol-jwt', { action: 'tag', threadId: 't-elm', job: { kind: 'pipeline', id: ELM } })
    const before = writes().length
    for (const body of [seatUntag, { ...seatUntag, plan: true }]) {
      const own = await seat(body)
      expect(own.status).toBe(400)
      expect(String(own.body.words)).toContain('only a tag the dev seat made')
    }
    expect(writes()).toHaveLength(before)
    expect(mine()).toHaveLength(2)
    await post('marisol-jwt', { action: 'untag', threadId: 't-elm' })
    // The seat tagged it onto 4 Elm Ct, then Marisol moved it to 19 Harbor Ln: the tag is hers now.
    await tagThroughSeat()
    await post('marisol-jwt', { action: 'tag', threadId: 't-elm', job: { kind: 'pipeline', id: HARBOR } })
    const moved = await seat(seatUntag)
    expect(moved.status).toBe(400)
    expect(tagRows()).toEqual([expect.objectContaining({ jobs_ledger_id: HARBOR, untagging_at: null })])
    await post('marisol-jwt', { action: 'untag', threadId: 't-elm' })
    // Not tagged at all, though the log remembers an old tag.
    const none = await seat(seatUntag)
    expect(none.status).toBe(404)
    expect(String(none.body.words)).toContain('not tagged')
  })

  it('keeps the seat’s door to the seat: a person’s press with a plan or another login, and a caller who is no dev', async () => {
    await tagThroughSeat()
    const plan = await post('marisol-jwt', { action: 'untag', threadId: 't-elm', plan: true })
    expect(plan.status).toBe(400)
    expect(String(plan.body.words)).toContain('dev seat')
    const noHeader = await post('dev-jwt', seatUntag)
    expect(noHeader.status).toBe(400)
    const notDev = await seat(seatUntag, 'marisol-jwt')
    expect(notDev.status).toBe(400)
    db.rows('users').find((u) => u.id === 'u-dev')!.read_only = true
    expect((await seat(seatUntag)).status).not.toBe(200)
    expect(mine()).toHaveLength(2)
    expect(tagRows()).toEqual([expect.objectContaining({ untagging_at: null })])
  })

  it('unties what the seat tied on a row tagged before the dev was stamped, where the row still names the person', async () => {
    await tagThroughSeat()
    // As every seat tag was kept before v2.7020: the row names the box's person, the tie is stamped the dev.
    tagRows()[0]!.tagged_by = 'u-marisol'
    expect(boxLine()).toMatchObject({ jobs_ledger_id: ELM, tied_by: 'u-dev' })
    const plan = await seat({ ...seatUntag, plan: true })
    expect(plan.body).toMatchObject({ untie: ['m-box-1'] })
    await seat(seatUntag)
    expect(boxLine()).toMatchObject({ jobs_ledger_id: null })
  })

  it('holds a line the office keeps something on, says why in the plan, and leaves that person on the job', async () => {
    await tagThroughSeat()
    const [out, in2] = mine()
    db.rows('message_promises').push({ id: 'p-1', message_id: out!.id })
    db.rows('contact_owed').push({ id: 'o-1', done_note_message_id: in2!.id })
    const plan = await seat({ ...seatUntag, plan: true })
    expect(plan.body).toMatchObject({
      remove: [],
      held: [
        { id: out!.id, why: 'promise' },
        { id: in2!.id, why: 'owed' },
      ].sort((a, b) => String(a.id).localeCompare(String(b.id))),
      // Both keep a line on the job, so neither tie goes and Ana stays.
      sweep: { ties: [], tiesLeft: 0, contacts: [], contactsLeftEmpty: 0 },
    })
    const res = await seat(seatUntag)
    expect(res.body).toMatchObject({ removed: 0, held: 2, untied: 1, swept: { ties: 0, tiesLeft: 0, contacts: 0, contactsLeftEmpty: 0 } })
    expect(mine()).toHaveLength(2)
    expect(ana()).toBeDefined()
    expect(db.rows('contact_jobs').filter((j) => j.jobs_ledger_id === ELM)).toHaveLength(2)
    expect(tagRows()).toEqual([])
  })

  it('takes the lines off for a teammate who has left since, and leaves a person’s own untag as it was', async () => {
    await tagThroughSeat()
    db.rows('users').find((u) => u.id === 'u-marisol')!.archived_at = '2026-11-10T00:00:00.000Z'
    expect((await seat(seatUntag)).body).toMatchObject({ ok: true, removed: 2 })
    // A person's own untag clears no tie and no contact, and leaves no tombstone: unchanged.
    db.rows('users').find((u) => u.id === 'u-marisol')!.archived_at = null
    await post('marisol-jwt', { action: 'tag', threadId: 't-elm', job: { kind: 'pipeline', id: ELM } })
    const own = await post('marisol-jwt', { action: 'untag', threadId: 't-elm' })
    expect(own.body).toEqual({ ok: true, removed: 2, keptForMatter: false, held: 0 })
    expect(db.rows('contact_jobs').filter((j) => j.jobs_ledger_id === ELM)).toHaveLength(2)
    expect(ana()).toBeDefined()
    // Her tag by hand lifted the tombstone the seat's untag left, and her own untag leaves none.
    expect(db.rows('email_tag_threads_off')).toEqual([])
  })
})

describe('gmail-mine: the owner is told, in the app only, when the dev seat saves their mail (v2.7068)', () => {
  const PERSON = '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'
  const DEV = 'robert@douglasmining.example'
  const BODY = 'They did it for you, through the dev seat. The mail is on the job in Messages, where the office reads it. Nothing changed in your Gmail.'
  const save = (threadId: string, job: string, as: string = MARISOL) => seat({ action: 'tag', threadId, job: { kind: 'pipeline', id: job }, as })
  const notices = () => db.rows('notification_history')
  /** A second conversation in the same box, with Dale, to save onto another job. */
  const harborThread = (): FakeMail[] => [mail('g-harbor-1', 't-harbor', '2026-11-02T09:00:00.000Z', { From: DALE, Subject: '19 Harbor Ln rough-in', 'Message-ID': '<harbor-1@ridgeway.example>' }, 'Rough-in is Thursday.')]

  beforeEach(() => {
    google.boxes[MARISOL]!.mails = [...elmThread(), ...harborThread()]
    db.tables.messages = []
    db.tables.notification_history = []
    db.tables.people = [{ id: PERSON, name: 'ZZ Test Person' }]
    db.tables.person_file_entries = []
  })

  it('writes one notice of the owner’s own: who saved it and onto which job, and sends nothing', async () => {
    expect((await save('t-elm', ELM)).status).toBe(200)
    expect(notices()).toEqual([
      expect.objectContaining({ recipient_user_id: 'u-marisol', template_type: 'mail_saved_for_you', channel: 'app', title: 'Robert saved a conversation from your mail to JP1077 4 Elm Ct.', body_preview: BODY }),
    ])
    // In the app only: no mail was sent as anyone, and nothing in the mailbox changed.
    expect(google.sent).toEqual([])
    expect(gmailChanges()).toEqual([])
    // Counts and ids in the log, never an address or a subject.
    const told = logged.filter((l) => l.includes('"event":"gmail_mine_owner_told"'))
    expect(told).toEqual([JSON.stringify({ event: 'gmail_mine_owner_told', user: 'u-marisol', dev: 'u-dev', batch: false, conversations: 1, jobs: 1 })])
  })

  it('says a batch as one notice: a second save soon after rewrites the line with the count, and adds no second one', async () => {
    await save('t-elm', ELM)
    await save('t-harbor', HARBOR)
    expect(notices()).toHaveLength(1)
    expect(notices()[0]).toMatchObject({ title: 'Robert saved 2 conversations from your mail to 2 jobs.', channel: 'app' })
    // Onto the same job, the batch still names the job.
    db.tables.notification_history = []
    db.tables.email_tag_threads = []
    await save('t-elm', ELM)
    await save('t-harbor', ELM)
    expect(notices().map((n) => n.title)).toEqual(['Robert saved 2 conversations from your mail to JP1077 4 Elm Ct.'])
  })

  it('starts a new notice once the batch is over', async () => {
    await save('t-elm', ELM)
    // The first notice was written two hours ago, and so was its save.
    const longAgo = new Date(Date.now() - 2 * 3_600_000).toISOString()
    notices()[0]!.sent_at = longAgo
    db.rows('email_tag_threads')[0]!.tagged_at = longAgo
    await save('t-harbor', HARBOR)
    expect(notices().map((n) => n.title)).toEqual(['Robert saved a conversation from your mail to JP1077 4 Elm Ct.', 'Robert saved a conversation from your mail to JP1081 19 Harbor Ln.'])
  })

  it('tells nobody for a person’s own press, the seat’s plan, a save onto an HR file, or the developer’s own box', async () => {
    await post('marisol-jwt', { action: 'tag', threadId: 't-elm', job: { kind: 'pipeline', id: ELM } })
    await seat({ action: 'tag', threadId: 't-harbor', job: { kind: 'pipeline', id: HARBOR }, as: MARISOL, plan: true })
    await seat({ action: 'tag', threadId: 't-harbor', person: { personId: PERSON }, as: MARISOL })
    google.boxes[DEV] = { mails: [mail('g-own-1', 't-own', '2026-11-02T09:00:00.000Z', { From: DALE, To: DEV, Subject: 'A note', 'Message-ID': '<own-1@ridgeway.example>' }, 'A note.')], labels: [{ id: 'INBOX', name: 'INBOX' }] }
    expect((await save('t-own', ELM, DEV)).status).toBe(200)
    expect(notices()).toEqual([])
  })

  it('never fails the save when the notice will not write, and logs that the owner was not told', async () => {
    db.refuse['admin insert notification_history'] = 'new row violates check constraint "notification_history_channel_check"'
    const res = await save('t-elm', ELM)
    expect(res).toMatchObject({ status: 200, body: { ok: true, lines: 3 } })
    expect(notices()).toEqual([])
    expect(logged.some((l) => l.includes('"event":"gmail_mine_owner_not_told"') && l.includes('"dev":"u-dev"'))).toBe(true)
  })
})

describe('gmail-mine: a conversation onto a person’s HR file (punch list #289)', () => {
  const PERSON = '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'
  const ask = (over: Row = {}): Row => ({ action: 'tag', threadId: 't-elm', person: { personId: PERSON }, as: MARISOL, ...over })
  const entries = () => db.rows('person_file_entries')
  const tagRows = () => db.rows('email_tag_threads')

  beforeEach(() => {
    google.boxes[MARISOL]!.mails = elmThread()
    db.tables.people = [{ id: PERSON, name: 'ZZ Test Person' }]
    db.tables.person_file_entries = []
  })

  it('plans one dated entry per mail and writes nothing, the draft skipped', async () => {
    const res = await seat(ask({ plan: true }))
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ ok: true, plan: true, threadId: 't-elm', account: MARISOL, person: { id: PERSON, name: 'ZZ Test Person' }, following: false, stop: false, counts: { entries: 3, already: 0, skipped: 1 } })
    const mails = res.body.mails as Array<Record<string, unknown>>
    expect(mails.map((m) => [m.gmailId, m.kind, m.entryDate ?? m.why])).toEqual([
      ['g-dale-1', 'entry', '2026-10-30'],
      ['g-marisol-1', 'entry', '2026-10-31'],
      ['g-ana-1', 'entry', '2026-11-01'],
      ['g-draft-elm', 'skip', 'a draft'],
    ])
    expect(mails[2]!.files).toBe(1)
    expect(writes()).toEqual([])
    expect(entries()).toEqual([])
  })

  it('writes the entries as the dev with their Gmail ids, keeps the row with the person, puts no label on and no line in Messages, and adds nothing on a second tag', async () => {
    const res = await seat(ask())
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ ok: true, personId: PERSON, entries: 3, already: 0, skipped: 1, stopped: false })
    expect(entries().map((e) => [e.gmail_message_id, e.entry_date, e.source, e.created_by, e.author_label, e.gmail_thread_id])).toEqual([
      ['g-dale-1', '2026-10-30', 'conversation', 'u-dev', 'Robert', 't-elm'],
      ['g-marisol-1', '2026-10-31', 'conversation', 'u-dev', 'Robert', 't-elm'],
      ['g-ana-1', '2026-11-01', 'conversation', 'u-dev', 'Robert', 't-elm'],
    ])
    const ana = String(entries()[2]!.content)
    expect(ana.startsWith('From: Ana Ruiz <ana@ridgeway.example>\nTo: marisol@clickplumbing.example\nCc: Dale Okafor <dale@ridgeway.example>\nSubject: Re: 4 Elm Ct water heater\nSent: 2026-11-01 02:15 AM Central\nFiles: elm-ct-spec-sheet.pdf (2 KB)\n\nHere is the spec sheet for the 50.')).toBe(true)
    expect(ana).not.toContain('logo.png')
    expect(tagRows()).toHaveLength(1)
    expect(tagRows()[0]).toMatchObject({ user_id: 'u-marisol', gmail_thread_id: 't-elm', person_id: PERSON, bid_id: null, project_id: null, jobs_ledger_id: null, tagged_by: 'u-dev', last_mail_at: '2026-11-01T08:15:00.000Z', last_read_at: null, untagging_at: null })
    expect(lines()).toEqual([])
    // Reads alone at Google: no label made or put on (the box's labels are listed for the ones the person leaves out).
    expect(google.calls.filter((c) => / (POST|PATCH|PUT|DELETE) /.test(c))).toEqual([])
    expect(logged.join('\n')).not.toContain('spec sheet')
    // The same conversation again: every mail is on the file already.
    const again = await seat(ask())
    expect(again.body).toEqual({ ok: true, personId: PERSON, entries: 0, already: 3, skipped: 1, stopped: false })
    expect(entries()).toHaveLength(3)
    expect((await seat(ask({ plan: true }))).body).toMatchObject({ following: true, counts: { entries: 0, already: 3, skipped: 1 } })
  })

  it('brings a later mail as an entry through the follow, as the dev who tagged, then a stop lifts the follow and keeps every entry', async () => {
    await seat(ask())
    google.boxes[MARISOL]!.mails.push(mail('g-dale-2', 't-elm', '2026-11-02T16:00:00.000Z', { From: DALE, Subject: 'Re: 4 Elm Ct water heater', 'Message-ID': '<dale-2@ridgeway.example>' }, 'Go with the 50 then.'))
    const res = await cron({ action: 'follow' })
    expect(res.body).toEqual({ ok: true, rows: 1, lines: 0, tied: 0, failed: 0, entries: 1 })
    expect(entries().map((e) => e.gmail_message_id)).toEqual(['g-dale-1', 'g-marisol-1', 'g-ana-1', 'g-dale-2'])
    expect(entries()[3]).toMatchObject({ entry_date: '2026-11-02', created_by: 'u-dev', author_label: 'Robert', person_id: PERSON })
    expect(tagRows()[0]).toMatchObject({ last_mail_at: '2026-11-02T16:00:00.000Z', last_error: null })
    expect(tagRows()[0]!.last_read_at).toBeTruthy()
    // Nothing new: the follow reads and writes no entry.
    expect((await cron({ action: 'follow' })).body).toEqual({ ok: true, rows: 1, lines: 0, tied: 0, failed: 0, entries: 0 })
    // Stop: the plan names the follow and the entries, the apply takes the row and leaves the entries.
    const plan = await seat(ask({ stop: true, plan: true }))
    expect(plan.body).toMatchObject({ ok: true, plan: true, stop: true, following: true, counts: { entries: 0, already: 4, skipped: 0 }, mails: [] })
    const stopped = await seat(ask({ stop: true }))
    expect(stopped.body).toEqual({ ok: true, personId: PERSON, entries: 0, already: 4, skipped: 0, stopped: true })
    expect(tagRows()).toEqual([])
    expect(entries()).toHaveLength(4)
    expect((await cron({ action: 'follow' })).body).toEqual({ ok: true, rows: 0, lines: 0, tied: 0, failed: 0, entries: 0 })
    // A stop with nothing to lift says so and is still ok.
    expect((await seat(ask({ stop: true, plan: true }))).body).toMatchObject({ following: false, counts: { already: 4 } })
  })

  it('reads an archived login’s box for a person, and refuses it for a job', async () => {
    db.rows('users').find((u) => u.id === 'u-marisol')!.archived_at = '2026-10-15T00:00:00.000Z'
    expect((await seat(ask())).body).toMatchObject({ ok: true, entries: 3 })
    const job = await seat({ action: 'tag', threadId: 't-elm', job: { kind: 'pipeline', id: ELM }, as: MARISOL })
    expect(job.status).toBe(404)
    expect(String(job.body.words)).toContain('No current login')
  })

  it('holds a conversation to one target a box, and keeps the person target to the seat', async () => {
    // A person's own press never carries a person.
    const own = await post('marisol-jwt', { action: 'tag', threadId: 't-elm', person: { personId: PERSON }, as: MARISOL })
    expect(own.status).toBe(400)
    expect(String(own.body.words)).toContain('dev seat')
    expect(entries()).toEqual([])
    // On a job already: the person tag is refused in words.
    await post('marisol-jwt', { action: 'tag', threadId: 't-elm', job: { kind: 'pipeline', id: ELM } })
    const onJob = await seat(ask({ plan: true }))
    expect(onJob.status).toBe(400)
    expect(String(onJob.body.words)).toContain('tagged onto a job')
    await post('marisol-jwt', { action: 'untag', threadId: 't-elm' })
    // On a file: the person's own job tag and untag are refused, and so is another person.
    await seat(ask())
    const tagOnFile = await post('marisol-jwt', { action: 'tag', threadId: 't-elm', job: { kind: 'pipeline', id: ELM } })
    expect(tagOnFile.status).toBe(400)
    expect(String(tagOnFile.body.words)).toContain('HR file')
    const untagOnFile = await post('marisol-jwt', { action: 'untag', threadId: 't-elm' })
    expect(untagOnFile.status).toBe(400)
    expect(tagRows()).toHaveLength(1)
    db.rows('people').push({ id: '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4e', name: 'ZZ Other Person' })
    const other = await seat(ask({ person: { personId: '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4e' } }))
    expect(other.status).toBe(400)
    expect(String(other.body.words)).toContain('another person')
    // No such person, and a caller who is not a dev.
    expect((await seat(ask({ person: { personId: '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4f' } }))).status).toBe(404)
    expect((await seat(ask(), 'marisol-jwt')).status).toBe(400)
  })
})

describe('gmail-mine: the Sent side with no press (punch list #263 PR B)', () => {
  const marisol = () => db.rows('users').find((u) => u.id === 'u-marisol')!
  const sentMail = (id: string, threadId: string, at: string, to: string, subject: string, text: string): FakeMail =>
    mail(id, threadId, at, { From: `Marisol Vega <${MARISOL}>`, To: to, Subject: subject, 'Message-ID': `<${id}@clickplumbing.example>` }, text, { labelIds: ['SENT'] })
  const placedLines = () => lines().filter((l) => l.placed_by_app === true)
  const tombstones = () => db.rows('email_tag_threads_off')
  const events = () => lines().filter((l) => l.channel === 'event')
  const sentQueries = () => google.queries.filter((q) => q.startsWith('in:sent'))

  beforeEach(() => {
    google.boxes[MARISOL]!.mails = []
    logged.length = 0
  })

  it('sets each person’s cursor to now on the first run and reads nothing: no backfill', async () => {
    google.boxes[MARISOL]!.mails = [sentMail('g-old', 't-old', '2026-11-02T10:00:00.000Z', DALE, 'Thursday', 'Old mail, before the cursor.')]
    const res = await cron({ action: 'follow' })
    expect(res.status).toBe(200)
    for (const id of ['u-marisol', 'u-rosa', 'u-dev']) {
      const u = db.rows('users').find((x) => x.id === id)!
      expect(Date.now() - Date.parse(String(u.my_mail_sent_read_at)), id).toBeLessThan(60_000)
    }
    // Off, in training, a sample, a twin, the tester and a sub: no cursor.
    for (const id of ['u-off', 'u-trainee', 'u-sample', 'u-twin', 'u-tester', 'u-sub']) expect(db.rows('users').find((x) => x.id === id)!.my_mail_sent_read_at, id).toBeUndefined()
    expect(sentQueries()).toEqual([])
    expect(placedLines()).toEqual([])
    expect(logged.find((l) => l.includes('"event":"gmail_mine_follow"'))).toContain('"cursorsSet":3')
  })

  it('lands a mail sent to a person on one open job on that job as ours, marked as the app’s, with the grey line and no label, and moves the cursor', async () => {
    marisol().my_mail_sent_read_at = '2026-11-01T00:00:00.000Z'
    google.boxes[MARISOL]!.mails = [
      // Dale's starred job is JP1081; the treasurer's domain is Cedar Bend HOA's, with one open Pipeline job.
      sentMail('g-sent-dale', 't-sent-dale', '2026-11-02T10:00:00.000Z', DALE, 'Thursday walk', 'See you Thursday at 9.'),
      sentMail('g-sent-board', 't-sent-board', '2026-11-02T11:00:00.000Z', 'Cedar Bend Treasurer <treasurer@cedarbend.example>', 'Monday', 'The crew is on for Monday.'),
    ]
    const res = await cron({ action: 'follow' })
    expect(res.status).toBe(200)
    // The search: the person's Sent since the cursor, never the tag's label, never a label they leave out.
    expect(sentQueries()).toEqual([`in:sent after:${Math.floor(Date.parse('2026-11-01T00:00:00.000Z') / 1000)} -in:drafts -in:spam -in:trash -in:chats -label:"Personal"`])
    const dale = lines().find((l) => l.gmail_id === 'g-sent-dale')!
    expect(dale).toMatchObject({ direction: 'out', mailbox: 'mine', mail_user_id: 'u-marisol', who_user_id: 'u-marisol', jobs_ledger_id: HARBOR, placed_by_app: true, contact_id: 'c-dale' })
    const board = lines().find((l) => l.gmail_id === 'g-sent-board')!
    expect(board).toMatchObject({ direction: 'out', mailbox: 'mine', mail_user_id: 'u-marisol', jobs_ledger_id: MILL, placed_by_app: true })
    // The rows are the app's, so the thread line says so and an untag leaves the tombstone.
    const rows = db.rows('email_tag_threads').filter((r) => r.user_id === 'u-marisol')
    expect(rows.map((r) => [r.gmail_thread_id, r.placed_by_app, r.jobs_ledger_id, r.tagged_by]).sort()).toEqual([
      ['t-sent-board', true, MILL, 'u-marisol'],
      ['t-sent-dale', true, HARBOR, 'u-marisol'],
    ])
    // The grey line in each party's thread says the app put it there and why.
    expect(events().map((e) => e.body).sort()).toEqual([
      'The app put Marisol Vega\'s mail to Cedar Bend Treasurer on JP1090, since cedarbend.example is Cedar Bend HOA. Later mail in it lands here by itself.',
      'The app put Marisol Vega\'s mail to Dale Okafor on JP1081, since Dale Okafor is on this job. Later mail in it lands here by itself.',
    ])
    expect(events().every((e) => e.who_text === 'The app' && e.channel === 'event')).toBe(true)
    // No label is made or put on, and the cursor is at the newest mail read.
    expect(google.boxes[MARISOL]!.labels.some((l) => l.name === LABEL)).toBe(false)
    expect(gmailChanges()).toEqual([])
    expect(marisol().my_mail_sent_read_at).toBe('2026-11-02T11:00:00.000Z')
    // Counts alone in the log, never a subject or an address.
    const line = logged.find((l) => l.includes('"event":"gmail_mine_follow"'))!
    expect(line).toContain('"placed":2')
    for (const secret of ['Thursday', 'Monday', 'cedarbend.example', MARISOL]) expect(line).not.toContain(secret)
    // The next run reads the same page again (Gmail's after: is by the second) and writes nothing twice.
    const writesBefore = rpcs('email_write_line').length
    await cron({ action: 'follow' })
    expect(rpcs('email_write_line')).toHaveLength(writesBefore)
    expect(placedLines()).toHaveLength(2)
  })

  it('leaves a JP1077 reply unfiled when JP1081 is starred and both jobs are open', async () => {
    marisol().my_mail_sent_read_at = '2026-11-01T00:00:00.000Z'
    db.rows('contact_jobs').push({ contact_id: 'c-dale', bid_id: null, project_id: null, jobs_ledger_id: ELM, is_default: false })
    google.boxes[MARISOL]!.mails = [sentMail('g-change', 't-change', '2026-11-02T10:00:00.000Z', DALE, 'Re: JP1077 Elm Court change', 'Approved.')]
    expect((await cron({ action: 'follow' })).status).toBe(200)
    expect(placedLines().map(l => l.jobs_ledger_id)).toEqual([])
    expect(db.rows('email_tag_threads')).toEqual([])
    expect(rpcs('email_write_line')).toHaveLength(0)
    expect(gmailChanges()).toEqual([])
    expect(marisol().my_mail_sent_read_at).toBe('2026-11-02T10:00:00.000Z')
  })

  it.each(['first', 'last'])('requires a deliberate tag on a shared billing domain with the two-job customer %s', async (order) => {
    db.tables.contact_jobs = []
    db.rows('customers').find(c => c.id === 'cust-harbor')!.billing_email = 'payments@ridgeway.example'
    db.rows('jobs_ledger').find(j => j.id === MILL)!.customer_id = 'cust-ridgeway'
    if (order === 'last') db.rows('customers').reverse()
    const at = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()
    marisol().my_mail_sent_read_at = at(20)
    const sent = sentMail('g-change', 't-change', at(15), DALE, 'Re: JP1077 Elm Court change', 'Approved.')
    sent.files = [{ partId: '1', name: 'change.pdf', mime: 'application/pdf', bytes: SPEC, attachmentId: 'att-change' }]
    const inbox = google.boxes[MARISOL]!.mails
    inbox.push(sent)
    const reply = (id: string, minutes: number) => mail(id, 't-change', at(minutes),
      { From: DALE, Subject: 'Re: JP1077 Elm Court change', 'Message-ID': `<${id}@ridgeway.example>` }, 'Thanks.')
    const expectUnfiled = () => {
      expect(db.rows('email_tag_threads')).toEqual([])
      expect(lines()).toEqual([])
      expect(rpcs('email_write_line')).toHaveLength(0)
      expect(db.rows('message_attachments')).toEqual([])
      expect(Object.keys(db.files)).toEqual([])
    }
    expect((await cron({ action: 'follow' })).status).toBe(200)
    expectUnfiled()
    expect(marisol().my_mail_sent_read_at).toBe(sent.at)
    inbox.push(reply('g-before', 10))
    expect((await cron({ action: 'follow' })).status).toBe(200)
    expectUnfiled()

    // Only the user's choice should establish a follow, including the original attachment.
    const saved = await post('marisol-jwt', { action: 'tag', threadId: 't-change', job: { kind: 'pipeline', id: ELM } })
    expect(saved.body).toMatchObject({ ok: true, lines: 2, files: 1, jobKey: `pipeline:${ELM}` })
    expect(db.rows('email_tag_threads')).toEqual([expect.objectContaining({ jobs_ledger_id: ELM, placed_by_app: false })])
    inbox.push(reply('g-after', 5))
    expect((await cron({ action: 'follow' })).body).toMatchObject({ lines: 1, failed: 0 })
    expect(lines().filter(l => l.channel === 'email').map(l => l.jobs_ledger_id)).toEqual([ELM, ELM, ELM])
    expect(gmailChanges()).toEqual([])
  })

  it('keeps a direct single open job even when customers share a billing domain', async () => {
    db.rows('customers').find(c => c.id === 'cust-harbor')!.billing_email = 'payments@ridgeway.example'
    marisol().my_mail_sent_read_at = '2026-11-01T00:00:00.000Z'
    google.boxes[MARISOL]!.mails = [sentMail('g-direct', 't-direct', '2026-11-02T10:00:00.000Z', DALE, 'Walk', 'See you there.')]
    await cron({ action: 'follow' })
    expect(placedLines().map(l => l.jobs_ledger_id)).toEqual([HARBOR])
  })

  it('lands nowhere a mail to nobody the app knows, a note to self, and a mail whose party has two open jobs; the cursor still moves', async () => {
    marisol().my_mail_sent_read_at = '2026-11-01T00:00:00.000Z'
    // Kim, at an open mail service (so the domain step never runs), on two open jobs with no star: step 3 names none.
    db.rows('contacts').push({ id: 'c-kim', kind: 'customer', name: 'Kim Lau' })
    db.rows('contact_channels').push({ id: 'ch-kim', contact_id: 'c-kim', kind: 'email', value: 'zz-test-kim-263@gmail.com', key: 'zz-test-kim-263@gmail.com' })
    db.rows('contact_jobs').push({ contact_id: 'c-kim', bid_id: null, project_id: null, jobs_ledger_id: HARBOR, is_default: false }, { contact_id: 'c-kim', bid_id: null, project_id: null, jobs_ledger_id: ELM, is_default: false })
    google.boxes[MARISOL]!.mails = [
      sentMail('g-sent-jo', 't-sent-jo', '2026-11-02T10:00:00.000Z', 'Jo Park <jo@parkfamily.example>', 'Hello', 'Hi Jo.'),
      sentMail('g-sent-self', 't-sent-self', '2026-11-02T10:30:00.000Z', MARISOL, 'Note', 'Buy fittings.'),
      sentMail('g-sent-kim', 't-sent-kim', '2026-11-02T11:00:00.000Z', 'Kim Lau <zz-test-kim-263@gmail.com>', 'Walk', 'Tuesday then.'),
    ]
    await cron({ action: 'follow' })
    expect(placedLines()).toEqual([])
    expect(db.rows('email_tag_threads').filter((r) => r.user_id === 'u-marisol')).toEqual([])
    expect(rpcs('email_write_line')).toHaveLength(0)
    expect(marisol().my_mail_sent_read_at).toBe('2026-11-02T11:00:00.000Z')
    expect(logged.find((l) => l.includes('"event":"gmail_mine_follow"'))).toContain('"nowhere":3')
  })

  it('passes by a conversation the person tagged, and one they untagged after the app placed it: the untag leaves a tombstone a tag by hand lifts', async () => {
    marisol().my_mail_sent_read_at = '2026-11-01T00:00:00.000Z'
    google.boxes[MARISOL]!.mails = [sentMail('g-sent-dale', 't-sent-dale', '2026-11-02T10:00:00.000Z', DALE, 'Thursday walk', 'See you Thursday at 9.')]
    await cron({ action: 'follow' })
    expect(placedLines()).toHaveLength(1)
    // The person takes it off from the line: the lines go, and the tombstone stays.
    const off = await post('marisol-jwt', { action: 'untag', threadId: 't-sent-dale' })
    expect(off.status).toBe(200)
    expect(placedLines()).toEqual([])
    expect(tombstones()).toEqual([expect.objectContaining({ user_id: 'u-marisol', gmail_thread_id: 't-sent-dale' })])
    expect(logged.find((l) => l.includes('"event":"gmail_mine_untag"'))).toContain('"tombstone":true')
    // Later mail in it: never placed again.
    google.boxes[MARISOL]!.mails.push(sentMail('g-sent-dale-2', 't-sent-dale', '2026-11-03T10:00:00.000Z', DALE, 'Re: Thursday walk', 'Make it 10.'))
    await cron({ action: 'follow' })
    expect(placedLines()).toEqual([])
    expect(logged.filter((l) => l.includes('"event":"gmail_mine_follow"')).slice(-1)[0]).toContain('"skipped":2')
    // A tag by hand lifts the tombstone, and the conversation follows as a tag's does.
    const tagged = await post('marisol-jwt', { action: 'tag', threadId: 't-sent-dale', job: { kind: 'pipeline', id: HARBOR } })
    expect(tagged.status).toBe(200)
    expect(tombstones()).toEqual([])
    expect(db.rows('email_tag_threads').find((r) => r.gmail_thread_id === 't-sent-dale')).toMatchObject({ placed_by_app: false })
    // An untag of a conversation tagged by hand leaves no tombstone.
    await post('marisol-jwt', { action: 'untag', threadId: 't-sent-dale' })
    expect(tombstones()).toEqual([])
  })

  it('ties the loose line a box already holds instead of writing the mail twice, and records the tie on the app’s row', async () => {
    marisol().my_mail_sent_read_at = '2026-11-01T00:00:00.000Z'
    google.boxes[MARISOL]!.mails = [sentMail('g-sent-dale', 't-sent-dale', '2026-11-02T10:00:00.000Z', DALE, 'Thursday walk', 'See you Thursday at 9.')]
    db.tables.messages = [{ id: 'm-box-sent', contact_id: 'c-dale', gmail_id: 'bx-sent', gmail_thread_id: 'bx-t-sent', rfc_message_id: '<g-sent-dale@clickplumbing.example>', mailbox: 'bids', mail_user_id: null, bid_id: null, project_id: null, jobs_ledger_id: null, tied_by: null }]
    await cron({ action: 'follow' })
    expect(rpcs('email_write_line')).toHaveLength(0)
    expect(lines().find((l) => l.id === 'm-box-sent')).toMatchObject({ jobs_ledger_id: HARBOR, tied_by: 'u-marisol' })
    expect(db.rows('email_tag_threads').find((r) => r.gmail_thread_id === 't-sent-dale')).toMatchObject({ placed_by_app: true, tied_line_ids: ['m-box-sent'] })
    expect(logged.find((l) => l.includes('"event":"gmail_mine_follow"'))).toContain('"tied":1')
    // A line the office has placed elsewhere stays, and the mail lands nowhere.
    Object.assign(lines().find((l) => l.id === 'm-box-sent')!, { jobs_ledger_id: ELM, tied_by: 'u-rosa' })
    db.tables.email_tag_threads = []
    marisol().my_mail_sent_read_at = '2026-11-01T00:00:00.000Z'
    await cron({ action: 'follow' })
    expect(lines().find((l) => l.id === 'm-box-sent')).toMatchObject({ jobs_ledger_id: ELM, tied_by: 'u-rosa' })
    expect(db.rows('email_tag_threads')).toEqual([])
  })

  it('skips a person whose box Google refuses, and the next person still runs', async () => {
    marisol().my_mail_sent_read_at = '2026-11-01T00:00:00.000Z'
    const rosa = db.rows('users').find((u) => u.id === 'u-rosa')!
    rosa.my_mail_sent_read_at = '2026-11-01T00:00:00.000Z'
    google.refuse['rosa@clickplumbing.example'] = { status: 401, body: { error: 'unauthorized_client' } }
    google.boxes[MARISOL]!.mails = [sentMail('g-sent-dale', 't-sent-dale', '2026-11-02T10:00:00.000Z', DALE, 'Thursday walk', 'See you Thursday at 9.')]
    const res = await cron({ action: 'follow' })
    expect(res.status).toBe(200)
    expect(placedLines()).toHaveLength(1)
    expect(logged.find((l) => l.includes('"event":"gmail_mine_follow"'))).toContain('"refusedPeople":')
    expect(rosa.my_mail_sent_read_at).toBe('2026-11-01T00:00:00.000Z')
  })
})
