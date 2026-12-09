import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { gcPageAnswer, gcPagePhotoSign } from '../_shared/startChecksPortal.ts'
import { gcPaperPropose } from '../_shared/portalJobPaperPropose.ts'
import { gcBuilderPicks } from '../_shared/documentBuilderPicks.ts'
import { askProblem } from '../_shared/stageAsk.ts'
import { gcPortalStages, loadGcStageInputs, type GcStageAdmin } from '../_shared/gcStages.ts'
import { todayYmdInAppTz } from '../_shared/appTimeZone.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { sendEmailViaResend } from '../_shared/resendSendEmail.ts'
import { portalRequestStaffEmail } from '../_shared/portalRequestStaffEmail.ts'
import { resolvePortalCustomerPhone } from '../_shared/portalCustomerPhone.ts'
import { owedJobIdsForViewer, PORTAL_OPEN_INVOICE_STATUS } from '../_shared/portalBillMembership.ts'
import { statementRoleFor } from '../_shared/billVisibility.ts'
import { PROMISE_MAX_PER_HOUR, promiseDateProblem } from '../_shared/portalPromise.ts'
import { bytesSha256Hex, CONTRACT_FILE_CHANGED_WORDS, gcContractSignWords, gcPortalOwns, gcPortalRefusalWords, parseContractSign } from '../_shared/gcPortal.ts'
import { parseEsignConsent, recordEsignConsent } from '../_shared/esignConsent.ts'
import { clientIpFromEdgeRequest } from '../_shared/clientIpFromEdgeRequest.ts'
import { signaturePngOf } from '../_shared/gcTradeSubmit.ts'
import { PORTAL_LINE_MAX, writePortalLine } from '../_shared/gcPortalThread.ts'
import { tellOfGcChangeOrderSigned } from '../_shared/jobChangeDoor.ts'
import { webPushSender } from '../_shared/webPushSend.ts'

/**
 * Portal request intake (portal train PR 2): a customer/GC submits a
 * "request a visit" or "ask us to bid" form from the no-login portal page.
 * Validates + rate-limits per portal link, writes a dispatch_requests row
 * (details in pending_payload, job linked when picked), then triggers the
 * existing notify-dispatch-request fan-out.
 */

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

const MAX_PER_HOUR = 5

/**
 * Push fan-out for a freshly inserted request. Best-effort: the row is already
 * in the inbox. Carries the service key so the notify function treats this as
 * an internal caller (there is no customer session to speak of).
 */
