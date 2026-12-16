import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { logEmailSendBestEffort } from '../_shared/logEmailSend.ts'
import { fileSentEmailBestEffort } from '../_shared/fileSentCopy.ts'
import { writeEstimateSentEmailLine } from '../_shared/estimateSentEmailLine.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import {
  ESTIMATE_EXPERIENCE_APP_KEY_LIST,
  parseEstimateCustomerExperienceSnapshot,
  resolveEstimateCustomerExperience,
  serializableSnapshot,
} from '../_shared/estimateCustomerExperience.ts'
import { brandImageAbsoluteUrl, parseAcceptHeaderBrandForEmail } from '../_shared/estimateEmailBrandImage.ts'
import { buildEstimateLetterheadEmail, estimateEmailCompanyName } from '../_shared/estimateEmailLetterhead.ts'
import { APP_CALENDAR_TZ } from '../_shared/appTimeZone.ts'
import { buildCustomerAttachmentSentPayload } from '../_shared/estimateCustomerAttachment.ts'
import { EMAIL_FROM } from '../_shared/emailFrom.ts'
import { isFixtureAccount, isWalkTester, kitDoorVerdict } from '../_shared/gcKernels/lib/walk/kitDoor.ts'
import { loadWalkKit } from '../_shared/walkKit.ts'
import { mailboxWithName } from '../_shared/mailboxWithName.ts'
import { normalizeSharedEstimateOptions, sharedEstimateOptionTotalCents } from '../_shared/estimateOptions.ts'
import {
  ESTIMATE_REMAIL_NO_LINK_MESSAGE,
  canResendEstimateLink,
  estimateLinkResendBlockMessage,
  findEstimateAcceptUrl,
  rewriteEstimateAcceptUrl,
} from '../_shared/estimateLinkResend.ts'
import { refuseArchivedCaller } from '../_shared/refuseArchivedCaller.ts'
import { ESTIMATE_EMAIL_REFUSED_CODE, estimateEmailRefusedWords } from '../_shared/estimateEmailRefused.ts'

