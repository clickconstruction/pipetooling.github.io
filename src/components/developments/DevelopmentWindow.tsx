/**
 * The Development window (the owner, 2026-11-28): a development opened over the Bids page, near
 * full screen at a desk and the whole screen on a phone, with one press that goes on to the
 * Development page. `lib/developments/developmentWindow.ts` holds its rules and `developmentLook.ts`
 * builds what it draws from the page's own read and kernels; this file is the shape. It reads and never writes.
 *
 * A bid or a job inside it opens the way it does on the page: the Bid window and the Job window stand
 * above this one, and closing either lands back here.
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useBidPreview } from '../../contexts/BidPreviewModalContext'
import { useJobDetailModal } from '../../contexts/JobDetailModalContext'
import { useLedgerPrefixMap } from '../../contexts/LedgerDisplayPrefixContext'
import { useToastContext } from '../../contexts/ToastContext'
import { useAuth } from '../../hooks/useAuth'
import { useMatchMedia } from '../../hooks/useMatchMedia'
import { useModalStackEntry } from '../../hooks/useModalStackEntry'
import { readDevelopmentSecrecyOn } from '../../lib/addresses/developmentSecrecyOn'
import { canReadSecrecy, SITE_SECRECY_WORDS } from '../../lib/addresses/siteSecrecy'
import { buildDevelopmentLook, DEVELOPMENT_HISTORY_REST_WORDS, developmentHistoryMeta } from '../../lib/developments/developmentLook'
import {
  DEVELOPMENT_PAGE_PRESS,
  DEVELOPMENT_WINDOW_READING_WORDS,
  DEVELOPMENT_WINDOW_Z,
  developmentClosedWords,
  developmentEmptyWords,
  developmentPageHref,
  developmentWindowFace,
  developmentWindowSecrecyChip,
  isDevelopmentClosedError,
  type DevelopmentWindowAsk,
} from '../../lib/developments/developmentWindow'
import { fetchDevelopmentPage, type DevelopmentPageData } from '../../lib/developments/fetchDevelopmentPage'
import { changeOrdersCardMeta } from '../../lib/developments/siteChangeOrders'
import { canSeeSiteCosts } from '../../lib/developments/siteCosts'
import { jobHoverCardLookup } from '../../lib/developments/jobHoverCard'
import { NOBODY_ON_SITE_WORDS, onSiteNames, type MemberBid, type MemberJob } from '../../lib/developments/overview'
import { developmentDoorFor, jobDoorClosedWords } from '../../lib/developments/readDoor'
import type { ChangeLine } from '../../lib/developments/whatChanged'
import { canOpenMessages } from '../../lib/gc/access'
import { gcDeskSeatFor } from '../../lib/changeOrders/gcDeskChangeOrders'
import { labelJobsLedgerStatusForDashboard } from '../../lib/jobsLedgerStatusPipeline'
import { formatBidLedgerNumberLabel, formatJobLedgerNumberLabel, resolveBidLedgerPrefix, resolveJobLedgerPrefix } from '../../lib/ledgerDisplayPrefixes'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../../lib/offlineRecoveryState'
import { telHrefFor } from '../../lib/phoneContact'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import { SiteChangeOrdersList } from './SiteChangeOrdersList'
import { EmptyState } from '../EmptyState'
import DevelopmentHouseIcon from '../icons/DevelopmentHouseIcon'
import OfflineRetryPanel from '../OfflineRetryPanel'
import { DevelopmentCounts } from './DevelopmentCounts'
import { DevelopmentFeed } from './DevelopmentFeed'
import { DEVELOPMENT_PHONE_QUERY } from './DevelopmentJumpStrip'
import { Card, capStyle, money, shortDay } from './developmentPageBits'
import { DevelopmentPieces } from './DevelopmentPieces'
import { JobCardsProvider } from './JobChip'

type Read = { data: DevelopmentPageData | null; failure: OfflineRecoveryLastError | null; closed: boolean }

const NOTHING_NOT_IN_IT: ReadonlySet<string> = new Set()

export function DevelopmentWindow({ ask, onClose }: { ask: DevelopmentWindowAsk; onClose: () => void }) {
  const titleId = useId()
  const phone = useMatchMedia(DEVELOPMENT_PHONE_QUERY)
  const isTopmost = useModalStackEntry(true)
  const closeRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const prefixes = useLedgerPrefixMap()
  const bidPreview = useBidPreview()
  const jobDetail = useJobDetailModal()
  const { showToast } = useToastContext()
  const navigate = useNavigate()
  const { role, loading: authLoading } = useAuth()
  // The reader's door, as on the page: the office reads every table and the money, an estimator the pieces with no dollar.
  const door = developmentDoorFor(role)
  const readsMail = canOpenMessages(role)
  // The reader's place on the GC desk, as on the page (punch list #491, PR 6).
  const gcDeskSeat = gcDeskSeatFor(role)
  // Whoever reads Secrecy on this site on the page: the office and an estimator. The database answers no one else.
  const readsSecrecy = canReadSecrecy(role)
  const [read, setRead] = useState<Read>({ data: null, failure: null, closed: false })
  const [secrecyOn, setSecrecyOn] = useState(false)
  const [nowMs] = useState(() => Date.now())
  // Each read has a number, so an answer that lands after a newer ask is dropped.
  const readNo = useRef(0)

  const load = useCallback(async () => {
    // The door is known only once the role is, as on the page.
    if (authLoading) return
    const mine = (readNo.current += 1)
    setRead((r) => ({ data: r.data, failure: null, closed: false }))
    // The chip's one read, beside the page's and never waited on. It is a help: when it fails the head draws no chip.
    if (readsSecrecy) {
      readDevelopmentSecrecyOn(ask.id).then(
        (on) => {
          if (readNo.current === mine) setSecrecyOn(on)
        },
        () => {},
      )
    }
    try {
      const data = await fetchDevelopmentPage(ask.id, false, door, { mail: readsMail, gcDesk: gcDeskSeat })
      if (readNo.current === mine) setRead({ data, failure: null, closed: false })
    } catch (e) {
      if (readNo.current !== mine) return
      if (isDevelopmentClosedError(e)) setRead({ data: null, failure: null, closed: true })
      else setRead({ data: null, failure: recoveryFailureFromError(e, 'The development could not be read.'), closed: false })
    }
  }, [ask.id, authLoading, door, readsMail, readsSecrecy, gcDeskSeat])

  useEffect(() => {
    void load()
    return () => {
      readNo.current += 1
    }
  }, [load])

  // Escape closes this window only while it is the one on top. The Bid window and the Job window are not on the
  // modal stack and take no Escape, so a bid or a job opened from here is found by its dialog, and Escape then
  // leaves this window under it alone.
  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !isTopmost()) return
      const panel = panelRef.current
      const windowOnTop = Array.from(document.querySelectorAll('[role="dialog"]')).some((d) => d !== panel && !panel?.contains(d))
      if (!windowOnTop) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, isTopmost])

  const bidLabel = useCallback((b: MemberBid) => formatBidLedgerNumberLabel(resolveBidLedgerPrefix(b.service_type_id, prefixes), b.bid_number), [prefixes])
  const jobLabel = useCallback((j: MemberJob) => formatJobLedgerNumberLabel(resolveJobLedgerPrefix(j.service_type_id, prefixes), j.hcp_number, j.click_number), [prefixes])
  // A change order's amount is for whoever reads the site's money, as on the page.
  const seesSiteMoney = canSeeSiteCosts(role)
  const look = useMemo(() => (read.data ? buildDevelopmentLook(read.data, { door, bidLabel, jobLabel, money, shortDay, nowMs, todayYmd: todayYmdInAppTz(), seesSiteMoney, seesGcMoney: gcDeskSeat === 'money' }) : null), [read.data, door, bidLabel, jobLabel, nowMs, seesSiteMoney, gcDeskSeat])
  const moneyShown = door === 'office'
  // The job chips' hover cards, from the rows already read, as on the page: nothing is fetched on a hover.
  const jobCardFor = useMemo(
    () =>
      look && read.data
        ? jobHoverCardLookup(look.members.jobs, { names: read.data.names, teamMembers: read.data.teamMembers, crewRead: new Set(look.members.jobs.map((j) => j.id)), bids: look.members.bids, jobLabel, bidLabel, stageLabel: labelJobsLedgerStatusForDashboard, money, shortDay, moneyShown })
        : () => null,
    [look, read.data, jobLabel, bidLabel, moneyShown],
  )

  const openBid = useCallback((bidId: string) => bidPreview?.openBidPreview(bidId), [bidPreview])
  // The Job window reads jobs_ledger itself, so for the overview door a job's number says where the job opens instead.
  const openJob = useCallback(
    (jobId: string) => {
      if (door === 'office') {
        jobDetail?.openJobDetail({ jobId })
        return
      }
      const j = look?.members.jobs.find((x) => x.id === jobId)
      showToast(jobDoorClosedWords(j ? jobLabel(j) : 'The job'), 'info', 6000)
    },
    [door, jobDetail, look, jobLabel, showToast],
  )
  const openAbout = useCallback(
    (about: ChangeLine['about']) => {
      if (about.kind === 'bid' && about.id) openBid(about.id)
      else if (about.kind === 'job' && about.id) openJob(about.id)
    },
    [openBid, openJob],
  )

  const face = developmentWindowFace({ failed: !!read.failure, closed: read.closed, look })
  const name = look?.name ?? ask.name
  const pageHref = developmentPageHref(ask.id)
  const empty = developmentEmptyWords(name)
  const secrecyChip = developmentWindowSecrecyChip({ canRead: readsSecrecy, on: secrecyOn, face })

  return (
    <div
      role="presentation"
      data-testid="development-window-backdrop"
      onClick={(e) => e.target === e.currentTarget && onClose()}
      style={{ position: 'fixed', inset: 0, zIndex: DEVELOPMENT_WINDOW_Z, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'stretch', justifyContent: 'center', padding: phone ? 'var(--app-top-chrome, 0px) 0 0 0' : 'calc(1rem + var(--app-top-chrome, 0px)) 1rem 1rem' }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid="development-window"
        onClick={(e) => e.stopPropagation()}
        style={{ background: 'var(--bg-page)', color: 'var(--text-strong)', width: '100%', maxWidth: phone ? undefined : 1320, borderRadius: phone ? 0 : 12, display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden', boxShadow: '0 20px 40px -10px rgba(0,0,0,0.35)' }}
      >
        <header style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: phone ? '10px 12px' : '12px 18px', borderBottom: '1px solid var(--border)', background: 'var(--surface)' }}>
          {/* On a phone the name and the × share the first row and the page's press takes the second, a thumb tall. */}
          <h2 id={titleId} style={{ order: 1, margin: 0, fontSize: phone ? '1.1rem' : '1.3rem', color: 'var(--text-strong)', display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0, flex: '1 1 0' }}>
            <DevelopmentHouseIcon size={18} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
            <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{name}</span>
            {look?.archived ? <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '1px 8px', borderRadius: 9999, background: 'var(--bg-muted)', color: 'var(--text-muted)' }}>Archived</span> : null}
            {secrecyChip ? (
              <span data-testid="development-window-secrecy-chip" title={SITE_SECRECY_WORDS.windowChipTitle} style={{ fontSize: '0.72rem', fontWeight: 700, padding: '1px 8px', borderRadius: 9999, background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)', whiteSpace: 'nowrap', flexShrink: 0 }}>
                🔒 {SITE_SECRECY_WORDS.chip}
              </span>
            ) : null}
          </h2>
          {face === 'closed' ? null : (
            <Link
              to={pageHref}
              onClick={onClose}
              data-testid="development-window-page"
              title="Everything on the site: the money, the plans, the questions, the photos and the trips"
              style={{ order: phone ? 3 : 2, flex: phone ? '1 1 100%' : undefined, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: phone ? 44 : 36, padding: '0 0.9rem', borderRadius: 8, background: '#2563eb', color: '#fff', fontWeight: 700, fontSize: '0.875rem', textDecoration: 'none', whiteSpace: 'nowrap' }}
            >
              {DEVELOPMENT_PAGE_PRESS} ›
            </Link>
          )}
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            title="Close (Esc)"
            data-testid="development-window-close"
            style={{ order: phone ? 2 : 3, width: phone ? 44 : 36, height: phone ? 44 : 36, borderRadius: 8, borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--border)', background: 'var(--surface)', color: 'var(--text-muted)', fontFamily: 'inherit', fontSize: '1.2rem', lineHeight: 1, cursor: 'pointer', flexShrink: 0 }}
          >
            ×
          </button>
        </header>

        <div style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', padding: phone ? '10px 12px 18px' : '12px 18px 20px' }} data-testid="development-window-body">
          {face === 'reading' ? <p style={{ margin: 0, padding: '1rem 0', color: 'var(--text-muted)' }}>{DEVELOPMENT_WINDOW_READING_WORDS}</p> : null}
          {face === 'closed' ? (
            <p role="status" data-testid="development-window-closed" style={{ margin: 0, padding: '2rem 0', textAlign: 'center', color: 'var(--text-muted)' }}>
              {developmentClosedWords(name)}
            </p>
          ) : null}
          {face === 'failed' && read.failure ? <OfflineRetryPanel failure={read.failure} onRetry={() => void load()} idempotent surface="development-window" /> : null}
          {face === 'empty' ? <EmptyState main={empty.main} next={{ label: DEVELOPMENT_PAGE_PRESS, to: pageHref }} tail={empty.tail} /> : null}
          {face === 'look' && look && read.data ? (
            <JobCardsProvider cardFor={jobCardFor}>
              {/* The head: who, where, the people, as the page's head reads them. */}
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center', padding: '0 0 6px', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                {look.who ? <strong style={{ color: 'var(--text-strong)', fontWeight: 600 }}>{look.who.name}</strong> : <span style={{ color: 'var(--text-faint)' }}>none on its jobs or bids yet</span>}
                {look.address ? (
                  <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(look.address)}`} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--text-link)', textDecoration: 'none' }}>
                    📍 {look.address} · Map
                  </a>
                ) : null}
                {look.city ? <span>{look.city}</span> : null}
                <span style={{ color: 'var(--text-faint)', fontSize: '0.78rem' }}>Development since {shortDay(look.createdAt)}</span>
              </div>
              <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', padding: '2px 0 10px', borderBottom: '1px solid var(--border)', fontSize: '0.82rem' }}>
                <span>
                  <span style={capStyle}>GC contact</span>{' '}
                  {look.people.gcContact ? (
                    <>
                      <strong style={{ color: 'var(--text-strong)' }}>{look.people.gcContact.name}</strong>
                      {look.people.gcContact.phone ? (
                        <>
                          {' · '}
                          <a href={telHrefFor(look.people.gcContact.phone)} style={{ color: 'var(--text-link)', textDecoration: 'none' }}>
                            {look.people.gcContact.phone}
                          </a>
                        </>
                      ) : null}
                    </>
                  ) : (
                    <span style={{ color: 'var(--text-faint)' }}>none yet</span>
                  )}
                </span>
                <span>
                  <span style={capStyle}>Estimating</span> {look.people.estimating.length ? <strong style={{ color: 'var(--text-strong)' }}>{look.people.estimating.join(', ')}</strong> : <span style={{ color: 'var(--text-faint)' }}>none yet</span>}
                </span>
                <span>
                  <span style={capStyle}>On site</span>{' '}
                  {look.people.onSite ? (
                    <>
                      {onSiteNames(look.people.onSite) ? <strong style={{ color: 'var(--text-strong)' }}>{onSiteNames(look.people.onSite)}</strong> : <span data-testid="on-site-nobody" style={{ color: 'var(--text-faint)' }}>{NOBODY_ON_SITE_WORDS}</span>}
                      <span style={{ color: 'var(--text-muted)' }}> on {look.people.onSite.jobWords}</span>
                      {look.people.onSite.since ? <span style={{ color: 'var(--text-muted)' }}> · last work {shortDay(look.people.onSite.since)}</span> : null}
                    </>
                  ) : (
                    <span style={{ color: 'var(--text-faint)' }}>no job working</span>
                  )}
                </span>
              </div>

              {/* The counts, the page's tiles with no card under them: a card's rows ask and put in, which the page does. */}
              <DevelopmentCounts tiles={look.tiles} cards={null} phone={phone} />

              <div style={{ display: 'grid', gap: 14 }}>
                <Card title="Jobs & bids" meta="each bid with the job it became">
                  <DevelopmentPieces rows={look.pieces} shadowBidIds={look.shadowBidIds} bidLabel={bidLabel} jobLabel={jobLabel} names={read.data.names} teamMembers={read.data.teamMembers} openBid={openBid} openJob={openJob} notInIt={NOTHING_NOT_IN_IT} developmentName={look.name} moneyShown={moneyShown} changeOrderTags={look.changeOrderTags} />
                </Card>
                {/* The site's change orders, as the page lists them (punch list #491). No row carries a press here: the window reads, and a row's name opens the change order. */}
                {look.changeOrders.counts.total > 0 || look.gcDeskChangeOrders.lines.length > 0 ? (
                  <Card title="Change orders" meta={changeOrdersCardMeta(look.changeOrders.counts, look.gcDeskChangeOrders.lines.length)}>
                    <div style={{ margin: '-10px -14px' }} data-testid="development-window-change-orders">
                      <SiteChangeOrdersList
                        site={look.changeOrders}
                        onRetryBilling={load}
                        showMoney={seesSiteMoney}
                        onPress={() => {}}
                        onOpen={(line) => {
                          if (!line.row) return
                          onClose()
                          navigate(`/estimates/${line.row.estimate_number}`)
                        }}
                        gcDesk={look.gcDeskChangeOrders}
                        onOpenGcDesk={(href) => {
                          onClose()
                          navigate(href)
                        }}
                      />
                    </div>
                  </Card>
                ) : look.changeOrdersError ? (
                  <p role="status" style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    The change orders on this site did not come: {look.changeOrdersError} Every other look is here.
                  </p>
                ) : null}
                <Card title="History" meta={developmentHistoryMeta(look.lines.length)}>
                  {look.mailError ? (
                    <p role="status" style={{ margin: '0 0 10px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      The mail tied to this site’s jobs and bids did not come: {look.mailError} Every other line is here.
                    </p>
                  ) : null}
                  <DevelopmentFeed lines={look.lines} sinceIndex={null} lastLooked={null} openAbout={openAbout} olderOpen onToggleOlder={() => {}} />
                  <p style={{ margin: '10px 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    {DEVELOPMENT_HISTORY_REST_WORDS}{' '}
                    <Link to={pageHref} onClick={onClose} style={{ color: 'var(--text-link)', textDecoration: 'none', fontWeight: 600 }}>
                      {DEVELOPMENT_PAGE_PRESS} ›
                    </Link>
                  </p>
                </Card>
              </div>
            </JobCardsProvider>
          ) : null}
        </div>
      </div>
    </div>
  )
}
