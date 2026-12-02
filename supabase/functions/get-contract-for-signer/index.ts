import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { sampleStateFromToken } from '../_shared/customerSample.ts'
import { sampleContractResponse } from '../_shared/customerSampleFixtures.ts'
import { todayYmdInAppTz } from '../_shared/appTimeZone.ts'
import { formatYmdForContractEmail } from '../_shared/contractSigningEmail.ts'
import type { FormSchema } from '../_shared/formSchema.ts'
import { paperForName } from '../_shared/companyPaper.ts'
import { isPartyPaperName, paperAudience, paperForWords, paperWord } from '../_shared/paperSigner.ts'
import { JOB_PAPER_NOT_READY, clausePaperFor, isJobPaperNotReady, isSettingsPaperBare, type ClauseAdmin, type ClausePaperJson } from '../_shared/clausePaper.ts'
import { printedSiteAddress } from '../_shared/paperSitePrint.ts'
import { blankSeal, paperBlanksFor } from '../_shared/paperBlankValues.ts'
import { paperAsksReach } from '../_shared/signingCode.ts'
import { officeMainLine } from '../_shared/officePhone.ts'

const FORM_TEMPLATES_BUCKET = 'contract-form-templates'

async function sha256HexFromString(value: string): Promise<string> {
  const data = new TextEncoder().encode(value)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }
  if (req.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  try {
    const url = new URL(req.url)
    const raw = url.searchParams.get('token')?.trim()
    if (!raw) {
      return new Response(JSON.stringify({ error: 'Missing token' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // What customers see (Settings dev tab): the sample token renders the hard-coded sample agreement
    // for anyone with the link; `sample-done` answers the 409 the thank-you reads. No row, no stamp.
    const sample = sampleStateFromToken(raw)
    if (sample) {
      const sr = sampleContractResponse(sample)
      // The sample paper names no site. The key is in the answer all the same, as it is in a real paper's (#439).
      const body = sr.status === 200 ? { ...sr.body, site_address: null } : sr.body
      return new Response(JSON.stringify(body), { status: sr.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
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

    const { data: row, error } = await admin
      .from('person_contract_documents')
      .select(
        'id, person_name, document_name, signing_body_html, signing_body_format, canonical_document_url, url, status, public_token_expires_at, signer_printed_name, form_template_id, person_id, form_values, company_id, applied_contract_template_document_id, job_required_paper_id, party_contact_id, party_name, signer_name, signer_title, signing_for, site_address, site_prints_address, signing_code_id, signer_email, signer_phone',
      )
      .eq('public_token_hash', tokenHash)
      .maybeSingle()

    if (error || !row) {
      // A link that no longer works names the office's number and nothing else (punch list #471, step 4).
      return new Response(JSON.stringify({ error: 'Not found', phone: await officeMainLine(admin) }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const r = row as {
      id: string
      status: string
      public_token_expires_at: string | null
      signing_body_html: string | null
      signing_body_format: string
      canonical_document_url: string | null
      url: string | null
      person_name: string
      document_name: string
      signer_printed_name: string | null
      form_template_id: string | null
      person_id: string | null
      form_values: Record<string, unknown> | null
      company_id: string | null
      applied_contract_template_document_id: string | null
      party_contact_id: string | null
      party_name: string | null
      signer_name: string | null
      signer_title: string | null
      signing_for: string | null
      job_required_paper_id: string | null
      site_address: string | null
      site_prints_address: boolean | null
      signing_code_id: string | null
      signer_email: string | null
      signer_phone: string | null
    }
    // A trade partner company's paper (GC mode, B6-b-i) names the company, never its stored name.
    const companyName = r.company_id
      ? (((await admin.from('gc_companies').select('name').eq('id', r.company_id).maybeSingle()).data as { name?: string | null } | null)?.name ?? null)
      : null
    // An outside party's paper (punch list #403) is filed under a stored name too: it names who signs, else the party.
    const forName = isPartyPaperName(r.person_name) ? paperForWords(r) : paperForName(r.person_name ?? '', companyName)

    // Who the signer is to us: a party's follows what its contact points at. For the consent words the page keeps,
    // and for the thank-you of a link opened again, which offers no way into the app to a signer who has none.
    const readAudience = async () => {
      const partyContact = r.party_contact_id
        ? ((await admin.from('contacts').select('customer_id, customer_contact_person_id, gc_company_id, gc_company_person_id').eq('id', r.party_contact_id).maybeSingle()).data as Record<string, string | null> | null)
        : null
      return paperAudience(r, partyContact)
    }

    if (r.status === 'signed') {
      // A signed paper's link reaches this since v2.9096 (finding 698). The answer says the signer's kind and nothing
      // of the paper: not its name, its words, who signed or its site.
      return new Response(
        JSON.stringify({
          code: 'already_signed',
          error: 'This contract has already been signed.',
          thank_you_title: 'Thank you',
          thank_you_body: 'This record has already been completed.',
          audience: await readAudience(),
        }),
        {
          status: 409,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      )
    }

    if (r.status !== 'sent') {
      return new Response(JSON.stringify({ error: 'Not available', phone: await officeMainLine(admin) }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const exp = r.public_token_expires_at ? Date.parse(String(r.public_token_expires_at)) : NaN
    if (!Number.isNaN(exp) && exp < Date.now()) {
      return new Response(JSON.stringify({ error: 'Link expired', code: 'expired', phone: await officeMainLine(admin) }), {
        status: 410,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // Record the view for the compliance panel (v2.1407) — best-effort; an
    // update error must never block the signing page.
    await admin
      .from('person_contract_documents')
      .update({ signer_last_viewed_at: new Date().toISOString() })
      .eq('id', (row as { id: string }).id)

    const canonical =
      (r.canonical_document_url && String(r.canonical_document_url).trim()) ||
      (r.url && String(r.url).trim()) ||
      null

    // Contract Forms (v2.2797): a form row ships its schema, a short-lived URL to the
    // template PDF, and roster prefill — the signer fills the real page.
    let form: { schema: FormSchema; templateUrl: string; revisionLabel: string | null; person: { name: string | null; email: string | null; phone: string | null }; todayLabel: string; values: Record<string, string> } | null = null
    if (r.form_template_id) {
      const { data: tpl } = await admin
        .from('contract_form_templates')
        .select('schema, pdf_storage_path, revision_label, status')
        .eq('id', r.form_template_id)
        .maybeSingle()
      const t = tpl as { schema: FormSchema; pdf_storage_path: string; revision_label: string | null; status: string } | null
      if (t && t.schema) {
        const { data: signed, error: sErr } = await admin.storage.from(FORM_TEMPLATES_BUCKET).createSignedUrl(t.pdf_storage_path, 900)
        if (sErr || !signed?.signedUrl) {
          console.error('form template url', sErr)
          return new Response(JSON.stringify({ error: 'The form is not available right now.' }), {
            status: 503,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          })
        }
        let person = { name: forName.trim() || null, email: null as string | null, phone: null as string | null }
        if (r.person_id) {
          const { data: p } = await admin.from('people').select('name, email, phone').eq('id', r.person_id).maybeSingle()
          const pp = p as { name: string | null; email: string | null; phone: string | null } | null
          if (pp) person = { name: (pp.name ?? '').trim() || person.name, email: (pp.email ?? '').trim() || null, phone: (pp.phone ?? '').trim() || null }
        }
        // Office-seeded values (lien waivers, v2.2970): non-sensitive box values the sender wrote on the
        // unsigned row; the signer sees them filled in and may change any of them. Sensitive boxes are
        // never seeded (the office has no path to write them), and a signed row never reaches here.
        const values: Record<string, string> = {}
        if (r.form_values && typeof r.form_values === 'object') {
          const sensitive = new Set((t.schema.boxes ?? []).filter((b) => b.sensitive).map((b) => b.key))
          for (const [k, v] of Object.entries(r.form_values)) if (typeof v === 'string' && v.trim() && !sensitive.has(k)) values[k] = v
        }
        form = { schema: t.schema, templateUrl: signed.signedUrl, revisionLabel: t.revision_label, person, todayLabel: formatYmdForContractEmail(todayYmdInAppTz()) ?? '', values }
      }
    }

    // Messages, cut 4c (v2.5294): a paper built from clauses reads as its clauses, in English and Spanish, at one revision.
    // The page sends the revision back on sign; a read that fails leaves the page on the paper's body, and the accept then
    // asks for a reload.
    let clausePaper: { revision: number; en: ClausePaperJson; es: ClausePaperJson } | null = null
    try {
      const doc = { applied_contract_template_document_id: r.applied_contract_template_document_id, company_id: r.company_id, form_template_id: r.form_template_id, job_required_paper_id: r.job_required_paper_id }
      const reader = admin as unknown as ClauseAdmin
      const [en, es] = await Promise.all([clausePaperFor(reader, doc, 'en'), clausePaperFor(reader, doc, 'es')])
      if (en && es && en.revision === es.revision) clausePaper = { revision: en.revision, en, es }
    } catch (e) {
      console.error('clause paper', e, (e as { reason?: unknown } | null)?.reason ?? '')
      // A paper built from settings (#389) has no body to fall back on. When the job's paper cannot be put together now
      // (taken off the job, not read by an attorney at this revision, a wording missing), or the copy names no job, the
      // page says so in its own words and shows nothing to sign.
      if (isJobPaperNotReady(e) || isSettingsPaperBare(e)) {
        return new Response(JSON.stringify({ error: JOB_PAPER_NOT_READY, code: 'paper_not_ready' }), {
          status: 409,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
    }

    // A plain paper may hold blanks (punch list #457, step 2d): the signer reads them filled, and a blank with no value
    // means there is nothing to sign yet. A paper with no blank costs one read and reads as it always did.
    // The page hands `blank_seal` back with the signature, so the signing takes only the values this page showed.
    let signingBody = r.signing_body_html
    let shownBlanks: string | null = null
    if (!clausePaper && !form) {
      const blanks = await paperBlanksFor(admin, r.id)
      if (blanks.missing.length > 0) {
        console.error('paper blanks', r.id, blanks.missing.map((b) => b.key).join(','))
        return new Response(JSON.stringify({ error: JOB_PAPER_NOT_READY, code: 'paper_not_ready' }), {
          status: 409,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
      if (blanks.held) {
        signingBody = blanks.body
        shownBlanks = blankSeal(blanks.values)
      }
    }

    const audience = await readAudience()

    return new Response(
      JSON.stringify({
        id: r.id,
        person_name: forName,
        // Who signs and for whom, as the office sent it (punch list #403); null on a paper sent before it was kept.
        signer_name: paperWord(r.signer_name),
        signer_title: paperWord(r.signer_title),
        signing_for: paperWord(r.signing_for),
        audience,
        // The site's address, only when the office ticked the box that prints it (punch list #439); else null. Nothing
        // else of a site is read here or handed on: not its key, not its development, not that the paper names one.
        site_address: printedSiteAddress(r),
        // A paper off a signing code that holds no email and no mobile yet (punch list #471, step 3): the page asks
        // where the signed copy goes, and the signing takes it. Neither value is ever handed to the page.
        asks_reach: paperAsksReach(r),
        document_name: r.document_name,
        signing_body_html: signingBody,
        blank_seal: shownBlanks,
        signing_body_format: r.signing_body_format,
        canonical_document_url: canonical,
        form,
        clause_paper: clausePaper,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      },
    )
  } catch (e) {
    console.error(e)
    return new Response(JSON.stringify({ error: 'Internal error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
