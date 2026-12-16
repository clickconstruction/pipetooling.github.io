import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { staffAwarePublicHeaders } from '../lib/publicFunctionStaffHeaders'
import { LEGAL_SAMPLE_BANNER_TEXT, sampleStateFromToken } from '../lib/customerSampleMode'
import { SampleModeBanner } from '../components/SampleModeBanner'
import { PUBLIC_PREVIEW_PARAM, isPreviewFlag } from '../lib/publicViewCounting'
import { sampleLegalPortalResponse } from '../../supabase/functions/_shared/customerSampleFixtures'
import { withSampleOwnerFacts } from '../../supabase/functions/_shared/lienOwnerFacts'
import { PORTAL_COMPANY } from '../../supabase/functions/_shared/portalCompany'
import { todayYmdInAppTz } from '../utils/dateUtils'
import { CARD, COPPER, FAINT, HAIR, INK, MUTED, NOTE_BAND, PAPER, PAPER_GREEN, PAPER_RED, PORTAL_FONT } from '../lib/portal/portalTheme'
import { formatLegalMoney, type LegalPacket } from '../lib/legal/legalPacket'
import { buildFirmPacketPrintHtml } from '../lib/legal/legalFirmPacketPrint'
import { openHtmlPrintWindow } from '../lib/jobsDocuments/printWindow'
import { FIRM_EMAIL_MODE_WORDS, FIRM_NOTIFICATIONS_WORDS, firmHandlingCountLine, firmRecipientStatusWords, firmSavedWords, firmSendConfirmationLabel, legalFirmStageWords, RECORDED_BY_PINNED_WORDS } from '../lib/legal/legalFirmWords'
import { WorkedOutValue } from '../components/valuesInPlace/ValuesInPlace'
import { PORTAL_QUIET_RELOAD_FAILED, portalPayloadIsStale } from '../lib/legal/legalPortalFreshness'
import { buildMatterPacket, parseLegalPortalPayload, portalFeeModel, type LegalPortalMatter, type LegalPortalPayload, type LegalPortalPulledMatter, type LegalPortalRecipient } from '../lib/legal/legalPortalPayload'
import { WEEKDAY_LABELS } from '../lib/legal/legalMatters'
import { FIRM_INBOX_WORDS, firmInboxCaption, firmSampleInbox } from '../lib/legal/legalFirmSampleWeek'
import { legalNotReachingLine } from '../lib/legal/legalNotifyLedger'
import { FirmMatterView, PortalTable } from '../components/jobs/legal/LegalFirmMatterView'
import { orderFirmMatters } from '../lib/legal/legalFirmMatterOrder'
import LegalPortalLienGrid from '../components/jobs/legal/LegalPortalLienGrid'
import LegalPortalCoverage from '../components/jobs/legal/LegalPortalCoverage'
import LegalPortalReachStrip from '../components/jobs/legal/LegalPortalReachStrip'
import { askKindWords, conversationRows, conversationWho, entryRecordedByWords, openAsks } from '../lib/legal/legalAsks'
import { confirmationNotice, type LegalActAnswer, type LegalActNotice } from '../lib/legal/legalPortalNotice'
import { firmFacingErrorLine } from '../lib/legal/legalPortalErrors'
import { portalFailureFromError, type PortalFailure } from '../lib/portal/portalFailure'
import { PortalFailureNote } from '../components/portal/PortalFailureNote'
import { FIRM_TAB_LABELS, FIRM_TABS, portalH, type FirmTab } from '../components/jobs/legal/legalFirmMatterViewShared'
import LegalPortalStartHere from '../components/jobs/legal/LegalPortalStartHere'
import LegalPortalTour from '../components/jobs/legal/LegalPortalTour'
import LegalPortalIntakeForm from '../components/jobs/legal/LegalPortalIntakeForm'
import { companyLines, companyShortName, intakeNudgeWords, markStartSeen, matterLines, portalStepLines, portalTourStops, readStartSeen, rulesLinkWords, startBookRows, startStops, workLines, type StartStop } from '../lib/legal/legalPortalStart'

/** The Texas lien rules, drawn on the portal (v2.4820): loaded only when the firm opens them. */
const LegalPortalRulesSheet = lazy(() => import('../components/jobs/legal/LegalPortalRulesSheet'))
import { portalSmall } from '../lib/legal/legalPortalCards'
import { isLegalFirmStep, LEGAL_FIRM_STEP_GROUPS, LEGAL_FIRM_STEP_WORDS, type LegalFirmStep } from '../../supabase/functions/_shared/legalStages'
import { planDraftProblem } from '../lib/legal/legalTimeline'

/**
 * The collections law firm's portal (Legal portal PR 3): the no-login page
 * behind the firm's capability link (`/legal?t=<token>`). Every matter the
 * office marked attorney-ready, each as the same five-section packet the
 * office desk shows — Account · Paper · Record of contact · Evidence · Fees & steps —
 * built by the one packet kernel from the records `legal-portal` returns (held
 * entries never arrive). Plus the company's particulars for filing and the exhibits
 * as links. Every word here is the firm's (`legalFirmWords.ts`, punch list #85 item 3), not the office's. Read-only; the firm's own acts (fees, steps, questions, payments
 * received) land with PR 4. Same paper as the customer statement, pinned light.
 */

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string

/** `retry`: Try again can help, a lost signal or a 5xx (v2.5965). */
type PageState = { kind: 'loading' } | { kind: 'error'; message: string; retry?: boolean } | { kind: 'ready'; payload: LegalPortalPayload }
/** An act that threw (v2.5965): its words by class, and the act again, which its key saves once. */
type ActFailure = { failure: PortalFailure; retry: () => void }
/** One act on the portal; `said` words the line shown after a success (the default is `firmSavedWords`, what happens next for that act). */
type Act = (payload: Record<string, unknown>, said?: (answer: LegalActAnswer) => LegalActNotice) => Promise<boolean>

const card: CSSProperties = { background: CARD, border: `1px solid ${HAIR}`, borderRadius: 6, padding: '14px 16px' }
const cap: CSSProperties = { fontSize: portalSmall(11), color: FAINT, textTransform: 'uppercase', letterSpacing: '0.07em' }
const num: CSSProperties = { textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }
const btn: CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5, fontWeight: 600, padding: '6px 12px', borderRadius: 5, border: `1px solid ${COPPER}`, color: COPPER, background: CARD, cursor: 'pointer' }

