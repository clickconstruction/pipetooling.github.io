import { useEffect, useMemo, useRef, useState } from 'react'
import { publicFunctionHeaders, sampleStateFromToken } from '../lib/customerSampleMode'
import { staffAwarePublicHeaders } from '../lib/publicFunctionStaffHeaders'
import { PUBLIC_PREVIEW_PARAM, isPreviewFlag } from '../lib/publicViewCounting'
import { SampleModeBanner } from '../components/SampleModeBanner'
import type { CSSProperties, ReactNode } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { ContractAcceptSignatureForm } from '../components/contracts/ContractAcceptSignatureForm'
import { esignConsentText } from '../lib/esignConsent'
import type { EstimateAcceptSubmitPayload } from '../components/estimates/EstimateAcceptBody'
import { formatPortalUsd } from '../lib/portal/portalPayload'
import { PORTAL_SHORT_ORIGIN, portalShortUrl } from '../lib/portal/portalShortOrigin'
import { CARD, COPPER, FAINT, HAIR, INK, MUTED, NOTE_BAND, PAPER, PAPER_GREEN, PAPER_RED } from '../lib/portal/portalTheme'
import { SUB_PORTAL_DEMO_PAYLOAD } from '../lib/subPortal/subPortalDemoFixture'
import {
  formatPayRunDay,
  formatSubPortalDate,
  subPortalT,
  type SubPortalLang,
  type SubPortalStringKey,
} from '../lib/subPortal/subPortalI18n'
import { isSubPortalSheetQueued, subPortalCustomerPaidDay, subPortalRailStep, subPortalUsualPay } from '../lib/subPortal/subPortalRail'
import { SUB_PORTAL_FOCUS_PARAM, isSubPortalFocused, parseSubPortalFocus, subPortalFocusDomId, type SubPortalFocus } from '../lib/subPortal/subPortalFocus'
import { PlansPill, SubPortalGuideButton, SubPortalGuideSheet } from '../components/subPortal/SubPortalGuide'
import { SubPortalDatePicker } from '../components/subPortal/SubPortalDatePicker'
import { SubPortalYourDays } from '../components/subPortal/SubPortalYourDays'
import { SubPortalMilesCard, type SubPortalMilesAnswer, type SubPortalMilesResult } from '../components/subPortal/SubPortalMilesCard'
import { mileRefusalKind, parseMilesCard } from '../lib/pay/mileReports'
import { SubPortalStatementsView, type SubPortalAnswer, type SubPortalAnswerResult } from '../components/subPortal/SubPortalStatementsView'
import { parseSubPortalAnswer } from '../lib/subPortal/subPortalPapersPayload'
import { paperDay } from '../../supabase/functions/_shared/subPapers'
import { SubPortalJobPapersCard } from '../components/subPortal/SubPortalJobPapersCard'
import { subPapersFirstLine } from '../lib/subPortal/subPortalJobPapers'
import { pickEndFromStart } from '../../supabase/functions/_shared/subPick'
import { subPortalGuide } from '../lib/subPortal/subPortalGuideStrings'
import { portalFailure, portalFailureCause, portalFailureKind, type PortalFailureCause } from '../lib/portal/portalFailure'
import { PortalFailureNote } from '../components/portal/PortalFailureNote'
import {
  parseSubPortalPayload,
  type SubPortalDoc,
  type SubPortalOffer,
  type SubPortalPayload,
  type SubPortalReference,
  type SubPortalSheet,
} from '../lib/subPortal/subPortalPayload'
import { LINK_MISSING_KEY } from '../lib/portal/linkMissingKey'

/**
 * Sub portal (sub-portal train): the no-login "Work & pay statement" behind a
 * minted capability link — the customer portal's sibling for subcontractors.
 * Jobs with agreed line items and open balances, the payment ledger (memos
 * sub-visible by design), sign-to-accept work offers, and paperwork STATUS.
 * Bilingual (EN/ES toggle), print-ready (the Print button is the PDF path),
 * deliberately single-theme light with every color painted explicitly.
 *
 * Since v2.7597 (punch list #371) a switch under the head, Today and Statements,
 * opens a second view of the same page: the sub's own papers
 * (`SubPortalStatementsView`). Today is this page as it always was, and Print
 * still prints it, whichever view is showing.
 *
 * Papers before a job opens (step 6): a job that requires papers stays shut to
 * the sub until each one is signed. The function holds that job's address,
 * scope and notes back, and the page draws one card per waiting job in place
 * of its sheets and offers (`SubPortalJobPapersCard`): the job's number, its
 * papers, and Read and sign. The money stays the sub's to read.
 */

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string

type PageState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  /** The statement did not open, as kept (v2.5965): its class or the function's own known sentence, in the page's language. */
  | { kind: 'failed'; failure: PortalFailureCause }
  | { kind: 'ready'; payload: SubPortalPayload }

const sectionHeadStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'baseline',
  justifyContent: 'space-between',
  gap: 10,
  borderBottom: `1px solid ${INK}`,
  paddingBottom: 5,
  marginTop: '2.1rem',
}
const sectionTitleStyle: CSSProperties = {
  fontSize: 12,
  fontWeight: 800,
  letterSpacing: '0.13em',
  textTransform: 'uppercase',
  margin: 0,
}
const sectionNoteStyle: CSSProperties = { fontSize: 11.5, color: MUTED }
const cardStyle: CSSProperties = {
  background: CARD,
  border: `1px solid ${HAIR}`,
  borderRadius: 8,
  marginTop: 13,
  overflow: 'hidden',
}

function money(n: number): string {
  return formatPortalUsd(n)
}

