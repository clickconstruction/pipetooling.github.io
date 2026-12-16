import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import { publicFunctionHeaders, sampleStateFromToken } from '../lib/customerSampleMode'
import { SampleModeBanner } from '../components/SampleModeBanner'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { SignerSteps } from '../components/contracts/SignerPagePieces'
import { SignerReachBox } from '../components/contracts/SignerReachBox'
import { CODE_PAGE_WORDS, SIGN_NAME_WORDS, codeHandOverOf, codeMarkAfterTyping, codeReachOfMark, signNameHint, signReachBoxOf, signReachCheck, signReachPart, type CodeLang, type CodeReach, type WalkUpBox } from '../lib/contracts/signingCodePage'
import AuthPublicLandingLayout from '../components/AuthPublicLandingLayout'
import EstimateCustomerThankYou from '../components/estimates/EstimateCustomerThankYou'
import { ContractAcceptSignatureForm } from '../components/contracts/ContractAcceptSignatureForm'
import { contractBodyHasRenderableDisplay } from '../lib/contractBodyFormat'
import { ContractBodyDisplay } from '../components/contracts/ContractBodyDisplay'
import { PaperReadBox } from '../components/contracts/PaperReadBox'
import { ClausePaper } from '../components/contracts/ClausePaper'
import { CLAUSE_SIGN_WORDS, clauseView, type ClausePaperPayload } from '../lib/contracts/clauseSign'
import type { EstimateAcceptSubmitPayload } from '../components/estimates/EstimateAcceptBody'
import { ContractFormFill } from '../components/contracts/formFill/ContractFormFill'
import { applyPrefill, schemaForParty, type FormPerson, type FormSchema, type FormValues, validateFormValues } from '../lib/forms/formSchema'
import { partyRegions, type PartyRegion } from '../lib/forms/formParties'
import { fillErrors, fillString, holdLineWords, type FillLang } from '../lib/forms/formFillState'
import { esignConsentText, type EsignAudience } from '../lib/esignConsent'
import { paperSaysLine } from '../lib/contracts/paperParty'
import { SITE_PRINT_LABEL } from '../../supabase/functions/_shared/paperSitePrint'
import { ValueLine, ValueLines, WorkedOutValue } from '../components/valuesInPlace/ValuesInPlace'
import { useAuth } from '../hooks/useAuth'
import { useSigningHoldsUpdatePill } from '../hooks/useSigningHoldsUpdatePill'
import { supabase } from '../lib/supabase'
import { withSupabaseRetry } from '../utils/errorHandling'
import { CONTRACT_DEAD_LINK_HEADING, CONTRACT_PAPER_NOT_READY_WORDS, contractDeadLinkKind, contractDeadLinkWords, contractLinkErrorWords, contractLinkOfficePhone, type ContractDeadLinkKind } from '../lib/contractAcceptLink'
import { showsUnfilledBlank } from '../lib/contracts/plainPaperBlanks'
import { deadLinkCall, portalFailure, portalFailureCause, portalFailureKind, type PortalFailureCause } from '../lib/portal/portalFailure'
import { sendOnceMore, signGoneWords } from '../lib/contractSignResend'
import { PortalFailureNote } from '../components/portal/PortalFailureNote'
import { SIGNER_LANG_PRESS } from '../components/contracts/signerFieldStyles'
import { useDocumentLang } from '../hooks/useDocumentLang'
import { CARD, HAIR, INK } from '../lib/portal/portalTheme'
import { PHONE_PRESS_MIN_HEIGHT } from '../lib/phonePress'
import { isSubPortalPath, jobPapersBackLabel } from '../lib/jobs/jobPapers'
import { armJobPapersBack, endJobPapersReturn, readJobPapersReturn } from '../lib/jobs/jobPapersReturnIo'
import { NEXT_PERSON_WORDS, nextPersonPath } from '../lib/contracts/codeNextPerson'
import { SIGNER_DONE_WORDS, signedCopyWords, signedLinkAudience, signerHasNoAppDoor } from '../lib/contracts/signerAfterSigning'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string

// The thank-you's one press takes a finger: 44 px tall, its words centred (v2.8462). It was 40 px on a phone.
const contractThankYouPrimaryLinkStyle: CSSProperties = {
  marginTop: '1.5rem',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  minHeight: 44,
  boxSizing: 'border-box',
  padding: '0.5rem 1.25rem',
  fontWeight: 600,
  background: '#ea580c',
  color: 'white',
  borderRadius: 6,
  textDecoration: 'none',
  textAlign: 'center',
}

type ContractThankYouCtaState =
  | { status: 'waiting_auth' }
  | { status: 'anon' }
  | { status: 'fetching' }
  | { status: 'signed_in'; pendingCount: number }

/** Contract Forms (v2.2797): a form row — the signer fills the template's PDF instead of reading a body. */
type FormPayload = {
  schema: FormSchema
  templateUrl: string
  revisionLabel: string | null
  person: FormPerson
  todayLabel: string
  /** Two-party forms (v2.2803): the office's regions, shaded on the page. */
  officeRegions?: PartyRegion[]
}

