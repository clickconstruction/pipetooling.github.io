import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { useJobDetailModal } from '../../contexts/JobDetailModalContext'
import { JobAccountsStrip } from '../jobs/JobAccountsStrip'
import { useJobAccountStrips } from '../../hooks/useJobAccountStrips'
import { denverCalendarDayKey, isoWeekNumberFromGregorianYmd, ymdAddDays } from '../../utils/dateUtils'
import {
  formatBlockDurationMinutes,
  formatDispatchQuickTimeLabel,
  timeInputToMinutesSafe,
} from '../../lib/dispatchAddBlockTime'
import { buildServiceTypeTradePill } from '../../lib/serviceTypeTradePill'
import { effectiveJobLedgerNumber } from '../../lib/ledgerDisplayPrefixes'
import { useIsMobile } from '../../hooks/useIsMobile'
import { useAuth } from '../../hooks/useAuth'
import { useJobsLockedInLists } from '../../hooks/useJobsClosedToMe'
import { LOCKED_ROW_NAME } from '../../lib/jobs/jobPapers'
import { LockedJobText } from '../jobs/JobPapersGate'
import { useToastContext } from '../../contexts/ToastContext'
import { CAN_USE_SCHEDULE_DISPATCH_EDIT_ROLES } from '../../lib/scheduleDispatchEditRoles'
import { saveEditedScheduleBlockTimes } from '../../lib/scheduleDispatchAddBlockSave'
import { sayDayMoved } from '../../lib/jobChanges/tellJob'
import { deleteJobScheduleBlock, type JobScheduleBlockRow } from '../../lib/jobScheduleBlocks'
import { supabase } from '../../lib/supabase'
import { moveScheduleDispatchBlockTo } from '../../lib/scheduleDispatchDragEnd'
import { moveDayLabel } from '../../lib/scheduleDispatchMoveBlock'
import { scheduleFormatWindow } from '../../lib/jobScheduleChicago'
import { ScheduleBlockSheet } from '../schedule/ScheduleBlockSheet'
import ScheduleDispatchMoveBlockSheet from '../schedule/ScheduleDispatchMoveBlockSheet'
import { scheduleFormatWeekdayLong } from '../../lib/jobScheduleChicago'
import { ScheduleDispatchAddBlockModal } from '../schedule/ScheduleDispatchAddBlockModal'
import { RemoveScheduleBlockConfirmModal } from '../schedule/scheduleDispatchRemoveBlockModal'
import QuickAssignSheet from './QuickAssignSheet'
import { EmptyState, type EmptyStateWords } from '../EmptyState'
import OfflineRetryPanel from '../OfflineRetryPanel'
import type { OfflineRecoveryLastError } from '../../lib/offlineRecoveryState'
import { LinkedScheduleGroupModal } from '../schedule/LinkedScheduleGroupModal'
import { fetchUsersTabRosterForScheduleDispatchHub, fetchUserNamesForIds } from '../../lib/scheduleDispatchHub'
import {
  dispatchModeAddDays,
  dispatchModeAgendaHeading,
  dispatchModeMonthTitle,
  dispatchModeTwoWeekGrid,
  fetchDispatchModeDayJobCounts,
  fetchDispatchModeDayBlocks,
  type DispatchModeAgendaBlock,
} from '../../lib/dispatchModeSchedule'
import { formatErrorMessage } from '../../utils/errorHandling'
import { useScheduleBidDays } from '../../hooks/useScheduleBidDays'
import type { ScheduleBidDay } from '../../lib/schedule/scheduleBidDays'
import { ScheduleBidDayWindow } from '../schedule/ScheduleBidDayWindow'

const WEEKDAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

/** Draft for the time-column tap target: edit one block's start/end/note. */
type EditBlockState = {
  block: DispatchModeAgendaBlock
  timeStart: string
  timeEnd: string
  note: string
  /** Day the block will land on; starts as the day being viewed. */
  workDate: string
}

const headerBtn: CSSProperties = {
  padding: '0.35rem 0.6rem',
  border: 'none',
  background: 'none',
  cursor: 'pointer',
  color: 'var(--text-link)',
  fontSize: '0.9375rem',
  fontWeight: 600,
}

