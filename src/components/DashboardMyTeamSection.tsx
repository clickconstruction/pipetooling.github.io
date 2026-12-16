import { Fragment, useCallback, useMemo, useState } from 'react'
import { PersonNameDoor } from './personDesk/PersonNameDoor'
import { Link } from 'react-router-dom'
import { EmptyState, type EmptyStateWords } from './EmptyState'
import { WAITING_ON_YOU_EMPTY } from '../lib/dashboard/dashboardEmptyWords'
import { approveClockSessions, heldFromApproveResult } from '../lib/approveClockSessions'
import { describeHeld, splitForApproveAll, typedStampsVersion } from '../lib/clock/typedHours'
import { useTypedStamps } from '../hooks/useTypedStamps'
import { TypedHoldNote, TypedHoursStamp } from './clock/TypedHoursStamp'
import { useToastContext } from '../contexts/ToastContext'
import {
  compareOnTheClockNewestFirst,
  formatHoursShort,
  formatTeamWeekLabel,
  isLongSession,
  pendingRollup,
  pendingSessionAge,
  personWeekSummaryLine,
  sortPendingSessionsOldestFirst,
} from '../lib/myTeamApprovals'
import { ageChipStyle } from '../lib/ageState'
import { supabase } from '../lib/supabase'
import { calendarYmdInAppTzFromIso, formatDenverTimeOnly } from '../utils/dateUtils'
import { formatErrorMessage, withSupabaseRetry } from '../utils/errorHandling'
import type { DashboardMyTeamSectionState } from '../hooks/useDashboardMyTeamSectionState'
import {
  AssignSessionJobPopover,
  ClockSessionLocationCell,
  ClockSessionsTable,
  formatClockActivityWorkDayLabel,
  formatClockSessionJobOrBidLabel,
  renderDurationDurationFirst,
  sessionDecimalHours,
} from './clock-sessions'
import type { ClockSessionRow } from '../types/clockSessions'
import DashboardMyTeamPendingBanner from './DashboardMyTeamPendingBanner'
import { PressPlaceLine } from './clock/PressPlaceLine'
import { usePressLines } from '../hooks/usePressLines'
import { useLedgerPrefixMap } from '../contexts/LedgerDisplayPrefixContext'
import { useConfirmDialog } from '../contexts/ConfirmDialogContext'
import { rejectSessionConfirm } from '../lib/clock/clockSessionConfirm'

const teamHoursThStyle = {
  padding: '0.35rem 0.5rem',
  textAlign: 'left' as const,
  borderBottom: '1px solid var(--border)',
}
const teamHoursTdStyle = { padding: '0.35rem 0.5rem' }
const teamHoursTdNum = { ...teamHoursTdStyle, textAlign: 'right' as const }

const peopleYouLeadMutedColor = { color: 'var(--text-muted)' as const }

const JOB_LABEL_DISPLAY_MAX = 35

/** Nobody clocked in is a fact, not a gap (punch list #184, sweep C): the ledger sits right under it. */
const ON_THE_CLOCK_EMPTY: EmptyStateWords = { main: 'Nobody is on the clock right now.' }

function truncateJobLabel(full: string): string {
  if (full.length <= JOB_LABEL_DISPLAY_MAX) return full
  return `${full.slice(0, JOB_LABEL_DISPLAY_MAX)}…`
}

function personDisplayName(s: ClockSessionRow): string {
  return s.users?.name?.trim() ?? 'Unknown'
}

type Props = {
  myTeam: DashboardMyTeamSectionState
  showPendingBannerAtTop?: boolean
  onGoToPendingSessions?: () => void
  /** v2.3616 Supervision: only approvers (dev, pay-approved masters, the office) see the approval banner, chip and controls. */
  canApprove?: boolean
}