export default function LegalPortal() {
  const [params] = useSearchParams()
  const token = params.get('t') || params.get('token') || ''
  const sample = sampleStateFromToken(token)
  const preview = isPreviewFlag(params.get(PUBLIC_PREVIEW_PARAM))
  /** The office's preview by firm id (item 22): signed in, no key; nothing the page does is saved. */
  const officeFirm = !token ? (params.get('firm') ?? '').trim() : ''
  const [state, setState] = useState<PageState>({ kind: 'loading' })
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // Narrative first when the office wrote one (v2.4812); the view falls back to Account when it did not.
  const [tab, setTab] = useState<FirmTab>('narrative')
  /** The matter's Venue cell (punch list #219, v2.6175): Who covers what opened on the county. */
  const [coverageOpenOn, setCoverageOpenOn] = useState<{ county: string | null; nonce: number } | null>(null)
  // Start here (v2.4820) opens first on a browser's first visit; after that the portal opens on Matters.
  const [panel, setPanel] = useState<'start' | 'matters' | 'grid' | 'coverage' | 'notifications'>(() => (readStartSeen() ? 'matters' : 'start'))
  useEffect(() => {
    if (panel === 'start') markStartSeen()
  }, [panel])
  /** The tour's stop, or null when it is not running (v2.4820). */
  const [tourAt, setTourAt] = useState<number | null>(null)
  const [rulesOpen, setRulesOpen] = useState(false)
  /** The step Start here opens at (v2.4821): the Matters nudge opens the answers. */
  const [startAt, setStartAt] = useState<StartStop>('company')
  const [reloadTick, setReloadTick] = useState(0)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [noticeWarn, setNoticeWarn] = useState(false)
  /** The last act's thrown failure, drawn as its presses under the notice. */
  const [actFailure, setActFailure] = useState<ActFailure | null>(null)
  /** When the payload last arrived (item 22): the PDF links in it open for fifteen minutes. */
  const loadedAtRef = useRef<number | null>(null)
  /** True while the load in flight is the quiet ten-minute reload: it never swaps the page for the error card. */
  const quietRef = useRef(false)
  /** The page-level notice line a failed quiet reload leaves; cleared by the next load that works. */
  const [refreshNote, setRefreshNote] = useState<string | null>(null)
  /** #85 item 18 (b): who at the firm is recording — a person on their own list, remembered on this browser. */
  const [recordedById, setRecordedById] = useState<string>(() => {
    try {
      return window.localStorage.getItem(RECORDED_BY_KEY) ?? ''
    } catch {
      return ''
    }
  })
  /** #85 item 18 (d): one key per act, kept until it saves — a retry after a dropped connection reuses it, so it saves once. */
  const pendingKeys = useRef(new Map<string, string>())

  /** One POST to submit-legal-portal; reloads the payload on success. */
  const act: Act = async (payload, said) => {
    // What customers see (v2.3512): the sample portal saves nothing.
    if (sample) {
      setNotice('Sample — nothing is saved here.')
      setNoticeWarn(false)
      return true
    }
    if (officeFirm) {
      setNotice('Office preview: the firm’s acts are not saved from here.')
      return false
    }
    setBusy(true)
    setNotice(null)
    setNoticeWarn(false)
    setActFailure(null)
    try {
      const sig = JSON.stringify(payload)
      const clientId = typeof payload.matterId === 'string' ? (pendingKeys.current.get(sig) ?? newClientId()) : null
      if (clientId) pendingKeys.current.set(sig, clientId)
      // On one person's link the server sets who recorded it from the link, so the page sends no pick (v2.8312).
      const pick = state.kind === 'ready' && state.payload.linkPerson ? '' : recordedById
      const extra = typeof payload.matterId === 'string' ? { ...(clientId ? { clientId } : {}), ...(pick ? { recordedById: pick } : {}) } : {}
      const res = await fetch(`${supabaseUrl}/functions/v1/submit-legal-portal`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(await staffAwarePublicHeaders()) }, body: JSON.stringify({ token, ...payload, ...extra }) })
      const body = (await res.json().catch(() => null)) as LegalActAnswer | null
      if (!res.ok || !body?.ok) {
        setNotice(res.ok ? 'Could not save that. Please try again.' : firmFacingErrorLine(res.status, body))
        return false
      }
      pendingKeys.current.delete(JSON.stringify(payload))
      setReloadTick((t) => t + 1)
      // #85 item 16: the function says when a step did not move the stage, or kept a settled matter open.
      const line = said ? said(body) : { text: body.notice ?? firmSavedWords(payload), warn: false }
      setNotice(line.text)
      setNoticeWarn(line.warn)
      return true
    } catch (e) {
      // By class (v2.5965), never "check your connection" whatever threw: a lost signal offers Try again, which re-sends
      // the same act under the same key, so it saves once; any other throw is a refusal with the office's number.
      const office = state.kind === 'ready' ? state.payload.particulars.phone || state.payload.company.phone : null
      const failure = portalFailureFromError(e, 'send', 'en', { phone: office })
      setNotice(failure.message)
      setActFailure({ failure, retry: () => void act(payload, said) })
      return false
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (!token && !officeFirm) {
      setState({ kind: 'error', message: 'This link is missing its key. Please use the exact link the office sent you.' })
      return
    }
    // The sample (item 9, #85): the page builds the function's own sample answer from the shared fixture, so the
    // sample matter shows the moment the page ships, without a function deploy, and the demo never waits on the network.
    if (sample) {
      const samplePayload = parseLegalPortalPayload(withSampleOwnerFacts(sampleLegalPortalResponse(PORTAL_COMPANY, todayYmdInAppTz())))
      if (samplePayload) {
        setState({ kind: 'ready', payload: samplePayload })
        setSelectedId((prev) => prev ?? samplePayload.matters[0]?.id ?? null)
        return
      }
    }
    let cancelled = false
    // The quiet reload (item 22) keeps the page it already shows when it fails, and says so on the notice line.
    const quiet = quietRef.current
    quietRef.current = false
    const fail = (message: string, retry = false) => {
      if (quiet) {
        setRefreshNote(PORTAL_QUIET_RELOAD_FAILED)
        return
      }
      setState({ kind: 'error', message, retry })
    }
    void (async () => {
      try {
        // `refresh=1`: the quiet reload is not a new visit, so the function writes no page-view row for it.
        const query = officeFirm ? `firm=${encodeURIComponent(officeFirm)}&${PUBLIC_PREVIEW_PARAM}=1` : `token=${encodeURIComponent(token)}${preview ? `&${PUBLIC_PREVIEW_PARAM}=1` : ''}`
        const res = await fetch(`${supabaseUrl}/functions/v1/legal-portal?${query}${quiet ? '&refresh=1' : ''}`, { headers: await staffAwarePublicHeaders() })
        const body = (await res.json().catch(() => null)) as unknown
        if (cancelled) return
        if (!res.ok) {
          // Item 7 (#85): a 4xx keeps the words written for the firm; an unexpected 5xx reads as one plain sentence, with Try again.
          fail(firmFacingErrorLine(res.status, body), res.status >= 500)
          return
        }
        const payload = parseLegalPortalPayload(body)
        if (!payload) {
          fail('The portal answered in a shape this page does not understand. Please contact the office.')
          return
        }
        setState({ kind: 'ready', payload })
        setRefreshNote(null)
        loadedAtRef.current = Date.now()
        // The first matter in the page's order opens by itself and stays pinned (the effect below).
      } catch (e) {
        // By class (v2.5965): a lost signal says so, any other throw reads the refusal's next step; both offer Try again.
        if (!cancelled) {
          const f = portalFailureFromError(e, 'open')
          fail(f.kind === 'network' ? f.message : f.detail, true)
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [token, preview, reloadTick, officeFirm])

  // Item 22 (#85): reload quietly before the signed PDF links run out — when the tab comes back into view,
  // and on a one-minute check while it is in view. The selected matter and tab stay as they are.
  useEffect(() => {
    if (sample) return
    const check = () => {
      if (document.visibilityState === 'visible' && portalPayloadIsStale(loadedAtRef.current, Date.now())) {
        loadedAtRef.current = Date.now()
        quietRef.current = true
        setReloadTick((t) => t + 1)
      }
    }
    const timer = window.setInterval(check, 60_000)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
    }
  }, [sample])

  // Item 22 (#85): the address bar carries the firm's key, so no page this one opens learns it.
  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'referrer'
    meta.content = 'no-referrer'
    document.head.appendChild(meta)
    return () => {
      meta.remove()
    }
  }, [])

  const payload = state.kind === 'ready' ? state.payload : null
  const fee = useMemo(() => (payload ? portalFeeModel(payload) : { contingencyPct: 0.33, filingCost: 350 }), [payload])
  const packets = useMemo(() => {
    const out = new Map<string, LegalPacket | null>()
    if (!payload) return out
    for (const m of payload.matters) out.set(m.id, buildMatterPacket(m, payload.preparedOn, fee))
    return out
  }, [payload, fee])
  /** Largest balance first, the newest referral breaking a tie; the function's order (oldest referral first) after that (punch list #85, item 11). */
  const matters = useMemo(() => (payload ? orderFirmMatters(payload.matters, (m) => packets.get(m.id)?.account.totals.balance ?? null) : []), [payload, packets])
  // Pin the first matter in the page's order on first load, so a refetch after an act that changes a
  // balance (and so the order) cannot swap the matter the firm has open.
  const firstMatterId = matters[0]?.id ?? null
  useEffect(() => {
    if (selectedId == null && firstMatterId != null) setSelectedId(firstMatterId)
  }, [selectedId, firstMatterId])
  const selected: LegalPortalMatter | null = matters.find((m) => m.id === selectedId) ?? matters[0] ?? null
  const packet = selected ? (packets.get(selected.id) ?? null) : null
  const matterBalance = useMemo(() => (payload ? payload.matters.reduce((s, m) => s + (packets.get(m.id)?.account.totals.balance ?? 0), 0) : 0), [payload, packets])

  // Start here and the tour (v2.4820): every figure from the same book the Lien grid draws.
  const short = companyShortName(payload?.company.name ?? '')
  const bookRows = useMemo(() => (payload ? startBookRows(payload.lienBook, payload.preparedOn) : []), [payload])
  // The tabs the open matter shows: a narrative tab only when the matter has one (#4831's rule).
  const matterTabs = useMemo(
    () => FIRM_TABS.filter((t) => (t as string) !== 'narrative' || Boolean((selected as unknown as { narrative?: { markdown?: string } | null } | null)?.narrative?.markdown)).map((t) => ({ key: t as string, label: FIRM_TAB_LABELS[t] })),
    [selected],
  )
  const tourStops = useMemo(() => portalTourStops({ short, hasMatters: matters.length > 0, hasGrid: Boolean(payload?.lienBook), hasCoverage: Boolean(payload?.coverage?.firms.length), matterTabs }), [short, matters.length, payload?.lienBook, payload?.coverage, matterTabs])
  // A stop opens its panel and tab; the strip rings the part it means.
  const goTour = useCallback(
    (i: number | null) => {
      const stop = i == null ? null : tourStops[i]
      if (!stop) {
        setTourAt(null)
        return
      }
      setTourAt(i)
      setPanel(stop.panel)
      if (stop.tab) setTab(stop.tab as FirmTab)
    },
    [tourStops],
  )

  return (
    <div data-theme="light" className={`legalPortalPage${tourAt != null ? ' legalPortalPage--touring' : ''}`} style={{ background: PAPER, color: INK, minHeight: '100vh', fontFamily: PORTAL_FONT }}>
      <div style={{ maxWidth: 1040, margin: '0 auto' }}>
        {sample ? <SampleModeBanner text={LEGAL_SAMPLE_BANNER_TEXT} /> : null}
        {officeFirm ? <div data-legal-office-preview style={{ ...card, marginBottom: 14, fontSize: 13, color: MUTED }}><b style={{ color: INK }}>Office preview.</b> This is the firm’s portal as the firm sees it. Nothing you do here is saved, and it does not count as the firm’s visit.</div> : null}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', borderBottom: `2px solid ${COPPER}`, paddingBottom: 10, marginBottom: 18, gap: 12, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 17 }}>{payload?.company.name ?? 'Legal portal'}</div>
            <div style={{ fontSize: 12, color: MUTED }}>Collections referred to counsel{payload ? ` · prepared ${payload.preparedOn}` : ''} · no sign-in, one revocable link</div>
          </div>
          {payload ? (
            <div className="legalPortalHeadAside" style={{ textAlign: 'right', fontSize: 12.5, color: MUTED }}>
              For <b style={{ color: INK }}>{payload.firm.name}</b>{payload.firm.handling_name ? ` · ${payload.firm.handling_name}` : ''}<br />
              {payload.matters.length} matter{payload.matters.length === 1 ? '' : 's'} · {formatLegalMoney(matterBalance)} in balance
            </div>
          ) : null}
        </div>

        {payload ? <LegalPortalReachStrip contacts={payload.officeContacts} /> : null}

        {payload ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 2, borderBottom: `1px solid ${HAIR}`, marginBottom: 14, fontSize: 13 }}>
            {(['start', 'matters', ...(payload.lienBook ? ['grid' as const] : []), ...(payload.coverage && payload.coverage.firms.length ? ['coverage' as const] : []), 'notifications'] satisfies Array<'start' | 'matters' | 'grid' | 'coverage' | 'notifications'>).map((p) => (
              <button key={p} type="button" onClick={() => { if (p === 'start') setStartAt('company'); setPanel(p) }} data-legal-panel-tab={p} style={{ font: 'inherit', background: 'none', border: 'none', padding: '6px 12px', color: panel === p ? INK : MUTED, borderBottom: panel === p ? `2px solid ${COPPER}` : '2px solid transparent', fontWeight: panel === p ? 700 : 500, cursor: 'pointer', fontSize: 13 }}>
                {p === 'start' ? 'Start here' : p === 'matters' ? `Matters · ${payload.matters.length}` : p === 'grid' ? 'Lien grid' : p === 'coverage' ? 'Who covers what' : `Notifications · ${payload.recipients.length} ${payload.recipients.length === 1 ? 'person' : 'people'}`}
              </button>
            ))}
          </div>
        ) : null}
        {payload && panel === 'start' ? (
          <LegalPortalStartHere
            key={startAt}
            stops={startStops(Boolean(payload.intake))}
            initialStop={startAt}
            answers={payload.intake ? (
              <LegalPortalIntakeForm
                short={short}
                intake={payload.intake}
                recipients={payload.recipients}
                recordedById={recordedById}
                linkPerson={payload.linkPerson}
                busy={busy}
                notice={notice}
                onSend={(answers, by) => act({ kind: 'intake', answers, by })}
                onOpenRules={() => setRulesOpen(true)}
                onOpenNotifications={() => setPanel('notifications')}
              />
            ) : undefined}
            short={short}
            companyName={payload.company.name}
            companyLines={companyLines({ rows: bookRows, matterCount: payload.matters.length, matterBalance })}
            matterLines={matterLines(short)}
            workLines={workLines({ short, contingencyPct: payload.firm.contingency_pct, filingCost: payload.firm.filing_cost })}
            rulesWords={rulesLinkWords(short)}
            portalLines={portalStepLines(tourStops.length)}
            tourStopTitles={tourStops.map((t) => t.title)}
            matterCount={payload.matters.length}
            onOpenMatters={() => setPanel('matters')}
            onStartTour={() => goTour(0)}
            onOpenRules={() => setRulesOpen(true)}
          />
        ) : null}
        {payload && panel === 'notifications' ? <div data-legal-tour="notifications"><NotificationsPanel payload={payload} act={act} busy={busy} notice={notice} noticeWarn={noticeWarn} actFailure={actFailure} /></div> : null}
        {payload && panel === 'grid' && payload.lienBook ? <div data-legal-tour="grid"><LegalPortalLienGrid raw={payload.lienBook} todayYmd={payload.preparedOn} companyName={payload.company.name} initialShow={sample ? 'all' : 'due'} /></div> : null}
        {payload && panel === 'coverage' && payload.coverage ? <div data-legal-tour="coverage"><LegalPortalCoverage coverage={payload.coverage} firmId={payload.firm.id} openOn={coverageOpenOn} /></div> : null}
        {refreshNote && state.kind === 'ready' ? <div role="status" data-legal-refresh-note style={{ fontSize: 12.5, padding: '6px 10px', background: NOTE_BAND, color: PAPER_RED, borderRadius: 4, marginBottom: 10 }}>{refreshNote}</div> : null}
        {state.kind === 'loading' ? <p style={{ color: MUTED }}>Opening the portal…</p> : null}
        {state.kind === 'error' ? (
          <div role="alert" style={{ ...card, textAlign: 'center', padding: 40 }}>
            <b>We couldn’t open this page.</b>
            <br />
            <span style={{ color: MUTED }}>{state.message}</span>
            {state.retry ? (
              <div style={{ marginTop: 12 }}>
                <button type="button" style={btn} onClick={() => { setState({ kind: 'loading' }); setReloadTick((t) => t + 1) }}>
                  Try again
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        {payload && panel === 'matters' && payload.intake && !payload.intake.sentAt ? (
          <div data-legal-intake-nudge style={{ fontSize: 12.5, color: MUTED, padding: '6px 10px', background: NOTE_BAND, borderRadius: 4, marginBottom: 12 }}>
            {intakeNudgeWords(short)}{' '}
            <button type="button" onClick={() => { setStartAt('answers'); setPanel('start') }} style={{ background: 'none', border: 'none', padding: 0, color: COPPER, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>Answer them on Start here ›</button>
          </div>
        ) : null}

        {payload && panel === 'matters' && payload.matters.length === 0 ? (
          <div data-legal-tour="matters" style={{ ...card, textAlign: 'center', padding: 40 }}><b>No matters yet.</b><br /><span style={{ color: MUTED }}>Accounts appear here the moment the office marks them attorney-ready.</span></div>
        ) : null}

        {payload && panel === 'matters' && payload.pulledMatters.length ? <PulledMattersSection pulled={payload.pulledMatters} companyName={payload.company.name} /> : null}

        {payload && panel === 'matters' && selected && packet ? (
          <div className="legalPortalSplit">
            <div className="legalPortalMain" data-legal-tour="matter">
              <FirmMatterView
                packet={packet}
                companyName={payload.company.name}
                matter={{ payerName: selected.payer.name, noteToFirm: selected.noteToFirm, contracts: selected.contracts, entries: selected.entries, heldCount: selected.heldCount, stage: selected.stage, documents: selected.documents, heldDocumentCount: selected.heldDocumentCount, narrative: selected.narrative, themes: selected.themes, proceedings: selected.proceedings }}
                tab={tab}
                onTab={setTab}
                onOpenCoverage={payload.coverage ? (county) => { setCoverageOpenOn({ county, nonce: Date.now() }); setPanel('coverage') } : undefined}
                onUndo={(entryId, reason) => act({ kind: 'void', matterId: selected.id, entryId, note: reason })}
                timelineActs={<FirmPlanForm matter={selected} act={act} busy={busy} />}
                acts={<>{payload.linkPerson ? <RecordedByPinned name={payload.linkPerson} /> : <RecordedByPicker recipients={payload.recipients} value={recordedById} onChange={(id) => { setRecordedById(id); try { window.localStorage.setItem(RECORDED_BY_KEY, id) } catch { /* private window: the pick lasts this visit */ } }} />}<FirmAsks matter={selected} act={act} busy={busy} /><FirmActs matter={selected} act={act} busy={busy} notice={notice} actFailure={actFailure} todayYmd={payload.preparedOn} /></>}
                onPrint={() => { if (!openHtmlPrintWindow(buildFirmPacketPrintHtml(packet, { preparedOn: payload.preparedOn, companyName: payload.company.name, firm: { name: payload.firm.name, handling: payload.firm.handling_name ?? '' }, matter: { stage: selected.stage, noteToFirm: selected.noteToFirm, releasedAt: selected.releasedAt, entries: selected.entries, heldCount: selected.heldCount, documents: selected.documents, heldDocumentCount: selected.heldDocumentCount, narrative: selected.narrative, themes: selected.themes }, particulars: payload.particulars, officeContacts: payload.officeContacts }))) setNotice('Your browser blocked the print window. Allow pop-ups and try again.') }}
              />
            </div>
            <div className="legalPortalList" data-legal-tour="matters">
              <div style={cap}>Matters{matters.length > 1 ? ' · largest balance first' : ''}</div>
              {matters.map((m) => {
                const p = packets.get(m.id)
                const on = m.id === selected.id
                return (
                  <button key={m.id} type="button" onClick={() => { setSelectedId(m.id); setTab('narrative') }} style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '2px 12px', alignItems: 'center', width: '100%', textAlign: 'left', padding: '10px 12px', marginTop: 8, background: CARD, border: `1px solid ${on ? COPPER : HAIR}`, borderRadius: 6, color: INK, cursor: 'pointer', font: 'inherit' }}>
                    <b style={{ fontSize: 13.5 }}>{m.payer.name}</b>
                    <span style={{ ...num, fontSize: 13.5, fontWeight: 600 }}>{p ? formatLegalMoney(p.account.totals.balance) : '—'}</span>
                    <span style={{ fontSize: portalSmall(11.5), color: MUTED }}>{m.jobs.length} job{m.jobs.length === 1 ? '' : 's'}{m.releasedAt ? ` · referred ${m.releasedAt}` : ''}{m.handling ? ` · handling ${m.handling}` : ''}</span>
                    <span style={{ fontSize: portalSmall(10.5), fontWeight: 700, padding: '2px 8px', borderRadius: 4, background: NOTE_BAND, color: MUTED, justifySelf: 'end' }}>{legalFirmStageWords(m.stage)}</span>
                  </button>
                )
              })}
            </div>
            <div className="legalPortalAside">
              <div style={{ ...card, marginTop: 14, fontSize: 12.5, color: MUTED }}>
                <b style={{ color: INK }}>Particulars for filing</b>
                <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '3px 10px', marginTop: 6 }}>
                  <span>Legal entity</span><span style={{ color: INK }}>{payload.particulars.entity || payload.company.name}</span>
                  <span>License</span><span style={{ color: INK }}>{payload.particulars.license || '—'}</span>
                  <span>Registered agent</span><span style={{ color: INK }}>{payload.particulars.agent || '—'}</span>
                  <span>Custodian of records</span><span style={{ color: INK }}>{payload.particulars.custodian || '—'}</span>
                  <span>Affiant</span><span style={{ color: INK }}>{payload.particulars.affiant || '—'}</span>
                  <span>Office</span><span style={{ color: INK }}>{[payload.particulars.phone || payload.company.phone, payload.particulars.email || payload.company.email].filter(Boolean).join(' · ') || '—'}</span>
                  <span>W-9 / EIN</span><span style={{ color: INK }}>{payload.particulars.w9 || 'on request from the office'}</span>
                </div>
              </div>
              <div style={{ ...card, marginTop: 12, fontSize: 12.5, color: MUTED }}>
                <b style={{ color: INK }}>What is here</b><br />Each account referred to you, as one lettered packet. The statement of account, the agreements and notices, the record of contact, the field evidence and the account history. Print packet makes the PDF.<br /><br />
                <b style={{ color: INK }}>What you can record</b><br />On Fees &amp; steps you add fees and costs and record a step. A step is demand sent, suit filed, judgment entered or settled. You can also record a payment you received and ask the office a question. The office sees each one and answers here.<br /><br /><b style={{ color: INK }}>What stays with the office</b><br />Applying payments, changing a job, and contacting the customer. Only accounts referred to you are listed here. The Lien grid shows dates and dollars for each job with a lien month, and nothing anyone said.
              </div>
            </div>
          </div>
        ) : null}
      </div>
      {payload && tourAt != null ? <LegalPortalTour stops={tourStops} at={tourAt} onGo={goTour} /> : null}
      {rulesOpen ? (
        <Suspense fallback={null}>
          <LegalPortalRulesSheet title={`The Texas lien rules ${short} follows`} onClose={() => setRulesOpen(false)} />
        </Suspense>
      ) : null}
    </div>
  )
}

