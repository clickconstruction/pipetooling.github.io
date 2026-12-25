import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import { supabase } from '../lib/supabase'
import { useAuth, type UserRole } from '../hooks/useAuth'
import { rereadJobsClosedToMe, useJobsClosedToMe, useJobsLockedInLists } from '../hooks/useJobsClosedToMe'
import { maskLockedPick } from '../lib/jobs/jobPapers'
import { JobPapersGateModal } from './jobs/JobPapersGateModal'
import { fieldRoleServiceTypeIdsForUser, isSubcontractorLikeRole } from '../lib/subcontractorLikeRole'
import { useDailyGoalsGate } from '../contexts/DailyGoalsGateContext'
import { useToastContext } from '../contexts/ToastContext'
import { useUpdateFocusOpenerBridge } from '../contexts/UpdateFocusOpenerBridgeContext'
import { resolveBridgeFocusTarget } from '../lib/clock/bridgeFocusOpener'
import { CLOCK_IN_ACCENT_ORANGE, CLOCK_IN_ACCENT_TEXT, CLOCK_IN_ACCENT_UNDER_WORDS } from '../lib/clock/clockColors'
import { clockTodayTotalSeconds } from '../lib/clock/clockTodayTotal'
import {
  formatUnifiedResult,
  formatUnifiedJobSchedulePrimaryLine,
  getBidServiceTypeTag,
  serviceTypeTagForUnifiedRow,
  type JobSearchResult,
  type BidSearchResult,
  type UnifiedSearchResult,
} from '../utils/unifiedJobBidSearch'
import { useLedgerDisplayPrefixes } from '../contexts/LedgerDisplayPrefixContext'
import { DEFAULT_BID_LEDGER_PREFIX, effectiveJobLedgerNumber, formatBidLedgerNumberLabel } from '../lib/ledgerDisplayPrefixes'
import { getTeamFeedbackEligibility } from '../lib/teamFeedback'
import { fetchSelfSalaryClockState } from '../lib/selfSalaryClockState'
import {
  OperationTimeoutError,
  errorKindOf,
  formatErrorMessage,
  withSupabaseRetry,
} from '../utils/errorHandling'
import { denverCalendarDayKey, startOfYmdInAppTzMs, todayYmdInAppTz } from '../utils/dateUtils'
import { CLOCK_READS_AFTER_DAY_TURN_MS, companyDayTurned } from '../lib/clock/clockCarry'
import { CLOCK_OUT_NOTE_FILLED_LINE, CLOCK_OUT_REVIEW_TITLE, clockOutDayReports, clockOutNoteFromReports, type ClockOutReportInput } from '../lib/clock/clockOutNote'
import { CLOCK_IN_JOB_OR_BID_QUESTION, CLOCK_IN_PLAN_EMPTY_LINE, CLOCK_OUT_NOTE_EMPTY_LINE, CLOCK_OUT_NOTE_FROM_PLAN_LINE, clockNoteEmpty, clockOutPlanLineShows } from '../lib/clock/clockPlanWords'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../lib/deadPress'
import { clockOutJob, clockOutPickOf } from '../lib/clock/clockOutJob'
import { bidDayPressLabel } from '../lib/clock/bidDay'
import { saveMyBidDay } from '../lib/clock/bidDayIo'
import { bidDayNotKeptReason } from '../lib/clock/bidDayNotKept'
import { useClockOutBidDay } from '../hooks/useClockOutBidDay'
import { useClockBreak } from '../hooks/useClockBreak'
import { useClockBreakDoor } from '../contexts/ClockBreakDoorContext'
import { NO_CLOCK_BREAK } from '../lib/clock/clockBreakDoor'
import { BreakPress, OnBreakRow } from './clock/ClockBreakPresses'
import ClockOutBidDay from './clock/ClockOutBidDay'
import { DoneForTheDayBidDay } from './clock/DoneForTheDayBidDay'
import {
  fetchDispatchScheduledJobsForAssigneeDay,
  type DispatchScheduledJobForAssign,
} from '../lib/jobScheduleBlocks'
import { fetchWorkingBoardClockBidPicks, type WorkingBoardClockBidPick } from '../lib/fetchWorkingBoardClockBidPicks'
import { syncSalaryClockSessionsUnasked } from '../lib/salaryScheduleSync'
import {
  scheduleClockInLocationPatch,
  scheduleClockOutLocationPatch,
  scheduleUpdateFocusLocationPatches,
} from '../lib/patchClockPunchSessionLocations'
import { buildClockBidsSearchParams } from '../lib/clockBidsSearchParams'
import { canLeaveJobFieldReport } from '../lib/canLeaveJobFieldReport'
import BidServiceTypeSearchToggles from './BidServiceTypeSearchToggles'
import AdditionalReportModal from './AdditionalReportModal'
import OfflineRetryPanel from './OfflineRetryPanel'
import { ClockOutMachinesStop } from './machines/MachineStops'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../lib/offlineRecoveryState'
import CrewReviewDeck from './team-feedback/CrewReviewDeck'
import { YourWeekSheet, weekSheetAlreadyDealt } from './techWeek/YourWeekSheet'
import { isLastClockOutOfWeek } from '../lib/techWeek/weekSheet'
import { payWeekContaining } from '../lib/payWeekAnchor'
import TrialVerdictPrompt from './team-feedback/TrialVerdictPrompt'
import QuickTimeAddSheet from './clock/QuickTimeAddSheet'
import { QUICK_ADD_ROLES, canUseQuickAdd } from '../lib/clock/quickTimeAdd'
import { fetchQuickAddSettings } from '../lib/clock/quickAddSettings'
import { buildTrialVerdictCards, pendingTrialCards, type TrialVerdictCard } from '../lib/hiring/trialVerdicts'
import { canEverLeadTrialHelper, fetchTrialVerdictFeed } from '../lib/hiring/trialVerdictFeedIo'
import { TallyPreClockOutModal } from './tally/TallyPreClockOutModal'
import type { Database } from '../types/database'
import { APP_SETTINGS_KEY_JOB_TALLY_MIN_POSTED_YMD, normalizeJobTallyMinPostedYmd } from '../lib/appSettingsKeys'
import {
  type TallyLinkedMercuryRow,
  filterTallyRowsToUnlinkedWithOptionalMinPosted,
} from '../lib/mercuryTxRowFromTally'
import { fetchTallyLinkedMercuryRows } from '../lib/tally/fetchTallyLinkedMercuryRows'
import { fetchRecentClockJobPicksForUser, type RecentClockJobPick } from '../lib/fetchRecentClockJobPicksForUser'
import { useFirstAssistantDispatchPhone } from '../hooks/useFirstAssistantDispatchPhone'
import { pressThroughOutbox } from '../lib/offline/pressThroughOutbox'
import { outbox } from '../lib/offline/outboxState'
import {
  CLOCK_READ_OFFLINE_WORDS,
  KEPT_ON_PHONE_WORDS,
  clockPressStates,
  clockReadWithKeptPresses,
  clockReadsAgain,
  pendingOpenSession,
  pressIdOfSession,
} from '../lib/offline/pendingSession'
import { ClockPressLine } from './clock/ClockPressLine'
import { clockAsReadOf } from '../lib/offline/clockPressLine'
import {
  CLOCK_IN_NO_PICKS_HEADLINE,
  clockInNoPicksGuidanceParts,
  clockInQuickPicksEmpty,
  showClockInNoPicksGuidance,
} from '../lib/clockInQuickPicksEmptyState'
import { YOU_ARE_HERE_LABEL, orderScheduledPicksCurrentFirst } from '../lib/scheduledPicksYouAreHere'

function formatElapsed(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = Math.floor(seconds % 60)
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':')
}

type OpenSession = {
  id: string
  clocked_in_at: string
  work_date: string
  notes: string
  job_ledger_id: string | null
  bid_id: string | null
}

type TallyLinkedDebitCardRow = Database['public']['Functions']['list_my_linked_mercury_debit_cards_for_tally']['Returns'][number]

type TodaySession = {
  id: string
  clocked_in_at: string
  clocked_out_at: string | null
  work_date?: string
  notes: string
  origin?: string
  job_ledger_id: string | null
  bid_id: string | null
  /** Set on a session the office rejected or took back: the running time leaves it out (finding 1025). */
  rejected_at?: string | null
  revoked_at?: string | null
}

/** What a clock press is about, for the outbox's list (punch list #163 PR 2): the job's number and name, or the bid's. */
function associationWords(a: UnifiedSearchResult): string {
  if (a.source === 'job') return [a.hcp_number, a.job_name].filter(Boolean).join(' · ')
  if (a.source === 'bid') return [a.bid_number, a.project_name].filter(Boolean).join(' · ')
  return ''
}

function dispatchScheduledJobToUnified(d: DispatchScheduledJobForAssign): Extract<UnifiedSearchResult, { source: 'job' }> {
  return {
    source: 'job',
    id: d.jobId,
    hcp_number: d.hcp_number,
    click_number: d.click_number,
    job_name: d.job_name,
    job_address: d.job_address,
    service_type_id: d.service_type_id ?? null,
  }
}

/** Matches Complete Clock In button and Clock In modal chrome. */


/** Above DetailJobModal backdrop (1004) when opened from Job Detail after Leaving stamp. */
const UPDATE_FOCUS_OVERLAY_Z_INDEX = 1020
/** The papers prompt opens over the clock-in window it was pressed in. */
const PAPERS_PROMPT_Z_INDEX = 1150

const clockInSelectionOutlineSelected: CSSProperties = {
  border: `2px solid ${CLOCK_IN_ACCENT_ORANGE}`,
  background: 'var(--bg-orange-tint)',
  boxSizing: 'border-box',
}

/**
 * Selected quick pick in the Update Focus / Clock Out review sheets. Blue tint like
 * the sheets' own search-result selection — the previous grey (var(--bg-muted)) made
 * the preselected current job read as disabled (J2-F9).
 */
const focusOrReviewSelectedPickStyle: CSSProperties = {
  border: '1px solid var(--border-blue)',
  background: 'var(--bg-blue-tint)',
}

const clockInSelectedAssociationChipStyle: CSSProperties = {
  flex: 1,
  padding: '0.5rem',
  borderRadius: 6,
  fontSize: '0.875rem',
  display: 'flex',
  alignItems: 'center',
  gap: '0.35rem',
  ...clockInSelectionOutlineSelected,
}

function computeTotalSecondsToday(sessions: TodaySession[]): number {
  return clockTodayTotalSeconds(sessions, Date.now())
}

type ClockOutLeaveReportJobPick = {
  id: string
  hcpNumber: string
  jobName: string
  jobAddress: string
}

type Props = {
  userId: string
  userName: string | null
  /** Opens My Time day editor (e.g. Dashboard read-only preview). */
  onOpenMyTimeDayEditor?: () => void
  /** Called after a successful clock-in (new open session), after sessions refresh. */
  onClockInSuccess?: () => void
  /** After filing a job field report from the clock-out modal (Dashboard assigned-job / Leave Report nag). */
  onFieldReportSaved?: () => void
  /**
   * Rendered inside DashboardPinnedQuickRow's action grid (v2.1461): drop the
   * top row's own bottom margin so the flanking tally / Job Report squares
   * stretch to exactly the button stack's height.
   */
  embedded?: boolean
  /** One line while clocked in (v2.3883) — the office person's phone; the clock-in state is unchanged. */
  oneLine?: boolean
}

/**
 * Is this the week's last clock-out (v2.6606, punch list #255)? The person's schedule blocks inside the pay week, read
 * under their own policy; no block after today means the week is done. Dealt once a week on this device. A failed
 * read deals nothing.
 */
async function weekSheetDue(userId: string): Promise<boolean> {
  try {
    const todayYmd = todayYmdInAppTz()
    const week = payWeekContaining(todayYmd)
    if (weekSheetAlreadyDealt(userId, week.start)) return false
    const { data, error } = await supabase.from('job_schedule_blocks').select('work_date').eq('assignee_user_id', userId).gte('work_date', week.start).lte('work_date', week.end).limit(200)
    if (error) return false
    return isLastClockOutOfWeek({ todayYmd, week, blockDays: ((data ?? []) as Array<{ work_date: string }>).map((b) => b.work_date) })
  } catch {
    return false
  }
}

