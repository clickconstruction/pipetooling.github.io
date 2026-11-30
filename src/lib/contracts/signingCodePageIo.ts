/**
 * The page a signing code opens: its two calls (punch list #458, step 5). Both go to `signing-code-open`, which has
 * no session: the code's token is the only key. Browser io, not pure. The rules are `signingCodePage.ts`.
 */
import { publicFunctionHeaders } from '../customerSampleMode'
import type { WalkUpBody } from './signingCodePage'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string

/** An answer as the page reads it: the status and whatever JSON came back. A fetch that rejects throws. */
export type CodeCallAnswer = { status: number; json: unknown }

/** Read the first page's facts for a code. */
export async function readSigningCode(token: string, signal?: AbortSignal): Promise<CodeCallAnswer> {
  const res = await fetch(`${supabaseUrl}/functions/v1/signing-code-open?token=${encodeURIComponent(token)}`, { headers: await publicFunctionHeaders(null), ...(signal ? { signal } : {}) })
  return { status: res.status, json: await res.json().catch(() => ({})) }
}

/** Send who the walk-up is, and get their own signing link back. */
export async function openSigningCode(token: string, entry: WalkUpBody): Promise<CodeCallAnswer> {
  const res = await fetch(`${supabaseUrl}/functions/v1/signing-code-open`, {
    method: 'POST',
    headers: { ...(await publicFunctionHeaders(null)), 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, name: entry.name, title: entry.title, company: entry.company, email: entry.email, mobile: entry.mobile, public_origin: typeof window !== 'undefined' ? window.location.origin : undefined }),
  })
  return { status: res.status, json: await res.json().catch(() => ({})) }
}