async function notifyInbox(inbox: 'dispatch' | 'estimator', requestId: string): Promise<void> {
  const fn = inbox === 'estimator' ? 'notify-estimator-request' : 'notify-dispatch-request'
  const body = inbox === 'estimator' ? { estimator_request_id: requestId } : { dispatch_request_id: requestId }
  try {
    await fetch(`${Deno.env.get('SUPABASE_URL')!}/functions/v1/${fn}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!}`,
      },
      body: JSON.stringify(body),
    })
  } catch (e) {
    console.error(`${fn} call failed`, e)
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405)
  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
    if (!body) return jsonResponse({ error: 'Bad request' }, 400)

    // Honeypot: real customers never fill a field their browser hides.
    if (typeof body.website === 'string' && body.website.trim() !== '') {
      return jsonResponse({ ok: true })
    }

    const token = typeof body.token === 'string' ? body.token.trim() : ''
    const kind =
      body.kind === 'bid' ? 'bid'
      : body.kind === 'visit' ? 'visit'
      : body.kind === 'stage_window' ? 'stage_window'
      : body.kind === 'payment_promise' ? 'payment_promise'
      : body.kind === 'share_bill_ask' ? 'share_bill_ask'
      : body.kind === 'gc_change_order_answer' ? 'gc_change_order_answer'
      : body.kind === 'gc_accept_work' ? 'gc_accept_work'
      : body.kind === 'gc_owner_contract_sign' ? 'gc_owner_contract_sign'
      : body.kind === 'portal_message' ? 'portal_message'
      : body.kind === 'start_check_answer' ? 'start_check_answer'
      : body.kind === 'start_check_photo' ? 'start_check_photo'
      : body.kind === 'job_paper_proposal' ? 'job_paper_proposal'
      : body.kind === 'builder_picks' ? 'builder_picks'
      : null
    const description = typeof body.description === 'string' ? body.description.trim() : ''
    const availability = typeof body.availability === 'string' ? body.availability.trim().slice(0, 300) : ''
    const phone = typeof body.phone === 'string' ? body.phone.trim().slice(0, 40) : ''
    const plansLink = typeof body.plansLink === 'string' ? body.plansLink.trim().slice(0, 500) : ''
    const jobId = typeof body.jobId === 'string' && /^[0-9a-f-]{36}$/.test(body.jobId) ? body.jobId : null

    if (!token || token.length < 16 || token.length > 128 || !kind) {
      return jsonResponse({ error: 'Bad request' }, 400)
    }
    const gcPress = kind === 'gc_change_order_answer' || kind === 'gc_accept_work' || kind === 'gc_owner_contract_sign'
    const startCheck = kind === 'start_check_answer' || kind === 'start_check_photo'
    if (kind !== 'stage_window' && kind !== 'payment_promise' && kind !== 'share_bill_ask' && kind !== 'portal_message' && kind !== 'job_paper_proposal' && kind !== 'builder_picks' && !gcPress && !startCheck && (description.length < 5 || description.length > 2000)) {
      return jsonResponse({ error: 'Please tell us a little more about what you need (a sentence or two).' }, 400)
    }
    if (plansLink && !/^https:\/\//.test(plansLink)) {
      return jsonResponse({ error: 'The plans link must start with https://' }, 400)
    }

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false },
    })

    let { data: link } = await admin
      .from('customer_portal_links')
      .select('id, customer_id, audience, created_by, revoked_at')
      .eq('token', token)
      .maybeSingle()
    if (!link) {
      const tokenHash = await sha256Hex(token)
      link = (await admin
        .from('customer_portal_links')
        .select('id, customer_id, audience, created_by, revoked_at')
        .eq('token_hash', tokenHash)
        .maybeSingle()).data
    }
    if (!link || link.revoked_at) {
      return jsonResponse({ error: 'This link is no longer active. Please contact our office.' }, 404)
    }

    // ── start_check_answer / start_check_photo (punch list #382, PR 9): the GC ticks what is ready before a stage,
    // adds a photo, or gives the day it will be ready. Held to what their page shows right now; no line to Dispatch. ──
    if (startCheck) {
      const reply = kind === 'start_check_photo' ? await gcPagePhotoSign(admin, link, jobId, body) : await gcPageAnswer(admin, link, jobId, body)
      return jsonResponse(reply.json, reply.status)
    }

    // ── job_paper_proposal (punch list #389, step 6): the GC proposes a stricter setting for a job's paper. It changes
    // no paper and waits for the office. The database holds it to their own job and to stricter only; no line to Dispatch. ──
    if (kind === 'job_paper_proposal') {
      const reply = await gcPaperPropose(admin, link, body)
      return jsonResponse(reply.json, reply.status)
    }

    // ── builder_picks (punch list #404, step 10): the GC sends the levels they picked in a walked builder. It sets nothing:
    // a row lands for the office to read. Held to their own send, the live revision and a builder that lets picks be
    // sent (`_shared/documentBuilderPicks.ts`); no line to Dispatch and no email. ──
    if (kind === 'builder_picks') {
      const reply = await gcBuilderPicks(admin, link, body)
      return jsonResponse(reply.json, reply.status)
    }

    // ── payment_promise (Their Word PR 2): the customer names their own pay-by date ──
    // One promise event per open-bill job the link can see, source 'customer';
    // the office's chips flip to "✓ Promised … · customer". No inbox row — the
    // Billed row is where the office reads it. Its own rate limit (promises
    // per customer per hour) since nothing lands in dispatch_requests.
    if (kind === 'payment_promise') {
      const date = typeof body.date === 'string' ? body.date.trim() : ''
      const note = typeof body.note === 'string' ? body.note.trim().slice(0, 300) : ''
      const todayYmd = todayYmdInAppTz()
      const problem = promiseDateProblem(date, todayYmd)
      if (problem) return jsonResponse({ error: problem }, 400)

      const hourAgoIso = new Date(Date.now() - 3600_000).toISOString()
      const { count: recentPromises } = await admin
        .from('job_payment_promises')
        .select('id', { count: 'exact', head: true })
        .eq('customer_id', link.customer_id)
        .eq('source', 'customer')
        .gte('created_at', hourAgoIso)
      if ((recentPromises ?? 0) >= PROMISE_MAX_PER_HOUR) {
        return jsonResponse({ error: 'We have your date — thank you. If it changes again, please call our office.' }, 429)
      }

      // The same job scope the statement shows (customer-portal's rule).
      // Who pays (v2.3346): a promise covers the jobs this viewer actually owes
      // on — the job rule + each open bill's pick, the same test the statement uses.
      // A job an in kind deal pays is not in the scope (v2.8314, punch list #301): its bill is scheduled, not owed.
      const jobSelect = 'id, status, customer_id, gc_customer_id, bill_to_party, in_kind_arrangement_id'
      type ScopeJob = { id: string; status: string | null; customer_id: string | null; gc_customer_id: string | null; bill_to_party: string | null; in_kind_arrangement_id: string | null }
      let jobs: ScopeJob[] = []
      if (link.audience === 'all') {
        const { data } = await admin
          .from('jobs_ledger')
          .select(jobSelect)
          .or(`customer_id.eq.${link.customer_id},gc_customer_id.eq.${link.customer_id}`)
          .limit(500)
        jobs = (data ?? []) as ScopeJob[]
      } else {
        const col = link.audience === 'gc' ? 'gc_customer_id' : 'customer_id'
        const { data } = await admin.from('jobs_ledger').select(jobSelect).eq(col, link.customer_id).limit(500)
        jobs = (data ?? []) as ScopeJob[]
      }
      const { data: scopeInvRaw } = jobs.length
        ? await admin
            .from('jobs_ledger_invoices')
            .select('job_id, bill_to_party, bill_to_email')
            .in('job_id', jobs.map((j) => j.id))
            .eq('status', PORTAL_OPEN_INVOICE_STATUS)
        : { data: [] }
      const promiseJobIds = owedJobIdsForViewer(jobs.filter((j) => !j.in_kind_arrangement_id), (scopeInvRaw ?? []) as Array<{ job_id: string; bill_to_party: string | null; bill_to_email: string | null }>, link.customer_id)
      if (promiseJobIds.length === 0) {
        return jsonResponse({ error: 'Nothing is open on your account right now — thank you!' }, 400)
      }

      const { data: result, error: rpcErr } = await admin.rpc('add_customer_payment_promise', {
        p_customer_id: link.customer_id,
        p_job_ids: promiseJobIds,
        p_date: date,
        p_note: note || null,
      })
      if (rpcErr) {
        console.error('add_customer_payment_promise failed', rpcErr)
        return jsonResponse({ error: 'We could not save that date. Please try again, or call our office.' }, 500)
      }
      const jobsPromised = (result as { jobs?: number } | null)?.jobs ?? promiseJobIds.length
      console.log(JSON.stringify({ event: 'portal_payment_promise', customer_id: link.customer_id, jobs: jobsPromised, date }))
      return jsonResponse({ ok: true, promisedYmd: date, jobs: jobsPromised })
    }

    // ── GC mode, the Board's B6-d-iii: the customer signs our contract on a GC job we won, as O7c's presses go. The send
    // is the link's customer's own; the e-sign consent comes first; the file's bytes must still be the ones the send
    // hashed (the database cannot read them, so this is what binds the signature to the file they read); a drawn
    // signature is stored before the database's
    // function (gc_customer_sign_owner_contract, the service role only) and taken back if it refuses; then the e-sign
    // ledger row at the time it returns, as the trade's statement of work keeps it. A link for a general contractor
    // never shows a GC job of ours, so it signs none. No inbox row: the office reads it in the customer's window.
    if (kind === 'gc_owner_contract_sign') {
      if (link.audience === 'gc') return jsonResponse({ error: 'That contract is not on your account.' }, 404)
      const parsed = parseContractSign(body)
      if (!parsed.ok) return jsonResponse({ error: parsed.error }, 400)
      const consent = parseEsignConsent(parsed.consent)
      if (!consent) return jsonResponse({ error: 'Tick the box to agree to sign electronically.' }, 400)
      const { data: send } = await admin.from('gc_owner_contract_sends').select('id, project_id, file_path, file_sha256').eq('id', parsed.sendId).maybeSingle()
      const { data: project } = send ? await admin.from('projects').select('customer_id').eq('id', (send as { project_id: string }).project_id).maybeSingle() : { data: null }
      if (!send || !gcPortalOwns(project as { customer_id: string | null } | null, link.customer_id)) {
        return jsonResponse({ error: 'That contract is not on your account.' }, 404)
      }
      const { data: file, error: fileErr } = await admin.storage.from('gc-owner-contracts').download((send as { file_path: string }).file_path)
      if (fileErr || !file) {
        console.error('gc_owner_contract_sign: the contract file was not read', fileErr)
        return jsonResponse({ error: 'The contract file could not open just now. Please call our office.' }, 500)
      }
      if ((await bytesSha256Hex(await file.arrayBuffer())) !== (send as { file_sha256: string }).file_sha256) {
        return jsonResponse({ error: CONTRACT_FILE_CHANGED_WORDS }, 409)
      }
      const png = parsed.png ? signaturePngOf(parsed.png) : null
      if (parsed.png && !png) return jsonResponse({ error: 'Draw your signature again, or type your name instead.' }, 400)
      const ip = clientIpFromEdgeRequest(req)
      const userAgent = req.headers.get('user-agent')
      let signaturePath: string | null = null
      if (png) {
        signaturePath = `gc-owner-contracts/${parsed.sendId}/${crypto.randomUUID()}.png`
        const { error: upErr } = await admin.storage.from('contract-signer-signatures').upload(signaturePath, png, { contentType: 'image/png', upsert: false })
        if (upErr) {
          console.error('gc_owner_contract_sign: the signature was not stored', upErr)
          return jsonResponse({ error: 'Something went wrong. Please try again, or call our office.' }, 500)
        }
      }
      const { data: consentedAt, error: rpcErr } = await admin.rpc('gc_customer_sign_owner_contract', {
        p_customer_id: link.customer_id,
        p_send_id: parsed.sendId,
        p_printed_name: parsed.printedName,
        p_signature_path: signaturePath,
        p_ip: ip,
        p_user_agent: userAgent,
      })
      if (rpcErr) {
        if (signaturePath) await admin.storage.from('contract-signer-signatures').remove([signaturePath])
        return jsonResponse({ error: gcContractSignWords(rpcErr.message ?? '') }, 409)
      }
      // Best-effort, as every signing function keeps it: the send's own stamp is the act, this row is the words.
      await recordEsignConsent(admin, {
        recordType: 'gc_owner_contract',
        recordId: parsed.sendId,
        consent,
        printedName: parsed.printedName,
        method: png ? 'draw' : 'type',
        consentedAt: String(consentedAt),
        ip,
        userAgent,
      })
      console.log(JSON.stringify({ event: 'portal_gc_owner_contract_sign', customer_id: link.customer_id, send_id: parsed.sendId }))
      return jsonResponse({ ok: true, signedOn: todayYmdInAppTz() })
    }

    // ── GC mode, Owner Billing O7c (v2.5025): the customer of a GC job we build answers a change order, or accepts the
    // work. Each is the link's customer's own project, and each goes through the database's function as the service
    // role with how = 'portal', on today. A change order is answered once and the work accepted once, so the database
    // limits them. No inbox row: the office sees the answer in Change orders and Closeout.
    // A line from their page (Messages cut 8e): it lands in their thread on the page's contact, tied to the job of the
    // page they wrote on, written by the service role (`_shared/gcPortalThread.ts`). The office reads it there as it
    // reads a text. No inbox row and no email: the thread is where it lands.
    if (kind === 'portal_message') {
      const text = typeof body.text === 'string' ? body.text.trim() : ''
      if (!text || text.length > PORTAL_LINE_MAX) return jsonResponse({ error: 'Write a line, up to 2,000 characters.' }, 400)
      const projectId = typeof body.projectId === 'string' && /^[0-9a-f-]{36}$/.test(body.projectId) ? body.projectId : null
      const result = await writePortalLine(admin, { customerId: link.customer_id, projectId, text })
      if (!result.ok) {
        if (result.key === 'tooMany') return jsonResponse({ error: 'That is a lot of messages this hour. Please call our office.' }, 429)
        if (result.key === 'notTheirs') return jsonResponse({ error: 'That job is not on your account.' }, 404)
        return jsonResponse({ error: 'Something went wrong. Please try again, or call our office.' }, 500)
      }
      console.log(JSON.stringify({ event: 'portal_message', customer_id: link.customer_id, project_id: projectId }))
      return jsonResponse({ ok: true, line: result.line })
    }

    if (kind === 'gc_change_order_answer' || kind === 'gc_accept_work') {
      const uuid = (v: unknown) => (typeof v === 'string' && /^[0-9a-f-]{36}$/.test(v) ? v : null)
      const note = typeof body.note === 'string' ? body.note.trim() : ''
      if (note.length > 300 || note.includes('\n')) return jsonResponse({ error: 'Keep the reason to one short line.' }, 400)
      const todayYmd = todayYmdInAppTz()
      if (kind === 'gc_change_order_answer') {
        const changeOrderId = uuid(body.changeOrderId)
        const signed = body.signed === true ? true : body.signed === false ? false : null
        if (!changeOrderId || signed === null) return jsonResponse({ error: 'Bad request' }, 400)
        const { data: co } = await admin.from('gc_change_orders').select('id, project_id').eq('id', changeOrderId).maybeSingle()
        const { data: project } = co ? await admin.from('projects').select('customer_id').eq('id', (co as { project_id: string }).project_id).maybeSingle() : { data: null }
        if (!co || !gcPortalOwns(project as { customer_id: string | null } | null, link.customer_id)) {
          return jsonResponse({ error: 'That change order is not on your account.' }, 404)
        }
        const { error: rpcErr } = await admin.rpc('gc_answer_change_order', { p_id: changeOrderId, p_signed: signed, p_on: todayYmd, p_how: 'portal', p_note: signed ? '' : note })
        if (rpcErr) return jsonResponse({ error: gcPortalRefusalWords(rpcErr.message ?? '') }, 409)
        console.log(JSON.stringify({ event: 'portal_gc_change_order_answer', customer_id: link.customer_id, change_order_id: changeOrderId, signed }))
        // Their signature changes the work, so the people of ours on the project's Pipeline job are told (punch list
        // #494, 3c): once for a job, each through their own hours. Best effort: their answer is kept whatever this does.
        if (signed) {
          try {
            const told = await tellOfGcChangeOrderSigned(admin, changeOrderId, null, webPushSender(admin, 'submit-portal-request'))
            if ('error' in told) console.error('submit-portal-request job change tell refused', told.error)
          } catch (e) {
            console.error('submit-portal-request job change tell failed', String((e as { message?: unknown } | null)?.message ?? e))
          }
        }
        return jsonResponse({ ok: true, signed })
      }
      const projectId = uuid(body.projectId)
      const byName = typeof body.byName === 'string' ? body.byName.trim().slice(0, 120) : ''
      if (!projectId) return jsonResponse({ error: 'Bad request' }, 400)
      if (!byName) return jsonResponse({ error: 'Type your name, as the one who walked the job.' }, 400)
      const { data: project } = await admin.from('projects').select('customer_id').eq('id', projectId).maybeSingle()
      if (!gcPortalOwns(project as { customer_id: string | null } | null, link.customer_id)) {
        return jsonResponse({ error: 'That job is not on your account.' }, 404)
      }
      const { error: rpcErr } = await admin.rpc('gc_record_acceptance', { p_project_id: projectId, p_on: todayYmd, p_by_name: byName, p_how: 'portal', p_note: note })
      if (rpcErr) return jsonResponse({ error: gcPortalRefusalWords(rpcErr.message ?? '') }, 409)
      console.log(JSON.stringify({ event: 'portal_gc_accept_work', customer_id: link.customer_id, project_id: projectId }))
      return jsonResponse({ ok: true, acceptedOn: todayYmd })
    }

    // Rate limit per link.
    const hourAgo = new Date(Date.now() - 3600_000).toISOString()
    // Both inboxes count (v2.3246): bid requests may land in estimator_requests.
    const recentIn = async (table: 'dispatch_requests' | 'estimator_requests') =>
      (await admin
        .from(table)
        .select('id', { count: 'exact', head: true })
        .eq('pending_payload->>portalLinkId', String(link.id))
        .gte('created_at', hourAgo)).count ?? 0
    const recent = (await recentIn('dispatch_requests')) + (await recentIn('estimator_requests'))
    if (recent >= MAX_PER_HOUR) {
      return jsonResponse({ error: 'That is a lot of requests at once — please give us an hour, or call the office.' }, 429)
    }

    const { data: customer } = await admin.from('customers').select('name').eq('id', link.customer_id).maybeSingle()
    const customerName = ((customer as { name?: string | null } | null)?.name ?? 'Customer').trim() || 'Customer'

    // Job must belong to this link's audience scope when provided.
    let jobLedgerId: string | null = null
    if (jobId) {
      const col = link.audience === 'gc' ? 'gc_customer_id' : 'customer_id'
      const { data: job } = await admin.from('jobs_ledger').select('id').eq('id', jobId).eq(col, link.customer_id).maybeSingle()
      jobLedgerId = job ? jobId : null
    }

    // ── share_bill_ask (Share this bill PR 4, v2.3378): a GC asks about a customer's
    // bill the office shared with them — bill it to us instead, or remind the owner.
    // Only a bill that is actually shared with this viewer (statementRoleFor =
    // 'shared') can be asked about; the ask is a sentence in the office's inbox,
    // never an email to the owner and never a payment.
    let shareAsk: { ask: 'bill_me' | 'remind_owner'; sentence: string; jobNumber: string; amount: number | null; ownerName: string } | null = null
    if (kind === 'share_bill_ask') {
      const ask = body.ask === 'bill_me' ? 'bill_me' : body.ask === 'remind_owner' ? 'remind_owner' : null
      const note = typeof body.note === 'string' ? body.note.trim().slice(0, 500) : ''
      if (!ask || !jobId) return jsonResponse({ error: 'Bad request' }, 400)
      const { data: jobRaw } = await admin
        .from('jobs_ledger')
        .select('id, hcp_number, click_number, job_name, job_address, status, customer_id, customer_name, gc_customer_id, bill_to_party, show_bills_to_other_party')
        .eq('id', jobId)
        .eq('gc_customer_id', link.customer_id)
        .maybeSingle()
      const j = jobRaw as {
        id: string
        hcp_number: string | null
        click_number: string | null
        job_name: string | null
        job_address: string | null
        status: string | null
        customer_id: string | null
        customer_name: string | null
        gc_customer_id: string | null
        bill_to_party: string | null
        show_bills_to_other_party: boolean | null
      } | null
      if (!j || !j.customer_id || j.customer_id === j.gc_customer_id) return jsonResponse({ error: 'That bill is not on your statement.' }, 403)
      const { data: invRaw } = await admin
        .from('jobs_ledger_invoices')
        .select('id, amount, bill_to_party, bill_to_email, shown_to_party')
        .eq('job_id', j.id)
        .eq('status', PORTAL_OPEN_INVOICE_STATUS)
      const invs = (invRaw ?? []) as Array<{ id: string; amount: number | null; bill_to_party: string | null; bill_to_email: string | null; shown_to_party: string | null }>
      const sharedLine = invs.some((inv) => statementRoleFor(j, inv, link.customer_id) === 'shared')
      const sharedShell = invs.length === 0 && j.status === 'billed' && statementRoleFor(j, null, link.customer_id) === 'shared'
      if (!sharedLine && !sharedShell) return jsonResponse({ error: 'That bill is not on your statement.' }, 403)
      const amount = typeof body.amount === 'number' && Number.isFinite(body.amount) && body.amount > 0 ? Math.round(body.amount * 100) / 100 : null
      const jobNumber = (j.hcp_number ?? '').trim() || (j.click_number ?? '').trim()
      const where = [jobNumber ? `J${jobNumber}` : null, (j.job_address ?? '').trim() || (j.job_name ?? '').trim() || null].filter(Boolean).join(' · ') || 'the job'
      const ownerName = (j.customer_name ?? '').trim() || 'the owner'
      const money = amount != null ? ` ($${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})` : ''
      const sentence =
        ask === 'bill_me'
          ? `${customerName} asks to be billed for ${where}${money} instead of ${ownerName}.`
          : `${customerName} asks us to remind ${ownerName} about ${where}${money}.`
      shareAsk = { ask, sentence: note ? `${sentence} Note: ${note}` : sentence, jobNumber, amount, ownerName }
      jobLedgerId = j.id
    }

    // Attribution: configured portal inbox user, else whoever minted the link,
    // ── stage_window (v2.2934): the GC asks for other dates on an offered stage ──
    if (kind === 'stage_window') {
      if (link.audience !== 'gc' && link.audience !== 'all') return jsonResponse({ error: 'Not found' }, 404)
      const stageId = typeof body.stageId === 'string' && /^[0-9a-f-]{36}$/.test(body.stageId) ? body.stageId : null
      const start = typeof body.start === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.start) ? body.start : null
      const end = typeof body.end === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.end) ? body.end : null
      const note = typeof body.note === 'string' ? body.note.trim().slice(0, 500) : ''
      if (!stageId || !start || !end) return jsonResponse({ error: 'Pick both days.' }, 400)
      const todayYmd = todayYmdInAppTz()
      const problem = askProblem(start, end, todayYmd)
      if (problem) return jsonResponse({ error: problem }, 400)
      // The window by id (bundles are gone since the eye became the record — v2.3132 / the offered-columns retirement).
      const { data: winRaw } = await admin
        .from('job_stage_windows')
        .select('id, job_id, fixture_id, window_start, window_end, fixture:fixture_id(name), job:job_id(hcp_number, gc_customer_id, gc_shares_stage_dates)')
        .eq('id', stageId)
      const wins = (winRaw ?? []) as Array<{ id: string; job_id: string; fixture: { name: string | null } | { name: string | null }[] | null; job: { hcp_number: string | null; gc_customer_id: string | null; gc_shares_stage_dates: boolean } | { hcp_number: string | null; gc_customer_id: string | null; gc_shares_stage_dates: boolean }[] | null }>
      const jobOf = (w: (typeof wins)[number]) => (Array.isArray(w.job) ? w.job[0] ?? null : w.job)
      const mine = wins.filter((w) => jobOf(w)?.gc_customer_id === link.customer_id && jobOf(w)?.gc_shares_stage_dates === true)
      if (mine.length === 0) return jsonResponse({ error: 'Not found' }, 404)
      // Stage Plan PR 5: only the NEXT stage of the sequence can be asked about — the one the
      // portal card carries the link on. Same plan, same rule, server-side.
      {
        const inputs = await loadGcStageInputs(admin as unknown as GcStageAdmin, [mine[0]!.job_id])
        const out = gcPortalStages({ ...inputs.byJob(mine[0]!.job_id), todayYmd })
        if (!out.askWindowId || !mine.some((w) => w.id === out.askWindowId)) {
          return jsonResponse({ error: 'Only the next stage can be moved. Call the office about the others.' }, 400)
        }
      }
      const nowIso = new Date().toISOString()
      const { error: askErr } = await admin
        .from('job_stage_windows')
        .update({ asked_start: start, asked_end: end, asked_note: note || null, asked_at: nowIso, answered_at: null, answer: null, answer_note: null })
        .in('id', mine.map((w) => w.id))
      if (askErr) {
        console.error('stage ask write failed', askErr)
        return jsonResponse({ error: 'Something went wrong. Please try again.' }, 500)
      }
      const names = mine.map((w) => { const f = Array.isArray(w.fixture) ? w.fixture[0] ?? null : w.fixture; return (f?.name ?? '').trim() || 'a stage' }).join(' + ')
      const hcp = (jobOf(mine[0]!)?.hcp_number ?? '').trim()
      const { data: setting } = await admin.from('app_settings').select('value_text').eq('key', 'portal_requests_from_user_id').maybeSingle()
      let fromUserId = ((setting as { value_text?: string | null } | null)?.value_text ?? '').trim() || (link.created_by ?? '')
      if (!fromUserId) {
        const { data: dev } = await admin.from('users').select('id').eq('role', 'dev').order('created_at').limit(1).maybeSingle()
        fromUserId = (dev as { id?: string } | null)?.id ?? ''
      }
      if (fromUserId) {
        const { data: cust } = await admin.from('customers').select('name').eq('id', link.customer_id).maybeSingle()
        const gcName = ((cust as { name?: string | null } | null)?.name ?? '').trim() || 'The GC'
        const { data: inserted } = await admin
          .from('dispatch_requests')
          .insert({
            from_user_id: fromUserId,
            title: `${gcName} asks for ${names} ${start} → ${end}${hcp ? ` on #${hcp}` : ''}${note ? `: ${note.slice(0, 120)}` : ''}`,
            links: [],
            job_ledger_id: mine[0]!.job_id,
            bid_id: null,
            reference_summary: hcp ? `#${hcp} · ${names}` : names,
            pending_action: 'gc_stage_ask',
            // A GC asking for other dates is a customer waiting on an answer (v2.3246).
            priority: 'high',
            pending_payload: { source: 'customer_portal', kind: 'gc_stage_ask', portalLinkId: link.id, audience: link.audience, customerId: link.customer_id, stageWindowIds: mine.map((w) => w.id), start, end, note: note || null, gcName, phone: await resolvePortalCustomerPhone(admin, link.customer_id), phoneSource: 'on_file' },
          })
          .select('id')
          .single()
        const id = (inserted as { id?: string } | null)?.id
        if (id) await notifyInbox('dispatch', id)
      }
      return jsonResponse({ ok: true })
    }

    // else the first dev (dispatch_requests.from_user_id is NOT NULL).
    let fromUserId: string | null = null
    const { data: setting } = await admin.from('app_settings').select('value_text').eq('key', 'portal_requests_from_user_id').maybeSingle()
    const configured = ((setting as { value_text?: string | null } | null)?.value_text ?? '').trim()
    if (/^[0-9a-f-]{36}$/.test(configured)) fromUserId = configured
    if (!fromUserId && link.created_by) fromUserId = link.created_by
    if (!fromUserId) {
      const { data: dev } = await admin.from('users').select('id').eq('role', 'dev').limit(1).maybeSingle()
      fromUserId = (dev as { id?: string } | null)?.id ?? null
    }
    if (!fromUserId) return jsonResponse({ error: 'Something went wrong. Please call our office.' }, 500)

    // Customer Waiting (v2.3246): the number the office will call. The typed
    // number wins; otherwise the one on file (contact_info / newest job), so
    // the inbox's Call button never hangs on an optional field.
    const phoneOnFile = await resolvePortalCustomerPhone(admin, link.customer_id)
    const reachPhone = phone || phoneOnFile || null
    const phoneSource: 'typed' | 'on_file' | null = phone ? 'typed' : phoneOnFile ? 'on_file' : null

    const kindLabel =
      kind === 'visit' ? 'asks for a visit'
      : kind === 'share_bill_ask' ? (shareAsk?.ask === 'bill_me' ? 'asks to be billed instead' : 'asks us to remind the owner')
      : 'asks for a bid'
    // The share ask's words are the sentence the function built (the GC picked a choice, not prose).
    const descriptionOut = shareAsk ? shareAsk.sentence : description
    const title = `Customer waiting — ${customerName} ${kindLabel}: ${descriptionOut.slice(0, 120)}`
    const pendingPayload = {
      source: 'portal',
      portalLinkId: link.id,
      audience: link.audience,
      kind,
      customerId: link.customer_id,
      customerName,
      description: descriptionOut,
      ...(shareAsk ? { ask: shareAsk.ask, jobNumber: shareAsk.jobNumber, amount: shareAsk.amount, ownerName: shareAsk.ownerName } : {}),
      availability: availability || null,
      phone: reachPhone,
      phoneSource,
      plansLink: plansLink || null,
    }

    // Route by kind (v2.3246): a visit is Dispatch's job; a bid is the
    // estimator's — it goes to the Estimator inbox when that group has anyone
    // in it, and falls back to Dispatch (never vanishes) when it is empty.
    let inbox: 'dispatch' | 'estimator' = 'dispatch'
    if (kind === 'bid') {
      const { count: estimators } = await admin
        .from('estimator_group_members')
        .select('user_id', { count: 'exact', head: true })
      if ((estimators ?? 0) > 0) inbox = 'estimator'
    }

    const { data: inserted, error: insErr } = await admin
      .from(inbox === 'estimator' ? 'estimator_requests' : 'dispatch_requests')
      .insert({
        from_user_id: fromUserId,
        title,
        job_ledger_id: jobLedgerId,
        priority: 'high',
        pending_payload: pendingPayload,
      })
      .select('id')
      .single()
    if (insErr || !inserted) {
      console.error('submit-portal-request insert failed', insErr)
      return jsonResponse({ error: 'Something went wrong. Please call our office.' }, 500)
    }

    // Fire-and-forget the inbox's push fan-out. The notify functions accept
    // the service key as a trusted internal caller (v2.3246) — before that
    // this call carried no bearer and was refused with 401 every time.
    await notifyInbox(inbox, (inserted as { id: string }).id)

    // Email the configured "Portal requests" stream (portal train PR 3):
    // app_settings.portal_request_email_recipients_v1 = JSON array of user
    // ids (the paid-stream v1 format). Best-effort — the request is already
    // safely in the dispatch inbox.
    try {
      const resendApiKey = Deno.env.get('RESEND_API_KEY')
      if (resendApiKey) {
        const { data: recRow } = await admin
          .from('app_settings')
          .select('value_text')
          .eq('key', 'portal_request_email_recipients_v1')
          .maybeSingle()
        let recipientIds: string[] = []
        try {
          const parsed = JSON.parse(((recRow as { value_text?: string | null } | null)?.value_text ?? '[]'))
          if (Array.isArray(parsed)) recipientIds = parsed.filter((x): x is string => typeof x === 'string')
        } catch {
          recipientIds = []
        }
        if (recipientIds.length > 0) {
          const { data: usersRaw } = await admin.from('users').select('id, email').in('id', recipientIds)
          const emails = ((usersRaw ?? []) as Array<{ email: string | null }>)
            .map((u) => (u.email ?? '').trim())
            .filter((e) => e.includes('@'))
          const lines = [
            `${customerName} sent a ${kindLabel} from their portal.`,
            '',
            `What they wrote: ${description}`,
            availability ? `Best days & times: ${availability}` : null,
            phone ? `Phone: ${phone}` : null,
            plansLink ? `Plans: ${plansLink}` : null,
            jobLedgerId ? 'Linked to one of their jobs (see the dispatch item).' : null,
            '',
            'The request is in the dispatch inbox in ClickTooling.',
          ].filter((l): l is string => l != null)
          // v2.4142: the words live in _shared/portalRequestStaffEmail.ts so What the team sees can show them.
          const mail = portalRequestStaffEmail({ kindLabel, customerName, lines })
          for (const to of emails) {
            await sendEmailViaResend(to, mail.subject, mail.text, mail.html, resendApiKey)
          }
        }
      }
    } catch (e) {
      console.error('portal request email failed', e)
    }

    return jsonResponse({ ok: true })
  } catch (e) {
    console.error('submit-portal-request error', e)
    return jsonResponse({ error: 'Something went wrong. Please try again.' }, 500)
  }
})
