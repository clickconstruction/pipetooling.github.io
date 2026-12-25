import { QuickAddChip } from '../clock/QuickAddChip'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { approveClockSessions, heldFromApproveResult } from '../../lib/approveClockSessions'
import { describeHeld, needsSecondLook, splitForApproveAll, typedStampsVersion } from '../../lib/clock/typedHours'
import { useTypedStamps } from '../../hooks/useTypedStamps'
import { TypedHoldNote, TypedHoursStamp } from '../clock/TypedHoursStamp'
import { recordHoursApproved } from '../../lib/hoursApprovedTelemetry'
import { useAuth } from '../../hooks/useAuth'
import { supabase } from '../../lib/supabase'
import { shortJobOrBidLabelFromEmbeds } from '../../types/clockSessions'
import type { ClockSessionRow } from '../../types/clockSessions'
import { useLedgerPrefixMap } from '../../contexts/LedgerDisplayPrefixContext'
import { formatDenverTimeOnly } from '../../utils/dateUtils'
import type { PeopleHoursPendingCellEntry } from '../../lib/peopleHoursPendingByCell'
import { SessionBidLabels } from '../clock-sessions/SessionBidLabels'
import type { SessionBidDay } from '../../hooks/useSessionsBidDay'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'

type Props = {
  entry: PeopleHoursPendingCellEntry
  anchorEl: HTMLElement | null
  authUserId: string | null
  canApprove: boolean
  canReject: boolean
  onClose: () => void
  /** Called after a successful approve/reject; parent should reload pending sessions and people_hours. */
  onChanged: () => void
  /** T5-03: fired with the approved count so the host can point at Draft Payroll. */
  onApproved?: (approved: number) => void
  onError: (message: string) => void
  onShowToast: (message: string, variant: 'success' | 'error' | 'warning' | 'info') => void
  onOpenInMyTime: () => void
  /**
   * The bids of a session's day (punch list #488), read by the page for the person's whole day. A session whose day
   * kept its list says Bids · N beside its job and draws the labels the Sessions list draws. Left out, or with no
   * kept list, the window reads as it always has.
   */
  bidDayOf?: (sessionId: string) => SessionBidDay | undefined
}

const POPOVER_WIDTH = 320
/** The room kept clear at each side of the screen. */
const POPOVER_MARGIN = 6

/** The window's width: its own 320 px, or the screen's less both margins on a phone narrower than that (punch list #523). */
function popoverWidth(): number {
  return Math.min(POPOVER_WIDTH, Math.max(0, window.innerWidth - POPOVER_MARGIN * 2))
}

