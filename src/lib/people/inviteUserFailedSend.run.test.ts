/**
 * invite-user's own handler, run here (finding 987, v2.9420): the function's `index.ts` with its two URL imports
 * stood in for, a fake database and a mail service that refuses. Nothing here reaches a real database or sends a
 * mail. Made-up names.
 *
 * What it proves: when the invite email does not go, the person this call made is taken back with the login, through
 * the app's own `delete_fresh_person` called as the dev who pressed, and the answer says nothing was created. A person
 * who was here before the call stays and the answer says so. So does a person the take-back holds.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

type Handler = (req: Request) => Promise<Response>
const box: { handler: Handler | null } = { handler: null }

const CALLER = 'dddddddd-4444-4444-8444-444444444444'
const NEW_ID = 'eeeeeeee-5555-4555-8555-555555555555'
const OLD_ID = 'ffffffff-6666-4666-8666-666666666666'
const PERSON = 'aaaaaaaa-1111-4111-8111-111111111111'

type Answer = { data: unknown; error: unknown }
type Call = [string, unknown[]]
const db = {
  /** The users row already on the address, if any. */
  existing: null as Record<string, unknown> | null,
  /** A roster record with no account on the same address, which the invite links instead of making one. */
  unlinkedByEmail: false,
  /** What `delete_fresh_person` answers. */
  takeBack: { deleted: true } as Record<string, unknown> | 'error',
  deleteLoginFails: false,
  /** Every write and every admin call, in the order the function made them, with the client that made it. */
  log: [] as string[],
}

function answer(who: string, table: string, calls: Call[]): Answer {
  const did = (op: string) => calls.some(([o]) => o === op)
  const selected = String(calls.find(([o]) => o === 'select')?.[1]?.[0] ?? '')
  if (did('upsert') || did('insert') || did('update')) {
    db.log.push(`${who}:${did('upsert') ? 'upsert' : did('insert') ? 'insert' : 'update'}:${table}`)
    return { data: table === 'people' ? { id: PERSON } : null, error: null }
  }
  if (table === 'users') {
    if (selected === 'role') return { data: { role: 'dev' }, error: null }
    if (selected === 'archived_at') return { data: { archived_at: null }, error: null }
    return { data: db.existing, error: null }
  }
  if (table === 'people') {
    const byEmail = calls.some(([o, a]) => o === 'ilike' && a[0] === 'email')
    return { data: byEmail && db.unlinkedByEmail ? [{ id: PERSON }] : [], error: null }
  }
  return { data: null, error: null }
}

function builder(who: string, table: string): unknown {
  const calls: Call[] = []
  const settle = () => Promise.resolve(answer(who, table, calls))
  const b: unknown = new Proxy(
    {},
    {
      get: (_t, op: string) => {
        if (op === 'then') return (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) => settle().then(resolve, reject)
        if (op === 'maybeSingle' || op === 'single') return () => settle()
        return (...args: unknown[]) => {
          calls.push([op, args])
          return b
        }
      },
    },
  )
  return b
}

vi.mock('https://deno.land/std@0.168.0/http/server.ts', () => ({ serve: (h: Handler) => void (box.handler = h) }))
vi.mock('https://esm.sh/@supabase/supabase-js@2', () => ({
  createClient: (_url: string, key: string) => {
    const who = key === 'service-key' ? 'admin' : 'caller'
    return {
      auth: {
        getUser: async () => ({ data: { user: { id: CALLER } }, error: null }),
        admin: {
          getUserById: async () => ({ data: { user: { id: OLD_ID, email_confirmed_at: null, last_sign_in_at: null } }, error: null }),
          deleteUser: async (id: string) => {
            db.log.push(`${who}:deleteUser:${id === NEW_ID ? 'new' : 'old'}`)
            // The first delete of a re-invite clears the pending login. Only the take-back's delete is made to fail.
            const failing = db.deleteLoginFails && db.log.some((l) => l.endsWith(':generateLink'))
            return { error: failing ? { message: 'the auth server refused' } : null }
          },
          createUser: async () => {
            db.log.push(`${who}:createUser`)
            return { data: { user: { id: OLD_ID } }, error: null }
          },
          generateLink: async () => {
            db.log.push(`${who}:generateLink`)
            return { data: { user: { id: db.existing ? OLD_ID : NEW_ID }, properties: { action_link: 'https://clicktooling.com/accept-invite#zz-test-link' } }, error: null }
          },
        },
      },
      from: (name: string) => builder(who, name),
      rpc: async (name: string, args: Record<string, unknown>) => {
        db.log.push(`${who}:rpc:${name}:${args.p_user_id === NEW_ID ? 'new' : 'old'}`)
        if (db.takeBack === 'error') return { data: null, error: { message: 'A dev, the controller or a pay-approved leader deletes a person made by mistake.' } }
        return { data: db.takeBack, error: null }
      },
    }
  },
}))

const ENV: Record<string, string> = { SUPABASE_URL: 'http://127.0.0.1:9', SUPABASE_ANON_KEY: 'anon-key', SUPABASE_SERVICE_ROLE_KEY: 'service-key', RESEND_API_KEY: 're_test_zz' }

// A Deno file: loaded by path at run time, so the app's typecheck does not follow it into Deno's globals.
const FUNCTION_FILE = '../../../supabase/functions/invite-user/index.ts'

