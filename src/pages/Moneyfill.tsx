import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { QuickfillNoncardAttributionSection } from '../components/quickfill/QuickfillNoncardAttributionSection'
import { useAuth } from '../hooks/useAuth'
import { useQuickfillNoncardAttribution } from '../hooks/useQuickfillNoncardAttribution'
import { MoneyfillCardChargesSection } from '../components/moneyfill/MoneyfillCardChargesSection'
import {
  MoneyfillPendingApprovalSection,
  MoneyfillUnassignedTimeSection,
} from '../components/moneyfill/MoneyfillTimeQueuesSections'
import {
  MoneyfillDepositsSection,
  MoneyfillJobFlagsSections,
  MoneyfillSupplyInvoicesSection,
} from '../components/moneyfill/MoneyfillMoneyQueuesSections'
import { addDaysYmd } from '../lib/emailSchedule/emailScheduleWeek'
import { canOpenMoneyfill } from '../lib/quickfill/closeWeekChip'
import { weeklyMoneyReportHref } from '../lib/weeklyMoneyReportLink'
import { weekLabel } from '../lib/jobs/stagesWeeklyMovement'
import {
  fetchWeekCloseCounts,
  noncardScopeNote,
  noncardWeekQueueCount,
  previousCompleteWeekMonday,
  summarizeWeekClose,
  type MoneyfillQueueCount,
} from '../lib/moneyfillWeekClose'
import { closeWeekStillRunning, MONEYFILL_WEEK_PARAM, parseCloseWeekParam } from '../lib/closeWeekAnchor'
import { WEEK_CLOSE_OPENED_CONTROL, weekCloseOpenedTarget } from '../lib/quickfill/closeWeekChip'
import { recordNavClick } from '../lib/navClickTelemetry'
import { MONEYFILL_WEEK_ARROW } from '../lib/moneyfillWeekArrows'
import {
  NONCARD_QUEUE_WINDOW_DAYS,
  noncardQueueTotalOutflow,
  splitNoncardQueueRowsByWindow,
} from '../lib/banking/noncardAttributionQueue'

/**
 * Moneyfill — the controller/dev counterpart to Quickfill: financial queues
 * worked to zero, organized as a WEEKLY CLOSE (v2.1444, WEEKLY_MONEY_PLAN.md
 * Phase 3a). The close-week header shows how many queues are at zero for the
 * chosen Mon–Sun Central week (defaults to the previous complete week — the
 * week you close Monday morning — `closeWeekAnchor.ts`; `?week=<ymd>` pins
 * the picker, which is how Quickfill's close-week chips land here); each queue
 * card below is week-scoped where that makes sense and links to the existing
 * fix surface. The same counts feed the Weekly Money Movement report's
 * confidence footer via `moneyfillWeekClose.ts` — one implementation, two
 * surfaces — and since Tier-2 #18 the report opens on this same default week.
 *
 * Page visibility is role-gated (dev + controller); queue bodies stay
 * capability-probed (e.g. bank transfers needs the banking_attributors grant).
 */