/**
 * Matters the office pulled back (#85 item 16): read-only, with the office's reason, the firm's own fees and
 * costs and the conversation. The customer's records are gone from the portal: counsel no longer has the matter.
 */
function PulledMattersSection({ pulled, companyName }: { pulled: ReadonlyArray<LegalPortalPulledMatter>; companyName: string }) {
  return (
    <div data-legal-pulled style={{ marginBottom: 16 }}>
      <div style={cap}>Pulled back · read only</div>
      {pulled.map((m) => {
        const fees = m.entries.filter((e) => e.kind === 'fee' || e.kind === 'cost')
        const talk = conversationRows(m.entries)
        return (
          <details key={m.id} style={{ ...card, marginTop: 8 }}>
            <summary style={{ cursor: 'pointer', fontSize: 13.5 }}><b>{m.payerName}</b><span style={{ color: MUTED }}>{m.pulledAt ? ` · pulled back ${m.pulledAt}` : ''}</span></summary>
            <div style={{ fontSize: 12.5, marginTop: 8, padding: '6px 10px', background: NOTE_BAND, borderRadius: 4 }}><b>Why:</b> {m.reason || `${companyName} gave no reason.`}</div>
            <div style={portalH}>Your fees and costs</div>
            <PortalTable head={['Date', 'Kind', 'Note', 'By', 'Amount']} numCols={[4]} rows={fees.map((e) => [e.occurred_on, e.kind, e.body, entryRecordedByWords(e, 'firm'), formatLegalMoney(Number(e.amount ?? 0))])} empty="None recorded." />
            {talk.length ? (<><div style={portalH}>The conversation</div><PortalTable head={['Date', 'Who', 'What was said']} rows={talk.map((r) => [r.entry.occurred_on, `${r.isAnswer ? '↳ ' : ''}${conversationWho(r, 'firm')}`, r.entry.body])} empty="" /></>) : null}
            <p style={{ fontSize: portalSmall(11.5), color: FAINT, margin: '8px 0 0' }}>The account's records left the portal when {companyName} pulled it back. Ask the office if you need anything from it.</p>
          </details>
        )
      })}
    </div>
  )
}

