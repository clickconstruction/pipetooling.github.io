/**
 * send-estimate-to-customer's own handler, run here on a mail service that refuses the address (finding 1078). The
 * function turns the link on before it mails. A first send whose email is refused used to answer *ok*, and the page
 * read *Sent* and *The link went to …* though no email had left. Now the row goes back to the draft it was and the
 * answer is a no with its reason. A resend keeps its old answer: that estimate did go once, and its fresh link is live.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeClient, makeFakeDb, type FakeDb } from '../../test/edgeFakeDb'
import { KIT, KIT_ROW, OTHER, SESSIONS, USERS } from '../walk/kitDoorFixtures'

type Handler = (req: Request) => Promise<Response>
const box: { handler: Handler | null; db: FakeDb; bearer: string | null; mail: Array<{ to: unknown }>; refusal: 'address' | 'key' | null } = { handler: null, db: makeFakeDb(), bearer: null, mail: [], refusal: 'address' }

vi.mock('https://deno.land/std@0.168.0/http/server.ts', () => ({ serve: (h: Handler) => void (box.handler = h) }))
vi.mock('https://esm.sh/@supabase/supabase-js@2', () => ({
  createClient: () => fakeClient(box.db, SESSIONS, () => box.bearer),
}))

const ENV: Record<string, string> = { SUPABASE_URL: 'http://127.0.0.1:9', SUPABASE_SERVICE_ROLE_KEY: 'service-key', SUPABASE_ANON_KEY: 'anon-key', RESEND_API_KEY: 're_made_up' }
const RAW = 'Invalid `to` field. Please use our testing email address instead of domains like `example.com`. See our documentation for more information.'

// A Deno file: loaded by path at run time, so the app's typecheck does not follow it into Deno's globals.
const FUNCTION_FILE = '../../../supabase/functions/send-estimate-to-customer/index.ts'

const row = (over: Record<string, unknown> = {}) => ({
  id: OTHER.estimateId,
  customer_id: KIT.customerId,
  job_ledger_id: null,
  bid_id: null,
  title: 'ZZ Test estimate',
  status: 'draft',
  sent_at: null,
  customer_email: null,
  bid_room_id: null,
  customer_experience_sent: null,
  line_items_snapshot: [{ description: 'One line', quantity: 1, unit_price_cents: 100 }],
  terms_snapshot: null,
  total_cents: 100,
  estimate_number: 1,
  customer_experience_overrides: null,
  accept_header_brand: null,
  customer_attachment_url: null,
  customer_attachment_label: null,
  doc_kind: 'estimate',
  options_snapshot: null,
  valid_until: null,
  for_address: null,
  public_token_hash: null,
  public_token_expires_at: null,
  ...over,
})

const realFetch = globalThis.fetch
beforeAll(async () => {
  ;(globalThis as unknown as { Deno: unknown }).Deno = { env: { get: (k: string) => ENV[k] } }
  // The mail service alone is reached, and it is a fake: it refuses the address, or takes the letter.
  globalThis.fetch = (async (url: unknown, init?: { body?: string }) => {
    if (!String(url).startsWith('https://api.resend.com/')) throw new Error(`unexpected fetch ${String(url)}`)
    box.mail.push({ to: (JSON.parse(init?.body ?? '{}') as { to?: unknown }).to })
    if (box.refusal === 'key') return new Response(JSON.stringify({ message: 'API key is invalid' }), { status: 403 })
    return box.refusal === 'address' ? new Response(JSON.stringify({ message: RAW }), { status: 422 }) : new Response(JSON.stringify({ id: 'mail-1' }), { status: 200 })
  }) as unknown as typeof fetch
  await import(/* @vite-ignore */ FUNCTION_FILE)
})
afterAll(() => {
  globalThis.fetch = realFetch
})
beforeEach(() => {
  box.db = makeFakeDb()
  box.mail = []
  box.refusal = 'address'
  box.db.tables.users = USERS.map((u) => ({ ...u }))
  box.db.tables.app_settings = [{ ...KIT_ROW }]
  box.db.tables.estimates = [row()]
  box.db.tables.dispatch_requests = [{ id: 'd1', pending_action: 'review_field_estimate', status: 'open', pending_payload: { estimate_id: OTHER.estimateId } }]
})

