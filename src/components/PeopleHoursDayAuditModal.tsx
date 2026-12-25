import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { batchWords } from '../lib/batchWords'
import { formatErrorMessage, withSupabaseRetry } from '../utils/errorHandling'
import {
  type MergedCrewMapRow,
  type UnifiedAssignment,
  formatAssignmentLabel,
  type JobDetails,
  type BidDetails,
} from '../utils/crewAssignments'
import { classifyDayLinkSessions, crewLinkButtonLabel, dayLinkState, dayLinkSuccessMessage } from '../lib/crewAssignSessionLinkPlan'
import { linkClockSessionsToPick, partialLinkMessage } from '../lib/linkClockSessionsToPick'
import type { UnifiedSearchResult } from '../utils/unifiedJobBidSearch'
import { UnifiedSearchResultRow } from './search/UnifiedSearchResultRow'
import { useJobBidSearchEvidence } from '../hooks/useJobBidSearchEvidence'
import { ClockSessionEditSplitModal } from './ClockSessionEditSplitModal'
import { AssignSessionJobPopover } from './clock-sessions/AssignSessionJobPopover'
import { useLedgerPrefixMap } from '../contexts/LedgerDisplayPrefixContext'
import { formatBidLedgerShortLine, formatJobLedgerShortLine } from '../lib/ledgerDisplayPrefixes'
import { approveClockSessions, heldFromApproveResult } from '../lib/approveClockSessions'
import { describeHeld, splitForApproveAll, typedStampsVersion } from '../lib/clock/typedHours'
import { useTypedStamps } from '../hooks/useTypedStamps'
import { TypedHoldNote, TypedHoursStamp } from './clock/TypedHoursStamp'
import { useIntervalNowMs } from '../hooks/useIntervalNowMs'
import { usePersonDayScheduleData } from '../hooks/usePersonDayScheduleData'
import { blocksToSegments } from '../lib/quickfillScheduleSegments'
import { clockSessionsToDispatchSecondaryBands } from '../lib/clockSessionsToDispatchSecondaryBands'
import { QuickfillScheduleUserRow } from './schedule/QuickfillScheduleUserRow'
import { scheduleFormatWindow } from '../lib/jobScheduleChicago'
import { formatScheduleDispatchHubJobTitle } from '../lib/scheduleDispatchHub'
import { companyWeekStartSundayContaining, getDefaultWeekRange, formatDenverTimeOnly } from '../utils/dateUtils'
import { phoneSafeMinWidth } from '../lib/stickyModalHeaderStyle'
import { useNarrowViewport640 } from '../hooks/useNarrowViewport640'
import { PeopleHoursReasonChip } from './people/PeopleHoursReasonChip'
import { fetchOverheadOfficeJobLedgerIdFromAppSettings } from '../lib/overheadOfficeJobSettings'

/** What the job/bid search hands back when a row is picked. */
type CrewPick =
  | { type: 'job'; id: string; hcp_number: string; click_number: string; job_name: string; job_address: string; service_type_id?: string | null }
  | { type: 'bid'; id: string; bid_number: string; project_name: string; address: string; service_type_id?: string | null }

type ClockSessionRow = {
  id: string
  user_id: string
  clocked_in_at: string
  clocked_out_at: string | null
  work_date: string
  notes: string | null
  job_ledger_id: string | null
  bid_id: string | null
  approved_at: string | null
}

function clockSessionDurationSeconds(s: { clocked_in_at: string; clocked_out_at: string | null }, nowMs: number): number {
  const inMs = new Date(s.clocked_in_at).getTime()
  const outMs = s.clocked_out_at ? new Date(s.clocked_out_at).getTime() : nowMs
  return Math.max(0, Math.floor((outMs - inMs) / 1000))
}

function formatHmsTotal(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const sec = Math.floor(seconds % 60)
  return [h, m, sec].map((n) => String(n).padStart(2, '0')).join(':')
}

function getAssignmentKey(a: UnifiedAssignment): string {
  return `${a.type}:${a.id}`
}

type Props = {
  personName: string
  workDate: string
  onClose: () => void
  initialCrewRow: MergedCrewMapRow | null
  canEditCrewJobs?: boolean
  /** Full map `${work_date}:${person_name}` → row; used for crew-lead edit predicates. */
  crewJobsByDatePerson?: Record<string, MergedCrewMapRow>
  /** Reserved for future (e.g. recent/common jobs); passed through from parent for consistency. */
  hoursDateStart?: string
  hoursDateEnd?: string
  onCrewSaved?: () => void
  showToast?: (message: string, variant?: 'success' | 'error' | 'warning' | 'info') => void
}

