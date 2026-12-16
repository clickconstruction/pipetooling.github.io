import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { refuseArchivedCaller } from '../_shared/refuseArchivedCaller.ts'
import { PORTAL_COMPANY } from '../_shared/portalCompany.ts'
import { endSigningCode, makeSigningCode, tellSigningCode, witnessSigningCode, type MakeCodeBody } from '../_shared/signingCodeDesk.ts'
import type { SigningCodeAnswer, SigningCodeDeps } from '../_shared/signingCodeOpen.ts'
import { codeMissingBlanks, codePaperAsksTitle } from '../_shared/signingCodeBlanks.ts'
import { randomCodeToken, randomUrlToken, sha256Hex } from '../_shared/signingCodeToken.ts'

/**
 * A signing code, for whoever shows it (punch list #458, step 4). One POST with an `action`:
 *
 *   - `make`: `{ book_document_id, site_development_id? | site_address_key? + site_address?, public_origin? }` makes a
 *     code for one Contract library paper and one site and answers `{ code_id, kind, url, ends_at, paper_cap,
 *     document_name }`. The token is in `url` and is kept nowhere, so a code is drawn once. With `kind: 'print'`,
 *     `ends_at` and `paper_cap` it makes a code to be printed, with the end and the limit its maker set.
 *   - `end`: `{ code_id }` ends a code the caller showed.
 *   - `witness`: `{ code_id, document_ids? }` keeps the caller as the witness of every signed paper off a code they
 *     showed, or of the named papers alone (finding 734).
 *   - `tell`: `{ code_id, tell: { push, email } }` keeps how the caller is told of a signature, on a code they
 *     showed (step 7). `make` takes the same `tell`, and without one starts on the pick of their last code.
 *
 * It writes with the service role, which no row policy or fence holds, so it says who its caller may be first: signed
 * in, never an archived account, then the four roles that send a paper, never a training account or a digital twin
 * (`_shared/signingCodeDesk.ts`, in the send's own words).
 */

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const json = (answer: SigningCodeAnswer): Response => new Response(JSON.stringify(answer.body), { status: answer.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })
  if (req.method !== 'POST') return json({ status: 405, body: { error: 'Method not allowed' } })

  try {
    const authHeader = req.headers.get('Authorization')
    const token = (authHeader ?? '').replace(/^Bearer\s+/i, '')
    if (!authHeader || !token) return json({ status: 401, body: { error: 'Unauthorized' } })

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseAnon = Deno.env.get('SUPABASE_ANON_KEY')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    if (!serviceKey) return json({ status: 500, body: { error: 'Server misconfigured' } })

    const userClient = createClient(supabaseUrl, supabaseAnon, { global: { headers: { Authorization: authHeader } } })
    const { data: { user }, error: authError } = await userClient.auth.getUser(token)
    if (authError || !user) return json({ status: 401, body: { error: 'Unauthorized' } })

    const admin = createClient(supabaseUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } })
    const archivedRefusal = await refuseArchivedCaller(admin, user.id, corsHeaders)
    if (archivedRefusal) return archivedRefusal

    const body = (await req.json().catch(() => ({}))) as MakeCodeBody & { action?: unknown; code_id?: unknown; document_ids?: unknown }
    const deps: SigningCodeDeps = { nowMs: () => Date.now(), randomToken: randomUrlToken, codeToken: randomCodeToken, sha256Hex, uuid: () => crypto.randomUUID(), company: PORTAL_COMPANY.name, missingBlanks: codeMissingBlanks, asksTitle: codePaperAsksTitle }
    const fallbackOrigin = Deno.env.get('ESTIMATE_PUBLIC_ORIGIN') ?? 'https://pipetooling.github.io'

    if (body.action === 'make') return json(await makeSigningCode(admin, deps, { userId: user.id, body, fallbackOrigin }))
    if (body.action === 'end') return json(await endSigningCode(admin, deps, { userId: user.id, codeId: body.code_id }))
    if (body.action === 'witness') return json(await witnessSigningCode(admin, deps, { userId: user.id, codeId: body.code_id, documentIds: body.document_ids }))
    if (body.action === 'tell') return json(await tellSigningCode(admin, deps, { userId: user.id, codeId: body.code_id, tell: body.tell }))
    return json({ status: 400, body: { error: 'action must be make, end, witness or tell' } })
  } catch (e) {
    console.error(e)
    return json({ status: 500, body: { error: 'Internal error' } })
  }
})
