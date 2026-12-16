import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { notifySignedAgreement } from '../_shared/signedAgreementNotify.ts'
import { notifyChangeOrderSigned } from '../_shared/jobChangeNotify.ts'
import { webPushSender } from '../_shared/webPushSend.ts'
import { clientIpFromRequest, insertEstimateCustomerEvent } from '../_shared/logEstimateCustomerEvent.ts'
import { writeEstimateThreadLine } from '../_shared/estimateThreadLine.ts'
import { canDeclineEstimate, normalizeEstimateDeclineReason } from '../_shared/estimateDecline.ts'
import { estimateRefForTokenHash, linkHasExpired, type EstimateLookupClient } from '../_shared/estimateTokenLookup.ts'
import { ESTIMATE_LINK_LOCKED_CODE, ESTIMATE_LINK_LOCKED_WORDS, recordEstimateLinkMiss, type EstimateMissClient } from '../_shared/estimateLinkMisses.ts'

const SIGNATURE_BUCKET = 'estimate-acceptor-signatures'
const MAX_SIGNATURE_BYTES = 524288 // 512 KiB (matches bucket file_size_limit)

const PNG_MAGIC = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])

import {
  describeSharedEstimateSelection,
  freezeSharedAcceptedOptions,
  isValidSharedEstimateSelection,
  normalizeSharedEstimateOptions,
  sharedEstimateSelectionProblemMessage,
} from '../_shared/estimateOptions.ts'
import { parseEsignConsent, recordEsignConsent } from '../_shared/esignConsent.ts'
import { todayYmdInAppTz } from '../_shared/appTimeZone.ts'