export default function DashboardMyTeamSection({
  myTeam,
  showPendingBannerAtTop = false,
  onGoToPendingSessions,
  canApprove = true,
}: Props) {
  const {
    authUserId,
    memberUserIds,
    fullDetailMemberIds,
    teamMemberRoster,
    hoursSummaryByUserId,
    loadingHours,
    clockActivityExpanded,
    setClockActivityExpanded,
    clockActivitySimpleView,
    setClockActivitySimpleView,
    clockActivityListMode,
    setClockActivityListMode,
    clockActivityVisibleUserIds,
    toggleLedgerPersonVisible,
    ledgerSessions,
    loadingLedger,
    loadingMeta,
    pendingSessions,
    pendingApprovalCount,
    loadingSessions,
    error,
    setError,
    myTeamExpanded,
    setMyTeamExpanded,
    dateStart,
    dateEnd,
    setDateRange,
    shiftWeek,
    loadPending,
    orderedLedgerSessions,
    ledgerPeopleForFilter,
    simpleLedgerGroups,
  } = myTeam
  const prefixMap = useLedgerPrefixMap()
  const confirmDialog = useConfirmDialog()
  const { showToast } = useToastContext()
  // Empty words (punch list #184, sweep C): a range with nothing clocked offers the week before; a people filter hiding every row offers everyone.
  const showEveryone = useCallback(() => {
    for (const p of ledgerPeopleForFilter) if (!clockActivityVisibleUserIds.has(p.userId)) toggleLedgerPersonVisible(p.userId)
  }, [ledgerPeopleForFilter, clockActivityVisibleUserIds, toggleLedgerPersonVisible])
  const ledgerEmpty: EmptyStateWords =
    ledgerSessions.length === 0
      ? { main: 'Nothing clocked in this date range.', next: { label: 'Last week', onPress: () => shiftWeek(-1) }, tail: 'shows the week before.' }
      : { main: 'Nothing clocked by the people you picked.', next: { label: 'Show everyone', onPress: showEveryone } }

  /** v2.2076: the exact Start/End inputs hide behind the week-pager label. */
  const [datePickersOpen, setDatePickersOpen] = useState(false)
  const todayYmd = calendarYmdInAppTzFromIso(new Date().toISOString())

  const refreshPendingAfterAction = useCallback(async () => {
    const y = window.scrollY
    await loadPending({ silent: true })
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.scrollTo(0, y)
      })
    })
  }, [loadPending])

  const fullDetailUserIdSet = useMemo(() => new Set(fullDetailMemberIds), [fullDetailMemberIds])

  const rosterFullDetail = useMemo(
    () => teamMemberRoster.filter((m) => m.dashboard_visibility !== 'strip_only'),
    [teamMemberRoster],
  )

  // The live strip keeps its own order, newest first; the pending card is a waiting list,
  // oldest work date first with an age chip (punch list #184 sweep B).
  const activeClockSessions = useMemo(
    () =>
      pendingSessions
        .filter((s) => s.clocked_out_at == null && fullDetailUserIdSet.has(s.user_id))
        .sort(compareOnTheClockNewestFirst),
    [pendingSessions, fullDetailUserIdSet],
  )
  const pendingApprovalClockSessions = useMemo(
    () =>
      sortPendingSessionsOldestFirst(
        pendingSessions.filter((s) => s.clocked_out_at != null && fullDetailUserIdSet.has(s.user_id)),
      ),
    [pendingSessions, fullDetailUserIdSet],
  )
  // Where each clock in was pressed against its job (punch list #504): one read for the three lists here, drawn
  // under the pins, and only for a viewer who approves hours (the owner's call 7). Never on the viewer's own rows.
  const pressSessions = useMemo(() => {
    const byId = new Map<string, ClockSessionRow>()
    for (const s of pendingSessions) byId.set(s.id, s)
    for (const s of orderedLedgerSessions) byId.set(s.id, s)
    return [...byId.values()]
  }, [pendingSessions, orderedLedgerSessions])
  const pressLineOf = usePressLines(pressSessions, authUserId, canApprove && myTeamExpanded)
  const renderPressPlace = useCallback(
    (s: ClockSessionRow) => {
      const view = pressLineOf(s.id)
      return view ? <PressPlaceLine line={view.line} phone={view.phone} personName={s.users?.name} /> : null
    },
    [pressLineOf],
  )

  // Typed hours (v2.4247): each row's stamp, and the part of the list one press may approve.
  const pendingApprovalIds = useMemo(() => pendingApprovalClockSessions.map((s) => s.id), [pendingApprovalClockSessions])
  const pendingApprovalVersion = useMemo(() => typedStampsVersion(pendingApprovalClockSessions), [pendingApprovalClockSessions])
  const { stamps: typedStamps, reload: reloadTypedStamps } = useTypedStamps(pendingApprovalIds, pendingApprovalVersion)
  const approveAll = useMemo(() => splitForApproveAll(pendingApprovalIds, typedStamps), [pendingApprovalIds, typedStamps])
  const approveAllRollup = useMemo(() => {
    const take = new Set(approveAll.punchIds)
    return pendingRollup(pendingApprovalClockSessions.filter((s) => take.has(s.id)).map(sessionDecimalHours))
  }, [approveAll, pendingApprovalClockSessions])
  const approveAllSetAside = approveAll.typedIds.length + approveAll.heldIds.length > 0
  const approveAllLabel = `all ${approveAll.punchIds.length}${approveAllSetAside ? ' punches' : ''}`
  /** After an approve: say what it left for someone else, and re-read the stamps. */
  const sayHeld = useCallback(
    (data: Parameters<typeof heldFromApproveResult>[0]) => {
      const { heldOwn, heldTyped } = heldFromApproveResult(data)
      const held = describeHeld(heldOwn, heldTyped)
      if (held) showToast(held, 'warning')
      reloadTypedStamps()
    },
    [showToast, reloadTypedStamps],
  )

  if (!authUserId || loadingMeta) {
    return null
  }
  if (memberUserIds.length === 0) {
    return null
  }
  if (fullDetailMemberIds.length === 0) {
    return null
  }

  return (
    <section style={{ marginTop: '2rem', marginBottom: '2rem' }}>
      {showPendingBannerAtTop && canApprove && (
        <div style={{ marginBottom: '1rem' }}>
          <DashboardMyTeamPendingBanner
            pendingApprovalCount={pendingApprovalCount}
            loadingSessions={loadingSessions}
            onGoToPendingSessions={onGoToPendingSessions}
          />
        </div>
      )}
      <button
        type="button"
        onClick={() => setMyTeamExpanded((open) => !open)}
        aria-expanded={myTeamExpanded}
        aria-controls="dashboard-my-team-content"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          flexWrap: 'wrap',
          width: '100%',
          textAlign: 'left',
          fontSize: '1.125rem',
          fontWeight: 600,
          margin: 0,
          marginBottom: myTeamExpanded ? '0.75rem' : 0,
          padding: 0,
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          color: 'inherit',
        }}
      >
        <span aria-hidden>{myTeamExpanded ? '▼' : '▶'}</span>
        <span>My Team</span>
        {/* v2.2076: the approval count rides the header in BOTH states — it is
            the section's reason to exist, amber while sessions wait. */}
        {canApprove && !loadingSessions && pendingApprovalCount > 0 ? (
          <span
            style={{
              fontSize: '0.75rem',
              fontWeight: 700,
              color: 'var(--text-amber-800)',
              background: 'var(--bg-amber-100)',
              border: '1px solid var(--bg-amber-200)',
              borderRadius: 999,
              padding: '0.15rem 0.6rem',
              whiteSpace: 'nowrap',
            }}
          >
            {pendingApprovalCount} to approve
          </span>
        ) : !myTeamExpanded ? (
          <span style={{ fontWeight: 500, color: 'var(--text-muted)', fontSize: '0.875rem' }}>
            {loadingSessions ? ' — …' : ' — nothing pending'}
          </span>
        ) : null}
      </button>
      {myTeamExpanded && (
        <div id="dashboard-my-team-content">
          {error && <p style={{ color: 'var(--text-red-700)', marginBottom: '1rem', fontSize: '0.875rem' }}>{error}</p>}
          {/* v2.2076 week pager (mockup A): one row — ‹ label ›. Tapping the
              label reveals the exact Start/End pickers for odd ranges. */}
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.75rem' }}>
            <button
              type="button"
              onClick={() => shiftWeek(-1)}
              aria-label="Last week"
              style={{ width: 42, height: 38, borderRadius: 10, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-700)', fontSize: '1.05rem', cursor: 'pointer', flexShrink: 0 }}
            >
              ‹
            </button>
            <button
              type="button"
              onClick={() => setDatePickersOpen((o) => !o)}
              aria-expanded={datePickersOpen}
              title="Tap to pick exact dates"
              style={{ flex: 1, minWidth: 0, textAlign: 'center', fontSize: '0.9375rem', fontWeight: 600, color: 'var(--text-strong)', border: '1px solid var(--border)', borderRadius: 10, padding: '0.5rem 0', background: 'var(--surface)', cursor: 'pointer' }}
            >
              {formatTeamWeekLabel(dateStart, dateEnd, todayYmd)}
            </button>
            <button
              type="button"
              onClick={() => shiftWeek(1)}
              aria-label="Next week"
              style={{ width: 42, height: 38, borderRadius: 10, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-700)', fontSize: '1.05rem', cursor: 'pointer', flexShrink: 0 }}
            >
              ›
            </button>
          </div>
          {datePickersOpen && (
            <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
              <label>
                <span style={{ marginRight: '0.5rem', fontSize: '0.875rem' }}>Start</span>
                <input
                  type="date"
                  value={dateStart}
                  onChange={(e) => setDateRange((r) => ({ ...r, start: e.target.value }))}
                  style={{ padding: '0.35rem', border: '1px solid var(--border-strong)', borderRadius: 4 }}
                />
              </label>
              <label>
                <span style={{ marginRight: '0.5rem', fontSize: '0.875rem' }}>End</span>
                <input
                  type="date"
                  value={dateEnd}
                  onChange={(e) => setDateRange((r) => ({ ...r, end: e.target.value }))}
                  style={{ padding: '0.35rem', border: '1px solid var(--border-strong)', borderRadius: 4 }}
                />
              </label>
            </div>
          )}
          {/* v2.2076 (mockup A): the 7-column roster table clipped off-screen on
              phones (the Notify toggle never rendered). Each person is now one
              card — name, a sentence for the week, and a bell for clock in/out
              notifications. */}
          {rosterFullDetail.length > 0 && (
            <div style={{ marginBottom: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {loadingHours ? (
                <p style={{ ...peopleYouLeadMutedColor, fontSize: '0.875rem', margin: 0 }}>Loading…</p>
              ) : (
                rosterFullDetail.map((m) => {
                  const h = hoursSummaryByUserId[m.userId] ?? {
                    active: 0,
                    pending: 0,
                    approved: 0,
                    manual: 0,
                    total: 0,
                  }
                  return (
                    <div
                      key={m.assignmentId}
                      style={{
                        border: '1px solid var(--border)',
                        borderRadius: 12,
                        padding: '0.7rem 0.75rem',
                        background: 'var(--surface)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.6rem',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-strong)' }}>{m.displayName}</div>
                        <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginTop: 2 }}>
                          {personWeekSummaryLine(h)}
                        </div>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          )}
          {loadingSessions ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '1rem' }}>Loading…</p>
          ) : (
            <div id="dashboard-my-team-pending" hidden={!canApprove}>
              {/* v2.2076 (mockup A): approvals lead the section. Approve all rides
                  the existing batch RPC; each card states the hours it attests and
                  flags days past 12h so a 14.5h shift takes a conscious look. */}
              {(() => {
                const rollup = pendingRollup(pendingApprovalClockSessions.map(sessionDecimalHours))
                return (
                  <div
                    id="dashboard-my-team-pending-sessions"
                    style={{ border: '1px solid var(--border)', borderRadius: 12, background: 'var(--surface)', padding: '0.75rem', marginBottom: '1rem' }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.5rem' }}>
                      <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-strong)' }}>
                        Pending approval ({rollup.count})
                      </div>
                      {rollup.count > 0 && (
                        <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{formatHoursShort(rollup.totalHours)} total</span>
                      )}
                    </div>
                    {rollup.count === 0 ? (
                      <EmptyState compact {...WAITING_ON_YOU_EMPTY} />
                    ) : (
                      <>
                        {/* Typed hours (v2.4247): Approve all takes the punches; a typed row is opened one at a time. */}
                        {approveAll.punchIds.length > 1 && (
                          <button
                            type="button"
                            onClick={async () => {
                              if (
                                !(await confirmDialog({
                                  message: `Approve ${approveAllLabel}${approveAllSetAside ? '' : ' sessions'} — ${formatHoursShort(approveAllRollup.totalHours)} total?`,
                                  confirmLabel: 'Approve all',
                                }))
                              )
                                return
                              const { data, error: rpcErr } = await approveClockSessions(approveAll.punchIds)
                              if (rpcErr) {
                                setError(rpcErr.message)
                                return
                              }
                              const firstErr = (data ?? []).find((r) => r.error_message)?.error_message
                              if (firstErr) {
                                setError(firstErr)
                                return
                              }
                              sayHeld(data)
                              await refreshPendingAfterAction()
                            }}
                            style={{
                              width: '100%',
                              minHeight: 44,
                              marginTop: '0.6rem',
                              border: 'none',
                              borderRadius: 8,
                              background: '#15803d',
                              color: '#fff',
                              fontSize: '0.9375rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            Approve {approveAllLabel} · {formatHoursShort(approveAllRollup.totalHours)}
                          </button>
                        )}
                        {approveAll.typedIds.length > 0 || approveAll.heldIds.length > 0 ? (
                          <p data-testid="my-team-set-aside" style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', margin: '0.5rem 0 0' }}>
                            {[
                              approveAll.typedIds.length > 0
                                ? `${approveAll.typedIds.length} typed by hand — approve ${approveAll.typedIds.length === 1 ? 'it' : 'each one'} below`
                                : null,
                              approveAll.heldIds.length > 0 ? `${approveAll.heldIds.length} waiting on someone else` : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        ) : null}
                        {pendingApprovalClockSessions.map((s) => {
                          const hrs = sessionDecimalHours(s)
                          const long = isLongSession(hrs)
                          const inDate = new Date(s.clocked_in_at)
                          const outDate = s.clocked_out_at ? new Date(s.clocked_out_at) : null
                          const times = `${formatDenverTimeOnly(inDate.getTime())} – ${
                            outDate ? formatDenverTimeOnly(outDate.getTime()) : '—'
                          }`
                          const dayLabel = new Date(`${s.work_date}T12:00:00`)
                            .toLocaleDateString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric' })
                            .replace(',', '')
                          const jobLabel = formatClockSessionJobOrBidLabel(s, prefixMap)
                          const typedStamp = typedStamps.get(s.id)
                          const age = pendingSessionAge(s.work_date, todayYmd)
                          return (
                            <div key={s.id} style={{ borderTop: '1px solid var(--border)', marginTop: '0.75rem', paddingTop: '0.75rem' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.5rem', flexWrap: 'wrap' }}>
                                <span style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-strong)' }}>
                                  {rosterFullDetail.length > 1 ? `${personDisplayName(s)} · ` : ''}
                                  {dayLabel} · {formatHoursShort(hrs)}
                                  {age ? (
                                    <span
                                      data-pending-age={age.state}
                                      title={s.work_date}
                                      style={{ marginLeft: '0.45rem', fontSize: '0.72rem', fontWeight: 600, padding: '0.05rem 0.45rem', borderRadius: 7, whiteSpace: 'nowrap', verticalAlign: 'middle', ...ageChipStyle(age.state) }}
                                    >
                                      {age.label}
                                    </span>
                                  ) : null}
                                </span>
                                {long && (
                                  <span
                                    title="Longer than 12 hours — double-check before approving"
                                    style={{ fontSize: '0.8125rem', fontWeight: 700, color: 'var(--text-amber-800)' }}
                                  >
                                    ⚠ long day
                                  </span>
                                )}
                              </div>
                              <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginTop: 3, display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                                <span>{times}</span>
                                <ClockSessionLocationCell
                                  clockInLat={s.clock_in_lat}
                                  clockInLng={s.clock_in_lng}
                                  clockOutLat={s.clock_out_lat}
                                  clockOutLng={s.clock_out_lng}
                                  clockInLocationSource={s.clock_in_location_source}
                                  clockOutLocationSource={s.clock_out_location_source}
                                  variant="full"
                                />
                              </div>
                              {renderPressPlace(s) ? <div style={{ fontSize: '0.8125rem', marginTop: 4 }}>{renderPressPlace(s)}</div> : null}
                              <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginTop: 6, display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                {jobLabel ? (
                                  <span title={jobLabel} style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                                    {truncateJobLabel(jobLabel)}
                                  </span>
                                ) : (
                                  <span style={{ color: 'var(--text-faint)' }}>No job assigned</span>
                                )}
                                <AssignSessionJobPopover
                                  session={s}
                                  onSaved={() => void refreshPendingAfterAction()}
                                  onError={(msg) => setError(msg)}
                                  dispatchScheduleAssigneeUserId={s.user_id}
                                  dispatchScheduleWorkDateYmd={s.work_date}
                                />
                              </div>
                              {s.notes?.trim() ? (
                                <div style={{ fontSize: '0.8125rem', color: 'var(--text-faint)', fontStyle: 'italic', marginTop: 4, overflowWrap: 'anywhere' }}>
                                  "{s.notes.trim()}"
                                </div>
                              ) : null}
                              <TypedHoursStamp stamp={typedStamp} size="full" workDate={s.work_date} style={{ marginTop: 6 }} />
                              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.6rem', alignItems: 'center' }}>
                                {typedStamp?.hold ? (
                                  <TypedHoldNote hold={typedStamp.hold} style={{ flex: 1.4, borderRadius: 8, padding: '0.35rem 0.6rem', fontSize: '0.8125rem' }} />
                                ) : (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const { data, error: rpcErr } = await approveClockSessions([s.id])
                                    if (rpcErr) {
                                      setError(rpcErr.message)
                                      return
                                    }
                                    const row = data?.[0]
                                    if (row?.error_message) {
                                      setError(row.error_message)
                                      return
                                    }
                                    sayHeld(data)
                                    await refreshPendingAfterAction()
                                  }}
                                  style={{
                                    flex: 1.4,
                                    minHeight: 44,
                                    border: 'none',
                                    borderRadius: 8,
                                    background: '#15803d',
                                    color: '#fff',
                                    fontSize: '0.9375rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                  }}
                                >
                                  Approve {formatHoursShort(hrs)}
                                </button>
                                )}
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (!(await confirmDialog(rejectSessionConfirm(s)))) return
                                    try {
                                      await withSupabaseRetry(
                                        async () =>
                                          supabase
                                            .from('clock_sessions')
                                            .update({ rejected_at: new Date().toISOString(), rejected_by: authUserId ?? null })
                                            .eq('id', s.id),
                                        'reject clock session',
                                      )
                                      await refreshPendingAfterAction()
                                    } catch (e) {
                                      setError(formatErrorMessage(e))
                                    }
                                  }}
                                  style={{
                                    flex: 1,
                                    minHeight: 44,
                                    border: '1px solid #dc2626',
                                    borderRadius: 8,
                                    background: 'transparent',
                                    color: 'var(--text-red-600)',
                                    fontSize: '0.9375rem',
                                    cursor: 'pointer',
                                  }}
                                >
                                  Reject
                                </button>
                                <Link
                                  to="/people?tab=hours"
                                  style={{
                                    flex: 1,
                                    minHeight: 44,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    border: '1px solid var(--border-strong)',
                                    borderRadius: 8,
                                    background: 'var(--surface)',
                                    color: 'var(--text-link)',
                                    fontSize: '0.9375rem',
                                    textDecoration: 'none',
                                  }}
                                >
                                  Edit
                                </Link>
                              </div>
                            </div>
                          )
                        })}
                      </>
                    )}
                  </div>
                )
              })()}
              {activeClockSessions.length > 0 && (
                <div
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: 12,
                    overflow: 'hidden',
                    marginBottom: '1rem',
                  }}
                >
                  <div style={{ padding: '0.5rem 0.75rem', background: 'var(--bg-subtle)', fontWeight: 600, fontSize: '0.875rem' }}>
                    On the clock right now ({activeClockSessions.length})
                  </div>
                  <ClockSessionsTable
                    sessions={activeClockSessions}
                    showActionsColumn
                    locationVariant="full"
                    renderPressPlace={renderPressPlace}
                    empty={ON_THE_CLOCK_EMPTY}
                    renderNotesSecondary={(s) => {
                      const label = formatClockSessionJobOrBidLabel(s, prefixMap)
                      return label ? <span title={label}>{label}</span> : null
                    }}
                    renderJob={() => (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'nowrap', minWidth: 0 }} />
                    )}
                    renderActions={(s) => {
                      const personName = s.users?.name?.trim() ?? 'Unknown'
                      return (
                        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!(await confirmDialog({ message: `Force clock out ${personName}?`, confirmLabel: 'Force clock out' }))) return
                              const now = new Date().toISOString()
                              try {
                                await withSupabaseRetry(
                                  async () => supabase.from('clock_sessions').update({ clocked_out_at: now }).eq('id', s.id),
                                  'force clock out',
                                )
                                await refreshPendingAfterAction()
                              } catch (e) {
                                setError(formatErrorMessage(e))
                              }
                            }}
                            style={{
                              padding: '0.2rem 0.5rem',
                              fontSize: '0.8125rem',
                              border: '1px solid #dc2626',
                              borderRadius: 4,
                              background: 'var(--bg-red-tint)',
                              color: 'var(--text-red-600)',
                              cursor: 'pointer',
                            }}
                          >
                            Force clock out
                          </button>
                        </div>
                      )
                    }}
                  />
                </div>
              )}
              <div style={{ marginBottom: '1rem' }}>
                <button
                  type="button"
                  onClick={() => setClockActivityExpanded((o) => !o)}
                  aria-expanded={clockActivityExpanded}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: 0,
                    marginBottom: clockActivityExpanded ? '0.5rem' : 0,
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: '0.875rem',
                    fontWeight: 600,
                    color: 'var(--text-700)',
                  }}
                >
                  <span aria-hidden>{clockActivityExpanded ? '▼' : '▶'}</span>
                  All clock activity
                </button>
                {clockActivityExpanded && (
                  <>
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: '0.5rem',
                        marginBottom: '0.5rem',
                        justifyContent: 'space-between',
                      }}
                    >
                      <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', margin: 0, flex: '1 1 12rem' }}>
                        All clock sessions for people you lead in the date range above (same as pending week).
                      </p>
                      <div role="group" aria-label="Clock activity view" style={{ display: 'inline-flex', gap: '0.2rem' }}>
                        <button
                          type="button"
                          aria-pressed={!clockActivitySimpleView}
                          onClick={() => setClockActivitySimpleView(false)}
                          style={{
                            padding: '0.25rem 0.5rem',
                            fontSize: '0.8125rem',
                            border: '1px solid var(--border-strong)',
                            borderRadius: 4,
                            background: !clockActivitySimpleView ? 'var(--bg-200)' : 'var(--surface)',
                            cursor: 'pointer',
                            color: 'var(--text-700)',
                          }}
                        >
                          Detailed
                        </button>
                        <button
                          type="button"
                          aria-pressed={clockActivitySimpleView}
                          onClick={() => setClockActivitySimpleView(true)}
                          style={{
                            padding: '0.25rem 0.5rem',
                            fontSize: '0.8125rem',
                            border: '1px solid var(--border-strong)',
                            borderRadius: 4,
                            background: clockActivitySimpleView ? 'var(--bg-200)' : 'var(--surface)',
                            cursor: 'pointer',
                            color: 'var(--text-700)',
                          }}
                        >
                          Simple
                        </button>
                      </div>
                    </div>
                    {ledgerSessions.length > 0 && (
                      <div
                        style={{
                          marginBottom: '0.5rem',
                          display: 'flex',
                          flexWrap: 'wrap',
                          gap: '0.5rem',
                          alignItems: 'flex-start',
                        }}
                      >
                        <div role="group" aria-label="Clock activity order" style={{ display: 'inline-flex', gap: '0.2rem' }}>
                          <button
                            type="button"
                            aria-pressed={clockActivityListMode === 'chronological'}
                            onClick={() => setClockActivityListMode('chronological')}
                            style={{
                              padding: '0.25rem 0.5rem',
                              fontSize: '0.8125rem',
                              border: '1px solid var(--border-strong)',
                              borderRadius: 4,
                              background: clockActivityListMode === 'chronological' ? 'var(--bg-200)' : 'var(--surface)',
                              cursor: 'pointer',
                              color: 'var(--text-700)',
                            }}
                          >
                            Chronological
                          </button>
                          <button
                            type="button"
                            aria-pressed={clockActivityListMode === 'byPerson'}
                            onClick={() => setClockActivityListMode('byPerson')}
                            style={{
                              padding: '0.25rem 0.5rem',
                              fontSize: '0.8125rem',
                              border: '1px solid var(--border-strong)',
                              borderRadius: 4,
                              background: clockActivityListMode === 'byPerson' ? 'var(--bg-200)' : 'var(--surface)',
                              cursor: 'pointer',
                              color: 'var(--text-700)',
                            }}
                          >
                            By person
                          </button>
                        </div>
                        <div
                          style={{
                            fontSize: '0.8125rem',
                            display: 'flex',
                            flexDirection: 'row',
                            flexWrap: 'wrap',
                            alignItems: 'flex-start',
                            gap: '0.5rem',
                          }}
                        >
                          <div
                            id="clock-activity-filter-label"
                            style={{
                              color: 'var(--text-700)',
                              fontWeight: 500,
                              flexShrink: 0,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            Filter people
                          </div>
                          <div
                            role="group"
                            aria-labelledby="clock-activity-filter-label"
                            style={{
                              display: 'flex',
                              flexWrap: 'wrap',
                              gap: '0.4rem',
                              flex: '1 1 12rem',
                              minWidth: 0,
                              maxWidth: '42rem',
                            }}
                          >
                            {ledgerPeopleForFilter.map(({ userId, name }) => (
                              <label
                                key={userId}
                                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem', cursor: 'pointer' }}
                              >
                                <input
                                  type="checkbox"
                                  checked={clockActivityVisibleUserIds.has(userId)}
                                  onChange={() => toggleLedgerPersonVisible(userId)}
                                  disabled={
                                    clockActivityVisibleUserIds.has(userId) && clockActivityVisibleUserIds.size <= 1
                                  }
                                />
                                {name}
                              </label>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                    {loadingLedger ? (
                      <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>Loading…</p>
                    ) : clockActivitySimpleView ? (
                      <div style={{ border: '1px solid var(--border)', borderRadius: 4, overflow: 'hidden' }}>
                        <div style={{ overflowX: 'auto' }}>
                          <table
                            style={{
                              width: 'max-content',
                              maxWidth: '100%',
                              borderCollapse: 'collapse',
                              fontSize: '0.875rem',
                            }}
                          >
                            <thead style={{ background: 'var(--bg-muted)' }}>
                              <tr>
                                <th scope="col" style={teamHoursThStyle}>
                                  Person
                                </th>
                                <th scope="col" style={teamHoursThStyle}>
                                  Work day
                                </th>
                                <th scope="col" style={{ ...teamHoursThStyle, textAlign: 'right' }}>
                                  Hours
                                </th>
                                <th scope="col" style={teamHoursThStyle}>
                                  Notes
                                </th>
                                <th scope="col" style={teamHoursThStyle}>
                                  Job
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {orderedLedgerSessions.length === 0 ? (
                                <tr>
                                  <td colSpan={5} style={{ ...teamHoursTdStyle, padding: 0 }}>
                                    <EmptyState compact {...ledgerEmpty} />
                                  </td>
                                </tr>
                              ) : clockActivityListMode === 'byPerson' && simpleLedgerGroups ? (
                                simpleLedgerGroups.map((g) => (
                                  <Fragment key={g.userId}>
                                    <tr>
                                      <td
                                        colSpan={5}
                                        style={{
                                          ...teamHoursTdStyle,
                                          background: 'var(--bg-muted)',
                                          fontWeight: 600,
                                          color: 'var(--text-700)',
                                        }}
                                      >
                                        {g.name}
                                      </td>
                                    </tr>
                                    {g.sessions.map((s) => {
                                      const personName = personDisplayName(s)
                                      const hrs = sessionDecimalHours(s)
                                      const jobFull = formatClockSessionJobOrBidLabel(s, prefixMap)
                                      const jobDisplay = jobFull ? truncateJobLabel(jobFull) : '—'
                                      const jobTruncated = Boolean(jobFull && jobFull.length > JOB_LABEL_DISPLAY_MAX)
                                      return (
                                        <tr key={s.id} style={{ borderBottom: '1px solid var(--border)', verticalAlign: 'top' }}>
                                          <td style={teamHoursTdStyle}><PersonNameDoor name={personName} userId={s.user_id} /></td>
                                          <td style={teamHoursTdStyle}>{formatClockActivityWorkDayLabel(s.work_date)}</td>
                                          <td style={teamHoursTdNum}>
                                            <span style={{ fontWeight: 600 }}>{hrs.toFixed(2)}h</span>
                                          </td>
                                          <td
                                            style={{
                                              ...teamHoursTdStyle,
                                              maxWidth: 280,
                                              overflowWrap: 'break-word',
                                              wordBreak: 'break-word',
                                            }}
                                          >
                                            {s.notes || '—'}
                                          </td>
                                          <td
                                            style={teamHoursTdStyle}
                                            title={jobFull || undefined}
                                            aria-label={jobTruncated ? jobFull ?? undefined : undefined}
                                          >
                                            {jobDisplay}
                                          </td>
                                        </tr>
                                      )
                                    })}
                                  </Fragment>
                                ))
                              ) : (
                                orderedLedgerSessions.map((s) => {
                                  const personName = personDisplayName(s)
                                  const hrs = sessionDecimalHours(s)
                                  const jobFull = formatClockSessionJobOrBidLabel(s, prefixMap)
                                  const jobDisplay = jobFull ? truncateJobLabel(jobFull) : '—'
                                  const jobTruncated = Boolean(jobFull && jobFull.length > JOB_LABEL_DISPLAY_MAX)
                                  return (
                                    <tr key={s.id} style={{ borderBottom: '1px solid var(--border)', verticalAlign: 'top' }}>
                                      <td style={teamHoursTdStyle}><PersonNameDoor name={personName} userId={s.user_id} /></td>
                                      <td style={teamHoursTdStyle}>{formatClockActivityWorkDayLabel(s.work_date)}</td>
                                      <td style={teamHoursTdNum}>
                                        <span style={{ fontWeight: 600 }}>{hrs.toFixed(2)}h</span>
                                      </td>
                                      <td
                                        style={{
                                          ...teamHoursTdStyle,
                                          maxWidth: 280,
                                          overflowWrap: 'break-word',
                                          wordBreak: 'break-word',
                                        }}
                                      >
                                        {s.notes || '—'}
                                      </td>
                                      <td
                                        style={teamHoursTdStyle}
                                        title={jobFull || undefined}
                                        aria-label={jobTruncated ? jobFull ?? undefined : undefined}
                                      >
                                        {jobDisplay}
                                      </td>
                                    </tr>
                                  )
                                })
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ) : (
                      <div style={{ border: '1px solid var(--border)', borderRadius: 4, overflow: 'hidden' }}>
                        <ClockSessionsTable
                          sessions={orderedLedgerSessions}
                          locationVariant="full"
                          renderPressPlace={renderPressPlace}
                          empty={ledgerEmpty}
                          renderDuration={renderDurationDurationFirst}
                          renderJob={() => null}
                          renderNotesSecondary={(s) => {
                            const label = formatClockSessionJobOrBidLabel(s, prefixMap)
                            return label ? <span title={label}>{label}</span> : null
                          }}
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