const REFUSAL = 'Invalid `to` field. Please use our testing email address instead of domains like `example.com`.'
const realFetch = globalThis.fetch
const mails: string[] = []

async function invite(body: Record<string, unknown> = {}): Promise<{ status: number; json: Record<string, unknown> }> {
  const res = await box.handler!(
    new Request('http://127.0.0.1:9/functions/v1/invite-user', {
      method: 'POST',
      headers: { Authorization: 'Bearer zz-test-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'zz-test-hire@example.com', role: 'estimator', name: 'ZZ Test Hire', ...body }),
    }),
  )
  return { status: res.status, json: (await res.json()) as Record<string, unknown> }
}

beforeAll(async () => {
  ;(globalThis as unknown as { Deno: unknown }).Deno = { env: { get: (k: string) => ENV[k] } }
  globalThis.fetch = (async (url: unknown) => {
    mails.push(String(url))
    return new Response(JSON.stringify({ message: REFUSAL }), { status: 422, headers: { 'Content-Type': 'application/json' } })
  }) as typeof fetch
  vi.spyOn(console, 'error').mockImplementation(() => {})
  await import(/* @vite-ignore */ FUNCTION_FILE)
})

afterAll(() => {
  globalThis.fetch = realFetch
  vi.restoreAllMocks()
})

beforeEach(() => {
  db.existing = null
  db.unlinkedByEmail = false
  db.takeBack = { deleted: true }
  db.deleteLoginFails = false
  db.log.length = 0
  mails.length = 0
})

describe('invite-user, when the invite email does not go', () => {
  it('takes back the person it made, as the dev who pressed, and says nothing was created', async () => {
    const { status, json } = await invite()
    expect(status).toBe(500)
    expect(json.error).toBe(`The invite email did not go, and nothing was created. The mail service said: ${REFUSAL}`)
    expect(mails).toEqual(['https://api.resend.com/emails'])
    // The login goes first, by the service role. The person goes second, by the caller's own client.
    expect(db.log).toEqual(['admin:generateLink', 'admin:upsert:users', 'admin:insert:people', 'admin:deleteUser:new', 'caller:rpc:delete_fresh_person:new'])
  })

  it('says the person stays when the take-back holds them', async () => {
    db.takeBack = { deleted: false, holds: [{ table: 'clock_sessions', column: 'user_id', count: 1 }] }
    const { status, json } = await invite()
    expect(status).toBe(500)
    expect(json.error).toBe(`The invite email did not go. ZZ Test Hire is on the roster with no login. Attach a login from their desk. The mail service said: ${REFUSAL}`)
  })

  it('says the person stays when the take-back is refused', async () => {
    db.takeBack = 'error'
    const { json } = await invite()
    expect(String(json.error)).toContain('ZZ Test Hire is on the roster with no login.')
  })

  it('leaves a person who was here before the call, and never calls the take-back', async () => {
    db.existing = { id: OLD_ID, email: 'zz-test-hire@example.com', name: 'ZZ Test Hire', login_attached_at: '2026-12-01T00:00:00Z' }
    const { status, json } = await invite()
    expect(status).toBe(500)
    expect(String(json.error)).toContain('ZZ Test Hire is on the roster with no login. Attach a login from their desk.')
    expect(db.log.filter((l) => l.includes(':rpc:'))).toEqual([])
    expect(db.log.filter((l) => l.includes('deleteUser'))).toEqual(['admin:deleteUser:old', 'admin:deleteUser:old'])
  })

  it('leaves a roster record the invite only linked', async () => {
    db.unlinkedByEmail = true
    const { json } = await invite()
    expect(String(json.error)).toContain('ZZ Test Hire is on the roster with no login.')
    expect(db.log.filter((l) => l.includes(':rpc:'))).toEqual([])
  })

  it('says a login stands when the login cannot be deleted', async () => {
    db.deleteLoginFails = true
    const { json } = await invite()
    expect(json.error).toBe(`The invite email did not go. ZZ Test Hire has a login and no invite. Send a sign-in email from their desk. The mail service said: ${REFUSAL}`)
    expect(db.log.filter((l) => l.includes(':rpc:'))).toEqual([])
  })
})

describe('invite-user, asked for the link and no email (finding 988)', () => {
  it('makes the login and the person, sends no mail, and hands the link back', async () => {
    const { status, json } = await invite({ send_email: false })
    expect(status).toBe(200)
    expect(json).toMatchObject({ success: true, sent: false, invite_link: 'https://clicktooling.com/accept-invite#zz-test-link', user_id: NEW_ID })
    expect(json.message).toBe('Login made for zz-test-hire@example.com. No email was sent.')
    expect(mails).toEqual([])
    // Nothing is taken back: the login and the person stand.
    expect(db.log).toEqual(['admin:generateLink', 'admin:upsert:users', 'admin:insert:people'])
  })

  it('refuses a send_email that is not true or false, before anything is made', async () => {
    const { status, json } = await invite({ send_email: 'no' })
    expect(status).toBe(400)
    expect(json.error).toBe('send_email must be true or false')
    expect(db.log).toEqual([])
  })

  it('still mails the link when send_email is true, and never hands it back', async () => {
    const { json } = await invite({ send_email: true })
    expect(mails).toEqual(['https://api.resend.com/emails'])
    expect(json.invite_link).toBeUndefined()
  })
})
