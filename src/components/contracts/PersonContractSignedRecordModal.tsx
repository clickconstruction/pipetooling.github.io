import { useEffect, useMemo, useState } from 'react'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { useDevelopmentNames } from '../../hooks/useDevelopmentNames'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'
import { paperPressFloor } from '../../lib/documents/agreementsPhonePress'
import { supabase } from '../../lib/supabase'
import { formatErrorMessage, withSupabaseRetry } from '../../utils/errorHandling'
import { contractBodyHasRenderableDisplay } from '../../lib/contractBodyFormat'
import { PDF_WINDOW_WORDS, holdPdfWindow } from '../../lib/contracts/pdfWindow'
import { ContractBodyDisplay } from './ContractBodyDisplay'
import { signedCopyWords } from '../../lib/contracts/signedCopyBlanks'
import { EstimateAcceptTypedSignatureLine } from '../estimates/EstimateAcceptTypedSignatureLine'
import type { Tables } from '../../types/database'
import type { FormSchema, FormValues } from '../../lib/forms/formSchema'
import { FORM_SOURCE_LABEL, factSentWords, formFacts } from '../../lib/forms/formRecord'
import { readSentValues } from '../../lib/forms/formSeedIo'
import { PaperDetailsOffer } from './PaperDetailsOffer'
import { missingRequired } from '../../lib/forms/formPaperEntry'
import { hasOfficeBoxes } from '../../lib/forms/formSchema'
import { ContractFormOfficeModal } from './formFill/ContractFormOfficeModal'
import { paperForName } from '../../../supabase/functions/_shared/companyPaper'
import { isPartyPaperName, paperSaysLine } from '../../lib/contracts/paperParty'
import { signedOnPaperSentence } from '../../lib/contracts/paperSignedDay'
import { signedClauseView, type ClausePaperView } from '../../lib/contracts/clauseSign'
import { ClausePaper } from './ClausePaper'
import { SignedJobSettings } from './SignedJobSettings'
import { SignedCopyEmailPress } from './SignedCopyEmailPress'
import { readKeptJobSettings, sealHolds, type KeptJobSettings } from '../../lib/contracts/jobPaperSettings'
import { PAPER_CONSENT_RECORD_TYPE, signedInPersonLine, SIGNED_RECORD_LAYOUT_DID_NOT_READ, SIGNED_RECORD_PDF_RULE, SIGNED_RECORD_SIGNATURE_DID_NOT_OPEN, SIGNED_RECORD_TYPED_ON_CODE_LABEL, signedRecordRecordedDay, signedRecordSignedWhen, signedRecordSiteLine, signedRecordTypedOnCodeName, signedRecordWitnessLine, SIGNED_RECORD_FORM_DELETED, paperIsOfAForm } from '../../lib/contracts/signedRecordWords'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string

type PersonContractDocumentRow = Pick<
  Tables<'person_contract_documents'>,
  | 'id'
  | 'document_name'
  | 'person_name'
  | 'signing_body_html'
  | 'signing_body_format'
  // What each blank of a plain paper read when the copy was signed (punch list #457, step 2).
  | 'blank_values'
  | 'canonical_document_url'
  | 'url'
  | 'status'
  | 'signed_at'
  | 'signer_printed_name'
  | 'signer_consented_at'
  | 'signer_signature_storage_path'
  // Who the paper is with and who signed for whom (punch list #403); null on a person's own paper sent before it was kept.
  | 'party_name'
  | 'signer_name'
  | 'signer_title'
  | 'signing_for'
  // The signing code the paper came off, or null (finding 792): its `signer_name` is then the name typed on the code's page.
  | 'signing_code_id'
  // The site the paper names (punch list #439): an address as written, or a development.
  | 'site_address'
  | 'site_development_id'
  | 'site_prints_address'
> & {
  /** Contract Forms (v2.2798): set when the signer filled a form instead of reading a body. */
  form_template_id?: string | null
  form_values?: FormValues | null
  form_hints?: Record<string, string> | null
  form_source?: string | null
  form_pdf_storage_path?: string | null
  form_scan_storage_path?: string | null
  form_keyed_by_user_id?: string | null
  office_completed_at?: string | null
  office_signer_printed_name?: string | null
  office_attested_at?: string | null
}

