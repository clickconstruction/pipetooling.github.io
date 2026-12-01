/**
 * person-paper-pdf (punch list #376): open the PDF of a signed paper of plain words or clauses. A form's PDF opens
 * through `open-contract-form-pdf`, whose gate is its own; this is the door for a paper that had no PDF at all.
 *
 * The office presses Open the PDF on a signed paper's record. The caller must be one of the four roles that send a
 * paper, or an estimator on a paper with an outside company (Taunya's call of 2026-11-21, as #403's call 10 gives them
 * such a company's signed form), and must be able to read the row under its own policy. The database says which papers
 * are an outside company's: `estimator_reads_paper`, asked as the caller. A digital twin reads as an estimator and is
 * refused, and so is an estimator in training (punch list #403, the owner's second decision). A paper signed since
 * this shipped has its PDF already.
 * An older one gets it made here, the first time someone opens it, and kept beside the forms'. Nobody is emailed.
 * Answers a short-lived link that downloads under the paper's name.
 *
 * `for_client: true` asks for a signed paper's copy for a client (finding 576, the owner's pick of 2026-11-30): the
 * site's proof packet attaches it, and the packet is a file made to hand to someone outside. The same gate and the
 * same paper, drawn now without the signer's network address, kept nowhere, and handed back as base64 with
 * `client_copy: true`. The copy the office keeps is not touched and still says the address.
 *
 * A paper that is out and not signed answers its PDF *as sent* (the contract editor's design of 2026-11-29, the
 * owner's pick 9): the same gate, the words on the row, no signature block, the day it went. It is drawn on each ask,
 * kept nowhere, and handed back as base64 with a file name, since the words of a paper that waits can still change.
 * Its *For* line names who was to sign, beside who the paper is with (finding 603). The press writes no log.
 *
 * `email_to: <address>` emails a signed agreement's PDF there (punch list #458, call 15): **Email the signed copy…**
 * on the signed record. A walk-up who gave a mobile and no email got no copy at the signature, and the office sends
 * one on here. Only the four roles, never a training account or a twin, and an estimator is refused. The same PDF and
 * the same email the signature sends, a form's filled PDF too; the row's `signed_copy_sent_at` takes the time, and the
 * sent copy is filed with whoever pressed. Nothing else on the row changes: the signer's own address stays as given.
 */
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import * as pdfLib from 'https://esm.sh/pdf-lib@1.17.1'
// The signed paper's own drawer, for a client's copy. On a line of its own: another change in flight edits the import below.
import { drawPaperPdf } from '../_shared/personPaperSignedCopy.ts'
import { refuseArchivedCaller } from '../_shared/refuseArchivedCaller.ts'
import type { PdfLibLike } from '../_shared/jobContractPdf.ts'
import { paperMakesAnAsSentPdf, paperMakesAPdf, paperPdfOpener, paperPdfRefusal, type PaperPdfCaller } from '../_shared/personPaperPdf.ts'
import { ensurePaperPdf, PAPER_PDF_BUCKET, paperPdfBase64, paperPdfForWords, sentDayLabel, SIGNED_PAPER_COLUMNS, type SignedPaperRow } from '../_shared/personPaperSignedCopy.ts'
import { drawPaperPdfAsSentNamed } from '../_shared/personPaperAsSent.ts'
import { COPY_RESEND_REFUSALS, copyResendAddress, copyResendCallerRefusal, copyResendMissWords, copyResendPaperRefusal } from '../_shared/signedCopyResend.ts'
import { sendSignedCopyTo } from '../_shared/signedCopyResendSend.ts'