const RECORDED_BY_KEY = 'legalPortal.recordedBy'

function newClientId(): string | null {
  try {
    return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : null
  } catch {
    return null
  }
}

/** #85 item 18 (b): every act names who at the firm recorded it, picked from the firm's own Notifications list. */
function RecordedByPicker({ recipients, value, onChange }: { recipients: ReadonlyArray<LegalPortalRecipient>; value: string; onChange: (id: string) => void }) {
  const live = recipients.filter((r) => !r.paused || r.id === value)
  const known = live.some((r) => r.id === value)
  return (
    <label data-legal-recorded-by style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 12.5, color: MUTED, marginTop: 12 }}>
      Recorded by
      <select value={known ? value : ''} onChange={(e) => onChange(e.target.value)} style={{ font: 'inherit', fontSize: 13, padding: '4px 8px', border: `1px solid ${HAIR}`, borderRadius: 4, background: CARD, color: INK }}>
        <option value="">the firm</option>
        {live.map((r) => <option key={r.id} value={r.id}>{r.name}{r.role ? ` · ${r.role}` : ''}</option>)}
      </select>
      <span style={{ fontSize: portalSmall(11.5), color: FAINT }}>{live.length ? 'Your pick is remembered on this browser.' : 'Add your people on the Notifications page to sign each act.'}</span>
    </label>
  )
}

