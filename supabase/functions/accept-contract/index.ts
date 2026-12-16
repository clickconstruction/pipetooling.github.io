import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { todayYmdInAppTz } from '../_shared/appTimeZone.ts'
import * as pdfLib from 'https://esm.sh/pdf-lib@1.17.1'
// @ts-expect-error esm.sh types fontkit with named exports only; the module it serves has just a default, the fontkit object.
import fontkit from 'https://esm.sh/@pdf-lib/fontkit@1.1.1'
import { buildFillPlan, hasOfficeBoxes, schemaForParty, splitFormValuesForStorage, validateFormValues, type FormSchema, type FormValues } from '../_shared/formSchema.ts'
import { fillFormPdf, type FormPdfLibLike } from '../_shared/fillFormPdf.ts'
import { formatYmdForContractEmail } from '../_shared/contractSigningEmail.ts'
import { parseEsignConsent, recordEsignConsent } from '../_shared/esignConsent.ts'
import { blanksShownAtSigning, paperBlanksFor } from '../_shared/paperBlankValues.ts'
import { JOB_PAPER_NOT_READY, PAPER_CHANGED, SETTINGS_PAPER_BARE, clauseFreeze, clausePaperFor, isJobPaperNotReady, isSettingsPaperBare, type ClauseAdmin, type ClausePaperJson } from '../_shared/clausePaper.ts'
import { statedByWords, statedDaysFromFormValues } from '../_shared/hoursStatementForm.ts'
import { sendSignerCopy, SIGNED_PAPER_COLUMNS, type SignedPaperRow } from '../_shared/personPaperSignedCopy.ts'
import { signedCopyAnswer, type SignedCopyAnswer } from '../_shared/paperSignedNotice.ts'
import { sendPaperSignedNotice } from '../_shared/paperSignedNoticeSend.ts'
import type { PdfLibLike } from '../_shared/jobContractPdf.ts'
import { siteShownAtSigning } from '../_shared/paperSitePrint.ts'
import { paperAsksReach, signerReach, type SignerReach } from '../_shared/signingCode.ts'
import { placeSignerReach } from '../_shared/signingCodeReach.ts'

const SIGNATURE_BUCKET = 'contract-signer-signatures'
// Contract Forms (v2.2797): the uploaded template lives here…
const FORM_TEMPLATES_BUCKET = 'contract-form-templates'
// …and the flattened, signed copy (the only place sensitive answers exist) lands here.
const FORM_PDFS_BUCKET = 'contract-form-pdfs'

let cursiveFontCache: Uint8Array | null | undefined
/** Great Vibes from the app origin, for typed signatures drawn into the PDF. Null = Times Italic fallback. */
async function loadCursiveFont(): Promise<Uint8Array | null> {
  if (cursiveFontCache !== undefined) return cursiveFontCache
  try {
    const origin = (Deno.env.get('APP_ORIGIN') ?? 'https://clicktooling.com').replace(/\/$/, '')
    const res = await fetch(`${origin}/fonts/GreatVibes-Regular.ttf`)
    cursiveFontCache = res.ok ? new Uint8Array(await res.arrayBuffer()) : null
  } catch {
    cursiveFontCache = null
  }
  return cursiveFontCache
}
const MAX_SIGNATURE_BYTES = 524288