/** v2.2789: the documents a sheet work order incorporates by reference, collapsed under the scope. */
function ReferencesBlock({ references, exclusions, bond, specialProvisions, lang, t }: {
  references: SubPortalReference[]
  exclusions: string[]
  bond?: 'none' | 'furnished'
  specialProvisions?: string | null
  lang: SubPortalLang
  t: T
}) {
  if (references.length === 0 && exclusions.length === 0 && bond !== 'furnished' && !specialProvisions) return null
  return (
    <div style={{ marginTop: 8, fontSize: 12.5 }}>
      {exclusions.length > 0 && (
        <div style={{ marginTop: 4 }}>
          <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: MUTED }}>{t('exclusionsLabel')}</div>
          {exclusions.map((x, i) => (
            <div key={i} style={{ color: MUTED, padding: '2px 0', borderBottom: `1px dotted ${HAIR}` }}>{x}</div>
          ))}
        </div>
      )}
      {(bond === 'furnished' || specialProvisions) && (
        <div style={{ marginTop: 6, color: MUTED }}>
          {bond === 'furnished' ? t('bondFurnished') : null}
          {specialProvisions ? <div><strong>{t('specialProvisionsLabel')}:</strong> {specialProvisions}</div> : null}
        </div>
      )}
      {references.length > 0 && (
        <details style={{ marginTop: 6 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600, color: INK }}>{t('attachedByReference')}</summary>
          <ul style={{ margin: '4px 0 0', paddingLeft: 18, color: MUTED }}>
            {references.map((r, i) => (
              <li key={i} style={{ padding: '1px 0' }}>
                {r.name}
                {r.versionDate ? (
                  <span style={{ color: FAINT }}> · {r.kind === 'compliance' ? t('expiresOnShort', { date: formatSubPortalDate(r.versionDate, lang) }) : t('versionOf', { date: formatSubPortalDate(r.versionDate, lang) })}</span>
                ) : null}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

export default function SubPortal() {
  const [params] = useSearchParams()
  const { slug: slugParam } = useParams<{ slug?: string }>()
  const token = params.get('t')?.trim() ?? ''
  const slug = (slugParam ?? '').trim().toLowerCase()
  const demoMode = import.meta.env.DEV && params.get('demo') === '1'
  // What customers see (v2.2760): the sample token renders the fixture for a signed-in office user.
  const sample = sampleStateFromToken(token)
  // Office preview (journey-map #37): forwarded so the load is not counted as the sub looking.
  const preview = isPreviewFlag(params.get(PUBLIC_PREVIEW_PARAM))
  // "Show me on their portal" from the office's sheet story: scroll to the card and pulse a halo.
  const focus = useMemo(() => parseSubPortalFocus(params.get(SUB_PORTAL_FOCUS_PARAM)), [params])
  const [lang, setLang] = useState<SubPortalLang>('en')
  const [state, setState] = useState<PageState>({ kind: 'loading' })
  /** Bumped by Try again: the statement reads again. */
  const [reloadKey, setReloadKey] = useState(0)
  /** Today is the page a sub knows. Statements is their papers. A link can open on Statements (`?view=statements`). */
  const [view, setView] = useState<'today' | 'statements'>(() => (params.get('view') === 'statements' ? 'statements' : 'today'))

  const t = (key: SubPortalStringKey, vars?: Record<string, string>) => subPortalT(lang, key, vars)

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  useEffect(() => {
    let cancelled = false
    if (demoMode) {
      setState({ kind: 'ready', payload: SUB_PORTAL_DEMO_PAYLOAD })
      return
    }
    if (!token && !slug) {
      setState({ kind: 'error', message: LINK_MISSING_KEY })
      return
    }
    void (async () => {
      try {
        const query = `${token ? `token=${encodeURIComponent(token)}` : `slug=${encodeURIComponent(slug)}`}${preview ? `&${PUBLIC_PREVIEW_PARAM}=1` : ''}`
        const res = await fetch(`${supabaseUrl}/functions/v1/sub-portal?${query}`, {
          headers: sample ? await publicFunctionHeaders(sample) : await staffAwarePublicHeaders(),
        })
        const body: unknown = await res.json().catch(() => null)
        if (cancelled) return
        const payload = parseSubPortalPayload(body)
        if (!res.ok || !payload) {
          // The class, or the function's own known sentence, never other text: a dead link reads as one, anything else as a refusal.
          setState({ kind: 'failed', failure: res.ok ? 'refused' : portalFailureCause(res.status, body, 'open') })
          return
        }
        setState({ kind: 'ready', payload })
      } catch (e) {
        if (!cancelled) setState({ kind: 'failed', failure: portalFailureKind(e) })
      }
    })()
    return () => {
      cancelled = true
    }
  }, [token, slug, demoMode, sample, preview, reloadKey])

  const loadFailure = state.kind === 'failed' ? portalFailure(state.failure, 'open', lang) : null

  const submitToken = state.kind === 'ready' ? (state.payload.requestToken ?? token) : token

  /**
   * One answer from the Statements view (v2.7609): *Got it* on a payment, or *Something is wrong* on a statement
   * or a payment. It goes to the page's own function as a POST, with the link in the body. The sample and demo
   * pages send nothing and answer as the function would.
   */
  const answerFromPage = async (a: SubPortalAnswer): Promise<SubPortalAnswerResult> => {
    if (demoMode || sample) {
      const day = paperDay(state.kind === 'ready' && state.payload.papers?.ok ? state.payload.papers.ctx.today : '')
      // A sample page has no office copy to confirm, so a confirm answers as done and keeps nothing.
      if (a.action === 'confirm') return { ok: true }
      return a.action === 'got_it' ? { ok: true, received: { [a.key]: day } } : { ok: true, wrong: { about: a.about, key: a.key, day, note: a.note } }
    }
    try {
      const res = await fetch(`${supabaseUrl}/functions/v1/sub-portal${preview ? `?${PUBLIC_PREVIEW_PARAM}=1` : ''}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await staffAwarePublicHeaders()) },
        body: JSON.stringify({ ...(submitToken ? { token: submitToken } : { slug }), ...a }),
      })
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: unknown } | null
      // Two refusals have words of the page's own: the office looking at a sub's page, and a tenth note in a day.
      if (!res.ok || !json?.ok) return { ok: false, failure: portalFailureCause(res.status, json, 'send'), ...(res.status === 403 ? { say: 'answerOfficeLooking' as const } : res.status === 429 ? { say: 'answerTooManyNotes' as const } : {}) }
      return { ok: true, ...parseSubPortalAnswer(json) }
    } catch (e) {
      return { ok: false, failure: portalFailureKind(e) }
    }
  }

  /**
   * One press on the miles card (punch list #500): the miles a contractor typed, or none. It goes to the page's own
   * function as a POST, with the link in the body. The sample and demo pages send nothing.
   */
  const milesFromPage = async (a: SubPortalMilesAnswer): Promise<SubPortalMilesResult> => {
    if (demoMode || sample) return { ok: true, miles: null }
    try {
      const res = await fetch(`${supabaseUrl}/functions/v1/sub-portal${preview ? `?${PUBLIC_PREVIEW_PARAM}=1` : ''}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await staffAwarePublicHeaders()) },
        body: JSON.stringify({ ...(submitToken ? { token: submitToken } : { slug }), ...a }),
      })
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: unknown; miles?: unknown } | null
      // A refusal the function words is said in the page's own language.
      if (!res.ok || !json?.ok) return { ok: false, failure: portalFailureCause(res.status, json, 'send'), refusal: mileRefusalKind(json?.error) }
      return { ok: true, miles: parseMilesCard(json.miles) }
    } catch (e) {
      return { ok: false, failure: portalFailureKind(e) }
    }
  }

  return (
    <div
      data-theme="light"
      style={{
        minHeight: '100vh',
        background: PAPER,
        color: INK,
        fontFamily: `-apple-system, 'Segoe UI', Roboto, sans-serif`,
        padding: '2rem 1rem 4rem',
      }}
    >
      <style>{`
        @media print {
          body{background:#fff}
          [data-screen-only]{display:none !important}
          [data-print-only]{display:block !important}
          [data-print-page]{break-before:page;page-break-before:always}
          [data-avoid-break]{break-inside:avoid;page-break-inside:avoid}
        }
        [data-print-only]{display:none !important}
        @media print { [data-print-only]{display:block !important} }
        /* Sub sheet stage rail (v2.2767): four dots, one lit */
        .sp-rail{display:grid;grid-template-columns:repeat(4,1fr);position:relative;margin:10px 0 2px;z-index:0}
        .sp-rail::before{content:'';position:absolute;left:12.5%;right:12.5%;top:7px;height:2px;background:${HAIR}}
        .sp-st{position:relative;text-align:center;font-size:10.5px;letter-spacing:.02em;color:${FAINT};line-height:1.25;padding:0 2px}
        .sp-st i{display:block;width:14px;height:14px;border-radius:50%;background:${CARD};border:2px solid ${HAIR};margin:0 auto 5px;font-style:normal;font-size:9px;line-height:10px;color:#fff;box-sizing:border-box}
        .sp-st.done{color:${PAPER_GREEN}}
        .sp-st.done i{background:${PAPER_GREEN};border-color:${PAPER_GREEN}}
        .sp-st.now{color:${COPPER};font-weight:700}
        .sp-st.now i{background:${COPPER};border-color:${COPPER};box-shadow:0 0 0 3px #f6e6d8}
        .sp-st.done::after,.sp-st.now::after{content:'';position:absolute;top:7px;left:-50%;width:100%;height:2px;background:${PAPER_GREEN};z-index:-1}
        .sp-st:first-child::after{display:none}
        @media (max-width:400px){.sp-st{font-size:9.5px}}
        /* Office "Show me on their portal": a copper halo that lingers a few seconds, then lets go */
        .sp-focus{animation:sp-focus-pulse 4.6s ease-out 1 both}
        @keyframes sp-focus-pulse{0%{box-shadow:0 0 0 6px transparent,0 0 0 9px transparent;background:transparent}10%,74%{box-shadow:0 0 0 6px ${CARD},0 0 0 9px ${COPPER};background:#fbf1e8}100%{box-shadow:0 0 0 6px transparent,0 0 0 9px transparent;background:transparent}}
        @media (prefers-reduced-motion:reduce){.sp-focus{animation:none;box-shadow:0 0 0 6px ${CARD},0 0 0 9px ${COPPER};background:#fbf1e8}}
        @media print{.sp-focus{animation:none;box-shadow:none;background:transparent}}
        /* Statements showing: Today leaves the screen and stays the paper Print prints */
        .sp-today-off{display:none}
        @media print{.sp-today-off{display:block !important}}
      `}</style>
      <div style={{ maxWidth: 730, margin: '0 auto' }}>
        <div data-screen-only style={{ display: 'flex', justifyContent: 'flex-end', paddingBottom: 8 }}>
          <button
            type="button"
            aria-pressed={lang === 'es'}
            onClick={() => setLang((l) => (l === 'es' ? 'en' : 'es'))}
            style={{
              background: lang === 'es' ? INK : CARD,
              color: lang === 'es' ? '#fff' : INK,
              border: `1px solid ${lang === 'es' ? INK : HAIR}`,
              borderRadius: 999,
              padding: '0.3rem 0.9rem',
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {lang === 'es' ? 'English' : 'Español'}
          </button>
        </div>

        {sample ? <SampleModeBanner /> : null}
        {/* Letterhead */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap', padding: '0.2rem 0 1.1rem' }}>
          <div>
            <div style={{ fontSize: 27, fontWeight: 900, letterSpacing: '-0.03em', lineHeight: 1 }}>
              CLICK<span style={{ color: COPPER }}>.</span>
            </div>
            <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.22em', textTransform: 'uppercase', color: MUTED, marginTop: 4 }}>
              Plumbing, Electrical, and HVAC
            </div>
          </div>
          {state.kind === 'ready' && (
            <div style={{ textAlign: 'right', fontSize: 11.5, color: MUTED, lineHeight: 1.7 }}>
              {t('statementKind')}
              <br />
              {t('preparedOn')} {formatSubPortalDate(state.payload.preparedOn, lang)}
              {state.payload.company.phone ? (
                <>
                  <br />
                  {state.payload.company.phone}
                </>
              ) : null}
            </div>
          )}
        </div>
        <div style={{ height: 3, background: INK }} />

        {state.kind === 'loading' && (
          <div style={{ padding: '3rem 0', color: MUTED, fontSize: 14 }} aria-busy>
            {t('opening')}
          </div>
        )}

        {state.kind === 'error' && (
          <div style={{ padding: '2.2rem 0', maxWidth: '54ch' }}>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{t('couldNotOpenTitle')}</div>
            <p style={{ marginTop: 8, fontSize: 14, color: MUTED, lineHeight: 1.6 }}>{state.message}</p>
          </div>
        )}

        {loadFailure && (
          <div style={{ padding: '2.2rem 0', maxWidth: '54ch' }}>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{loadFailure.title}</div>
            {loadFailure.detail ? <p style={{ marginTop: 8, fontSize: 14, color: MUTED, lineHeight: 1.6 }}>{loadFailure.detail}</p> : null}
            <PortalFailureNote
              failure={loadFailure}
              lang={lang}
              doorsOnly
              onTryAgain={() => {
                setState({ kind: 'loading' })
                setReloadKey((n) => n + 1)
              }}
            />
          </div>
        )}

        {state.kind === 'ready' &&
          (() => {
            const papers = state.payload.papers
            const showing = papers && view === 'statements' ? 'statements' : 'today'
            // The switch is drawn only when the function handed papers over: a page without them is the page as it was.
            const switcher = papers ? (
              <div data-screen-only role="group" aria-label={`${t('viewToday')} / ${t('viewStatements')}`} style={{ display: 'inline-flex', gap: 3, marginTop: 16, padding: 3, border: `1px solid ${HAIR}`, borderRadius: 999, background: CARD }}>
                {(['today', 'statements'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={showing === v}
                    onClick={() => setView(v)}
                    style={{ background: showing === v ? INK : 'transparent', color: showing === v ? '#fff' : INK, border: 'none', borderRadius: 999, padding: '0.4rem 1.1rem', fontSize: 13.5, fontWeight: 700, cursor: 'pointer' }}
                  >
                    {t(v === 'today' ? 'viewToday' : 'viewStatements')}
                  </button>
                ))}
              </div>
            ) : null
            return (
              <>
                <div className={showing === 'statements' ? 'sp-today-off' : undefined}>
                  <SubPortalStatement payload={state.payload} lang={lang} t={t} submitToken={submitToken} focus={focus} switcher={switcher} onMiles={milesFromPage} />
                </div>
                {papers && showing === 'statements' ? <SubPortalStatementsView papers={papers} subName={state.payload.subName} lang={lang} t={t} switcher={switcher} onAnswer={answerFromPage} /> : null}
              </>
            )
          })()}
      </div>
    </div>
  )
}

function PrintPageHeader({ payload, t, lang }: { payload: SubPortalPayload; t: T; lang: SubPortalLang }) {
  return (
    <div
      data-print-only
      style={{
        fontSize: 10.5,
        color: MUTED,
        borderBottom: `1px solid ${HAIR}`,
        paddingBottom: 4,
        marginBottom: 14,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span>
          <b style={{ color: INK }}>CLICK.</b> · {payload.subName}
        </span>
        <span>
          {t('statementKind')} · {formatSubPortalDate(payload.preparedOn, lang)}
        </span>
      </div>
    </div>
  )
}

type T = (key: SubPortalStringKey, vars?: Record<string, string>) => string

function SubPortalStatement({
  payload,
  lang,
  t,
  submitToken,
  focus,
  switcher,
  onMiles,
}: {
  payload: SubPortalPayload
  lang: SubPortalLang
  t: T
  submitToken: string
  focus: SubPortalFocus | null
  /** The miles card's two presses (punch list #500). */
  onMiles: (answer: SubPortalMilesAnswer) => Promise<SubPortalMilesResult>
  /** The Today and Statements switch (v2.7597), drawn under the head. Null when the page has no papers. */
  switcher?: ReactNode
}) {
  const payRunDayLabel = formatPayRunDay(payload.payRun.day, lang)
  // "How do I get paid?" (v2.2922): the guide at the very bottom, a sheet on phones and a dialog on desktop.
  const [guideOpen, setGuideOpen] = useState(false)
  const queuedNow = useMemo(() => {
    if (!payload.payRun.nextRun) return 0
    return payload.sheets
      .filter((s) => s.open > 0 && s.payableAfter != null && s.payableAfter <= (payload.payRun.nextRun as string))
      .reduce((sum, s) => sum + s.open, 0)
  }, [payload])
  const laterAmount = Math.max(0, payload.totals.open - queuedNow)
  // Papers before a job opens: the jobs that wait on this sub's signature. Each draws one card in place of its rows.
  const jobPapers = payload.jobPapers ?? []
  const waitingJobIds = new Set(jobPapers.map((j) => j.jobId))
  const heldBack = (row: { papersFirstJobId?: string | null }) => !!row.papersFirstJobId && waitingJobIds.has(row.papersFirstJobId)
  const hasDays = payload.days.bookings.length > 0 || payload.days.offDays.length > 0 || payload.sheets.length > 0
  const openSheets = payload.sheets.filter((s) => !heldBack(s))
  const openOffers = payload.offers.filter((o) => !heldBack(o))
  // A held-back day keeps its dates and its job's number, and says why the address is not there.
  const days = useMemo(
    () => ({ ...payload.days, bookings: payload.days.bookings.map((b) => (b.papersFirstJobId ? { ...b, address: null, note: subPapersFirstLine(lang) } : b)) }),
    [payload.days, lang],
  )

  return (
    <div>
      {/* Statement head */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap', paddingTop: 22 }}>
        <div>
          <h1 style={{ fontSize: 19, fontWeight: 800, margin: 0 }}>{t('workAndPay')}</h1>
          <div style={{ fontSize: 14.5, marginTop: 3 }}>{payload.subName}</div>
          <div style={{ fontSize: 12, color: MUTED, marginTop: 2 }}>{t('currentAsOfToday')}</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: MUTED }}>
            {t('owedToYou')}
          </div>
          <div style={{ fontSize: 30, fontWeight: 800, lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}>
            {money(payload.totals.open)}
          </div>
          <div style={{ height: 3, background: COPPER, marginTop: 5 }} />
          {queuedNow > 0 && payRunDayLabel && payload.payRun.nextRun ? (
            <div style={{ fontSize: 12, color: PAPER_GREEN, fontWeight: 700, marginTop: 6, fontVariantNumeric: 'tabular-nums' }}>
              {money(queuedNow)} — {t('queuedForRun', { day: payRunDayLabel })}
            </div>
          ) : null}
          {laterAmount > 0 && queuedNow > 0 ? (
            <div style={{ fontSize: 12, color: MUTED, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
              {money(laterAmount)} —{' '}
              {lang === 'es' ? 'después (vea cada trabajo abajo)' : 'later (see each job below)'}
            </div>
          ) : null}
        </div>
      </div>

      {switcher ?? null}

      <div data-screen-only style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: 10, marginTop: 16 }}>
        {hasDays && (
          <a href="#your-days" style={{ marginRight: 'auto', color: COPPER, fontSize: 14, fontWeight: 700, padding: '10px 0' }}>{t('yourDays')} ↓</a>
        )}
        <span style={{ fontSize: 11, color: FAINT }}>{t('printHint')}</span>
        <button
          type="button"
          onClick={() => window.print()}
          style={{
            background: INK,
            color: '#fff',
            border: 'none',
            borderRadius: 6,
            padding: '0.5rem 1rem',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          🖨 {t('printStatement')}
        </button>
      </div>

      {payload.payRun.explainer ? (
        <div style={{ background: NOTE_BAND, borderRadius: 8, marginTop: 20, padding: '0.7rem 0.95rem', fontSize: 12.5, display: 'flex', gap: 10, lineHeight: 1.55 }} data-avoid-break>
          <span aria-hidden style={{ fontSize: 15 }}>🗓</span>
          <div>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', marginBottom: 2 }}>
              {t('howPayWorks')}
            </div>
            {payload.payRun.explainer}
          </div>
        </div>
      ) : null}

      {/* Jobs */}
      <div style={sectionHeadStyle}>
        <h2 style={sectionTitleStyle}>{t('yourJobs')}</h2>
        <span style={sectionNoteStyle}>{t('yourJobsNote')}</span>
      </div>
      {jobPapers.map((job) => (
        <SubPortalJobPapersCard
          key={job.jobId}
          job={job}
          sheets={payload.sheets.filter((s) => s.papersFirstJobId === job.jobId)}
          offers={payload.offers.filter((o) => o.papersFirstJobId === job.jobId)}
          lang={lang}
          t={t}
          today={payload.preparedOn}
          submitToken={submitToken}
          phone={payload.company.phone || null}
        />
      ))}
      {openSheets.length === 0 ? (
        jobPapers.length === 0 ? <p style={{ fontSize: 13.5, color: MUTED, marginTop: 12 }}>{t('noOpenJobs')}</p> : null
      ) : (
        openSheets.map((sheet) => (
          <SheetCard
            key={sheet.id}
            sheet={sheet}
            lang={lang}
            t={t}
            submitToken={submitToken}
            preparedOn={payload.preparedOn}
            payRunDayLabel={payRunDayLabel}
            focused={isSubPortalFocused(focus, 'sheet', sheet.id)}
            phone={payload.company.phone || null}
          />
        ))
      )}

      {/* Offers — screen only: a stale printed offer is a liability */}
      {openOffers.length > 0 && (
        <div data-screen-only>
          <div style={sectionHeadStyle}>
            <h2 style={sectionTitleStyle}>{t('newWork')}</h2>
            <span style={sectionNoteStyle}>{t('newWorkNote')}</span>
          </div>
          {openOffers.map((offer) => (
            <OfferCard key={offer.id} offer={offer} payload={payload} lang={lang} t={t} submitToken={submitToken} focused={isSubPortalFocused(focus, 'offer', offer.id)} />
          ))}
        </div>
      )}

      {/* Payments */}
      <div data-print-page>
        <PrintPageHeader payload={payload} t={t} lang={lang} />
        <div style={sectionHeadStyle}>
          <h2 style={sectionTitleStyle}>{t('paidToYou')}</h2>
          <span style={sectionNoteStyle}>{t('last90')}</span>
        </div>
        {payload.payments.length === 0 && payload.paymentTraces.length === 0 ? (
          <p style={{ fontSize: 13.5, color: MUTED, marginTop: 12 }}>{t('noPayments90')}</p>
        ) : (
          <>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, marginTop: 10 }}>
                <thead>
                  <tr>
                    {(['colDate', 'colJob', 'colNote', 'colAmount'] as const).map((k, i) => (
                      <th
                        key={k}
                        style={{
                          textAlign: i === 3 ? 'right' : 'left',
                          fontSize: 10,
                          fontWeight: 700,
                          letterSpacing: '0.1em',
                          textTransform: 'uppercase',
                          color: MUTED,
                          padding: '4px 0',
                          borderBottom: `1px solid ${HAIR}`,
                        }}
                      >
                        {t(k)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {/* v2.3605: the trace rows sit in the same ledger, by date, crossed out — a payment the office moved off this sheet or removed. */}
                  {payload.paymentTraces.map((tr, i) => (
                    <tr key={`trace-${i}`} data-testid="sub-portal-payment-trace" style={{ color: FAINT, textDecoration: 'line-through' }}>
                      <td style={{ padding: '6px 12px 6px 0', borderBottom: `1px dotted ${HAIR}`, whiteSpace: 'nowrap' }}>{formatSubPortalDate(tr.date, lang)}</td>
                      <td style={{ padding: '6px 12px 6px 0', borderBottom: `1px dotted ${HAIR}`, whiteSpace: 'nowrap' }}>{tr.jobNumber ?? '—'}</td>
                      <td style={{ padding: '6px 12px 6px 0', borderBottom: `1px dotted ${HAIR}` }}>
                        {tr.kind === 'removed' ? t('traceRemoved') : tr.toJobNumber ? t('traceMovedTo', { job: tr.toJobNumber }) : t('traceMoved')}
                      </td>
                      <td style={{ padding: '6px 0', borderBottom: `1px dotted ${HAIR}`, textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                        {tr.amount < 0 ? `−${money(Math.abs(tr.amount))}` : money(tr.amount)}
                      </td>
                    </tr>
                  ))}
                  {payload.payments.map((line, i) => (
                    <tr key={i}>
                      <td style={{ padding: '6px 12px 6px 0', borderBottom: `1px dotted ${HAIR}`, whiteSpace: 'nowrap' }}>
                        {formatSubPortalDate(line.date, lang)}
                      </td>
                      <td style={{ padding: '6px 12px 6px 0', borderBottom: `1px dotted ${HAIR}`, whiteSpace: 'nowrap' }}>
                        {line.jobNumber ?? '—'}
                      </td>
                      <td style={{ padding: '6px 12px 6px 0', borderBottom: `1px dotted ${HAIR}`, color: line.amount < 0 ? PAPER_RED : INK }}>
                        {line.memo ?? '—'}
                      </td>
                      <td
                        style={{
                          padding: '6px 0',
                          borderBottom: `1px dotted ${HAIR}`,
                          textAlign: 'right',
                          whiteSpace: 'nowrap',
                          fontVariantNumeric: 'tabular-nums',
                          color: line.amount < 0 ? PAPER_RED : INK,
                        }}
                      >
                        {line.amount < 0 ? `−${money(Math.abs(line.amount))}` : money(line.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {payload.payments.some((l) => l.amount < 0) && (
              <div style={{ fontSize: 11, color: FAINT, marginTop: 8 }}>{t('minusNote')}</div>
            )}
            {payload.paymentTraces.length > 0 && (
              <div style={{ fontSize: 11, color: FAINT, marginTop: 8 }}>{t('traceNote')}</div>
            )}
          </>
        )}
        <div
          data-avoid-break
          style={{
            background: CARD,
            border: `1px solid ${HAIR}`,
            borderRadius: 8,
            marginTop: 16,
            marginLeft: 'auto',
            maxWidth: 340,
            padding: '0.75rem 0.95rem',
            fontSize: 13.5,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14, padding: '3px 0' }}>
            <span>{t('earnedToDate')}</span>
            <span style={{ fontVariantNumeric: 'tabular-nums' }}>{money(payload.totals.earned)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14, padding: '3px 0' }}>
            <span>{t('paidToDate')}</span>
            <span style={{ fontVariantNumeric: 'tabular-nums' }}>{money(payload.totals.paid)}</span>
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: 14,
              fontWeight: 800,
              borderTop: `1px solid ${INK}`,
              marginTop: 5,
              paddingTop: 7,
            }}
          >
            <span>{t('balanceOwed')}</span>
            <span style={{ borderBottom: `3px double ${INK}`, fontVariantNumeric: 'tabular-nums' }}>
              {money(payload.totals.open)}
            </span>
          </div>
        </div>
      </div>

      {/* Paperwork */}
      <div data-print-page>
        <PrintPageHeader payload={payload} t={t} lang={lang} />
        <div style={sectionHeadStyle}>
          <h2 style={sectionTitleStyle}>{t('paperwork')}</h2>
          <span style={sectionNoteStyle}>{t('paperworkNote')}</span>
        </div>
        {payload.documents.length === 0 ? (
          <p style={{ fontSize: 13.5, color: MUTED, marginTop: 12 }}>{t('noPaperwork')}</p>
        ) : (
          payload.documents.map((doc) => (
            <DocRow key={doc.id} doc={doc} payload={payload} lang={lang} t={t} submitToken={submitToken} />
          ))
        )}
        <p style={{ fontSize: 12, color: MUTED, marginTop: 12, lineHeight: 1.55 }}>{t('paperworkReassure')}</p>

        {/* The short-address card PRINTS: it is the paper → phone bridge. */}
        {payload.slug ? (
          <div
            data-avoid-break
            style={{
              display: 'flex',
              gap: 16,
              alignItems: 'center',
              background: CARD,
              border: `1px solid ${HAIR}`,
              borderRadius: 8,
              marginTop: 26,
              padding: '0.9rem 0.95rem',
              flexWrap: 'wrap',
            }}
          >
            <QRCodeSVG value={portalShortUrl(payload.slug)} size={74} bgColor="#ffffff" fgColor={INK} />
            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ fontWeight: 700, fontSize: 13.5 }}>{t('yourPage')}</div>
              <div style={{ color: COPPER, fontWeight: 700, fontSize: 13.5, overflowWrap: 'anywhere' }}>
                {PORTAL_SHORT_ORIGIN.replace(/^https:\/\//, '')}{payload.slug}
              </div>
              <div style={{ fontSize: 12, color: MUTED, marginTop: 2, lineHeight: 1.5 }}>{t('yourPageBody')}</div>
            </div>
          </div>
        ) : null}
      </div>

      {payload.miles ? (
        <section style={{ marginTop: 22 }} data-screen-only>
          <h2 style={sectionTitleStyle}>{t('milesTitle')}</h2>
          <SubPortalMilesCard miles={payload.miles} lang={lang} t={t} onAnswer={onMiles} phone={payload.company.phone || null} />
        </section>
      ) : null}

      {hasDays && (
        <section style={{ marginTop: 22 }} data-screen-only>
          <h2 id="your-days" tabIndex={-1} style={sectionTitleStyle}>{t('yourDays')}</h2>
          <SubPortalYourDays
            days={days}
            todayYmd={payload.preparedOn}
            lang={lang}
            t={t}
            onToggleOff={async (day, off) => {
              if (sampleStateFromToken(submitToken)) return { ok: true }
              try {
                const res = await fetch(`${supabaseUrl}/functions/v1/submit-sub-portal`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ token: submitToken, kind: 'day_off', day, off }),
                })
                const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: unknown } | null
                if (!res.ok || !json?.ok) return { ok: false, failure: portalFailureCause(res.status, json, 'send') }
                return { ok: true }
              } catch (e) {
                return { ok: false, failure: portalFailureKind(e) }
              }
            }}
            phone={payload.company.phone || null}
          />
        </section>
      )}

      <SubPortalGuideButton lang={lang} onOpen={() => setGuideOpen(true)} />
      <div style={{ marginTop: 30, fontSize: 11, color: FAINT, textAlign: 'center' }}>
        {t('footer')}
        {payload.company.phone ? `: ${payload.company.phone}` : ''}
      </div>
      <SubPortalGuideSheet lang={lang} open={guideOpen} onClose={() => setGuideOpen(false)} phone={payload.company.phone || null} />
    </div>
  )
}

type WorkDoneUi = { kind: 'idle' } | { kind: 'asking' } | { kind: 'sending' } | { kind: 'done' }

/**
 * The office's "Show me on their portal" landing: once the card is on the
 * page, scroll it to the middle and wear the copper halo for a few seconds.
 * Reduced-motion viewers get a plain jump and a steady ring.
 */
function useSubPortalFocusPulse(focused: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  const [lit, setLit] = useState(false)
  useEffect(() => {
    if (!focused) return
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const show = window.setTimeout(() => {
      ref.current?.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' })
      setLit(true)
    }, 120)
    const hide = window.setTimeout(() => setLit(false), 5200)
    return () => {
      window.clearTimeout(show)
      window.clearTimeout(hide)
    }
  }, [focused])
  return { ref, className: lit ? 'sp-focus' : undefined }
}

/**
 * One job card (v2.2767 stages): line items, the Agreed · Paid · Open row,
 * the four-dot tracker rail with its plain-words sentence, the office's
 * pay-when line, and — only while the sheet is waiting on work — the sub's
 * one button: "My work here is done" (optional note → the office walks it).
 */
function SheetCard({
  sheet,
  lang,
  t,
  submitToken,
  preparedOn,
  payRunDayLabel,
  focused,
  phone,
}: {
  sheet: SubPortalSheet
  lang: SubPortalLang
  t: T
  submitToken: string
  preparedOn: string
  payRunDayLabel: string | null
  focused: boolean
  /** The office's number, offered beside a refusal. */
  phone: string | null
}) {
  const focusPulse = useSubPortalFocusPulse(focused)
  const [stage, setStage] = useState(sheet.stage)
  const [stageChangedOn, setStageChangedOn] = useState(sheet.stageChangedOn)
  const [stageSource, setStageSource] = useState(sheet.stageSource)
  const [ui, setUi] = useState<WorkDoneUi>({ kind: 'idle' })
  const [note, setNote] = useState('')
  /** Each send's failure as kept (v2.5965), its class or the function's own known sentence: the words follow the page's language. */
  const [error, setError] = useState<PortalFailureCause | null>(null)
  // v2.2931: their part, their percent. Chips select; one button sends; 100 opens the done confirm.
  const [progress, setProgress] = useState<number>(sheet.progress?.pct ?? 0)
  const [progressOn, setProgressOn] = useState<string | null>(sheet.progress?.on ?? null)
  const [pend, setPend] = useState<number | null>(null)
  const [progNote, setProgNote] = useState('')
  const [progUi, setProgUi] = useState<{ kind: 'idle' } | { kind: 'sending' } | { kind: 'sent'; text: string }>({ kind: 'idle' })
  const [progError, setProgError] = useState<PortalFailureCause | null>(null)
  const shownPct = pend ?? progress
  const pctChanged = pend != null && pend !== progress
  const noteTyped = progNote.trim() !== ''
  const showSend = shownPct === 100 || pctChanged || noteTyped

  async function sendProgress() {
    const pct = pctChanged ? pend : null
    const note = progNote.trim()
    setProgUi({ kind: 'sending' })
    setProgError(null)
    const finish = () => {
      if (pct != null) setProgress(pct)
      setProgressOn(preparedOn)
      setPend(null)
      setProgNote('')
      setProgUi({ kind: 'sent', text: pct != null ? t('progressSent', { n: String(pct) }) : t('noteSent') })
    }
    if (sampleStateFromToken(submitToken)) {
      finish()
      return
    }
    try {
      const res = await fetch(`${supabaseUrl}/functions/v1/submit-sub-portal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: submitToken, kind: 'progress', laborJobId: sheet.id, ...(pct != null ? { pct } : {}), note }),
      })
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: unknown } | null
      if (res.ok && json?.ok) {
        finish()
        return
      }
      setProgError(portalFailureCause(res.status, json, 'send'))
      setProgUi({ kind: 'idle' })
    } catch (e) {
      setProgError(portalFailureKind(e))
      setProgUi({ kind: 'idle' })
    }
  }

  // v2.2928: their dates, movable inside the window until the day before.
  const [dates, setDates] = useState(sheet.dates)
  const [dateUi, setDateUi] = useState<{ kind: 'idle' } | { kind: 'picking'; start: string | null } | { kind: 'sending'; start: string } | { kind: 'moved' }>(() => (sheet.dates?.changeRequested && sheet.dates.window ? { kind: 'picking', start: null } : { kind: 'idle' }))
  const [dateError, setDateError] = useState<PortalFailureCause | null>(null)

  async function moveDates(start: string) {
    if (!dates) return
    const end = pickEndFromStart(start, dates.workDays)
    setDateUi({ kind: 'sending', start })
    setDateError(null)
    const finish = () => {
      setDates({ ...dates, start, end, changeRequested: null })
      setDateUi({ kind: 'moved' })
    }
    if (sampleStateFromToken(submitToken)) {
      finish()
      return
    }
    try {
      const res = await fetch(`${supabaseUrl}/functions/v1/submit-sub-portal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: submitToken, kind: 'pick_dates', commitmentId: dates.commitmentId, pickedStart: start, pickedEnd: end }),
      })
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: unknown } | null
      if (res.ok && json?.ok) {
        finish()
        return
      }
      setDateError(portalFailureCause(res.status, json, 'send'))
      setDateUi({ kind: 'picking', start })
    } catch (e) {
      setDateError(portalFailureKind(e))
      setDateUi({ kind: 'picking', start })
    }
  }

  // The fourth dot (v2.2854): Waiting on customer + a payable-after date = the
  // office has promised a pay run; the calendar is all that is left.
  const queued = isSubPortalSheetQueued({ stage, payableAfter: sheet.payableAfter })
  // The customer paid (punch list #388, step 2): the bill this sheet rides on is paid in full and no pay
  // run day is set yet. Queued wins, since a promised day says more than the payment behind it.
  const customerPaid = subPortalCustomerPaidDay({ stage, payableAfter: sheet.payableAfter, customerPaidOn: sheet.customerPaidOn })
  const customerPaidLabel = customerPaid ? formatSubPortalDate(customerPaid, lang) : null
  // The usual pay time (step 3): one line under the waiting sentence, gone once the customer pays or the sheet is queued.
  const usualPay = subPortalUsualPay({ stage, payableAfter: sheet.payableAfter, customerPaidOn: sheet.customerPaidOn, usualPayWeeks: sheet.usualPayWeeks })

  const payWhenParts: string[] = []
  if (sheet.payableAfter) payWhenParts.push(t('payableAfter', { date: formatSubPortalDate(sheet.payableAfter, lang) }))
  // Once the customer has paid, the hold's reason sits right under that sentence, never apart from it.
  if (sheet.payHoldReason && !customerPaid) payWhenParts.push(sheet.payHoldReason)
  const stageIndex = subPortalRailStep({ stage, payableAfter: sheet.payableAfter })
  const railLabels = [t('railWork'), t('railWalk'), t('railCustomer'), t('railPaid')]
  const chip = queued
    ? { label: payRunDayLabel ? t('chipQueued', { day: payRunDayLabel }) : t('chipQueuedNoDay'), bg: '#e8f3ea', fg: PAPER_GREEN }
    : customerPaidLabel
      ? { label: t('chipCustomerPaid', { date: customerPaidLabel }), bg: '#e8f3ea', fg: PAPER_GREEN }
    : stage === 'working'
      ? { label: t('inProgress'), bg: '#e7effa', fg: '#1d4e89' }
      : stage === 'walkthrough'
        ? { label: t('chipWalk'), bg: '#f6e6d8', fg: COPPER }
        : { label: t('chipCustomer'), bg: '#f6e6d8', fg: COPPER }
  const changedLabel = stageChangedOn ? formatSubPortalDate(stageChangedOn, lang) : null
  const sentence = queued
    ? t('stageQueuedLine')
    : stage === 'working'
      ? t('stageWorkingLine')
      : stage === 'walkthrough'
        ? stageSource === 'portal' && changedLabel
          ? t('stageWalkPortalLine', { date: changedLabel })
          : t('stageWalkOfficeLine')
        : t('stageCustomerLine', { date: changedLabel ? (lang === 'es' ? ` el ${changedLabel}` : ` ${changedLabel}`) : '' })

  async function markWorkDone() {
    setUi({ kind: 'sending' })
    setError(null)
    const finish = (on: string) => {
      setStage('walkthrough')
      setStageChangedOn(on)
      setStageSource('portal')
      setUi({ kind: 'done' })
    }
    // Nothing is saved in sample mode — the walkthrough just shows the answered state.
    if (sampleStateFromToken(submitToken)) {
      finish(preparedOn)
      return
    }
    try {
      const res = await fetch(`${supabaseUrl}/functions/v1/submit-sub-portal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: submitToken, kind: 'mark_work_done', laborJobId: sheet.id, note: note.trim() }),
      })
      const json = (await res.json().catch(() => null)) as { ok?: boolean; stageChangedOn?: string; error?: unknown } | null
      if (res.ok && json?.ok) {
        finish(typeof json.stageChangedOn === 'string' && json.stageChangedOn ? json.stageChangedOn : preparedOn)
        return
      }
      setError(portalFailureCause(res.status, json, 'send'))
      setUi({ kind: 'asking' })
    } catch (e) {
      setError(portalFailureKind(e))
      setUi({ kind: 'asking' })
    }
  }

  const where = sheet.address ?? sheet.jobNumber ?? t('workOrder')

  return (
    <div style={cardStyle} data-avoid-break>
      <div
        style={{
          background: NOTE_BAND,
          padding: '0.5rem 0.9rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ fontSize: 13.5 }}>
          <span style={{ fontWeight: 700 }}>{sheet.jobNumber ?? t('workOrder')}</span>
          {sheet.address ? <span style={{ color: MUTED }}> · {sheet.address}</span> : null}
        </div>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          {sheet.plansUrl ? <span data-screen-only title={subPortalGuide(lang).plansCaption}><PlansPill href={sheet.plansUrl} label={subPortalGuide(lang).plansPill} /></span> : null}
          <span
            style={{
              fontSize: 10,
              fontWeight: 700,
              letterSpacing: '0.07em',
              textTransform: 'uppercase',
              borderRadius: 999,
              padding: '3px 9px',
              background: chip.bg,
              color: chip.fg,
              whiteSpace: 'nowrap',
            }}
          >
            {chip.label}
          </span>
        </span>
      </div>
      <div style={{ padding: '0.65rem 0.9rem 0.8rem' }}>
        {dates && (
          <div style={{ border: `1px solid ${HAIR}`, borderRadius: 8, padding: '8px 10px', marginBottom: 8, background: PAPER }} data-avoid-break>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', borderRadius: 999, padding: '3px 9px', background: '#f6e6d8', color: COPPER }}>{t('yourDates')}</span>
              <span style={{ fontWeight: 700, fontSize: 14 }}>
                {formatSubPortalDate(dates.start, lang)}{dates.end !== dates.start ? ` – ${formatSubPortalDate(dates.end, lang)}` : ''}
              </span>
            </div>
            {dates.changeRequested && dateUi.kind !== 'moved' ? (
              <div style={{ marginTop: 6, border: `1px solid ${COPPER}`, background: '#f6e6d8', borderRadius: 6, padding: '6px 9px', fontSize: 12.5, lineHeight: 1.5 }}>
                <strong style={{ color: COPPER }}>{t('changeRequested')}</strong>{dates.changeRequested.note ? ` — ${dates.changeRequested.note}` : ''}
                {dates.window ? <div>{t('changeRequestedBody', { start: formatSubPortalDate(dates.window.start, lang), end: formatSubPortalDate(dates.window.end, lang) })}</div> : null}
              </div>
            ) : null}
            <div style={{ fontSize: 12.5, color: MUTED, marginTop: 4, lineHeight: 1.5 }}>
              {dateUi.kind === 'moved'
                ? <strong style={{ color: PAPER_GREEN }}>{t('pickMoved')}</strong>
                : dates.window
                  ? dates.changeUntil
                    ? t('yourDatesMove', { start: formatSubPortalDate(dates.window.start, lang), end: formatSubPortalDate(dates.window.end, lang), date: formatSubPortalDate(dates.changeUntil, lang) })
                    : t('yourDatesFixed')
                  : t('yourDatesOffice')}
            </div>
            {dates.window && (dates.changeUntil || dates.changeRequested) && dateUi.kind === 'idle' && stage === 'working' ? (
              <div data-screen-only style={{ marginTop: 6 }}>
                <button type="button" onClick={() => setDateUi({ kind: 'picking', start: null })} style={{ background: CARD, color: INK, border: `1px solid ${HAIR}`, borderRadius: 6, padding: '0.4rem 0.9rem', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                  {t('change')}
                </button>
              </div>
            ) : null}
            {dates.window && (dateUi.kind === 'picking' || dateUi.kind === 'sending') ? (
              <div data-screen-only style={{ marginTop: 8 }}>
                <SubPortalDatePicker window={dates.window} workDays={dates.workDays} todayYmd={preparedOn} lang={lang} value={dateUi.start} onChange={(start) => setDateUi({ kind: 'picking', start })} disabled={dateUi.kind === 'sending'} />
                <PortalFailureNote
                  failure={dateError ? portalFailure(dateError, 'send', lang, { phone }) : null}
                  lang={lang}
                  onTryAgain={() => dateUi.start && void moveDates(dateUi.start)}
                  busy={dateUi.kind === 'sending'}
                  style={{ marginTop: 6 }}
                />
                <div style={{ display: 'flex', gap: 10, marginTop: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <button
                    type="button"
                    disabled={!dateUi.start || dateUi.kind === 'sending'}
                    onClick={() => dateUi.start && void moveDates(dateUi.start)}
                    style={{ background: dateUi.start ? COPPER : '#9aa5a1', color: '#fff', border: 'none', borderRadius: 6, padding: '0.5rem 1rem', fontSize: 13, fontWeight: 700, cursor: dateUi.start ? 'pointer' : 'not-allowed' }}
                  >
                    {dateUi.kind === 'sending' ? '…' : t('pickConfirm')}{dateUi.start ? ` · ${formatSubPortalDate(dateUi.start, lang)} – ${formatSubPortalDate(pickEndFromStart(dateUi.start, dates.workDays), lang)}` : ''}
                  </button>
                  <button type="button" disabled={dateUi.kind === 'sending'} onClick={() => { setDateUi({ kind: 'idle' }); setDateError(null) }} style={{ background: CARD, color: INK, border: `1px solid ${HAIR}`, borderRadius: 6, padding: '0.5rem 1rem', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                    {t('cancel')}
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        )}
        {sheet.items.map((item, i) => (
          <div
            key={i}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: 12,
              fontSize: 13,
              padding: '4px 0',
              borderBottom: `1px dotted ${HAIR}`,
            }}
          >
            <span>{item.label}</span>
            <span style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{money(item.amount)}</span>
          </div>
        ))}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 26, marginTop: 9, fontSize: 13, flexWrap: 'wrap' }}>
          {(
            [
              ['agreed', sheet.agreed, INK],
              ['paidLabel', sheet.paid + sheet.backcharges, PAPER_GREEN],
              ['openLabel', sheet.open, COPPER],
            ] as const
          ).map(([key, value, color]) => (
            <div key={key} style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 9.5, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: MUTED }}>
                {t(key)}
              </div>
              <div style={{ fontWeight: 700, color, fontVariantNumeric: 'tabular-nums' }}>{money(value)}</div>
            </div>
          ))}
        </div>

        {/* The tracker rail: what stands between the sub and this money. The wrapper is the
            office's "Show me on their portal" landing — id + halo when focused. */}
        <div id={subPortalFocusDomId({ kind: 'sheet', id: sheet.id })} ref={focusPulse.ref} className={focusPulse.className} style={{ margin: '0 -6px', padding: '0 6px 2px', borderRadius: 8 }}>
        <div className="sp-rail" role="list" aria-label={railLabels.join(' → ')}>
          {railLabels.map((label, i) => (
            <div key={label} role="listitem" className={`sp-st${i < stageIndex ? ' done' : i === stageIndex ? ' now' : ''}`} aria-current={i === stageIndex ? 'step' : undefined}>
              <i aria-hidden>{i < stageIndex ? '✓' : ''}</i>
              {label}
            </div>
          ))}
        </div>
        <div style={{ marginTop: 8, fontSize: 12.5, color: MUTED, borderTop: `1px solid ${HAIR}`, paddingTop: 8, lineHeight: 1.5 }}>
          {ui.kind === 'done' ? (
            <strong style={{ color: PAPER_GREEN }}>{t('workDoneThanks')}</strong>
          ) : customerPaidLabel ? (
            <span data-testid="sub-portal-customer-paid">
              <strong style={{ color: INK }}>{t('stageCustomerPaidLead', { date: customerPaidLabel })}</strong> {t(sheet.payHoldReason ? 'stageCustomerPaidNextHeld' : 'stageCustomerPaidNext')}
            </span>
          ) : (
            sentence
          )}
        </div>
        {usualPay && ui.kind !== 'done' ? (
          <div data-testid="sub-portal-usual-pay" style={{ marginTop: 6, fontSize: 12.5, color: MUTED, lineHeight: 1.5 }}>
            {t(usualPay.key, usualPay.vars)}
          </div>
        ) : null}
        {customerPaidLabel && sheet.payHoldReason ? (
          <div data-testid="sub-portal-customer-paid-hold" style={{ marginTop: 6, fontSize: 12.5, color: MUTED, lineHeight: 1.5 }}>
            <strong style={{ color: COPPER }}>{t('payHoldLabel')}</strong> {sheet.payHoldReason}
          </div>
        ) : null}
        {payWhenParts.length > 0 && (
          <div style={{ marginTop: 6, fontSize: 12, color: MUTED, lineHeight: 1.5 }}>
            <strong style={{ color: PAPER_GREEN }}>{payWhenParts[0]}</strong>
            {payWhenParts.length > 1 ? <> — {payWhenParts.slice(1).join(' — ')}</> : null}
          </div>
        )}
        {sheet.agreement && (
          <details style={{ marginTop: 8, fontSize: 12.5 }} data-avoid-break>
            <summary style={{ cursor: 'pointer', fontWeight: 700 }}>
              ✍ {t('whatYouAgreedTo')}
              {sheet.agreement.signedOn ? <span style={{ color: MUTED, fontWeight: 400 }}> · {t('signedOnBy', { date: formatSubPortalDate(sheet.agreement.signedOn, lang) })}{sheet.agreement.signerName ? ` · ${sheet.agreement.signerName}` : ''}</span> : null}
              <span style={{ color: MUTED, fontWeight: 400 }}> · {money(sheet.agreement.amount)}</span>
            </summary>
            <div style={{ marginTop: 6 }}>
              {sheet.agreement.lines.map((line, i) => (
                <div key={i} style={{ padding: '2px 0', borderBottom: `1px dotted ${HAIR}`, color: MUTED }}>{line.label}</div>
              ))}
              <ReferencesBlock references={sheet.agreement.references} exclusions={sheet.agreement.exclusions} lang={lang} t={t} />
              {sheet.agreement.acknowledgements.length > 0 && (
                <div style={{ marginTop: 6 }}>
                  <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: MUTED }}>{t('youConfirmed')}</div>
                  {sheet.agreement.acknowledgements.map((a, i) => (
                    <div key={i} style={{ color: MUTED, padding: '2px 0' }}>☑ {a}</div>
                  ))}
                </div>
              )}
            </div>
          </details>
        )}

        {stage === 'working' && ui.kind === 'idle' && (
          <div data-screen-only style={{ marginTop: 10 }}>
            <div style={{ border: `1px solid ${HAIR}`, borderRadius: 8, padding: '10px 12px', background: PAPER, display: 'grid', gap: 8 }} data-testid="sub-progress">
              <b style={{ fontSize: 13.5 }}>{t('howFar')}</b>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 8 }} role="group" aria-label={t('howFar')}>
                {[0, 25, 50, 75, 100].map((p) => {
                  const on = shownPct === p
                  const done = p === 100
                  return (
                    <button
                      key={p}
                      type="button"
                      aria-pressed={on}
                      disabled={progUi.kind === 'sending'}
                      onClick={() => setPend(p)}
                      style={{ minHeight: 48, borderRadius: 10, fontWeight: 700, fontSize: 14, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap', padding: '0 2px', background: on ? (done ? PAPER_GREEN : '#0f766e') : CARD, color: on ? '#fff' : done ? PAPER_GREEN : INK, border: `1px solid ${on ? (done ? PAPER_GREEN : '#0f766e') : done ? PAPER_GREEN : HAIR}` }}
                    >
                      {p}%{done ? ' ✓' : ''}
                    </button>
                  )
                })}
              </div>
              <div style={{ height: 8, borderRadius: 4, background: '#e6e0d2', overflow: 'hidden' }} aria-hidden>
                <i style={{ display: 'block', height: '100%', width: `${shownPct}%`, background: shownPct === 100 ? PAPER_GREEN : '#0f766e' }} />
              </div>
              <input
                value={progNote}
                onChange={(e) => setProgNote(e.target.value.slice(0, 300))}
                placeholder={t('progressNotePlaceholder')}
                disabled={progUi.kind === 'sending'}
                style={{ width: '100%', boxSizing: 'border-box', border: `1px solid ${HAIR}`, borderRadius: 6, background: CARD, color: INK, padding: '0.5rem 0.6rem', fontSize: 13.5, fontFamily: 'inherit' }}
              />
              <div style={{ fontSize: 12, color: MUTED, lineHeight: 1.5 }}>
                {shownPct === 100 ? <strong style={{ color: PAPER_GREEN }}>{t('hundredMeans')}</strong> : <>{t('underHundred')} <strong>{t('hundredTells')}</strong></>}
                {progressOn && shownPct !== 100 ? <span style={{ color: FAINT }}> · {t('lastReported', { date: formatSubPortalDate(progressOn, lang) })}</span> : null}
              </div>
              <PortalFailureNote
                failure={progError ? portalFailure(progError, 'send', lang, { phone }) : null}
                lang={lang}
                onTryAgain={() => void sendProgress()}
                busy={progUi.kind === 'sending'}
              />
              {progUi.kind === 'sent' ? <div style={{ color: PAPER_GREEN, fontSize: 12.5, fontWeight: 700 }}>{progUi.text}</div> : null}
            </div>
            {showSend ? (
              <button
                type="button"
                disabled={progUi.kind === 'sending'}
                onClick={() => {
                  if (shownPct === 100) {
                    setNote(progNote)
                    setUi({ kind: 'asking' })
                    return
                  }
                  void sendProgress()
                }}
                style={{ display: 'block', width: '100%', marginTop: 8, background: shownPct === 100 ? PAPER_GREEN : '#0f766e', color: '#fff', border: 'none', borderRadius: 6, padding: '0.7rem 1rem', fontSize: 14, fontWeight: 700, cursor: progUi.kind === 'sending' ? 'wait' : 'pointer' }}
              >
                {progUi.kind === 'sending' ? '…' : shownPct === 100 ? t('sendDone') : pctChanged ? t('sendProgress', { n: String(shownPct) }) : t('sendNote')}
              </button>
            ) : null}
          </div>
        )}
        {stage === 'working' && (ui.kind === 'asking' || ui.kind === 'sending') && (
          <div data-screen-only style={{ marginTop: 10, borderTop: `1px solid ${HAIR}`, paddingTop: 10 }}>
            <div style={{ fontWeight: 700, fontSize: 13.5 }}>{t('workDoneTitle', { where })}</div>
            <div style={{ fontSize: 12.5, color: MUTED, marginTop: 2, lineHeight: 1.5 }}>{t('workDoneBody')}</div>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, 300))}
              placeholder={t('workDonePlaceholder')}
              disabled={ui.kind === 'sending'}
              style={{ width: '100%', boxSizing: 'border-box', border: `1px solid ${HAIR}`, borderRadius: 6, background: 'var(--surface)', color: INK, padding: '0.5rem 0.6rem', fontSize: 13.5, fontFamily: 'inherit', minHeight: 56, marginTop: 8 }}
            />
            <PortalFailureNote
              failure={error ? portalFailure(error, 'send', lang, { phone }) : null}
              lang={lang}
              onTryAgain={() => void markWorkDone()}
              busy={ui.kind === 'sending'}
              style={{ marginTop: 6 }}
            />
            <div style={{ display: 'flex', gap: 10, marginTop: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                disabled={ui.kind === 'sending'}
                onClick={() => void markWorkDone()}
                style={{ background: PAPER_GREEN, color: '#fff', border: 'none', borderRadius: 6, padding: '0.5rem 1rem', fontSize: 13, fontWeight: 700, cursor: ui.kind === 'sending' ? 'wait' : 'pointer' }}
              >
                {ui.kind === 'sending' ? '…' : t('workDoneConfirm')}
              </button>
              <button
                type="button"
                disabled={ui.kind === 'sending'}
                onClick={() => {
                  setUi({ kind: 'idle' })
                  setError(null)
                  setPend(null)
                }}
                style={{ background: CARD, color: INK, border: `1px solid ${HAIR}`, borderRadius: 6, padding: '0.5rem 1rem', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
              >
                {t('workDoneNotYet')}
              </button>
            </div>
            <div style={{ fontSize: 11, color: FAINT, marginTop: 8 }}>{t('workDoneFootnote')}</div>
          </div>
        )}
        </div>
      </div>
    </div>
  )
}

type OfferUiState =
  | { kind: 'idle' }
  | { kind: 'signing' }
  | { kind: 'declining' }
  | { kind: 'cantdo' }
  | { kind: 'submitting' }
  | { kind: 'accepted'; start?: string | null; end?: string | null }
  | { kind: 'declined' }
  | { kind: 'askedBack' }

function OfferCard({
  offer,
  payload,
  lang,
  t,
  submitToken,
  focused,
}: {
  offer: SubPortalOffer
  payload: SubPortalPayload
  lang: SubPortalLang
  t: T
  submitToken: string
  focused: boolean
}) {
  const focusPulse = useSubPortalFocusPulse(focused)
  const [ui, setUi] = useState<OfferUiState>({ kind: 'idle' })
  const [printedName, setPrintedName] = useState('')
  const [agreedTerms, setAgreedTerms] = useState(false)
  const [declineReason, setDeclineReason] = useState('')
  const [cantDoNote, setCantDoNote] = useState('')
  const [pickStart, setPickStart] = useState<string | null>(null)
  /** A check the sub can fix, in their language, or a send's failure as kept, its class or the function's own known sentence (v2.5965). */
  const [error, setError] = useState<string | { failure: PortalFailureCause } | null>(null)
  const sendFailure = error != null && typeof error !== 'string' ? portalFailure(error.failure, 'send', lang, { phone: payload.company.phone }) : null
  const errorText = typeof error === 'string' ? error : (sendFailure?.message ?? null)
  /** The last signature sent, so Try again re-sends exactly it. */
  const lastAcceptRef = useRef<EstimateAcceptSubmitPayload | null>(null)
  const [ticked, setTicked] = useState<Set<number>>(new Set())
  const allTicked = offer.acknowledgements.every((_, i) => ticked.has(i))
  // v2.2928: an offer with a window is signed WITH a start inside it.
  const pickEnd = pickStart ? pickEndFromStart(pickStart, offer.workDays) : null
  const needsPick = !!offer.window
  const pickOk = !needsPick || (!!pickStart && !!pickEnd)
  const bookRefs = offer.references.filter((r) => r.kind === 'book')
  const disclosure =
    bookRefs.length > 0
      ? t('signDisclosureRefs', {
          refs: bookRefs.map((r) => (r.versionDate ? `${r.name} ${t('versionOf', { date: formatSubPortalDate(r.versionDate, lang) })}` : r.name)).join(', '),
        })
      : t('signDisclosure')

  const msaLine = useMemo(() => {
    const msa = payload.documents.find(
      (d) => d.detail.kind === 'signed' && /master subcontract/i.test(d.name),
    )
    const base = t('underMsa')
    if (msa && msa.detail.kind === 'signed') {
      const dateLabel = formatSubPortalDate(msa.detail.signedOn, lang)
      return lang === 'es'
        ? `${base.slice(0, -1)}, firmado el ${dateLabel}.`
        : `${base.slice(0, -1)}, signed ${dateLabel}.`
    }
    return base
  }, [payload.documents, lang, t])

  async function post(body: Record<string, unknown>): Promise<{ ok: true } | { ok: false; failure: PortalFailureCause }> {
    // Nothing is saved in sample mode — the walkthrough just shows the answered state.
    if (sampleStateFromToken(submitToken)) return { ok: true }
    try {
      const res = await fetch(`${supabaseUrl}/functions/v1/submit-sub-portal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: submitToken, commitmentId: offer.id, ...body }),
      })
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: unknown } | null
      if (!res.ok || !json?.ok) return { ok: false, failure: portalFailureCause(res.status, json, 'send') }
      return { ok: true }
    } catch (e) {
      return { ok: false, failure: portalFailureKind(e) }
    }
  }

  async function submitAccept(p: EstimateAcceptSubmitPayload) {
    if (!allTicked) {
      setError(t('acksMissing'))
      setUi({ kind: 'signing' })
      return
    }
    if (!pickOk) {
      setError(t('pickRequired'))
      setUi({ kind: 'signing' })
      return
    }
    setUi({ kind: 'submitting' })
    setError(null)
    lastAcceptRef.current = p
    const result = await post({
      kind: 'accept_offer',
      printedName: p.printedName,
      agreedTerms: true,
      acknowledgements: offer.acknowledgements,
      ...(pickStart && pickEnd ? { pickedStart: pickStart, pickedEnd: pickEnd } : {}),
      ...(p.mode === 'draw' ? { signaturePngBase64: p.signaturePngBase64 } : {}),
      ...(p.consent ? { esignConsent: p.consent } : {}),
    })
    if (result.ok) {
      setUi({ kind: 'accepted', start: pickStart, end: pickEnd })
    } else {
      setError({ failure: result.failure })
      setUi({ kind: 'signing' })
    }
  }

  async function submitCantDo() {
    setUi({ kind: 'submitting' })
    setError(null)
    const result = await post({ kind: 'cant_do_dates', note: cantDoNote.trim() })
    if (result.ok) setUi({ kind: 'askedBack' })
    else {
      setError({ failure: result.failure })
      setUi({ kind: 'cantdo' })
    }
  }

  async function submitDecline() {
    if (!declineReason.trim()) return
    setUi({ kind: 'submitting' })
    setError(null)
    const result = await post({ kind: 'decline_offer', reason: declineReason.trim() })
    if (result.ok) {
      setUi({ kind: 'declined' })
    } else {
      setError({ failure: result.failure })
      setUi({ kind: 'declining' })
    }
  }

  return (
    <div id={subPortalFocusDomId({ kind: 'offer', id: offer.id })} ref={focusPulse.ref} className={focusPulse.className} style={{ ...cardStyle, border: `2px solid ${COPPER}`, padding: '0.85rem 0.95rem', overflow: 'visible' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'baseline' }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 15 }}>{offer.title}</div>
          {offer.startsLabel ? <div style={{ color: MUTED, fontSize: 12.5, marginTop: 2 }}>{offer.startsLabel}</div> : null}
        </div>
        <div style={{ fontSize: 20, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{money(offer.total)}</div>
      </div>
      <div style={{ marginTop: 8 }}>
        {offer.lines.map((line, i) => (
          <div
            key={i}
            style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 12.5, padding: '3px 0', borderBottom: `1px dotted ${HAIR}`, color: MUTED }}
          >
            <span>{line.label}</span>
            {line.amount != null ? (
              <span style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{money(line.amount)}</span>
            ) : null}
          </div>
        ))}
      </div>
      <ReferencesBlock references={offer.references} exclusions={offer.exclusions} bond={offer.bond} specialProvisions={offer.specialProvisions} lang={lang} t={t} />
      {offer.expiresOn ? (
        <div style={{ fontSize: 11, color: FAINT, marginTop: 6 }}>
          {t('offerExpires', { date: formatSubPortalDate(offer.expiresOn, lang) })}
        </div>
      ) : null}

      {offer.window && (ui.kind === 'idle' || ui.kind === 'signing' || ui.kind === 'submitting') && (
        <div data-screen-only style={{ marginTop: 12, border: `1px solid ${HAIR}`, borderRadius: 8, padding: '10px 12px', background: PAPER }}>
          <div style={{ fontWeight: 700, fontSize: 13.5 }}>{t('pickTitle')}</div>
          <div style={{ fontSize: 12.5, color: MUTED, marginTop: 2, lineHeight: 1.5 }}>
            {t('pickWindow', { start: formatSubPortalDate(offer.window.start, lang), end: formatSubPortalDate(offer.window.end, lang) })}{' '}
            {offer.workDays == null ? t('pickAnyDay') : offer.workDays === 1 ? t('pickDaysOne') : t('pickDays', { n: String(offer.workDays) })}
          </div>
          <div style={{ marginTop: 8 }}>
            <SubPortalDatePicker window={offer.window} workDays={offer.workDays} todayYmd={payload.preparedOn} lang={lang} value={pickStart} onChange={setPickStart} disabled={ui.kind === 'submitting'} />
          </div>
          <div style={{ marginTop: 8, fontSize: 13, fontWeight: 700, color: pickStart ? COPPER : MUTED }}>
            {pickStart && pickEnd ? t('pickYours', { start: formatSubPortalDate(pickStart, lang), end: formatSubPortalDate(pickEnd, lang) }) : t('pickRequired')}
          </div>
        </div>
      )}
      {ui.kind === 'accepted' && (
        <div style={{ marginTop: 12, color: PAPER_GREEN, fontWeight: 700, fontSize: 14 }}>
          {ui.start && ui.end ? t('offerAcceptedDates', { start: formatSubPortalDate(ui.start, lang), end: formatSubPortalDate(ui.end, lang) }) : t('offerAccepted')}
        </div>
      )}
      {ui.kind === 'declined' && (
        <div style={{ marginTop: 12, color: MUTED, fontWeight: 600, fontSize: 13.5 }}>{t('offerDeclined')}</div>
      )}
      {ui.kind === 'askedBack' && (
        <div style={{ marginTop: 12, color: MUTED, fontWeight: 600, fontSize: 13.5 }}>{t('cantDoSent')}</div>
      )}
      {(ui.kind === 'cantdo' || (ui.kind === 'submitting' && cantDoNote !== '' && !declineReason.trim() && !pickStart)) && (
        <div style={{ marginTop: 10, borderTop: `1px solid ${HAIR}`, paddingTop: 10 }}>
          <div style={{ fontWeight: 700, fontSize: 13.5 }}>{t('cantDoDays')}</div>
          <textarea
            value={cantDoNote}
            onChange={(e) => setCantDoNote(e.target.value.slice(0, 300))}
            placeholder={t('cantDoWhy')}
            disabled={ui.kind === 'submitting'}
            style={{ width: '100%', boxSizing: 'border-box', border: `1px solid ${HAIR}`, borderRadius: 6, background: 'var(--surface)', color: INK, padding: '0.5rem 0.6rem', fontSize: 13.5, fontFamily: 'inherit', minHeight: 52, marginTop: 8 }}
          />
          {typeof error === 'string' ? <div style={{ color: PAPER_RED, fontSize: 12.5, marginTop: 6 }}>{error}</div> : null}
          <PortalFailureNote failure={sendFailure} lang={lang} onTryAgain={() => void submitCantDo()} busy={ui.kind === 'submitting'} style={{ marginTop: 6 }} />
          <div style={{ display: 'flex', gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
            <button type="button" disabled={ui.kind === 'submitting'} onClick={() => void submitCantDo()} style={{ background: COPPER, color: '#fff', border: 'none', borderRadius: 6, padding: '0.5rem 1rem', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
              {t('cantDoSend')}
            </button>
            <button type="button" disabled={ui.kind === 'submitting'} onClick={() => { setUi({ kind: 'idle' }); setError(null) }} style={{ background: CARD, color: INK, border: `1px solid ${HAIR}`, borderRadius: 6, padding: '0.5rem 1rem', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
              {t('cancel')}
            </button>
          </div>
        </div>
      )}

      {ui.kind === 'idle' && (
        <div style={{ display: 'flex', gap: 10, marginTop: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            onClick={() => (pickOk ? setUi({ kind: 'signing' }) : setError(t('pickRequired')))}
            aria-disabled={!pickOk}
            style={{ background: pickOk ? PAPER_GREEN : '#9aa5a1', color: '#fff', border: 'none', borderRadius: 6, padding: '0.55rem 1.1rem', fontSize: 14, fontWeight: 700, cursor: pickOk ? 'pointer' : 'not-allowed' }}
          >
            ✍ {t('signToAccept')}{pickStart && pickEnd ? ` · ${formatSubPortalDate(pickStart, lang)}` : ''}
          </button>
          {offer.window ? (
            <button type="button" onClick={() => setUi({ kind: 'cantdo' })} style={{ background: 'none', border: 'none', color: MUTED, fontSize: 12.5, cursor: 'pointer', textDecoration: 'underline' }}>
              {t('cantDoDays')}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setUi({ kind: 'declining' })}
            style={{ background: CARD, color: INK, border: `1px solid ${HAIR}`, borderRadius: 6, padding: '0.55rem 1.1rem', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}
          >
            {t('pass')}
          </button>
          {payload.company.phone ? (
            <span style={{ fontSize: 12, color: MUTED }}>
              {t('orCallOffice')} {payload.company.phone}
            </span>
          ) : null}
        </div>
      )}

      {(ui.kind === 'signing' || (ui.kind === 'submitting' && !declineReason.trim())) && (
        <div style={{ marginTop: 10, borderTop: `1px solid ${HAIR}` }}>
          <div style={{ fontSize: 12, color: MUTED, marginTop: 10, lineHeight: 1.5 }}>{msaLine}</div>
          {offer.acknowledgements.length > 0 && (
            <div style={{ marginTop: 10, border: `1px solid ${HAIR}`, borderRadius: 6, padding: '8px 10px', background: PAPER }}>
              <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: MUTED, marginBottom: 4 }}>{t('confirmBeforeSigning')}</div>
              {offer.acknowledgements.map((a, i) => (
                <label key={i} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 12.5, padding: '4px 0', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={ticked.has(i)}
                    disabled={ui.kind === 'submitting'}
                    onChange={() =>
                      setTicked((prev) => {
                        const next = new Set(prev)
                        if (next.has(i)) next.delete(i)
                        else next.add(i)
                        return next
                      })
                    }
                    style={{ marginTop: 2 }}
                  />
                  <span>{a}</span>
                </label>
              ))}
            </div>
          )}
          <ContractAcceptSignatureForm
            printedName={printedName}
            agreed={agreedTerms}
            onPrintedNameChange={setPrintedName}
            onAgreedChange={setAgreedTerms}
            formError={errorText}
            submitting={ui.kind === 'submitting'}
            onSubmit={(p) => void submitAccept(p)}
            heading={t('signToAccept')}
            disclosure={disclosure}
            consent={esignConsentText({ audience: 'sub', lang, documentNoun: lang === 'es' ? 'esta orden de trabajo' : 'this work order' })}
            agreeLabel={t('signAgreeLabel')}
            submitLabel={t('signSubmit')}
            lang={lang}
          />
          <PortalFailureNote
            failure={sendFailure}
            lang={lang}
            doorsOnly
            onTryAgain={() => lastAcceptRef.current && void submitAccept(lastAcceptRef.current)}
            busy={ui.kind === 'submitting'}
            style={{ marginTop: 6 }}
          />
          <button
            type="button"
            disabled={ui.kind === 'submitting'}
            onClick={() => {
              setUi({ kind: 'idle' })
              setError(null)
            }}
            style={{ marginTop: 6, background: 'none', border: 'none', color: MUTED, fontSize: 12.5, cursor: 'pointer', textDecoration: 'underline' }}
          >
            {t('cancel')}
          </button>
        </div>
      )}

      {(ui.kind === 'declining' || (ui.kind === 'submitting' && declineReason.trim() !== '')) && (
        <div style={{ marginTop: 12 }}>
          <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}>{t('declineWhy')}</label>
          <textarea
            value={declineReason}
            onChange={(e) => setDeclineReason(e.target.value)}
            disabled={ui.kind === 'submitting'}
            style={{ width: '100%', boxSizing: 'border-box', border: `1px solid ${HAIR}`, borderRadius: 6, background: 'var(--surface)', color: INK, padding: '0.5rem 0.6rem', fontSize: 13.5, fontFamily: 'inherit', minHeight: 56 }}
          />
          {typeof error === 'string' ? <div style={{ color: PAPER_RED, fontSize: 12.5, marginTop: 6 }}>{error}</div> : null}
          <PortalFailureNote failure={sendFailure} lang={lang} onTryAgain={() => void submitDecline()} busy={ui.kind === 'submitting'} style={{ marginTop: 6 }} />
          <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
            <button
              type="button"
              disabled={ui.kind === 'submitting' || !declineReason.trim()}
              onClick={() => void submitDecline()}
              style={{ background: INK, color: '#fff', border: 'none', borderRadius: 6, padding: '0.45rem 1rem', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
            >
              {t('declineSend')}
            </button>
            <button
              type="button"
              disabled={ui.kind === 'submitting'}
              onClick={() => {
                setUi({ kind: 'idle' })
                setError(null)
              }}
              style={{ background: 'none', border: 'none', color: MUTED, fontSize: 12.5, cursor: 'pointer', textDecoration: 'underline' }}
            >
              {t('cancel')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function DocRow({
  doc,
  payload,
  lang,
  t,
  submitToken,
}: {
  doc: SubPortalDoc
  payload: SubPortalPayload
  lang: SubPortalLang
  t: T
  submitToken: string
}) {
  const [opening, setOpening] = useState(false)
  /** The signing page did not open, as kept (v2.5965): the words follow the page's language. */
  const [error, setError] = useState<PortalFailureCause | null>(null)

  const badge =
    doc.state === 'on_file'
      ? { bg: '#e8f3ea', fg: PAPER_GREEN, glyph: '✓' }
      : doc.state === 'expiring'
        ? { bg: '#fdf1e3', fg: COPPER, glyph: '!' }
        : { bg: '#fbe9e7', fg: PAPER_RED, glyph: doc.signable ? '✍' : '!' }

  const detailText = (() => {
    switch (doc.detail.kind) {
      case 'signed':
        return t('docSigned', { date: formatSubPortalDate(doc.detail.signedOn, lang) })
      case 'on_file':
        return t('docOnFile')
      case 'expires':
        return t('docExpires', { date: formatSubPortalDate(doc.detail.on, lang) })
      case 'expired':
        return t('docExpired', { date: formatSubPortalDate(doc.detail.on, lang) })
      case 'needs_signature':
        return t('docNeedsSignature')
    }
  })()

  async function openSigningPage() {
    if (sampleStateFromToken(submitToken)) {
      // The sample agreement lives on the same sample token.
      window.location.href = `/contract/accept?t=${submitToken}`
      return
    }
    setOpening(true)
    setError(null)
    try {
      const res = await fetch(`${supabaseUrl}/functions/v1/submit-sub-portal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: submitToken, kind: 'sign_link', documentId: doc.id }),
      })
      const json = (await res.json().catch(() => null)) as { ok?: boolean; signPath?: string; error?: unknown } | null
      if (json?.ok && typeof json.signPath === 'string' && json.signPath.startsWith('/contract/accept?')) {
        window.location.href = json.signPath
        return
      }
      // A refusal here is about the paper, not the link: read as a send, so never as a gone link.
      setError(portalFailureCause(res.status, json, 'send'))
    } catch (e) {
      setError(portalFailureKind(e))
    } finally {
      setOpening(false)
    }
  }

  return (
    <div
      style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '0.6rem 0.1rem', borderBottom: `1px dotted ${HAIR}`, flexWrap: 'wrap' }}
    >
      <span
        aria-hidden
        style={{
          width: 22,
          height: 22,
          borderRadius: '50%',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 12,
          fontWeight: 800,
          flexShrink: 0,
          background: badge.bg,
          color: badge.fg,
        }}
      >
        {badge.glyph}
      </span>
      <span style={{ fontWeight: 600, fontSize: 13.5, flex: 1, minWidth: 160 }}>{doc.name}</span>
      <span style={{ color: MUTED, fontSize: 12 }}>{detailText}</span>
      {doc.signable && (
        <>
          <button
            data-screen-only
            type="button"
            disabled={opening}
            onClick={() => void openSigningPage()}
            style={{ background: COPPER, color: '#fff', border: 'none', borderRadius: 6, padding: '0.4rem 0.9rem', fontSize: 12.5, fontWeight: 700, cursor: opening ? 'wait' : 'pointer' }}
          >
            {opening ? '…' : t('signNow')}
          </button>
          {payload.slug ? (
            <span data-print-only style={{ fontSize: 12, width: '100%' }}>
              {t('signAt')} {PORTAL_SHORT_ORIGIN.replace(/^https:\/\//, '')}{payload.slug}
            </span>
          ) : null}
        </>
      )}
      <PortalFailureNote
        failure={error ? portalFailure(error, 'open', lang, { phone: payload.company.phone }) : null}
        lang={lang}
        onTryAgain={() => void openSigningPage()}
        busy={opening}
        style={{ width: '100%' }}
        messageStyle={{ fontSize: 12 }}
      />
    </div>
  )
}