type LoadPayload = {
  id: string
  person_name: string
  /** Who signs and for whom, as the office sent it (punch list #403); '' on a paper sent before the signer was kept. */
  says: string
  /** Who the signer is to us, for the consent words the ledger keeps. */
  audience: EsignAudience
  document_name: string
  signing_body_html: string | null
  signing_body_format: string
  canonical_document_url: string | null
  form: FormPayload | null
  /** Messages, cut 4c (v2.5294): the paper built from clauses, in English and Spanish, at the revision signed. */
  clause_paper: ClausePaperPayload | null
  /**
   * The site's address, when the office ticked the box that prints it on the paper (punch list #439); else null. Shown
   * above the paper, and sent back with the signature so it is taken only from a page that showed it.
   */
  site_address: string | null
  /**
   * What this page showed in a plain paper's blanks, sealed by the signer's function (punch list #457, step 2d); null
   * for a paper with no blank. Sent back with the signature, so the copy keeps only values its signer read.
   */
  blank_seal: string | null
  /**
   * True for a paper off a signing code that holds no email and no mobile yet (punch list #471, step 3): the page
   * asks where the signed copy goes, after the paper, and sends the answer with the signature.
   */
  asks_reach: boolean
}

/** The box a signer reads a paper's words in: half a screen tall, scrolling, until **Full screen** opens it. */
const PAPER_BOX: CSSProperties = {
  maxHeight: 'min(50vh, 420px)',
  overflow: 'auto',
  border: '1px solid var(--border)',
  borderRadius: 8,
  padding: '1rem',
  background: 'var(--bg-subtle)',
  fontSize: '0.9rem',
}

