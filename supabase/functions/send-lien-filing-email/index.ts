import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { logEmailSendBestEffort } from '../_shared/logEmailSend.ts'
import { fileSentEmailBestEffort } from '../_shared/fileSentCopy.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { COMPANY_EMAIL_FROM } from '../_shared/emailFrom.ts'
import { LIEN_FILING_REPLY_TO, lienFilingAttachmentName, lienFilingEmailHtml } from '../_shared/lienFilingEmail.ts'

// Email a lien-instrument PDF (v2.2645 — the § 53.056 notice; v2.3436 — the
// final demand letter packet, `email_type: 'demand_letter'`) to a named
// recipient about a job the caller can access. Mirrors send-lien-release-email: Bearer JWT + user-scoped client so
// RLS proves office/master access to the job; the PDF arrives from the client;
// Resend sends; the caller records the send on its filing row afterward.
// Email is a COURTESY copy — the statutory path stays certified mail /
// traceable delivery, recorded with its tracking number.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const MAX_PDF_BASE64_CHARS = 6_000_000

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405)
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return jsonResponse({ error: 'Unauthorized' }, 401)
    const token = authHeader.replace(/^Bearer\s+/i, '')
    if (!token) return jsonResponse({ error: 'Unauthorized' }, 401)

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseAnon = Deno.env.get('SUPABASE_ANON_KEY')!
    const resendApiKey = Deno.env.get('RESEND_API_KEY')
    if (!resendApiKey) return jsonResponse({ error: 'RESEND_API_KEY not configured' }, 500)

    const userClient = createClient(supabaseUrl, supabaseAnon, {
      global: { headers: { Authorization: authHeader } },
    })
    const { data: { user }, error: authError } = await userClient.auth.getUser(token)
    if (authError || !user) return jsonResponse({ error: 'Unauthorized' }, 401)

    const body = (await req.json()) as {
      job_id?: string
      source_ids?: string[]
      covered_job_ids?: string[]
      to_email?: string
      recipient_label?: string
      subject?: string
      email_text?: string
      pdf_base64?: string
      pdf_filename?: string
      /** v2.3436: which instrument — sets the log's email_type and the default subject/body. */
      email_type?: string
    }
    // v2.6261 (punch list #231): `lien_courtesy` is the plain reminder before a lien — the caller's words, no attachment.
    const emailType = body.email_type === 'demand_letter' ? 'demand_letter' : body.email_type === 'lien_courtesy' ? 'lien_courtesy' : 'lien_filing_notice'

    const jobId = typeof body.job_id === 'string' ? body.job_id.trim() : ''
    const toEmail = typeof body.to_email === 'string' ? body.to_email.trim() : ''
    const pdfBase64 = typeof body.pdf_base64 === 'string' ? body.pdf_base64.trim() : ''
    const pdfFilename = (typeof body.pdf_filename === 'string' ? body.pdf_filename.trim() : '') || 'lien-notice.pdf'

    if (!jobId) return jsonResponse({ error: 'job_id required' }, 400)
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(toEmail)) return jsonResponse({ error: 'Valid to_email required' }, 400)
    if (emailType !== 'lien_courtesy' && (!pdfBase64 || pdfBase64.length > MAX_PDF_BASE64_CHARS)) {
      return jsonResponse({ error: 'Invalid or oversized PDF attachment' }, 400)
    }
    if (pdfBase64.length > MAX_PDF_BASE64_CHARS) return jsonResponse({ error: 'Oversized PDF attachment' }, 400)

    // RLS is the access check: only office/master roles can read the job row.
    const { data: jl, error: jlErr } = await userClient
      .from('jobs_ledger')
      .select('id, job_name, hcp_number')
      .eq('id', jobId)
      .single()
    if (jlErr || !jl) return jsonResponse({ error: 'Job not found or access denied' }, 403)

    const subject =
      typeof body.subject === 'string' && body.subject.trim().length > 0
        ? body.subject.trim()
        : emailType === 'demand_letter'
          ? `Final demand for payment — ${jl.job_name ?? 'job'}`
          : emailType === 'lien_courtesy'
            ? `A reminder on our notice of claim — ${jl.job_name ?? 'job'}`
            : `Notice of claim for unpaid labor or materials — ${jl.job_name ?? 'job'}`
    const textPlain =
      typeof body.email_text === 'string' && body.email_text.trim().length > 0
        ? body.email_text.trim()
        : emailType === 'demand_letter'
          ? 'Please find attached our final demand for payment, with the invoice and its exhibits, as one PDF.'
          : emailType === 'lien_courtesy'
            ? 'The notice of claim we mailed stands. This is a reminder, not a new notice.'
            : 'Please find the attached notice of claim for unpaid labor or materials (Tex. Prop. Code § 53.056). A copy is also being delivered by certified mail.'
    // One builder with the run window's courtesy-email preview (v2.5073), so the preview is the send.
    const htmlBody = lienFilingEmailHtml(textPlain)

    const attachments = pdfBase64 ? [{ filename: lienFilingAttachmentName(pdfFilename), content: pdfBase64 }] : []
    if (emailType !== 'demand_letter') {
      const { data: blocks, error } = await userClient.rpc('lien_dispatch_blocks', {
        p_jobs: [jobId, ...(Array.isArray(body.covered_job_ids) ? body.covered_job_ids : [])], p_sources: body.source_ids ?? [],
      })
      if (error || !blocks || Object.keys(blocks).length) return jsonResponse({ error: 'Review the waiver and closeout holds before sending.' }, 409)
    }
    if (emailType === 'lien_filing_notice') {
      const ids = new Set([jobId, ...(Array.isArray(body.covered_job_ids) ? body.covered_job_ids : [])])
      for (const id of ids) {
        const { data, error } = await userClient.rpc('lien_notice_dispatch_ready', { p_job_id: id })
        if (error || data !== true) return jsonResponse({ error: 'Review the owner and parcel before emailing this notice.' }, 409)
      }
    }
    const resendResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: COMPANY_EMAIL_FROM,
        to: [toEmail],
        // A reply reaches the office (v2.5092): the sender itself is a no-reply address.
        reply_to: LIEN_FILING_REPLY_TO,
        subject,
        html: htmlBody,
        text: textPlain,
        attachments,
      }),
    })
    if (!resendResponse.ok) {
      const errorData = await resendResponse.json().catch(() => ({} as { message?: string }))
      return jsonResponse({ error: errorData.message || `Resend ${resendResponse.status}` }, 502)
    }
    const sent = (await resendResponse.json().catch(() => ({}))) as { id?: string }
    await logEmailSendBestEffort({ resendEmailId: sent.id ?? null, to: [toEmail], from: COMPANY_EMAIL_FROM, subject, emailType })
    // Sent copies (docs/SENT_COPIES.md): the notice or the demand as it went, with its PDF, is kept on the job.
    const recipientLabel = typeof body.recipient_label === 'string' ? body.recipient_label.trim() : ''
    await fileSentEmailBestEffort(
      { kind: emailType === 'demand_letter' ? 'demand_letter' : emailType === 'lien_courtesy' ? 'lien_courtesy' : 'lien_notice', recipientName: recipientLabel, jobIds: [jobId], sentBy: user.id },
      { to: [toEmail], from: COMPANY_EMAIL_FROM, subject, html: htmlBody, attachments, resendEmailId: sent.id ?? null },
    )

    return jsonResponse({ success: true, resend_email_id: sent.id ?? null })
  } catch (e) {
    console.error(e)
    return jsonResponse({ error: e instanceof Error ? e.message : 'Unexpected error' }, 500)
  }
})