async function send(body: Record<string, unknown>) {
  box.bearer = 'office-jwt'
  const res = await box.handler!(new Request('http://localhost/functions/v1/send-estimate-to-customer', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer office-jwt' },
    body: JSON.stringify({ estimate_id: OTHER.estimateId, public_origin: 'https://clicktooling.example', ...body }),
  }))
  return { status: res.status, body: (await res.json()) as Record<string, unknown> }
}

describe('send-estimate-to-customer when the mail service refuses the address (finding 1078)', () => {
  it('a first send answers no with its reason, and the estimate is a draft again with its link off', async () => {
    const res = await send({ customer_email: 'zz-test@example.com' })
    expect(box.mail).toEqual([{ to: ['zz-test@example.com'] }])
    expect(res.status).toBe(422)
    expect(res.body.ok).toBeUndefined()
    expect(res.body.code).toBe('email_refused')
    expect(res.body.error).toBe(
      'The email to zz-test@example.com did not go, so the estimate is still a draft. The mail service said: Invalid to field. Please use our testing email address instead of domains like example.com. Check the address and send again.',
    )
    expect(res.body.accept_url).toBeUndefined()
    const est = box.db.tables.estimates![0]!
    expect(est).toMatchObject({ status: 'draft', sent_at: null, customer_email: null, public_token_hash: null, public_token_expires_at: null, customer_experience_sent: null })
    // Two writes on the row: the link on, then the put-back, matched on that send's own link.
    const writes = box.db.writes.filter((w) => w.table === 'estimates')
    expect(writes.map((w) => w.values.status)).toEqual(['sent', 'draft'])
    expect(writes[1]!.matched.map((r) => r.id)).toEqual([OTHER.estimateId])
    // The field write-up's request stays open: nothing was sent.
    expect(box.db.tables.dispatch_requests![0]!.status).toBe('open')
    expect(box.db.writes.some((w) => w.table === 'dispatch_requests')).toBe(false)
  })

  it('a rejected sending key leaves the updated draft in place with no approval link', async () => {
    box.db.tables.estimates = [row({ valid_until: '2099-10-15' })]
    box.refusal = 'key'
    const res = await send({ customer_email: 'zz-test@example.com' })
    expect(res.status).toBe(422)
    expect(res.body).toMatchObject({ code: 'email_refused', email_error: 'API key is invalid' })
    expect(res.body.accept_url).toBeUndefined()
    expect(box.db.tables.estimates![0]).toMatchObject({ status: 'draft', valid_until: '2099-10-15', sent_at: null, public_token_hash: null })
    expect(box.db.tables.dispatch_requests![0]!.status).toBe('open')
  })

  it('a send the mail service takes stands as before: the row is sent and the request is closed', async () => {
    box.refusal = null
    const res = await send({ customer_email: 'zz-test@example.com' })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ ok: true, emailed: true, sent_to: 'zz-test@example.com' })
    expect(box.db.tables.estimates![0]).toMatchObject({ status: 'sent', customer_email: 'zz-test@example.com' })
    expect(box.db.writes.filter((w) => w.table === 'estimates').map((w) => w.values.status)).toEqual(['sent'])
    expect(box.db.tables.dispatch_requests![0]!.status).toBe('closed')
  })

  it('a resend the mail service refuses keeps its answer: the estimate went once, and the fresh link is live', async () => {
    box.db.tables.estimates = [row({ status: 'sent', sent_at: new Date(Date.now() - 86_400_000).toISOString(), customer_email: 'zz-test@example.com', public_token_hash: 'old-hash' })]
    const res = await send({ mode: 'resend' })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ ok: true, emailed: false, resent: true, sent_to: 'zz-test@example.com', email_error: RAW })
    const est = box.db.tables.estimates![0]!
    expect(est.status).toBe('sent')
    expect(est.public_token_hash).not.toBe('old-hash')
    expect(est.public_token_hash).toBeTruthy()
    expect(box.db.writes.some((w) => w.table === 'dispatch_requests')).toBe(false)
  })
})