async function sha256HexFromString(value: string): Promise<string> {
  const data = new TextEncoder().encode(value)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

function randomUrlToken(): string {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

async function sendEmailViaResend(
  to: string,
  subject: string,
  textPlain: string,
  htmlBody: string,
  resendApiKey: string,
  from: string,
  replyTo: string | null,
): Promise<{ success: boolean; error?: string; resendEmailId?: string | null }> {
  const resendResponse = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      html: htmlBody,
      text: textPlain,
      ...(replyTo ? { reply_to: replyTo } : {}),
    }),
  })
  if (!resendResponse.ok) {
    const errorData = await resendResponse.json().catch(() => ({} as { message?: string }))
    return { success: false, error: errorData.message || `Resend ${resendResponse.status}` }
  }
  const sent = (await resendResponse.json().catch(() => ({}))) as { id?: string }
  await logEmailSendBestEffort({ resendEmailId: sent.id ?? null, to: [to], from, subject })
  return { success: true, resendEmailId: sent.id ?? null }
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
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }
    const token = authHeader.replace(/^Bearer\s+/i, '')
    if (!token) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseAnon = Deno.env.get('SUPABASE_ANON_KEY')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    if (!serviceKey) {
      return new Response(JSON.stringify({ error: 'Server misconfigured' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const userClient = createClient(supabaseUrl, supabaseAnon, {
      global: { headers: { Authorization: authHeader } },
    })
    const { data: { user }, error: authError } = await userClient.auth.getUser(token)
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // A real account sends (punch list #142 PR 5; README found item 4): a View-as sample, a twin or a training
    // account that can read a draft could otherwise send it to a real customer. The one training account let
    // through is the walk kit's tester, at the kit's own estimate and address alone (checked once the address is
    // known, below).
    const admin = createClient(supabaseUrl, serviceKey)
    const archivedRefusal = await refuseArchivedCaller(admin, user?.id, corsHeaders)
    if (archivedRefusal) return archivedRefusal
    const { data: who } = await admin
      .from('users')
      .select('id, name, email, read_only, is_sample, is_digital_twin, is_walk_tester')
      .eq('id', user.id)
      .maybeSingle()
    if (!who || isFixtureAccount(who)) {
      return new Response(JSON.stringify({ error: 'Only a real account sends an estimate', code: 'not_a_real_account' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }
    const tester = isWalkTester(who)
    if (!tester && who.read_only) {
      return new Response(JSON.stringify({ error: 'A training account cannot send an estimate', code: 'read_only' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // mode 'resend' (J17-F2/N3): re-mint the token on an already-sent estimate and mail the
    // stored email again. `customer_email` is optional there — the row's address is the default.
    // mode 'remail' (v2.5997, punch list #206 PR 4): the stored letter again with the SAME link,
    // recovered from the letter on record — after Extend good-through, so the customer reads the
    // new date and every copy of the link they hold keeps working. Nothing on the row moves.
    const body = (await req.json()) as {
      estimate_id?: string
      customer_email?: string
      public_origin?: string
      mode?: 'send' | 'resend' | 'remail'
    }
    const { estimate_id, public_origin } = body
    const isResend = body.mode === 'resend'
    const isRemail = body.mode === 'remail'
    const again = isResend || isRemail
    const requestedEmail = body.customer_email?.trim() ?? ''
    if (!estimate_id || (!again && !requestedEmail)) {
      return new Response(JSON.stringify({ error: 'estimate_id and customer_email required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (requestedEmail && !emailRegex.test(requestedEmail)) {
      return new Response(JSON.stringify({ error: 'Invalid email' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const { data: est, error: selErr } = await userClient
      .from('estimates')
      .select(
        'id, customer_id, job_ledger_id, bid_id, title, status, sent_at, customer_email, bid_room_id, customer_experience_sent, line_items_snapshot, terms_snapshot, total_cents, estimate_number, customer_experience_overrides, accept_header_brand, customer_attachment_url, customer_attachment_label, doc_kind, options_snapshot, valid_until, for_address',
      )
      .eq('id', estimate_id)
      .single()

    if (selErr || !est) {
      return new Response(JSON.stringify({ error: 'Estimate not found or access denied' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }
    if (again) {
      const verdict = canResendEstimateLink(est.status, (est as { sent_at?: string | null }).sent_at, new Date(), {
        validUntil: (est as { valid_until?: string | null }).valid_until ?? null,
        inBidRoom: Boolean((est as { bid_room_id?: string | null }).bid_room_id),
      })
      if (!verdict.ok) {
        return new Response(JSON.stringify({ error: estimateLinkResendBlockMessage(verdict.reason), code: verdict.reason }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
    } else if (est.status !== 'draft') {
      // The press always answers (v2.5681, punch list #133): a first-send on a sent row names itself, with the
      // first send's time, so the sheet can offer the resend instead of a dead end. Other statuses say which.
      const sentAt = (est as { sent_at?: string | null }).sent_at ?? null
      const already = est.status === 'sent' && sentAt
      return new Response(
        JSON.stringify(
          already
            ? { error: 'This estimate already went to the customer.', code: 'already_sent', sent_at: sentAt }
            : { error: 'Only draft estimates can be sent', code: 'not_draft', estimate_status: est.status },
        ),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      )
    }
    const customer_email = requestedEmail || String((est as { customer_email?: string | null }).customer_email ?? '').trim()
    if (!customer_email || !emailRegex.test(customer_email)) {
      return new Response(JSON.stringify({ error: 'This estimate has no customer email on record to resend to' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }
    // The walk tester's only way past training mode: the kit exists, this is its estimate, and it goes to its address.
    if (tester) {
      const verdict = kitDoorVerdict(who, await loadWalkKit(admin), { kind: 'estimate', estimateId: estimate_id, customerEmail: customer_email })
      if (!verdict.ok) {
        return new Response(JSON.stringify({ error: verdict.words, code: verdict.refused }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
    }

    const origin =
      (typeof public_origin === 'string' && public_origin.startsWith('http') ? public_origin : null)
        ?? Deno.env.get('ESTIMATE_PUBLIC_ORIGIN')
        ?? 'https://pipetooling.github.io'

    // A resend mails the copy the customer already saw (the stored snapshot) with only the accept
    // URL swapped — never a rebuild from today's templates. Rows without a parseable snapshot
    // (pre-snapshot sends) fall back to resolving from current settings, same as a first send.
    // A remail mails that copy untouched: its body holds the live link, and the row keeps its hash.
    const storedSnapshot = again
      ? parseEstimateCustomerExperienceSnapshot((est as { customer_experience_sent?: unknown }).customer_experience_sent)
      : null
    const storedUrl = isRemail && storedSnapshot ? findEstimateAcceptUrl(storedSnapshot.emailBody) : null
    if (isRemail && !storedUrl) {
      return new Response(JSON.stringify({ error: ESTIMATE_REMAIL_NO_LINK_MESSAGE, code: 'no_stored_link' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const rawToken = isRemail ? null : randomUrlToken()
    const tokenHash = rawToken ? await sha256HexFromString(rawToken) : null
    const expiresAt = new Date(Date.now() + 14 * 86400000).toISOString()
    const acceptUrl = storedUrl ?? `${origin.replace(/\/$/, '')}/estimate/accept?t=${encodeURIComponent(rawToken ?? '')}`

    const { data: appRows } = await admin
      .from('app_settings')
      .select('key, value_text')
      .in('key', ESTIMATE_EXPERIENCE_APP_KEY_LIST)

    const resolved = storedSnapshot
      ? { ...storedSnapshot, emailBody: isRemail ? storedSnapshot.emailBody : rewriteEstimateAcceptUrl(storedSnapshot.emailBody, acceptUrl) }
      : resolveEstimateCustomerExperience(
          appRows ?? [],
          est.customer_experience_overrides,
          {
            acceptUrl,
            title: String(est.title ?? ''),
            estimateNumber: Number(est.estimate_number ?? 0),
          },
          { docKind: (est as { doc_kind?: string | null }).doc_kind ?? null },
        )

    // The Letterhead email (v2.2747): built once here, previewed by the same builder in the app.
    const sender = {
      name: String((who as { name?: string | null }).name ?? '').trim(),
      email: String((who as { email?: string | null }).email ?? '').trim(),
    }
    const brand = parseAcceptHeaderBrandForEmail((est as { accept_header_brand?: unknown }).accept_header_brand)
    // Estimate Options (v2.2460, owner decision 5): the email shows every option's price —
    // the ladder itself is persuasive; the page still does the choosing.
    const emailOptions = normalizeSharedEstimateOptions((est as { options_snapshot?: unknown }).options_snapshot)
    const dateLabel = new Intl.DateTimeFormat('en-US', { timeZone: APP_CALENDAR_TZ, month: 'short', day: 'numeric', year: 'numeric' }).format(new Date())
    const mail = buildEstimateLetterheadEmail({
      docKind: (est as { doc_kind?: string | null }).doc_kind === 'change_order' ? 'change_order' : 'estimate',
      estimateNumber: Number(est.estimate_number ?? 0),
      title: String(est.title ?? ''),
      totalCents: Number(est.total_cents ?? 0),
      validUntilYmd: (est as { valid_until?: string | null }).valid_until ?? null,
      forAddress: (est as { for_address?: string | null }).for_address ?? null,
      acceptUrl,
      brand,
      brandImageUrl: brand ? brandImageAbsoluteUrl(origin, brand) : null,
      bodyText: resolved.emailBody,
      options: emailOptions.map((o) => ({ name: o.name, recommended: o.recommended, kind: o.kind, totalCents: sharedEstimateOptionTotalCents(o) })),
      footerLines: resolved.acceptPageFooter.split('\n'),
      sender,
      dateLabel,
    })
    // From keeps EMAIL_FROM's verified address; only the display name becomes the company the
    // customer knows (they never met "ClickTooling").
    const fromMailbox = mailboxWithName(estimateEmailCompanyName(brand), EMAIL_FROM)
    const sentPayload = serializableSnapshot({ ...resolved, emailSubject: mail.subject })
    const estRow = est as {
      customer_attachment_url?: string | null
      customer_attachment_label?: string | null
    }
    const customer_attachment_sent = buildCustomerAttachmentSentPayload(
      estRow.customer_attachment_url,
      estRow.customer_attachment_label,
    )

    // Resend: only the token (and the snapshot's URL) move. `sent_at`, the frozen line items,
    // terms, total and attachment stay as the first send left them — the customer has been
    // waiting since then, and the Sent chip's age keeps telling the truth. Overwriting
    // `public_token_hash` is what retires the old link (lookup is by hash → 404).
    // Remail: nothing moves but the address, when the office gave another.
    // The row as it stood before this send, kept apart so a refused first send can put it back (finding 1078).
    const beforeSend = {
      sent_at: (est as { sent_at?: string | null }).sent_at ?? null,
      customer_email: (est as { customer_email?: string | null }).customer_email ?? null,
      customer_experience_sent: (est as { customer_experience_sent?: unknown }).customer_experience_sent ?? null,
    }
    const { error: upErr } = isRemail
      ? await admin.from('estimates').update({ customer_email }).eq('id', estimate_id).eq('status', 'sent')
      : isResend
      ? await admin
          .from('estimates')
          .update({
            customer_email,
            public_token_hash: tokenHash,
            public_token_expires_at: expiresAt,
            customer_experience_sent: sentPayload,
          })
          .eq('id', estimate_id)
          .eq('status', 'sent')
      : await admin
          .from('estimates')
          .update({
            status: 'sent',
            sent_at: new Date().toISOString(),
            customer_email,
            public_token_hash: tokenHash,
            public_token_expires_at: expiresAt,
            line_items_snapshot: est.line_items_snapshot,
            terms_snapshot: est.terms_snapshot,
            total_cents: est.total_cents,
            customer_experience_sent: sentPayload,
            customer_attachment_sent,
          })
          .eq('id', estimate_id)
          .eq('status', 'draft')

    if (upErr) {
      console.error(upErr)
      return new Response(JSON.stringify({ error: again ? 'Could not refresh the customer link' : 'Could not activate send link' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // A field write-up (Quick Estimate, v2.2293) files a Dispatch request for the office to finish the
    // draft; the office sending it to the customer is that request done (v2.4094). Best-effort — a
    // miss here leaves the request for Dismiss, never the send unsent. Resends and remails change nothing.
    // Called once the send stands (finding 1078): a first send the mail service refuses is put back to a
    // draft below, and its request stays open.
    const closeFieldRequest = async () => {
      if (again) return
      const { error: closeErr } = await admin
        .from('dispatch_requests')
        .update({
          status: 'closed',
          closed_at: new Date().toISOString(),
          closed_by_user_id: user.id,
          closed_note: 'Sent to the customer',
        })
        .eq('pending_action', 'review_field_estimate')
        .eq('status', 'open')
        .contains('pending_payload', { estimate_id })
      if (closeErr) console.error('field-estimate request not closed', closeErr)
    }

    const resendApiKey = Deno.env.get('RESEND_API_KEY')
    if (!resendApiKey) {
      await closeFieldRequest()
      return new Response(
        JSON.stringify({
          ok: true,
          emailed: false,
          resent: isResend,
          remailed: isRemail,
          sent_to: customer_email,
          accept_url: acceptUrl,
          warning: 'RESEND_API_KEY not set; link not emailed',
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    const sent = await sendEmailViaResend(customer_email, mail.subject, mail.text, mail.html, resendApiKey, fromMailbox, mail.replyTo)
    // Sent copies (docs/SENT_COPIES.md): the email as the customer read it is kept, under the
    // job, the customer and the bid the estimate names.
    if (sent.success) {
      const keys = est as { customer_id?: string | null; job_ledger_id?: string | null; bid_id?: string | null }
      await fileSentEmailBestEffort(
        { kind: isRemail ? 'estimate_remailed' : isResend ? 'estimate_resent' : 'estimate', jobIds: [keys.job_ledger_id], customerId: keys.customer_id, bidId: keys.bid_id, source: { table: 'estimates', id: estimate_id }, sentBy: user.id },
        { to: [customer_email], from: fromMailbox, subject: mail.subject, html: mail.html, resendEmailId: sent.resendEmailId ?? null },
      )
      // The thread keeps the email we sent (v2.6658, punch list #139's walk): Went out's Emails door and the
      // customer's thread read it from here; before this they showed nothing for an estimate the sheet had just sent.
      await writeEstimateSentEmailLine(admin, {
        estimateId: estimate_id,
        customerId: keys.customer_id,
        jobLedgerId: keys.job_ledger_id,
        to: customer_email,
        subject: mail.subject,
        body: mail.text,
        senderUserId: user.id,
        senderName: who.name,
      })
    }
    // A first send the mail service refused (finding 1078): no email left, so the estimate must not read as sent.
    // The row goes back to the draft it was: the link off, the address and the sent copy as they stood. The match on
    // this send's own link keeps the put-back off a row anything else has moved since. A put-back that fails leaves
    // the link on, and the old answer below says so. A resend and a remail keep their answer: that estimate did go
    // once, and the page says the fresh link is ready with no email.
    if (!sent.success && !again && tokenHash) {
      const { error: backErr } = await admin
        .from('estimates')
        .update({
          status: 'draft',
          sent_at: beforeSend.sent_at,
          customer_email: beforeSend.customer_email,
          public_token_hash: null,
          public_token_expires_at: null,
          customer_experience_sent: beforeSend.customer_experience_sent,
        })
        .eq('id', estimate_id)
        .eq('status', 'sent')
        .eq('public_token_hash', tokenHash)
      if (!backErr) {
        return new Response(
          JSON.stringify({ error: estimateEmailRefusedWords(customer_email, sent.error), code: ESTIMATE_EMAIL_REFUSED_CODE, email_error: sent.error }),
          { status: 422, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        )
      }
      console.error('estimate not put back to a draft after a refused email', backErr)
    }
    await closeFieldRequest()
    if (!sent.success) {
      return new Response(
        JSON.stringify({
          ok: true,
          emailed: false,
          resent: isResend,
          remailed: isRemail,
          sent_to: customer_email,
          accept_url: acceptUrl,
          email_error: sent.error,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    return new Response(
      JSON.stringify({ ok: true, emailed: true, resent: isResend, remailed: isRemail, sent_to: customer_email, accept_url: acceptUrl }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  } catch (e) {
    console.error(e)
    return new Response(JSON.stringify({ error: 'Internal error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