const LINK_SECONDS = 120

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  try {
    const authHeader = req.headers.get('Authorization') ?? ''
    const token = authHeader.replace(/^Bearer\s+/i, '').trim()
    if (!token) return json({ error: 'Unauthorized' }, 401)

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    if (!serviceKey) return json({ error: 'Server misconfigured' }, 500)

    const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } })
    const {
      data: { user },
      error: authError,
    } = await userClient.auth.getUser(token)
    if (authError || !user) return json({ error: 'Unauthorized' }, 401)

    const body = (await req.json().catch(() => ({}))) as { person_contract_document_id?: unknown; for_client?: unknown; email_to?: unknown }
    const forClient = body.for_client === true
    // **Email the signed copy…** (punch list #458, call 15): the key alone makes the ask an email, never a file.
    const emailAsk = body.email_to !== undefined
    const docId = typeof body.person_contract_document_id === 'string' && /^[0-9a-f-]{36}$/i.test(body.person_contract_document_id) ? body.person_contract_document_id : null
    if (!docId) return json({ error: 'person_contract_document_id is required' }, 400)

    const admin = createClient(supabaseUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } })
    const archivedRefusal = await refuseArchivedCaller(admin, user?.id, corsHeaders)
    if (archivedRefusal) return archivedRefusal

    // Gate: the four roles that send a paper, or an estimator on a paper the database says is an outside company's.
    // The estimator's read policy follows the same function, so the gate and the policy cannot come apart.
    const { data: me } = await admin.from('users').select('role, is_digital_twin, read_only').eq('id', user.id).maybeSingle()
    const caller = me as PaperPdfCaller | null
    // An email is the office's alone: an estimator opens an outside company's PDF and sends nothing.
    if (emailAsk) {
      const sendRefusal = copyResendCallerRefusal(caller)
      if (sendRefusal) return json({ error: sendRefusal, code: 'forbidden' }, 403)
    }
    const facts: { estimatorReads?: boolean } = {}
    if (paperPdfOpener(caller) === 'estimator') {
      const { data: reads, error: readsErr } = await userClient.rpc('estimator_reads_paper', { p_paper_id: docId })
      if (readsErr) console.error('estimator_reads_paper', readsErr)
      facts.estimatorReads = reads === true
    }
    const refusal = paperPdfRefusal(caller, facts)
    if (refusal) return json({ error: refusal, code: 'forbidden' }, 403)

    // The caller must also be able to read the row: their own client, so the table's policy answers.
    const { data: seen, error: seenErr } = await userClient.from('person_contract_documents').select('id').eq('id', docId).maybeSingle()
    if (seenErr || !seen) return json({ error: 'Document not found or access denied' }, 404)

    const { data: raw, error: rowErr } = await admin.from('person_contract_documents').select(`${SIGNED_PAPER_COLUMNS}, sent_at`).eq('id', docId).maybeSingle()
    if (rowErr || !raw) return json({ error: 'Document not found or access denied' }, 404)
    const row = raw as unknown as SignedPaperRow & { sent_at?: string | null }
    // The copy by email, before the rules of a file: a form's filled PDF is emailed too.
    if (emailAsk) {
      const paperRefusal = copyResendPaperRefusal(row)
      if (paperRefusal) return json({ error: paperRefusal, code: 'not_a_copy' }, 400)
      const to = copyResendAddress(body.email_to)
      if (!to) return json({ error: COPY_RESEND_REFUSALS.address, code: 'address' }, 400)
      const sent = await sendSignedCopyTo(admin, pdfLib as unknown as PdfLibLike, row, to, Deno.env.get('RESEND_API_KEY'), user.id)
      if (!sent.sent) {
        if (sent.reason === 'failed' || sent.reason === 'no_mail_key') console.error('signed copy email', docId, sent.reason, sent.detail ?? '')
        return json({ error: copyResendMissWords(sent.reason, sent.detail), code: sent.reason }, sent.reason === 'no_pdf' || sent.reason === 'office_step' ? 409 : 502)
      }
      return json({ ok: true, emailed: true, to: sent.to, sent_at: sent.at })
    }
    if (row.form_template_id) return json({ error: 'This paper is a form. Open its PDF from the form’s own press.' }, 400)
    // A paper that is out and not signed (the contract editor's design, pick 9): its PDF as it went, made now from
    // the words on the row, kept nowhere and handed back as the file itself. The words of a paper that waits can still
    // change, so nothing is stored for it and no link is made.
    if (row.status === 'sent') {
      if (!paperMakesAnAsSentPdf(row)) return json({ error: 'This paper has no words of its own to print. Open its link instead.' }, 404)
      // Its *For* line names who was to sign, since a paper that waits has no signature block to say it (finding 603).
      const bytes = await drawPaperPdfAsSentNamed(pdfLib as unknown as PdfLibLike, row, sentDayLabel(row.sent_at))
      const forWho = paperPdfForWords(row)
      return json({
        ok: true,
        as_sent: true,
        file_name: `${row.document_name}${forWho ? ` - ${forWho}` : ''} - as sent.pdf`.replace(/[\\/:*?"<>|]+/g, ' '),
        pdf_base64: paperPdfBase64(bytes),
      })
    }
    if (row.status !== 'signed') return json({ error: 'This paper was never sent, so it has no PDF.' }, 404)
    if (!paperMakesAPdf(row)) return json({ error: 'This paper has no words of its own to print. Open its link instead.' }, 404)

    // The copy for a client's proof packet (finding 576): drawn now with no network address on it, and kept nowhere,
    // so the office's own record stays the one copy on file.
    if (forClient) {
      const bytes = await drawPaperPdf(admin, pdfLib as unknown as PdfLibLike, row, { forClient: true })
      const forWho = paperPdfForWords(row)
      return json({
        ok: true,
        client_copy: true,
        file_name: `${row.document_name}${forWho ? ` - ${forWho}` : ''} - signed.pdf`.replace(/[\\/:*?"<>|]+/g, ' '),
        pdf_base64: paperPdfBase64(bytes),
      })
    }

    const pdf = await ensurePaperPdf(admin, pdfLib as unknown as PdfLibLike, row)
    if (!pdf) return json({ error: 'This paper has no PDF.' }, 404)

    const who = paperPdfForWords(row)
    const { data: signed, error: sErr } = await admin.storage.from(PAPER_PDF_BUCKET).createSignedUrl(pdf.path, LINK_SECONDS, {
      download: `${row.document_name}${who ? ` - ${who}` : ''} - signed.pdf`.replace(/[\\/:*?"<>|]+/g, ' '),
    })
    if (sErr || !signed?.signedUrl) {
      console.error('paper pdf url', sErr)
      return json({ error: 'Could not open the PDF right now.' }, 500)
    }
    return json({ ok: true, url: signed.signedUrl, made: pdf.bytes !== null })
  } catch (e) {
    console.error(e)
    return json({ error: 'The PDF could not be made right now.' }, 500)
  }
})