export default function Moneyfill() {
  const { role, user: authUser } = useAuth()
  const noncard = useQuickfillNoncardAttribution()
  const [searchParams] = useSearchParams()
  const [weekMonday, setWeekMonday] = useState(
    () => parseCloseWeekParam(searchParams.get(MONEYFILL_WEEK_PARAM)) ?? previousCompleteWeekMonday(),
  )
  const [counts, setCounts] = useState<MoneyfillQueueCount[] | null>(null)

  useEffect(() => {
    let cancelled = false
    setCounts(null)
    void fetchWeekCloseCounts(weekMonday, authUser?.id).then(
      (c) => {
        if (!cancelled) setCounts(c)
      },
      () => {
        if (!cancelled) setCounts([])
      },
    )
    return () => {
      cancelled = true
    }
  }, [weekMonday, authUser?.id])

  const summary = useMemo(() => (counts ? summarizeWeekClose(counts) : null), [counts])

  // Bank transfers is the one section whose LIST is 90-day scoped while its chip
  // is week scoped (Tier-2 #18): say so on the surface, with both numbers.
  const noncardScope = useMemo(() => {
    if (!noncard.eligible) return null
    const { recent } = splitNoncardQueueRowsByWindow(noncard.rows, Date.now())
    return noncardScopeNote(
      noncardWeekQueueCount(noncard.rows, weekMonday, true),
      NONCARD_QUEUE_WINDOW_DAYS,
      recent.length,
      noncardQueueTotalOutflow(recent),
      weekLabel(weekMonday),
    )
  }, [noncard.eligible, noncard.rows, weekMonday])

  // Punch list #188 row 68 (v2.6763): the owner reads every other money page, so Moneyfill opens to him with a dev and the controller.
  if (role != null && !canOpenMoneyfill(role)) {
    return <Navigate to="/dashboard" replace />
  }
  if (role == null) return null

  const navBtnStyle: React.CSSProperties = {
    padding: '0.15rem 0.6rem',
    border: '1px solid var(--border-strong)',
    borderRadius: 4,
    background: 'var(--surface)',
    cursor: 'pointer',
    color: 'var(--text-700)',
    fontSize: '0.8125rem',
  }
  // The two week arrows grow to a fingertip on a phone (finding 961).
  const weekArrowStyle: React.CSSProperties = { ...navBtnStyle, ...MONEYFILL_WEEK_ARROW }

  return (
    <div style={{ padding: '1.5rem', maxWidth: 1200, margin: '0 auto', width: '100%', minWidth: 0, boxSizing: 'border-box' }}>
      <h1 style={{ fontSize: '1.5rem', fontWeight: 600, marginBottom: '1.5rem', textAlign: 'center' }}>Moneyfill</h1>

      <section
        aria-label="Weekly close"
        style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, padding: '0.9rem 1.25rem', marginBottom: '1rem' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <h2 style={{ fontSize: '1.0625rem', fontWeight: 600, margin: 0 }}>
            Close out: Week of {weekLabel(weekMonday)}
            {closeWeekStillRunning(weekMonday) ? (
              <span style={{ marginLeft: 8, fontSize: '0.75rem', fontWeight: 500, color: 'var(--text-amber-700)' }} title="This week hasn't ended yet — its close can't be final.">
                still running
              </span>
            ) : null}
          </h2>
          <button type="button" aria-label="Previous week" style={weekArrowStyle} onClick={() => setWeekMonday((m) => addDaysYmd(m, -7))}>
            ‹
          </button>
          <button type="button" aria-label="Next week" style={weekArrowStyle} onClick={() => setWeekMonday((m) => addDaysYmd(m, 7))}>
            ›
          </button>
          <span style={{ marginLeft: 'auto', fontSize: '0.8125rem', color: 'var(--text-muted)' }} role="status">
            {summary ? (
              <>
                <b style={{ color: 'var(--text-700)' }}>
                  {summary.queuesAtZero} of {summary.totalQueues}
                </b>{' '}
                queue{summary.totalQueues === 1 ? '' : 's'} at zero
                {summary.unattributedDollars > 0 ? (
                  <>
                    {' '}·{' '}
                    <b style={{ color: 'var(--text-red-700)' }}>
                      ${summary.unattributedDollars.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                    </b>{' '}
                    still unattributed
                  </>
                ) : null}
                {summary.partial ? ' · some queues unavailable' : ''}
              </>
            ) : (
              'Checking queues…'
            )}
          </span>
        </div>
        {summary && summary.totalQueues > 0 ? (
          <div style={{ height: 6, borderRadius: 3, background: 'var(--bg-subtle)', marginTop: '0.6rem', overflow: 'hidden' }}>
            <div
              style={{
                height: '100%',
                width: `${Math.round((summary.queuesAtZero / summary.totalQueues) * 100)}%`,
                background: '#15803d',
                transition: 'width 200ms',
              }}
            />
          </div>
        ) : null}
        {counts && counts.length > 0 ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.7rem' }}>
            {counts.map((c) => (
              <button
                type="button"
                key={c.key}
                disabled={!c.count}
                aria-controls={'close-' + c.key}
                onClick={() => {
                  const panel = document.getElementById('close-' + c.key)
                  panel?.scrollIntoView({ block: 'center' })
                  panel?.focus({ preventScroll: true })
                }}
                title={`${c.label} — week of ${weekLabel(weekMonday)} only`}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  border: '1px solid var(--border-strong)',
                  borderRadius: 999,
                  padding: '0.15rem 0.6rem',
                  color: c.count ? 'var(--text-link)' : 'var(--text-muted)',
                  cursor: c.count ? 'pointer' : 'default',
                  minHeight: 36,
                  fontFamily: 'inherit',
                  background: 'var(--surface)',
                }}
              >
                {c.label}
                <b style={{ color: c.count == null ? 'var(--text-faint)' : c.count === 0 ? 'var(--text-green-700)' : 'var(--text-red-700)', fontVariantNumeric: 'tabular-nums' }}>
                  {c.count == null
                    ? '—'
                    : c.dollars != null && c.dollars > 0
                      ? `$${Math.abs(c.dollars).toLocaleString('en-US', { maximumFractionDigits: 0 })}`
                      : c.count}
                </b>
                {c.count ? <span aria-hidden="true">↓</span> : null}
              </button>
            ))}
          </div>
        ) : null}
        <p style={{ margin: '0.6rem 0 0', fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <span>The Weekly Money Movement report is only as true as these queues are empty — same counts, same week.</span>
          {/* The forward door (Tier-2 #17, J5-2): the report opens ON this close week, not on today's. */}
          <Link
            to={weeklyMoneyReportHref(weekMonday)}
            onClick={() => recordNavClick(authUser?.id, role, WEEK_CLOSE_OPENED_CONTROL, weekCloseOpenedTarget('moneyfill-report', weekMonday))}
            style={{
              ...navBtnStyle,
              display: 'inline-flex',
              alignItems: 'center',
              textDecoration: 'none',
              fontWeight: 600,
              color: 'var(--text-link)',
            }}
          >
            See the week's report →
          </Link>
        </p>
      </section>

      <MoneyfillCardChargesSection weekMonday={weekMonday} />

      <MoneyfillUnassignedTimeSection weekMonday={weekMonday} />

      <MoneyfillPendingApprovalSection weekMonday={weekMonday} />

      <MoneyfillDepositsSection weekMonday={weekMonday} authUserId={authUser?.id} />

      <MoneyfillSupplyInvoicesSection weekMonday={weekMonday} />

      <MoneyfillJobFlagsSections weekMonday={weekMonday} />

      <section
        id="close-bank-transfers" tabIndex={-1} aria-label="Bank transfers needing attribution"
        style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, padding: '1rem 1.25rem' }}
      >
        <h2 style={{ fontSize: '1.125rem', fontWeight: 600, margin: '0 0 0.75rem' }}>
          Bank transfers needing attribution
          <span style={{ marginLeft: 8, fontSize: '0.8125rem', fontWeight: 500, color: 'var(--text-muted)' }}>
            — last {NONCARD_QUEUE_WINDOW_DAYS} days, not just this week
          </span>
        </h2>
        {noncardScope ? (
          <p style={{ margin: '-0.25rem 0 0.75rem', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{noncardScope}</p>
        ) : null}
        {noncard.eligible ? (
          <QuickfillNoncardAttributionSection rows={noncard.rows} loading={noncard.loading} refetch={noncard.refetch} />
        ) : noncard.loading ? (
          <div style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>Loading…</div>
        ) : (
          <div style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
            This queue needs the banking-attribution grant. Ask a dev to add you to it, then reload.
          </div>
        )}
      </section>
    </div>
  )
}