export function PeopleHoursPendingCellPopover({
  entry,
  anchorEl,
  authUserId,
  canApprove,
  canReject,
  onClose,
  onChanged,
  onApproved,
  onError,
  onShowToast,
  onOpenInMyTime,
  bidDayOf,
}: Props) {
  const prefixMap = useLedgerPrefixMap()
  const popoverRef = useRef<HTMLDivElement | null>(null)
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null)
  // A phone cannot hover (punch list #523): a line cut short wraps, and a dead button's reason is drawn under it.
  const phone = useNarrowViewport640()
  const [busyApprove, setBusyApprove] = useState(false)
  const { role: viewerRole } = useAuth()
  const [rejectingId, setRejectingId] = useState<string | null>(null)
  const [rejectConfirmId, setRejectConfirmId] = useState<string | null>(null)
  // Typed hours (v2.4242): a typed line wears its stamp and its own Approve; the day button takes the punches only.
  const { stamps, reload: reloadStamps } = useTypedStamps(entry.sessionIds, typedStampsVersion(entry.sessions))
  const split = splitForApproveAll(entry.sessionIds, stamps)
  const hasSetAside = split.typedIds.length > 0 || split.heldIds.length > 0
  // A session with labels is taller: the list gets the room it has when a line is set aside.
  const hasBidLabels = !!bidDayOf && entry.sessions.some((s) => (bidDayOf(s.id)?.labels?.labels.length ?? 0) > 0)

  useLayoutEffect(() => {
    if (!anchorEl) return
    function place() {
      if (!anchorEl) return
      const rect = anchorEl.getBoundingClientRect()
      const margin = POPOVER_MARGIN
      const vw = window.innerWidth
      const vh = window.innerHeight
      const width = popoverWidth()
      let left = rect.right - width
      if (left + width > vw - margin) left = vw - margin - width
      if (left < margin) left = margin
      let top = rect.bottom + margin
      const measuredHeight = popoverRef.current?.offsetHeight ?? 220
      if (top + measuredHeight > vh - margin) {
        const above = rect.top - margin - measuredHeight
        top = above >= margin ? above : Math.max(margin, vh - margin - measuredHeight)
      }
      setPos({ top, left, width })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [anchorEl])

  useEffect(() => {
    function onDocMouseDown(e: MouseEvent) {
      if (!popoverRef.current) return
      if (popoverRef.current.contains(e.target as Node)) return
      if (anchorEl && anchorEl.contains(e.target as Node)) return
      onClose()
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('mousedown', onDocMouseDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [anchorEl, onClose])

  /** Approves the given sessions; stays open when the day still has lines set aside for a look. */
  async function handleApprove(ids: string[]) {
    if (!canApprove || busyApprove || ids.length === 0) return
    setBusyApprove(true)
    const { data, error } = await approveClockSessions(ids)
    setBusyApprove(false)
    if (error) {
      onError(error.message)
      return
    }
    const row = data?.[0]
    if (row?.error_message) {
      onError(row.error_message)
      return
    }
    const approved = row?.approved_count ?? ids.length
    const { heldOwn, heldTyped } = heldFromApproveResult(data)
    const held = describeHeld(heldOwn, heldTyped)
    if (approved > 0) {
      recordHoursApproved(authUserId, viewerRole, 'cell-popover', approved)
      onApproved?.(approved)
    }
    onShowToast(
      `Approved ${approved} session(s) — added to payroll${held ? `. ${held}` : ''}`,
      held ? 'warning' : 'success',
    )
    onChanged()
    const left = entry.sessionIds.length - ids.length + heldOwn + heldTyped
    if (left <= 0) onClose()
    else reloadStamps()
  }

  async function handleReject(sessionId: string) {
    if (!canReject || rejectingId) return
    if (rejectConfirmId !== sessionId) {
      setRejectConfirmId(sessionId)
      return
    }
    setRejectingId(sessionId)
    const { error } = await supabase
      .from('clock_sessions')
      .update({ rejected_at: new Date().toISOString(), rejected_by: authUserId })
      .eq('id', sessionId)
    setRejectingId(null)
    setRejectConfirmId(null)
    if (error) {
      onError(error.message)
      return
    }
    onShowToast('Session rejected', 'success')
    onChanged()
    if (entry.sessionIds.length <= 1) onClose()
  }

  if (!anchorEl) return null

  const dayLabel = new Date(entry.workDate + 'T12:00:00').toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })

  const node = (
    <div
      ref={popoverRef}
      role="dialog"
      data-pay-window
      aria-label={`Pending sessions for ${entry.personName} on ${dayLabel}`}
      style={{
        position: 'fixed',
        top: pos?.top ?? -9999,
        left: pos?.left ?? -9999,
        width: pos?.width ?? POPOVER_WIDTH,
        zIndex: 750,
        background: 'var(--surface)',
        border: '1px solid #f59e0b',
        borderRadius: 8,
        boxShadow: '0 12px 28px rgba(0,0,0,0.18)',
        fontSize: '0.8125rem',
        color: 'var(--text-strong)',
        padding: '0.5rem 0.6rem 0.6rem',
        visibility: pos ? 'visible' : 'hidden',
      }}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.35rem',
          marginBottom: '0.35rem',
        }}
      >
        <div style={{ fontWeight: 600, lineHeight: 1.2 }}>
          Pending — {entry.personName}, {dayLabel}
        </div>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          style={{
            border: 'none',
            background: 'none',
            cursor: 'pointer',
            color: 'var(--text-muted)',
            fontSize: '1rem',
            lineHeight: 1,
            padding: '0 0.15rem',
            ...(phone ? { minWidth: 44, flexShrink: 0 } : null),
          }}
        >
          ×
        </button>
      </div>
      <ul
        style={{
          margin: 0,
          padding: 0,
          listStyle: 'none',
          maxHeight: hasSetAside || hasBidLabels ? 260 : 180,
          overflowY: 'auto',
          borderTop: '1px solid var(--border)',
          borderBottom: '1px solid var(--border)',
        }}
      >
        {entry.sessions.map((s) => {
          const inMs = new Date(s.clocked_in_at).getTime()
          const outMs = s.clocked_out_at ? new Date(s.clocked_out_at).getTime() : inMs
          const dur = Math.max(0, (outMs - inMs) / 3_600_000)
          const label =
            shortJobOrBidLabelFromEmbeds(s as ClockSessionRow, prefixMap) ?? 'No job/bid'
          const confirming = rejectConfirmId === s.id
          const rejecting = rejectingId === s.id
          const stamp = stamps.get(s.id)
          const bidDay = bidDayOf?.(s.id)
          // A day with labels says its list as labels, so the note is the part the person typed.
          const noteWords = bidDay ? bidDay.typedNote : (s.notes ?? '').trim()
          return (
            <li
              key={s.id}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '0.5rem',
                padding: '0.4rem 0',
                borderBottom: '1px solid var(--border)',
              }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={phone ? undefined : { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {formatDenverTimeOnly(inMs)}
                  {' – '}
                  {s.clocked_out_at ? formatDenverTimeOnly(outMs) : '—'}
                  <span style={{ color: 'var(--text-muted)', marginLeft: '0.35rem' }}>
                    {dur.toFixed(2)}h
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.4rem', color: 'var(--text-700)', fontSize: '0.75rem', flexWrap: phone ? 'wrap' : undefined }}>
                  <span
                    style={phone ? { minWidth: 0, overflowWrap: 'anywhere' } : { minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                    title={s.quick_add_minutes != null ? (s.notes ?? '') : label}
                  >
                    {/* A quick add is always on the Office job: the sentence is what the approver reads. */}
                    {s.quick_add_minutes != null ? (
                      <>
                        <QuickAddChip />
                        {(s.notes ?? '').trim() || label}
                      </>
                    ) : (
                      label
                    )}
                  </span>
                  {/* Beside the job's own words, never in their place: the hours stay on the job they were clocked to. */}
                  {bidDay?.jobWords ? (
                    <b data-pending-bids style={{ flex: 'none', whiteSpace: 'nowrap', color: 'var(--text-strong)' }}>
                      {bidDay.jobWords}
                    </b>
                  ) : null}
                </div>
                {bidDay?.labels ? (
                  <div style={{ marginTop: '0.3rem' }}>
                    <SessionBidLabels day={bidDay} personName={entry.personName} labelsOnly />
                  </div>
                ) : null}
                {stamp ? (
                  <div style={{ marginTop: '0.2rem', display: 'flex', flexDirection: 'column', gap: '0.2rem', alignItems: 'flex-start' }}>
                    <TypedHoursStamp stamp={stamp} size="full" workDate={s.work_date} />
                    {needsSecondLook(stamp) && s.quick_add_minutes == null && noteWords ? (
                      <span style={{ fontSize: '0.75rem', fontStyle: 'italic', color: 'var(--text-muted)' }}>“{noteWords}”</span>
                    ) : null}
                    {stamp.hold ? (
                      <TypedHoldNote hold={stamp.hold} />
                    ) : canApprove && needsSecondLook(stamp) ? (
                      <button
                        type="button"
                        onClick={() => void handleApprove([s.id])}
                        disabled={busyApprove}
                        title="These hours were typed, not punched. Approving is the second look."
                        style={{
                          padding: '0.15rem 0.5rem',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          border: '1px solid #15803d',
                          background: busyApprove ? '#86efac' : '#22c55e',
                          color: 'white',
                          borderRadius: 4,
                          cursor: busyApprove ? 'not-allowed' : 'pointer',
                        }}
                      >
                        Approve {dur.toFixed(2)}h
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
              {canReject ? (
                <button
                  type="button"
                  onClick={() => handleReject(s.id)}
                  disabled={rejecting || busyApprove}
                  title={confirming ? 'Click again to confirm reject' : 'Reject this session'}
                  aria-label={confirming ? 'Confirm reject session' : 'Reject session'}
                  style={{
                    flexShrink: 0,
                    padding: '0.15rem 0.45rem',
                    border: '1px solid',
                    borderColor: confirming ? '#dc2626' : 'var(--border-red)',
                    background: confirming ? 'var(--bg-red-100)' : 'var(--bg-red-tint)',
                    color: 'var(--text-red-700)',
                    borderRadius: 4,
                    fontSize: '0.75rem',
                    cursor: rejecting || busyApprove ? 'not-allowed' : 'pointer',
                    opacity: rejecting || busyApprove ? 0.6 : 1,
                    ...(phone ? { minWidth: 44 } : null),
                  }}
                >
                  {rejecting ? '…' : confirming ? 'Confirm ✕' : '✕'}
                </button>
              ) : null}
            </li>
          )
        })}
      </ul>
      <div style={{ margin: '0.5rem 0 0.6rem', color: 'var(--text-700)', lineHeight: 1.35 }}>
        Approving adds <strong>{entry.pendingHours.toFixed(2)} h</strong> to payroll for this day
        {entry.peopleHoursValue > 0 ? (
          <>
            {' '}
            (currently counts {entry.peopleHoursValue.toFixed(2)} h).
          </>
        ) : (
          <>.</>
        )}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.4rem' }}>
        <button
          type="button"
          onClick={() => {
            onOpenInMyTime()
            onClose()
          }}
          style={{
            padding: '0.3rem 0.6rem',
            fontSize: '0.8125rem',
            border: '1px solid var(--border-strong)',
            background: 'var(--surface)',
            color: 'var(--text-700)',
            borderRadius: 4,
            cursor: 'pointer',
          }}
        >
          View in My Time
        </button>
        <button
          type="button"
          onClick={() => void handleApprove(split.punchIds)}
          disabled={!canApprove || busyApprove || split.punchIds.length === 0}
          style={{
            padding: '0.3rem 0.7rem',
            fontSize: '0.8125rem',
            fontWeight: 600,
            border: '1px solid #15803d',
            background: !canApprove || busyApprove || split.punchIds.length === 0 ? '#86efac' : '#22c55e',
            color: 'white',
            borderRadius: 4,
            cursor: !canApprove || busyApprove || split.punchIds.length === 0 ? 'not-allowed' : 'pointer',
          }}
          title={
            !canApprove
              ? 'You don’t have permission to approve clock sessions'
              : split.punchIds.length === 0
                ? 'Nothing here for one press: typed hours are approved one at a time, by someone other than who typed them'
                : hasSetAside
                  ? 'Approve the punched sessions for this day. Typed hours are approved one at a time.'
                  : 'Approve all pending sessions for this day'
          }
        >
          {busyApprove
            ? 'Approving…'
            : hasSetAside
              ? `Approve ${split.punchIds.length} ${split.punchIds.length === 1 ? 'punch' : 'punches'}`
              : `Approve all (${entry.count})`}
        </button>
      </div>
      {phone && !busyApprove && (!canApprove || split.punchIds.length === 0) ? (
        <div data-testid="pending-cell-dead-reason" style={{ marginTop: '0.4rem', fontSize: '0.75rem', lineHeight: 1.35, color: 'var(--text-muted)' }}>
          {!canApprove
            ? 'You don’t have permission to approve clock sessions.'
            : 'Nothing here for one press. Typed hours are approved one at a time, by someone other than who typed them.'}
        </div>
      ) : null}
    </div>
  )

  return createPortal(node, document.body)
}