export default function ContractAccept() {
  const [params] = useSearchParams()
  // A signer sent on by a signing code's page: the third step is lit, and the name they gave may be said under the
  // name box. The box is never filled for them (finding 736): the typed name is the signature's own act.
  const handOver = codeHandOverOf(useLocation().state)
  const token = params.get('t')?.trim() ?? ''
  // Signed on the office's device, handed over in person (`?inperson=1`, punch list #212, v2.6411): the page says so,
  // and the signature's consent is kept as in person.
  const inPerson = params.get('inperson') === '1'
  // What customers see (v2.2760): the sample token renders the sample agreement for a signed-in office user.
  const sample = sampleStateFromToken(token)
  const { user, loading: authLoading } = useAuth()

  const [loading, setLoading] = useState(true)
  /** A check the signer can fix, or a signature the page's own code words (an expired link, a paper that is not ready). */
  const [error, setError] = useState<string | null>(null)
  /**
   * A link with no paper to show, kept as its kind (finding 829): dead, expired, not ready, or an address with no
   * token. The page words it in the language the signer picked, and reads it again when they pick the other.
   */
  const [deadLink, setDeadLink] = useState<ContractDeadLinkKind | null>(null)
  /** The language of the page with no paper to show. It opens in English, and **Español** turns it. */
  const [deadLang, setDeadLang] = useState<CodeLang>('en')
  /** A load or a signature that failed, as kept (v2.5965): its class or the function's own known sentence, never other server text. */
  const [failure, setFailure] = useState<{ cause: PortalFailureCause; from: 'load' | 'sign' } | null>(null)
  /** The office's number, when a link that no longer works answered with it: the page offers **Call the office**. */
  const [deadLinkPhone, setDeadLinkPhone] = useState<string | null>(null)
  /** Bumped by Try again on a failed load: the paper reads again. */
  const [reloadKey, setReloadKey] = useState(0)
  /**
   * The signing answered that the paper changed (finding 714). Until the paper is read again nothing else can sign it,
   * so the sentence stands over any other line, in the language the paper is read in, with a press that reads it again.
   */
  const [paperChanged, setPaperChanged] = useState(false)
  /** The last signature sent, so Try again re-sends exactly it. */
  const lastSignRef = useRef<EstimateAcceptSubmitPayload | null>(null)
  /** A send of this page went unanswered (finding 715). Kept for the words of a later 404: the signature may be on file. */
  const lostSendRef = useRef(false)
  const [payload, setPayload] = useState<LoadPayload | null>(null)
  const [alreadySigned, setAlreadySigned] = useState(false)
  /** Who signed, to us, as a signed paper's link says it when opened again: that page has no paper to read it from. */
  const [signedAudience, setSignedAudience] = useState<EsignAudience | null>(null)
  const [thankYouTitle, setThankYouTitle] = useState('Thank you')
  const [thankYouBody, setThankYouBody] = useState('')
  const [printedName, setPrintedName] = useState('')
  // Where the signed copy goes, asked of a paper off a signing code (punch list #471, step 3): one box, an email or
  // a mobile. What was typed in the other is kept, and is not sent.
  const [reach, setReach] = useState<CodeReach>('email')
  const [reachEmail, setReachEmail] = useState('')
  const [reachMobile, setReachMobile] = useState('')
  const [reachMarked, setReachMarked] = useState<WalkUpBox | null>(null)
  const reachIds = useId()
  const [agreed, setAgreed] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)
  const [thankYouCta, setThankYouCta] = useState<ContractThankYouCtaState>({ status: 'waiting_auth' })
  // Papers before a job opens: this tab left a job's prompt to sign here, so the thank-you leads back to that job.
  // A sub with no login left from their own page, and goes back to it before any call to sign in.
  const [jobReturn] = useState(() => readJobPapersReturn())
  /** Two-party forms (v2.2803): the just-signed document still needs its office section — offered to a signed-in staff member on this device. */
  const [officePendingDocId, setOfficePendingDocId] = useState<string | null>(null)
  const [formValues, setFormValues] = useState<FormValues>({})
  const [formLang, setFormLang] = useState<FillLang>('en')
  // Messages, cut 4c (v2.5294): the language a paper built from clauses is read and signed in.
  const [paperLang, setPaperLang] = useState<'en' | 'es'>('en')
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})
  // What the form opened with, from the office or the roster (punch list #452): a value still as it came says so.
  const [formSeeded, setFormSeeded] = useState<FormValues>({})

  const showThankYou = done || alreadySigned
  // Finding 836: while the paper is open and not yet signed, the app's *A new version is ready* pill waits.
  useSigningHoldsUpdatePill(!!payload && !showThankYou)
  // Finding 516: an outside signer has no login and no dashboard, so the thank-you offers no press into the app.
  const noAppDoor = signerHasNoAppDoor(payload?.audience ?? signedAudience, inPerson)
  // A page handed over on our own device, off a signing code: the thank-you offers the next person the code's page
  // again (finding 726). Null for a paper opened by its own link.
  const nextPerson = inPerson ? nextPersonPath(token) : null
  // The page with no paper to show reads in a language of its own, and says so on the document (finding 829). Every
  // other face of this page leaves the document as it found it.
  const noPaperPage = !loading && !showThankYou && !payload && (deadLink != null || !!error || failure?.from === 'load')
  useDocumentLang(noPaperPage ? deadLang : null)

  useEffect(() => {
    if (!showThankYou) {
      setThankYouCta({ status: 'waiting_auth' })
      return
    }
    if (authLoading) {
      setThankYouCta({ status: 'waiting_auth' })
      return
    }
    if (!user) {
      setThankYouCta({ status: 'anon' })
      return
    }

    let cancelled = false
    setThankYouCta({ status: 'fetching' })
    void (async () => {
      try {
        const rows = (await withSupabaseRetry(
          () => supabase.rpc('list_my_contract_dashboard_prompts'),
          'list_my_contract_dashboard_prompts',
        )) as Array<{ id: string }>
        if (cancelled) return
        setThankYouCta({ status: 'signed_in', pendingCount: rows.length })
      } catch {
        if (!cancelled) setThankYouCta({ status: 'signed_in', pendingCount: 0 })
      }
    })()

    return () => {
      cancelled = true
    }
  }, [showThankYou, authLoading, user])

  useEffect(() => {
    if (!token) {
      setLoading(false)
      setDeadLink('missing')
      return
    }
    const ac = new AbortController()
    async function load() {
      setLoading(true)
      setError(null)
      setDeadLink(null)
      setFailure(null)
      setDeadLinkPhone(null)
      try {
        const res = await fetch(
          `${supabaseUrl}/functions/v1/get-contract-for-signer?token=${encodeURIComponent(token)}`,
          {
            signal: ac.signal,
            headers: await publicFunctionHeaders(sample),
          },
        )
        const json = (await res.json()) as Omit<LoadPayload, 'form' | 'says' | 'site_address' | 'blank_seal' | 'asks_reach'> & {
          /** Absent from a function older than the question: the page then asks nothing. */
          asks_reach?: unknown
          /** Absent from a function older than blanks: the page then hands none back. */
          blank_seal?: unknown
          form?: FormPayload | null
          /** Absent from a function older than the box that prints it: the page then shows none. */
          site_address?: unknown
          signer_name?: string | null
          signer_title?: string | null
          signing_for?: string | null
          code?: string
          error?: unknown
          thank_you_title?: string
          thank_you_body?: string
        }
        if (ac.signal.aborted) return
        if (res.status === 409 && json.code === 'already_signed') {
          setAlreadySigned(true)
          setSignedAudience(signedLinkAudience(json.audience))
          setPayload(null)
          setThankYouTitle('Thank you')
          setThankYouBody('')
          setLoading(false)
          return
        }
        if (!res.ok) {
          // Kept as a kind, never as a finished sentence, so the page can read it in the other language.
          const own = contractDeadLinkKind(res.status, json.code)
          if (own) {
            setDeadLink(own)
            setDeadLinkPhone(contractLinkOfficePhone(res.status, json.code, json))
          } else setFailure({ cause: portalFailureCause(res.status, json, 'open'), from: 'load' })
          setPayload(null)
          setLoading(false)
          return
        }
        setPayload({
          id: String(json.id),
          person_name: String(json.person_name ?? ''),
          // The line shows only when it says more than a name: a title, or the business they sign for.
          says: json.signer_title || json.signing_for ? paperSaysLine({ name: json.signer_name, title: json.signer_title, signingFor: json.signing_for }) : '',
          audience: json.audience === 'customer' || json.audience === 'outside' ? json.audience : 'sub',
          document_name: String(json.document_name ?? ''),
          signing_body_html: json.signing_body_html ?? null,
          signing_body_format:
            typeof json.signing_body_format === 'string' && json.signing_body_format ? json.signing_body_format : 'html',
          canonical_document_url: json.canonical_document_url ?? null,
          clause_paper: json.clause_paper && typeof json.clause_paper.revision === 'number' ? json.clause_paper : null,
          site_address: typeof json.site_address === 'string' && json.site_address.trim() ? json.site_address.trim() : null,
          blank_seal: typeof json.blank_seal === 'string' && json.blank_seal ? json.blank_seal : null,
          asks_reach: json.asks_reach === true,
          // Two-party forms (v2.2802): the signer sees only their boxes; the office's half is completed from the record.
          form: json.form && json.form.schema ? { ...json.form, schema: schemaForParty(json.form.schema, 'signer'), officeRegions: partyRegions(json.form.schema, 'office') } : null,
        })
        if (json.form && json.form.schema) {
          // Office-seeded values (lien waivers, v2.2970): the sender can pre-fill non-sensitive
          // boxes; the signer sees them filled and can change any of them. Roster prefill still
          // fills whatever is left empty.
          const seededRaw = (json.form as { values?: unknown }).values
          const seeded: Record<string, string> = {}
          if (seededRaw && typeof seededRaw === 'object') {
            for (const [k, v] of Object.entries(seededRaw as Record<string, unknown>)) if (typeof v === 'string' && v.trim()) seeded[k] = v
          }
          const opened = applyPrefill(schemaForParty(json.form.schema, 'signer'), seeded, json.form.person)
          setFormValues(opened)
          setFormSeeded(opened)
          setFormErrors({})
        }
      } catch (e) {
        if (!ac.signal.aborted) setFailure({ cause: portalFailureKind(e), from: 'load' })
      } finally {
        if (!ac.signal.aborted) setLoading(false)
      }
    }
    void load()
    return () => ac.abort()
  }, [token, sample, reloadKey])

  async function submitAccept(p: EstimateAcceptSubmitPayload) {
    if (!token) return
    if (!agreed) {
      setError('Please confirm that you agree to the contract.')
      return
    }
    if (sample) {
      // Nothing is saved in sample mode — the walkthrough just moves on to the thank-you.
      setThankYouTitle('Thank you')
      setThankYouBody('')
      setDone(true)
      return
    }
    if (payload?.form) {
      const problems = validateFormValues(payload.form.schema, formValues)
      // An answer whose shape is wrong for what its box is about holds the signing too: an email with no @, half an address.
      const marked = fillErrors(payload.form.schema, formValues, formLang)
      if (problems.length > 0 || Object.keys(marked).length > 0) {
        setFormErrors(marked)
        // The line names the boxes it waits on (finding 528): on a phone the marks are on a page too small to read.
        setError(holdLineWords(payload.form.schema, formValues, formLang))
        return
      }
      setFormErrors({})
    }
    setSubmitting(true)
    setError(null)
    setFailure(null)
    setPaperChanged(false)
    lastSignRef.current = p
    try {
      const formPart = payload?.form ? { formValues, formLang } : {}
      // A paper built from clauses signs at the revision the page showed, in the language it was read in. A job's paper
      // built from settings (#389) sends the seal of those words too: its settings can change with no new revision.
      const shownSeal = payload?.clause_paper?.[paperLang]?.sha256
      const clausePart = payload?.clause_paper && !payload.form ? { paperRevision: payload.clause_paper.revision, paperLang, ...(shownSeal ? { paperSeal: shownSeal } : {}) } : {}
      const consentPart = p.consent ? { esignConsent: p.consent } : {}
      // A paper that prints its site's address (punch list #439) is signed only from a page that showed it: the page
      // says which address it showed, and a signature with none is turned back to read the paper again.
      const sitePart = payload?.site_address ? { siteAddress: payload.site_address } : {}
      // A plain paper's blanks (punch list #457, step 2d): the page says which values it showed, the same way.
      const blankPart = payload?.blank_seal ? { blankSeal: payload.blank_seal } : {}
      const inPersonPart = inPerson ? { inPerson: true as const } : {}
      // A paper off a signing code says where its signed copy goes with the signature (punch list #471, step 3).
      const reachPart = payload?.asks_reach ? signReachPart(reach, reach === 'email' ? reachEmail : reachMobile) : {}
      const body =
        p.mode === 'type'
          ? { token, printedName: p.printedName, agreedTerms: true as const, ...formPart, ...clausePart, ...consentPart, ...inPersonPart, ...sitePart, ...blankPart, ...reachPart }
          : {
              token,
              printedName: p.printedName,
              signaturePngBase64: p.signaturePngBase64,
              agreedTerms: true as const,
              ...formPart,
              ...clausePart,
              ...consentPart,
              ...inPersonPart,
              ...sitePart,
              ...blankPart,
              ...reachPart,
            }
      // A phone's connection goes idle while the signer reads, and Safari does not send a POST again by itself
      // (finding 715). A send refused before any answer is sent once more; a second refusal shows the words.
      const res = await sendOnceMore(
        () =>
          fetch(`${supabaseUrl}/functions/v1/accept-contract`, {
            method: 'POST',
            headers: {
              apikey: anonKey,
              Authorization: `Bearer ${anonKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(body),
          }),
        {
          noAnswer: (e) => portalFailureKind(e) === 'network',
          pause: (ms) => new Promise((resolve) => window.setTimeout(resolve, ms)),
          onLost: () => {
            lostSendRef.current = true
          },
        },
      )
      const json = (await res.json()) as { ok?: boolean; code?: string; error?: unknown; alreadySigned?: boolean; documentId?: string; officeSectionPending?: boolean; signedCopy?: unknown }
      if (!res.ok) {
        // The page's own words by the answer's code; anything else by its class or the function's own known sentence.
        if (json.code === 'paper_changed') setPaperChanged(true)
        // The function read the email or the mobile as wrong: its box is marked, in the words the page would use.
        else if (signReachBoxOf(json)) {
          const box = signReachBoxOf(json)
          setReachMarked(box)
          setReach((was) => codeReachOfMark(box, was))
        }
        else if (json.code === 'form_invalid') setError(fillString(formLang, 'fixFirst'))
        else if (json.code === 'expired') setError(contractLinkErrorWords(410, 'expired'))
        else if (json.code === 'paper_not_ready') setError(contractLinkErrorWords(res.status, 'paper_not_ready'))
        // The link was replaced or the paper taken back while this page stood open (finding 691): the signer reads
        // what a fresh load of the same link reads, and never that the signature could not be recorded. But when a
        // send of this page went unanswered first, that send may have signed, and a signed paper's link answers 404
        // too (finding 698): then the words say what is known, never that the link is dead. The same for a 409 with
        // no code of the page's own: the send that went unanswered was still signing when this one arrived.
        else if (lostSendRef.current && (res.status === 404 || res.status === 409)) setError(signGoneWords(true))
        else if (res.status === 404) setError(contractLinkErrorWords(404, json.code))
        else setFailure({ cause: portalFailureCause(res.status, json, 'send'), from: 'sign' })
        return
      }
      if (json.alreadySigned) {
        setAlreadySigned(true)
        setThankYouTitle('Thank you')
        setThankYouBody('')
        return
      }
      setThankYouTitle('Thank you')
      // Finding 516: the page says a signed copy was emailed only when the function says it went.
      setThankYouBody(signedCopyWords(json.signedCopy))
      if (json.officeSectionPending && json.documentId) setOfficePendingDocId(json.documentId)
      setDone(true)
    } catch (e) {
      setFailure({ cause: portalFailureKind(e), from: 'sign' })
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <AuthPublicLandingLayout
        titleLinkText="Click Plumbing and Electrical"
        titleLinkAriaLabel="Visit Click Plumbing and Electrical (opens in new tab)"
        // The thin band on a phone, as the code's own page has it: the paper is on the first screen (finding 685).
        compact
      >
        <div className="auth-public-landing__signin-stack auth-public-landing__signin-stack--wide">
          <div className="auth-public-landing__signin-box">
            <p>Loading…</p>
          </div>
        </div>
      </AuthPublicLandingLayout>
    )
  }

  if (done || alreadySigned) {
    return (
      <AuthPublicLandingLayout
        titleLinkText="Click Plumbing and Electrical"
        titleLinkAriaLabel="Visit Click Plumbing and Electrical (opens in new tab)"
        compact
      >
        <div className="auth-public-landing__signin-stack auth-public-landing__signin-stack--wide">
          <div className="auth-public-landing__signin-box auth-public-landing__estimate-thankyou-inner">
            {sample ? <SampleModeBanner /> : null}
            <EstimateCustomerThankYou
              title={thankYouTitle}
              body={thankYouBody}
              footerImageSrc={`${import.meta.env.BASE_URL}pup.jpg`}
              // The card's own padding stands over the heading, and nothing is added to it (finding 1051).
              flushTop
            />
            <div style={{ textAlign: 'center', padding: '0 1rem 1.5rem' }}>
              {nextPerson ? (
                <div data-testid="contract-thank-you-next-person">
                  <Link to={nextPerson} style={contractThankYouPrimaryLinkStyle}>
                    {NEXT_PERSON_WORDS.press}
                  </Link>
                  <p style={{ margin: '0.5rem 0 0', fontSize: '0.9rem', color: 'var(--text-muted)' }}>{NEXT_PERSON_WORDS.lead}</p>
                </div>
              ) : null}
              {jobReturn ? (
                <Link to={jobReturn.path} onClick={() => (isSubPortalPath(jobReturn.path) ? endJobPapersReturn() : armJobPapersBack(jobReturn.jobId))} style={contractThankYouPrimaryLinkStyle} data-testid="contract-thank-you-back-to-job">
                  {jobPapersBackLabel(jobReturn.path)}
                </Link>
              ) : noAppDoor && !(thankYouCta.status === 'signed_in' && officePendingDocId) ? (
                <p data-testid="contract-thank-you-done" style={{ margin: '0.5rem 0 0', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                  {SIGNER_DONE_WORDS}
                </p>
              ) : thankYouCta.status === 'waiting_auth' || thankYouCta.status === 'fetching' ? (
                <p style={{ margin: '0.5rem 0 0', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                  Checking for more contracts…
                </p>
              ) : thankYouCta.status === 'anon' ? (
                <Link to="/sign-in" style={contractThankYouPrimaryLinkStyle}>
                  Sign in
                </Link>
              ) : thankYouCta.status === 'signed_in' && officePendingDocId ? (
                <>
                  <p style={{ margin: '0 0 0.6rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>You are signed in on this device. The office section can be completed now, while the documents are in front of you.</p>
                  <Link to={`/people?tab=contracts&doc=${encodeURIComponent(officePendingDocId)}`} style={contractThankYouPrimaryLinkStyle}>
                    Complete the office section
                  </Link>
                </>
              ) : thankYouCta.status === 'signed_in' && thankYouCta.pendingCount > 0 ? (
                <Link to="/dashboard" style={contractThankYouPrimaryLinkStyle}>
                  Go to dashboard
                </Link>
              ) : thankYouCta.status === 'signed_in' ? (
                <Link to="/dashboard" style={contractThankYouPrimaryLinkStyle}>
                  Return to ClickTooling
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      </AuthPublicLandingLayout>
    )
  }

  const loadFailed = failure?.from === 'load' ? portalFailure(failure.cause, 'open', deadLang) : null
  /** The signer reads the failure in the language of the paper or form they sign. */
  const signLang = payload?.form ? formLang : payload?.clause_paper ? paperLang : 'en'
  const signFailed = failure?.from === 'sign' ? portalFailure(failure.cause, 'send', signLang) : null
  // The language of the steps and the name box's words: the form's or the paper's own, as the consent line reads.
  const signWordsLang: CodeLang = (payload?.form ? formLang : payload?.clause_paper ? paperLang : 'en') === 'es' ? 'es' : 'en'
  if ((deadLink || error || loadFailed) && !payload) {
    // The signer's own words for the page, in the language they picked (finding 829). The press stays the same
    // element when the words turn, so it keeps the cursor.
    const otherLang: CodeLang = deadLang === 'en' ? 'es' : 'en'
    const said = deadLink ? contractDeadLinkWords(deadLink, deadLang) : (error ?? loadFailed?.message)
    return (
      <AuthPublicLandingLayout
        titleLinkText="Click Plumbing and Electrical"
        titleLinkAriaLabel="Visit Click Plumbing and Electrical (opens in new tab)"
        compact
      >
        <div className="auth-public-landing__signin-stack auth-public-landing__signin-stack--wide">
          <div className="auth-public-landing__signin-box" data-testid="contract-no-paper-page" lang={deadLang}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.85rem' }}>
              <h1 style={{ margin: 0, minWidth: 0, fontSize: '1.25rem', textAlign: 'left' }}>{CONTRACT_DEAD_LINK_HEADING[deadLang]}</h1>
              <button type="button" style={{ ...SIGNER_LANG_PRESS, flex: '0 0 auto' }} lang={otherLang} onClick={() => setDeadLang(otherLang)} data-testid="contract-no-paper-lang">
                {CODE_PAGE_WORDS[deadLang].other}
              </button>
            </div>
            <p style={{ color: 'var(--text-red-700)' }}>{said}</p>
            <PortalFailureNote failure={(deadLink || error) ? deadLinkCall(deadLinkPhone, deadLang) : loadFailed} lang={deadLang} doorsOnly onTryAgain={() => setReloadKey((n) => n + 1)} />
          </div>
        </div>
      </AuthPublicLandingLayout>
    )
  }

  if (!payload) return null

  // A plain paper whose words still show a blank is not offered to sign (punch list #457, step 2). No road sends one
  // while this page fills no blank, and this is the last stop for a road that did: the signer never reads braces.
  if (!payload.clause_paper && !payload.form && showsUnfilledBlank(payload.signing_body_html)) {
    return (
      <AuthPublicLandingLayout
        titleLinkText="Click Plumbing and Electrical"
        titleLinkAriaLabel="Visit Click Plumbing and Electrical (opens in new tab)"
        compact
      >
        <div className="auth-public-landing__signin-stack auth-public-landing__signin-stack--wide">
          <div className="auth-public-landing__signin-box">
            <h1 style={{ fontSize: '1.25rem' }}>Contract</h1>
            <p role="alert" data-testid="paper-shows-blank" style={{ color: 'var(--text-red-700)' }}>
              {CONTRACT_PAPER_NOT_READY_WORDS}
            </p>
          </div>
        </div>
      </AuthPublicLandingLayout>
    )
  }

  const hasRenderableSigningBody = contractBodyHasRenderableDisplay(
    payload.signing_body_html,
    payload.signing_body_format,
  )
  const canonical = payload.canonical_document_url?.trim()

  return (
    <AuthPublicLandingLayout
      titleLinkText="Click Plumbing and Electrical"
      titleLinkAriaLabel="Visit Click Plumbing and Electrical (opens in new tab)"
      compact
    >
      <div className="auth-public-landing__signin-stack auth-public-landing__signin-stack--wide">
        <div className="auth-public-landing__signin-box" style={{ maxWidth: 720 }}>
          {sample ? <SampleModeBanner /> : null}
          <h1 style={{ fontSize: '1.35rem', marginTop: 0 }}>{payload.document_name}</h1>
          {payload.says ? (
            <p data-testid="contract-accept-says" style={{ margin: '-0.4rem 0 1rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
              {payload.says}
            </p>
          ) : null}
          {payload.site_address ? (
            // The site's address, when the paper prints it (punch list #439): one fact on its own line above the paper,
            // so it is read before anything is signed. Its label follows the language the paper is read in.
            <div data-testid="contract-accept-site" style={{ margin: '0 0 1rem', padding: '0.6rem 0.8rem', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', fontSize: '0.95rem', overflowWrap: 'anywhere' }}>
              <ValueLines>
                <ValueLine label={SITE_PRINT_LABEL[payload.form ? formLang : payload.clause_paper ? paperLang : 'en']}>
                  <WorkedOutValue>{payload.site_address}</WorkedOutValue>
                </ValueLine>
              </ValueLines>
            </div>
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

          {payload.form ? (
            <ContractFormFill
              schema={payload.form.schema}
              shadedRegions={payload.form.officeRegions ?? []}
              templateUrl={payload.form.templateUrl}
              values={formValues}
              onValuesChange={(next) => {
                setFormValues(next)
                if (Object.keys(formErrors).length > 0) setFormErrors(fillErrors(payload.form!.schema, next, formLang))
              }}
              lang={formLang}
              onLangChange={setFormLang}
              errors={formErrors}
              seeded={formSeeded}
              todayLabel={payload.form.todayLabel}
              signature={printedName.trim() ? { mode: 'type', text: printedName.trim() } : null}
            />
          ) : null}

          {payload.clause_paper && !payload.form ? (
            <div data-clause-sign style={{ display: 'grid', gap: '0.5rem', marginBottom: '0.75rem' }}>
              <div role="group" aria-label={CLAUSE_SIGN_WORDS[paperLang].language} style={{ display: 'flex', gap: '0.35rem' }}>
                {(['en', 'es'] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    aria-pressed={paperLang === l}
                    onClick={() => setPaperLang(l)}
                    style={{ padding: '0.25rem 0.7rem', borderRadius: 999, border: '1px solid var(--border-strong)', background: paperLang === l ? 'var(--bg-blue-tint)' : 'var(--surface)', color: 'var(--text-base)', cursor: 'pointer', fontSize: '0.82rem' }}
                  >
                    {l === 'en' ? 'English' : 'Español'}
                  </button>
                ))}
              </div>
              <div style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '1rem', background: 'var(--bg-subtle)' }}>
                <ClausePaper paper={clauseView(payload.clause_paper[paperLang], payload.document_name)} showTitle={false} />
              </div>
              {hasRenderableSigningBody ? (
                <details>
                  <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem' }}>{CLAUSE_SIGN_WORDS[paperLang].full}</summary>
                  <div style={{ marginTop: '0.5rem' }}>
                    <PaperReadBox paperName={payload.document_name} lang={paperLang} testId="contract-accept-clause-words" boxStyle={PAPER_BOX}>
                      <ContractBodyDisplay format={payload.signing_body_format} bodyHtml={payload.signing_body_html} ruleBlanks />
                    </PaperReadBox>
                  </div>
                </details>
              ) : null}
            </div>
          ) : null}

          {hasRenderableSigningBody && !payload.form && !payload.clause_paper ? (
            // The paper's box, with Full screen over it (v2.9279): the same paper over the whole window, and back.
            <div style={{ marginBottom: '0.5rem' }}>
              <PaperReadBox paperName={payload.document_name} testId="contract-accept-paper" boxStyle={PAPER_BOX}>
                <ContractBodyDisplay
                  format={payload.signing_body_format}
                  bodyHtml={payload.signing_body_html}
                  ruleBlanks
                />
              </PaperReadBox>
            </div>
          ) : null}

          {!hasRenderableSigningBody && !canonical && !payload.form && !payload.clause_paper ? (
            <p style={{ color: 'var(--text-muted)' }}>This link has no contract to read. Ask the office to send it again before you sign.</p>
          ) : null}

          {inPerson ? (
            <p data-testid="contract-accept-in-person" style={{ margin: '0.6rem 0 0.2rem', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Signing in person with a Click Plumbing team member present.
            </p>
          ) : null}
          {handOver ? (
            <div style={{ margin: '0.75rem 0 0.25rem' }}>
              <SignerSteps steps={CODE_PAGE_WORDS[signWordsLang].steps} current={2} label={CODE_PAGE_WORDS[signWordsLang].stepsLabel} />
            </div>
          ) : null}
          <ContractAcceptSignatureForm
            nameField={{ label: SIGN_NAME_WORDS[signWordsLang].label, hint: signNameHint(signWordsLang, handOver) }}
            printedName={printedName}
            agreed={agreed}
            onPrintedNameChange={setPrintedName}
            onAgreedChange={setAgreed}
            formError={paperChanged ? CLAUSE_SIGN_WORDS[paperLang].changed : (error ?? signFailed?.message ?? null)}
            submitting={submitting}
            onSubmit={(p) => void submitAccept(p)}
            // The date under the typed signature keeps a line of its own, at the right edge (v2.9539, finding 1047).
            dateOnOwnLine
            {...(payload.asks_reach
              ? {
                  afterSignature: (
                    <SignerReachBox
                      ids={reachIds}
                      words={CODE_PAGE_WORDS[signWordsLang]}
                      reach={reach}
                      onReach={setReach}
                      email={reachEmail}
                      mobile={reachMobile}
                      onTyped={(box, value) => {
                        if (box === 'email') setReachEmail(value)
                        else setReachMobile(value)
                        setReachMarked((was) => codeMarkAfterTyping(was, box))
                      }}
                      marked={reachMarked}
                      // On our own device, handed from one person to the next, the box takes nothing the browser remembers.
                      fill={(kind) => (inPerson ? 'off' : kind)}
                      disabled={submitting}
                    />
                  ),
                  beforeSubmit: () => {
                    const box = signReachCheck(reach, reach === 'email' ? reachEmail : reachMobile)
                    setReachMarked(box)
                    return box === null
                  },
                }
              : {})}
            consent={esignConsentText({
              audience: payload.audience,
              lang: payload.form ? formLang : payload.clause_paper ? paperLang : 'en',
              documentNoun: payload.form ? (formLang === 'es' ? 'este formulario' : 'this form') : payload.clause_paper ? CLAUSE_SIGN_WORDS[paperLang].noun : 'this agreement',
            })}
            {...(payload.form
              ? {
                  heading: fillString(formLang, 'signHeading'),
                  disclosure: fillString(formLang, 'disclosure'),
                  agreeLabel: fillString(formLang, 'agree'),
                  submitLabel: fillString(formLang, 'submit'),
                }
              : payload.clause_paper && paperLang === 'es'
                ? {
                    heading: CLAUSE_SIGN_WORDS.es.heading,
                    disclosure: CLAUSE_SIGN_WORDS.es.disclosure,
                    agreeLabel: CLAUSE_SIGN_WORDS.es.agree,
                    submitLabel: CLAUSE_SIGN_WORDS.es.submit,
                  }
                : {})}
          />
          {paperChanged ? (
            // The paper changed since this page read it (finding 714). The press reads it again in place: the old words
            // leave the page first, so a reload that fails shows the load's own failure, and the signer agrees again
            // to the words now shown.
            <div style={{ textAlign: 'center', marginTop: '0.5rem' }}>
              <button
                type="button"
                data-testid="contract-accept-reload"
                onClick={() => {
                  setPaperChanged(false)
                  setAgreed(false)
                  setPayload(null)
                  setReloadKey((n) => n + 1)
                }}
                style={{ background: CARD, color: INK, border: `1px solid ${HAIR}`, borderRadius: 6, padding: '0.4rem 0.9rem', fontSize: 13, fontWeight: 600, cursor: 'pointer', minHeight: PHONE_PRESS_MIN_HEIGHT, fontFamily: 'inherit' }}
              >
                {CLAUSE_SIGN_WORDS[paperLang].reload}
              </button>
            </div>
          ) : null}
          <PortalFailureNote
            failure={signFailed}
            lang={signLang}
            doorsOnly
            onTryAgain={() => lastSignRef.current && void submitAccept(lastSignRef.current)}
            busy={submitting}
            style={{ marginTop: '0.5rem' }}
          />
        </div>
      </div>
    </AuthPublicLandingLayout>
  )
}
