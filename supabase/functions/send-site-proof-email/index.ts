import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { COMPANY_EMAIL_FROM } from '../_shared/emailFrom.ts'
import { PORTAL_COMPANY } from '../_shared/portalCompany.ts'
import { refuseArchivedCaller } from '../_shared/refuseArchivedCaller.ts'
import { sendEmailViaResend } from '../_shared/resendSendEmail.ts'
import { SITE_PROOF_EMAIL_KIND, SITE_PROOF_MAX_BASE64_CHARS, buildSiteProofEmail, siteProofAddressOk, siteProofFileName, siteProofSendRefusal, type SiteProofCaller } from '../_shared/siteProofEmail.ts'

// send-site-proof-email (punch list #439, piece 5's **Send to the client**, the owner's pick of 2026-11-30): email a
// site's proof packet, one PDF, to a person on file at the site's client.
//
// The caller is signed in and must be one of the four roles that send a paper, not archived, not in training and not
// a digital twin. The recipient is a person on file at a customer, read here under the caller's own policies by the
// row's id and never taken from the request, so the packet cannot be mailed to an address somebody typed. The PDF is
// the one the office downloads, drawn on its screen and handed over as base64. The email is kept as a sent copy with
// its PDF, under the packet's own kind, on the development when the site is one.
//
// Nothing here is called until the press in the packet's window lands with it. No row of any paper is read or written.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}

const word = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '')

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405)

  try {
    const authHeader = req.headers.get('Authorization')
    const token = (authHeader ?? '').replace(/^Bearer\s+/i, '')
    if (!authHeader || !token) return jsonResponse({ error: 'Unauthorized' }, 401)

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const userClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authHeader } } })
    const admin = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: { user }, error: authError } = await userClient.auth.getUser(token)
    if (authError || !user) return jsonResponse({ error: 'Unauthorized' }, 401)
    const archived = await refuseArchivedCaller(admin, user.id, corsHeaders)
    if (archived) return archived

    const { data: me } = await admin.from('users').select('role, name, email, read_only, is_digital_twin').eq('id', user.id).maybeSingle()
    const refusal = siteProofSendRefusal(me as SiteProofCaller | null)
    if (refusal) return jsonResponse({ error: refusal, code: 'forbidden' }, 403)

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
    const contactId = word(body.customer_contact_person_id, 40)
    if (!UUID.test(contactId)) return jsonResponse({ error: 'customer_contact_person_id required' }, 400)
    const developmentId = word(body.development_id, 40)
    if (developmentId && !UUID.test(developmentId)) return jsonResponse({ error: 'development_id is not an id' }, 400)
    const pdf = typeof body.pdf_base64 === 'string' ? body.pdf_base64 : ''
    if (!pdf) return jsonResponse({ error: 'The packet’s PDF is missing.' }, 400)
    if (pdf.length > SITE_PROOF_MAX_BASE64_CHARS) return jsonResponse({ error: 'The packet is too large for one email. Download it and send it another way.' }, 400)
    const signedCopies = Number.isInteger(body.signed_copies) && (body.signed_copies as number) >= 0 ? (body.signed_copies as number) : 0

    // The recipient is a person on file at a customer, read under the caller's own policies: never an address from the request.
    const { data: contact, error: contactErr } = await userClient.from('customer_contact_persons').select('id, name, email, customer_id, customers(name)').eq('id', contactId).maybeSingle()
    if (contactErr || !contact) return jsonResponse({ error: 'That person is not on a customer’s record, or you cannot read them.' }, 403)
    const to = typeof contact.email === 'string' ? contact.email.trim() : ''
    const contactName = typeof contact.name === 'string' ? contact.name.trim() : ''
    if (!siteProofAddressOk(to)) return jsonResponse({ error: `${contactName || 'That person'} has no email on file. Add one on the customer’s page, then send.` }, 400)
    const customerRow = Array.isArray(contact.customers) ? contact.customers[0] : contact.customers
    const customerName = word((customerRow as { name?: unknown } | null)?.name, 200)

    const resendApiKey = Deno.env.get('RESEND_API_KEY')
    if (!resendApiKey) return jsonResponse({ error: 'Email is not set up yet, so nothing was sent.' }, 500)

    const siteName = word(body.site_name, 200)
    const senderName = word((me as { name?: unknown } | null)?.name, 120)
    const senderEmail = word((me as { email?: unknown } | null)?.email ?? user.email, 200)
    const mail = buildSiteProofEmail({ company: PORTAL_COMPANY.name, contactName, siteName, signedCopies, senderName, note: word(body.message, 2000) })
    const attachments = [{ filename: siteProofFileName(body.file_name), content: pdf }]
    const title = word(body.title, 300) || mail.subject

    const result = await sendEmailViaResend(to, mail.subject, mail.text, mail.html, resendApiKey, {
      from: COMPANY_EMAIL_FROM,
      ...(siteProofAddressOk(senderEmail) ? { replyTo: senderEmail } : {}),
      attachments,
      emailType: SITE_PROOF_EMAIL_KIND,
      // The sent copy, kept by the send itself (docs/SENT_COPIES.md): the email and the PDF it carried.
      // The kind is spelled out here, `SITE_PROOF_EMAIL_KIND`'s own word: the coverage test reads this line.
      file: { kind: 'site_proof_packet',
        title,
        recipientName: contactName || customerName,
        sentBy: user.id,
        customerId: typeof contact.customer_id === 'string' ? contact.customer_id : null,
        ...(developmentId ? { source: { table: 'developments', id: developmentId } } : {}),
      },
    })
    if (!result.success) return jsonResponse({ error: `The email did not go: ${result.error ?? 'no reason was given'}` }, 502)

    return jsonResponse({ ok: true, to, to_name: contactName, customer: customerName, resend_email_id: result.resendEmailId ?? null })
  } catch (e) {
    console.error(e)
    return jsonResponse({ error: 'The packet could not be sent right now.' }, 500)
  }
})