const PNG_MAGIC = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])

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
      /** Contract Forms: the signer's answers, keyed by box key. */
      formValues?: FormValues
      formLang?: string
      /** v2.3100: the ESIGN / Texas UETA consent words the signer saw (stored on esign_consents). */
      esignConsent?: unknown
      /** Messages, cut 4c (v2.5294): a paper built from clauses, the revision the page showed and the language it was read in. */
      paperRevision?: unknown
      paperLang?: string
      /** A job's paper built from settings (#389 step 3): the seal of the words the page showed, in `paperLang`. */
      paperSeal?: unknown
      /** Signed on the office's device, handed over in person (`?inperson=1` on the page, punch list #212, v2.6411). */
      inPerson?: unknown
      /** The site's address the page showed above the paper, when it showed one (punch list #439). */
      siteAddress?: unknown
      /** What the page showed in a plain paper's blanks, as the signer's function sealed it (punch list #457, step 2d). */
      blankSeal?: unknown
      /** Where the signed copy goes, for a paper off a signing code that holds neither yet (punch list #471, step 3). */
      signerEmail?: unknown
      signerMobile?: unknown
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
    if (!printedName) {
      return new Response(JSON.stringify({ error: 'printedName is required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }
    if (body.agreedTerms !== true) {
      return new Response(JSON.stringify({ error: 'You must agree to continue' }), {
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

    const { data: row, error: fetchErr } = await admin
      .from('person_contract_documents')
      .select(
        'id, status, public_token_expires_at, signer_printed_name, form_template_id, applied_contract_template_document_id, company_id, document_name, job_required_paper_id, site_address, site_prints_address, signing_code_id, signer_email, signer_phone, signer_name, party_contact_id',
      )
      .eq('public_token_hash', tokenHash)
      .maybeSingle()

    if (fetchErr || !row) {
      return new Response(JSON.stringify({ error: 'Not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const doc = row as {
      id: string
      status: string
      public_token_expires_at: string | null
      form_template_id: string | null
      applied_contract_template_document_id: string | null
      company_id: string | null
      document_name: string
      job_required_paper_id: string | null
      site_address: string | null
      site_prints_address: boolean | null
      signing_code_id: string | null
      signer_email: string | null
      signer_phone: string | null
      signer_name: string | null
      party_contact_id: string | null
    }

    if (doc.status === 'signed') {
      return new Response(JSON.stringify({ ok: true, alreadySigned: true }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    if (doc.status !== 'sent') {
      return new Response(JSON.stringify({ error: 'Not available' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const exp = doc.public_token_expires_at ? Date.parse(String(doc.public_token_expires_at)) : NaN
    if (!Number.isNaN(exp) && exp < Date.now()) {
      return new Response(JSON.stringify({ error: 'Link expired', code: 'expired' }), {
        status: 410,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // A paper off a signing code holds no email and no mobile until now (punch list #471, step 3): the code's page
    // asked a name alone, and the signing page asks where the signed copy goes. One of the two is needed and must read
    // right. Checked before anything is stored, so a refusal leaves nothing behind. Any other paper is not asked.
    let reach: SignerReach | null = null
    if (paperAsksReach(doc)) {
      const read = signerReach({ email: body.signerEmail, mobile: body.signerMobile })
      if (!read.ok) {
        return new Response(JSON.stringify({ error: read.error, code: 'bad_reach', box: read.box }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
      reach = read.reach
    }

    // A paper that prints its site's address (punch list #439) signs only from a page that showed that address. A page
    // that showed none, an older one among them, is told the paper changed: it reads the paper again and shows it.
    // Checked before anything is stored, so a refusal leaves nothing behind. A paper that prints none is not asked.
    if (!siteShownAtSigning(doc, body.siteAddress)) {
      return new Response(JSON.stringify({ error: PAPER_CHANGED, code: 'paper_changed' }), {
        status: 409,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // Messages, cut 4c (v2.5294): a paper built from clauses signs only as the page showed it, and the copy keeps what was
    // signed. Checked before anything is stored, so a refusal leaves nothing behind. A page that showed clauses never signs
    // without the freeze; a page that showed the body signs as before when the clause read fails.
    let clauseUpdate: Record<string, unknown> = {}
    {
      let paper: ClausePaperJson | null = null
      try {
        paper = await clausePaperFor(admin as unknown as ClauseAdmin, doc, body.paperLang === 'es' ? 'es' : 'en')
      } catch (e) {
        console.error('clause paper', e)
        // A paper built from settings (#389) is never signed bare, whatever the page showed. The database refuses the
        // signed copy too (contract_copy_refuses_bare_settings); this says so before anything is stored.
        if (isSettingsPaperBare(e)) {
          return new Response(JSON.stringify({ error: SETTINGS_PAPER_BARE, code: 'settings_paper_bare' }), {
            status: 409,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          })
        }
        // A job's paper the database will not put together now (step 3): taken off the job, not read by an attorney
        // at this revision, a wording missing. Nothing is signed, and the reason stays in this log.
        if (isJobPaperNotReady(e)) {
          console.error('job paper', (e as { reason?: unknown }).reason ?? '')
          return new Response(JSON.stringify({ error: JOB_PAPER_NOT_READY, code: 'paper_not_ready' }), {
            status: 409,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          })
        }
        if (body.paperRevision !== undefined) {
          return new Response(JSON.stringify({ error: 'Could not read the paper. Try again.' }), {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          })
        }
      }
      const freeze = clauseFreeze(paper, body.paperRevision, doc.document_name, body.paperSeal)
      if (!freeze.ok) {
        return new Response(JSON.stringify({ error: freeze.error, code: freeze.code }), {
          status: 409,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
      clauseUpdate = freeze.update
    }

    // A plain paper's blanks (punch list #457, step 2d): what each read is kept with the signature. A blank with no
    // value means the page had nothing to offer, so nothing is signed, and this says so before anything is stored.
    let blankUpdate: Record<string, unknown> = {}
    if (!doc.form_template_id && Object.keys(clauseUpdate).length === 0) {
      const blanks = await paperBlanksFor(admin, doc.id)
      if (blanks.missing.length > 0) {
        console.error('paper blanks', doc.id, blanks.missing.map((b) => b.key).join(','))
        return new Response(JSON.stringify({ error: JOB_PAPER_NOT_READY, code: 'paper_not_ready' }), {
          status: 409,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
      // The values are read again here, and a site's code name or contact may have changed since the page read them.
      // A page that showed other values, or one too old to say what it showed, is told the paper changed and reads it
      // again. So the copy keeps only values its signer read.
      if (!blanksShownAtSigning(blanks, body.blankSeal)) {
        return new Response(JSON.stringify({ error: PAPER_CHANGED, code: 'paper_changed' }), {
          status: 409,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
      if (blanks.held) blankUpdate = { blank_values: blanks.values }
    }

    let storagePath: string | null = null
    let sigBytes: Uint8Array | null = null
    if (hasSig) {
      const bytes = decodeBase64PngBytes(sigRaw)
      if (!bytes || bytes.length === 0 || bytes.length > MAX_SIGNATURE_BYTES || !isPng(bytes)) {
        return new Response(JSON.stringify({ error: 'Invalid or oversized signature image' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
      sigBytes = bytes
      storagePath = `${doc.id}/${crypto.randomUUID()}.png`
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

    // ── Contract Forms: fill the template, flatten, file the signed PDF ─────────
    let formUpdate: Record<string, unknown> = {}
    let formPdfPath: string | null = null
    let officeSectionPending = false
    if (doc.form_template_id) {
      const fail = (status: number, error: string, extra: Record<string, unknown> = {}) => {
        if (storagePath) void admin.storage.from(SIGNATURE_BUCKET).remove([storagePath])
        return new Response(JSON.stringify({ error, ...extra }), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
      }
      const { data: tpl } = await admin.from('contract_form_templates').select('schema, pdf_storage_path').eq('id', doc.form_template_id).maybeSingle()
      const t = tpl as { schema: FormSchema; pdf_storage_path: string } | null
      if (!t?.schema) return fail(500, 'The form template is missing.')
      const values: FormValues = body.formValues && typeof body.formValues === 'object' && !Array.isArray(body.formValues) ? body.formValues : {}
      // Two-party forms (PR 7): the signer sees and fills only their boxes; the office's half is
      // completed from the record afterwards, so the PDF stays fillable (read-only where filled)
      // until then and is flattened by complete-contract-form-office.
      const signerSchema = schemaForParty(t.schema, 'signer')
      const twoParty = hasOfficeBoxes(t.schema)
      officeSectionPending = twoParty
      const problems = validateFormValues(signerSchema, values)
      if (problems.length > 0) return fail(400, problems[0]!.message, { code: 'form_invalid', problems })
      const { data: file, error: dlErr } = await admin.storage.from(FORM_TEMPLATES_BUCKET).download(t.pdf_storage_path)
      if (dlErr || !file) {
        console.error('form template download', dlErr)
        return fail(500, 'Could not load the form.')
      }
      const templateBytes = new Uint8Array(await file.arrayBuffer())
      const signature = sigBytes ? { mode: 'draw' as const, png: sigBytes } : { mode: 'type' as const, text: printedName }
      const plan = buildFillPlan(signerSchema, values, { todayLabel: formatYmdForContractEmail(todayYmdInAppTz()) ?? '', signature })
      let filledBytes: Uint8Array
      try {
        const filled = await fillFormPdf(pdfLib as unknown as FormPdfLibLike, templateBytes, plan, { cursiveFontBytes: await loadCursiveFont(), fontkit, flatten: !twoParty, readOnlyFilled: twoParty })
        if (filled.skipped.length > 0) console.warn('form fill skipped binds', doc.id, filled.skipped)
        filledBytes = filled.bytes
      } catch (e) {
        console.error('form fill failed', e)
        return fail(500, 'Could not fill the form.')
      }
      formPdfPath = `${doc.id}/signed.pdf`
      const { error: pdfErr } = await admin.storage.from(FORM_PDFS_BUCKET).upload(formPdfPath, filledBytes, { contentType: 'application/pdf', upsert: true })
      if (pdfErr) {
        console.error('form pdf upload', pdfErr)
        return fail(500, 'Could not file the signed form.')
      }
      const split = splitFormValuesForStorage(signerSchema, values)
      formUpdate = { form_values: split.values, form_hints: split.hints, form_pdf_storage_path: formPdfPath, form_source: 'portal' }
    }

    const ua = req.headers.get('user-agent') ?? null
    const fwd = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    const ipRaw = fwd || req.headers.get('cf-connecting-ip') || null
    const nowIso = new Date().toISOString()
    const todayYmd = todayYmdInAppTz()

    const inPerson = body.inPerson === true
    // The link stays on the signed row (finding 698): its hash and its end are left as they stand. So the link opened
    // again reads that the paper is signed, and a signature sent twice answers `alreadySigned`, where an emptied hash
    // read as a dead link. Nothing signs twice: the write below takes only a row that is still out.
    const basePayload = hasSig
      ? {
          status: 'signed' as const,
          signed_at: todayYmd,
          signer_consented_at: nowIso,
          signer_ip: ipRaw,
          signer_user_agent: ua,
          signer_printed_name: printedName,
          signer_signature_storage_path: storagePath,
        }
      : {
          status: 'signed' as const,
          signed_at: todayYmd,
          signer_consented_at: nowIso,
          signer_ip: ipRaw,
          signer_user_agent: ua,
          signer_printed_name: printedName,
          signer_signature_storage_path: null,
        }
    // Where the copy goes, written with the signature: the copy's own read below then finds the address.
    const reachUpdate = reach ? { signer_email: reach.email, signer_phone: reach.mobile } : {}
    const updatePayload = { ...basePayload, ...formUpdate, ...clauseUpdate, ...blankUpdate, ...reachUpdate }

    const { data: updatedRows, error: updErr } = await admin
      .from('person_contract_documents')
      .update(updatePayload)
      .eq('id', doc.id)
      .eq('status', 'sent')
      .select('id, signer_signature_storage_path')

    if (updErr) {
      console.error(updErr)
      if (storagePath) {
        await admin.storage.from(SIGNATURE_BUCKET).remove([storagePath])
      }
      if (formPdfPath) await admin.storage.from(FORM_PDFS_BUCKET).remove([formPdfPath])
      // The database refuses a job's paper frozen as anything but what it reads at that moment (step 3): its settings
      // or a clause changed between this function's read and its write. The signer reloads and reads the new paper.
      if (String((updErr as { message?: unknown }).message ?? '').includes(PAPER_CHANGED)) {
        return new Response(JSON.stringify({ error: PAPER_CHANGED, code: 'paper_changed' }), {
          status: 409,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
      return new Response(JSON.stringify({ error: 'Could not save signature' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const updated = updatedRows?.[0] ?? null
    if (!updated) {
      if (storagePath) {
        await admin.storage.from(SIGNATURE_BUCKET).remove([storagePath])
      }
      if (formPdfPath) await admin.storage.from(FORM_PDFS_BUCKET).remove([formPdfPath])
      return new Response(JSON.stringify({ error: 'Could not update record' }), {
        status: 409,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    if (hasSig && !updated.signer_signature_storage_path?.trim()) {
      if (storagePath) {
        await admin.storage.from(SIGNATURE_BUCKET).remove([storagePath])
      }
      return new Response(JSON.stringify({ error: 'Could not save signature path' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // The signer said where their copy goes (punch list #471, step 3): the paper is filed under the contact that
    // address or number belongs to, as a code's page that asked it up front always filed it. Best effort after the
    // signature commits: a failure is logged, and the paper stays under the contact it was started with.
    if (reach) {
      try {
        await placeSignerReach(admin, { contactId: doc.party_contact_id, name: (doc.signer_name ?? '').trim() || printedName, reach })
      } catch (e) {
        console.error('signer reach', doc.id, e)
      }
    }

    // A signed hours statement (punch list #212, v2.6411): the copy belongs to an `hours_statements` row, which now
    // reads signed and keeps the days the worker typed into the stated boxes as its own rows. Best-effort after the
    // signature row commits; a failure is logged and the copy still stands signed.
    let statementId: string | null = null
    if (doc.form_template_id) {
      try {
        const { data: hs } = await admin.from('hours_statements').select('id, snapshot').eq('contract_document_id', doc.id).maybeSingle()
        const row = hs as { id: string; snapshot: { input?: { periodStart?: string } } | null } | null
        if (row) {
          statementId = row.id
          const values: FormValues = body.formValues && typeof body.formValues === 'object' && !Array.isArray(body.formValues) ? body.formValues : {}
          const yearHint = Number(String(row.snapshot?.input?.periodStart ?? '').slice(0, 4)) || undefined
          const stated = statedDaysFromFormValues(values, statedByWords(printedName, todayYmd), { yearHint })
          const { error: hsErr } = await admin.from('hours_statements').update({ state: 'signed', stated_days: stated, updated_at: nowIso }).eq('id', row.id)
          if (hsErr) console.error('hours statement signed update', row.id, hsErr)
        }
      } catch (e) {
        console.error('hours statement lookup', e)
      }
    }

    // v2.3100: the consent words, verbatim, beside the signature (best-effort; the row stamp is the act). A statement's
    // consent is kept under the statement (`hours_statement`, the kind migration 20261030030000 added for it).
    await recordEsignConsent(admin, {
      recordType: statementId ? 'hours_statement' : 'person_contract_document',
      recordId: statementId ?? doc.id,
      consent: parseEsignConsent(body.esignConsent),
      printedName,
      method: inPerson ? 'in_person' : hasSig ? 'draw' : 'type',
      consentedAt: nowIso,
      ip: ipRaw,
      userAgent: ua,
    })

    // The signer's copy (punch list #376): a plain or clause paper gets its PDF made and kept, and the signer is emailed
    // their copy at the address the send kept. Best effort after the signature has committed: a signature never fails,
    // and never waits long, because its copy could not be made or sent. A statement of hours is never emailed.
    //
    // The sender is told too (punch list #439): when an outside company signs, whoever pressed Send email on its paper
    // gets one short email. It runs beside the copy and under the same eight seconds, so it adds no wait of its own.
    //
    // The answer says what became of the copy (finding 516), so the page the signer is left on never says a copy was
    // emailed when none was: `sent`, `not_sent`, or `pending` when the eight seconds ran out first.
    let signedCopy: SignedCopyAnswer = signedCopyAnswer('none')
    if (!statementId) {
      try {
        const { data: signedRow } = await admin.from('person_contract_documents').select(SIGNED_PAPER_COLUMNS).eq('id', doc.id).maybeSingle()
        if (signedRow) {
          const row = signedRow as unknown as SignedPaperRow
          const resendKey = Deno.env.get('RESEND_API_KEY')
          const origin = (Deno.env.get('APP_ORIGIN') ?? 'https://clicktooling.com').replace(/\/$/, '')
          const wait = new Promise<null>((resolve) => setTimeout(() => resolve(null), 8000))
          const copy = sendSignerCopy(admin, pdfLib as unknown as PdfLibLike, row, resendKey)
          const notice = sendPaperSignedNotice(admin, row, resendKey, origin)
          const outcome = await Promise.race([copy, wait])
          signedCopy = signedCopyAnswer(outcome)
          if (outcome && !outcome.sent && outcome.reason === 'failed') console.error('signer copy', doc.id, outcome.detail)
          const told = await Promise.race([notice, wait])
          if (told && !told.told && told.reason === 'failed') console.error('signed notice', doc.id, told.detail)
        }
      } catch (e) {
        console.error('signer copy', doc.id, e)
      }
    }

    // Two-party forms (PR 8): the thank-you page offers the office step to a signed-in staff member on the same device.
    return new Response(JSON.stringify({ ok: true, documentId: doc.id, officeSectionPending: officeSectionPending, signedCopy }), {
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