export default function ClockInOutButton({
  userId,
  userName,
  onOpenMyTimeDayEditor,
  onClockInSuccess,
  onFieldReportSaved,
  embedded = false,
  oneLine = false,
}: Props) {
  const { user: authUser, role, readOnly, profileName } = useAuth()
  const { prefixMap } = useLedgerDisplayPrefixes()
  const { showToast } = useToastContext()
  const { notifyFirstClockInOfDay } = useDailyGoalsGate()
  const { registerUpdateFocusOpener, registerUpdateFocusApplyDirect, registerClockOutOpener, notifySessionChanged } = useUpdateFocusOpenerBridge()
  const { register: registerClockBreakDoor, publish: publishClockBreak } = useClockBreakDoor()
  const [openSession, setOpenSession] = useState<OpenSession | null>(null)
  const [todaySessions, setTodaySessions] = useState<TodaySession[]>([])
  const [totalSecondsToday, setTotalSecondsToday] = useState(0)
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** v2.4350 · the last load of your clock state failed: say so plainly, offer Try again, and load again when the app comes back on screen. */
  const [loadFailed, setLoadFailed] = useState(false)
  /** v2.6198 · that load never reached the server: the Retry panel in the clock's read words, reading again when the signal is back. */
  const [readFailure, setReadFailure] = useState<OfflineRecoveryLastError | null>(null)
  const [clockInModalOpen, setClockInModalOpen] = useState(false)
  /** Clock In: show orange summary. Update Focus / clock out: gray chip. Only after unified search tap. */
  const [associationChipFromSearch, setAssociationChipFromSearch] = useState(false)
  const [clockInNotes, setClockInNotes] = useState('')
  /** Last clock-in failure with its class — Retry only when the network was the problem (J2-F3). */
  const [clockInFailure, setClockInFailure] = useState<OfflineRecoveryLastError | null>(null)
  const clockInNotesRef = useRef<HTMLTextAreaElement>(null)
  const [updateFocusModalOpen, setUpdateFocusModalOpen] = useState(false)
  const [updateFocusNotes, setUpdateFocusNotes] = useState('')
  const [updateFocusError, setUpdateFocusError] = useState<string | null>(null)
  const [updateFocusLoading, setUpdateFocusLoading] = useState(false)
  const updateFocusNotesRef = useRef<HTMLTextAreaElement>(null)
  const [clockOutReviewOpen, setClockOutReviewOpen] = useState(false)
  const [clockOutReviewNotes, setClockOutReviewNotes] = useState('')
  /** The note the review opened on; the day's reports replace it only while the box still holds it (punch list #189, PR 8). */
  const clockOutNoteSeedRef = useRef('')
  /** The box's words as of this render, for the fill to read without an updater (a side effect in an updater runs twice in dev). */
  const clockOutReviewNotesRef = useRef('')
  clockOutReviewNotesRef.current = clockOutReviewNotes
  const [clockOutNoteFilled, setClockOutNoteFilled] = useState(false)
  /** What the review's box opened on, the session's own note: while the box still holds it, a line says where it came from (punch list #445). */
  const [clockOutNoteOpenedOn, setClockOutNoteOpenedOn] = useState('')
  const [clockOutReviewFailure, setClockOutReviewFailure] = useState<OfflineRecoveryLastError | null>(null)
  const [clockOutSaving, setClockOutSaving] = useState(false)
  const clockOutNotesRef = useRef<HTMLTextAreaElement>(null)
  const tallyMinPostedYmdRef = useRef<string | null>(null)
  const [tallyPreClockOutOpen, setTallyPreClockOutOpen] = useState(false)
  const [clockOutTallyGateLoading, setClockOutTallyGateLoading] = useState(false)
  const [tallyPreUnlinkedRows, setTallyPreUnlinkedRows] = useState<TallyLinkedMercuryRow[]>([])
  const [tallyPreRecentJobs, setTallyPreRecentJobs] = useState<RecentClockJobPick[]>([])
  const [tallyPreLinkedDebitCards, setTallyPreLinkedDebitCards] = useState<TallyLinkedDebitCardRow[]>([])
  const [unifiedSearchText, setUnifiedSearchText] = useState('')
  const [unifiedSearchResults, setUnifiedSearchResults] = useState<UnifiedSearchResult[]>([])
  const [selectedAssociation, setSelectedAssociation] = useState<UnifiedSearchResult | null>(null)
  /** Whether the person picked a job or bid, or pressed Clear, since the clock-out window opened (punch list #228). */
  const clockOutPickTouchedRef = useRef(false)
  /** The person's own hand on the pick: a job or bid picked, or Clear. Typing in the search box is not a touch. */
  // Papers before a job opens (step 3): no clock starts on a job this person still owes a paper on. A press on one
  // opens its prompt instead, and the picker shows it by its number alone.
  const { closed: closedJobs } = useJobsClosedToMe()
  const closedJobsRef = useRef(closedJobs)
  closedJobsRef.current = closedJobs
  const [papersJob, setPapersJob] = useState<string | null>(null)
  // The office's picker keeps the names: for the office the prompt is the lock (call 8). The press is turned aside for everyone.
  const maskedJobs = useJobsLockedInLists(role)
  const shownPick = <T extends UnifiedSearchResult>(r: T): T => maskLockedPick(r, maskedJobs)
  /** True when the job is closed to this person: its prompt opens and the caller stops. */
  const turnedAsideForPapers = (jobId: string | null | undefined): boolean => {
    if (!jobId || !closedJobsRef.current.has(jobId)) return false
    setPapersJob(jobId)
    return true
  }
  const pickByHand = (next: UnifiedSearchResult | null) => {
    if (next?.source === 'job' && turnedAsideForPapers(next.id)) return
    clockOutPickTouchedRef.current = true
    setSelectedAssociation(next)
  }
  const [serviceTypes, setServiceTypes] = useState<Array<{ id: string; name: string }>>([])
  const [enabledBidServiceTypeIds, setEnabledBidServiceTypeIds] = useState<string[]>([])
  const [subcontractorServiceTypeIds, setSubcontractorServiceTypeIds] = useState<string[] | null>(null)
  const [lastSelectedJobBid, setLastSelectedJobBid] = useState<UnifiedSearchResult | null>(null)
  const assignedJobsShownRef = useRef(false)
  const assignedJobsFetchGenRef = useRef(0)
  const showToastRef = useRef(showToast)
  showToastRef.current = showToast
  /** J2-F8: every quick-pick source came back empty for this open — drives the standing in-modal guidance (was a one-shot toast). */
  const [quickPicksEmpty, setQuickPicksEmpty] = useState(false)
  /** Dispatch's number for the no-picks guidance; fetched only while the Clock In sheet is open. */
  const clockInDispatchPhone = useFirstAssistantDispatchPhone(clockInModalOpen)
  const unifiedSearchTextRef = useRef(unifiedSearchText)
  unifiedSearchTextRef.current = unifiedSearchText
  const [assignedJobsListLoading, setAssignedJobsListLoading] = useState(false)
  const [scheduledDispatchJobs, setScheduledDispatchJobs] = useState<DispatchScheduledJobForAssign[]>([])
  const [workingBoardBidPicks, setWorkingBoardBidPicks] = useState<WorkingBoardClockBidPick[]>([])
  // The bids of the day (punch list #445): the Clock out sheet lists the bids the person worked on, read from the day.
  // Only the person's own clock reads it, and a read that fails leaves the sheet as it always was.
  const bidDay = useClockOutBidDay({ open: clockOutReviewOpen && authUser?.id === userId, userId: authUser?.id, role, prefixMap, boardPicks: workingBoardBidPicks })
  /** With a bid on the list the note is extra: the list is what the day was. */
  const clockOutListAnswers = bidDay.show && bidDay.list.keptCount > 0
  const lastDefaultUnifiedResultsRef = useRef<UnifiedSearchResult[]>([])
  const useLastHiddenBySchedule = useMemo(() => {
    if (lastSelectedJobBid?.source !== 'job') return false
    return scheduledDispatchJobs.some((d) => d.jobId === lastSelectedJobBid.id)
  }, [lastSelectedJobBid, scheduledDispatchJobs])

  const showUpdateFocusAssociationChip = useMemo(() => {
    if (!selectedAssociation || assignedJobsListLoading) return false
    if (selectedAssociation.source === 'job') {
      return !scheduledDispatchJobs.some((d) => d.jobId === selectedAssociation.id)
    }
    return !workingBoardBidPicks.some((b) => b.id === selectedAssociation.id)
  }, [selectedAssociation, assignedJobsListLoading, scheduledDispatchJobs, workingBoardBidPicks])

  const [teamFeedbackOpen, setTeamFeedbackOpen] = useState(false)
  /** Quick time add (docs/recent-features/v2.3659.md): the composer; its door is the quick clock square in the clock row (v2.3699). */
  const [quickAddOpen, setQuickAddOpen] = useState(false)
  /** The owner's role list for the door (v2.3677); the kernel's default until the setting loads or when it is unset. */
  const [quickAddRoles, setQuickAddRoles] = useState<readonly string[]>(QUICK_ADD_ROLES)
  useEffect(() => {
    let cancelled = false
    fetchQuickAddSettings()
      .then((s) => { if (!cancelled) setQuickAddRoles(s.roles) })
      .catch(() => { /* the default list stands; the RPC decides in the end */ })
    return () => { cancelled = true }
  }, [])
  /** Try-out loop: trial helpers this person led today, dealt at their own clock-out before the crew deck. */
  const [trialVerdictCards, setTrialVerdictCards] = useState<TrialVerdictCard[]>([])
  const [crewDeckAfterTrial, setCrewDeckAfterTrial] = useState(false)
  // Your week's sheet (v2.6606, punch list #255): dealt once after the week's last clock-out, on a day the crew deck does not deal.
  const [weekSheet, setWeekSheet] = useState<{ clockedOutIso: string } | null>(null)
  const [salaryUiActive, setSalaryUiActive] = useState(false)
  /** Leave report overlay from Review before clock out (scheduled jobs missing a report today). */
  const [clockOutLeaveReportJob, setClockOutLeaveReportJob] = useState<ClockOutLeaveReportJobPick | null>(null)
  const [scheduledJobsMissingReport, setScheduledJobsMissingReport] = useState<DispatchScheduledJobForAssign[]>([])
  const [missingReportsCheckLoading, setMissingReportsCheckLoading] = useState(false)
  const [scheduledMissingReportsNonce, setScheduledMissingReportsNonce] = useState(0)
  const missingReportsFetchGenRef = useRef(0)

  function parseLastJobBidFromStorage(raw: string | null): UnifiedSearchResult | null {
    if (!raw?.trim()) return null
    try {
      const parsed = JSON.parse(raw) as unknown
      if (!parsed || typeof parsed !== 'object') return null
      const o = parsed as Record<string, unknown>
      const source = o.source
      const id = o.id
      if (source === 'job' && typeof id === 'string') {
        if (typeof o.hcp_number === 'string' && typeof o.job_name === 'string' && typeof o.job_address === 'string') {
          const stid = o.service_type_id
          const stname = o.service_type_name
          return {
            source: 'job',
            id,
            hcp_number: o.hcp_number,
            click_number: typeof o.click_number === 'string' ? o.click_number : null,
            job_name: o.job_name,
            job_address: o.job_address,
            service_type_id: typeof stid === 'string' ? stid : null,
            service_type_name: typeof stname === 'string' ? stname : null,
          }
        }
      }
      if (source === 'bid' && typeof id === 'string') {
        if (
          typeof o.bid_number === 'string' &&
          typeof o.project_name === 'string' &&
          typeof o.address === 'string' &&
          typeof o.customer_name === 'string'
        ) {
          const stid = o.service_type_id
          return {
            source: 'bid',
            id,
            bid_number: o.bid_number,
            project_name: o.project_name,
            address: o.address,
            customer_name: o.customer_name,
            service_type_name: typeof o.service_type_name === 'string' ? o.service_type_name : null,
            service_type_id: typeof stid === 'string' ? stid : null,
          }
        }
      }
    } catch {
      // ignore parse errors
    }
    return null
  }

  useEffect(() => {
    if (!userId || typeof localStorage === 'undefined') return
    const stored = localStorage.getItem(`clock_in_last_job_bid_${userId}`)
    setLastSelectedJobBid(parseLastJobBidFromStorage(stored))
  }, [userId])

  // The clock as drawn (v2.6198): what the presses still on the phone are laid over when no read lands.
  const drawnClockRef = useRef<{ open: OpenSession | null; today: TodaySession[] }>({ open: null, today: [] })
  drawnClockRef.current = { open: openSession, today: todaySessions }

  /**
   * The presses still on the phone laid over a read, or over the clock as drawn for a part no read brought (punch
   * list #163, v2.6198): a clock-in waiting is the open session until it lands, and a clock-out waiting closes its
   * session, whether the read landed before the press, failed with no signal, or never ran.
   */
  const showClock = useCallback((read: { open?: TodaySession | null; today?: TodaySession[] }) => {
    const drawn = drawnClockRef.current
    const view = clockReadWithKeptPresses(
      {
        open: read.open !== undefined ? read.open : drawn.open ? { ...drawn.open, clocked_out_at: null } : null,
        today: read.today ?? drawn.today,
      },
      outbox.presses(),
    )
    const o = view.open
    setOpenSession(
      o
        ? {
            id: o.id,
            clocked_in_at: o.clocked_in_at,
            work_date: o.work_date?.trim() || denverCalendarDayKey(new Date(o.clocked_in_at).getTime()),
            notes: o.notes ?? '',
            job_ledger_id: o.job_ledger_id,
            bid_id: o.bid_id,
          }
        : null,
    )
    setTodaySessions(view.today)
    setTotalSecondsToday(view.today.length > 0 ? computeTotalSecondsToday(view.today) : 0)
  }, [])

  const fetchSessions = useCallback(async () => {
    if (!userId) return
    const today = denverCalendarDayKey(Date.now())

    const [openResult, todayResult] = await Promise.all([
      (async (): Promise<
        | { ok: true; row: TodaySession | null }
        | { ok: false; error: unknown }
      > => {
        try {
          const row = await withSupabaseRetry(
            async () =>
              supabase
                .from('clock_sessions')
                .select('id, clocked_in_at, clocked_out_at, work_date, notes, job_ledger_id, bid_id, origin')
                .eq('user_id', userId)
                .is('clocked_out_at', null)
                .is('rejected_at', null)
                .is('revoked_at', null)
                .order('clocked_in_at', { ascending: false })
                .limit(1)
                .maybeSingle(),
            'clock_sessions open for user'
          )
          return { ok: true, row: (row ?? null) as TodaySession | null }
        } catch (e) {
          return { ok: false, error: e }
        }
      })(),
      (async (): Promise<
        | { ok: true; sessions: TodaySession[] }
        | { ok: false; error: unknown }
      > => {
        try {
          const rows = await withSupabaseRetry(
            async () =>
              supabase
                .from('clock_sessions')
                .select('id, clocked_in_at, clocked_out_at, notes, job_ledger_id, bid_id, origin, rejected_at, revoked_at')
                .eq('user_id', userId)
                .eq('work_date', today),
            'clock_sessions today for user'
          )
          return { ok: true, sessions: (rows ?? []) as TodaySession[] }
        } catch (e) {
          return { ok: false, error: e }
        }
      })(),
    ])

    const failures = [openResult, todayResult].flatMap((r) => (r.ok ? [] : [r.error]))
    // A read that never reached the server (v2.6198) draws on the Retry panel in the clock's read words and reads
    // again when the signal is back: the write sentence's *nothing was saved* under a clock-out kept on the phone
    // read as the press failing. Any other failure keeps v2.4350's line and its Try again.
    const lostSignal = failures.find((e) => errorKindOf(e) === 'network')
    setReadFailure(lostSignal ? recoveryFailureFromError(lostSignal, "Could not load today's time") : null)
    const errParts: string[] = []
    if (!lostSignal && !openResult.ok) {
      errParts.push(formatErrorMessage(openResult.error, 'Could not load open clock session'))
    }
    if (!lostSignal && !todayResult.ok) {
      errParts.push(formatErrorMessage(todayResult.error, 'Could not load today clock sessions'))
    }
    // The two reads usually fail together and for the same reason: say it once.
    setError(errParts.length > 0 ? [...new Set(errParts)].join(' ') : null)
    setLoadFailed(failures.length > 0)

    showClock({
      open: openResult.ok ? (openResult.row && !openResult.row.clocked_out_at ? openResult.row : null) : undefined,
      today: todayResult.ok ? todayResult.sessions : undefined,
    })
  }, [userId, showClock])

  // A queued clock press landed, was refused or was dropped (punch list #163 PR 2): read the clock again.
  // A try that failed changes nothing here, so a lost signal never has the button re-reading every 30 s.
  // A press kept with no signal sets off no read either, which could only fail under it: it is laid over
  // the clock as drawn, which also draws one read back from the device after a read that failed (v2.6198).
  const outboxStatesRef = useRef<ReadonlyMap<string, string>>(new Map())
  useEffect(() => {
    if (!userId) return
    outboxStatesRef.current = clockPressStates(outbox.presses())
    return outbox.subscribe(() => {
      const before = outboxStatesRef.current
      const next = clockPressStates(outbox.presses())
      outboxStatesRef.current = next
      if (clockReadsAgain(before, next, typeof navigator === 'undefined' || navigator.onLine !== false)) void fetchSessions()
      else if (next.size !== before.size) showClock({})
    })
  }, [userId, fetchSessions, showClock])

  useEffect(() => {
    if (!userId) {
      setSalaryUiActive(false)
      return
    }
    let cancelled = false
    void (async () => {
      const state = await fetchSelfSalaryClockState(userId, userName ?? null)
      if (cancelled) return
      setSalaryUiActive(state.isSalary && state.hasTemplate)
    })()
    return () => {
      cancelled = true
    }
  }, [userId, userName])

  useEffect(() => {
    if (!salaryUiActive || !userId) return
    // Held while View as is on, at each call: the read after it still runs.
    void syncSalaryClockSessionsUnasked(userId).then(() => {
      void fetchSessions()
    })
    const t = window.setInterval(() => {
      void syncSalaryClockSessionsUnasked(userId).then(() => {
        void fetchSessions()
      })
    }, 90_000)
    return () => window.clearInterval(t)
  }, [salaryUiActive, userId, fetchSessions])

  useEffect(() => {
    if (!userId) {
      setLoading(false)
      return
    }
    setLoading(true)
    void fetchSessions().finally(() => setLoading(false))
  }, [userId, fetchSessions])

  // v2.4350 · a load that failed (the sign-in lock taken while the laptop woke, a dropped signal)
  // tries again when the app is back on screen, so the button never sits on a wrong "not clocked in".
  useEffect(() => {
    if (!loadFailed) return
    const again = () => {
      if (document.visibilityState === 'visible') void fetchSessions()
    }
    document.addEventListener('visibilitychange', again)
    window.addEventListener('focus', again)
    return () => {
      document.removeEventListener('visibilitychange', again)
      window.removeEventListener('focus', again)
    }
  }, [loadFailed, fetchSessions])

  // The company day turned while this page stayed open: read the clock again. At 11:59 PM the database closes every
  // open session, and for a person whose clock carries past midnight it opens a new one at 12:00 AM
  // (`lib/clock/clockCarry.ts`). Without this read the button kept last night's session, and a Clock out after
  // midnight was refused as already closed. The carry runs on the scheduler's minute, so the clock is read at the
  // turn, after the first carry and after the last. With no signal a read could only fail, so none is made.
  useEffect(() => {
    if (!userId) return
    let day = denverCalendarDayKey(Date.now())
    let timers: number[] = []
    const look = () => {
      const now = denverCalendarDayKey(Date.now())
      if (!companyDayTurned(day, now)) return
      day = now
      for (const t of timers) window.clearTimeout(t)
      timers = CLOCK_READS_AFTER_DAY_TURN_MS.map((ms) =>
        window.setTimeout(() => {
          if (typeof navigator === 'undefined' || navigator.onLine !== false) void fetchSessions()
        }, ms),
      )
    }
    const tick = window.setInterval(look, 20_000)
    // A laptop asleep through midnight runs no timer: look as soon as the page is back on screen.
    const back = () => {
      if (document.visibilityState === 'visible') look()
    }
    document.addEventListener('visibilitychange', back)
    return () => {
      window.clearInterval(tick)
      for (const t of timers) window.clearTimeout(t)
      document.removeEventListener('visibilitychange', back)
    }
  }, [userId, fetchSessions])

  useEffect(() => {
    if (!openSession && todaySessions.length === 0) return
    const interval = setInterval(() => {
      setTotalSecondsToday(computeTotalSecondsToday(todaySessions))
    }, 1000)
    return () => clearInterval(interval)
  }, [openSession, todaySessions])

  useEffect(() => {
    if (clockInModalOpen) {
      setClockInNotes('')
      setClockInFailure(null)
      setUnifiedSearchText('')
      setUnifiedSearchResults([])
      setSelectedAssociation(null)
      setAssociationChipFromSearch(false)
    }
  }, [clockInModalOpen])

  useEffect(() => {
    if (clockInModalOpen) {
      const id = setTimeout(() => clockInNotesRef.current?.focus(), 0)
      return () => clearTimeout(id)
    }
  }, [clockInModalOpen])

  // Page freeze behind the clock-in modal — the shared refcounted lock (v2.2186; was a hand-rolled copy of the same recipe).
  useBodyScrollLock(clockInModalOpen)

  useEffect(() => {
    if (updateFocusModalOpen) {
      setUpdateFocusError(null)
      setUnifiedSearchText('')
      setUnifiedSearchResults([])
    }
  }, [updateFocusModalOpen])

  useEffect(() => {
       if (!clockInModalOpen && !updateFocusModalOpen && !clockOutReviewOpen && !tallyPreClockOutOpen) {
      setAssignedJobsListLoading(false)
      setScheduledDispatchJobs([])
      setWorkingBoardBidPicks([])
      setQuickPicksEmpty(false)
      return
    }
    const requestId = ++assignedJobsFetchGenRef.current
    assignedJobsShownRef.current = true
    setAssignedJobsListLoading(true)
    setScheduledDispatchJobs([])
    setWorkingBoardBidPicks([])
    setQuickPicksEmpty(false)
    const scheduleYmd =
      (clockOutReviewOpen || tallyPreClockOutOpen) && openSession
        ? openSession.work_date.trim() || denverCalendarDayKey(new Date(openSession.clocked_in_at).getTime())
        : denverCalendarDayKey(Date.now())
    void (async () => {
      try {
        const [data, dispatchRes, workingPicks] = await Promise.all([
          withSupabaseRetry(
            async () => await supabase.rpc('list_assigned_jobs_for_dashboard'),
            'ClockInOutButton list_assigned_jobs_for_dashboard'
          ),
          fetchDispatchScheduledJobsForAssigneeDay(userId, scheduleYmd),
          fetchWorkingBoardClockBidPicks(userId),
        ])
        if (requestId !== assignedJobsFetchGenRef.current) return
        if (unifiedSearchTextRef.current.trim() !== '') return
        const dispatchRows = dispatchRes.error ? [] : dispatchRes.data
        setScheduledDispatchJobs(dispatchRows)
        setWorkingBoardBidPicks(workingPicks)
        const onScheduleIds = new Set(dispatchRows.map((d) => d.jobId))
        const jobs = (data ?? []) as Array<{
          id: string
          hcp_number: string
          job_name: string
          job_address: string
          service_type_id?: string | null
          service_type_name?: string | null
        }>
        const mapped: UnifiedSearchResult[] = jobs.map((j) => ({
          source: 'job' as const,
          id: j.id,
          hcp_number: j.hcp_number ?? '',
          job_name: j.job_name ?? '',
          job_address: j.job_address ?? '',
          service_type_id: j.service_type_id ?? null,
          service_type_name: (j.service_type_name ?? '').trim() || null,
        }))
        const mappedFiltered = mapped.filter((r) => r.source !== 'job' || !onScheduleIds.has(r.id))
        lastDefaultUnifiedResultsRef.current = mappedFiltered
        setUnifiedSearchResults(mappedFiltered)
        assignedJobsShownRef.current =
          mappedFiltered.length > 0 || dispatchRows.length > 0 || workingPicks.length > 0
        // J2-F8: no toast — the Clock In sheet renders standing guidance from this flag instead.
        setQuickPicksEmpty(
          clockInQuickPicksEmpty({
            assignedJobs: mappedFiltered.length,
            dispatchJobs: dispatchRows.length,
            workingBoardBids: workingPicks.length,
          }),
        )
      } catch {
        if (requestId !== assignedJobsFetchGenRef.current) return
        assignedJobsShownRef.current = false
        lastDefaultUnifiedResultsRef.current = []
        setScheduledDispatchJobs([])
        setWorkingBoardBidPicks([])
        setUnifiedSearchResults([])
        showToastRef.current('Could not load your jobs', 'error')
      } finally {
        if (requestId === assignedJobsFetchGenRef.current) {
          setAssignedJobsListLoading(false)
        }
      }
    })()
    return () => {
      assignedJobsFetchGenRef.current++
    }
    // showToast via ref only — including showToast here caused a loop when any toast updated ToastProvider and gave consumers a new reference chain in some builds.
  }, [
    clockInModalOpen,
    updateFocusModalOpen,
    clockOutReviewOpen,
    tallyPreClockOutOpen,
    userId,
    openSession?.work_date,
    openSession?.clocked_in_at,
    openSession?.id,
  ])

  useEffect(() => {
    if (!clockOutReviewOpen) setClockOutLeaveReportJob(null)
  }, [clockOutReviewOpen])

  useEffect(() => {
    if (!clockOutReviewOpen || !openSession || !userId || !canLeaveJobFieldReport(role)) {
      setScheduledJobsMissingReport([])
      setMissingReportsCheckLoading(false)
      return
    }
    const dispatchSnapshot = scheduledDispatchJobs
    const jobIds = [...new Set(dispatchSnapshot.map((d) => d.jobId))]
    if (jobIds.length === 0) {
      setScheduledJobsMissingReport([])
      setMissingReportsCheckLoading(false)
      return
    }
    const scheduleYmd =
      openSession.work_date.trim() || denverCalendarDayKey(new Date(openSession.clocked_in_at).getTime())
    const rid = ++missingReportsFetchGenRef.current
    setMissingReportsCheckLoading(true)
    void (async () => {
      try {
        const rows = await withSupabaseRetry(
          async () =>
            supabase
              .from('reports')
              .select('job_ledger_id, created_at')
              .eq('created_by_user_id', userId)
              .in('job_ledger_id', jobIds),
          'clock-out Dispatch jobs reports check',
        )
        if (rid !== missingReportsFetchGenRef.current) return
        const jobsWithReportToday = new Set<string>()
        const list = (rows ?? []) as { job_ledger_id: string | null; created_at: string | null }[]
        for (const r of list) {
          const jid = r.job_ledger_id
          const ca = r.created_at
          if (!jid || !ca) continue
          if (denverCalendarDayKey(new Date(ca).getTime()) === scheduleYmd) {
            jobsWithReportToday.add(jid)
          }
        }
        setScheduledJobsMissingReport(dispatchSnapshot.filter((d) => !jobsWithReportToday.has(d.jobId)))
      } catch {
        if (rid === missingReportsFetchGenRef.current) {
          setScheduledJobsMissingReport([])
        }
      } finally {
        if (rid === missingReportsFetchGenRef.current) {
          setMissingReportsCheckLoading(false)
        }
      }
    })()
    return () => {
      missingReportsFetchGenRef.current++
    }
  }, [
    clockOutReviewOpen,
    openSession,
    scheduledDispatchJobs,
    userId,
    role,
    scheduledMissingReportsNonce,
  ])

  useEffect(() => {
    const t = setTimeout(() => {
      if (!(clockInModalOpen || updateFocusModalOpen || clockOutReviewOpen || tallyPreClockOutOpen)) return
      if (!unifiedSearchText.trim()) {
        if (assignedJobsShownRef.current) {
          assignedJobsShownRef.current = false
          return
        }
        if (lastDefaultUnifiedResultsRef.current.length > 0) {
          setUnifiedSearchResults(lastDefaultUnifiedResultsRef.current)
          assignedJobsShownRef.current = true
          return
        }
        setUnifiedSearchResults([])
        return
      }
      const q = unifiedSearchText.trim()
      const bidsParams = buildClockBidsSearchParams(q, {
        serviceTypes,
        enabledBidServiceTypeIds,
        subcontractorServiceTypeIds,
      })
      Promise.all([
        supabase.rpc('search_jobs_ledger', { search_text: q }),
        supabase.rpc('search_bids_for_clock', bidsParams),
      ]).then(([jobsRes, bidsRes]) => {
        const jobs = (jobsRes.data ?? []) as JobSearchResult[]
        const bids = (bidsRes.data ?? []) as BidSearchResult[]
        const merged: UnifiedSearchResult[] = [
          ...jobs.map((j) => ({ source: 'job' as const, ...j })),
          ...bids.map((b) => ({ source: 'bid' as const, ...b })),
        ]
        setUnifiedSearchResults(merged)
      })
    }, 300)
    return () => clearTimeout(t)
  }, [
    clockInModalOpen,
    updateFocusModalOpen,
    clockOutReviewOpen,
    tallyPreClockOutOpen,
    unifiedSearchText,
    enabledBidServiceTypeIds,
    subcontractorServiceTypeIds,
    serviceTypes,
  ])

  useEffect(() => {
    if (!(clockInModalOpen || updateFocusModalOpen || clockOutReviewOpen || tallyPreClockOutOpen)) return
    const load = async () => {
      const { data: stData } = await supabase.from('service_types').select('id, name').eq('billing_only', false).order('sequence_order', { ascending: true })
      const types = (stData ?? []) as Array<{ id: string; name: string }>
      if (authUser?.id) {
        const { data: meData } = await supabase
          .from('users')
          .select('role, estimator_service_type_ids, primary_service_type_ids, subcontractor_service_type_ids, helpers_service_type_ids')
          .eq('id', authUser.id)
          .single()
        const me = meData as {
          role?: UserRole
          estimator_service_type_ids?: string[] | null
          primary_service_type_ids?: string[] | null
          subcontractor_service_type_ids?: string[] | null
          helpers_service_type_ids?: string[] | null
        } | null
        const estIds = me?.estimator_service_type_ids
        const primIds = me?.primary_service_type_ids
        const fieldSvcIds = fieldRoleServiceTypeIdsForUser(me?.role ?? null, {
          subcontractor_service_type_ids: me?.subcontractor_service_type_ids,
          helpers_service_type_ids: me?.helpers_service_type_ids,
        })
        if (isSubcontractorLikeRole(me?.role ?? null)) setSubcontractorServiceTypeIds(fieldSvcIds && fieldSvcIds.length > 0 ? fieldSvcIds : null)
        else setSubcontractorServiceTypeIds(null)
        const filtered = (me?.role === 'estimator' && estIds && estIds.length > 0)
          ? types.filter((t) => estIds.includes(t.id))
          : (me?.role === 'primary' && primIds && primIds.length > 0)
            ? types.filter((t) => primIds.includes(t.id))
            : (isSubcontractorLikeRole(me?.role ?? null) && fieldSvcIds && fieldSvcIds.length > 0)
              ? types.filter((t) => fieldSvcIds.includes(t.id))
              : types
        const filteredIds = filtered.map((t) => t.id)
        if (filtered.length === 1) {
          setEnabledBidServiceTypeIds([filtered[0]!.id])
        } else {
          setEnabledBidServiceTypeIds((prev) => {
            const kept = prev.filter((id) => filteredIds.includes(id))
            if (kept.length === 0) return filteredIds
            const missing = filteredIds.filter((id) => !kept.includes(id))
            return missing.length > 0 ? [...kept, ...missing] : kept
          })
        }
        setServiceTypes(filtered)
      } else {
        setEnabledBidServiceTypeIds(types.map((t) => t.id))
        setServiceTypes(types)
        setSubcontractorServiceTypeIds(null)
      }
    }
    void load()
  }, [clockInModalOpen, updateFocusModalOpen, clockOutReviewOpen, tallyPreClockOutOpen, authUser?.id])

  useEffect(() => {
    if (updateFocusModalOpen) {
      const id = setTimeout(() => updateFocusNotesRef.current?.focus(), 0)
      return () => clearTimeout(id)
    }
  }, [updateFocusModalOpen])

  useEffect(() => {
    if (clockOutReviewOpen) {
      const id = setTimeout(() => clockOutNotesRef.current?.focus(), 0)
      return () => clearTimeout(id)
    }
  }, [clockOutReviewOpen])

  // Clock out in one press (punch list #189, PR 8): the day's reports write the note. Read once per open; the note
  // is replaced only while the box still holds what the review opened on, so a tech who started typing is left alone.
  // A failed read changes nothing: the review asks as it did.
  useEffect(() => {
    if (!clockOutReviewOpen || !openSession || !userId) return
    let cancelled = false
    const session = openSession
    void (async () => {
      try {
        const since = new Date(startOfYmdInAppTzMs(session.work_date)).toISOString()
        const rows = await withSupabaseRetry(
          async () =>
            supabase
              .from('reports')
              .select('id, created_at, field_values, report_templates(name), jobs_ledger(hcp_number, click_number, job_name)')
              .eq('created_by_user_id', userId)
              .gte('created_at', since)
              .order('created_at', { ascending: true }),
          'clock-out note from the day’s reports',
        )
        if (cancelled) return
        type JobCols = { hcp_number: string | null; click_number: string | null; job_name: string | null }
        type TemplateCols = { name: string | null }
        const inputs: ClockOutReportInput[] = ((rows ?? []) as Array<{ created_at: string; field_values: unknown; report_templates: TemplateCols | TemplateCols[] | null; jobs_ledger: JobCols | JobCols[] | null }>).map((r) => {
          const t = Array.isArray(r.report_templates) ? r.report_templates[0] : r.report_templates
          const j = Array.isArray(r.jobs_ledger) ? r.jobs_ledger[0] : r.jobs_ledger
          const number = (j?.hcp_number ?? '').trim() || (j?.click_number ?? '').trim()
          const name = (j?.job_name ?? '').trim()
          return {
            jobLabel: [number, name].filter(Boolean).join(' · ') || null,
            templateName: t?.name ?? null,
            fieldValues: r.field_values && typeof r.field_values === 'object' && !Array.isArray(r.field_values) ? (r.field_values as Record<string, unknown>) : null,
            createdAt: r.created_at,
          }
        })
        const note = clockOutNoteFromReports(clockOutDayReports(inputs, session.work_date))
        if (!note) return
        // Only while the box still holds what the review opened on: a tech who started typing is left alone.
        if (clockOutReviewNotesRef.current !== clockOutNoteSeedRef.current) return
        clockOutNoteSeedRef.current = note
        setClockOutReviewNotes(note)
        setClockOutNoteFilled(true)
      } catch {
        // The review asks as it did.
      }
    })()
    return () => {
      cancelled = true
    }
  }, [clockOutReviewOpen, openSession, userId])

  // The card's own press reloads it (punch list #189, PR 8): say so whenever the open session changes under us.
  const sessionSignalFirstRef = useRef(true)
  useEffect(() => {
    if (sessionSignalFirstRef.current) {
      sessionSignalFirstRef.current = false
      return
    }
    notifySessionChanged()
  }, [notifySessionChanged, openSession?.id, openSession?.job_ledger_id, openSession?.bid_id])

  useEffect(() => {
    if (!clockOutReviewOpen) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !clockOutSaving) {
        e.preventDefault()
        setClockOutReviewOpen(false)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [clockOutReviewOpen, clockOutSaving])

  useEffect(() => {
    if (!(clockOutReviewOpen || updateFocusModalOpen) || !openSession) return
    let cancelled = false
    if (!openSession.job_ledger_id && !openSession.bid_id) {
      setSelectedAssociation(null)
      return
    }
    void (async () => {
      const jobLedgerId = openSession.job_ledger_id
      const bidId = openSession.bid_id
      try {
        if (jobLedgerId) {
          const row = await withSupabaseRetry(
            async () =>
              supabase
                .from('jobs_ledger')
                .select('id, hcp_number, click_number, job_name, job_address, service_type_id, service_types(name)')
                .eq('id', jobLedgerId)
                .maybeSingle(),
            'hydrate clock-out job',
          )
          if (cancelled) return
          type JobHydrate = JobSearchResult & { service_types?: { name: string } | null }
          const job = row as JobHydrate | null
          if (!job) {
            setSelectedAssociation(null)
            return
          }
          setSelectedAssociation({
            source: 'job',
            id: job.id,
            hcp_number: job.hcp_number ?? '',
            click_number: job.click_number ?? null,
            job_name: job.job_name ?? '',
            job_address: job.job_address ?? '',
            service_type_id: job.service_type_id ?? null,
            service_type_name: job.service_types?.name?.trim() || null,
          })
          return
        }
        if (bidId) {
          type BidHydrate = {
            id: string
            bid_number: string | null
            project_name: string | null
            address: string | null
            customer_id: string | null
            service_type_id: string | null
            service_type: { name: string } | null
          }
          const bid = await withSupabaseRetry(
            async () =>
              supabase
                .from('bids')
                .select('id, bid_number, service_type_id, project_name, address, customer_id, service_type:service_types(name)')
                .eq('id', bidId)
                .maybeSingle(),
            'hydrate clock-out bid',
          )
          if (cancelled) return
          if (!bid) {
            setSelectedAssociation(null)
            return
          }
          const b = bid as BidHydrate
          let customer_name = ''
          if (b.customer_id) {
            const cid = b.customer_id
            const custRow = await withSupabaseRetry(
              async () => supabase.from('customers').select('name').eq('id', cid).maybeSingle(),
              'hydrate clock-out customer',
            )
            const cname = custRow as { name: string } | null
            customer_name = cname?.name?.trim() ?? ''
          }
          setSelectedAssociation({
            source: 'bid',
            id: b.id,
            bid_number: b.bid_number ?? '',
            project_name: b.project_name ?? '',
            address: b.address ?? '',
            customer_name,
            service_type_name: b.service_type?.name ?? null,
            service_type_id: b.service_type_id ?? null,
          })
        }
      } catch {
        if (!cancelled) setSelectedAssociation(null)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [
    clockOutReviewOpen,
    updateFocusModalOpen,
    openSession?.id,
    openSession?.job_ledger_id,
    openSession?.bid_id,
  ])

  useBodyScrollLock(updateFocusModalOpen || clockOutReviewOpen || tallyPreClockOutOpen)

  // A break in one press (punch list #473): Break is a clock out with no window, and Back to work a clock in on the
  // same job or bid with the same plan. The rule is `lib/clock/clockBreak.ts`. `useClockBreak` sends the two presses.
  const clockPressBusy = actionLoading || updateFocusLoading || clockOutSaving || clockOutTallyGateLoading
  const clockBreak = useClockBreak({
    userId,
    session: openSession,
    salaried: salaryUiActive,
    about: lastSelectedJobBid && lastSelectedJobBid.id === (lastSelectedJobBid.source === 'job' ? openSession?.job_ledger_id : openSession?.bid_id) ? associationWords(lastSelectedJobBid) : '',
    busy: clockPressBusy,
    turnedAside: turnedAsideForPapers,
    onSending: setActionLoading,
    onBreakSent: async ({ session, outcome, pressedAtMs }) => {
      setOpenSession(null)
      if (outcome.kind === 'queued') {
        const outAt = new Date(pressedAtMs).toISOString()
        setTodaySessions((prev) => prev.map((s) => (s.id === session.id ? { ...s, clocked_out_at: outAt } : s)))
        return
      }
      scheduleClockOutLocationPatch(supabase, session.id)
      await fetchSessions()
    },
    // A second clock in of a day is never the day's first, so the daily goals gate is not asked.
    onBackSent: async ({ outcome }) => {
      if (outcome.kind === 'queued') {
        const pending = pendingOpenSession(outcome.press as Parameters<typeof pendingOpenSession>[0])
        setOpenSession(pending)
        setTodaySessions((prev) => (prev.some((s) => s.id === pending.id) ? prev : [...prev, pending]))
        return
      }
      const backId = outcome.kind === 'landed' ? (outcome.result as { session_id?: string } | null)?.session_id : null
      if (backId) scheduleClockInLocationPatch(supabase, backId)
      await fetchSessions()
    },
  })

  // The break's door (punch list #473, step 3): on Job Mode this bar is out of sight, so the card draws Break and
  // the break in hand and asks here. The presses are handed over once and read the latest hook through the ref.
  const clockBreakRef = useRef(clockBreak)
  clockBreakRef.current = clockBreak

  // Done for the day (punch list #473, step 4): the break ends first, at once. Then the person's own day is read,
  // and where the day holds a bid the clock out's list is offered, to keep with one press (no bid, no window: finding 866).
  const [doneListAsked, setDoneListAsked] = useState(false)
  const ownClock = authUser?.id != null && authUser.id === userId
  const doneForTheDay = useCallback(() => {
    clockBreakRef.current.endBreak()
    if (ownClock) setDoneListAsked(true)
  }, [ownClock])
  const doneForTheDayRef = useRef(doneForTheDay)
  doneForTheDayRef.current = doneForTheDay
  const closeDoneList = useCallback(() => setDoneListAsked(false), [])
  useEffect(() => {
    registerClockBreakDoor({
      takeBreak: (about) => void clockBreakRef.current.takeBreak(about),
      backToWork: () => void clockBreakRef.current.backToWork(),
      endBreak: () => doneForTheDayRef.current(),
    })
    return () => {
      registerClockBreakDoor(null)
      publishClockBreak(NO_CLOCK_BREAK)
    }
  }, [registerClockBreakDoor, publishClockBreak])
  useEffect(() => {
    publishClockBreak({ offered: clockBreak.offered, inHand: clockBreak.inHand, sending: clockBreak.sending })
  }, [publishClockBreak, clockBreak.offered, clockBreak.inHand, clockBreak.sending])

  function handleOpenClockInModal() {
    if (!userId || !userName?.trim() || openSession) return
    setClockInModalOpen(true)
  }

  async function handleCompleteClockIn() {
    if (selectedAssociation?.source === 'job' && turnedAsideForPapers(selectedAssociation.id)) return
    if (!userId || !userName?.trim() || !clockInNotes.trim()) {
      if (!clockInNotes.trim()) {
        showToast('Please describe what you intend to accomplish today', 'error')
        queueMicrotask(() => clockInNotesRef.current?.focus())
      }
      return
    }
    setActionLoading(true)
    setClockInFailure(null)
    try {
      const now = new Date()
      // Through the outbox (punch list #163 PR 2): sent at once when it can be, kept on the phone when it cannot.
      const outcome = await pressThroughOutbox({
        kind: 'clock-in',
        userId,
        pressedAt: now.getTime(),
        payload: {
          jobLedgerId: selectedAssociation?.source === 'job' ? selectedAssociation.id : null,
          bidId: selectedAssociation?.source === 'bid' ? selectedAssociation.id : null,
          notes: clockInNotes.trim(),
          travel: null,
        },
        about: selectedAssociation ? associationWords(selectedAssociation) : '',
        door: '/dashboard',
      })
      if (outcome.kind === 'refused') throw new Error(outcome.message)
      if (outcome.kind === 'failed') throw outcome.error
      if (selectedAssociation && userId && typeof localStorage !== 'undefined') {
        localStorage.setItem(`clock_in_last_job_bid_${userId}`, JSON.stringify(selectedAssociation))
        setLastSelectedJobBid(selectedAssociation)
      }
      setClockInModalOpen(false)
      if (outcome.kind === 'queued') {
        const pending = pendingOpenSession(outcome.press as Parameters<typeof pendingOpenSession>[0])
        setOpenSession(pending)
        // The queue's own notice may have drawn it already (v2.6198).
        setTodaySessions((prev) => (prev.some((s) => s.id === pending.id) ? prev : [...prev, pending]))
        showToast(KEPT_ON_PHONE_WORDS, 'success')
        onClockInSuccess?.()
        return
      }
      const clockInId = (outcome.result as { session_id?: string } | null)?.session_id
      if (!clockInId) throw new Error('Clock in did not return a session id')
      scheduleClockInLocationPatch(supabase, clockInId)
      const workDate = denverCalendarDayKey(now.getTime())
      await Promise.all([fetchSessions(), notifyFirstClockInOfDay(workDate, userId)])
      onClockInSuccess?.()
    } catch (e) {
      // Timeout: the request wasn't cancelled — the punch may still land when
      // the server recovers, so say so instead of implying failure.
      setClockInFailure(
        recoveryFailureFromError(
          e,
          'Failed to clock in',
          e instanceof OperationTimeoutError
            ? 'The server is not responding. Your clock-in may or may not have saved — close this and check the timer before trying again.'
            : e instanceof Error
              ? e.message
              : undefined,
        ),
      )
    } finally {
      setActionLoading(false)
    }
  }

  const openClockOutReviewModalOnly = useCallback(() => {
    if (salaryUiActive) return
    if (!openSession) return
    setSelectedAssociation(null)
    clockOutPickTouchedRef.current = false
    setAssociationChipFromSearch(false)
    setClockOutReviewNotes(openSession.notes?.trim() ?? '')
    clockOutNoteSeedRef.current = openSession.notes?.trim() ?? ''
    setClockOutNoteOpenedOn(openSession.notes?.trim() ?? '')
    setClockOutNoteFilled(false)
    setClockOutReviewFailure(null)
    setUnifiedSearchText('')
    setUnifiedSearchResults([])
    setClockOutReviewOpen(true)
  }, [openSession, salaryUiActive])

  const refreshTallyPreClockOutUnlinked = useCallback(async () => {
    try {
      const txData = await fetchTallyLinkedMercuryRows(supabase, 'list tally for pre clock out refresh')
      setTallyPreUnlinkedRows(
        filterTallyRowsToUnlinkedWithOptionalMinPosted(
          (txData ?? []) as TallyLinkedMercuryRow[],
          tallyMinPostedYmdRef.current,
        ),
      )
    } catch {
      // leave list unchanged on failure
    }
  }, [])

  const handleContinueFromTallyPreClockOut = useCallback(() => {
    setTallyPreClockOutOpen(false)
    openClockOutReviewModalOnly()
  }, [openClockOutReviewModalOnly])

  const handleClockOutClick = useCallback(async () => {
    if (salaryUiActive) return
    if (!openSession) return
    setClockOutTallyGateLoading(true)
    try {
      const [settingsRow, txData, cardData, recentJobs] = await Promise.all([
        withSupabaseRetry(
          async () =>
            supabase
              .from('app_settings')
              .select('value_text')
              .eq('key', APP_SETTINGS_KEY_JOB_TALLY_MIN_POSTED_YMD)
              .maybeSingle(),
          'load job tally min posted for clock out gate',
        ),
        fetchTallyLinkedMercuryRows(supabase, 'list tally for pre clock out'),
        withSupabaseRetry(
          () => supabase.rpc('list_my_linked_mercury_debit_cards_for_tally'),
          'list tally debit cards for pre clock out',
        ),
        fetchRecentClockJobPicksForUser(userId),
      ])

      const minPosted = normalizeJobTallyMinPostedYmd(
        (settingsRow as { value_text: string | null } | null)?.value_text ?? null,
      )
      tallyMinPostedYmdRef.current = minPosted

      const unlinked = filterTallyRowsToUnlinkedWithOptionalMinPosted(
        (txData ?? []) as TallyLinkedMercuryRow[],
        minPosted,
      )
      setTallyPreLinkedDebitCards((cardData ?? []) as TallyLinkedDebitCardRow[])
      setTallyPreRecentJobs(recentJobs)

      if (unlinked.length > 0) {
        setTallyPreUnlinkedRows(unlinked)
        setTallyPreClockOutOpen(true)
      } else {
        openClockOutReviewModalOnly()
      }
    } catch {
      showToast('Could not check card assignments. Continuing to clock out.', 'warning')
      openClockOutReviewModalOnly()
    } finally {
      setClockOutTallyGateLoading(false)
    }
  }, [openClockOutReviewModalOnly, openSession, salaryUiActive, showToast, userId])

  async function handleCompleteClockOutReview() {
    if (salaryUiActive) return
    if (!openSession) return
    if (!clockOutListAnswers && !clockOutReviewNotes.trim()) {
      showToast('Please describe what you intend to accomplish today', 'error')
      return
    }

    setClockOutSaving(true)
    setClockOutReviewFailure(null)
    setError(null)
    try {
      // The note is what the person typed and nothing else. The list is kept as rows, and the office reads those as
      // labels beside the hours (punch list #469). An empty box leaves the session the note it has, which is the
      // plan typed at clock in: the server keeps a note it is given no words to put in its place.
      const notesTrim = clockOutReviewNotes.trim()
      const bidDayToKeep = bidDay.show && bidDay.workDate ? { workDate: bidDay.workDate, entries: bidDay.entries() } : null
      // The job the press carries (punch list #228): the pick when the person picked a job or bid or pressed Clear, else
      // the session's own, which the clock knows with no signal. The window's read of that job may never have landed, and
      // the server writes whatever the payload names, so an untouched empty pick must not go out as "no job".
      const { jobLedgerId: jobId, bidId } = clockOutJob({ pick: clockOutPickOf(selectedAssociation), touched: clockOutPickTouchedRef.current, session: openSession })
      // Through the outbox (punch list #163 PR 2). A clock-out on a clock-in still on the phone goes after it, never ahead.
      const pressId = pressIdOfSession(openSession.id)
      const outcome = await pressThroughOutbox(
        {
          kind: 'clock-out',
          userId: userId ?? '',
          pressedAt: Date.now(),
          payload: { sessionId: pressId ? null : openSession.id, sessionPressId: pressId, jobLedgerId: jobId, bidId, notes: notesTrim },
          about: selectedAssociation ? associationWords(selectedAssociation) : '',
          door: '/dashboard',
          dependsOn: pressId,
        },
        { forceQueue: pressId != null },
      )
      if (outcome.kind === 'refused') throw new Error(outcome.message)
      if (outcome.kind === 'failed') throw outcome.error
      if (outcome.kind === 'landed') scheduleClockOutLocationPatch(supabase, openSession.id)
      if (selectedAssociation && userId && typeof localStorage !== 'undefined') {
        localStorage.setItem(`clock_in_last_job_bid_${userId}`, JSON.stringify(selectedAssociation))
        setLastSelectedJobBid(selectedAssociation)
      }
      // The list the person left, kept beside the session. It never stands between a person and their clock out,
      // so it is kept after the press lands. The note no longer carries its lines (punch list #469), so a save
      // that fails is said: the hours are kept, and the list can be kept again from the next clock out of the day.
      if (bidDayToKeep && bidDayToKeep.entries.length > 0) {
        void saveMyBidDay(bidDayToKeep.workDate, bidDayToKeep.entries).catch((e: unknown) => {
          showToast(`You are clocked out. Your list of bids was not kept: ${bidDayNotKeptReason(e)}`, 'warning')
        })
      }
      setClockOutReviewOpen(false)
      setOpenSession(null)
      if (outcome.kind === 'queued') {
        const outAt = new Date(outcome.press.pressedAt).toISOString()
        setTodaySessions((prev) => prev.map((s) => (s.id === openSession.id ? { ...s, clocked_out_at: outAt } : s)))
        showToast(KEPT_ON_PHONE_WORDS, 'success')
        return
      }
      const [, elig, trialRows, lastOfWeek] = await Promise.all([
        fetchSessions(),
        getTeamFeedbackEligibility(userId),
        // The leader's day with a trial helper is over even if the helper is still clocked in.
        canEverLeadTrialHelper(role) ? fetchTrialVerdictFeed(true).catch(() => []) : Promise.resolve([]),
        weekSheetDue(userId),
      ])
      const trialPending = pendingTrialCards(buildTrialVerdictCards(trialRows, { todayYmd: todayYmdInAppTz(), prefixMap }))
      if (trialPending.length > 0) {
        setTrialVerdictCards(trialPending)
        setCrewDeckAfterTrial(elig.eligible)
      } else if (elig.eligible) setTeamFeedbackOpen(true)
      // The sheet skips a day the crew deck deals and a day with a trial verdict waiting.
      else if (lastOfWeek) setWeekSheet({ clockedOutIso: new Date().toISOString() })
    } catch (e) {
      // Timeout: the request wasn't cancelled — the punch may still land when
      // the server recovers, so say so instead of implying failure.
      const failure = recoveryFailureFromError(
        e,
        'Failed to clock out',
        e instanceof OperationTimeoutError
          ? 'The server is not responding. Your clock-out may or may not have saved — check the timer before trying again.'
          : e instanceof Error
            ? e.message
            : undefined,
      )
      setClockOutReviewFailure(failure)
      setError(failure.message)
    } finally {
      setClockOutSaving(false)
    }
  }

  // The bridge's one door (v2.3190): Job Mode's card asks for "update focus" for both its
  // Clock In (no session) and Choose Next Job (session running) buttons, so open whichever
  // modal the session calls for — the old early return without a session left Clock In dead.
  const handleOpenUpdateFocusModal = useCallback(() => {
    const target = resolveBridgeFocusTarget({ hasOpenSession: !!openSession, userId, userName })
    if (target === 'none') return
    if (target === 'clock-in') {
      setClockInModalOpen(true)
      return
    }
    setUpdateFocusNotes('')
    setUpdateFocusError(null)
    setUpdateFocusModalOpen(true)
  }, [openSession, userId, userName])

  useEffect(() => {
    registerUpdateFocusOpener(handleOpenUpdateFocusModal)
    return () => registerUpdateFocusOpener(null)
  }, [registerUpdateFocusOpener, handleOpenUpdateFocusModal])

  // Job Mode's Clock Out / Wrap Up Day run the same guarded flow as the visible
  // button (tally gate → review modal). Salaried users have no manual clock-out,
  // so nothing is registered and the bridge reports it unavailable (v2.2558).
  useEffect(() => {
    if (salaryUiActive) return
    registerClockOutOpener(() => {
      void handleClockOutClick()
    })
    return () => registerClockOutOpener(null)
  }, [registerClockOutOpener, handleClockOutClick, salaryUiActive])

  // Direct (no-modal) variant for Job Mode card: clocks in if no open session,
  // updates in place for salaried, or closes-and-inserts for hourly. Mirrors
  // handleUpdateFocus / handleCompleteClockIn but takes opts directly so the
  // caller doesn't depend on any modal state.
  const applyUpdateFocusDirectImpl = useCallback(
    async (opts: { jobLedgerId: string | null; bidId: string | null; notes: string; travel?: 'on-the-way' | 'on-site'; about?: string }) => {
      if (!userId || !userName?.trim()) {
        return { ok: false, error: 'Missing user identity' }
      }
      if (turnedAsideForPapers(opts.jobLedgerId)) return { ok: false, error: 'Sign this job’s papers first. Its prompt is open.' }
      const trimmedNotes = opts.notes.trim()
      try {
        const now = new Date()
        // Job Mode's On my way / I'm here (v2.5573): the leg's stamp rides on the row. The two columns join the
        // generated types with the types PR, so the stamp goes as a plain record.
        const travelStamp: Record<string, string> =
          opts.travel === 'on-the-way' ? { travel_started_at: now.toISOString() } : opts.travel === 'on-site' ? { arrived_at: now.toISOString() } : {}
        if (!openSession) {
          // Through the outbox (punch list #163 PR 2): the leg's stamp rides on the press.
          const outcome = await pressThroughOutbox({
            kind: 'clock-in',
            userId,
            pressedAt: now.getTime(),
            payload: { jobLedgerId: opts.jobLedgerId, bidId: opts.bidId, notes: trimmedNotes, travel: opts.travel ?? null },
            about: opts.about ?? '',
            door: '/dashboard',
          })
          if (outcome.kind === 'refused') return { ok: false, error: outcome.message }
          if (outcome.kind === 'failed') throw outcome.error
          if (outcome.kind === 'queued') {
            const pending = pendingOpenSession(outcome.press as Parameters<typeof pendingOpenSession>[0])
            setOpenSession(pending)
            setTodaySessions((prev) => (prev.some((s) => s.id === pending.id) ? prev : [...prev, pending]))
            onClockInSuccess?.()
            return { ok: true, error: null }
          }
          const newId = (outcome.result as { session_id?: string } | null)?.session_id
          if (!newId) throw new Error('Clock in did not return a session id')
          scheduleClockInLocationPatch(supabase, newId)
          const workDate = denverCalendarDayKey(now.getTime())
          await Promise.all([fetchSessions(), notifyFirstClockInOfDay(workDate, userId)])
          onClockInSuccess?.()
          return { ok: true, error: null }
        }

        if (salaryUiActive) {
          const { error } = await supabase
            .from('clock_sessions')
            .update({
              job_ledger_id: opts.jobLedgerId,
              bid_id: opts.bidId,
              notes: trimmedNotes || openSession.notes || '',
              ...travelStamp,
            } as never)
            .eq('id', openSession.id)
          if (error) throw error
          await fetchSessions()
          return { ok: true, error: null }
        }

        // Two presses through the outbox (punch list #163 PR 2): the clock-out, then the clock-in behind it.
        const closedId = openSession.id
        const closedPressId = pressIdOfSession(closedId)
        const out = await pressThroughOutbox(
          {
            kind: 'clock-out',
            userId,
            pressedAt: now.getTime(),
            payload: { sessionId: closedPressId ? null : closedId, sessionPressId: closedPressId, jobLedgerId: openSession.job_ledger_id, bidId: openSession.bid_id, notes: openSession.notes },
            about: '',
            door: '/dashboard',
            dependsOn: closedPressId,
          },
          { forceQueue: closedPressId != null },
        )
        if (out.kind === 'refused') return { ok: false, error: out.message }
        if (out.kind === 'failed') throw out.error
        const inn = await pressThroughOutbox(
          {
            kind: 'clock-in',
            userId,
            pressedAt: now.getTime() + 1,
            payload: { jobLedgerId: opts.jobLedgerId, bidId: opts.bidId, notes: trimmedNotes, travel: opts.travel ?? null },
            about: opts.about ?? '',
            door: '/dashboard',
          },
          { forceQueue: out.kind === 'queued' },
        )
        if (inn.kind === 'refused') return { ok: false, error: inn.message }
        if (inn.kind === 'failed') throw inn.error
        if (out.kind === 'queued' || inn.kind === 'queued') {
          const outAt = new Date(now.getTime()).toISOString()
          if (inn.kind === 'queued') {
            const pending = pendingOpenSession(inn.press as Parameters<typeof pendingOpenSession>[0])
            setOpenSession(pending)
            setTodaySessions((prev) => {
              const closed = prev.map((s) => (s.id === closedId ? { ...s, clocked_out_at: outAt } : s))
              return closed.some((s) => s.id === pending.id) ? closed : [...closed, pending]
            })
          } else {
            await fetchSessions()
          }
          onClockInSuccess?.()
          return { ok: true, error: null }
        }
        const newSessionId = (inn.result as { session_id?: string } | null)?.session_id
        if (!newSessionId) throw new Error('Update focus did not return a new session id')
        scheduleUpdateFocusLocationPatches(supabase, closedId, newSessionId)
        const workDate = denverCalendarDayKey(now.getTime())
        await Promise.all([fetchSessions(), notifyFirstClockInOfDay(workDate, userId)])
        onClockInSuccess?.()
        return { ok: true, error: null }
      } catch (e) {
        return {
          ok: false,
          error: formatErrorMessage(e, 'Failed to switch focus'),
        }
      }
    },
    [
      userId,
      userName,
      openSession,
      salaryUiActive,
      fetchSessions,
      notifyFirstClockInOfDay,
      onClockInSuccess,
    ],
  )

  useEffect(() => {
    registerUpdateFocusApplyDirect(applyUpdateFocusDirectImpl)
    return () => registerUpdateFocusApplyDirect(null)
  }, [registerUpdateFocusApplyDirect, applyUpdateFocusDirectImpl])

  async function handleUpdateFocus() {
    if (!openSession || !userId || !userName?.trim()) return
    if (selectedAssociation?.source === 'job' && selectedAssociation.id !== openSession.job_ledger_id && turnedAsideForPapers(selectedAssociation.id)) return
    if (!salaryUiActive && !updateFocusNotes.trim()) return
    setUpdateFocusLoading(true)
    setUpdateFocusError(null)
    try {
      if (salaryUiActive) {
        const { error } = await supabase
          .from('clock_sessions')
          .update({
            job_ledger_id: selectedAssociation?.source === 'job' ? selectedAssociation.id : null,
            bid_id: selectedAssociation?.source === 'bid' ? selectedAssociation.id : null,
            notes: updateFocusNotes.trim() || openSession.notes || '',
          })
          .eq('id', openSession.id)
        if (error) throw error
        if (selectedAssociation && userId && typeof localStorage !== 'undefined') {
          localStorage.setItem(`clock_in_last_job_bid_${userId}`, JSON.stringify(selectedAssociation))
          setLastSelectedJobBid(selectedAssociation)
        }
        setUpdateFocusModalOpen(false)
        await fetchSessions()
        setUpdateFocusLoading(false)
        return
      }
      const now = new Date()
      const closedId = openSession.id
      await withSupabaseRetry(
        async () =>
          supabase
            .from('clock_sessions')
            .update({
              clocked_out_at: now.toISOString(),
            })
            .eq('id', closedId),
        'update focus clock out',
      )
      const inserted = await withSupabaseRetry(
        async () =>
          supabase
            .from('clock_sessions')
            .insert({
              user_id: userId,
              clocked_in_at: now.toISOString(),
              work_date: denverCalendarDayKey(now.getTime()),
              notes: updateFocusNotes.trim(),
              job_ledger_id: selectedAssociation?.source === 'job' ? selectedAssociation?.id : null,
              bid_id: selectedAssociation?.source === 'bid' ? selectedAssociation?.id : null,
            })
            .select('id')
            .single(),
        'update focus clock in',
      )
      const newSessionId = (inserted as { id: string } | null)?.id
      if (!newSessionId) throw new Error('Update focus did not return a new session id')
      scheduleUpdateFocusLocationPatches(supabase, closedId, newSessionId)
      if (selectedAssociation && userId && typeof localStorage !== 'undefined') {
        localStorage.setItem(`clock_in_last_job_bid_${userId}`, JSON.stringify(selectedAssociation))
        setLastSelectedJobBid(selectedAssociation)
      }
      setUpdateFocusModalOpen(false)
      const workDate = denverCalendarDayKey(now.getTime())
      await Promise.all([fetchSessions(), notifyFirstClockInOfDay(workDate, userId)])
      onClockInSuccess?.()
    } catch (e) {
      setUpdateFocusError(formatErrorMessage(e, 'Failed to switch focus'))
    } finally {
      setUpdateFocusLoading(false)
    }
  }

  function renderScheduledDispatchPicks(
    disabled: boolean,
    useLastLike: 'clockIn' | 'updateFocus' | 'clockOutReview',
    onAssociatePickBefore?: () => void,
  ) {
    if (scheduledDispatchJobs.length === 0) return null
    const base =
      useLastLike === 'clockIn'
        ? {
            border: '1px solid var(--border-blue)',
            borderRadius: 6,
            background: 'var(--bg-blue-tint)',
          }
        : {
            border: '1px solid var(--border-strong)',
            borderRadius: 4,
            background: 'var(--surface)',
          }
    // J2-F9: the selected row used to be grey (var(--bg-muted)), which read as
    // disabled when it was the job the tech is clocked into. Blue tint matches the
    // modal's own search-result selection.
    const selected =
      useLastLike === 'clockIn'
        ? clockInSelectionOutlineSelected
        : focusOrReviewSelectedPickStyle
    // Clock In has no open session, so nothing is "here"; Update Focus / Clock Out
    // review put the current job first with an explicit label.
    const currentJobId = useLastLike === 'clockIn' ? null : openSession?.job_ledger_id ?? null
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          marginBottom: '0.5rem',
        }}
      >
        {orderScheduledPicksCurrentFirst(scheduledDispatchJobs, currentJobId).map(({ pick: d, isCurrent }) => {
          const u = shownPick(dispatchScheduledJobToUnified(d))
          const win = d.windowsLabel?.trim()
          const { title, address } = formatUnifiedJobSchedulePrimaryLine(u, prefixMap)
          const isSelected = selectedAssociation?.source === 'job' && selectedAssociation.id === d.jobId
          const line1 = win ? `${win} | ${title}` : title
          const line1WithHere = isCurrent ? `${YOU_ARE_HERE_LABEL} — ${line1}` : line1
          const titleAttr = address ? `${line1WithHere}\n${address}` : line1WithHere
          return (
            <button
              key={d.jobId}
              type="button"
              disabled={disabled}
              aria-current={isCurrent ? 'true' : undefined}
              title={titleAttr || undefined}
              onClick={() => {
                onAssociatePickBefore?.()
                pickByHand(u)
                setUnifiedSearchResults([])
                setUnifiedSearchText('')
                assignedJobsShownRef.current = true
              }}
              style={{
                display: 'block',
                width: '100%',
                padding: '0.25rem 0.5rem',
                textAlign: 'left',
                boxSizing: 'border-box',
                fontSize: '0.8125rem',
                cursor: disabled ? 'not-allowed' : 'pointer',
                ...(isSelected ? { ...base, ...selected } : base),
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                {isCurrent ? (
                  <span
                    style={{
                      padding: '0.05rem 0.4rem',
                      fontSize: '0.6875rem',
                      fontWeight: 600,
                      borderRadius: 999,
                      border: '1px solid var(--border-green)',
                      background: 'var(--bg-green-tint)',
                      color: 'var(--text-green-700)',
                      flexShrink: 0,
                    }}
                  >
                    {YOU_ARE_HERE_LABEL}
                  </span>
                ) : null}
                <span>{line1}</span>
              </div>
              {address ? (
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>{address}</div>
              ) : null}
            </button>
          )
        })}
      </div>
    )
  }

  function renderWorkingBoardBidPicks(
    disabled: boolean,
    useLastLike: 'clockIn' | 'updateFocus' | 'clockOutReview',
    onAssociatePickBefore?: () => void,
  ) {
    if (workingBoardBidPicks.length === 0) return null
    const base =
      useLastLike === 'clockIn'
        ? {
            border: '1px solid #a7f3d0',
            borderRadius: 6,
            background: 'var(--bg-emerald-tint)',
          }
        : {
            border: '1px solid var(--border-strong)',
            borderRadius: 4,
            background: 'var(--surface)',
          }
    const selected =
      useLastLike === 'clockIn'
        ? clockInSelectionOutlineSelected
        : focusOrReviewSelectedPickStyle
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          marginBottom: '0.5rem',
        }}
      >
        {workingBoardBidPicks.map((b) => {
          // Plain B: the trade tag renders beside the number in these chips (JP/BP → J/B rule).
          const prefix = formatBidLedgerNumberLabel(DEFAULT_BID_LEDGER_PREFIX, b.bid_number)
          const line1 = `${prefix} · ${b.project_name || '—'}`
          const sub = (b.address || '').trim() || (b.customer_name || '').trim()
          const titleAttr = sub ? `${line1}\n${sub}` : line1
          const isSelected = selectedAssociation?.source === 'bid' && selectedAssociation.id === b.id
          const tag = getBidServiceTypeTag(b.service_type_name)
          return (
            <button
              key={`working-board-${b.id}`}
              type="button"
              disabled={disabled}
              title={titleAttr || undefined}
              onClick={() => {
                onAssociatePickBefore?.()
                pickByHand(b)
                setUnifiedSearchResults([])
                setUnifiedSearchText('')
                assignedJobsShownRef.current = true
              }}
              style={{
                display: 'block',
                width: '100%',
                padding: '0.25rem 0.5rem',
                textAlign: 'left',
                boxSizing: 'border-box',
                fontSize: '0.8125rem',
                cursor: disabled ? 'not-allowed' : 'pointer',
                ...(isSelected ? { ...base, ...selected } : base),
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                {tag ? (
                  <span
                    style={{
                      padding: '0.1rem 0.35rem',
                      fontSize: '0.6875rem',
                      fontWeight: 500,
                      background: tag.color,
                      color: '#fff',
                      borderRadius: 4,
                      flexShrink: 0,
                    }}
                  >
                    {tag.tag}
                  </span>
                ) : null}
                <span>{line1}</span>
              </div>
              {sub ? (
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>{sub}</div>
              ) : null}
            </button>
          )
        })}
      </div>
    )
  }

  function renderUseLastJobBidShortcut(opts: {
    disabled: boolean
    useLastStyle: 'clockIn' | 'focusOrReview'
    /** Fired before assigning association so summary chip hides for non-search picks. */
    onAssociatePickBefore?: () => void
  }) {
    const showUseLast = Boolean(lastSelectedJobBid && !useLastHiddenBySchedule)
    if (!showUseLast || !lastSelectedJobBid) return null
    const useLastMatchesSelection =
      opts.useLastStyle === 'clockIn' &&
      selectedAssociation != null &&
      selectedAssociation.source === lastSelectedJobBid.source &&
      selectedAssociation.id === lastSelectedJobBid.id
    const useLastBtnStyle: CSSProperties =
      opts.useLastStyle === 'clockIn'
        ? useLastMatchesSelection
          ? {
              padding: '0.25rem 0.5rem',
              fontSize: '0.8125rem',
              cursor: opts.disabled ? 'not-allowed' : 'pointer',
              borderRadius: 6,
              ...clockInSelectionOutlineSelected,
            }
          : {
              padding: '0.25rem 0.5rem',
              fontSize: '0.8125rem',
              border: '1px solid var(--border-blue)',
              borderRadius: 6,
              background: 'var(--bg-blue-tint)',
              cursor: opts.disabled ? 'not-allowed' : 'pointer',
            }
        : {
            padding: '0.25rem 0.5rem',
            fontSize: '0.8125rem',
            border: '1px solid var(--border-strong)',
            borderRadius: 4,
            background: 'var(--surface)',
            cursor: opts.disabled ? 'not-allowed' : 'pointer',
          }
    return (
      <div style={{ marginTop: '0.5rem' }}>
        <button
          type="button"
          onClick={() => {
            opts.onAssociatePickBefore?.()
            pickByHand(lastSelectedJobBid)
          }}
          disabled={opts.disabled}
          style={{ ...useLastBtnStyle, alignSelf: 'flex-start' }}
        >
          Use last: {formatUnifiedResult(shownPick(lastSelectedJobBid), prefixMap)}
        </button>
      </div>
    )
  }

  /** J2-F8: standing guidance in the Clock In sheet when nothing is scheduled, assigned, or on the working board. */
  function renderClockInNoPicksGuidance() {
    const show = showClockInNoPicksGuidance({
      loading: assignedJobsListLoading,
      quickPicksEmpty,
      searchText: unifiedSearchText,
      hasSelection: selectedAssociation != null,
    })
    if (!show) return null
    const parts = clockInNoPicksGuidanceParts(clockInDispatchPhone?.display ?? null)
    return (
      <div
        role="status"
        style={{
          marginBottom: '0.5rem',
          padding: '0.5rem 0.65rem',
          border: '1px solid var(--border-amber-soft)',
          borderRadius: 6,
          background: 'var(--bg-amber-tint)',
          fontSize: '0.8125rem',
          lineHeight: 1.4,
          color: 'var(--text-700)',
        }}
      >
        <div style={{ fontWeight: 600 }}>{CLOCK_IN_NO_PICKS_HEADLINE}</div>
        <div style={{ marginTop: '0.15rem' }}>
          {parts.before}
          {parts.phone && clockInDispatchPhone ? (
            <a
              href={`tel:${clockInDispatchPhone.telHref}`}
              aria-label={`Call dispatch at ${parts.phone}`}
              style={{ fontWeight: 600, color: 'var(--text-blue-700)', whiteSpace: 'nowrap' }}
            >
              {parts.phone}
            </a>
          ) : null}
          {parts.after}
        </div>
      </div>
    )
  }

  function renderUnifiedJobBidSearchRow(disabled: boolean) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.35rem',
          width: '100%',
        }}
      >
        <BidServiceTypeSearchToggles
          serviceTypes={serviceTypes}
          enabledBidServiceTypeIds={enabledBidServiceTypeIds}
          disabled={disabled}
          onEnabledChange={setEnabledBidServiceTypeIds}
          onAfterToggle={() => setUnifiedSearchResults([])}
        />
        <input
          type="text"
          value={unifiedSearchText}
          onChange={(e) => {
            setUnifiedSearchText(e.target.value)
            setSelectedAssociation(null)
            assignedJobsShownRef.current = false
          }}
          placeholder="Search to choose other job or bid"
          disabled={disabled}
          style={{
            flex: 1,
            minWidth: 0,
            padding: '0.25rem 0.4rem',
            boxSizing: 'border-box',
            border: '1px solid var(--border-strong)',
            borderRadius: 4,
            background: 'var(--surface)',
            fontSize: '0.75rem',
            lineHeight: 1.3,
          }}
        />
      </div>
    )
  }

  if (loading) {
    return (
      <div style={{ padding: '0.5rem 1rem', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
        Loading…
      </div>
    )
  }

  const canClockIn = userName?.trim() && !openSession && !salaryUiActive
  const hasOpenSession = !!openSession
  const showMyTimeDayPreview =
    Boolean(onOpenMyTimeDayEditor) && !loading && !hasOpenSession && todaySessions.length > 0

  const myTimePreviewButton = showMyTimeDayPreview ? (
    <button
      type="button"
      onClick={() => onOpenMyTimeDayEditor?.()}
      title="View today’s time"
      aria-label="View today’s time"
      style={{
        flexShrink: 0,
        width: 48,
        height: 48,
        boxSizing: 'border-box',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#2563eb',
        color: 'white',
        border: 'none',
        borderRadius: 8,
        cursor: 'pointer',
        padding: 0,
      }}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 640 640"
        width={26}
        height={26}
        fill="currentColor"
        style={{ display: 'block' }}
        aria-hidden
      >
        <path d="M320 64C461.4 64 576 178.6 576 320C576 461.4 461.4 576 320 576C178.6 576 64 461.4 64 320C64 178.6 178.6 64 320 64zM296 184L296 320C296 328 300 335.5 306.7 340L402.7 404C413.7 411.4 428.6 408.4 436 397.3C443.4 386.2 440.4 371.4 429.3 364L344 307.2L344 184C344 170.7 333.3 160 320 160C306.7 160 296 170.7 296 184z" />
      </svg>
    </button>
  ) : null

  // The quick-time door (v2.3699): a square the size of its neighbors, right after Clock In.
  // Off the clock, hourly office roles only. `salaryUiActive` is "hours come from a salary
  // schedule"; whoever else the database would refuse is told so by the RPC's own sentence.
  const quickAddDoor = canUseQuickAdd({ role, isSalary: salaryUiActive, recordsHoursButSalary: false, readOnly, clockedIn: openSession != null }, quickAddRoles) ? (
    <button
      type="button"
      onClick={() => setQuickAddOpen(true)}
      title="Quick call or email — add 5 to 30 minutes without clocking in"
      aria-label="Quick call or email"
      style={{
        flexShrink: 0,
        width: 48,
        height: 48,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#2563eb',
        color: 'white',
        border: 'none',
        borderRadius: 8,
        cursor: 'pointer',
        padding: 0,
      }}
    >
      {/* A clock with a plus (v2.4040, the owner's pick 2026-09-28): "add time", beside Clock In — the only square in the row that carried words. */}
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={28} height={28} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ display: 'block' }} aria-hidden>
        <path d="M20.984 12.535a9 9 0 1 0-8.431 8.448" />
        <path d="M12 7v5l3 3" />
        <path d="M16 19h6M19 16v6" />
      </svg>
    </button>
  ) : null

  // The office person's phone (v2.3883, punch list #30 PR 4a-3): the clocked-in row is one line —
  // the time, Focus, Clock out — instead of two 48 px buttons that wrap to two rows at 375 px.
  const oneLineRow = (
    <div data-clock-one-line style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', width: '100%', minWidth: 0 }}>
      {/* With Break in the row (punch list #473) the time goes under the words, so a 375 px phone still shows it whole. */}
      <span style={{ flex: 1, minWidth: 0, fontSize: '0.9375rem', lineHeight: clockBreak.offered ? 1.25 : undefined, fontVariantNumeric: 'tabular-nums', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        <strong>Clocked in</strong>{' '}
        <span style={{ color: 'var(--text-muted)', display: clockBreak.offered ? 'block' : undefined }}>{clockBreak.offered ? '' : '· '}{formatElapsed(totalSecondsToday)}</span>
      </span>
      {clockBreak.offered ? <BreakPress compact disabled={clockPressBusy} busy={clockBreak.sending === 'break'} onPress={() => void clockBreak.takeBreak()} /> : null}
      <button
        type="button"
        onClick={handleOpenUpdateFocusModal}
        disabled={actionLoading || updateFocusLoading || clockOutSaving || clockOutTallyGateLoading}
        title={salaryUiActive ? 'Change job or bid focus for this shift' : 'Switch to a new focus (clocks out and starts new session)'}
        style={{ flexShrink: 0, minHeight: 40, padding: '0 0.75rem', fontSize: '0.875rem', fontWeight: 600, border: '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text-700)', cursor: 'pointer' }}
      >
        Focus
      </button>
      {salaryUiActive ? null : (
        <button
          type="button"
          onClick={handleClockOutClick}
          disabled={actionLoading || updateFocusLoading || clockOutSaving || clockOutTallyGateLoading}
          title={clockOutTallyGateLoading ? 'Checking card assignments…' : 'Clock out'}
          style={{ flexShrink: 0, minHeight: 40, padding: '0 0.75rem', fontSize: '0.875rem', fontWeight: 600, border: '1px solid #dc2626', borderRadius: 8, background: 'var(--surface)', color: 'var(--text-red-600)', cursor: 'pointer' }}
        >
          {clockOutTallyGateLoading ? 'Checking…' : 'Clock out'}
        </button>
      )}
    </div>
  )

  const topRowContent = hasOpenSession && oneLine ? (
    oneLineRow
  ) : hasOpenSession ? (
    <>
      {salaryUiActive ? null : (
      <button
        type="button"
        onClick={handleClockOutClick}
        disabled={actionLoading || updateFocusLoading || clockOutSaving || clockOutTallyGateLoading}
        title={clockOutTallyGateLoading ? 'Checking card assignments…' : 'Clock out'}
        style={{
          flex: '1 1 220px',
          minWidth: 0,
          minHeight: 48,
          boxSizing: 'border-box',
          padding: '0.5rem 1rem',
          fontSize: '1rem',
          fontWeight: 600,
          whiteSpace: 'nowrap',
          border: '2px solid #dc2626',
          borderRadius: 8,
          background: '#dc2626',
          color: 'white',
          cursor: (actionLoading || updateFocusLoading || clockOutSaving || clockOutTallyGateLoading) ? 'not-allowed' : 'pointer',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {clockOutTallyGateLoading ? 'Checking…' : `${formatElapsed(totalSecondsToday)} Clock Out`}
      </button>
      )}
      {clockBreak.offered ? <BreakPress compact={false} disabled={clockPressBusy} busy={clockBreak.sending === 'break'} onPress={() => void clockBreak.takeBreak()} /> : null}
      <button
        type="button"
        onClick={handleOpenUpdateFocusModal}
        disabled={actionLoading || updateFocusLoading || clockOutSaving || clockOutTallyGateLoading}
        title={
          salaryUiActive
            ? 'Change job or bid focus for this shift'
            : 'Switch to a new focus (clocks out and starts new session)'
        }
        style={{
          flex: '1 1 220px',
          minWidth: 0,
          minHeight: 48,
          boxSizing: 'border-box',
          padding: '0.5rem 1rem',
          fontSize: '1rem',
          fontWeight: 600,
          whiteSpace: 'nowrap',
          border: '2px solid #2563eb',
          borderRadius: 8,
          background: '#2563eb',
          color: 'white',
          cursor: (actionLoading || updateFocusLoading || clockOutSaving || clockOutTallyGateLoading) ? 'not-allowed' : 'pointer',
        }}
      >
        Update Focus
      </button>
    </>
  ) : salaryUiActive ? (
    myTimePreviewButton
  ) : clockBreak.inHand ? (
    <OnBreakRow
      brk={clockBreak.inHand}
      nowMs={clockBreak.nowMs}
      compact={oneLine}
      disabled={actionLoading}
      busy={clockBreak.sending === 'back'}
      onBack={() => void clockBreak.backToWork()}
      onClockIn={handleOpenClockInModal}
      onDone={doneForTheDay}
      trailing={<>{quickAddDoor}{myTimePreviewButton}</>}
    />
  ) : (
    <div style={{ display: 'flex', alignItems: 'stretch', gap: '0.5rem', width: '100%' }}>
      <button
        type="button"
        onClick={handleOpenClockInModal}
        disabled={!canClockIn || actionLoading}
        title={!userName?.trim() ? 'Set your name in Settings to clock in' : 'Clock in'}
        style={{
          flex: 1,
          minWidth: 0,
          padding: '0 0.5rem',
          minHeight: 48,
          height: 48,
          boxSizing: 'border-box',
          fontSize: '1.125rem',
          fontWeight: 600,
          border: `2px solid ${CLOCK_IN_ACCENT_UNDER_WORDS}`,
          borderRadius: 8,
          background: canClockIn ? CLOCK_IN_ACCENT_UNDER_WORDS : 'var(--bg-muted)',
          color: canClockIn ? CLOCK_IN_ACCENT_TEXT : 'var(--text-faint)',
          cursor: canClockIn && !actionLoading ? 'pointer' : 'not-allowed',
        }}
      >
        Clock In
      </button>
      {quickAddDoor}
      {myTimePreviewButton}
    </div>
  )

  // The clock as its last read drew it, for the line beside it (#473, call W5). With no read landed the line keeps
  // what the queue knows: a press sent before the signal was lost still reads sent.
  const clockAsRead = loading ? ('reading' as const) : loadFailed || readFailure ? null : clockAsReadOf(openSession?.id ?? null, todaySessions)

  return (
    <>
    {topRowContent ? (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', width: '100%', marginBottom: embedded ? 0 : '1rem' }}>
      {topRowContent}
    </div>
    ) : null}
      {/* The line beside the clock flips with the strip (punch list #163 PR 2): waiting, sent, or could not be sent. */}
      <ClockPressLine style={{ margin: embedded ? '0.25rem 0 0' : '-0.5rem 0 0.75rem' }} clock={clockAsRead} />
      {/* The clock's own read with no signal (v2.6198): its read words, never the write sentence, and it reads again by itself. */}
      <OfflineRetryPanel
        failure={readFailure}
        onRetry={fetchSessions}
        surface="clock-read"
        idempotent
        offlineMessage={CLOCK_READ_OFFLINE_WORDS}
        style={{ margin: embedded ? '0.25rem 0 0' : '-0.5rem 0 0.75rem' }}
        messageStyle={{ fontSize: '0.8125rem' }}
      />
      {error && (
        <span style={{ color: 'var(--text-red-600)', fontSize: '0.875rem' }} data-testid="clock-load-error">
          {/* The button says it, so the sentence does not. */}
          {loadFailed ? error.replace(/\s*Try again\.$/, '') : error}
          {loadFailed ? (
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setLoading(true)
                void fetchSessions().finally(() => setLoading(false))
              }}
              style={{ marginLeft: '0.5rem', padding: '0.15rem 0.6rem', minHeight: 32, border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--surface)', color: 'var(--text-strong)', font: 'inherit', fontSize: '0.8125rem', cursor: 'pointer' }}
              data-testid="clock-load-retry"
            >
              {loading ? 'Loading…' : 'Try again'}
            </button>
          ) : null}
        </span>
      )}
      {clockInModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="clock-in-modal-title"
          // Above the job window (1010) and the crew's plain window (1004): Leaving opens this when the tech is off the clock
          // (punch list #189, the Leaving PR), and at 1000 it stood unseen behind the window on a phone.
          style={{ position: 'fixed', padding: 'calc(1rem + env(safe-area-inset-top, 0px)) 1rem calc(1rem + env(safe-area-inset-bottom, 0px))', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: UPDATE_FOCUS_OVERLAY_Z_INDEX }}
          onClick={() => !actionLoading && setClockInModalOpen(false)}
        >
          <div
            id="clock-in-modal"
            style={{
              // var(--surface), not the old hardcoded #fefcfb: in dark mode the
              // headings inherit near-white text, which vanished on a fixed
              // light panel (v2.1482, user-reported on mobile).
              background: 'var(--surface)',
              padding: '1.5rem',
              borderRadius: 12,
              maxWidth: 480,
              width: '90%',
              maxHeight: 'min(90vh, 100%)',
              overflowY: 'auto',
              boxSizing: 'border-box',
              boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
              borderTop: `4px solid ${CLOCK_IN_ACCENT_ORANGE}`,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <style>{`#clock-in-modal textarea:focus,#clock-in-modal textarea:focus-visible,#clock-in-modal input[type=text]:focus,#clock-in-modal input[type=text]:focus-visible,#clock-in-modal button:focus-visible{outline:2px solid ${CLOCK_IN_ACCENT_ORANGE};outline-offset:2px}`}</style>
            <h3 id="clock-in-modal-title" style={{ marginTop: 0, marginBottom: '1rem', textAlign: 'center' }}>Ready to clock in?</h3>
            <label style={{ display: 'block', marginBottom: '0.5rem' }}>
              <span style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 500 }}>What do you plan to accomplish?</span>
              <textarea
                ref={clockInNotesRef}
                value={clockInNotes}
                onChange={(e) => setClockInNotes(e.target.value)}
                placeholder="e.g. Rough-in, Bid for Kiki, Hydrostatic test"
                rows={3}
                disabled={actionLoading}
                style={{ width: '100%', padding: '0.5rem', boxSizing: 'border-box', border: '2px solid #64748b', borderRadius: 6, background: 'var(--surface)' }}
              />
              {/* The press under the sheet is dead while this box is empty (punch list #446, v2.8624): this line says what brings it alive. */}
              {clockNoteEmpty(clockInNotes) ? (
                <span data-clock-in-plan-empty style={{ display: 'block', marginTop: 4, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                  {CLOCK_IN_PLAN_EMPTY_LINE}
                </span>
              ) : null}
            </label>
            <div style={{ marginBottom: '0.5rem' }}>
              <div style={{ marginBottom: '0.25rem' }}>
                <span style={{ fontWeight: 500 }}>{CLOCK_IN_JOB_OR_BID_QUESTION}</span>
              </div>
              {selectedAssociation && associationChipFromSearch && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                  <span style={clockInSelectedAssociationChipStyle}>
                    {(() => {
                      const t = serviceTypeTagForUnifiedRow(selectedAssociation)
                      return t ? (
                        <span style={{ padding: '0.1rem 0.35rem', fontSize: '0.6875rem', fontWeight: 500, background: t.color, color: '#fff', borderRadius: 4 }}>
                          {t.tag}
                        </span>
                      ) : null
                    })()}
                    {formatUnifiedResult(shownPick(selectedAssociation), prefixMap, { plainTradePrefixes: true })}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAssociationChipFromSearch(false)
                      pickByHand(null)
                      setUnifiedSearchResults([])
                    }}
                    disabled={actionLoading}
                    style={{ padding: '0.35rem 0.75rem', fontSize: '0.875rem', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--surface)', cursor: actionLoading ? 'not-allowed' : 'pointer' }}
                  >
                    Clear
                  </button>
                </div>
              )}
              {renderScheduledDispatchPicks(actionLoading, 'clockIn', () => setAssociationChipFromSearch(false))}
              {renderWorkingBoardBidPicks(actionLoading, 'clockIn', () => setAssociationChipFromSearch(false))}
              {renderClockInNoPicksGuidance()}
              {renderUnifiedJobBidSearchRow(actionLoading)}
              {unifiedSearchText.trim() !== '' &&
                (unifiedSearchResults.length > 0 || assignedJobsListLoading) && (
                <div style={{ maxHeight: 160, overflow: 'auto', border: '1px solid var(--border)', borderRadius: 4, marginTop: '0.25rem' }}>
                  {assignedJobsListLoading && unifiedSearchResults.length === 0 ? (
                    <div style={{ padding: '0.75rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>Loading…</div>
                  ) : (
                    unifiedSearchResults.map((r) => (
                      <button
                        key={`${r.source}-${r.id}`}
                        type="button"
                        onClick={() => {
                          pickByHand(r)
                          setAssociationChipFromSearch(true)
                          setUnifiedSearchResults([])
                          setUnifiedSearchText('')
                        }}
                        style={{
                          display: 'block',
                          width: '100%',
                          padding: '0.5rem 0.75rem',
                          textAlign: 'left',
                          fontSize: '0.875rem',
                          cursor: 'pointer',
                          boxSizing: 'border-box',
                          ...(selectedAssociation &&
                          selectedAssociation.source === r.source &&
                          selectedAssociation.id === r.id
                            ? { ...clockInSelectionOutlineSelected, borderRadius: 4 }
                            : {
                                border: 'none',
                                background: 'var(--surface)',
                                borderBottom: '1px solid var(--border)',
                              }),
                        }}
                      >
                        {(() => {
                          const t = serviceTypeTagForUnifiedRow(r)
                          return t ? (
                            <span style={{ marginRight: '0.35rem', padding: '0.1rem 0.35rem', fontSize: '0.6875rem', fontWeight: 500, background: t.color, color: '#fff', borderRadius: 4 }}>
                              {t.tag}
                            </span>
                          ) : null
                        })()}
                        {formatUnifiedResult(shownPick(r), prefixMap, { plainTradePrefixes: true })}
                      </button>
                    ))
                  )}
                </div>
              )}
              {renderUseLastJobBidShortcut({
                disabled: actionLoading,
                useLastStyle: 'clockIn',
                onAssociatePickBefore: () => setAssociationChipFromSearch(false),
              })}
            </div>
            {/* A punch is a write: Retry is a tap, never automatic — the person re-sends it (J2-F3). */}
            <OfflineRetryPanel
              failure={clockInFailure}
              onRetry={handleCompleteClockIn}
              surface="clock-in"
              busy={actionLoading}
              style={{ margin: '0 0 0.75rem 0' }}
              messageStyle={{ color: 'var(--text-red-600)' }}
            />
            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem', justifyContent: 'space-between' }}>
              <button
                type="button"
                onClick={() => !actionLoading && setClockInModalOpen(false)}
                disabled={actionLoading}
                style={{ padding: '0.5rem 1rem', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--surface)', cursor: actionLoading ? 'not-allowed' : 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCompleteClockIn}
                disabled={actionLoading || clockNoteEmpty(clockInNotes)}
                style={
                  clockNoteEmpty(clockInNotes)
                    ? { padding: '0.5rem 1rem', border: '1px solid transparent', borderRadius: 6, background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'not-allowed' }
                    : {
                        padding: '0.5rem 1rem',
                        border: `1px solid ${CLOCK_IN_ACCENT_UNDER_WORDS}`,
                        borderRadius: 6,
                        background: CLOCK_IN_ACCENT_UNDER_WORDS,
                        color: CLOCK_IN_ACCENT_TEXT,
                        cursor: actionLoading ? 'not-allowed' : 'pointer',
                      }
                }
              >
                {actionLoading ? 'Clocking in…' : 'Complete Clock In'}
              </button>
            </div>
          </div>
        </div>
      )}
      {updateFocusModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="update-focus-modal-title"
          style={{
            position: 'fixed',
            padding: 'calc(1rem + env(safe-area-inset-top, 0px)) 1rem calc(1rem + env(safe-area-inset-bottom, 0px))',
            inset: 0,
            background: 'rgba(0,0,0,0.7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: UPDATE_FOCUS_OVERLAY_Z_INDEX,
          }}
          onClick={() => !updateFocusLoading && setUpdateFocusModalOpen(false)}
        >
          <div
            id="update-focus-modal"
            style={{
              background: 'var(--surface)',
              padding: '1.5rem',
              borderRadius: 8,
              maxWidth: 480,
              width: '90%',
              maxHeight: 'min(90vh, 100%)',
              overflowY: 'auto',
              boxSizing: 'border-box',
              boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <style>{`#update-focus-modal textarea:focus,#update-focus-modal input[type=text]:focus,#update-focus-modal input[type=text]:focus-visible{outline:2px solid #3b82f6;outline-offset:2px}`}</style>
            <h3 id="update-focus-modal-title" style={{ marginTop: 0, marginBottom: salaryUiActive ? '0.5rem' : '1rem', textAlign: 'center' }}>Update Focus</h3>
            {salaryUiActive ? (
              <p style={{ margin: '0 0 1rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
                Link this shift to a different job or bid. Your session times stay the same.
              </p>
            ) : null}
            <label style={{ display: 'block', marginBottom: '0.5rem' }}>
              <span style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 500 }}>What are you now going to work on?</span>
              <textarea
                ref={updateFocusNotesRef}
                value={updateFocusNotes}
                onChange={(e) => setUpdateFocusNotes(e.target.value)}
                placeholder="e.g. Trim set at 456 Oak Ave"
                rows={3}
                disabled={updateFocusLoading}
                style={{ width: '100%', padding: '0.5rem', boxSizing: 'border-box', border: '2px solid #64748b', borderRadius: 6, background: 'var(--surface)' }}
              />
            </label>
            <div style={{ marginBottom: '0.5rem' }}>
              <div style={{ marginBottom: '0.25rem' }}>
                <span style={{ fontWeight: 500 }}>Update the Job or Bid you are working on?</span>
              </div>
              {selectedAssociation && (associationChipFromSearch || showUpdateFocusAssociationChip) && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                  <span style={{ flex: 1, padding: '0.5rem', background: 'var(--bg-muted)', borderRadius: 4, fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    {(() => {
                      const t = serviceTypeTagForUnifiedRow(selectedAssociation)
                      return t ? (
                        <span style={{ padding: '0.1rem 0.35rem', fontSize: '0.6875rem', fontWeight: 500, background: t.color, color: '#fff', borderRadius: 4 }}>
                          {t.tag}
                        </span>
                      ) : null
                    })()}
                    {formatUnifiedResult(shownPick(selectedAssociation), prefixMap, { plainTradePrefixes: true })}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAssociationChipFromSearch(false)
                      pickByHand(null)
                    }}
                    disabled={updateFocusLoading}
                    style={{ padding: '0.35rem 0.75rem', fontSize: '0.875rem', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--surface)', cursor: updateFocusLoading ? 'not-allowed' : 'pointer' }}
                  >
                    Clear
                  </button>
                </div>
              )}
              {renderScheduledDispatchPicks(updateFocusLoading, 'updateFocus', () => setAssociationChipFromSearch(false))}
              {renderWorkingBoardBidPicks(updateFocusLoading, 'updateFocus', () => setAssociationChipFromSearch(false))}
              {renderUnifiedJobBidSearchRow(updateFocusLoading)}
              {unifiedSearchText.trim() !== '' &&
                (unifiedSearchResults.length > 0 || assignedJobsListLoading) && (
                <div style={{ maxHeight: 160, overflow: 'auto', border: '1px solid var(--border)', borderRadius: 4, marginTop: '0.25rem' }}>
                  {assignedJobsListLoading && unifiedSearchResults.length === 0 ? (
                    <div style={{ padding: '0.75rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>Loading…</div>
                  ) : (
                    unifiedSearchResults.map((r) => (
                      <button
                        key={`${r.source}-${r.id}`}
                        type="button"
                        onClick={() => {
                          pickByHand(r)
                          setAssociationChipFromSearch(true)
                          setUnifiedSearchResults([])
                          setUnifiedSearchText('')
                        }}
                        style={{ display: 'block', width: '100%', padding: '0.5rem 0.75rem', textAlign: 'left', border: 'none', background: selectedAssociation && selectedAssociation.source === r.source && selectedAssociation.id === r.id ? 'var(--bg-blue-tint)' : 'var(--surface)', cursor: 'pointer', borderBottom: '1px solid var(--border)', fontSize: '0.875rem' }}
                      >
                        {(() => {
                          const t = serviceTypeTagForUnifiedRow(r)
                          return t ? (
                            <span style={{ marginRight: '0.35rem', padding: '0.1rem 0.35rem', fontSize: '0.6875rem', fontWeight: 500, background: t.color, color: '#fff', borderRadius: 4 }}>
                              {t.tag}
                            </span>
                          ) : null
                        })()}
                        {formatUnifiedResult(shownPick(r), prefixMap, { plainTradePrefixes: true })}
                      </button>
                    ))
                  )}
                </div>
              )}
              {renderUseLastJobBidShortcut({
                disabled: updateFocusLoading,
                useLastStyle: 'focusOrReview',
                onAssociatePickBefore: () => setAssociationChipFromSearch(false),
              })}
            </div>
            {updateFocusError && (
              <p style={{ color: 'var(--text-red-600)', fontSize: '0.875rem', margin: '0 0 0.75rem 0' }}>{updateFocusError}</p>
            )}
            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem', justifyContent: 'space-between' }}>
              <button
                type="button"
                onClick={() => !updateFocusLoading && setUpdateFocusModalOpen(false)}
                disabled={updateFocusLoading}
                style={{ padding: '0.5rem 1rem', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--surface)', cursor: updateFocusLoading ? 'not-allowed' : 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleUpdateFocus}
                disabled={(!salaryUiActive && !updateFocusNotes.trim()) || updateFocusLoading}
                style={{
                  padding: '0.5rem 1rem',
                  border: '1px solid #2563eb',
                  borderRadius: 4,
                  background: '#2563eb',
                  color: 'white',
                  cursor: (salaryUiActive || updateFocusNotes.trim()) && !updateFocusLoading ? 'pointer' : 'not-allowed',
                }}
              >
                {updateFocusLoading ? (salaryUiActive ? 'Saving…' : 'Switching…') : salaryUiActive ? 'Save focus' : 'Switch Focus'}
              </button>
            </div>
          </div>
        </div>
      )}
      <TallyPreClockOutModal
        open={tallyPreClockOutOpen}
        onContinueToClockOut={handleContinueFromTallyPreClockOut}
        unlinkedRows={tallyPreUnlinkedRows}
        recentJobs={tallyPreRecentJobs}
        linkedDebitCards={tallyPreLinkedDebitCards}
        onAfterAssignSaved={() => {
          void refreshTallyPreClockOutUnlinked()
        }}
      />
      {ownClock ? <DoneForTheDayBidDay userId={userId} role={role} prefixMap={prefixMap} asked={doneListAsked} onClose={closeDoneList} /> : null}
      {clockOutReviewOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="clock-out-review-modal-title"
          style={{ position: 'fixed', padding: 'calc(1rem + env(safe-area-inset-top, 0px)) 1rem calc(1rem + env(safe-area-inset-bottom, 0px))', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
          onClick={() => !clockOutSaving && setClockOutReviewOpen(false)}
        >
          <div
            id="clock-out-review-modal"
            style={{
              background: 'var(--surface)',
              padding: '1.5rem',
              borderRadius: 8,
              maxWidth: 480,
              width: '90%',
              maxHeight: 'min(90vh, 100%)',
              overflowY: 'auto',
              boxSizing: 'border-box',
              boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <style>{`#clock-out-review-modal textarea:focus,#clock-out-review-modal input[type=text]:focus,#clock-out-review-modal input[type=text]:focus-visible{outline:2px solid #dc2626;outline-offset:2px}`}</style>
            <h3 id="clock-out-review-modal-title" style={{ marginTop: 0, marginBottom: '1rem', textAlign: 'center' }}>{CLOCK_OUT_REVIEW_TITLE}</h3>
            {bidDay.show ? (
              <ClockOutBidDay
                list={bidDay.list}
                board={bidDay.board}
                disabled={clockOutSaving}
                noteBelow
                onToggle={bidDay.toggle}
                onSay={bidDay.say}
                onAddFromBoard={(bidId) => {
                  const pick = workingBoardBidPicks.find((b) => b.id === bidId)
                  if (pick) bidDay.add(pick)
                }}
              />
            ) : null}
            <label style={{ display: 'block', marginBottom: '0.5rem' }}>
              <span style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 500 }}>{clockOutListAnswers ? 'Anything else?' : 'What did you work on?'}</span>
              <textarea
                ref={clockOutNotesRef}
                value={clockOutReviewNotes}
                onChange={(e) => setClockOutReviewNotes(e.target.value)}
                placeholder={bidDay.show ? 'e.g. Site walk, calls, plans on paper' : 'e.g. Trim set at 456 Oak Ave'}
                rows={clockOutListAnswers ? 2 : 3}
                disabled={clockOutSaving}
                style={{ width: '100%', padding: '0.5rem', boxSizing: 'border-box', border: '2px solid #64748b', borderRadius: 6, background: 'var(--surface)' }}
              />
              {clockOutNoteFilled ? <span style={{ display: 'block', marginTop: 4, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{CLOCK_OUT_NOTE_FILLED_LINE}</span> : null}
              {/* The box opens on the plan typed at clock in, so clock out is one press (punch list #189). It says so while the plan stands untouched (punch list #445). */}
              {clockOutPlanLineShows({ seed: clockOutNoteOpenedOn, text: clockOutReviewNotes, filledFromReports: clockOutNoteFilled }) ? (
                <span data-clock-out-note-from-plan style={{ display: 'block', marginTop: 4, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                  {CLOCK_OUT_NOTE_FROM_PLAN_LINE}
                </span>
              ) : null}
              {clockOutListAnswers && !clockOutNoteFilled && clockNoteEmpty(clockOutReviewNotes) ? <span style={{ display: 'block', marginTop: 4, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>You can leave this empty.</span> : null}
              {/* With the bid day's list answered (v2.8610) the box may stay empty; otherwise the press under it is dead until it has words (v2.8624). */}
              {!clockOutListAnswers && clockNoteEmpty(clockOutReviewNotes) ? (
                <span data-clock-out-note-empty style={{ display: 'block', marginTop: 4, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                  {CLOCK_OUT_NOTE_EMPTY_LINE}
                </span>
              ) : null}
            </label>
            <div style={{ marginBottom: '0.5rem' }}>
              <div style={{ marginBottom: '0.25rem' }}>
                <span style={{ fontWeight: 500 }}>What Job or Bid were you working on?</span>
              </div>
              {selectedAssociation && associationChipFromSearch && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                  <span style={{ flex: 1, padding: '0.5rem', background: 'var(--bg-muted)', borderRadius: 4, fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    {(() => {
                      const t = serviceTypeTagForUnifiedRow(selectedAssociation)
                      return t ? (
                        <span style={{ padding: '0.1rem 0.35rem', fontSize: '0.6875rem', fontWeight: 500, background: t.color, color: '#fff', borderRadius: 4 }}>
                          {t.tag}
                        </span>
                      ) : null
                    })()}
                    {formatUnifiedResult(shownPick(selectedAssociation), prefixMap, { plainTradePrefixes: true })}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAssociationChipFromSearch(false)
                      pickByHand(null)
                    }}
                    disabled={clockOutSaving}
                    style={{ padding: '0.35rem 0.75rem', fontSize: '0.875rem', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--surface)', cursor: clockOutSaving ? 'not-allowed' : 'pointer' }}
                  >
                    Clear
                  </button>
                </div>
              )}
              {renderScheduledDispatchPicks(clockOutSaving, 'clockOutReview', () => setAssociationChipFromSearch(false))}
              {renderWorkingBoardBidPicks(clockOutSaving, 'clockOutReview', () => setAssociationChipFromSearch(false))}
              {renderUnifiedJobBidSearchRow(clockOutSaving)}
              {unifiedSearchText.trim() !== '' &&
                (unifiedSearchResults.length > 0 || assignedJobsListLoading) && (
                <div style={{ maxHeight: 160, overflow: 'auto', border: '1px solid var(--border)', borderRadius: 4, marginTop: '0.25rem' }}>
                  {assignedJobsListLoading && unifiedSearchResults.length === 0 ? (
                    <div style={{ padding: '0.75rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>Loading…</div>
                  ) : (
                    unifiedSearchResults.map((r) => (
                      <button
                        key={`${r.source}-${r.id}`}
                        type="button"
                        onClick={() => {
                          pickByHand(r)
                          // A bid picked here is a bid the app missed: it joins the list of the day.
                          if (bidDay.show && r.source === 'bid') bidDay.add(r)
                          setAssociationChipFromSearch(true)
                          setUnifiedSearchResults([])
                          setUnifiedSearchText('')
                        }}
                        style={{
                          display: 'block',
                          width: '100%',
                          padding: '0.5rem 0.75rem',
                          textAlign: 'left',
                          border: 'none',
                          background: selectedAssociation && selectedAssociation.source === r.source && selectedAssociation.id === r.id ? 'var(--bg-blue-tint)' : 'var(--surface)',
                          cursor: 'pointer',
                          borderBottom: '1px solid var(--border)',
                          fontSize: '0.875rem',
                        }}
                      >
                        {(() => {
                          const t = serviceTypeTagForUnifiedRow(r)
                          return t ? (
                            <span style={{ marginRight: '0.35rem', padding: '0.1rem 0.35rem', fontSize: '0.6875rem', fontWeight: 500, background: t.color, color: '#fff', borderRadius: 4 }}>
                              {t.tag}
                            </span>
                          ) : null
                        })()}
                        {formatUnifiedResult(shownPick(r), prefixMap, { plainTradePrefixes: true })}
                      </button>
                    ))
                  )}
                </div>
              )}
              {renderUseLastJobBidShortcut({
                disabled: clockOutSaving,
                useLastStyle: 'focusOrReview',
                onAssociatePickBefore: () => setAssociationChipFromSearch(false),
              })}
              {canLeaveJobFieldReport(role) && scheduledDispatchJobs.length > 0 ? (
                <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border)' }}>
                  <div
                    style={{
                      fontSize: '0.8125rem',
                      fontWeight: 600,
                      color: 'var(--text-700)',
                      marginBottom: '0.35rem',
                    }}
                  >
                    Missing reports from today (click to make report):
                  </div>
                  {missingReportsCheckLoading ? (
                    <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>Checking…</p>
                  ) : scheduledJobsMissingReport.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {scheduledJobsMissingReport.map((d) => {
                          const u = shownPick(dispatchScheduledJobToUnified(d))
                          const win = d.windowsLabel?.trim()
                          const { title, address } = formatUnifiedJobSchedulePrimaryLine(u, prefixMap)
                          const line1 = win ? `${win} | ${title}` : title
                          return (
                            <button
                              key={d.jobId}
                              type="button"
                              disabled={clockOutSaving}
                              onClick={() => {
                                if (clockOutSaving) return
                                setClockOutLeaveReportJob({
                                  id: d.jobId,
                                  hcpNumber: effectiveJobLedgerNumber(d.hcp_number, d.click_number) || '—',
                                  jobName: d.job_name,
                                  jobAddress: d.job_address || '—',
                                })
                              }}
                              style={{
                                display: 'block',
                                width: '100%',
                                padding: '0.25rem 0.5rem',
                                textAlign: 'left',
                                boxSizing: 'border-box',
                                fontSize: '0.8125rem',
                                cursor: clockOutSaving ? 'not-allowed' : 'pointer',
                                border: '1px solid #fecaca',
                                borderRadius: 4,
                                background: 'var(--bg-red-tint)',
                              }}
                            >
                              <div>{line1}</div>
                              {address ? (
                                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                                  {address}
                                </div>
                              ) : null}
                            </button>
                          )
                        })}
                    </div>
                  ) : (
                    <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                      You've reported on all Dispatch-scheduled jobs today.
                    </p>
                  )}
                </div>
              ) : null}
            </div>
            {/* Equipment pre-use check (punch list #270, SPIKE): the leaving check as a stop before the press */}
            {openSession ? <ClockOutMachinesStop jobId={clockOutJob({ pick: clockOutPickOf(selectedAssociation), touched: clockOutPickTouchedRef.current, session: openSession }).jobLedgerId} userId={authUser?.id ?? null} byName={profileName ?? null} /> : null}
            <OfflineRetryPanel
              failure={clockOutReviewFailure}
              onRetry={handleCompleteClockOutReview}
              surface="clock-out"
              busy={clockOutSaving}
              style={{ margin: '0 0 0.75rem 0' }}
              messageStyle={{ color: 'var(--text-red-600)' }}
            />
            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem', justifyContent: 'space-between' }}>
              <button
                type="button"
                onClick={() => !clockOutSaving && setClockOutReviewOpen(false)}
                disabled={clockOutSaving}
                style={{ padding: '0.5rem 1rem', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--surface)', cursor: clockOutSaving ? 'not-allowed' : 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleCompleteClockOutReview()
                }}
                disabled={(!clockOutListAnswers && clockNoteEmpty(clockOutReviewNotes)) || clockOutSaving}
                style={
                  !clockOutListAnswers && clockNoteEmpty(clockOutReviewNotes)
                    ? { padding: '0.5rem 1rem', border: '1px solid transparent', borderRadius: 4, background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'not-allowed' }
                    : {
                        padding: '0.5rem 1rem',
                        border: '1px solid #dc2626',
                        borderRadius: 4,
                        background: '#dc2626',
                        color: 'white',
                        cursor: clockOutSaving ? 'not-allowed' : 'pointer',
                      }
                }
              >
                {clockOutSaving ? 'Clocking out…' : bidDayPressLabel('Complete clock out', bidDay.show ? bidDay.list.keptCount : 0)}
              </button>
            </div>
          </div>
        </div>
      )}
    {clockOutLeaveReportJob ? (
      <AdditionalReportModal
        open
        onClose={() => setClockOutLeaveReportJob(null)}
        onSaved={() => {
          setClockOutLeaveReportJob(null)
          setScheduledMissingReportsNonce((n) => n + 1)
          onFieldReportSaved?.()
        }}
        onReportSaved={() => {
          setScheduledMissingReportsNonce((n) => n + 1)
          onFieldReportSaved?.()
        }}
        authUserId={userId}
        userRole={role}
        jobId={clockOutLeaveReportJob.id}
        hcpNumber={clockOutLeaveReportJob.hcpNumber}
        jobName={clockOutLeaveReportJob.jobName}
        jobAddress={clockOutLeaveReportJob.jobAddress}
        overlayZIndex={1100}
      />
    ) : null}
    <QuickTimeAddSheet
      open={quickAddOpen}
      onClose={() => setQuickAddOpen(false)}
      sessions={todaySessions}
      onAdded={({ minutes }) => {
        showToast(`Added ${minutes} min to today — it goes to approval like any entry.`, 'success')
        void fetchSessions()
      }}
    />
    <TrialVerdictPrompt
      open={trialVerdictCards.length > 0}
      cards={trialVerdictCards}
      userId={userId}
      onCardDone={(done) => {
        const left = trialVerdictCards.filter((c) => c.key !== done.key)
        setTrialVerdictCards(left)
        if (left.length === 0 && crewDeckAfterTrial) setTeamFeedbackOpen(true)
      }}
      onClose={() => {
        setTrialVerdictCards([])
        if (crewDeckAfterTrial) setTeamFeedbackOpen(true)
      }}
    />
    <CrewReviewDeck
      open={teamFeedbackOpen}
      onClose={() => setTeamFeedbackOpen(false)}
      userId={userId}
      source="clock_out_prompt"
    />
    {weekSheet && userId ? <YourWeekSheet open userId={userId} clockedOutIso={weekSheet.clockedOutIso} onClose={() => setWeekSheet(null)} /> : null}
    {papersJob ? (
      <JobPapersGateModal
        jobId={papersJob}
        role={role}
        zIndex={PAPERS_PROMPT_Z_INDEX}
        onClose={() => setPapersJob(null)}
        onOpenJob={() => {
          void rereadJobsClosedToMe().then(() => setPapersJob(null))
        }}
      />
    ) : null}
    </>
  )
}