type PersonContractSignedRecordModalProps = {
  open: boolean
  onClose: () => void
  documentId: string | null
  /**
   * The paper's party is on no list (punch list #403): the record carries **Add to a list** under who it is for. The
   * caller knows it from the list's row, and opens the window.
   */
  onAddToList?: () => void
  /**
   * The record's own card tied the paper to a record on file (finding 999). The caller reads its list again and stops
   * offering **Add to a list**, here and on the paper's line.
   */
  onTied?: () => void
}

export function PersonContractSignedRecordModal({
  open,
  onClose,
  documentId,
  onAddToList,
  onTied,
}: PersonContractSignedRecordModalProps) {
  // Finding 434: on a phone Close and Open the PDF stood 32 and 29 px. Each takes the Agreements presses' own floor.
  // Finding 837: Add to a list stood 18 px, and a form's three presses had no floor. They take it too. A desk takes none.
  const pressFloor = paperPressFloor(useNarrowViewport640())
  const [row, setRow] = useState<PersonContractDocumentRow | null>(null)
  // The site the paper names, for the line under who signed (punch list #439). A development is said by its name.
  const developments = useDevelopmentNames(useMemo(() => (row?.site_development_id ? [row.site_development_id] : []), [row?.site_development_id]))
  const siteLine = row ? signedRecordSiteLine(row, developments) : ''
  // How the paper was signed, from its consent row (finding 725): a paper handed over on our own device says so here.
  const [signedHow, setSignedHow] = useState<string | null>(null)
  const inPersonLine = row ? signedInPersonLine(signedHow) : ''
  // Who said they saw it signed, and when (finding 748): the press under a signing code, kept on the paper's row.
  const [witness, setWitness] = useState<{ witnessedAt: string | null; witnessName: string | null } | null>(null)
  const witnessLine = row && witness ? signedRecordWitnessLine(witness) : ''
  // The name typed on a signing code's page, when the signature's name is another (finding 792): the record shows both.
  const typedOnCodeName = row ? signedRecordTypedOnCodeName(row) : ''
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [signatureSignedUrl, setSignatureSignedUrl] = useState<string | null>(null)
  /**
   * The signature's image was asked for and did not open (punch list #403): said in words, not as a wait. Since the
   * owner's second decision an estimator reads it for an outside company's paper, so this is a failure, not a rule.
   */
  const [signatureDidNotOpen, setSignatureDidNotOpen] = useState(false)
  /** The form's layout was asked for. A read that brings none back says so in words, and the PDF still holds the answers. */
  const [formSchemaAsked, setFormSchemaAsked] = useState(false)
  /** Two-party forms (v2.2802): the office-section modal. */
  const [officeOpen, setOfficeOpen] = useState(false)
  const [formSchema, setFormSchema] = useState<FormSchema | null>(null)
  // Punch list #452: what the form opened with when it was sent, so an answer can say whether the signer changed it.
  // A read of its own that never fails the window: with nothing kept, the answers draw as before.
  const [sentValues, setSentValues] = useState<FormValues | null>(null)
  const sentFor = open && row?.form_template_id && row.status === 'signed' ? row.id : null
  useEffect(() => {
    setSentValues(null)
    if (!sentFor) return
    let cancelled = false
    void readSentValues(sentFor).then((v) => !cancelled && setSentValues(v))
    return () => {
      cancelled = true
    }
  }, [sentFor])
  const [pdfBusy, setPdfBusy] = useState(false)
  const [pdfError, setPdfError] = useState<string | null>(null)
  /** The link of a PDF whose new tab the browser held back: drawn as a press of its own (finding 624). */
  const [pdfHeldBack, setPdfHeldBack] = useState<string | null>(null)
  // Messages, cut 4c (v2.5294): the clauses a paper built from clauses was signed with, frozen on the copy.
  const [signedClauses, setSignedClauses] = useState<ClausePaperView | null>(null)
  // Punch list #389 step 3: the settings a job's paper built from settings was signed with, and whether its seal holds.
  const [keptSettings, setKeptSettings] = useState<{ kept: KeptJobSettings; holds: boolean | null } | null>(null)

  useEffect(() => {
    if (!open) {
      setRow(null)
      setError(null)
      setLoading(false)
      setSignatureSignedUrl(null)
      setFormSchema(null)
      setFormSchemaAsked(false)
      setPdfError(null)
      setSignedClauses(null)
      setKeptSettings(null)
      setSignedHow(null)
      return
    }
    if (!documentId?.trim()) {
      setRow(null)
      setError('Missing document.')
      return
    }

    const id = documentId.trim()
    let cancelled = false
    setLoading(true)
    setError(null)
    setRow(null)
    setSignatureSignedUrl(null)
    setSignedHow(null)
    setWitness(null)

    void (async () => {
      try {
        const doc = await withSupabaseRetry<PersonContractDocumentRow | null>(
          async () =>
            await supabase
              .from('person_contract_documents')
              .select(
                'id, document_name, person_name, party_name, signer_name, signer_title, signing_for, signing_code_id, site_address, site_development_id, site_prints_address, signing_body_html, signing_body_format, blank_values, canonical_document_url, url, status, signed_at, signer_printed_name, signer_consented_at, signer_signature_storage_path, form_template_id, form_values, form_hints, form_source, form_pdf_storage_path, form_scan_storage_path, form_keyed_by_user_id, office_completed_at, office_signer_printed_name, office_attested_at',
              )
              .eq('id', id)
              .maybeSingle(),
          'load person contract signed record',
        )
        if (cancelled) return

        if (!doc) {
          setError('Document not found or access denied.')
          return
        }
        if (doc.status !== 'signed') {
          setError('This paper is not signed yet, so it has no signed record.')
          return
        }
        setRow(doc)
        // How it was signed is on the paper's consent row alone (finding 725). A read of its own, beside the rest,
        // that never fails the window: a reader who is not answered, or a paper with no such row, gets no line.
        void (async () => {
          try {
            const consent = await withSupabaseRetry<{ method: string | null } | null>(
              async () => await supabase.from('esign_consents').select('method').eq('record_type', PAPER_CONSENT_RECORD_TYPE).eq('record_id', id).order('consented_at', { ascending: false }).limit(1).maybeSingle(),
              'load how the paper was signed',
              { maxRetries: 0 },
            )
            if (!cancelled) setSignedHow(consent?.method ?? null)
          } catch {
            if (!cancelled) setSignedHow(null)
          }
        })()
        // Who saw it signed is on the paper's own row, and their name on the people list (finding 748). A read of its
        // own that never fails the window: with no witness there is no line, and with no name the line says when.
        void (async () => {
          try {
            const seen = await withSupabaseRetry<{ witnessed_at: string | null; witnessed_by: string | null } | null>(
              async () => await supabase.from('person_contract_documents').select('witnessed_at, witnessed_by').eq('id', id).maybeSingle(),
              'load who saw the paper signed',
              { maxRetries: 0 },
            )
            if (cancelled || !seen?.witnessed_at) return
            setWitness({ witnessedAt: seen.witnessed_at, witnessName: null })
            if (!seen.witnessed_by) return
            const by = seen.witnessed_by
            const who = await withSupabaseRetry<{ name: string | null } | null>(async () => await supabase.from('users').select('name').eq('id', by).maybeSingle(), 'load the name of who saw the paper signed', { maxRetries: 0 })
            if (!cancelled && who?.name) setWitness({ witnessedAt: seen.witnessed_at, witnessName: who.name })
          } catch {
            // The line stays as far as it got: the time alone, or nothing.
          }
        })()
        // Not in the generated types yet: a read of its own, and a copy with none draws its body as before.
        const kept = await supabase.from('person_contract_documents' as never).select('clause_versions').eq('id', id).maybeSingle()
        const clauseVersions = kept.error ? null : (kept.data as unknown as { clause_versions?: unknown } | null)?.clause_versions
        if (!cancelled) setSignedClauses(signedClauseView(clauseVersions))
        const jobSettings = readKeptJobSettings(clauseVersions)
        // A browser with no SHA-256 of its own checks no seal: the settings draw without the line.
        const holds = jobSettings ? await sealHolds(clauseVersions).catch(() => null) : null
        if (!cancelled) setKeptSettings(jobSettings ? { kept: jobSettings, holds } : null)
        if (doc.form_template_id) {
          const { data: tpl } = await supabase.from('contract_form_templates' as never).select('schema').eq('id', doc.form_template_id).maybeSingle()
          if (!cancelled) {
            setFormSchema(((tpl as unknown as { schema?: FormSchema } | null)?.schema) ?? null)
            setFormSchemaAsked(true)
          }
        }
      } catch (e) {
        if (!cancelled) setError(formatErrorMessage(e, 'Could not load document'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [open, documentId])

  useEffect(() => {
    const path = row?.signer_signature_storage_path?.trim()
    setSignatureDidNotOpen(false)
    if (!path) {
      setSignatureSignedUrl(null)
      return
    }
    let cancelled = false
    void (async () => {
      try {
        const signed = await withSupabaseRetry(
          async () =>
            await supabase.storage.from('contract-signer-signatures').createSignedUrl(path, 3600),
          'contract signer signature url modal',
        )
        if (cancelled) return
        setSignatureSignedUrl(signed?.signedUrl ?? null)
        setSignatureDidNotOpen(!signed?.signedUrl)
      } catch {
        if (!cancelled) {
          setSignatureSignedUrl(null)
          // A reader the image did not open for reads that, never a wait that does not end.
          setSignatureDidNotOpen(true)
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [row?.signer_signature_storage_path, row?.id])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  async function openFormPdf(which: 'pdf' | 'scan' = 'pdf') {
    if (!row) return
    // The tab is opened here, in the press, and pointed at the link when it comes: a browser holds back a tab opened
    // after the answer, and the press then did nothing and said nothing (finding 624).
    const held = holdPdfWindow()
    setPdfBusy(true)
    setPdfError(null)
    setPdfHeldBack(null)
    try {
      const { data: sess } = await supabase.auth.getSession()
      const jwt = sess.session?.access_token
      if (!jwt) throw new Error('Not signed in.')
      const res = await fetch(`${supabaseUrl}/functions/v1/open-contract-form-pdf`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}`, apikey: anonKey },
        body: JSON.stringify({ person_contract_document_id: row.id, which }),
      })
      const json = (await res.json()) as { ok?: boolean; url?: string; error?: string }
      if (!res.ok || !json.url) throw new Error(json.error || 'Could not open the PDF.')
      if (!held.go(json.url)) setPdfHeldBack(json.url)
    } catch (e) {
      held.close()
      setPdfError(formatErrorMessage(e))
    } finally {
      setPdfBusy(false)
    }
  }

  // The PDF of a paper of plain words or clauses (punch list #376). One signed since then has it already; an older
  // one gets it made the first time someone opens it. A form opens its own PDF below.
  async function openPaperPdf() {
    if (!row) return
    // As a form's PDF above: the tab is opened in the press itself.
    const held = holdPdfWindow()
    setPdfBusy(true)
    setPdfError(null)
    setPdfHeldBack(null)
    try {
      const { data: sess } = await supabase.auth.getSession()
      const jwt = sess.session?.access_token
      if (!jwt) throw new Error('Not signed in.')
      const res = await fetch(`${supabaseUrl}/functions/v1/person-paper-pdf`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}`, apikey: anonKey },
        body: JSON.stringify({ person_contract_document_id: row.id }),
      })
      const json = (await res.json()) as { ok?: boolean; url?: string; error?: string }
      if (!res.ok || !json.url) throw new Error(json.error || 'Could not open the PDF.')
      if (!held.go(json.url)) setPdfHeldBack(json.url)
    } catch (e) {
      held.close()
      setPdfError(formatErrorMessage(e, 'Could not open the PDF.'))
    } finally {
      setPdfBusy(false)
    }
  }

  // The paper's own row says it is a form's: the form itself may have been deleted since (finding 982).
  const isForm = paperIsOfAForm(row)
  const formDeleted = isForm && !row?.form_template_id
  const twoParty = Boolean(formSchema && hasOfficeBoxes(formSchema))
  const facts = row && formSchema ? formFacts(formSchema, row.form_values ?? null, row.form_hints ?? null) : []
  const paperMissing = row && formSchema && row.form_source === 'paper' ? missingRequired(formSchema, { ...(row.form_values ?? {}), ...Object.fromEntries(Object.keys(row.form_hints ?? {}).map((k) => [k, 'x'])) }) : []

  const hasRenderableSigningBody =
    row?.status === 'signed' &&
    contractBodyHasRenderableDisplay(row.signing_body_html, row.signing_body_format)
  const canonical = row?.canonical_document_url?.trim()
  // What the paper says about its signer, when it kept more than the name beside the signature: a title, or a business.
  const signedBySays = row && (row.signer_title?.trim() || row.signing_for?.trim()) ? paperSaysLine({ name: row.signer_printed_name || row.signer_name, title: row.signer_title, signingFor: row.signing_for }) : ''
  const refUrl = row?.url?.trim()

  return (
    <div
      role="presentation"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 780,
        background: 'rgba(0,0,0,0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'calc(1rem + var(--app-top-chrome, 0px)) 1rem 1rem',
        boxSizing: 'border-box',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="person-contract-signed-record-title"
        style={{
          width: '100%',
          maxWidth: 720,
          maxHeight: 'min(92vh, 900px, 100%)',
          overflow: 'auto',
          background: 'var(--surface)',
          borderRadius: 8,
          boxShadow: '0 16px 48px rgba(0,0,0,0.2)',
          display: 'flex',
          flexDirection: 'column',
        }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '0.75rem',
            flexWrap: 'wrap',
            padding: '1rem 1.25rem',
            borderBottom: '1px solid var(--border)',
            position: 'sticky',
            top: 0,
            background: 'var(--surface)',
            zIndex: 1,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <h2 id="person-contract-signed-record-title" style={{ margin: 0, fontSize: '1.1rem' }}>
              Signed contract
            </h2>
            {/* Flex-wrap with nowrap segments: each phrase stays whole, so a
                narrow screen breaks between "Signed as" and the timestamp
                instead of orphaning "PM" onto its own line. */}
            {row && row.status === 'signed' ? (
              <p style={{ margin: '0.35rem 0 0', fontSize: '0.85rem', color: 'var(--text-muted)', display: 'flex', flexWrap: 'wrap', columnGap: '0.65rem' }}>
                {row.signer_printed_name?.trim() ? (
                  <span style={{ whiteSpace: 'nowrap' }}>
                    <strong>Signed as:</strong> {row.signer_printed_name.trim()}
                  </span>
                ) : null}
                {/* The name typed on the signing code's page, beside the signature's when the two differ (finding 792).
                    It wraps at its spaces, since its label is long for a phone. */}
                {typedOnCodeName ? (
                  <span style={{ overflowWrap: 'anywhere' }} data-testid="signed-record-typed-on-code">
                    <strong>{SIGNED_RECORD_TYPED_ON_CODE_LABEL}</strong> {typedOnCodeName}
                  </span>
                ) : null}
                {/* The day in words and the time to the minute, never the device's slashes and seconds (finding 788). */}
                {signedRecordSignedWhen(row.signer_consented_at) ? (
                  <span style={{ whiteSpace: 'nowrap' }} data-testid="signed-record-signed-when">
                    <strong>Signed:</strong> {signedRecordSignedWhen(row.signer_consented_at)}
                  </span>
                ) : signedRecordRecordedDay(row.signed_at) ? (
                  <span style={{ whiteSpace: 'nowrap' }} data-testid="signed-record-recorded-day">
                    <strong>Recorded:</strong> {signedRecordRecordedDay(row.signed_at)}
                  </span>
                ) : null}
              </p>
            ) : null}
            {/* A paper handed over on our own device: the office reads here that it was signed in person (finding 725). */}
            {inPersonLine ? (
              <p data-testid="signed-record-in-person" style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                {inPersonLine}
              </p>
            ) : null}
            {/* Whoever showed the signing code said they saw it signed (finding 748). */}
            {witnessLine ? (
              <p data-testid="signed-record-witness" style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: 'var(--text-muted)', overflowWrap: 'anywhere' }}>
                <ValueSentence text={witnessLine} />
              </p>
            ) : null}
            {/* The site the paper names: a signed paper of words says nothing of it unless the office ticked the print. */}
            {siteLine ? (
              <p data-testid="signed-record-site" style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: 'var(--text-muted)', overflowWrap: 'anywhere' }}>
                <ValueSentence text={siteLine} />
              </p>
            ) : null}
          </div>
          <button type="button" onClick={onClose} style={{ padding: '0.4rem 0.85rem', ...pressFloor }}>
            Close
          </button>
        </div>

        <div style={{ padding: '1rem 1.25rem 1.5rem' }}>
          {loading ? <p style={{ margin: 0, color: 'var(--text-muted)' }}>Loading…</p> : null}
          {error ? (
            <p style={{ margin: 0, color: 'var(--text-red-700)' }} role="alert">
              {error}
            </p>
          ) : null}
          {!loading && !error && row && row.status === 'signed' ? (
            <div
              style={{
                fontFamily: 'system-ui, sans-serif',
                border: '1px solid var(--border)',
                borderRadius: 8,
                padding: '1rem',
                background: 'var(--bg-page)',
              }}
            >
              {row.document_name ? (
                <h3 style={{ fontSize: '1.15rem', margin: '0 0 0.75rem', fontWeight: 600 }}>
                  {row.document_name}
                </h3>
              ) : null}
              <p
                style={{
                  fontSize: '0.95rem',
                  color: 'var(--text-700)',
                  marginTop: 0,
                  marginBottom: '1rem',
                }}
              >
                {/* An outside party's paper is filed under a stored name, never shown: it is for the party it names. */}
                <strong>For:</strong> {isPartyPaperName(row.person_name) ? (row.party_name ?? '').trim() || 'an outside party' : paperForName(row.person_name)}
              </p>
              {signedBySays ? (
                <p style={{ fontSize: '0.875rem', color: 'var(--text-700)', marginTop: '-0.6rem', marginBottom: '1rem' }} data-testid="signed-record-says">
                  {signedBySays}
                </p>
              ) : null}
              {onAddToList ? (
                <p style={{ fontSize: '0.875rem', marginTop: '-0.4rem', marginBottom: '1rem' }}>
                  They are on no list yet.{' '}
                  <button type="button" onClick={onAddToList} style={{ padding: 0, border: 'none', background: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: 'inherit', color: 'var(--text-link)', fontWeight: 600, ...pressFloor }}>
                    Add to a list
                  </button>
                </p>
              ) : null}

              {canonical ? (
                <p style={{ marginBottom: '1rem' }}>
                  <a
                    href={canonical}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: 'var(--text-link)', fontWeight: 600 }}
                  >
                    Open full document
                  </a>
                </p>
              ) : null}

              {!canonical && refUrl ? (
                <p style={{ marginBottom: '1rem' }}>
                  <a
                    href={refUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: 'var(--text-link)', fontWeight: 600 }}
                  >
                    Reference link
                  </a>
                </p>
              ) : null}

              {keptSettings && signedClauses ? <SignedJobSettings kept={keptSettings.kept} sealHolds={keptSettings.holds} lang={signedClauses.lang} /> : null}

              {signedClauses ? (
                <div data-signed-clauses style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '1rem', background: 'var(--bg-subtle)', marginBottom: '0.75rem' }}>
                  <ClausePaper paper={signedClauses} showTitle={false} />
                </div>
              ) : null}

              {hasRenderableSigningBody && row && signedClauses ? (
                <details style={{ marginBottom: '0.75rem' }}>
                  <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem' }}>The full agreement</summary>
                  <div style={{ maxHeight: 'min(50vh, 420px)', overflow: 'auto', border: '1px solid var(--border)', borderRadius: 8, padding: '1rem', background: 'var(--bg-subtle)', fontSize: '0.9rem', marginTop: '0.5rem' }}>
                    <ContractBodyDisplay format={row.signing_body_format} bodyHtml={signedCopyWords(row.signing_body_html, row.signing_body_format, row.blank_values)} ruleBlanks />
                  </div>
                </details>
              ) : null}

              {hasRenderableSigningBody && row && !signedClauses ? (
                <div
                  style={{
                    maxHeight: 'min(50vh, 420px)',
                    overflow: 'auto',
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    padding: '1rem',
                    background: 'var(--bg-subtle)',
                    fontSize: '0.9rem',
                    marginBottom: '0.75rem',
                  }}
                >
                  <ContractBodyDisplay format={row.signing_body_format} bodyHtml={signedCopyWords(row.signing_body_html, row.signing_body_format, row.blank_values)} ruleBlanks />
                </div>
              ) : null}

              {!isForm && (signedClauses || hasRenderableSigningBody) ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '0.75rem' }} data-testid="signed-paper-pdf">
                  <button type="button" onClick={() => void openPaperPdf()} disabled={pdfBusy} style={{ padding: '0.35rem 0.8rem', fontWeight: 600, fontSize: '0.8125rem', ...pressFloor }}>
                    {pdfBusy ? 'Opening…' : 'Open the PDF'}
                  </button>
                  {pdfError ? (
                    <span style={{ color: 'var(--text-red-700)', fontSize: '0.8125rem' }} role="alert">
                      {pdfError}
                    </span>
                  ) : null}
                  {pdfHeldBack ? (
                    <span role="status" data-testid="signed-paper-pdf-held-back" style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                      {PDF_WINDOW_WORDS.heldBack}{' '}
                      <a href={pdfHeldBack} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 600 }}>
                        {PDF_WINDOW_WORDS.openHere}
                      </a>
                    </span>
                  ) : null}
                </div>
              ) : null}

              {/* The copy by email (punch list #458, call 15): it draws itself for the office on a signed agreement, a form too. */}
              {row ? <SignedCopyEmailPress documentId={row.id} pressStyle={pressFloor} /> : null}

              {isForm ? (
                <div style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '0.85rem 1rem', background: 'var(--bg-subtle)', marginBottom: '0.75rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                      Form answers{' '}
                      {row.form_source ? <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>· {FORM_SOURCE_LABEL[row.form_source] ?? row.form_source}</span> : null}
                    </div>
                    <span style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                      {row.form_pdf_storage_path ? (
                        <button type="button" onClick={() => void openFormPdf('pdf')} disabled={pdfBusy} style={{ padding: '0.35rem 0.8rem', fontWeight: 600, fontSize: '0.8125rem', ...pressFloor }}>
                          {pdfBusy ? 'Opening…' : twoParty && !row.office_completed_at ? 'Open the PDF so far' : twoParty ? 'Open the finished PDF' : row.form_source === 'paper' ? 'Open the filled PDF' : 'Open signed PDF'}
                        </button>
                      ) : null}
                      {row.form_scan_storage_path ? (
                        <button type="button" onClick={() => void openFormPdf('scan')} disabled={pdfBusy} style={{ padding: '0.35rem 0.8rem', fontWeight: 600, fontSize: '0.8125rem', ...pressFloor }}>
                          {pdfBusy ? 'Opening…' : 'Open the paper scan'}
                        </button>
                      ) : null}
                    </span>
                  </div>
                  {pdfError ? (
                    <p style={{ margin: '0 0 0.5rem', fontSize: '0.8125rem', color: 'var(--text-red-700)' }} role="alert">
                      {pdfError}
                    </p>
                  ) : null}
                  {pdfHeldBack ? (
                    <p role="status" data-testid="signed-form-pdf-held-back" style={{ margin: '0 0 0.5rem', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                      {PDF_WINDOW_WORDS.heldBack}{' '}
                      <a href={pdfHeldBack} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 600 }}>
                        {PDF_WINDOW_WORDS.openHere}
                      </a>
                    </p>
                  ) : null}
                  {twoParty ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', margin: '0 0 0.6rem', padding: '0.5rem 0.7rem', borderRadius: 6, background: row.office_completed_at ? 'var(--bg-green-tint, #e8f3ea)' : 'var(--bg-amber-tint, #fdf1e3)', fontSize: '0.8125rem' }}>
                      <span style={{ fontWeight: 600 }}>Office section</span>
                      <span style={{ color: 'var(--text-muted)' }}>
                        {row.office_completed_at ? `completed ${new Date(row.office_completed_at).toLocaleDateString()}${row.office_signer_printed_name ? `, signed as ${row.office_signer_printed_name}` : ''}${row.office_attested_at ? ' · attested' : ''}` : 'not completed yet — the PDF is not final until it is'}
                      </span>
                      <button type="button" onClick={() => setOfficeOpen(true)} style={{ marginLeft: 'auto', padding: '0.3rem 0.7rem', fontWeight: 600, fontSize: '0.8125rem', ...pressFloor }}>
                        {row.office_completed_at ? 'View office section' : 'Complete the office section'}
                      </button>
                    </div>
                  ) : null}
                  {row.form_source === 'paper' ? (
                    <p style={{ margin: '0 0 0.5rem', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                      {signedOnPaperSentence({ signedAt: row.signed_at, printedName: row.signer_printed_name })}
                      {paperMissing.length > 0 ? ` Blank on the paper (required): ${paperMissing.map((m) => m.label).join(', ')}.` : ''}
                    </p>
                  ) : null}
                  {formDeleted ? (
                    <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }} data-testid="signed-record-form-deleted">
                      {SIGNED_RECORD_FORM_DELETED}
                    </p>
                  ) : formSchemaAsked && !formSchema ? (
                    <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }} data-testid="signed-record-layout-closed">
                      {SIGNED_RECORD_LAYOUT_DID_NOT_READ}
                    </p>
                  ) : facts.length === 0 ? (
                    <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>{formSchema ? (row.form_scan_storage_path ? 'The boxes were not keyed in; the scan is the record.' : 'No answers were stored on this row.') : 'Loading the form’s layout…'}</p>
                  ) : (
                    <dl style={{ display: 'grid', gridTemplateColumns: 'minmax(120px, max-content) 1fr', gap: '0.25rem 0.9rem', margin: 0, fontSize: '0.875rem' }}>
                      {facts.map((f) => (
                        <div key={f.key} style={{ display: 'contents' }}>
                          <dt style={{ color: 'var(--text-muted)' }}>{f.label}</dt>
                          <dd style={{ margin: 0, color: 'var(--text-strong)', fontVariantNumeric: 'tabular-nums' }}>
                            {f.value}
                            {f.sensitive ? <span style={{ marginLeft: '0.4rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>in the PDF only</span> : null}
                            {factSentWords(f, sentValues, row.form_values) ? (
                              <span data-sent-mark={f.key} style={{ marginLeft: '0.4rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                {factSentWords(f, sentValues, row.form_values)}
                              </span>
                            ) : null}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  <p style={{ margin: '0.6rem 0 0', fontSize: '0.75rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                    {SIGNED_RECORD_PDF_RULE}
                  </p>
                </div>
              ) : null}

              {/* Punch list #452: what the signer wrote about themselves, beside what their record holds. */}
              {isForm && formSchema && row.status === 'signed' ? <PaperDetailsOffer documentId={row.id} schema={formSchema} values={row.form_values ?? null} onAddToList={onAddToList} onTied={onTied} /> : null}

              {!hasRenderableSigningBody && !canonical && !refUrl && !isForm ? (
                <p style={{ color: 'var(--text-muted)', marginBottom: '0.75rem' }}>
                  No document content was stored for this contract.
                </p>
              ) : null}

              <div style={{ marginTop: '1rem' }}>
                <div style={{ fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>Signature</div>
                {row.signer_signature_storage_path?.trim() ? (
                  signatureSignedUrl ? (
                    <img
                      src={signatureSignedUrl}
                      alt="Signer signature"
                      style={{
                        display: 'block',
                        maxWidth: 400,
                        width: '100%',
                        border: '1px solid var(--border)',
                        borderRadius: 6,
                      }}
                    />
                  ) : (
                    <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', margin: 0 }} data-testid="signed-record-signature-wait">
                      {signatureDidNotOpen ? SIGNED_RECORD_SIGNATURE_DID_NOT_OPEN : 'Loading signature…'}
                    </p>
                  )
                ) : row.signer_printed_name?.trim() ? (
                  <div style={{ maxWidth: 400 }}>
                    <EstimateAcceptTypedSignatureLine
                      printedName={row.signer_printed_name.trim()}
                      consentAtIso={row.signer_consented_at}
                      ariaHidden
                    />
                  </div>
                ) : (
                  <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', margin: 0 }}>
                    No signature image or typed name on file.
                  </p>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    {officeOpen && row ? (
        <ContractFormOfficeModal
          documentId={row.id}
          onClose={() => setOfficeOpen(false)}
          onCompleted={() => {
            setOfficeOpen(false)
            onClose()
          }}
        />
      ) : null}
      </div>
  )
}