export function PeopleHoursDayAuditModal({
  personName,
  workDate,
  onClose,
  initialCrewRow,
  canEditCrewJobs = false,
  crewJobsByDatePerson = {},
  onCrewSaved,
  showToast,
}: Props) {
  const prefixMap = useLedgerPrefixMap()
  // A phone (punch list #523) cannot hover: a chip says its reason when pressed, and a note is drawn whole.
  const phone = useNarrowViewport640()
  const [sessions, setSessions] = useState<ClockSessionRow[]>([])
  const [sessionsLoading, setSessionsLoading] = useState(true)
  const [sessionsFetchError, setSessionsFetchError] = useState<string | null>(null)
  const [sessionsUserMissing, setSessionsUserMissing] = useState(false)
  const [resolvedClockUserId, setResolvedClockUserId] = useState<string | null>(null)
  const [jobDetailsMap, setJobDetailsMap] = useState<Record<string, JobDetails>>({})
  const [bidDetailsMap, setBidDetailsMap] = useState<Record<string, BidDetails>>({})

  const [isEditMode, setIsEditMode] = useState(false)
  /** v2.2966: a link / clear write in flight (the crew tables are never written by hand here). */
  const [linking, setLinking] = useState(false)
  /** Overhead Office job id — lets the assignments panel badge Office rows (they never count toward field allocation). */
  const [officeJobLedgerId, setOfficeJobLedgerId] = useState<string | null>(null)
  const [crewResyncing, setCrewResyncing] = useState(false)

  const [jobSearchOpen, setJobSearchOpen] = useState(false)
  const [jobSearchText, setJobSearchText] = useState('')
  const [jobSearchResults, setJobSearchResults] = useState<UnifiedSearchResult[]>([])
  const { jobEvidence, bidEvidence, evidenceMode } = useJobBidSearchEvidence(jobSearchResults)

  const [clockEditSession, setClockEditSession] = useState<ClockSessionRow | null>(null)
  const [clockCreateOpen, setClockCreateOpen] = useState(false)
  /** Per-session approving state — keyed by clock_sessions.id (also used for bulk approve when not single-row). */
  const [approvingSessionIds, setApprovingSessionIds] = useState<Set<string>>(() => new Set())

  const fetchGenRef = useRef(0)

  const crewKey = `${workDate}:${personName}`
  const rowFromMap = useMemo(
    () =>
      crewJobsByDatePerson[crewKey] ??
      initialCrewRow ?? { unifiedAssignments: [] },
    [crewJobsByDatePerson, crewKey, initialCrewRow]
  )

  /** The day's split as the sync trigger wrote it (or a legacy hand-entered row — see `dayState`). */
  const draftRow: MergedCrewMapRow = rowFromMap
  /** v2.2966: no-clock | link | locked for this person-day, from the live session rows. */
  const dayState = useMemo(() => dayLinkState(classifyDayLinkSessions(sessions)), [sessions])

  const refreshSessions = useCallback(() => {
    const gen = ++fetchGenRef.current
    setSessionsLoading(true)
    setSessionsFetchError(null)
    setSessionsUserMissing(false)
    setResolvedClockUserId(null)

    void (async () => {
      try {
        const userRes = await supabase.from('users').select('id').eq('name', personName).maybeSingle()
        if (gen !== fetchGenRef.current) return
        const userId = (userRes.data as { id: string } | null)?.id ?? null

        let rows: ClockSessionRow[] = []
        let clockErr: string | null = null
        if (!userId) {
          setSessionsUserMissing(true)
        } else {
          if (gen === fetchGenRef.current) {
            setResolvedClockUserId(userId)
          }
          try {
            const data = await withSupabaseRetry(
              async () =>
                supabase
                  .from('clock_sessions')
                  .select('id, user_id, clocked_in_at, clocked_out_at, work_date, notes, job_ledger_id, bid_id, approved_at')
                  .eq('user_id', userId)
                  .eq('work_date', workDate)
                  .is('rejected_at', null)
                  .is('revoked_at', null)
                  .order('clocked_in_at', { ascending: true }),
              'PeopleHoursDayAuditModal clock_sessions'
            )
            if (gen !== fetchGenRef.current) return
            rows = (data ?? []) as ClockSessionRow[]
          } catch (e: unknown) {
            if (gen !== fetchGenRef.current) return
            clockErr = formatErrorMessage(e)
            rows = []
          }
        }

        const jobIds = new Set<string>()
        const bidIds = new Set<string>()
        for (const r of rows) {
          if (r.job_ledger_id) jobIds.add(r.job_ledger_id)
          if (r.bid_id) bidIds.add(r.bid_id)
        }
        const unified = initialCrewRow?.unifiedAssignments ?? []
        for (const a of unified) {
          if (a.type === 'job') jobIds.add(a.id)
          else bidIds.add(a.id)
        }

        const jobMap: Record<string, JobDetails> = {}
        const bidMap: Record<string, BidDetails> = {}

        if (jobIds.size > 0) {
          try {
            const list = await withSupabaseRetry(
              async () => {
                const r = await supabase.rpc('get_jobs_ledger_by_ids', { p_job_ids: [...jobIds] })
                return r as {
                  data: Array<{
                    id: string
                    hcp_number: string
                    click_number: string
                    job_name: string
                    job_address: string
                    service_type_id: string | null
                  }> | null
                  error: { message: string } | null
                }
              },
              'PeopleHoursDayAuditModal job labels'
            )
            if (gen !== fetchGenRef.current) return
            for (const j of list ?? []) {
              jobMap[j.id] = {
                hcp_number: j.hcp_number ?? '',
                click_number: j.click_number ?? '',
                job_name: j.job_name ?? '',
                job_address: j.job_address ?? '',
                service_type_id: j.service_type_id,
              }
            }
          } catch {
            if (gen !== fetchGenRef.current) return
          }
        }

        if (bidIds.size > 0) {
          try {
            const list = await withSupabaseRetry(
              async () => {
                const r = await supabase.rpc('get_bids_by_ids', { p_bid_ids: [...bidIds] })
                return r as {
                  data: Array<{
                    id: string
                    bid_number: string
                    project_name: string
                    address: string
                    service_type_id: string | null
                  }> | null
                  error: { message: string } | null
                }
              },
              'PeopleHoursDayAuditModal bid labels'
            )
            if (gen !== fetchGenRef.current) return
            for (const b of list ?? []) {
              bidMap[b.id] = {
                bid_number: b.bid_number ?? '',
                project_name: b.project_name ?? '',
                address: b.address ?? '',
                service_type_id: b.service_type_id,
              }
            }
          } catch {
            if (gen !== fetchGenRef.current) return
          }
        }

        if (gen !== fetchGenRef.current) return
        setSessions(rows)
        setSessionsFetchError(clockErr)
        setJobDetailsMap(jobMap)
        setBidDetailsMap(bidMap)
        setSessionsLoading(false)
      } catch (e: unknown) {
        if (gen !== fetchGenRef.current) return
        setSessionsFetchError(formatErrorMessage(e))
        setSessions([])
        setResolvedClockUserId(null)
        setSessionsLoading(false)
      }
    })()
  }, [personName, workDate, initialCrewRow])

  useEffect(() => {
    refreshSessions()
  }, [refreshSessions])

  useEffect(() => {
    const t = setTimeout(() => {
      if (jobSearchOpen && jobSearchText !== undefined) {
        const q = jobSearchText.trim()
        Promise.all([
          supabase.rpc('search_jobs_ledger', { search_text: q }),
          supabase.rpc('search_bids_for_clock', { p_search_text: q }),
        ]).then(([jobsRes, bidsRes]) => {
          const jobs = (jobsRes.data ?? []) as Array<{
            id: string
            hcp_number: string
            click_number: string
            job_name: string
            job_address: string
            service_type_id: string | null
            service_type_name?: string | null
          }>
          const bidsRaw = (bidsRes.data ?? []) as Array<{
            id: string
            bid_number?: string
            project_name: string
            address: string
            customer_name?: string
            service_type_name?: string
            service_type_id: string | null
          }>
          const merged: UnifiedSearchResult[] = [
            ...jobs.map((j) => ({ source: 'job' as const, ...j })),
            ...bidsRaw.map((b) => ({ source: 'bid' as const, ...b, bid_number: b.bid_number ?? '', customer_name: b.customer_name ?? '' })),
          ]
          setJobSearchResults(merged)
        })
      }
    }, 300)
    return () => clearTimeout(t)
  }, [jobSearchOpen, jobSearchText])

  function exitEditMode() {
    setIsEditMode(false)
    setJobSearchOpen(false)
    setJobSearchText('')
    setJobSearchResults([])
    setClockEditSession(null)
    setClockCreateOpen(false)
  }

  function handleHeaderEditToggle() {
    if (isEditMode) {
      exitEditMode()
      return
    }
    setIsEditMode(true)
  }

  function pickLabel(item: CrewPick): string {
    return item.type === 'job'
      ? formatAssignmentLabel('job', { hcp_number: item.hcp_number, click_number: item.click_number, job_name: item.job_name, job_address: item.job_address, service_type_id: item.service_type_id ?? null }, prefixMap)
      : formatAssignmentLabel('bid', { bid_number: item.bid_number, project_name: item.project_name, address: item.address, service_type_id: item.service_type_id ?? null }, prefixMap)
  }

  /**
   * v2.2966: the day's job pick goes on the clock sessions — every closed session
   * with no job or bid yet. Approved ones fire the sync trigger and the split
   * updates now; pending ones carry the link into approval. The crew tables are
   * never written by hand: no session, no split.
   */
  async function linkDaySessions(item: CrewPick) {
    if (!canEditCrewJobs || linking) return
    const cls = classifyDayLinkSessions(sessions)
    const state = dayLinkState(cls)
    if (state.kind !== 'link') {
      showToast?.(
        state.kind === 'no-clock'
          ? 'No clock session on this day — there is no split without a clock session.'
          : 'Every session this day already has a job or bid — change one with its Assign control, or split it.',
        'warning',
      )
      return
    }
    if (item.type === 'job') {
      setJobDetailsMap((prev) => ({
        ...prev,
        [item.id]: { hcp_number: item.hcp_number, click_number: item.click_number, job_name: item.job_name, job_address: item.job_address, service_type_id: item.service_type_id ?? null },
      }))
    } else {
      setBidDetailsMap((prev) => ({
        ...prev,
        [item.id]: { bid_number: item.bid_number, project_name: item.project_name, address: item.address, service_type_id: item.service_type_id ?? null },
      }))
    }
    setJobSearchOpen(false)
    setJobSearchText('')
    setJobSearchResults([])
    setLinking(true)
    const { updated, error } = await linkClockSessionsToPick(state.unlinkedIds, item)
    setLinking(false)
    if (error) {
      showToast?.(`Could not link ${personName}'s sessions: ${error}`, 'error')
      return
    }
    if (updated < state.unlinkedIds.length) {
      showToast?.(partialLinkMessage(personName, updated, state.unlinkedIds.length), 'warning')
      if (updated === 0) return
    } else {
      showToast?.(dayLinkSuccessMessage(cls, updated, pickLabel(item)), 'success')
    }
    refreshSessions()
    onCrewSaved?.()
  }

  /**
   * Approve one or more pending clock sessions and refresh the modal.
   *
   * The server-side `approve_clock_sessions` RPC also runs `sync_crew_jobs_from_clock(person, date)`
   * for any session that had a `job_ledger_id`, so after this call returns the audit modal's
   * "Job / bid assignments" panel and the parent Quickfill list will both show the new attribution
   * (parent picks it up via `onCrewSaved`, which re-runs `loadAll` and the unallocated-rows compute).
   */
  async function handleApproveSessions(sessionIds: string[]): Promise<void> {
    if (!canEditCrewJobs) return
    if (sessionIds.length === 0) return
    setApprovingSessionIds((prev) => {
      const next = new Set(prev)
      for (const id of sessionIds) next.add(id)
      return next
    })
    const { data, error } = await approveClockSessions(sessionIds)
    setApprovingSessionIds((prev) => {
      const next = new Set(prev)
      for (const id of sessionIds) next.delete(id)
      return next
    })
    if (error) {
      showToast?.(error.message, 'error')
      return
    }
    const row = data?.[0]
    if (row?.error_message) {
      showToast?.(row.error_message, 'error')
      return
    }
    const { heldOwn, heldTyped } = heldFromApproveResult(data)
    const held = describeHeld(heldOwn, heldTyped)
    showToast?.(
      `Approved ${row?.approved_count ?? sessionIds.length} session${
        (row?.approved_count ?? sessionIds.length) === 1 ? '' : 's'
      }.${held ? ` ${held}` : ''}`,
      held ? 'warning' : 'success',
    )
    reloadTypedStamps()
    refreshSessions()
    onCrewSaved?.()
  }

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const id = await fetchOverheadOfficeJobLedgerIdFromAppSettings()
        if (!cancelled) setOfficeJobLedgerId(id)
      } catch {
        // Badge-only data — the panel just skips the Office badge on failure.
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  /**
   * Rebuild this day's crew assignments from its approved clock sessions —
   * the same server-side sync that approval runs. One-click repair when the
   * crew row has drifted from where the person actually clocked (e.g. a
   * manual save left it on Office while the approved session is on a job).
   */
  async function handleResyncCrewFromClock() {
    if (!canEditCrewJobs || crewResyncing) return
    setCrewResyncing(true)
    try {
      const jobs = await supabase.rpc('sync_crew_jobs_from_clock', {
        p_person_name: personName,
        p_work_date: workDate,
      })
      if (jobs.error) throw new Error(jobs.error.message)
      const bids = await supabase.rpc('sync_crew_bids_from_clock', {
        p_person_name: personName,
        p_work_date: workDate,
      })
      if (bids.error) throw new Error(bids.error.message)
    } catch (e: unknown) {
      showToast?.(formatErrorMessage(e), 'error')
      setCrewResyncing(false)
      return
    }
    setCrewResyncing(false)
    onCrewSaved?.()
    showToast?.('Crew assignments re-synced from approved clock sessions.', 'success')
  }

  /**
   * v2.2966: the only crew-table write left — empties a hand-entered split on a
   * day that has no clock session (a row the sync trigger would never rewrite).
   * Removes a split; never creates one.
   */
  async function clearManualCrewRow() {
    if (!canEditCrewJobs || linking) return
    if (dayLinkState(classifyDayLinkSessions(sessions)).kind !== 'no-clock') return
    setLinking(true)
    try {
      await withSupabaseRetry(
        async () => {
          const r = await supabase
            .from('people_crew_jobs')
            .upsert({ work_date: workDate, person_name: personName, job_assignments: [] }, { onConflict: 'work_date,person_name' })
          return r as { data: unknown; error: { message: string } | null }
        },
        'PeopleHoursDayAuditModal clear people_crew_jobs'
      )
      await withSupabaseRetry(
        async () => {
          const r = await supabase
            .from('people_crew_bids')
            .upsert({ work_date: workDate, person_name: personName, bid_assignments: [] }, { onConflict: 'work_date,person_name' })
          return r as { data: unknown; error: { message: string } | null }
        },
        'PeopleHoursDayAuditModal clear people_crew_bids'
      )
    } catch (e: unknown) {
      showToast?.(formatErrorMessage(e), 'error')
      setLinking(false)
      return
    }
    setLinking(false)
    onCrewSaved?.()
    showToast?.('Hand-entered split cleared — the hours stay unassigned until a session is approved and linked.', 'success')
  }

  const dateLabel = useMemo(() => {
    try {
      return new Date(workDate + 'T12:00:00').toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    } catch {
      return workDate
    }
  }, [workDate])

  const onDispatchDataError = useCallback(
    (message: string, variant: 'error' | 'warning') => {
      showToast?.(message, variant)
    },
    [showToast],
  )

  /** Closed, unapproved sessions that already link to a job or bid — the audit-relevant set: approving any of these auto-creates the people_crew_jobs / people_crew_bids row that drives "Job / bid assignments" and Quickfill's Unassigned-field-time list. */
  const pendingLinkedSessions = useMemo(
    () =>
      sessions.filter(
        (s) =>
          s.clocked_out_at != null && !s.approved_at && (!!s.job_ledger_id || !!s.bid_id),
      ),
    [sessions],
  )

  // Typed hours (v2.4247): the stamp on each session, and the part of "Approve all" one press may take.
  const sessionIds = useMemo(() => sessions.map((s) => s.id), [sessions])
  const sessionsVersion = useMemo(() => typedStampsVersion(sessions), [sessions])
  const { stamps: typedStamps, reload: reloadTypedStamps } = useTypedStamps(sessionIds, sessionsVersion)
  const pendingLinkedSplit = useMemo(() => splitForApproveAll(pendingLinkedSessions.map((s) => s.id), typedStamps), [pendingLinkedSessions, typedStamps])
  const pendingLinkedPunchIds = pendingLinkedSplit.punchIds
  // The button says its count (punch list #184): the punches it approves, and the typed hours that wait on a second look.
  const approveAllWords = batchWords({
    verb: 'Approve',
    noun: 'punch',
    ready: pendingLinkedPunchIds.length,
    held: pendingLinkedSplit.typedIds.length + pendingLinkedSplit.heldIds.length,
    heldWhy: pendingLinkedSplit.heldIds.length === 0 ? { one: 'typed waits', many: 'typed wait' } : 'held',
  })

  /** Up to 2 distinct linked job/bid labels for the pending-approval banner; "+N more" suffix when more. */
  const pendingLinkedLabelSummary = useMemo(() => {
    if (pendingLinkedSessions.length === 0) return ''
    const labels: string[] = []
    const seen = new Set<string>()
    for (const s of pendingLinkedSessions) {
      let label: string | null = null
      if (s.job_ledger_id) {
        const j = jobDetailsMap[s.job_ledger_id]
        label = j
          ? formatJobLedgerShortLine(prefixMap, j.service_type_id ?? null, j.hcp_number, j.job_name, j.click_number)
          : 'a job'
      } else if (s.bid_id) {
        const b = bidDetailsMap[s.bid_id]
        label = b
          ? formatBidLedgerShortLine(prefixMap, b.service_type_id ?? null, b.bid_number, b.project_name)
          : 'a bid'
      }
      if (!label) continue
      if (seen.has(label)) continue
      seen.add(label)
      labels.push(label)
    }
    if (labels.length === 0) return ''
    if (labels.length === 1) return labels[0]
    if (labels.length === 2) return `${labels[0]} and ${labels[1]}`
    return `${labels[0]}, ${labels[1]} and ${labels.length - 2} more`
  }, [pendingLinkedSessions, jobDetailsMap, bidDetailsMap, prefixMap])

  /** Empty state of the live (draft or persisted) crew assignment list — drives whether the pending-banner shows up under "Job / bid assignments". */
  const crewAssignmentsEmpty = (draftRow.unifiedAssignments?.length ?? 0) === 0

  const pendingApproveBanner =
    !sessionsUserMissing && crewAssignmentsEmpty && pendingLinkedSessions.length > 0 ? (
      <div
        style={{
          padding: '0.5rem 0.65rem',
          border: '1px solid var(--border-amber-soft)',
          background: 'var(--bg-amber-tint)',
          borderRadius: 6,
          fontSize: '0.8125rem',
          color: 'var(--text-amber-800)',
          marginBottom: '0.75rem',
          display: 'flex',
          flexWrap: 'wrap',
          gap: '0.4rem',
          alignItems: 'center',
        }}
      >
        <span>
          <strong>{pendingLinkedSessions.length}</strong> pending{' '}
          {pendingLinkedSessions.length === 1 ? 'session links' : 'sessions link'} to{' '}
          <strong>{pendingLinkedLabelSummary}</strong>. Approve{' '}
          {pendingLinkedSessions.length === 1 ? 'it' : 'them'} above to auto-assign these hours.
        </span>
        {canEditCrewJobs && pendingLinkedPunchIds.length > 1 ? (
          <button
            type="button"
            disabled={pendingLinkedPunchIds.every((id) => approvingSessionIds.has(id))}
            title={
              pendingLinkedPunchIds.length < pendingLinkedSessions.length
                ? 'Approves the punched sessions. Typed hours are approved one at a time, by someone other than who typed them.'
                : undefined
            }
            onClick={() => void handleApproveSessions(pendingLinkedPunchIds)}
            style={{
              marginLeft: 'auto',
              padding: '0.2rem 0.5rem',
              fontSize: '0.75rem',
              border: '1px solid #16a34a',
              borderRadius: 4,
              background: 'var(--bg-green-tint)',
              color: 'var(--text-green-700)',
              cursor: 'pointer',
            }}
          >
            {approveAllWords.button}
          </button>
        ) : null}
        {phone && canEditCrewJobs && pendingLinkedPunchIds.length > 1 && pendingLinkedPunchIds.length < pendingLinkedSessions.length ? (
          <span data-testid="day-audit-approve-all-note" style={{ flexBasis: '100%', fontSize: '0.75rem' }}>
            Approves the punched sessions. Typed hours are approved one at a time, by someone other than who typed them.
          </span>
        ) : null}
      </div>
    ) : null

  const dispatchData = usePersonDayScheduleData(
    resolvedClockUserId,
    resolvedClockUserId ? workDate : null,
    onDispatchDataError,
  )
  const dispatchNowMs = useIntervalNowMs(45_000)
  const dispatchSegments = useMemo(
    () => blocksToSegments(dispatchData.blocks, new Map(dispatchData.jobTitleById)),
    [dispatchData.blocks, dispatchData.jobTitleById],
  )
  const dispatchSecondaryBands = useMemo(
    () =>
      clockSessionsToDispatchSecondaryBands(
        dispatchData.sessions,
        workDate,
        dispatchNowMs,
        new Map(dispatchData.jobTitleById),
        new Map(dispatchData.bidTitleById),
      ),
    [
      dispatchData.sessions,
      workDate,
      dispatchNowMs,
      dispatchData.jobTitleById,
      dispatchData.bidTitleById,
    ],
  )
  const scheduleDispatchHref = useMemo(() => {
    const weekStart = companyWeekStartSundayContaining(workDate) ?? getDefaultWeekRange().start
    return `/schedule-dispatch?week=${encodeURIComponent(weekStart)}&day=${encodeURIComponent(workDate)}`
  }, [workDate])

  return (
    <div style={{ position: 'fixed', padding: 'calc(1rem + env(safe-area-inset-top, 0px)) 1rem calc(1rem + env(safe-area-inset-bottom, 0px))', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1002 }}>
      {clockEditSession && (
        <ClockSessionEditSplitModal
          session={{
            id: clockEditSession.id,
            user_id: clockEditSession.user_id,
            clocked_in_at: clockEditSession.clocked_in_at,
            clocked_out_at: clockEditSession.clocked_out_at,
            work_date: clockEditSession.work_date,
            notes: clockEditSession.notes,
            job_ledger_id: clockEditSession.job_ledger_id,
            bid_id: clockEditSession.bid_id,
            approved_at: clockEditSession.approved_at,
          }}
          onClose={() => setClockEditSession(null)}
          onSaved={() => {
            setClockEditSession(null)
            refreshSessions()
          }}
          showToast={showToast}
          zIndex={1110}
        />
      )}
      {clockCreateOpen && resolvedClockUserId && (
        <ClockSessionEditSplitModal
          createFor={{ userId: resolvedClockUserId, workDate }}
          dayLocked
          onClose={() => setClockCreateOpen(false)}
          onSaved={() => {
            setClockCreateOpen(false)
            refreshSessions()
          }}
          showToast={showToast}
          zIndex={1110}
        />
      )}
      <div
        style={{ background: 'var(--surface)', padding: phone ? '1rem' : '1.5rem', borderRadius: 8, minWidth: phoneSafeMinWidth(400), boxSizing: 'border-box', maxWidth: phone ? '100%' : '90%', maxHeight: 'min(90vh, 100%)', overflow: 'auto' }}
        data-pay-window
        role="dialog"
        aria-labelledby="hours-day-audit-title"
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem', marginBottom: '0.35rem' }}>
          <h3 id="hours-day-audit-title" style={{ margin: 0, fontSize: '1.125rem', flex: 1 }}>
            {personName} — {dateLabel}
          </h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
            {canEditCrewJobs ? (
              <button
                type="button"
                onClick={handleHeaderEditToggle}
                style={{ padding: '0.35rem 0.65rem', border: '1px solid #2563eb', borderRadius: 4, background: 'var(--bg-blue-tint)', color: 'var(--text-blue-700)', cursor: 'pointer', fontSize: '0.8125rem' }}
              >
                {isEditMode ? 'Done' : 'Edit'}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                exitEditMode()
                onClose()
              }}
              style={{ padding: '0.35rem 0.65rem', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--surface)', cursor: 'pointer', fontSize: '0.8125rem' }}
              aria-label="Close day audit"
            >
              Close
            </button>
          </div>
        </div>
        <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', margin: '0 0 1rem 0' }}>
          {isEditMode && canEditCrewJobs
            ? 'Editing — a job pick goes on the day\u2019s clock sessions and the split follows; clock changes apply when you confirm in the clock dialog.'
            : canEditCrewJobs
              ? 'Click Edit to change assignments or sessions.'
              : 'View only — you don\u2019t have permission to edit this day.'}
        </p>

        <div
          style={{
            marginBottom: '1rem',
            border: '1px solid var(--border)',
            borderRadius: 8,
            padding: '0.75rem',
            background: 'var(--bg-subtle)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.5rem',
              marginBottom: '0.5rem',
            }}
          >
            <span style={{ fontSize: '0.875rem', fontWeight: 500, color: 'var(--text-strong)' }}>Dispatch</span>
            <Link
              to={scheduleDispatchHref}
              onClick={() => {
                exitEditMode()
                onClose()
              }}
              style={{
                padding: '0.2rem 0.45rem',
                fontSize: '0.75rem',
                border: '1px solid #2563eb',
                borderRadius: 4,
                background: 'var(--bg-blue-tint)',
                color: 'var(--text-blue-700)',
                textDecoration: 'none',
                whiteSpace: 'nowrap',
                ...(phone ? { display: 'inline-flex', alignItems: 'center', minHeight: 44, boxSizing: 'border-box' as const } : null),
              }}
              title={`Open Schedule Dispatch for the week of ${dateLabel}`}
              aria-label={`Open Schedule Dispatch for ${personName} on ${dateLabel}`}
            >
              Open in Schedule Dispatch
            </Link>
          </div>
          {sessionsUserMissing ? (
            <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', margin: 0 }}>
              No login account linked to this name in Users — dispatch cannot be shown.
            </p>
          ) : !resolvedClockUserId || dispatchData.loading ? (
            <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>Loading…</p>
          ) : (
            <>
              <div style={{ background: 'var(--surface)', borderRadius: 6, border: '1px solid var(--border)', padding: '0.25rem 0.5rem', marginBottom: dispatchData.blocks.length > 0 ? '0.5rem' : 0 }}>
                <QuickfillScheduleUserRow
                  userId={resolvedClockUserId}
                  displayName={personName}
                  scheduleDayYmd={workDate}
                  segments={dispatchSegments}
                  secondaryBands={dispatchSecondaryBands}
                  showNameColumn={false}
                />
              </div>
              {dispatchData.blocks.length === 0 ? (
                <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', margin: 0 }}>
                  No dispatch blocks for this day.
                </p>
              ) : (
                <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.8125rem', color: 'var(--text-700)', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                  {dispatchData.blocks.map((b) => {
                    const jobLabel =
                      dispatchData.jobTitleById.get(b.job_id ?? `bid:${b.bid_id ?? ''}`) ??
                      formatScheduleDispatchHubJobTitle(null, null)
                    const note = (b.note ?? '').trim()
                    return (
                      <li key={b.id} style={{ lineHeight: 1.35 }}>
                        <span style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--text-strong)', fontWeight: 500 }}>
                          {scheduleFormatWindow(b.time_start, b.time_end)}
                        </span>
                        <span style={{ color: 'var(--text-blue-700)', marginLeft: '0.4rem' }} title={jobLabel}>
                          {jobLabel}
                        </span>
                        {note ? (
                          <span style={{ color: 'var(--text-600)', marginLeft: '0.4rem' }} title={note}>
                            — {note}
                          </span>
                        ) : null}
                      </li>
                    )
                  })}
                </ul>
              )}
            </>
          )}
        </div>

        <div
          style={{
            marginBottom: '1rem',
            border: '1px solid var(--border)',
            borderRadius: 8,
            padding: '0.75rem',
            background: 'var(--bg-subtle)',
          }}
        >
          <div style={{ fontSize: '0.875rem', fontWeight: 500, marginBottom: '0.5rem', color: 'var(--text-strong)' }}>Clock sessions</div>
          {sessionsUserMissing && (
            <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', margin: 0 }}>
              No login account linked to this name in Users — clock sessions cannot be shown.
              {isEditMode ? ' Clock editing is unavailable.' : ''}
            </p>
          )}
          {sessionsFetchError && <p style={{ fontSize: '0.8125rem', color: 'var(--text-red-700)', margin: 0 }}>{sessionsFetchError}</p>}
          {sessionsLoading && <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>Loading…</p>}
          {!sessionsLoading && !sessionsUserMissing && !sessionsFetchError && sessions.length === 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '0.5rem' }}>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>No clock sessions for this day.</p>
              {isEditMode && canEditCrewJobs && resolvedClockUserId ? (
                <button
                  type="button"
                  onClick={() => {
                    setClockEditSession(null)
                    setClockCreateOpen(true)
                  }}
                  style={{
                    padding: '0.35rem 0.65rem',
                    fontSize: '0.8125rem',
                    border: '1px solid var(--border-strong)',
                    borderRadius: 4,
                    background: 'var(--surface)',
                    cursor: 'pointer',
                  }}
                >
                  Add session
                </button>
              ) : null}
            </div>
          )}
          {!sessionsLoading && sessions.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {sessions.map((s) => {
                const tIn = new Date(s.clocked_in_at)
                const tOut = s.clocked_out_at ? new Date(s.clocked_out_at) : null
                const nowMs = Date.now()
                const durSec = clockSessionDurationSeconds(s, nowMs)
                const notesRaw = (s.notes ?? '').trim()
                const notesDisplay = notesRaw.length > 80 ? `${notesRaw.slice(0, 77)}…` : notesRaw
                const job = s.job_ledger_id ? jobDetailsMap[s.job_ledger_id] : undefined
                const bid = s.bid_id ? bidDetailsMap[s.bid_id] : undefined
                let linkLabel: string | null = null
                if (s.job_ledger_id) {
                  linkLabel = job
                    ? formatJobLedgerShortLine(prefixMap, job.service_type_id ?? null, job.hcp_number, job.job_name, job.click_number)
                    : 'Job'
                } else if (s.bid_id) {
                  linkLabel = bid
                    ? formatBidLedgerShortLine(prefixMap, bid.service_type_id ?? null, bid.bid_number, bid.project_name)
                    : 'Bid'
                }
                const showClockEdit = isEditMode && canEditCrewJobs && !sessionsUserMissing && !!s.user_id
                const isApproved = !!s.approved_at
                const isClosed = s.clocked_out_at != null
                /** Only closed pending sessions can be approved (open sessions need clock-out first; matches approve_clock_sessions guard). */
                const canApprove =
                  canEditCrewJobs && !sessionsUserMissing && !isApproved && isClosed && !!s.user_id
                const isApproving = approvingSessionIds.has(s.id)
                const typedStamp = typedStamps.get(s.id)
                /**
                 * Per-row job/bid assignment is the canonical fix for "unallocated field time" when the
                 * session was clocked without selecting a job. Setting `clock_sessions.job_ledger_id`
                 * fires the `clock_sessions_sync_crew_assignments_after_job_bid` trigger (migration
                 * 20260402120000), which re-runs `sync_crew_jobs_from_clock` for this (person, date)
                 * — so for already-approved sessions the crew row updates immediately and the
                 * Quickfill Unassigned section drops the row on the next `onCrewSaved` refresh.
                 */
                const canAssignSessionJob =
                  canEditCrewJobs &&
                  !sessionsUserMissing &&
                  !!s.user_id &&
                  !s.job_ledger_id &&
                  !s.bid_id
                return (
                  <div
                    key={s.id}
                    style={{
                      fontSize: '0.8125rem',
                      padding: '0.45rem 0.5rem',
                      background: 'var(--surface)',
                      border: '1px solid var(--border)',
                      borderRadius: 6,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', alignItems: 'center', marginBottom: notesRaw ? '0.25rem' : 0 }}>
                      <span style={{ color: 'var(--text-700)' }}>
                        {formatDenverTimeOnly(tIn.getTime())}
                        {' → '}
                        {tOut ? formatDenverTimeOnly(tOut.getTime()) : 'Open'}
                      </span>
                      <span style={{ color: 'var(--text-muted)' }}>({formatHmsTotal(durSec)})</span>
                      {linkLabel && (
                        <span style={{ color: 'var(--text-blue-700)', fontWeight: 500 }} title={linkLabel}>
                          {linkLabel}
                        </span>
                      )}
                      <PeopleHoursReasonChip
                        reason={
                          isApproved
                            ? 'Approved — counts in payroll and crew assignments.'
                            : isClosed
                              ? 'Pending approval — does not count in payroll or crew assignments yet.'
                              : 'Open session (still clocked in).'
                        }
                        style={{
                          padding: '0.05rem 0.35rem',
                          fontSize: '0.6875rem',
                          fontWeight: 600,
                          letterSpacing: '0.02em',
                          textTransform: 'uppercase',
                          borderRadius: 4,
                          border: `1px solid ${isApproved ? '#16a34a' : isClosed ? '#d97706' : 'var(--border-strong)'}`,
                          background: isApproved ? 'var(--bg-green-tint)' : isClosed ? 'var(--bg-amber-tint)' : 'var(--bg-muted)',
                          color: isApproved ? 'var(--text-green-800)' : isClosed ? 'var(--text-amber-700)' : 'var(--text-700)',
                        }}
                      >
                        {isApproved ? 'Approved' : isClosed ? 'Pending' : 'Open'}
                      </PeopleHoursReasonChip>
                      {(showClockEdit || canApprove || canAssignSessionJob) ? (
                        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
                          {canAssignSessionJob ? (
                            <AssignSessionJobPopover
                              session={{ id: s.id, job_ledger_id: s.job_ledger_id, bid_id: s.bid_id }}
                              popoverZIndex={1110}
                              dispatchScheduleAssigneeUserId={s.user_id}
                              dispatchScheduleWorkDateYmd={workDate}
                              onSaved={() => {
                                refreshSessions()
                                onCrewSaved?.()
                                showToast?.('Job assigned to clock session.', 'success')
                              }}
                              onError={(msg) => showToast?.(msg, 'error')}
                            />
                          ) : null}
                          {canApprove && typedStamp?.hold ? (
                            <TypedHoldNote hold={typedStamp.hold} />
                          ) : canApprove ? (
                            <button
                              type="button"
                              disabled={isApproving}
                              onClick={() => void handleApproveSessions([s.id])}
                              title={
                                s.job_ledger_id || s.bid_id
                                  ? 'Approve this session — will auto-assign these hours to the linked job/bid.'
                                  : 'Approve this session.'
                              }
                              style={{
                                padding: '0.15rem 0.45rem',
                                fontSize: '0.75rem',
                                border: `1px solid ${isApproving ? 'var(--border-400)' : '#16a34a'}`,
                                borderRadius: 4,
                                background: isApproving ? 'var(--bg-muted)' : 'var(--bg-green-tint)',
                                color: isApproving ? 'var(--text-muted)' : 'var(--text-green-800)',
                                cursor: isApproving ? 'not-allowed' : 'pointer',
                              }}
                            >
                              {isApproving ? 'Approving…' : 'Approve'}
                            </button>
                          ) : null}
                          {showClockEdit ? (
                            <button
                              type="button"
                              onClick={() => setClockEditSession(s)}
                              style={{ padding: '0.15rem 0.45rem', fontSize: '0.75rem', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--surface)', cursor: 'pointer', ...(phone ? { minWidth: 44 } : null) }}
                            >
                              Edit
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                    {notesRaw ? (
                      <div style={phone ? { color: 'var(--text-600)', overflowWrap: 'anywhere' } : { color: 'var(--text-600)' }} title={notesRaw}>
                        {(phone ? notesRaw : notesDisplay) || '—'}
                      </div>
                    ) : null}
                    <TypedHoursStamp stamp={typedStamp} size="full" workDate={workDate} style={{ marginTop: '0.25rem' }} />
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div
          style={{
            marginBottom: '1rem',
            border: '1px solid var(--border)',
            borderRadius: 8,
            padding: '0.75rem',
            background: 'var(--bg-subtle)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.5rem' }}>
            <div style={{ fontSize: '0.875rem', fontWeight: 500, color: 'var(--text-strong)' }}>Job / bid assignments</div>
            {canEditCrewJobs ? (
              <button
                type="button"
                disabled={crewResyncing}
                onClick={() => void handleResyncCrewFromClock()}
                title="Rebuild this day's assignments from its approved clock sessions — fixes days where the assignment no longer matches where the person actually clocked."
                style={{
                  padding: '0.2rem 0.5rem',
                  fontSize: '0.75rem',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 4,
                  background: crewResyncing ? 'var(--bg-muted)' : 'var(--surface)',
                  color: crewResyncing ? 'var(--text-muted)' : 'var(--text-700)',
                  cursor: crewResyncing ? 'not-allowed' : 'pointer',
                  flexShrink: 0,
                }}
              >
                {crewResyncing ? 'Re-syncing…' : '↺ Re-sync from clock'}
              </button>
            ) : null}
          </div>
          {phone && canEditCrewJobs ? (
            <p data-testid="day-audit-resync-note" style={{ margin: '0 0 0.5rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              Re-sync from clock rebuilds this day’s assignments from its approved clock sessions.
            </p>
          ) : null}

          {pendingApproveBanner}

          {isEditMode && canEditCrewJobs ? (
            <>
              {(() => {
                const hasManualRow = dayState.kind === 'no-clock' && draftRow.unifiedAssignments.length > 0
                const smallButton = { padding: '0.2rem 0.5rem', borderRadius: 4, background: 'var(--surface)', fontSize: '0.8125rem' } as const
                return (
                  <div style={{ marginBottom: '1rem' }}>
                    <div style={{ marginBottom: '0.35rem', display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
                      <label style={{ fontSize: '0.875rem' }}>Assignments</label>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>from approved clock sessions — there is no split without one</span>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.35rem', marginBottom: '0.5rem' }}>
                      {hasManualRow ? (
                        <PeopleHoursReasonChip
                          reason="A hand-entered split with no clock session behind it. Clear it — the hours stay unassigned until a session is approved and linked."
                          style={{ display: 'inline-flex', alignItems: 'center', padding: '0.1rem 0.45rem', borderRadius: 999, background: 'var(--bg-muted)', color: 'var(--text-muted)', fontSize: '0.6875rem', fontWeight: 600, whiteSpace: 'nowrap', cursor: 'help' }}
                        >
                          manual · no clock
                        </PeopleHoursReasonChip>
                      ) : null}
                      {draftRow.unifiedAssignments.map((a) => {
                        const details = a.type === 'job' ? jobDetailsMap[a.id] : bidDetailsMap[a.id]
                        const label = formatAssignmentLabel(a.type, details, prefixMap) || a.id.slice(0, 8)
                        return (
                          <span
                            key={getAssignmentKey(a)}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.2rem 0.4rem', background: 'var(--bg-muted)', borderRadius: 4, fontSize: '0.8125rem' }}
                          >
                            <span>{label}</span>
                            <span style={{ color: 'var(--text-muted)' }}>{a.pct}%</span>
                            {a.type === 'job' && officeJobLedgerId != null && a.id === officeJobLedgerId ? (
                              <PeopleHoursReasonChip
                                reason="Office time is overhead — it never counts toward field allocation, so it won't clear this day from the Unassigned field time list."
                                style={{ padding: '0 0.3rem', fontSize: '0.6875rem', fontWeight: 600, borderRadius: 4, border: '1px solid #d97706', background: 'var(--bg-amber-tint)', color: 'var(--text-amber-700)' }}
                              >
                                overhead
                              </PeopleHoursReasonChip>
                            ) : null}
                          </span>
                        )
                      })}
                      {dayState.kind === 'no-clock' && !hasManualRow ? (
                        <PeopleHoursReasonChip
                          reason="No clock session for this person on this day — there is no split without a clock session. Add or approve a session above, then link it."
                          style={{ color: 'var(--text-muted)', fontSize: '0.8125rem', cursor: 'help' }}
                        >
                          No clock session
                        </PeopleHoursReasonChip>
                      ) : null}
                      {dayState.kind === 'locked' && draftRow.unifiedAssignments.length === 0 ? (
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.8125rem' }}>— every session is linked; use ↺ Re-sync from clock to rebuild the split</span>
                      ) : null}
                      {dayState.kind === 'link' && !jobSearchOpen ? (
                        <button
                          type="button"
                          disabled={linking}
                          onClick={() => {
                            setJobSearchOpen(true)
                            setJobSearchText('')
                            setJobSearchResults([])
                          }}
                          title="Pick a job or bid — every session this day with no job or bid is linked to it. Approved sessions recompute the split now; pending ones carry the link into approval."
                          style={{ ...smallButton, border: '1px dashed var(--border-strong)', cursor: linking ? 'not-allowed' : 'pointer' }}
                        >
                          + {crewLinkButtonLabel(dayState)}
                        </button>
                      ) : null}
                      {hasManualRow ? (
                        <button
                          type="button"
                          disabled={linking}
                          onClick={() => void clearManualCrewRow()}
                          title="Remove this hand-entered split"
                          style={{ ...smallButton, border: '1px solid var(--border-strong)', cursor: linking ? 'not-allowed' : 'pointer' }}
                        >
                          Clear
                        </button>
                      ) : null}
                      {dayState.kind === 'link' && jobSearchOpen ? (
                        <div style={{ width: '100%', marginTop: '0.5rem' }}>
                          <input
                            type="search"
                            placeholder="Search HCP, bid #, job name, project, address…"
                            value={jobSearchText}
                            onChange={(e) => setJobSearchText(e.target.value)}
                            autoFocus
                            style={{ width: '100%', padding: '0.5rem 0.75rem', marginBottom: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4 }}
                          />
                          <div style={{ maxHeight: 200, overflow: 'auto', marginBottom: '0.5rem' }}>
                            {jobSearchResults.map((item) => (
                              <button
                                key={`${item.source}:${item.id}`}
                                type="button"
                                onClick={() => {
                                  if (item.source !== 'job' && item.source !== 'bid') return
                                  void linkDaySessions(
                                    item.source === 'job'
                                      ? {
                                          type: 'job',
                                          id: item.id,
                                          hcp_number: item.hcp_number,
                                          click_number: item.click_number ?? '',
                                          job_name: item.job_name,
                                          job_address: item.job_address,
                                          service_type_id: item.service_type_id ?? null,
                                        }
                                      : {
                                          type: 'bid',
                                          id: item.id,
                                          bid_number: item.bid_number,
                                          project_name: item.project_name,
                                          address: item.address,
                                          service_type_id: item.service_type_id ?? null,
                                        },
                                  )
                                  setJobSearchOpen(false)
                                  setJobSearchText('')
                                  setJobSearchResults([])
                                }}
                                style={{ display: 'block', width: '100%', padding: '0.5rem', textAlign: 'left', border: 'none', borderBottom: '1px solid var(--border)', background: 'none', cursor: 'pointer', fontSize: '0.875rem' }}
                              >
                                <UnifiedSearchResultRow
                                  result={item}
                                  prefixMap={prefixMap}
                                  jobEvidence={item.source === 'job' ? jobEvidence.get(item.id) : null}
                                  bidEvidence={item.source === 'bid' ? bidEvidence.get(item.id) : null}
                                  evidenceMode={evidenceMode}
                                />
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setJobSearchOpen(false)
                              setJobSearchText('')
                              setJobSearchResults([])
                            }}
                            style={{ fontSize: '0.8125rem' }}
                          >
                            Cancel search
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                )
              })()}
            </>
          ) : (
            <>
              {!initialCrewRow || (initialCrewRow.unifiedAssignments?.length ?? 0) === 0 ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
                  <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                    {dayState.kind === 'no-clock' ? 'No clock session this day — there is no split without one.' : 'No job or bid assignments for this day.'}
                  </p>
                  {canEditCrewJobs && dayState.kind === 'link' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setIsEditMode(true)
                        setJobSearchOpen(true)
                        setJobSearchText('')
                        setJobSearchResults([])
                      }}
                      style={{
                        padding: '0.25rem 0.6rem',
                        fontSize: '0.8125rem',
                        border: '1px solid #2563eb',
                        borderRadius: 4,
                        background: 'var(--bg-blue-tint)',
                        color: 'var(--text-blue-700)',
                        cursor: 'pointer',
                      }}
                      title="Pick a job or bid — it goes on this day's unlinked clock sessions and the split follows."
                    >
                      {crewLinkButtonLabel(dayState)}
                    </button>
                  ) : null}
                </div>
              ) : (
                <ul style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.8125rem', color: 'var(--text-700)' }}>
                  {initialCrewRow.unifiedAssignments.map((a) => {
                    const details = a.type === 'job' ? jobDetailsMap[a.id] : bidDetailsMap[a.id]
                    const label = formatAssignmentLabel(a.type, details, prefixMap)
                    const isOfficeJob = a.type === 'job' && officeJobLedgerId != null && a.id === officeJobLedgerId
                    return (
                      <li key={`${a.type}:${a.id}`} style={{ marginBottom: '0.35rem' }}>
                        {label} — {a.pct}%
                        {isOfficeJob ? (
                          <span
                            title="Office time is overhead — it never counts toward field allocation, so it won't clear this day from the Unassigned field time list."
                            style={{
                              marginLeft: '0.4rem',
                              padding: '0.05rem 0.35rem',
                              fontSize: '0.6875rem',
                              fontWeight: 600,
                              borderRadius: 4,
                              border: '1px solid #d97706',
                              background: 'var(--bg-amber-tint)',
                              color: 'var(--text-amber-700)',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            not counted toward field allocation
                          </span>
                        ) : null}
                      </li>
                    )
                  })}
                </ul>
              )}
            </>
          )}
        </div>

      </div>
    </div>
  )
}