/**
 * v2.8312: on one person's link *Recorded by* is that person. It is shown, not picked: the server sets it from
 * the link, so nothing here can change it. The firm's shared link keeps the picker above.
 */
function RecordedByPinned({ name }: { name: string }) {
  return (
    <div data-legal-recorded-by="pinned" style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap', fontSize: 12.5, color: MUTED, marginTop: 12 }}>
      Recorded by
      <span style={{ fontSize: 13, color: INK }}><WorkedOutValue>{name}</WorkedOutValue></span>
      <span style={{ fontSize: portalSmall(11.5), color: FAINT }}>{RECORDED_BY_PINNED_WORDS}</span>
    </div>
  )
}

/** From the office (#41 PR 3): the office's open asks — a question, or a sign-off on one job — answered here. */
function FirmAsks({ matter, act, busy }: { matter: LegalPortalMatter; act: Act; busy: boolean }) {
  const [notes, setNotes] = useState<Record<string, string>>({})
  const asks = openAsks(matter.entries)
  if (asks.length === 0) return null
  const input: CSSProperties = { font: 'inherit', fontSize: 13, padding: '5px 8px', border: `1px solid ${HAIR}`, borderRadius: 4, background: 'var(--surface)', color: INK, flex: '1 1 200px', minWidth: 0 }
  const answer = (askId: string, signedOff?: boolean) => async () => {
    const note = (notes[askId] ?? '').trim()
    if (signedOff == null && !note) return
    if (await act({ kind: 'answer', matterId: matter.id, askId, note, ...(signedOff == null ? {} : { signedOff }) })) setNotes((n) => ({ ...n, [askId]: '' }))
  }
  return (
    <div style={{ marginTop: 12 }} data-legal-portal-asks>
      <div style={portalH}>From the office · {asks.length} waiting on you</div>
      {asks.map((a) => (
        <div key={a.id} style={{ background: NOTE_BAND, borderRadius: 6, padding: '8px 10px', fontSize: 12.5, marginBottom: 8 }}>
          <div><b>{askKindWords(a)}</b>{a.askedOn ? <span style={{ color: MUTED }}> · asked {a.askedOn}{a.askedBy ? ` by ${a.askedBy}` : ''}</span> : null}</div>
          <div style={{ color: MUTED, marginTop: 2 }}>{a.body}</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 6 }}>
            {a.flavor === 'signoff' ? (
              <>
                <button type="button" disabled={busy} onClick={answer(a.id, true)} style={{ ...btn, background: COPPER, color: '#fff', borderColor: COPPER }}>Signed off</button>
                <button type="button" disabled={busy} onClick={answer(a.id, false)} style={btn}>Not yet</button>
                <input value={notes[a.id] ?? ''} onChange={(e) => setNotes((n) => ({ ...n, [a.id]: e.target.value }))} placeholder="a note for the office (optional)" style={input} />
              </>
            ) : (
              <>
                <input value={notes[a.id] ?? ''} onChange={(e) => setNotes((n) => ({ ...n, [a.id]: e.target.value }))} placeholder="your answer" style={input} />
                <button type="button" disabled={busy || !(notes[a.id] ?? '').trim()} onClick={answer(a.id)} style={{ ...btn, background: COPPER, color: '#fff', borderColor: COPPER }}>Answer</button>
              </>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

/** The firm's four acts (PR 4): add a fee or cost, record a step, record a payment received, ask the office. */
function FirmActs({ matter, act, busy, notice, actFailure, todayYmd }: { matter: LegalPortalMatter; act: Act; busy: boolean; notice: string | null; actFailure: ActFailure | null; todayYmd: string }) {
  const [feeKind, setFeeKind] = useState<'fee' | 'cost'>('fee')
  const [feeAmount, setFeeAmount] = useState('')
  const [feeNote, setFeeNote] = useState('')
  const [stage, setStage] = useState<LegalFirmStep>('demand')
  const [stepNote, setStepNote] = useState('')
  /** The settlement amount on a Settled step — always required since v2.6170 (punch list #218) retired the office's floor. */
  const [settleAmount, setSettleAmount] = useState('')
  const [payAmount, setPayAmount] = useState('')
  const [payNote, setPayNote] = useState('')
  const [question, setQuestion] = useState('')
  // Punch list #218 PR 2: the firm's read of how the case tries.
  const [readTries, setReadTries] = useState('')
  const [readCost, setReadCost] = useState('')
  const [readMonths, setReadMonths] = useState('')
  const [readWhy, setReadWhy] = useState('')
  // #85 item 18 (c): the date it happened, today unless the firm says otherwise.
  const [feeOn, setFeeOn] = useState(todayYmd)
  const [stepOn, setStepOn] = useState(todayYmd)
  const [payOn, setPayOn] = useState(todayYmd)
  // A page left open past midnight reloads with a new preparedOn: a date nobody changed follows it, so it never defaults to yesterday.
  const seededFor = useRef(todayYmd)
  useEffect(() => {
    const was = seededFor.current
    if (was === todayYmd) return
    seededFor.current = todayYmd
    setFeeOn((d) => (d === was ? todayYmd : d))
    setStepOn((d) => (d === was ? todayYmd : d))
    setPayOn((d) => (d === was ? todayYmd : d))
  }, [todayYmd])
  const input: CSSProperties = { font: 'inherit', fontSize: 13, padding: '5px 8px', border: `1px solid ${HAIR}`, borderRadius: 4, background: 'var(--surface)', color: INK, width: '100%' }
  const lab: CSSProperties = { display: 'grid', gap: 3, fontSize: portalSmall(11.5), color: MUTED }
  const submit = (payload: Record<string, unknown>, after: () => void) => async (e: FormEvent) => {
    e.preventDefault()
    if (await act({ ...payload, matterId: matter.id })) after()
  }
  return (
    <div style={{ marginTop: 12, display: 'grid', gap: 10 }}>
      {notice ? <div style={{ fontSize: 12.5, padding: '6px 10px', background: NOTE_BAND, borderRadius: 4 }}>{notice}</div> : null}
      <PortalFailureNote failure={actFailure?.failure ?? null} doorsOnly onTryAgain={actFailure?.retry} busy={busy} />
      <form onSubmit={submit({ kind: feeKind, amount: Number(feeAmount), note: feeNote, occurredOn: feeOn }, () => { setFeeAmount(''); setFeeNote('') })} className="legalPortalForm legalPortalForm--fee">
        <label style={lab}>Fee or cost<select value={feeKind} onChange={(e) => setFeeKind(e.target.value as 'fee' | 'cost')} style={input}><option value="fee">Attorney fee</option><option value="cost">Cost (filing, service)</option></select></label>
        <label style={lab}>Amount<input type="number" min={1} step="0.01" value={feeAmount} onChange={(e) => setFeeAmount(e.target.value)} placeholder="450" required style={input} /></label>
        <label style={lab}>Date<input type="date" value={feeOn} max={todayYmd} onChange={(e) => setFeeOn(e.target.value)} required style={input} /></label>
        <label style={lab}>Note<input value={feeNote} onChange={(e) => setFeeNote(e.target.value)} placeholder="Demand letter on firm letterhead" required style={input} /></label>
        <button type="submit" disabled={busy} style={btn}>+ Add fee or cost</button>
      </form>
      <form onSubmit={submit({ kind: 'step', stage, note: stepNote, occurredOn: stepOn, ...(stage === 'settled' && settleAmount ? { amount: Number(settleAmount) } : {}) }, () => { setStepNote(''); setSettleAmount('') })} className={`legalPortalForm ${stage === 'settled' ? 'legalPortalForm--fee' : 'legalPortalForm--note'}`}>
        <label style={lab}>Record a step<select value={stage} onChange={(e) => { if (isLegalFirmStep(e.target.value)) setStage(e.target.value) }} style={input}>{LEGAL_FIRM_STEP_GROUPS.map((g) => <optgroup key={g.label} label={g.label}>{g.steps.map((s) => <option key={s} value={s}>{LEGAL_FIRM_STEP_WORDS[s]}</option>)}</optgroup>)}</select></label>
        <label style={lab}>Date<input type="date" value={stepOn} max={todayYmd} onChange={(e) => setStepOn(e.target.value)} required style={input} /></label>
        {stage === 'settled' ? <label style={lab}>Settlement amount<input type="number" min={1} step="0.01" value={settleAmount} onChange={(e) => setSettleAmount(e.target.value)} placeholder="Amount" required style={input} /></label> : null}
        <label style={lab}>Detail<input value={stepNote} onChange={(e) => setStepNote(e.target.value)} placeholder="Court, cause no., amount, terms…" style={input} /></label>
        <button type="submit" disabled={busy} style={btn}>Record step</button>
      </form>
      <p style={{ fontSize: portalSmall(13), color: MUTED, margin: 0 }}>Report a payment here. The office applies it to the job and records your contingency.</p>
      <form onSubmit={submit({ kind: 'payment_received', amount: Number(payAmount), note: payNote, occurredOn: payOn }, () => { setPayAmount(''); setPayNote('') })} className="legalPortalForm legalPortalForm--note">
        <label style={lab}>Payment received<input type="number" min={1} step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} placeholder="Amount" required style={input} /></label>
        <label style={lab}>Received on<input type="date" value={payOn} max={todayYmd} onChange={(e) => setPayOn(e.target.value)} required style={input} /></label>
        <label style={lab}>Check no., from whom<input value={payNote} onChange={(e) => setPayNote(e.target.value)} style={input} /></label>
        <button type="submit" disabled={busy} style={btn}>Report to office</button>
      </form>
      <form onSubmit={submit({ kind: 'question', note: question }, () => setQuestion(''))} className="legalPortalForm legalPortalForm--ask">
        <label style={lab}>Ask the office<input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="e.g. Do you have the signed change order for the HVAC add?" required style={input} /></label>
        <button type="submit" disabled={busy} style={btn}>Send</button>
      </form>
      <form onSubmit={submit({ kind: 'read', tries: readTries, costToTry: readCost, months: readMonths, note: readWhy }, () => { setReadWhy('') })} className="legalPortalForm legalPortalForm--fee" data-legal-read-form>
        <label style={lab}>How this case tries<select value={readTries} onChange={(e) => setReadTries(e.target.value)} required style={input}><option value="">Pick one</option><option value="easy">Easy to try</option><option value="hard">Hard to try</option></select></label>
        <label style={lab}>Costs to try it<input type="number" min={0} step="0.01" value={readCost} onChange={(e) => setReadCost(e.target.value)} placeholder="2800" style={input} /></label>
        <label style={lab}>Months to a judgment<input type="number" min={0} max={120} step={1} value={readMonths} onChange={(e) => setReadMonths(e.target.value)} placeholder="9" style={input} /></label>
        <label style={lab}>Why<input value={readWhy} onChange={(e) => setReadWhy(e.target.value)} placeholder="What they dispute, and what proving it takes" style={input} /></label>
        <button type="submit" disabled={busy} style={btn}>Save the read</button>
      </form>
      <p style={{ fontSize: portalSmall(11.5), color: FAINT, margin: 0 }}>A step you record sets the matter's stage for you and the office.</p>
    </div>
  )
}

/** The firm plans a step on the matter's timeline (v2.5800): the day it is planned for, what, and notes. The office reads it on its desk's Timeline tab and may mark it done. */
function FirmPlanForm({ matter, act, busy }: { matter: LegalPortalMatter; act: Act; busy: boolean }) {
  const [on, setOn] = useState('')
  const [what, setWhat] = useState('')
  const [notes, setNotes] = useState('')
  const problem = planDraftProblem({ on, body: what, notes })
  const input: CSSProperties = { font: 'inherit', fontSize: 13, padding: '5px 8px', border: `1px solid ${HAIR}`, borderRadius: 4, background: CARD, color: INK, width: '100%' }
  const lab: CSSProperties = { display: 'grid', gap: 3, fontSize: portalSmall(11.5), color: MUTED }
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (problem) return
    if (await act({ kind: 'plan', matterId: matter.id, occurredOn: on, note: what.trim(), notes: notes.trim() })) {
      setOn('')
      setWhat('')
      setNotes('')
    }
  }
  return (
    <form data-legal-firm-plan onSubmit={(e) => void submit(e)} className="legalPortalForm legalPortalForm--plan" style={{ marginTop: 14, paddingTop: 12, borderTop: `1px dotted ${HAIR}` }}>
      <label style={lab}>Plan a step · day<input type="date" value={on} onChange={(e) => setOn(e.target.value)} required style={input} /></label>
      <label style={lab}>What<input value={what} onChange={(e) => setWhat(e.target.value)} placeholder="File the suit in the county's justice court" required style={input} /></label>
      <label style={lab}>Notes<input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Who does it, what goes with it" style={input} /></label>
      <button type="submit" disabled={busy || Boolean(problem)} style={btn}>Plan the step</button>
    </form>
  )
}

/**
 * The firm runs its own inbox (PR 5; redrawn in v2.6278, punch list #233). The add card is the row it
 * becomes: name, email, a typed title that gates nothing, and the same two switches a row carries,
 * Emails and Matters, so a person is added with the rule they keep. No paragraph explains the tab:
 * the rows, the presses and the count under Only theirs say it.
 */
function NotificationsPanel({ payload, act, busy, notice, noticeWarn, actFailure }: { payload: LegalPortalPayload; act: Act; busy: boolean; notice: string | null; noticeWarn: boolean; actFailure: ActFailure | null }) {
  const W = FIRM_NOTIFICATIONS_WORDS
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [title, setTitle] = useState('')
  const [draft, setDraft] = useState<FirmRule>({ mode: 'now', scope: 'all', digestWeekday: 1, digestTime: '07:00' })
  const nameRef = useRef<HTMLInputElement>(null)
  const input: CSSProperties = { font: 'inherit', fontSize: 13, padding: '5px 8px', border: `1px solid ${HAIR}`, borderRadius: 4, background: CARD, color: INK, width: '100%' }
  const lab: CSSProperties = { display: 'grid', gap: 3, fontSize: portalSmall(11.5), color: MUTED }
  const small: CSSProperties = { ...btn, padding: '3px 9px', fontSize: 12 }
  const ghost: CSSProperties = { ...small, border: `1px solid ${HAIR}`, color: MUTED }
  const rule = (r: LegalPortalRecipient, patch: Partial<FirmRule>) => void act({ kind: 'recipient_rules', recipientId: r.id, mode: r.mode, scope: r.scope, digestWeekday: r.digestWeekday, digestTime: r.digestTime, ...patch })
  const onAdd = async (e: FormEvent) => {
    e.preventDefault()
    const who = name.trim()
    const address = email.trim().toLowerCase()
    if (await act({ kind: 'recipient_add', name, email, role: title.trim(), ...draft }, (answer) => confirmationNotice(who, address, answer))) {
      setName('')
      setEmail('')
      setTitle('')
    }
  }
  return (
    <div className="legalPortalPair">
      <div>
        {payload.firmPaused ? <div style={{ ...card, borderColor: PAPER_RED, color: PAPER_RED, marginBottom: 12, fontSize: 13 }}>{payload.company.name} has paused all emails to the firm. The portal still works; ask the office to resume.</div> : null}
        {notice ? <div role={noticeWarn ? 'alert' : 'status'} data-legal-notice={noticeWarn ? 'warn' : 'ok'} style={{ fontSize: 12.5, padding: '6px 10px', background: NOTE_BAND, borderRadius: 4, marginBottom: 10, color: noticeWarn ? PAPER_RED : undefined, fontWeight: noticeWarn ? 600 : undefined }}>{notice}</div> : null}
        <PortalFailureNote failure={actFailure?.failure ?? null} doorsOnly onTryAgain={actFailure?.retry} busy={busy} style={{ marginBottom: 10 }} />
        {payload.recipients.length === 0 ? (
          <div style={card} data-legal-nobody>
            <b>{W.emptyTitle}</b>
            <div style={{ marginTop: 8 }}><button type="button" style={btn} onClick={() => nameRef.current?.focus()}>{W.emptyPress}</button></div>
          </div>
        ) : null}
        {payload.recipients.map((r) => (
          <div key={r.id} style={{ ...card, marginBottom: 10 }} data-legal-person>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
              <div><b>{r.name}</b> <span style={{ color: MUTED, fontSize: 12.5 }}>{r.email}{r.role ? ` · ${r.role}` : ''}</span></div>
              <span style={{ fontSize: portalSmall(11.5), fontWeight: 700, color: r.paused ? PAPER_RED : r.confirmed ? PAPER_GREEN : COPPER }}>{firmRecipientStatusWords(r)}</span>
            </div>
            {r.failingSince && !r.paused ? <div data-legal-not-reaching style={{ color: PAPER_RED, fontSize: 12.5, marginTop: 6 }}>{legalNotReachingLine({ email: r.email, sinceYmd: r.failingSince, confirmed: r.confirmed, mode: r.mode }, 'firm')}</div> : null}
            <FirmRuleRow value={r} name={r.name} matters={payload.matters} busy={busy} onChange={(patch) => rule(r, patch)} />
            <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
              {!r.confirmed ? <button type="button" disabled={busy} onClick={() => void act({ kind: 'recipient_resend', recipientId: r.id }, (answer) => confirmationNotice(r.name, r.email, answer, true))} style={ghost}>Resend the confirmation</button> : null}
              {r.paused ? <button type="button" disabled={busy} onClick={() => void act({ kind: 'recipient_resume', recipientId: r.id })} style={small}>Turn emails back on</button> : <button type="button" disabled={busy} onClick={() => void act({ kind: 'recipient_stop', recipientId: r.id })} style={{ ...ghost, color: PAPER_RED, border: `1px solid ${PAPER_RED}` }}>Stop emails to this person</button>}
            </div>
          </div>
        ))}
      </div>
      <div>
        <form onSubmit={onAdd} data-legal-add-person style={{ ...card, borderColor: COPPER, display: 'grid', gap: 8 }}>
          <div style={cap}>{W.addCaption}</div>
          <label style={lab}>{W.name}<input ref={nameRef} value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} style={input} /></label>
          <label style={lab}>{W.email}<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required style={input} /></label>
          <label style={lab}>{W.title}<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={W.titlePlaceholder} maxLength={60} style={input} /><span style={{ fontSize: portalSmall(11.5), color: FAINT }}>{W.titleHint}</span></label>
          <FirmRuleRow value={draft} name={name} matters={payload.matters} busy={busy} inForm onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))} />
          <button type="submit" disabled={busy} style={{ ...btn, justifyContent: 'center', marginTop: 4 }}>{firmSendConfirmationLabel(name)}</button>
          <div style={{ fontSize: portalSmall(11.5), color: FAINT }}>{W.sendLine}</div>
          <FirmSampleInbox name={name} rule={draft} payload={payload} />
        </form>
      </div>
    </div>
  )
}

