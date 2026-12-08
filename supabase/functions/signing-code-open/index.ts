import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { PORTAL_COMPANY } from '../_shared/portalCompany.ts'
import { linkOrigin, openSigningCode, readSigningCodeFacts, type SigningCodeAnswer, type SigningCodeDeps } from '../_shared/signingCodeOpen.ts'
import { codeMissingBlanks, codePaperAsksTitle } from '../_shared/signingCodeBlanks.ts'
import { fileSigningCodeCopyBestEffort } from '../_shared/signingCodeSentCopyFile.ts'
import { randomCodeToken, randomUrlToken, sha256Hex } from '../_shared/signingCodeToken.ts'
import type { WalkUpBody } from '../_shared/signingCode.ts'
import { withOfficePhoneWhenEnded } from '../_shared/officePhone.ts'

/**
 * A signing code, opened by whoever scanned it (punch list #458, step 4). Public: the code's token is the only key,
 * and the page that calls it has no session.
 *
 *   - `GET ?token=<token>` answers the first page: `{ company, shown_by, document_name, document_name_es }`, with
 *     `full: true` when the code has made every paper it may (punch list #458, v2.9493). It writes nothing.
 *   - `POST { token, name, title?, company?, email?, mobile?, public_origin? }` answers `{ ok, accept_url }`: the
 *     walk-up's own signing link, on the paper they started off this code or a new one.
 *
 * A code that has ended, a token nobody made and a code whose maker may no longer show one all answer 410 `ended`,
 * which names no paper, no site and nobody. It carries `phone`, the company's main line from Settings, so the page
 * can offer **Call the office** (punch list #471, step 4; `_shared/officePhone.ts`). A code makes no more papers than
 * its limit, counted in the database. The
 * same name with the same email or mobile on the same code is handed the paper it started, and another name is
 * another person. The rules are `_shared/signingCode.ts`.
 *
 * A paper a person starts is filed under Sent copies, once, in the name of whoever showed the code (call S7-1, the
 * owner's answer of 2026-12-02). It is filed after the open has answered a link and before the reply, best effort: the
 * link is answered whether or not its copy was kept (`_shared/signingCodeSentCopyFile.ts`). No email goes.
 */

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const json = (answer: SigningCodeAnswer): Response => new Response(JSON.stringify(answer.body), { status: answer.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

// One visitor cannot hammer the page: a few presses a minute for each address, per running copy of the function. The
// cap on a code's papers is the hard limit, held in the database.
const PER_IP_PER_MINUTE = 30
const WINDOW_MS = 60_000
const seen = new Map<string, { at: number; count: number }>()
function rateLimited(ip: string, now: number): boolean {
  const hit = seen.get(ip)
  if (!hit || now - hit.at >= WINDOW_MS) {
    if (seen.size > 5000) seen.clear()
    seen.set(ip, { at: now, count: 1 })
    return false
  }
  hit.count += 1
  return hit.count > PER_IP_PER_MINUTE
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })
  if (req.method !== 'GET' && req.method !== 'POST') return json({ status: 405, body: { error: 'Method not allowed' } })

  try {
    const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0]?.trim() || req.headers.get('cf-connecting-ip') || 'unknown'
    if (rateLimited(ip, Date.now())) return json({ status: 429, body: { code: 'slow_down', error: 'Too many tries. Wait a minute and try again.' } })

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    if (!serviceKey) return json({ status: 500, body: { error: 'Server misconfigured' } })
    const admin = createClient(supabaseUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } })
    const deps: SigningCodeDeps = { nowMs: () => Date.now(), randomToken: randomUrlToken, codeToken: randomCodeToken, sha256Hex, uuid: () => crypto.randomUUID(), company: PORTAL_COMPANY.name, missingBlanks: codeMissingBlanks, asksTitle: codePaperAsksTitle }

    if (req.method === 'GET') return json(await withOfficePhoneWhenEnded(admin, await readSigningCodeFacts(admin, deps, new URL(req.url).searchParams.get('token'))))

    const body = (await req.json().catch(() => ({}))) as WalkUpBody & { token?: unknown; public_origin?: unknown }
    const origin = linkOrigin(body.public_origin, Deno.env.get('ESTIMATE_PUBLIC_ORIGIN') ?? 'https://pipetooling.github.io')
    const answer = await openSigningCode(admin, deps, { token: body.token, body, origin })
    // The sent copy of the paper this link opens: one a paper, and never a reason the link is not answered.
    await fileSigningCodeCopyBestEffort(admin, { sha256Hex }, answer)
    return json(await withOfficePhoneWhenEnded(admin, answer))
  } catch (e) {
    console.error(e)
    return json({ status: 500, body: { error: 'Internal error' } })
  }
})