/** Dispatch Mode → Schedule tab: month mini-calendar + all-people day agenda. */
export default function DispatchModeSchedule({ selfUserId, initialDay }: { selfUserId?: string; initialDay?: string } = {}) {
  const jobDetailModal = useJobDetailModal()

  const { role } = useAuth()
  const { showToast } = useToastContext()
  const canQuickAssign = !selfUserId && role != null && CAN_USE_SCHEDULE_DISPATCH_EDIT_ROLES.has(role)
  /** Same gate as Quick Assign: tapping a row's time column edits that block's times. */
  const canEditBlocks = canQuickAssign
  const [quickAssignOpen, setQuickAssignOpen] = useState(false)
  const [editBlock, setEditBlock] = useState<EditBlockState | null>(null)
  const [editSaving, setEditSaving] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)
  const [deleteBlockId, setDeleteBlockId] = useState<string | null>(null)
  const [deleteBlockBusy, setDeleteBlockBusy] = useState(false)
  const todayYmd = denverCalendarDayKey(Date.now())
  const [selectedYmd, setSelectedYmd] = useState<string>(initialDay ?? todayYmd)
  /** Anchor for the visible two-week window; ‹ › shift it ±14 days across months. */
  const [anchorYmd, setAnchorYmd] = useState<string>(initialDay ?? todayYmd)
  const isMobile = useIsMobile()
  // An office block on a day whose bids were kept reads *Bids · 9*, and a press shows the labels (punch list #469,
  // step 6). One read for the day shown, for the roles the Schedule opens for. Job Mode's own schedule reads none.
  const bidDayOf = useScheduleBidDays(selectedYmd, selectedYmd, canQuickAssign)
  const [bidDayOpen, setBidDayOpen] = useState<{ day: ScheduleBidDay; block: DispatchModeAgendaBlock } | null>(null)
  const blockBidDay = (b: DispatchModeAgendaBlock) => bidDayOf({ userId: b.assigneeUserId, workDate: selectedYmd, jobId: b.jobId })

  /** Anchor's week + the next (Sunday-first) — the visible strip. */
  const weeks = useMemo(() => dispatchModeTwoWeekGrid(anchorYmd), [anchorYmd])
  const gridStart = weeks[0]?.[0]?.ymd ?? todayYmd
  const gridEnd = weeks[weeks.length - 1]?.[6]?.ymd ?? todayYmd

  const [dayJobCounts, setDayJobCounts] = useState<Map<string, number>>(() => new Map())
  /** Bumped after every mutation so the per-day count badges stay honest. */
  const [countsRefreshKey, setCountsRefreshKey] = useState(0)
  const refreshDayJobCounts = useCallback(() => setCountsRefreshKey((k) => k + 1), [])
  useEffect(() => {
    let cancelled = false
    void fetchDispatchModeDayJobCounts(gridStart, gridEnd, selfUserId).then(({ data }) => {
      if (!cancelled) setDayJobCounts(data)
    })
    return () => {
      cancelled = true
    }
  }, [gridStart, gridEnd, selfUserId, countsRefreshKey])

  const { role: lockRole } = useAuth()
  const [blocksRead, setBlocks] = useState<DispatchModeAgendaBlock[]>([])
  // Papers before a job opens (step 3): for the crew and subs, a job they still owe a paper on keeps its number here
  // and loses its name, customer, address and note. A press still opens the job, which opens as its prompt. The
  // office's schedule keeps showing the job (call 8).
  const closedJobs = useJobsLockedInLists(lockRole)
  const blocks = useMemo(
    () => (blocksRead.some((b) => closedJobs.has(b.jobId)) ? blocksRead.map((b) => (closedJobs.has(b.jobId) ? { ...b, jobName: LOCKED_ROW_NAME, customerName: '', jobAddress: '', note: null } : b)) : blocksRead),
    [blocksRead, closedJobs],
  )
  /** Empty set = everyone. Person ids survive day switches; absent people just contribute nothing. */
  const [personFilter, setPersonFilter] = useState<Set<string>>(() => new Set())
  const [loading, setLoading] = useState(true)
  /** Last load failure with its class — the panel offers Retry only for a network failure (J2-F3). */
  const [error, setError] = useState<OfflineRecoveryLastError | null>(null)

  const loadDay = useCallback(
    async (ymd: string) => {
      setLoading(true)
      setError(null)
      const { data, error: err, errorKind } = await fetchDispatchModeDayBlocks(ymd, selfUserId)
      setBlocks(data)
      setError(err ? { kind: errorKind ?? 'unknown', message: err } : null)
      setLoading(false)
    },
    [selfUserId],
  )

  useEffect(() => {
    void loadDay(selectedYmd)
  }, [selectedYmd, loadDay])

  // Coming back to the app (phone unlock, tab switch) refetches — schedule
  // changes made elsewhere while this sat open would otherwise never appear.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      void loadDay(selectedYmd)
      refreshDayJobCounts()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [selectedYmd, loadDay, refreshDayJobCounts])

  /** After a mutation: reload the visible agenda + the count badges together. */
  const refreshAfterMutation = useCallback(() => {
    void loadDay(selectedYmd)
    refreshDayJobCounts()
  }, [loadDay, selectedYmd, refreshDayJobCounts])

  /** Quick Assign saved onto `ymd`: jump there so the new block is on screen. */
  const handleQuickAssignScheduled = useCallback(
    (ymd: string) => {
      refreshDayJobCounts()
      if (ymd === selectedYmd) {
        void loadDay(selectedYmd)
        return
      }
      setSelectedYmd(ymd)
      // Keep the jumped-to day visible in the two-week strip.
      const flat = dispatchModeTwoWeekGrid(anchorYmd).flat()
      if (!flat.some((d) => d.ymd === ymd)) setAnchorYmd(ymd)
    },
    [refreshDayJobCounts, selectedYmd, loadDay, anchorYmd],
  )

  /* Linked-crew management (v2.1368): ⛓ chip on linked rows → the crew modal. */
  const [crewGroupId, setCrewGroupId] = useState<string | null>(null)
  /* The block sheet (v2.3893, the owner's pick 2026-09-27): a tap on a block's job opens the sheet the
     Schedule page's Day tab opens; Move or reassign is the sheet with day chips and a person pick. */
  const [sheetBlock, setSheetBlock] = useState<DispatchModeAgendaBlock | null>(null)
  const [moveBlock, setMoveBlock] = useState<DispatchModeAgendaBlock | null>(null)
  const [moveSaving, setMoveSaving] = useState(false)
  const [moveError, setMoveError] = useState<string | null>(null)
  const [crewRoster, setCrewRoster] = useState<Array<{ userId: string; displayName: string }>>([])
  useEffect(() => {
    if ((!crewGroupId && !moveBlock) || crewRoster.length > 0 || !canEditBlocks) return
    let cancelled = false
    void (async () => {
      const rosterRes = await fetchUsersTabRosterForScheduleDispatchHub(role === 'dev')
      const ids = rosterRes.data.map((r) => r.id)
      const { data: names } = await fetchUserNamesForIds(ids)
      if (cancelled) return
      setCrewRoster(
        ids
          .map((id) => ({ userId: id, displayName: names.get(id) ?? 'Unknown' }))
          .sort((a, b) => a.displayName.localeCompare(b.displayName)),
      )
    })()
    return () => {
      cancelled = true
    }
  }, [crewGroupId, moveBlock, crewRoster.length, canEditBlocks, role])
  const crewCountByGroupId = useMemo(() => {
    const m = new Map<string, number>()
    for (const b of blocks) {
      if (!b.sharedBlockGroupId) continue
      m.set(b.sharedBlockGroupId, (m.get(b.sharedBlockGroupId) ?? 0) + 1)
    }
    return m
  }, [blocks])
  const jobTitleByJobId = useMemo(() => {
    const m = new Map<string, string>()
    for (const b of blocks) {
      m.set(b.jobId, `${effectiveJobLedgerNumber(b.hcpNumber, b.clickNumber) || '—'} · ${b.jobName}`)
    }
    return m
  }, [blocks])

  const goToday = () => {
    setSelectedYmd(todayYmd)
    setAnchorYmd(todayYmd)
  }

  const shiftWindow = (deltaDays: number) => {
    const nextAnchor = dispatchModeAddDays(anchorYmd, deltaDays)
    setAnchorYmd(nextAnchor)
    const nextWeeks = dispatchModeTwoWeekGrid(nextAnchor)
    const flat = nextWeeks.flat()
    if (!flat.some((d) => d.ymd === selectedYmd)) {
      setSelectedYmd(flat[0]?.ymd ?? nextAnchor)
    }
  }

  const monthLabel = useMemo(() => {
    const first = weeks[0]?.[0]?.ymd
    const last = weeks[weeks.length - 1]?.[6]?.ymd
    if (!first || !last) return ''
    const a = dispatchModeMonthTitle(first)
    const b = dispatchModeMonthTitle(last)
    if (a === b) return a
    // "July – August 2026" (drop the first year when both match)
    const [am, ay] = a.split(' ')
    const [bm, by] = b.split(' ')
    return ay === by ? `${am} – ${bm} ${by}` : `${a} – ${b}`
  }, [weeks])

  /** Unique assignees on the selected day, alphabetical — the filter chip row. */
  const dayPeople = useMemo(() => {
    const byId = new Map<string, string>()
    for (const b of blocks) byId.set(b.assigneeUserId, b.assigneeName)
    return [...byId.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [blocks])

  const visibleBlocks = useMemo(
    () => (personFilter.size === 0 ? blocks : blocks.filter((b) => personFilter.has(b.assigneeUserId))),
    [blocks, personFilter],
  )
  // Empty words (punch list #184, sweep C): the people filter hides the day's blocks, so Everyone clears it. An empty day
  // offers Assign work to whoever may schedule, the Schedule hub to anyone else, and a tech's own day says so.
  const dayEmpty: EmptyStateWords =
    blocks.length > 0
      ? { main: 'Nothing scheduled for the selected people.', next: { label: 'Everyone', onPress: () => setPersonFilter(new Set()) }, tail: 'shows the whole day.' }
      : selfUserId
        ? { main: 'Nothing scheduled for you this day.' }
        : canQuickAssign
          ? { main: 'Nothing scheduled.', next: { label: 'Assign work', onPress: () => setQuickAssignOpen(true) }, tail: 'puts people on a job this day.' }
          : { main: 'Nothing scheduled.', next: { label: 'Schedule hub', to: '/schedule-dispatch' }, tail: 'plans the week.' }
  // Job accounts at the counter (v2.3424): the strip under every block's address.
  const stripJobIds = useMemo(() => visibleBlocks.map((b) => b.jobId), [visibleBlocks])
  const jobAccountStrips = useJobAccountStrips(stripJobIds)

  const togglePerson = (id: string) => {
    setPersonFilter((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const openEditBlock = (b: DispatchModeAgendaBlock) => {
    setEditBlock({
      block: b,
      timeStart: b.timeStart.slice(0, 5),
      timeEnd: b.timeEnd.slice(0, 5),
      note: b.note ?? '',
      workDate: selectedYmd,
    })
    setEditError(null)
  }

  const closeEditBlock = () => {
    setEditBlock(null)
    setEditError(null)
  }

  const saveEditBlock = async () => {
    if (!editBlock) return
    setEditSaving(true)
    setEditError(null)
    const movedTo = editBlock.workDate !== selectedYmd ? editBlock.workDate : null
    const res = await saveEditedScheduleBlockTimes({
      blockId: editBlock.block.id,
      jobId: editBlock.block.jobId,
      assigneeUserId: editBlock.block.assigneeUserId,
      workDate: selectedYmd,
      sharedBlockGroupId: editBlock.block.sharedBlockGroupId,
      timeStart: editBlock.timeStart,
      timeEnd: editBlock.timeEnd,
      note: editBlock.note,
      newWorkDate: editBlock.workDate,
    })
    setEditSaving(false)
    if (!res.ok) {
      setEditError(res.error)
      return
    }
    sayDayMoved(res.told, showToast)
    // A moved block leaves the day on screen, so name where it went.
    showToast(
      movedTo ? `Moved to ${scheduleFormatWeekdayLong(movedTo)}.` : 'Block updated.',
      'success',
    )
    closeEditBlock()
    refreshAfterMutation()
  }

  /** Move or reassign: read the block's own row (and its linked crew's), then the one move path every grid uses. */
  const saveMove = async (target: { workDate: string; assigneeUserId: string }) => {
    const b = moveBlock
    if (!b || !canEditBlocks || moveSaving) return
    setMoveSaving(true)
    setMoveError(null)
    try {
      const q = supabase.from('job_schedule_blocks').select('*')
      const { data, error: readErr } = b.sharedBlockGroupId ? await q.eq('shared_block_group_id', b.sharedBlockGroupId) : await q.eq('id', b.id)
      if (readErr) throw new Error(readErr.message)
      const rows = (data ?? []) as JobScheduleBlockRow[]
      if (!rows.some((r) => r.id === b.id)) throw new Error('That block is no longer on the schedule.')
      const moved = await moveScheduleDispatchBlockTo(b.id, target, {
        blockById: new Map(rows.map((r) => [r.id, r])),
        canEdit: canEditBlocks,
        showToast: (message, type) => {
          if (type === 'error') setMoveError(message)
          else showToast(message, type)
        },
        onSuccess: async () => {
          refreshAfterMutation()
        },
      })
      if (moved) {
        setMoveBlock(null)
        const who = target.assigneeUserId !== b.assigneeUserId ? crewRoster.find((p) => p.userId === target.assigneeUserId)?.displayName : null
        const day = target.workDate !== selectedYmd ? moveDayLabel(target.workDate) : null
        showToast(`Moved to ${[day, who].filter(Boolean).join(' · ')}.`, 'success')
      }
    } catch (e) {
      setMoveError(formatErrorMessage(e, 'The block could not be moved.'))
    } finally {
      setMoveSaving(false)
    }
  }

  // "Remove" in the edit modal: close it and hand off to the shared confirm
  // modal (same flow as the week grid / hub delete).
  const requestDeleteBlock = () => {
    if (!editBlock || !canEditBlocks) return
    const id = editBlock.block.id
    closeEditBlock()
    setDeleteBlockId(id)
  }

  const confirmDeleteBlock = async () => {
    const id = deleteBlockId
    if (!id || !canEditBlocks) return
    setDeleteBlockBusy(true)
    try {
      const { error: delErr } = await deleteJobScheduleBlock(id)
      if (delErr) {
        showToast(delErr, 'error')
        return
      }
      setDeleteBlockId(null)
      showToast('Removed from schedule.', 'success')
      refreshAfterMutation()
    } finally {
      setDeleteBlockBusy(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {/* Header: bell (note to dispatch) · Schedule · Today */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0.5rem 0.75rem',
          gap: '0.5rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 2, minWidth: 0 }}>
          <button
            type="button"
            aria-label="Previous two weeks"
            onClick={() => shiftWindow(-14)}
            style={{ ...headerBtn, padding: '0.35rem 0.4rem' }}
          >
            ‹
          </button>
          <span
            style={{
              fontSize: '0.8125rem',
              fontWeight: 600,
              color: 'var(--text-700)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {monthLabel}
          </span>
          <button
            type="button"
            aria-label="Next two weeks"
            onClick={() => shiftWindow(14)}
            style={{ ...headerBtn, padding: '0.35rem 0.4rem' }}
          >
            ›
          </button>
        </div>
        <h1 style={{ margin: 0, fontSize: '1.1rem', color: 'var(--text-strong)' }}>Schedule</h1>
        <button type="button" onClick={goToday} style={headerBtn}>
          Today
        </button>
      </div>

      {/* This week + next week strip */}
      <div style={{ padding: '0 0.75rem 0.5rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'auto repeat(7, 1fr)', textAlign: 'center', alignItems: 'center' }}>
          <span aria-hidden="true" />
          {WEEKDAY_LETTERS.map((w, i) => (
            <span
              key={`${w}-${i}`}
              aria-hidden="true"
              style={{ fontSize: '0.6875rem', color: 'var(--text-muted)', padding: '0.25rem 0' }}
            >
              {w}
            </span>
          ))}
          {weeks.map((week) => {
            const sunday = week[0]?.ymd
            const weekNum = sunday ? isoWeekNumberFromGregorianYmd(ymdAddDays(sunday, 4)) : null
            return [
              <span
                key={`wk-${sunday}`}
                title={weekNum != null ? `Week ${weekNum}` : undefined}
                style={{
                  fontSize: '0.6875rem',
                  fontWeight: 600,
                  color: 'var(--text-faint)',
                  paddingRight: 4,
                }}
              >
                {weekNum != null ? `w${weekNum}` : ''}
              </span>,
              ...week.map((day) => {
            const selected = day.ymd === selectedYmd
            const isToday = day.ymd === todayYmd
            return (
              <button
                key={day.ymd}
                type="button"
                aria-label={`Show schedule for ${day.ymd}${(dayJobCounts.get(day.ymd) ?? 0) > 0 ? ` — ${dayJobCounts.get(day.ymd)} job${(dayJobCounts.get(day.ymd) ?? 0) === 1 ? "" : "s"}` : ""}`}
                aria-pressed={selected}
                onClick={() => setSelectedYmd(day.ymd)}
                style={{
                  border: 'none',
                  background: 'none',
                  cursor: 'pointer',
                  padding: '0.15rem 0',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 1,
                }}
              >
                <span
                  style={{
                    width: 32,
                    height: 32,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: '50%',
                    fontSize: '0.9375rem',
                    fontWeight: isToday || selected ? 700 : 400,
                    background: selected ? '#2563eb' : 'transparent',
                    color: selected
                      ? '#fff'
                      : day.inMonth
                        ? isToday
                          ? 'var(--text-link)'
                          : 'var(--text-strong)'
                        : 'var(--text-faint)',
                  }}
                >
                  {day.dayNum}
                </span>
                <span
                  aria-hidden="true"
                  style={{
                    height: 14,
                    lineHeight: '14px',
                    fontSize: '0.6875rem',
                    fontWeight: 600,
                    fontVariantNumeric: 'tabular-nums',
                    color: selected ? 'var(--text-link)' : 'var(--text-muted)',
                  }}
                >
                  {(dayJobCounts.get(day.ymd) ?? 0) > 0 ? dayJobCounts.get(day.ymd) : ''}
                </span>
              </button>
                )
              }),
            ]
          })}
        </div>
      </div>

      {/* Person filter */}
      {!selfUserId && dayPeople.length > 1 ? (
        <div
          role="group"
          aria-label="Filter schedule by person"
          style={{
            display: 'flex',
            gap: 6,
            alignItems: 'center',
            overflowX: 'auto',
            padding: '0 0.75rem 0.5rem',
          }}
        >
          <button
            type="button"
            aria-pressed={personFilter.size === 0}
            onClick={() => setPersonFilter(new Set())}
            style={{
              flexShrink: 0,
              padding: '0.25rem 0.7rem',
              fontSize: '0.8125rem',
              fontWeight: 600,
              border: personFilter.size === 0 ? '1px solid #2563eb' : '1px solid var(--border-strong)',
              borderRadius: 999,
              background: personFilter.size === 0 ? '#2563eb' : 'var(--surface)',
              color: personFilter.size === 0 ? '#fff' : 'var(--text-700)',
              cursor: 'pointer',
            }}
          >
            Everyone
          </button>
          {dayPeople.map((p) => {
            const active = personFilter.has(p.id)
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={active}
                onClick={() => togglePerson(p.id)}
                style={{
                  flexShrink: 0,
                  padding: '0.25rem 0.7rem',
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  border: active ? '1px solid #2563eb' : '1px solid var(--border-strong)',
                  borderRadius: 999,
                  background: active ? 'var(--bg-blue-tint)' : 'var(--surface)',
                  color: active ? 'var(--text-blue-700)' : 'var(--text-700)',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {p.name}
              </button>
            )
          })}
        </div>
      ) : null}

      {/* Agenda */}
      <div
        style={{
          background: 'var(--bg-subtle)',
          padding: '0.5rem 0.75rem',
          fontSize: '0.9375rem',
          fontWeight: 700,
          color: 'var(--text-strong)',
        }}
      >
        {dispatchModeAgendaHeading(selectedYmd, todayYmd)}
      </div>
      {loading ? (
        <p style={{ margin: 0, padding: '1rem 0.75rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
          Loading schedule…
        </p>
      ) : error ? (
        // Reads are idempotent: when the signal returns the agenda refetches by itself (J2-F3).
        <OfflineRetryPanel
          failure={error}
          onRetry={() => loadDay(selectedYmd)}
          surface="dispatch-schedule"
          idempotent
          busy={loading}
          style={{ padding: '1rem 0.75rem' }}
        />
      ) : visibleBlocks.length === 0 ? (
        <EmptyState compact {...dayEmpty} />
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {visibleBlocks.map((b) => {
            const durationMin = Math.max(
              0,
              timeInputToMinutesSafe(b.timeEnd) - timeInputToMinutesSafe(b.timeStart),
            )
            const num = effectiveJobLedgerNumber(b.hcpNumber, b.clickNumber) || '—'
            const bidDay = blockBidDay(b)
            const pill = buildServiceTypeTradePill(b.serviceTypeName)
            const timeColumn = (
              <span style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 2, width: 74 }}>
                <span style={{ fontSize: '0.9375rem', fontWeight: 600, color: 'var(--text-strong)' }}>
                  {formatDispatchQuickTimeLabel(b.timeStart)}
                </span>
                <span style={{ fontSize: '0.8125rem', color: 'var(--text-faint)' }}>
                  {formatBlockDurationMinutes(durationMin)}
                  {canEditBlocks ? <span style={{ display: 'block', color: 'var(--text-link)', fontWeight: 600 }}>Edit time</span> : null}
                </span>
              </span>
            )
            const detailsColumn = (
              <span
                style={{
                  minWidth: 0,
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 2,
                  borderLeft: '2px solid var(--border-strong)',
                  paddingLeft: '0.65rem',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                  {pill ? (
                    <span aria-label={`Service type ${pill.label}`} style={{ ...pill.style, marginTop: 0, flexShrink: 0 }}>
                      {pill.label}
                    </span>
                  ) : null}
                  <span
                    style={{
                      fontWeight: 600,
                      fontSize: '0.9375rem',
                      color: 'var(--text-strong)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {closedJobs.has(b.jobId) ? <LockedJobText jobId={b.jobId} /> : bidDay ? <span title={`${num} · ${b.jobName}`}>{bidDay.title}</span> : `${num} · ${b.jobName}`}
                  </span>
                </span>
                {b.customerName ? (
                  <span style={{ fontSize: '0.875rem', color: 'var(--text-600)' }}>{b.customerName}</span>
                ) : null}
                {b.jobAddress ? (
                  <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{b.jobAddress}</span>
                ) : null}
                {isMobile ? (
                  <span style={{ fontSize: '0.8125rem', color: 'var(--text-blue-700)', fontWeight: 600 }}>
                    {b.assigneeName}
                  </span>
                ) : null}
              </span>
            )
            const assigneeColumn = !isMobile ? (
              <span
                style={{
                  flexShrink: 0,
                  alignSelf: 'center',
                  fontSize: '0.875rem',
                  color: 'var(--text-blue-700)',
                  fontWeight: 600,
                  maxWidth: '10rem',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {b.assigneeName}
              </span>
            ) : null
            return (
              <li key={b.id} style={{ borderBottom: '1px solid var(--border)' }}>
                {canEditBlocks ? (
                  <div style={{ display: 'flex', width: '100%', alignItems: 'stretch', background: 'var(--surface)' }}>
                    <button
                      type="button"
                      onClick={() => openEditBlock(b)}
                      aria-label={`Edit time for ${num} · ${b.jobName}`}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        flexShrink: 0,
                        padding: '0.7rem 0.75rem',
                        border: 'none',
                        background: 'transparent',
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      {timeColumn}
                    </button>
                    <button
                      type="button"
                      data-dispatch-mode-block={b.id}
                      onClick={() => setSheetBlock(b)}
                      aria-label={`Open the job, note, move or remove — ${num} · ${b.jobName}`}
                      style={{
                        display: 'flex',
                        flex: 1,
                        alignItems: 'flex-start',
                        gap: '0.75rem',
                        padding: '0.7rem 0.75rem 0.7rem 0',
                        border: 'none',
                        background: 'transparent',
                        cursor: 'pointer',
                        textAlign: 'left',
                        minWidth: 0,
                      }}
                    >
                      {detailsColumn}
                      {assigneeColumn}
                    </button>
                    {b.sharedBlockGroupId ? (
                      <button
                        type="button"
                        onClick={() => setCrewGroupId(b.sharedBlockGroupId)}
                        aria-label={`Linked crew of ${crewCountByGroupId.get(b.sharedBlockGroupId) ?? 1} — view and manage`}
                        title="Linked crew — view and manage"
                        style={{
                          alignSelf: 'center',
                          flexShrink: 0,
                          margin: '0 0.6rem 0 0',
                          padding: '0.25rem 0.5rem',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          border: '1px solid #2563eb',
                          borderRadius: 999,
                          background: 'var(--surface)',
                          color: 'var(--text-blue-700)',
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        ⛓ {crewCountByGroupId.get(b.sharedBlockGroupId) ?? 1}
                      </button>
                    ) : null}
                  </div>
                ) : (
                  <div style={{ display: 'flex', width: '100%', alignItems: 'stretch', background: 'var(--surface)' }}>
                    <button
                      type="button"
                      onClick={() => (bidDay ? setBidDayOpen({ day: bidDay, block: b }) : jobDetailModal?.openJobDetail({ jobId: b.jobId }))}
                      aria-label={bidDay ? `Show the bids of the day, ${bidDay.title}` : `Open job detail for ${num} · ${b.jobName}`}
                      style={{
                        display: 'flex',
                        flex: 1,
                        alignItems: 'flex-start',
                        gap: '0.75rem',
                        padding: '0.7rem 0.75rem',
                        border: 'none',
                        background: 'transparent',
                        cursor: 'pointer',
                        textAlign: 'left',
                        minWidth: 0,
                      }}
                    >
                      {timeColumn}
                      {detailsColumn}
                      {assigneeColumn}
                    </button>
                    {b.sharedBlockGroupId ? (
                      <button
                        type="button"
                        onClick={() => setCrewGroupId(b.sharedBlockGroupId)}
                        aria-label={`Linked crew of ${crewCountByGroupId.get(b.sharedBlockGroupId) ?? 1} — view`}
                        title="Linked crew — view"
                        style={{
                          alignSelf: 'center',
                          flexShrink: 0,
                          margin: '0 0.6rem 0 0',
                          padding: '0.25rem 0.5rem',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          border: '1px solid #2563eb',
                          borderRadius: 999,
                          background: 'var(--surface)',
                          color: 'var(--text-blue-700)',
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        ⛓ {crewCountByGroupId.get(b.sharedBlockGroupId) ?? 1}
                      </button>
                    ) : null}
                  </div>
                )}
                {/* Job accounts at the counter (v2.3424): a sibling of the block's buttons — a button may not nest a button. */}
                {jobAccountStrips.byJob.get(b.jobId)?.length ? (
                  <div style={{ padding: '0 0.75rem 0.55rem calc(74px + 0.65rem + 0.75rem)', background: 'var(--surface)' }}>
                    <JobAccountsStrip
                      jobId={b.jobId}
                      jobLabel={jobTitleByJobId.get(b.jobId) ?? b.jobName}
                      jobAddress={b.jobAddress}
                      entries={jobAccountStrips.byJob.get(b.jobId)}
                      onChanged={jobAccountStrips.reload}
                      compact
                    />
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}
      {canQuickAssign ? (
        <button
          type="button"
          onClick={() => setQuickAssignOpen(true)}
          aria-label="Assign work — pick a job, people, and a time"
          title="Assign work"
          style={{
            position: 'fixed',
            right: 16,
            bottom: 'calc(76px + env(safe-area-inset-bottom))',
            width: 52,
            height: 52,
            borderRadius: '50%',
            border: 'none',
            background: '#2563eb',
            color: '#fff',
            fontSize: '1.6rem',
            lineHeight: 1,
            cursor: 'pointer',
            boxShadow: '0 4px 14px rgba(0,0,0,0.25)',
            zIndex: 1001,
          }}
        >
          +
        </button>
      ) : null}
      {bidDayOpen ? (
        <ScheduleBidDayWindow
          day={bidDayOpen.day}
          who={bidDayOpen.block.assigneeName}
          officeJobTitle={jobTitleByJobId.get(bidDayOpen.block.jobId) ?? bidDayOpen.block.jobName}
          onOpenJob={() => {
            const b = bidDayOpen.block
            setBidDayOpen(null)
            jobDetailModal?.openJobDetail({ jobId: b.jobId })
          }}
          onClose={() => setBidDayOpen(null)}
        />
      ) : null}
      {sheetBlock ? (
        <ScheduleBlockSheet
          title={blockBidDay(sheetBlock)?.title ?? jobTitleByJobId.get(sheetBlock.jobId) ?? sheetBlock.jobName}
          subtitle={[scheduleFormatWindow(sheetBlock.timeStart, sheetBlock.timeEnd), sheetBlock.assigneeName, sheetBlock.jobAddress].filter(Boolean).join(' · ')}
          note={sheetBlock.note ?? ''}
          onClose={() => setSheetBlock(null)}
          onOpenJob={() => {
            const b = sheetBlock
            const day = blockBidDay(b)
            setSheetBlock(null)
            if (day) setBidDayOpen({ day, block: b })
            else jobDetailModal?.openJobDetail({ jobId: b.jobId })
          }}
          onEditNote={() => {
            const b = sheetBlock
            setSheetBlock(null)
            openEditBlock(b)
          }}
          onMove={() => {
            const b = sheetBlock
            setSheetBlock(null)
            setMoveError(null)
            setMoveBlock(b)
          }}
          moveLabel="Move or reassign"
          moveHint="Pick the day and the person"
          onRemove={() => {
            const b = sheetBlock
            setSheetBlock(null)
            setDeleteBlockId(b.id)
          }}
        />
      ) : null}
      {moveBlock ? (
        <ScheduleDispatchMoveBlockSheet
          open
          title={jobTitleByJobId.get(moveBlock.jobId) ?? moveBlock.jobName}
          windowLabel={scheduleFormatWindow(moveBlock.timeStart, moveBlock.timeEnd)}
          sourceYmd={selectedYmd}
          sourceUserId={moveBlock.assigneeUserId}
          // The selected day's own week (v2.3895): the sheet's chips are cut for seven days — fourteen overlapped at phone width. Any other day is *Or pick a date*.
          visibleDayKeys={(weeks.find((w) => w.some((d) => d.ymd === selectedYmd)) ?? weeks[0] ?? []).map((d) => d.ymd)}
          people={crewRoster}
          saving={moveSaving}
          error={moveError}
          onClose={() => {
            if (moveSaving) return
            setMoveBlock(null)
            setMoveError(null)
          }}
          onSave={(target) => void saveMove(target)}
        />
      ) : null}
      <LinkedScheduleGroupModal
        open={crewGroupId != null}
        onClose={() => setCrewGroupId(null)}
        groupId={crewGroupId}
        getJobDisplayTitle={(jobId) => jobTitleByJobId.get(jobId) ?? 'Job'}
        canManage={canEditBlocks}
        addPeople={crewRoster}
        onChanged={refreshAfterMutation}
      />
      {canQuickAssign ? (
        <QuickAssignSheet
          open={quickAssignOpen}
          onClose={() => setQuickAssignOpen(false)}
          initialYmd={selectedYmd}
          onScheduled={handleQuickAssignScheduled}
        />
      ) : null}
      {editBlock ? (
        <ScheduleDispatchAddBlockModal
          open
          mode="edit"
          jobTitle={`${effectiveJobLedgerNumber(editBlock.block.hcpNumber, editBlock.block.clickNumber) || '—'} · ${editBlock.block.jobName}`}
          personLabel={editBlock.block.assigneeName}
          workDate={selectedYmd}
          timeStart={editBlock.timeStart}
          timeEnd={editBlock.timeEnd}
          note={editBlock.note}
          saving={editSaving}
          error={editError}
          onClose={closeEditBlock}
          onChangeStart={(v) => setEditBlock((p) => (p ? { ...p, timeStart: v } : p))}
          onChangeEnd={(v) => setEditBlock((p) => (p ? { ...p, timeEnd: v } : p))}
          onChangeNote={(v) => setEditBlock((p) => (p ? { ...p, note: v } : p))}
          newWorkDate={editBlock.workDate}
          onChangeWorkDate={(v) => setEditBlock((p) => (p ? { ...p, workDate: v } : p))}
          onSave={() => void saveEditBlock()}
          onRemove={canEditBlocks ? requestDeleteBlock : undefined}
        />
      ) : null}
      <RemoveScheduleBlockConfirmModal
        open={deleteBlockId != null}
        busy={deleteBlockBusy}
        onCancel={() => {
          if (deleteBlockBusy) return
          setDeleteBlockId(null)
        }}
        onConfirm={() => void confirmDeleteBlock()}
      />
    </div>
  )
}