type FirmRule = Pick<LegalPortalRecipient, 'mode' | 'scope' | 'digestWeekday' | 'digestTime'>

/**
 * What lands in the person's inbox under the rule on the add card (#233, v2.6280): a sample week as
 * subject lines, the first email opened under them in a sealed frame, any line pressable. The lines
 * and the emails come from the real builders (`legalFirmSampleWeek.ts`); the fee line sits dim under
 * Each event because it rides the digest only, and it opens nothing.
 */
function FirmSampleInbox({ name, rule, payload }: { name: string; rule: FirmRule; payload: LegalPortalPayload }) {
  const [pressed, setPressed] = useState<string | null>(null)
  const inbox = useMemo(
    () => firmSampleInbox({ companyName: payload.company.name, firmName: payload.firm.name, otherHandling: payload.firm.handling_name || 'another attorney at the firm', name, rule: { mode: rule.mode, scope: rule.scope, digestWeekday: rule.digestWeekday }, preparedOn: payload.preparedOn }),
    [payload.company.name, payload.firm.name, payload.firm.handling_name, payload.preparedOn, name, rule.mode, rule.scope, rule.digestWeekday],
  )
  const openKey = inbox.lines.some((l) => l.key === pressed && !l.dim) ? pressed : inbox.firstKey
  const mail = openKey ? inbox.email(openKey) : null
  const tag: CSSProperties = { marginLeft: 6, fontSize: 10, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: FAINT, border: `1px solid ${HAIR}`, borderRadius: 999, padding: '0 6px', verticalAlign: 1 }
  return (
    <div data-legal-sample-inbox style={{ marginTop: 6, paddingTop: 10, borderTop: `1px dotted ${HAIR}` }}>
      <div style={{ ...cap, display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}><span>{firmInboxCaption(name)}</span><span style={{ textTransform: 'none', letterSpacing: 0 }}>{FIRM_INBOX_WORDS.sample}</span></div>
      <div style={{ border: `1px solid ${HAIR}`, borderRadius: 6, overflow: 'hidden', background: CARD, marginTop: 6 }}>
        {inbox.lines.map((l) => (
          <button key={l.key} type="button" data-legal-inbox-line={l.dim ? 'dim' : l.key === openKey ? 'open' : 'line'} disabled={l.dim} onClick={() => setPressed(l.key)} style={{ display: 'grid', gridTemplateColumns: '44px minmax(0, 1fr)', gap: 8, width: '100%', textAlign: 'left', padding: '5px 10px', border: 'none', borderBottom: `1px solid ${HAIR}`, background: 'transparent', font: 'inherit', fontSize: 12.5, color: l.dim ? FAINT : l.key === openKey ? COPPER : INK, fontWeight: l.dim ? 500 : 600, cursor: l.dim ? 'default' : 'pointer' }}>
            <span style={{ color: FAINT, fontSize: portalSmall(11) }}>{l.day}</span>
            <span>{l.subject}{l.dim ? <span style={tag}>{FIRM_INBOX_WORDS.digestOnly}</span> : null}</span>
          </button>
        ))}
      </div>
      {mail ? (
        <div style={{ marginTop: 8 }}>
          <div style={{ fontSize: portalSmall(11), color: FAINT, marginBottom: 4 }}>{FIRM_INBOX_WORDS.opened}: <b style={{ color: INK }}>{mail.subject}</b></div>
          <iframe title={mail.subject} srcDoc={mail.html} sandbox="" style={{ width: '100%', height: rule.mode === 'digest' ? 440 : 300, border: `1px solid ${HAIR}`, borderRadius: 6, background: CARD }} />
        </div>
      ) : null}
    </div>
  )
}

/**
 * One rule, drawn the same on a person's row and on the add card (#233): Emails with the digest's day
 * and time, Matters, and under Only theirs the count of open matters that name the person as handling.
 * On a row Matters sits at the right; on the add card both switches sit at the left under their labels.
 */
function FirmRuleRow({ value, name, matters, busy, inForm, onChange }: { value: FirmRule; name: string; matters: ReadonlyArray<{ handling: string }>; busy: boolean; inForm?: boolean; onChange: (patch: Partial<FirmRule>) => void }) {
  const W = FIRM_NOTIFICATIONS_WORDS
  const small: CSSProperties = { ...btn, padding: '3px 9px', fontSize: 12 }
  const ghost: CSSProperties = { ...small, border: `1px solid ${HAIR}`, color: MUTED }
  const lbl: CSSProperties = { color: MUTED, minWidth: inForm ? 50 : undefined }
  const select: CSSProperties = { font: 'inherit', fontSize: 13, padding: '5px 8px', border: `1px solid ${HAIR}`, borderRadius: 4, background: CARD, color: INK, width: 'auto' }
  return (
    <div data-legal-rule style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginTop: 8, fontSize: 13 }}>
      <span style={lbl}>{W.emails}</span>
      <span style={{ display: 'inline-flex', border: `1px solid ${HAIR}`, borderRadius: 999, overflow: 'hidden', fontSize: portalSmall(11.5), fontWeight: 700 }}>
        {(['now', 'digest'] as const).map((m) => <button key={m} type="button" disabled={busy} aria-pressed={value.mode === m} onClick={() => onChange({ mode: m })} style={{ padding: '3px 10px', border: 'none', background: value.mode === m ? COPPER : 'transparent', color: value.mode === m ? '#fff' : FAINT, cursor: 'pointer', font: 'inherit', fontSize: portalSmall(11.5), fontWeight: 700 }}>{FIRM_EMAIL_MODE_WORDS[m]}</button>)}
      </span>
      {value.mode === 'digest' ? (
        <>
          {[1, 2, 3, 4, 5].map((d) => <button key={d} type="button" disabled={busy} aria-pressed={value.digestWeekday === d} onClick={() => onChange({ digestWeekday: d })} style={value.digestWeekday === d ? small : ghost}>{WEEKDAY_LABELS[d]}</button>)}
          <select value={value.digestTime} disabled={busy} onChange={(e) => onChange({ digestTime: e.target.value })} style={select}>
            {['06:00', '07:00', '08:00', '09:00', '12:00', '16:00'].map((t) => <option key={t} value={t}>{t} Central</option>)}
          </select>
        </>
      ) : null}
      <span className={inForm ? undefined : 'legalRecipientScope'} style={{ marginLeft: inForm ? 0 : 'auto', flexBasis: inForm ? '100%' : undefined, display: 'inline-flex', gap: 6, alignItems: 'center' }}>
        <span style={lbl}>{W.matters}</span>
        <button type="button" disabled={busy} aria-pressed={value.scope === 'all'} onClick={() => onChange({ scope: 'all' })} style={value.scope === 'all' ? small : ghost}>{W.everyMatter}</button>
        <button type="button" disabled={busy} aria-pressed={value.scope === 'mine'} onClick={() => onChange({ scope: 'mine' })} style={value.scope === 'mine' ? small : ghost}>{W.onlyTheirs}</button>
      </span>
      {value.scope === 'mine' ? <div data-legal-handling-count style={{ flexBasis: '100%', fontSize: portalSmall(11.5), color: FAINT }}>{firmHandlingCountLine(name, matters)}</div> : null}
    </div>
  )
}

