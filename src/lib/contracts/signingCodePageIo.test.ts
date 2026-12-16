// @vitest-environment jsdom
/**
 * The code's page sends who a walk-up is once more by itself when the first send got no answer (finding 735). A
 * phone's connection goes idle while the person types, and Safari does not send a POST again. An answer of any kind
 * is never sent again. Every name here is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../customerSampleMode', () => ({ publicFunctionHeaders: async () => ({ apikey: 'anon' }) }))

import { SIGN_RESEND_PAUSE_MS } from '../contractSignResend'
import { openSigningCode } from './signingCodePageIo'

const ENTRY = { name: 'Lena Park', company: 'Tallgrass Supply', email: 'lena@example.com', mobile: '' }
const OK = { ok: true, accept_url: 'https://app.example.com/contract/accept?t=abc' }
const answer = (status: number, json: unknown): Response => ({ ok: status >= 200 && status < 300, status, json: async () => json }) as Response

let replies: Array<Response | Error>
let bodies: string[]
let pauses: number[]
const pause = async (ms: number) => {
  pauses.push(ms)
}

beforeEach(() => {
  replies = []
  bodies = []
  pauses = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init?: RequestInit) => {
      bodies.push(String(init?.body))
      const next = replies.shift()
      if (!next) throw new Error('the test ran out of replies')
      if (next instanceof Error) throw next
      return next
    }),
  )
})
afterEach(() => vi.unstubAllGlobals())

describe('the send of who a walk-up is', () => {
  it('goes once when it is answered', async () => {
    replies = [answer(200, OK)]
    expect(await openSigningCode('tok', ENTRY, pause)).toEqual({ status: 200, json: OK })
    expect(bodies).toHaveLength(1)
    expect(pauses).toEqual([])
  })

  it('goes once more by itself when the first send got no answer, with the very same words', async () => {
    replies = [new TypeError('Failed to fetch'), answer(200, OK)]
    expect(await openSigningCode('tok', ENTRY, pause)).toEqual({ status: 200, json: OK })
    expect(bodies).toHaveLength(2)
    // The same person, so the function hands back the paper the first send started, never a second one.
    expect(bodies[1]).toBe(bodies[0])
    expect(JSON.parse(bodies[0]!)).toMatchObject({ token: 'tok', name: 'Lena Park', email: 'lena@example.com' })
    expect(pauses).toEqual([SIGN_RESEND_PAUSE_MS])
  })

  it('gives up after the second send with no answer, and the page says so', async () => {
    replies = [new TypeError('Failed to fetch'), new TypeError('Load failed')]
    await expect(openSigningCode('tok', ENTRY, pause)).rejects.toThrow('Load failed')
    expect(bodies).toHaveLength(2)
  })

  it('never sends again an answer that said no: a refusal, an ended code, a server’s failure', async () => {
    for (const status of [400, 409, 410, 429, 500]) {
      replies = [answer(status, { code: 'x' })]
      bodies = []
      expect((await openSigningCode('tok', ENTRY, pause)).status).toBe(status)
      expect(bodies, String(status)).toHaveLength(1)
    }
    expect(pauses).toEqual([])
  })
})
