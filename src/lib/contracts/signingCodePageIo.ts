/**
 * The page a signing code opens: its two calls (punch list #458, step 5). Both go to `signing-code-open`, which has
 * no session: the code's token is the only key. Browser io, not pure. The rules are `signingCodePage.ts`.
 */
import { sendOnceMore } from '../contractSignResend'
import { publicFunctionHeaders } from '../customerSampleMode'
import { portalFailureKind } from '../portal/portalFailure'
import type { WalkUpBody } from './signingCodePage'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string

/** An answer as the page reads it: the status and whatever JSON came back. A fetch that rejects throws. */
export type CodeCallAnswer = { status: number; json: unknown }

/** Read the first page's facts for a code. */
export async function readSigningCode(token: string, signal?: AbortSignal): Promise<CodeCallAnswer> {
  const res = await fetch(`${supabaseUrl}/functions/v1/signing-code-open?token=${encodeURIComponent(token)}`, { headers: await publicFunctionHeaders(null), ...(signal ? { signal } : {}) })
  return { status: res.status, json: await res.json().catch(() => ({})) }
}

/** Waits the pause between the two sends. A test hands its own. */
const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Send who the walk-up is, and get their own signing link back.
 *
 * A send that gets no answer is sent once more by itself (finding 735), as the signing page sends a signature
 * (`contractSignResend.ts`, finding 715). A phone's connection sits idle while the person types, the network drops
 * it, and Safari does not send a POST again: the first press of **Read the paper** read *No connection* three minutes
 * after the page opened. Only a second refusal reaches the page.
 *
 * Sending twice cannot make two papers. A person on a code is their name with the device it was typed on, and the
 * function hands that person the paper they started, on a fresh link, whether the first send landed a moment ago or
 * is landing still (`walkUpPlan`, and the unique key behind it in `signingCodeOpen.ts`). An answer of any status is
 * an answer and is never sent again.
 */
export async function openSigningCode(token: string, entry: WalkUpBody, pause: (ms: number) => Promise<void> = wait): Promise<CodeCallAnswer> {
  const body = JSON.stringify({ token, name: entry.name, title: entry.title, company: entry.company, email: entry.email, mobile: entry.mobile, device: entry.device, public_origin: typeof window !== 'undefined' ? window.location.origin : undefined })
  const send = async (): Promise<CodeCallAnswer> => {
    const res = await fetch(`${supabaseUrl}/functions/v1/signing-code-open`, {
      method: 'POST',
      headers: { ...(await publicFunctionHeaders(null)), 'Content-Type': 'application/json' },
      body,
    })
    return { status: res.status, json: await res.json().catch(() => ({})) }
  }
  return sendOnceMore(send, { noAnswer: (e) => portalFailureKind(e) === 'network', pause })
}