async function sha256HexFromString(value: string): Promise<string> {
  const data = new TextEncoder().encode(value)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

function isPng(bytes: Uint8Array): boolean {
  if (bytes.length < 8) return false
  for (let i = 0; i < 8; i++) {
    if (bytes[i] !== PNG_MAGIC[i]) return false
  }
  return true
}

function decodeBase64PngBytes(raw: string): Uint8Array | null {
  const trimmed = raw.trim()
  const m = /^data:image\/png;base64,(.+)$/i.exec(trimmed)
  let b64: string | null = null
  if (m?.[1]) {
    b64 = m[1]
  } else if (!trimmed.startsWith('data:')) {
    b64 = trimmed
  }
  if (b64 == null || b64 === '') return null
  try {
    const bin = atob(b64)
    const out = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
    return out
  } catch {
    return null
  }
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

type EstimateFetchRow = {
  id: string
  status: string
  public_token_expires_at: string | null
  valid_until: string | null
  accept_notify_user_ids: string[] | null
  master_user_id: string
  estimate_number: number
  title: string
  total_cents: number | null
  options_snapshot: unknown
}


// v2.2743: staff notice + optional auto-create live in _shared/signedAgreementNotify.ts
// (the Signed agreements stream). The estimate's own picks still ride along as extras.

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

/**
 * v2.2873 (journey-map J17-F6 / N1): the customer's "No thanks". Same token contract as
 * acceptance, no name or signature required. Flips `sent → declined` (status-gated so a
 * race with an acceptance loses cleanly) and appends the `declined` event with
 * `metadata.by = 'customer'` and the optional reason (≤ 280 chars). Idempotent: a repeat
 * POST on an already-declined estimate answers 200 + alreadyDeclined. Requires migration
 * 20260905170000 (event_type CHECK).
 */
async function handleDecline(
  admin: SupabaseClient,
  req: Request,
  tokenHash: string,
  declineReason: unknown,
): Promise<Response> {
  // #127: the emailed link's hash on the row, or a link shared in a message (estimate_share_links).
  const ref = await estimateRefForTokenHash(admin as unknown as EstimateLookupClient, tokenHash)
  if (!ref) {
    // #281: a link that opens nothing is a miss against its source; past 20 in the hour the source hears 429, not 404.
    const miss = await recordEstimateLinkMiss(admin as unknown as EstimateMissClient, req, 'accept-estimate')
    return miss.locked ? json(429, { error: ESTIMATE_LINK_LOCKED_WORDS, code: ESTIMATE_LINK_LOCKED_CODE }) : json(404, { error: 'Not found' })
  }
  const { data: rowRaw, error: fetchErr } = await admin.from('estimates').select('id, status, public_token_expires_at').eq('id', ref.estimateId).maybeSingle()
  const row = rowRaw as Pick<EstimateFetchRow, 'id' | 'status' | 'public_token_expires_at'> | null
  if (fetchErr || !row) return json(404, { error: 'Not found' })

  if (row.status === 'declined') return json(200, { ok: true, alreadyDeclined: true })
  if (row.status === 'customer_accepted') return json(409, { error: 'Already accepted', code: 'already_accepted' })
  const verdict = canDeclineEstimate(row.status)
  if (!verdict.ok) return json(404, { error: 'Not available' })

  if (linkHasExpired(ref, row.public_token_expires_at, Date.now())) return json(410, { error: 'Link expired', code: 'expired' })

  const reason = normalizeEstimateDeclineReason(declineReason)
  const { data: updatedRows, error: updErr } = await admin
    .from('estimates')
    .update({ status: 'declined' as const })
    .eq('id', row.id)
    .eq('status', 'sent')
    .select('id')
  if (updErr) {
    console.error('accept-estimate decline', updErr)
    return json(500, { error: 'Could not record your answer' })
  }
  if (!updatedRows?.[0]) return json(409, { error: 'This estimate is no longer awaiting a reply' })

  await insertEstimateCustomerEvent(admin, {
    estimateId: row.id,
    eventType: 'declined',
    source: 'accept-estimate',
    req,
    metadata: { by: 'customer', note: reason },
  })
  // The thread's line for the decline (v2.5705, punch list #139): once per estimate, best effort.
  await writeEstimateThreadLine(admin, { estimateId: row.id, eventType: 'declined' })
  console.info(JSON.stringify({ tag: 'estimate_declined', by: 'customer', estimateId: row.id, hasReason: reason.length > 0 }))
  return json(200, { ok: true, declined: true })
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  try {
    const body = (await req.json()) as {
      token?: string
      printedName?: string
      signaturePngBase64?: string
      agreedTerms?: boolean
      /** Estimate Options (v2.2460): the one chosen option — what a client from before add-ons sends. */
      optionKey?: string
      /** v2.3554: the accepted keys (the choice plus any add-ons); wins over `optionKey` when present. */
      optionKeys?: unknown
      /** v2.2873: `'decline'` is the customer's "No thanks" — no name/signature/terms needed. */
      action?: 'accept' | 'decline'
      declineReason?: string
      /** v2.3100: the ESIGN / Texas UETA consent words the signer saw (stored on esign_consents). */
      esignConsent?: unknown
    }
    const raw = body.token?.trim()
    const printedName = body.printedName?.trim() ?? ''
    const sigRaw = typeof body.signaturePngBase64 === 'string' ? body.signaturePngBase64 : ''
    const hasSig = sigRaw.trim().length > 0

    if (!raw) {
      return new Response(JSON.stringify({ error: 'token is required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }
    if (body.action === 'decline') {
      const declineUrl = Deno.env.get('SUPABASE_URL')!
      const declineKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
      if (!declineKey) return json(500, { error: 'Server misconfigured' })
      const declineAdmin = createClient(declineUrl, declineKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      })
      return await handleDecline(declineAdmin, req, await sha256HexFromString(raw), body.declineReason)
    }
    if (!printedName) {
      return new Response(JSON.stringify({ error: 'printedName is required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }
    if (body.agreedTerms !== true) {
      return new Response(JSON.stringify({ error: 'You must agree to the terms' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    if (!serviceKey) {
      return new Response(JSON.stringify({ error: 'Server misconfigured' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
    const tokenHash = await sha256HexFromString(raw)

    // #127: the emailed link's hash on the row, or a link shared in a message (estimate_share_links).
    const ref = await estimateRefForTokenHash(admin as unknown as EstimateLookupClient, tokenHash)
    if (!ref) {
      // #281: a link that opens nothing is a miss against its source; past 20 in the hour the source hears 429, not 404.
      const miss = await recordEstimateLinkMiss(admin as unknown as EstimateMissClient, req, 'accept-estimate')
      return miss.locked ? json(429, { error: ESTIMATE_LINK_LOCKED_WORDS, code: ESTIMATE_LINK_LOCKED_CODE }) : json(404, { error: 'Not found' })
    }
    const { data: rowRaw, error: fetchErr } = await admin
      .from('estimates')
      .select(
        'id, status, public_token_expires_at, valid_until, accept_notify_user_ids, master_user_id, estimate_number, title, total_cents, options_snapshot',
      )
      .eq('id', ref.estimateId)
      .maybeSingle()

    const row = rowRaw as EstimateFetchRow | null

    if (fetchErr || !row) {
      return new Response(JSON.stringify({ error: 'Not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    if (row.status === 'customer_accepted') {
      // Same HTTP contract as before (200 + alreadyAccepted), but record audit: repeat POST
      // commonly happens during QA and previously skipped insertEstimateCustomerEvent entirely.
      await insertEstimateCustomerEvent(admin, {
        estimateId: row.id,
        eventType: 'public_accept_submitted',
        source: 'accept-estimate',
        req,
        metadata: { repeat_after_accepted: true },
      })
      return new Response(JSON.stringify({ ok: true, alreadyAccepted: true }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    if (row.status !== 'sent') {
      return new Response(JSON.stringify({ error: 'Not available' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    if (linkHasExpired(ref, row.public_token_expires_at, Date.now())) {
      return new Response(JSON.stringify({ error: 'Link expired', code: 'expired' }), {
        status: 410,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    if (row.valid_until) {
      // Valid through the end of that civil day in the company zone (the old 'T23:59:59.999Z' expired it at 7 PM Central).
      if (String(row.valid_until).slice(0, 10) < todayYmdInAppTz()) {
        return new Response(JSON.stringify({ error: 'Estimate expired', code: 'expired' }), {
          status: 410,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
    }

    let storagePath: string | null = null
    if (hasSig) {
      const bytes = decodeBase64PngBytes(sigRaw)
      if (!bytes || bytes.length === 0 || bytes.length > MAX_SIGNATURE_BYTES || !isPng(bytes)) {
        return new Response(JSON.stringify({ error: 'Invalid or oversized signature image' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
      storagePath = `${row.id}/${crypto.randomUUID()}.png`
      const { error: upErr } = await admin.storage.from(SIGNATURE_BUCKET).upload(storagePath, bytes, {
        contentType: 'image/png',
        upsert: false,
      })
      if (upErr) {
        console.error(upErr)
        return new Response(JSON.stringify({ error: 'Could not store signature' }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
    }

    // Estimate Options (v2.2460): with 2+ options the customer's choice is required and
    // validated against the snapshot, and acceptance FREEZES the chosen option's lines into
    // line_items_snapshot/total_cents — that freeze is what keeps every downstream reader
    // (accepted document, job creation, Pipeline) working unchanged.
    // v2.3554 (add-ons): the selection is a list — the chosen choice plus any add-ons, or
    // several add-ons with no choice group. `optionKeys` wins; a client from before add-ons
    // still sends the single `optionKey`, which is the one-element case of the same rule.
    const estimateOptions = normalizeSharedEstimateOptions(row.options_snapshot)
    const optionKeyRaw = typeof body.optionKey === 'string' ? body.optionKey.trim() : ''
    const optionKeysRaw = Array.isArray(body.optionKeys)
      ? (body.optionKeys as unknown[]).filter((k): k is string => typeof k === 'string').map((k) => k.trim()).filter((k) => k.length > 0)
      : []
    const selectedKeys = optionKeysRaw.length > 0 ? optionKeysRaw : optionKeyRaw ? [optionKeyRaw] : []
    let optionFreeze: ReturnType<typeof freezeSharedAcceptedOptions> = null
    let acceptedOptionLabel: string | null = null
    if (estimateOptions.length >= 2) {
      const verdict = isValidSharedEstimateSelection(estimateOptions, selectedKeys)
      if (!verdict.ok) {
        return new Response(
          JSON.stringify({ error: sharedEstimateSelectionProblemMessage(estimateOptions, verdict.reason), code: verdict.reason }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        )
      }
      optionFreeze = freezeSharedAcceptedOptions(estimateOptions, selectedKeys)
      if (!optionFreeze) {
        return new Response(JSON.stringify({ error: 'That option is no longer offered on this estimate.', code: 'option_unknown' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
      const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(
        optionFreeze.total_cents / 100,
      )
      acceptedOptionLabel = `${describeSharedEstimateSelection(estimateOptions, selectedKeys).label} · ${money}`
    }

    const ua = req.headers.get('user-agent') ?? null
    const ipRaw = clientIpFromRequest(req)
    const nowIso = new Date().toISOString()

    const baseUpdate = {
      status: 'customer_accepted' as const,
      acceptor_consented_at: nowIso,
      acceptor_ip: ipRaw,
      acceptor_user_agent: ua,
      ...(optionFreeze
        ? {
            line_items_snapshot: optionFreeze.line_items_snapshot,
            total_cents: optionFreeze.total_cents,
            accepted_option_key: optionFreeze.accepted_option_key,
            accepted_option_keys: optionFreeze.accepted_option_keys,
          }
        : {}),
    }

    const updatePayload = hasSig
      ? {
          ...baseUpdate,
          acceptor_printed_name: printedName,
          acceptor_signature_storage_path: storagePath,
        }
      : {
          ...baseUpdate,
          acceptor_printed_name: printedName,
          acceptor_signature_storage_path: null,
        }

    const { data: updatedRows, error: updErr } = await admin
      .from('estimates')
      .update(updatePayload)
      .eq('id', row.id)
      .eq('status', 'sent')
      .select('id, acceptor_signature_storage_path')

    if (updErr) {
      console.error(updErr)
      if (storagePath) {
        await admin.storage.from(SIGNATURE_BUCKET).remove([storagePath])
      }
      return new Response(JSON.stringify({ error: 'Could not save acceptance' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const updated = updatedRows?.[0] ?? null
    if (!updated) {
      if (storagePath) {
        await admin.storage.from(SIGNATURE_BUCKET).remove([storagePath])
      }
      return new Response(
        JSON.stringify({ error: 'Estimate was already accepted or is no longer available to accept' }),
        {
          status: 409,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      )
    }

    if (hasSig && !updated.acceptor_signature_storage_path?.trim()) {
      if (storagePath) {
        await admin.storage.from(SIGNATURE_BUCKET).remove([storagePath])
      }
      console.error('accept-estimate: signature upload succeeded but DB path missing after update', {
        estimateId: row.id,
      })
      return new Response(JSON.stringify({ error: 'Could not save signature on estimate' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // sent -> customer_accepted audit: DB trigger estimates_audit_customer_accepted_trigger (same txn as UPDATE).

    // The thread's line for the accept (v2.5705, punch list #139): once per estimate, best effort.
    await writeEstimateThreadLine(admin, { estimateId: row.id, eventType: 'public_accept_submitted', metadata: { had_signature: hasSig } })

    // v2.3100: the consent words, verbatim, beside the signature (best-effort; the row stamp above is the act).
    await recordEsignConsent(admin, {
      recordType: 'estimate',
      recordId: row.id,
      consent: parseEsignConsent(body.esignConsent),
      printedName,
      method: hasSig ? 'draw' : 'type',
      consentedAt: nowIso,
      ip: ipRaw,
      userAgent: ua,
    })

    try {
      await notifySignedAgreement({
        admin,
        kind: 'estimate',
        estimateId: row.id,
        masterUserId: row.master_user_id,
        extraRecipientIds: row.accept_notify_user_ids,
        origin: (Deno.env.get('ESTIMATE_PUBLIC_ORIGIN') ?? 'https://clicktooling.com').replace(/\/$/, ''),
        email: {
          estimateNumber: row.estimate_number,
          title: row.title ?? '',
          projectAddress: (row as { for_address?: string | null }).for_address ?? null,
          customerName: null,
          signerName: printedName,
          optionName: acceptedOptionLabel ?? null,
          // v2.3793: total_cents was never selected, so every notice said $0; a chosen option's frozen total wins.
          totalCents: Number(optionFreeze?.total_cents ?? row.total_cents ?? 0),
        },
      })
    } catch (notifyErr) {
      console.error('accept-estimate: notify staff failed (non-fatal)', notifyErr)
    }

    // Punch list #494: a signed change order tells the people on its job, each through their Push me hours. Any other
    // paper tells nobody here. Best effort: the signature above is the act, and the sender never throws.
    try {
      await notifyChangeOrderSigned(admin, row.id, webPushSender(admin, 'accept-estimate'))
    } catch (changeErr) {
      console.error('accept-estimate: telling the job’s people failed (non-fatal)', changeErr)
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (e) {
    console.error(e)
    return new Response(JSON.stringify({ error: 'Internal error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
