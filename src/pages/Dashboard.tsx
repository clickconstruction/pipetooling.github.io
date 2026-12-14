import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { isOwnerOrDev } from '../lib/doorRoles'
import { useRealtimeChannel } from '../hooks/useRealtimeChannel'
import { getCurrentUserName as getCurrentUserNameById } from '../lib/getCurrentUserName'
import { PhoneAttention } from '../components/messages/PhoneAttention'
import { canOpenMessages } from '../lib/gc/access'
import { useAuth } from '../hooks/useAuth'
import { useDocumentVisibility } from '../hooks/useDocumentVisibility'
import { isAssistantLike, isSubcontractorLikeRole } from '../lib/subcontractorLikeRole'
import { usePageMode } from '../hooks/usePageMode'
import { jobModeActiveSource, readJobModeStoredValue } from '../lib/jobModeToggle'
import { recordJobModeEnabledOncePerSession } from '../lib/jobModeTelemetry'
import DashboardJobModeCard from '../components/jobMode/DashboardJobModeCard'
import { JobModeShortPage } from '../components/jobMode/JobModeShortPage'
import { JobModeTopRow } from '../components/jobMode/JobModeTopRow'
import { loadTopRowWeekHours } from '../lib/jobMode/topRowIo'
import { JOB_MODE_SHORT_WORDS, jobModeShortOn, jobModeShortScheduleRead, jobModeShortTomorrow } from '../lib/jobMode/jobModeShort'
import { useTrainingCoursesOwed } from '../hooks/useTrainingCoursesOwed'
import DashboardYourRecordCard from '../components/dashboard/DashboardYourRecordCard'
import { DashboardCustomerWordsStrip } from '../components/dashboard/DashboardCustomerWordsStrip'
import { DashboardYourWeekCard } from '../components/dashboard/DashboardYourWeekCard'
import { clockStripDraws } from '../lib/dashboard/clockStripDraws'
import { MissedClockInDoor } from '../components/clock/MissedClockInDoor'
import TurnawayModal from '../components/jobMode/TurnawayModal'
import JobReportsModal from '../components/JobReportsModal'
import AdditionalReportModal from '../components/AdditionalReportModal'
import OfflineRetryPanel from '../components/OfflineRetryPanel'
import {
  DASHBOARD_CLOCK_STRIP_SCOPE_KEY,
  readClockStripScopeFromStorage,
  stripScopeEligible,
} from '../lib/dashboardClockStripScopeStorage'
import { billingJobMatchesSearch } from '../lib/jobs/billingTab'
import { DashboardUpcomingInspectionsSection } from '../components/dashboard/DashboardUpcomingInspectionsSection'
import { DashboardRecentReportsSection } from '../components/dashboard/DashboardRecentReportsSection'
import { DashboardMyBidsSection } from '../components/dashboard/DashboardMyBidsSection'
import { SectionDock } from '../components/SectionDock'
import { BackToTop } from '../components/BackToTop'
import {
  getPinnedForUserFromSupabase,
  type PinnedItem,
} from '../lib/pinnedTabs'
import { useToastContext } from '../contexts/ToastContext'
import { useJobFormModal } from '../contexts/JobFormModalContext'
import { useJobDetailModal } from '../contexts/JobDetailModalContext'
import { useWeeklyTeamLaborTotal } from '../hooks/useWeeklyTeamLaborTotal'
import { useBilledTotal } from '../hooks/useBilledTotal'
import { useZzTestJobsHidden } from '../lib/jobs/zzTestJobSwitch'
import { useSupplyHousesAPTotal } from '../hooks/useSupplyHousesAPTotal'
import { useSubLaborDueTotal } from '../hooks/useSubLaborDueTotal'
import { useIsMobile } from '../hooks/useIsMobile'
import { PhoneFold } from '../components/dashboard/PhoneFold'
import { isPhoneOfficeRole } from '../lib/dashboard/phoneOffice'
import { needsYouDashboardDoor, needsYouJobModeDoor } from '../lib/phoneLayout/needsYouPlace'
import { useNewPhoneLayout } from '../hooks/useNewPhoneLayout'
import { canHaveShortDashboard, isShortDashboardHomePress, SHORT_DASHBOARD_WORDS } from '../lib/dashboard/shortDashboard'
import { useDashboardView } from '../hooks/useDashboardView'
import DashboardShortHome from '../components/dashboard/DashboardShortView'
import { DashboardMyNumbers } from '../components/dashboard/DashboardMyNumbers'
import { billingPipelineFoldHeadline, crewDayFoldHeadline, myTimeFoldHeadline, recentReportsFoldHeadline, hideEmptyMySchedule, myInboxFoldHeadline, teamsInboxFoldHeadline, whosInFoldHeadline } from '../lib/dashboard/phoneFolds'
import { todayYmdInAppTz } from '../utils/dateUtils'
import { useFirstAssistantDispatchPhone } from '../hooks/useFirstAssistantDispatchPhone'
import ClockInOutButton from '../components/ClockInOutButton'
import { DashboardContractSigningPromptModal } from '../components/DashboardContractSigningPromptModal'
import CrewReviewDeck from '../components/team-feedback/CrewReviewDeck'
import { fetchTeamFeedbackSettings } from '../lib/teamFeedback'
import DashboardMyTimeSection from '../components/DashboardMyTimeSection'
import DashboardMyVehicleCard from '../components/DashboardMyVehicleCard'
import { DashboardTrainingSection } from '../components/dashboard/DashboardTrainingSection'
import { DashboardMyTimeDayEditorModal } from '../components/DashboardMyTimeDayEditorModal'
import DashboardDevRejectedNotification from '../components/DashboardDevRejectedNotification'
import DashboardMyTeamPendingBanner from '../components/DashboardMyTeamPendingBanner'
import DashboardFinancialsSection from '../components/DashboardFinancialsSection'
import { DashboardPinnedQuickRow } from '../components/dashboard/DashboardPinnedQuickRow'
import { filterPinnedByRole } from '../lib/dashboardPinnedRow'
import { DashboardTeamActiveClockStrip } from '../components/DashboardTeamActiveClockStrip'
import { useDashboardMyTeamSectionState } from '../hooks/useDashboardMyTeamSectionState'
import { useApplyScheduleProportions } from '../hooks/useApplyScheduleProportions'
import { ApplyScheduleApprovedConfirmModal } from '../components/clock-sessions/ApplyScheduleApprovedConfirmModal'
import { useDispatchInbox } from '../hooks/useDispatchInbox'
import { summarizeOpenDispatchAging } from '../lib/dispatchInboxAging'
import { DISPATCH_REQUESTS_MIN_AGE_DAYS } from '../lib/ageState'
import { useEstimatorInbox } from '../hooks/useEstimatorInbox'
import { DispatchDismissedItemsModal } from '../components/DispatchDismissedItemsModal'
import CreateTripChargeModal, { type CreateTripChargeTarget } from '../components/CreateTripChargeModal'
import { DashboardTeamsInboxCard } from '../components/dashboard/DashboardTeamsInboxCard'
import { DashboardProjectsCard } from '../components/dashboard/DashboardProjectsCard'
import { DashboardSubMoneySection } from '../components/dashboard/DashboardSubMoneySection'
import { DashboardOverheadCard } from '../components/dashboard/DashboardOverheadCard'
import { WriteSomeoneUpDoor } from '../components/writeUp/WriteSomeoneUpDoor'
import { DashboardPartnerLedgerSection } from '../components/dashboard/DashboardPartnerLedgerSection'
import { DashboardPartnerJobsSection } from '../components/dashboard/DashboardPartnerJobsSection'
import { DashboardMyInboxCard } from '../components/dashboard/DashboardMyInboxCard'
import { DashboardYourPeopleSection } from '../components/dashboard/DashboardYourPeopleSection'
import { type JobBillingContext } from '../lib/jobBillingContext'
import { useBillCustomerModal } from '../contexts/BillCustomerModalContext'
import { denverCalendarDayKey, getDefaultWeekRange, getLastWeekRange } from '../utils/dateUtils'
import { withSupabaseRetry, formatErrorMessage } from '../utils/errorHandling'
import { submitLinkJobPicturesDispatchRequestForJob } from '../lib/linkJobPicturesDispatchRequest'
import { readEdgeFunctionErrorBody } from '../lib/readEdgeFunctionErrorBody'
import { useDashboardBoot } from '../hooks/useDashboardBoot'
import { formatDatetime } from '../lib/dashboardProjectsCard'
import { isDashboardRecentReportsRole } from '../lib/dashboardRecentReports'
import { displayNameFromAuthUser } from '../lib/displayNameFromAuthUser'
import { DashboardMyTimeCard } from '../components/dashboard/DashboardMyTimeCard'
import { fetchSelfSalaryClockState } from '../lib/selfSalaryClockState'
import type { SalariedWeek } from '../lib/salariedEffectiveHours'
import { fetchHoursDaysCorrectWorkDates } from '../lib/fetchHoursDaysCorrectWorkDates'
import { resolveReadyToBillBillCustomerTarget } from '../lib/buildReadyToBillDashboardUnits'
import { isDashboardTeamReadyToBillRole } from '../lib/dashboardTeamAssignedJobRow'
import { isCrewDayRole } from '../lib/crewDay'
import { DashboardCrewDaySection } from '../components/dashboard/DashboardCrewDaySection'
import {
  dashboardJobHasCustomerForBilling,
  jobBillingFromDashboardInvoice,
  type InvoiceForDashboard,
} from '../lib/dashboardBillingInvoiceUnits'
import { useDashboardBillingInvoices } from '../hooks/useDashboardBillingInvoices'
import { syncSalaryClockSessionsForUserDay } from '../lib/salaryScheduleSync'
import { fetchSalariedUserIdSetFromUserIds } from '../lib/salaryPayConfigGate'
import { recordNotComingInForUserAsStaff } from '../lib/notComingInTimeOff'
import { MyTeamSectionSkeleton } from '../components/dashboard/DashboardSkeletons'
import SubcontractorJobActivityModal from '../components/dashboard/SubcontractorJobActivityModal'
import { useDashboardSubSchedule } from '../hooks/useDashboardSubSchedule'
import { useDashboardAssignedJobs } from '../hooks/useDashboardAssignedJobs'
import { DashboardMyScheduleSection } from '../components/dashboard/DashboardMyScheduleSection'
import { QuickEstimateWizard } from '../components/estimates/QuickEstimateWizard'
import { useQuickEstimateDoor } from '../hooks/useQuickEstimateDoor'
import { DashboardTeamReadyToBillSection } from '../components/dashboard/DashboardTeamReadyToBillSection'
import { DashboardBillingPipelineSection } from '../components/dashboard/DashboardBillingPipelineSection'
import { DashboardAssignedJobsSection } from '../components/dashboard/DashboardAssignedJobsSection'
import { DashboardJobsMapCard } from '../components/dashboard/DashboardJobsMapCard'
import { DashboardSuperintendentJobsSection } from '../components/dashboard/DashboardSuperintendentJobsSection'
import DashboardProjectsStrip from '../components/dashboard/DashboardProjectsStrip'
import { recordNavClick } from '../lib/navClickTelemetry'

const DashboardMyTeamSection = lazy(() => import('../components/DashboardMyTeamSection'))
/** Supervision, PR 3 (v2.3613): the job-days the viewer supervised — reports owed, the crew's hours read-only. Self-gates. */
const DashboardSupervisorSection = lazy(() => import('../components/dashboard/DashboardSupervisorSection'))
const DashboardTrialVerdictSection = lazy(() => import('../components/dashboard/DashboardTrialVerdictSection'))
const DashboardProjectChanges = lazy(() => import('../components/dashboard/DashboardProjectChanges'))
import type { Database } from '../types/database'
import type { ClockSessionRow, DashboardStripSession } from '../types/clockSessions'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../lib/deadPress'

const HOURS_DAY_CORRECT_BLOCK_TOAST =
  'This day is marked correct in People → Hours. Unmark it there to edit time from the Dashboard.'

const DASHBOARD_MODAL_OVERLAY_STYLE: CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(0,0,0,0.4)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 760,
  paddingTop: 'var(--app-top-chrome, 0px)',
}
export default function Dashboard() {
  const jobDetailModal = useJobDetailModal()
  const { user: authUser, role, estimatorProspectsAccess } = useAuth()
  /** ZZ test jobs off the Billed pin for every role but a dev who shows them (punch list #61, v2.5120). */
  const hideZzTestJobs = useZzTestJobsHidden(role)
  const isDocVisible = useDocumentVisibility()
  const { showToast } = useToastContext()
  const jobFormModal = useJobFormModal()
  const showClockStripScopeToggle =
    role === 'dev' || role === 'master_technician' || isAssistantLike(role)
  const showStripSubjectMyTimeEditor =
    showClockStripScopeToggle || role === 'superintendent'
  const pendingClockBannerAtMyTeamTop = Boolean(authUser?.id && !showClockStripScopeToggle)
  const [clockStripScope, setClockStripScope] = useState<'team' | 'everyone'>(() =>
    readClockStripScopeFromStorage(role),
  )
  const setClockStripScopePersist = useCallback((next: 'team' | 'everyone') => {
    setClockStripScope(next)
    try {
      localStorage.setItem(DASHBOARD_CLOCK_STRIP_SCOPE_KEY, next)
    } catch {
      /* ignore */
    }
  }, [])
  useEffect(() => {
    if (!stripScopeEligible(role)) return
    try {
      if (typeof localStorage === 'undefined') return
      if (localStorage.getItem(DASHBOARD_CLOCK_STRIP_SCOPE_KEY) != null) return
      localStorage.setItem(DASHBOARD_CLOCK_STRIP_SCOPE_KEY, 'everyone')
      setClockStripScope('everyone')
    } catch {
      /* ignore */
    }
  }, [role])
  const orgWideStripEnabled = showClockStripScopeToggle && clockStripScope === 'everyone'
  // v2.3616 Supervision: My Team's roster is the crew the viewer supervised this week, for approvers only
  // (dev, the office, and masters — a master who is not pay-approved sees the roster read-only).
  const [isPayApprovedMaster, setIsPayApprovedMaster] = useState(false)
  useEffect(() => {
    if (!authUser?.id || role !== 'master_technician') {
      setIsPayApprovedMaster(false)
      return
    }
    let cancelled = false
    void supabase.from('pay_approved_masters').select('master_id').eq('master_id', authUser.id).maybeSingle().then(({ data }) => {
      if (!cancelled) setIsPayApprovedMaster(!!data)
    })
    return () => {
      cancelled = true
    }
  }, [authUser?.id, role])
  const canApproveHours = role === 'dev' || isAssistantLike(role) || (role === 'master_technician' && isPayApprovedMaster)
  const myTeam = useDashboardMyTeamSectionState(authUser?.id, { orgWideStripEnabled, supervisedMembershipEnabled: showClockStripScopeToggle })
  const reloadMyTeamPendingSilent = useCallback(() => {
    void myTeam.loadPending({ silent: true })
  }, [myTeam.loadPending])
  const applySchedule = useApplyScheduleProportions({
    authUserId: authUser?.id,
    onApplied: reloadMyTeamPendingSilent,
  })
  const goToPendingSessionsInMyTeam = useCallback(() => {
    myTeam.setMyTeamExpanded(true)
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document.getElementById('dashboard-my-team-pending-sessions')?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        })
      })
    })
  }, [myTeam.setMyTeamExpanded])
  const sessionsForStrip = useMemo((): DashboardStripSession[] => {
    const isOpen = (s: DashboardStripSession) => s.clocked_out_at == null
    const base =
      showClockStripScopeToggle && clockStripScope === 'everyone'
        ? myTeam.orgWidePendingSessions
        : myTeam.pendingSessions
    const realOpen = base.filter(isOpen) as ClockSessionRow[]
    const merged: DashboardStripSession[] = [...realOpen, ...myTeam.stripSyntheticSalarySessions]
    merged.sort((a, b) => {
      const an = (a.users?.name ?? '').trim() || a.user_id
      const bn = (b.users?.name ?? '').trim() || b.user_id
      const c = an.localeCompare(bn, undefined, { sensitivity: 'base' })
      if (c !== 0) return c
      return a.clocked_in_at.localeCompare(b.clocked_in_at)
    })
    return merged
  }, [
    showClockStripScopeToggle,
    clockStripScope,
    myTeam.orgWidePendingSessions,
    myTeam.pendingSessions,
    myTeam.stripSyntheticSalarySessions,
  ])

  const hoursTodayForStrip = useMemo(() => {
    if (showClockStripScopeToggle && clockStripScope === 'everyone') {
      return myTeam.hoursTodayByUserIdOrg
    }
    return myTeam.hoursTodayByUserId
  }, [showClockStripScopeToggle, clockStripScope, myTeam.hoursTodayByUserIdOrg, myTeam.hoursTodayByUserId])

  // Finding 1092: on My Team with nobody in, the bar keeps drawing, so its switch stays in reach.
  const showClockActivityStrip = useMemo(
    () =>
      clockStripDraws({
        openSessions: sessionsForStrip.length,
        clockedInToday: myTeam.clockedInTodayStripRows.length,
        hasScopeSwitch: showClockStripScopeToggle,
        scope: clockStripScope,
      }),
    [sessionsForStrip, myTeam.clockedInTodayStripRows, showClockStripScopeToggle, clockStripScope],
  )

  const stripPayGateUserIds = useMemo(() => {
    const ids = new Set<string>()
    if (authUser?.id) ids.add(authUser.id)
    for (const id of myTeam.memberUserIds) ids.add(id)
    for (const s of sessionsForStrip) ids.add(s.user_id)
    for (const r of myTeam.clockedInTodayStripRows) ids.add(r.userId)
    return [...ids]
  }, [authUser?.id, myTeam.memberUserIds, sessionsForStrip, myTeam.clockedInTodayStripRows])

  const [stripSalariedUserIds, setStripSalariedUserIds] = useState<ReadonlySet<string>>(() => new Set())

  useEffect(() => {
    if (stripPayGateUserIds.length === 0) {
      setStripSalariedUserIds(new Set())
      return
    }
    let cancelled = false
    void fetchSalariedUserIdSetFromUserIds(stripPayGateUserIds).then((set) => {
      if (!cancelled) setStripSalariedUserIds(set)
    })
    return () => {
      cancelled = true
    }
  }, [stripPayGateUserIds])

  const hoursDaysCorrectRange = useMemo(() => {
    const { start: w0, end: w1 } = getDefaultWeekRange()
    const { start: l0, end: l1 } = getLastWeekRange()
    const today = denverCalendarDayKey(Date.now())
    const strip = myTeam.clockStripWorkDateYmd
    const keys = [w0, w1, l0, l1, today, strip]
    const start = keys.reduce((a, b) => (a < b ? a : b))
    const end = keys.reduce((a, b) => (a > b ? a : b))
    return { start, end }
  }, [myTeam.clockStripWorkDateYmd])

  const [hoursDaysCorrectSet, setHoursDaysCorrectSet] = useState<Set<string>>(() => new Set())

  useEffect(() => {
    if (!authUser?.id) return
    let cancelled = false
    void (async () => {
      try {
        const set = await fetchHoursDaysCorrectWorkDates(hoursDaysCorrectRange.start, hoursDaysCorrectRange.end)
        if (!cancelled) setHoursDaysCorrectSet(set)
      } catch {
        if (!cancelled) setHoursDaysCorrectSet(new Set())
      }
    })()
    return () => {
      cancelled = true
    }
  }, [authUser?.id, hoursDaysCorrectRange.start, hoursDaysCorrectRange.end])

  const [stripMyTimeEditor, setStripMyTimeEditor] = useState<{
    subjectUserId: string
    displayName: string
    dateStr: string
    showSalariedStripFooter: boolean
    clockTimesReadOnly: boolean
  } | null>(null)
  const openStripMyTimeEditor = useCallback(
    (p: { subjectUserId: string; displayName: string }) => {
      const dateStr = myTeam.clockStripWorkDateYmd
      if (hoursDaysCorrectSet.has(dateStr)) {
        showToast(HOURS_DAY_CORRECT_BLOCK_TOAST, 'warning')
        return
      }
      setStripMyTimeEditor({
        ...p,
        dateStr,
        showSalariedStripFooter: stripSalariedUserIds.has(p.subjectUserId),
        clockTimesReadOnly: !showClockStripScopeToggle,
      })
    },
    [
      hoursDaysCorrectSet,
      myTeam.clockStripWorkDateYmd,
      showClockStripScopeToggle,
      showToast,
      stripSalariedUserIds,
    ],
  )

  useEffect(() => {
    setStripMyTimeEditor((prev) => {
      if (!prev) return prev
      const shouldShow = stripSalariedUserIds.has(prev.subjectUserId)
      if (shouldShow === prev.showSalariedStripFooter) return prev
      return { ...prev, showSalariedStripFooter: shouldShow }
    })
  }, [stripSalariedUserIds])
  const isMobile = useIsMobile()
  const firstAssistantDispatchPhone = useFirstAssistantDispatchPhone(isSubcontractorLikeRole(role))
  const {
    subscribedSteps,
    assignedSteps,
    todayChecklist,
    setTodayChecklist,
    userError,
    setUserError,
    userLoading,
    checklistLoading,
    assignedLoading,
    subscribedLoading,
    userNames,
    userName,
    loadAssignedSteps,
    bootFailure,
    readBootAgain,
  } = useDashboardBoot({ authUserId: authUser?.id })
  /** Mirrors DashboardMyInboxCard’s render gate (reported via onVisibleChange) for the SectionDock entry. */
  const [myInboxDockVisible, setMyInboxDockVisible] = useState(true)
  /** Mirrors DashboardMyNumbers' render gate (punch list #506): a chip only while the section has a tile. */
  const [myNumbersDockVisible, setMyNumbersDockVisible] = useState(false)
  /** Your people (#273, PR 3c): the office's read of the people's open cards, under My Inbox; the dock chip follows it. */
  const [yourPeopleDockVisible, setYourPeopleDockVisible] = useState(false)
  // Training (punch list #111): the card reports whether it drew, so the dock lists it only when there is a course to show.
  const [trainingDockVisible, setTrainingDockVisible] = useState(false)
  /** The page's top, where Back to top lands focus (v2.8334). */
  const dashboardTopRef = useRef<HTMLDivElement>(null)
  const [pinnedRoutes, setPinnedRoutes] = useState<PinnedItem[]>([])
  const {
    assignedJobs,
    setAssignedJobs,
    assignedJobsLoading,
    assignedReadyToBillJobs,
    setAssignedReadyToBillJobs,
    assignedReadyToBillLoading,
    superintendentJobs,
    setSuperintendentJobs,
    superintendentJobsLoading,
    jobsForVisitLabels,
    zzTestJobsReadFailed,
    retryZzTestJobs,
    refreshDashboardAssignedJobLists,
    refreshAssignedReadyToBill,
    resyncDashboardAfterUpdateJobStatusFailureRef,
  } = useDashboardAssignedJobs({ authUserId: authUser?.id, role })
  /** v2.841: Assigned Jobs card search — same predicate as the Jobs → Billing search. */
  const [assignedJobsSearch, setAssignedJobsSearch] = useState('')
  const filteredAssignedJobs = useMemo(
    () =>
      assignedJobsSearch.trim() === ''
        ? assignedJobs
        : assignedJobs.filter((j) => billingJobMatchesSearch(j, assignedJobsSearch)),
    [assignedJobs, assignedJobsSearch],
  )
  const [superintendentJobsExpanded, setSuperintendentJobsExpanded] = useState(true)
  const {
    subScheduleLoading,
    subScheduleLabels,
    subSchedulePhones,
    subScheduleJobMeta,
    subScheduleDayPartition,
    leaveReportReminderForJobRow,
    reloadSubSchedule,
    subScheduleKeptAt,
    subScheduleKeptFailed,
    subScheduleError,
  } = useDashboardSubSchedule({
    authUserId: authUser?.id,
    role,
    assignedJobs,
    assignedReadyToBillJobs,
    jobsForVisitLabels,
  })
  // Billing-invoices engine seam (v2.727): invoice/job lists + loaders +
  // refreshInvoices/updateJobStatus/revert/delete + locks live in the hook.
  // The resync ref's .current (quirk #10) is now assigned inside the hook's
  // body — still during render, same pass as before.
  const {
    readyToBillInvoices,
    readyToBillLoading,
    readyToBillLoaded,
    readyToBillDashboardUnits,
    waitingForPaymentLoading,
    billedWaitingDashboardUnits,
    shouldShowPrepareBillForFieldQueue,
    invoiceStatusUpdatingId,
    jobStatusUpdatingId,
    dashboardInvoiceSendBackConfirmLockRef,
    readyToBillDetailModalAssignedRows,
    updateJobStatus,
    moveJobToReadyToBillWithStripePrep,
    refreshInvoices,
    revertBilledDashboardInvoiceToReadyToBill,
    deleteInvoice,
  } = useDashboardBillingInvoices({
    authUserId: authUser?.id,
    role,
    setAssignedJobs,
    setAssignedReadyToBillJobs,
    setSuperintendentJobs,
    resyncDashboardAfterUpdateJobStatusFailureRef,
  })
  // Render-body ref assignment (quirk #10) — stays parent-side: every consumer
  // of `refreshInvoicesRef` lives in this file.
  const refreshInvoicesRef = useRef(refreshInvoices)
  refreshInvoicesRef.current = refreshInvoices
  const [viewReportsJob, setViewReportsJob] = useState<{ id: string; hcpNumber: string; jobName: string; jobAddress: string } | null>(null)
  /** Reports visible to this user, counted per job — feeds the Leave Report corner badges (v2.1547). */
  const [reportCountByJobId, setReportCountByJobId] = useState<Record<string, number>>({})
  const loadDashboardReportCounts = useCallback(async () => {
    if (!authUser?.id) return
    const { data, error } = await supabase.rpc('list_reports_with_job_info')
    if (error) return
    const counts: Record<string, number> = {}
    for (const r of (data as { job_ledger_id: string | null }[] | null) ?? []) {
      if (r.job_ledger_id) counts[r.job_ledger_id] = (counts[r.job_ledger_id] ?? 0) + 1
    }
    setReportCountByJobId(counts)
  }, [authUser?.id])
  useEffect(() => {
    void loadDashboardReportCounts()
  }, [loadDashboardReportCounts])
  const [subcontractorJobActivityModalJob, setSubcontractorJobActivityModalJob] = useState<{
    id: string
    hcpNumber: string
    jobName: string
  } | null>(null)
  const [leaveReportJob, setLeaveReportJob] = useState<{ id: string; hcpNumber: string; jobName: string; jobAddress: string } | null>(null)
  const [turnawayJob, setTurnawayJob] = useState<{ id: string; hcpNumber: string; jobName: string; jobAddress: string } | null>(null)
  // Role-aware (v2.2877, journey-map Tier-2 #26): absent key ⇒ ON for sub-like roles
  // (subcontractor, helpers), OFF otherwise; a stored value wins; ineligible roles never.
  // Read through the page mode (`pageMode.ts`), so this page is Job Mode only when the menu ticks it.
  const pageMode = usePageMode(authUser?.id ?? null, role)
  const jobModeEnabled = pageMode.mode === 'job'
  // `job_mode_enabled{source}` — once per session, on the first render with Job Mode active.
  useEffect(() => {
    if (!jobModeEnabled || !authUser?.id) return
    recordJobModeEnabledOncePerSession(authUser.id, role, jobModeActiveSource(readJobModeStoredValue(authUser.id)))
  }, [jobModeEnabled, authUser?.id, role])
  // Component-local "show full dashboard" override; resets every page load so
  // the field-first paint is consistent. The Job Mode toggle in the gear menu
  // remains the persistent setting.
  const [jobModeShowFullDashboard, setJobModeShowFullDashboard] = useState(false)
  // Job Mode switched off, by the mode row or the gear menu, ends that visit's look at the full page:
  // switched on again, the page opens on the Job Mode card.
  useEffect(() => {
    if (!jobModeEnabled) setJobModeShowFullDashboard(false)
  }, [jobModeEnabled])
  /** This week's hours so far, reported by Job Mode's hours card for the top row's This week square. `null` until read. */
  const [jobModeWeekHours, setJobModeWeekHours] = useState<number | null>(null)
  // The short Dashboard: a leader whose view is Short (`users.dashboard_view`, his own choice or the office's) gets
  // the list of what waits on him alone in place of the page. Everything else opens the page for this visit.
  const dashboardView = useDashboardView(authUser?.id ?? null, role)
  const shortDashboardOn = dashboardView === 'short' && canHaveShortDashboard(role)
  const [shortShowFullDashboard, setShortShowFullDashboard] = useState(false)
  // Job Mode, short (punch list #384): a superintendent on Short with Job Mode on gets the short Job Mode page.
  // Its Everything else opens the full Dashboard for the visit, past the short Dashboard, so it sets both flags,
  // and the way back clears both.
  const jobModeShort = jobModeShortOn({ view: dashboardView, role, jobModeOn: jobModeEnabled })
  const jobModeShortNavigate = useNavigate()
  const jobModeShortCoursesOwed = useTrainingCoursesOwed(authUser?.id ?? null, role, jobModeShort)
  // Read through a ref so the way back keeps one identity: the tab's effect below must fire on a press alone,
  // never because the view or Job Mode changed while the last press's mark was still on the location.
  const jobModeShortRef = useRef(jobModeShort)
  useEffect(() => {
    jobModeShortRef.current = jobModeShort
  }, [jobModeShort])
  const leaveEverythingElse = useCallback(() => {
    setShortShowFullDashboard(false)
    if (jobModeShortRef.current) setJobModeShowFullDashboard(false)
    window.scrollTo(0, 0)
  }, [])
  // The bar's Dashboard tab is the way home (punch list #365, PR 4): a press on it leaves Everything else.
  const shortHomeLocation = useLocation()
  useEffect(() => {
    if (!isShortDashboardHomePress(shortHomeLocation.state)) return
    leaveEverythingElse()
  }, [shortHomeLocation.key, shortHomeLocation.state, leaveEverythingElse])
  const [dashboardButtonVisibility, setDashboardButtonVisibility] = useState<Record<string, boolean> | null>(null)
  const [quickButtonsPlacement, setQuickButtonsPlacement] = useState<'top' | 'with_pins'>('with_pins')
  const [readyForBillingJob, setReadyForBillingJob] = useState<{ id: string; hcpNumber: string; jobName: string } | null>(null)
  const [readyForBillingChecked1, setReadyForBillingChecked1] = useState(false)
  const [readyForBillingChecked2, setReadyForBillingChecked2] = useState(false)
  const [sendRecordJobMeta, setSendRecordJobMeta] = useState<{ id: string } | null>(null)
  const clockDisplayName = useMemo(
    () => userName ?? displayNameFromAuthUser(authUser),
    [userName, authUser],
  )
  const [dashboardSelfIsSalary, setDashboardSelfIsSalary] = useState(false)
  /** The signed-in person's own set week, from the same probe, for Your hours. */
  const [dashboardSelfSalariedWeek, setDashboardSelfSalariedWeek] = useState<SalariedWeek | null>(null)
  /** Same rule as ClockInOutButton salaryUiActive: pay is_salary plus salary_work_schedule_templates row. */
  const [dashboardSalaryScheduleClockActive, setDashboardSalaryScheduleClockActive] = useState(false)
  // One id-first probe (self_salary_clock_state RPC, name fallback inside the
  // helper) feeds both salary states — previously 3 name-keyed queries across
  // two effects (identity Phase D, v2.1734).
  useEffect(() => {
    const uid = authUser?.id
    if (!uid) {
      setDashboardSelfIsSalary(false)
      setDashboardSelfSalariedWeek(null)
      setDashboardSalaryScheduleClockActive(false)
      return
    }
    let cancelled = false
    void (async () => {
      try {
        const state = await fetchSelfSalaryClockState(uid, clockDisplayName ?? null)
        if (cancelled) return
        setDashboardSelfIsSalary(state.isSalary)
        setDashboardSelfSalariedWeek(state.isSalary ? state.week : null)
        setDashboardSalaryScheduleClockActive(state.isSalary && state.hasTemplate)
      } catch {
        if (!cancelled) {
          setDashboardSelfIsSalary(false)
          setDashboardSelfSalariedWeek(null)
          setDashboardSalaryScheduleClockActive(false)
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [clockDisplayName, authUser?.id])
  // The Short view of Job Mode has no hours card, so its day row reads the week itself. One identity per person
  // and pay setup: the row reads again only when one of them changes, or the clock does.
  const jobModeShortUserId = authUser?.id ?? null
  const jobModeShortLoadHours = useCallback(
    () => (jobModeShortUserId ? loadTopRowWeekHours({ userId: jobModeShortUserId, name: clockDisplayName ?? '', role: role ?? '', isSalary: dashboardSelfIsSalary, salariedWeek: dashboardSelfSalariedWeek }) : Promise.resolve(null)),
    [jobModeShortUserId, clockDisplayName, role, dashboardSelfIsSalary, dashboardSelfSalariedWeek],
  )
  const openMyTimePreviewFromClock = useCallback(() => {
    if (!authUser?.id) return
    const dateStr = denverCalendarDayKey(Date.now())
    if (hoursDaysCorrectSet.has(dateStr)) {
      showToast(HOURS_DAY_CORRECT_BLOCK_TOAST, 'warning')
      return
    }
    setStripMyTimeEditor({
      subjectUserId: authUser.id,
      displayName: clockDisplayName?.trim() || 'You',
      dateStr,
      showSalariedStripFooter: stripSalariedUserIds.has(authUser.id),
      clockTimesReadOnly: true,
    })
  }, [authUser?.id, clockDisplayName, hoursDaysCorrectSet, showToast, stripSalariedUserIds])
  const [teamFeedbackHomeEnabled, setTeamFeedbackHomeEnabled] = useState(false)
  const [teamFeedbackWizardOpen, setTeamFeedbackWizardOpen] = useState(false)
  const [contractSigningPromptOpen, setContractSigningPromptOpen] = useState(false)
  const [contractSigningPromptRows, setContractSigningPromptRows] = useState<
    Array<{ id: string; document_name: string; status: string }>
  >([])
  const [contractSigningPromptOpeningId, setContractSigningPromptOpeningId] = useState<string | null>(null)
  /** Guards salary visit-time RPC so React Strict Mode double-mount does not open the modal twice. */
  const contractSigningVisitPromptEpochRef = useRef(0)

  const fetchContractDashboardPromptRows = useCallback(async () => {
    return (await withSupabaseRetry(
      () => supabase.rpc('list_my_contract_dashboard_prompts'),
      'list_my_contract_dashboard_prompts',
    )) as Array<{ id: string; document_name: string; status: string }>
  }, [])

  const runContractSigningPromptFromRpc = useCallback(async () => {
    try {
      const rows = await fetchContractDashboardPromptRows()
      if (rows.length > 0) {
        setContractSigningPromptRows(rows)
        setContractSigningPromptOpen(true)
      }
    } catch {
      /* ignore — do not block clock-in on RPC failure */
    }
  }, [fetchContractDashboardPromptRows])

  const handleClockInSuccessContractPrompt = useCallback(async () => {
    if (!authUser?.id) return
    await runContractSigningPromptFromRpc()
  }, [authUser?.id, runContractSigningPromptFromRpc])

  useEffect(() => {
    if (!authUser?.id || !dashboardSalaryScheduleClockActive) return
    contractSigningVisitPromptEpochRef.current += 1
    const epoch = contractSigningVisitPromptEpochRef.current
    let cancelled = false
    void (async () => {
      try {
        const rows = await fetchContractDashboardPromptRows()
        if (cancelled || epoch !== contractSigningVisitPromptEpochRef.current) return
        if (rows.length > 0) {
          setContractSigningPromptRows(rows)
          setContractSigningPromptOpen(true)
        }
      } catch {
        /* ignore */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [authUser?.id, dashboardSalaryScheduleClockActive, fetchContractDashboardPromptRows])

  const [dispatchDismissedModalOpen, setDispatchDismissedModalOpen] = useState(false)
  const [tripChargeTarget, setTripChargeTarget] = useState<CreateTripChargeTarget | null>(null)

  /** Data half of the My Bids dock gate, reported up by DashboardMyBidsSection (which owns the section state). */
  const [myBidsDockHasContent, setMyBidsDockHasContent] = useState(false)

  const isDev = role === 'dev'
  // Both inbox engines stay here (not in DashboardTeamsInboxCard): the
  // SectionDock entry + the card render gates need the eligibility flags, and
  // DispatchDismissedItemsModal (rendered once, outside both card positions)
  // needs fetchDismissedDispatchInboxRows.
  const dispatchInbox = useDispatchInbox()
  const { dispatchInboxEligible, fetchDismissedDispatchInboxRows } = dispatchInbox
  // Needs You (journey-map #40): open requests past the min age, from the rows the inbox already holds.
  const dispatchAged = useMemo(
    () =>
      dispatchInboxEligible && dispatchInbox.dispatchRequestsLoaded
        ? summarizeOpenDispatchAging(dispatchInbox.dispatchRequests, DISPATCH_REQUESTS_MIN_AGE_DAYS)
        : null,
    [dispatchInboxEligible, dispatchInbox.dispatchRequestsLoaded, dispatchInbox.dispatchRequests],
  )
  const estimatorInbox = useEstimatorInbox()
  const { estimatorInboxEligible } = estimatorInbox
  const billCustomer = useBillCustomerModal()
  const materializeSalarySessionForStrip = useCallback(
    async (userId: string) => {
      const { error } = await syncSalaryClockSessionsForUserDay(userId)
      if (error) {
        showToast(error, 'error')
        return
      }
      await myTeam.loadPending({ silent: true })
    },
    [showToast, myTeam.loadPending],
  )
  const handleStripMarkNotComingIn = useCallback(
    async (p: { subjectUserId: string; displayName: string; workDateYmd: string }) => {
      const result = await recordNotComingInForUserAsStaff({
        subjectUserId: p.subjectUserId,
        workDateYmd: p.workDateYmd,
      })
      if (result.ok && result.alreadyMarked) {
        showToast(`${p.displayName} already has unpaid time off on ${p.workDateYmd}.`, 'warning')
        return
      }
      if (!result.ok) {
        showToast(result.message, 'error')
        return
      }
      showToast(`Marked ${p.displayName} as not coming in (${p.workDateYmd}).`, 'success')
      if (result.syncWarning) {
        showToast(`Salary sync: ${result.syncWarning}`, 'warning')
      }
      void myTeam.loadPending({ silent: true })
    },
    [showToast, myTeam.loadPending],
  )
  const visiblePins = filterPinnedByRole(pinnedRoutes, role, estimatorProspectsAccess)
  const hasCostMatrixPin = visiblePins.some((p) => p.path === '/people' && p.tab === 'hours')
  const hasBilledPin = visiblePins.some((p) => p.path === '/jobs' && p.tab === 'billed')
  const hasSupplyHousesAPPin = visiblePins.some((p) => p.path === '/materials' && p.tab === 'supply-houses')
  const hasSubLaborDuePin = visiblePins.some((p) => p.path === '/jobs' && p.tab === 'sub_sheet_ledger')
  const [financialRefreshKey, setFinancialRefreshKey] = useState(0)
  /** Coalesce WAL bursts from financial-pin tables into one REST refresh (see dashboard-financial-pins channel). */
  const FINANCIAL_PINS_REALTIME_DEBOUNCE_MS = 1200
  const financialPinsRealtimeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const scheduleFinancialPinsRefreshFromRealtime = useCallback(() => {
    if (!isDocVisible) return
    if (financialPinsRealtimeTimerRef.current) clearTimeout(financialPinsRealtimeTimerRef.current)
    financialPinsRealtimeTimerRef.current = setTimeout(() => {
      financialPinsRealtimeTimerRef.current = null
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return
      setFinancialRefreshKey((k) => k + 1)
    }, FINANCIAL_PINS_REALTIME_DEBOUNCE_MS)
  }, [isDocVisible])
  const { total: costMatrixTotal } = useWeeklyTeamLaborTotal(hasCostMatrixPin)
  const { count: billedCount, total: billedTotal } = useBilledTotal(hasBilledPin, financialRefreshKey, hideZzTestJobs, authUser?.id ?? null)
  const { total: supplyHousesAPTotal } = useSupplyHousesAPTotal(hasSupplyHousesAPPin, financialRefreshKey)
  const { total: subLaborDueTotal } = useSubLaborDueTotal(hasSubLaborDuePin, financialRefreshKey)

  useEffect(() => {
    if (!authUser?.id) {
      setTeamFeedbackHomeEnabled(false)
      return
    }
    let cancelled = false
    void fetchTeamFeedbackSettings()
      .then((s) => {
        if (!cancelled) setTeamFeedbackHomeEnabled(!!s?.enabled && !!s?.home_entry_enabled)
      })
      .catch(() => {
        if (!cancelled) setTeamFeedbackHomeEnabled(false)
      })
    return () => {
      cancelled = true
    }
  }, [authUser?.id])

  const openContractSigningPageForDoc = useCallback(
    async (personContractDocumentId: string) => {
      setContractSigningPromptOpeningId(personContractDocumentId)
      try {
        const origin = typeof window !== 'undefined' ? window.location.origin.replace(/\/$/, '') : ''
        const { data: raw, error: fnErr } = await supabase.functions.invoke('get-contract-signing-link-for-self', {
          body: { person_contract_document_id: personContractDocumentId, public_origin: origin },
        })
        if (fnErr) {
          const detail = await readEdgeFunctionErrorBody(fnErr)
          showToast(detail ?? fnErr.message ?? 'Could not open signing page', 'error')
          return
        }
        const json = raw as { ok?: boolean; accept_url?: string; error?: string }
        if (!json?.ok || !json.accept_url) {
          showToast(json?.error ?? 'Could not open signing page', 'error')
          return
        }
        window.location.assign(json.accept_url)
      } catch (e) {
        showToast(formatErrorMessage(e, 'Could not open signing page'), 'error')
      } finally {
        setContractSigningPromptOpeningId(null)
      }
    },
    [showToast],
  )

  async function refreshPinned() {
    if (!authUser?.id) {
      setPinnedRoutes([])
      return
    }
    // Single source now (self + dev pins live in user_pinned_tabs), already ordered by sort_order.
    const fromDb = await getPinnedForUserFromSupabase(authUser.id)
    setPinnedRoutes(fromDb)
  }

  useEffect(() => {
    refreshPinned()
  }, [authUser?.id])

  useEffect(() => {
    if (!authUser?.id || (role !== 'dev' && role !== 'master_technician' && !isAssistantLike(role))) {
      setDashboardButtonVisibility(null)
      return
    }
    supabase
      .from('user_dashboard_buttons')
      .select('button_key, visible')
      .eq('user_id', authUser.id)
      .then(({ data }) => {
        const defaults: Record<string, boolean> = { job: true, job_labor: true, bid: true, project: true, part: true, assembly: true, prospect: true, inspections: true, builder_review: role === 'master_technician' }
        const map = { ...defaults }
        for (const r of (data ?? []) as Array<{ button_key: string; visible: boolean }>) {
          if (r.button_key in map) map[r.button_key] = r.visible
        }
        setDashboardButtonVisibility(map)
      })
  }, [authUser?.id, role])

  // Quick Estimate (v2.2293): per-user opt-in button for field roles. Default
  // OFF — a user_dashboard_buttons row with visible=true turns it on (Settings
  // → Dashboard). Separate from dashboardButtonVisibility, whose defaults are
  // all-true and whose role gate excludes most field roles.
  const quickEstimateEnabled = useQuickEstimateDoor(authUser?.id, role)
  const [quickEstimateOpen, setQuickEstimateOpen] = useState(false)
  /** The job a My Schedule block opened the wizard on (v2.4047); null = the wizard asks. */
  const [quickEstimateJobId, setQuickEstimateJobId] = useState<string | null>(null)

  useEffect(() => {
    if (!authUser?.id || (role !== 'dev' && role !== 'master_technician' && !isAssistantLike(role))) {
      setQuickButtonsPlacement('top')
      return
    }
    let cancelled = false
    void (async () => {
      try {
        const row = await withSupabaseRetry(
          async () =>
            await supabase
              .from('user_dashboard_preferences')
              .select('quick_buttons_placement')
              .eq('user_id', authUser.id)
              .maybeSingle(),
          'load user dashboard preferences',
        )
        if (cancelled) return
        const p = (row as { quick_buttons_placement?: string } | null)?.quick_buttons_placement
        // Default is with_pins (one row, uniform height); an explicit 'top' choice is honored.
        setQuickButtonsPlacement(p === 'top' ? 'top' : 'with_pins')
      } catch {
        if (!cancelled) setQuickButtonsPlacement('with_pins')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [authUser?.id, role])

  // user_dashboard_preferences was dropped from supabase_realtime as part of
  // the Tier 1 mitigation (see migration 20260520172210). Cross-tab sync of
  // quick_buttons_placement is gone, but the value is rarely changed and the
  // initial fetch elsewhere in this file covers first-paint. Listener removed.

  useEffect(() => {
    return () => {
      if (financialPinsRealtimeTimerRef.current) {
        clearTimeout(financialPinsRealtimeTimerRef.current)
        financialPinsRealtimeTimerRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    const onPinsChanged = () => {
      refreshPinned()
      setFinancialRefreshKey((k) => k + 1)
    }
    window.addEventListener('pipetooling-pins-changed', onPinsChanged)
    window.addEventListener('focus', onPinsChanged)
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshPinned()
        setFinancialRefreshKey((k) => k + 1)
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      window.removeEventListener('pipetooling-pins-changed', onPinsChanged)
      window.removeEventListener('focus', onPinsChanged)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [authUser?.id])

  // user_pinned_tabs was dropped from supabase_realtime as part of the Tier 1
  // mitigation (see migration 20260520172210). The window-focus and
  // pipetooling-pins-changed listeners above already trigger refreshPinned()
  // on the surfaces that matter; cross-tab realtime sync was nice-to-have.

  // Realtime: refresh financial pin totals when underlying data changes.
  // Only jobs_ledger_invoices is in supabase_realtime today. If
  // supply_house_invoices, people_labor_jobs, people_labor_job_payments,
  // people_labor_job_items, or jobs_ledger are added to the publication
  // later, add them here in the same PR per
  // .cursor/rules/supabase-realtime.mdc — subscribing to a non-published
  // table is a silent no-op and misleads future readers.
  const dashboardFinancialPinsEnabled =
    !!authUser?.id && (hasBilledPin || hasSupplyHousesAPPin || hasSubLaborDuePin)
  const dashboardFinancialPinsFilters = useMemo(
    () => [{ event: '*' as const, schema: 'public', table: 'jobs_ledger_invoices' }],
    [],
  )
  useRealtimeChannel(
    dashboardFinancialPinsEnabled,
    'dashboard-financial-pins',
    dashboardFinancialPinsFilters,
    () => scheduleFinancialPinsRefreshFromRealtime(),
    { debounceMs: 500 },
  )

  const detailModalAssignedJobsRows = useMemo(
    () => [...assignedJobs, ...assignedReadyToBillJobs],
    [assignedJobs, assignedReadyToBillJobs],
  )

  const openJobDetailFromDashboardJobRow = useCallback(
    (j: { id: string; hcp_number: string | null; job_name: string | null; job_address: string | null }) => {
      const hcp = (j.hcp_number ?? '').trim() || '—'
      const name = (j.job_name ?? '').trim() || '—'
      jobDetailModal?.openJobDetail({
        jobId: j.id,
        scheduleContext: null,
        prefillRowLabel: `${hcp} · ${name}`,
        prefillAddress: (j.job_address ?? '').trim() || null,
        assignedJobsRows: detailModalAssignedJobsRows,
      })
    },
    [jobDetailModal, detailModalAssignedJobsRows],
  )

  const openReadyToBillEditJob = useCallback(
    (jobId: string) => {
      jobFormModal?.openEditJob(jobId, { onSaved: () => void refreshInvoicesRef.current() })
    },
    [jobFormModal],
  )

  const submitLinkJobPicturesDispatchRequest = useCallback(
    (args: {
      jobId: string
      hcpNumber: string | null | undefined
      jobName: string | null | undefined
      jobAddress: string | null | undefined
    }) => submitLinkJobPicturesDispatchRequestForJob(authUser?.id, showToast, args),
    [authUser?.id, showToast],
  )

  const openReadyToBillDetailJobModal = useCallback(
    (args: { jobId: string; hcpNumber: string; jobName: string; jobAddress: string }) => {
      const h = args.hcpNumber.trim() || '—'
      const n = args.jobName.trim() || 'Job'
      jobDetailModal?.openJobDetail({
        jobId: args.jobId,
        scheduleContext: null,
        prefillRowLabel: `${h} · ${n}`,
        prefillAddress: args.jobAddress.trim() || null,
        assignedJobsRows: readyToBillDetailModalAssignedRows,
        onEditJobSaved: () => void refreshInvoicesRef.current(),
      })
    },
    [jobDetailModal, readyToBillDetailModalAssignedRows],
  )

  useEffect(() => {
    if (!sendRecordJobMeta) return
    let cancelled = false
    void (async () => {
      try {
        type JobBillingRow = Pick<
          Database['public']['Tables']['jobs_ledger']['Row'],
          | 'id'
          | 'master_user_id'
          | 'customer_id'
          | 'customer_name'
          | 'customer_email'
          | 'customer_phone'
          | 'hcp_number'
          | 'job_name'
          | 'job_address'
          | 'last_work_date'
        >
        const data = await withSupabaseRetry<JobBillingRow | null>(
          async () =>
            supabase
              .from('jobs_ledger')
              .select(
                'id, master_user_id, customer_id, customer_name, customer_email, customer_phone, hcp_number, job_name, job_address, last_work_date',
              )
              .eq('id', sendRecordJobMeta.id)
              .maybeSingle(),
          'load job for send invoice modal',
        )
        if (cancelled) return
        if (!data) {
          showToast?.('Could not load job', 'error')
          setSendRecordJobMeta(null)
          return
        }
        if (!dashboardJobHasCustomerForBilling(data.customer_id)) {
          showToast?.('Link this job to a customer before billing.', 'error')
          setSendRecordJobMeta(null)
          return
        }
        const ctx: JobBillingContext = {
          id: data.id,
          master_user_id: data.master_user_id,
          customer_id: data.customer_id,
          customer_name: data.customer_name,
          customer_email: data.customer_email,
          hcp_number: data.hcp_number,
          job_name: data.job_name,
          job_address: data.job_address,
          customer_phone: data.customer_phone,
          last_work_date: data.last_work_date,
        }
        billCustomer?.openBillCustomer({
          payload: { kind: 'job', job: ctx },
          onSuccess: async () => {
            await refreshInvoicesRef.current()
          },
          onAfterEnsureSuccess: async () => {
            await refreshInvoicesRef.current()
          },
        })
        setSendRecordJobMeta(null)
      } catch (e) {
        if (cancelled) return
        showToast?.(formatErrorMessage(e, 'Could not load job'), 'error')
        setSendRecordJobMeta(null)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [sendRecordJobMeta?.id, showToast, billCustomer])

  function openDashboardBillCustomerInvoice(inv: InvoiceForDashboard) {
    billCustomer?.openBillCustomer({
      payload: {
        kind: 'invoice',
        job: jobBillingFromDashboardInvoice(inv),
        invoice: {
          id: inv.id,
          amount: inv.amount,
          status: inv.status,
          stripe_invoice_memo: inv.stripe_invoice_memo,
          is_primary_rtb_bundle: inv.is_primary_rtb_bundle,
        },
      },
      onSuccess: refreshInvoices,
      onAfterEnsureSuccess: refreshInvoices,
    })
  }

  function handlePrepareBillFromFieldQueue(jobId: string) {
    const resolved = resolveReadyToBillBillCustomerTarget(jobId, readyToBillDashboardUnits)
    if (resolved.mode === 'none') {
      showToast?.(
        'This job is not in Ready to Bill. Open Jobs or refresh the dashboard.',
        'error',
      )
      return
    }
    if (resolved.mode === 'ambiguous') {
      showToast?.(
        `Multiple Ready to Bill lines for this job (${resolved.count}). Use the Ready to Bill section to pick one.`,
        'error',
      )
      return
    }
    if (resolved.mode === 'job') {
      if (!dashboardJobHasCustomerForBilling(resolved.job.customer_id)) {
        showToast?.('Link this job to a customer before billing.', 'error')
        return
      }
      setSendRecordJobMeta({ id: jobId })
      return
    }
    if (!dashboardJobHasCustomerForBilling(resolved.inv.customer_id)) {
      showToast?.('Link this job to a customer before billing.', 'error')
      return
    }
    openDashboardBillCustomerInvoice(resolved.inv)
  }

  // Billing Pipeline section (v2.728): one component mounted at BOTH role
  // positions (assistant branch + dev/master branch — quirk #1 collapsed; the
  // mutually exclusive gates mean exactly one copy mounts). The section owns
  // its expanded flags + the mark-paid/send-back modal cluster; sendRecordJobMeta
  // stays here (also opened by handlePrepareBillFromFieldQueue).
  const billingPipelineSectionProps = {
    authUserId: authUser?.id,
    role,
    readyToBillInvoices,
    readyToBillLoading,
    readyToBillDashboardUnits,
    waitingForPaymentLoading,
    billedWaitingDashboardUnits,
    invoiceStatusUpdatingId,
    jobStatusUpdatingId,
    dashboardInvoiceSendBackConfirmLockRef,
    updateJobStatus,
    refreshInvoices,
    revertBilledDashboardInvoiceToReadyToBill,
    deleteInvoice,
    shouldShowPrepareBillForFieldQueue,
    handlePrepareBillFromFieldQueue,
    openReadyToBillEditJob,
    openReadyToBillDetailJobModal,
    openDashboardBillCustomerInvoice,
    setSendRecordJobMeta,
    setViewReportsJob,
  }

  const getCurrentUserName = () => getCurrentUserNameById(authUser?.id)

  const showAssigned = assignedLoading || assignedSteps.length > 0
  const showSubscribed = role === 'dev' || role === 'master_technician' || isAssistantLike(role)
  /** Projects card wraps Assigned + Subscribed stages; visible if either sub-section would show. */
  const projectsCardVisible =
    userLoading || showAssigned || (showSubscribed && (subscribedLoading || subscribedSteps.length > 0))
  const showRecent = isDashboardRecentReportsRole(role)
  const showFinancials = role === 'dev' || role === 'master_technician' || isAssistantLike(role)

  const showDashboardQuickButtons = role === 'dev' || role === 'master_technician' || isAssistantLike(role)
  const quickActionLinkStyle: CSSProperties = {
    padding: '0.75rem 1.25rem',
    background: '#2563eb',
    color: 'white',
    borderRadius: 8,
    textDecoration: 'none',
    fontWeight: 600,
    fontSize: '1rem',
  }
  const quickActionDefs = useMemo(() => {
    if (!showDashboardQuickButtons || role === null) {
      return [] as Array<{ key: string; label: string; to: string }>
    }
    return [
      { key: 'job', label: 'Job', to: '/jobs?tab=stages&newJob=true' },
      { key: 'job_labor', label: 'Job Labor', to: '/jobs?tab=subs&view=pay&newJob=true' },
      { key: 'bid', label: 'Bid', to: '/bids?new=true' },
      { key: 'project', label: 'Project', to: '/projects/new' },
      { key: 'part', label: 'Part', to: '/materials?tab=parts-book&addPart=true' },
      { key: 'assembly', label: 'Assembly', to: '/materials?tab=assembly-book&addAssembly=true' },
      { key: 'prospect', label: 'Prospect', to: '/prospects?newProspect=true' },
      { key: 'inspections', label: 'Inspections', to: '/jobs?tab=inspections' },
      { key: 'builder_review', label: 'Builder Review', to: '/bids?tab=builder-review' },
    ]
      .filter((b) => (b.key === 'builder_review' ? role === 'master_technician' : true))
      .filter((b) => dashboardButtonVisibility?.[b.key] !== false)
  }, [showDashboardQuickButtons, role, dashboardButtonVisibility])

  // Banners + tally + Job Report + quick actions + pins row live in
  // DashboardPinnedQuickRow (v2.723), mounted at BOTH positions (Job Mode early
  // return + main return). pinnedRoutes/visiblePins and the financial pin total
  // hooks stay here: the has*Pin flags they derive from also enable the
  // dashboard-financial-pins realtime channel, and quick-button state stays
  // because dashboardButtonVisibility also gates the Upcoming-inspection
  // section and the top placement renders outside the block.
  const pinnedQuickRowSharedProps = {
    authUserId: authUser?.id,
    role,
    // Ready to Bill's count for the Day book's queue recorder (v2.3801); null until loaded.
    readyToBillCount: readyToBillLoaded && !readyToBillLoading ? readyToBillDashboardUnits.length : null,
    visiblePins,
    quickActionDefs,
    quickButtonsPlacement,
    showDashboardQuickButtons,
    costMatrixTotal,
    billedCount,
    billedTotal,
    supplyHousesAPTotal,
    subLaborDueTotal,
    dispatchAged,
  }

  /** Above-the-fold: quick actions and clock first; checklist/assigned use skeletons until data arrives. */
  /** Mounted directly below the Job Report row via DashboardPinnedQuickRow's afterJobReportRow slot (all roles),
   *  and again in the Job Mode early return between the job card and "Show full dashboard". */
  // The office person's phone (v2.3883, punch list #30 PR 4a-3): one-line clock row, an empty My Schedule hidden,
  // the sections under the money tiles folded to their headlines, and — with Dispatch Mode on — Needs You as a door to the Inbox deck.
  // A person on the Short view who opened Everything else on a phone gets the same folds, so the page behind the door is a list of headlines.
  const phoneOffice = isMobile && (isPhoneOfficeRole(role) || shortDashboardOn)
  // What the three sections that count for themselves say on their fold lines (v2.3891).
  const [crewDaySummary, setCrewDaySummary] = useState<{ people: number; jobs: number; flags: number } | null>(null)
  const [recentReportCounts, setRecentReportCounts] = useState<{ inWindow: number; fresh: number } | null>(null)
  const [myTimeWeekSeconds, setMyTimeWeekSeconds] = useState<number | null>(null)
  // Needs you on a phone (`needsYouPlace.ts`): the card, or the one-line door to the Inbox tab of the mode the page is drawn in.
  // Off the new phone layout the door is the office person's with Dispatch Mode on, and Job Mode's own Dashboard draws neither.
  const newPhoneLayoutOn = useNewPhoneLayout().on
  const needsYouDoorPlan = needsYouDashboardDoor({ newPhoneLayout: newPhoneLayoutOn, phoneOffice, mode: pageMode.mode })
  const needsYouJobModeDoorTo = needsYouJobModeDoor({ newPhoneLayout: newPhoneLayoutOn })
  // Job Mode's top row on a day with no job left: tomorrow's stops as a count, once the schedule is read or kept.
  const jobModeTomorrowJobs = jobModeShortScheduleRead({ loading: subScheduleLoading, failed: subScheduleError != null, kept: subScheduleKeptAt != null }) === 'ready' ? subScheduleDayPartition.tomorrowBlocks.length : null
  const myScheduleHidden = hideEmptyMySchedule({ fold: phoneOffice, loading: subScheduleLoading, failed: subScheduleError != null && subScheduleKeptAt == null, todayCount: subScheduleDayPartition.todayBlocks.length, tomorrowCount: subScheduleDayPartition.tomorrowBlocks.length })
  /** Write up a change (v2.4047): the wizard's door is on each My Schedule block, not a header button.
      Job Mode's focused view never mounts the wizard, so it gets no opener. */
  const openWriteUpChange =
    quickEstimateEnabled && !(jobModeEnabled && !jobModeShowFullDashboard) && !(shortDashboardOn && !shortShowFullDashboard)
      ? (jobId: string | null) => {
          setQuickEstimateJobId(jobId)
          setQuickEstimateOpen(true)
        }
      : undefined
  const myScheduleSection = myScheduleHidden ? null : (
    <DashboardMyScheduleSection
      onWriteUpChange={openWriteUpChange}
      reportCountByJobId={reportCountByJobId}
      setViewReportsJob={setViewReportsJob}
      role={role}
      firstAssistantDispatchPhone={firstAssistantDispatchPhone}
      subScheduleLoading={subScheduleLoading}
      subScheduleDayPartition={subScheduleDayPartition}
      subScheduleLabels={subScheduleLabels}
      subSchedulePhones={subSchedulePhones}
      subScheduleJobMeta={subScheduleJobMeta}
      subScheduleKeptAt={subScheduleKeptAt}
      subScheduleKeptFailed={subScheduleKeptFailed}
      subScheduleError={subScheduleError}
      leaveReportReminderForJobRow={leaveReportReminderForJobRow}
      assignedJobs={assignedJobs}
      assignedReadyToBillJobs={assignedReadyToBillJobs}
      detailModalAssignedJobsRows={detailModalAssignedJobsRows}
      submitLinkJobPicturesDispatchRequest={submitLinkJobPicturesDispatchRequest}
      setLeaveReportJob={setLeaveReportJob}
      reloadSubSchedule={reloadSubSchedule}
    />
  )

  /** Crew Day (v2.2602): mounted directly above each myInboxCard position; self-gates on isCrewDayRole. */
  const crewDaySection = (
    <PhoneFold spaced fold={phoneOffice && Boolean(authUser?.id) && isCrewDayRole(role)} section="dash-crew-day" userId={authUser?.id} title="Who worked" headline={crewDayFoldHeadline(crewDaySummary)}>
      <DashboardCrewDaySection authUserId={authUser?.id} role={role} onSummary={setCrewDaySummary} />
    </PhoneFold>
  )

  // Job Mode focused view: replaces top of Dashboard with one big card; rest of
  // Dashboard is hidden until user taps "Show full dashboard" (component-local;
  // resets every page load). Toggle lives in the header gear menu (Layout.tsx).
  if (jobModeEnabled && !jobModeShowFullDashboard && authUser?.id) {
    // The pieces both Job Mode pages draw: the clock mount the card's presses run through, the two strips on
    // top, and the two windows the card opens.
    const jobModeTop = (
      <>
        {/* Visually-hidden clock mount: DashboardJobModeCard's Clock In / Start First Job actions
            run through the UpdateFocusOpenerBridge, whose opener/apply functions only exist while
            ClockInOutButton is mounted — without this, both card buttons silently no-op ("Update
            focus is not available right now"). The wrapper must NOT be display:none (that would
            suppress the clock modals, which are position:fixed and render fine from a zero-size
            untransformed ancestor). */}
        {authUser?.id ? (
          <div style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }} aria-hidden="true">
            <ClockInOutButton
              userId={authUser.id}
              userName={clockDisplayName}
              onOpenMyTimeDayEditor={dashboardSelfIsSalary ? undefined : openMyTimePreviewFromClock}
              onClockInSuccess={handleClockInSuccessContractPrompt}
              onFieldReportSaved={() => { void refreshDashboardAssignedJobLists(); void loadDashboardReportCounts() }}
              embedded
            />
          </div>
        ) : null}
        {/* Try-out loop: a trial helper this person led today — on top until answered; self-gated. */}
        <Suspense fallback={null}>
          {/* A change on a GC project, held for the project's own people until I saw it (punch list #494); self-gated. */}
          <DashboardProjectChanges userId={authUser?.id} />
          <DashboardTrialVerdictSection authUserId={authUser?.id} role={role} />
        </Suspense>
        {/* The customer's words, the day they land (v2.6584, punch list #255): a four or five star answer on a job this person clocked onto. */}
        <DashboardCustomerWordsStrip userId={authUser.id} />
      </>
    )
    const jobModeWindows = (
      <>
        {leaveReportJob && (
          <AdditionalReportModal
            open={!!leaveReportJob}
            onClose={() => setLeaveReportJob(null)}
            onSaved={() => {
              setLeaveReportJob(null)
              void refreshDashboardAssignedJobLists()
            }}
            onReportSaved={() => { void refreshDashboardAssignedJobLists(); void loadDashboardReportCounts() }}
            authUserId={authUser?.id ?? null}
            userRole={role}
            jobId={leaveReportJob.id}
            hcpNumber={leaveReportJob.hcpNumber}
            jobName={leaveReportJob.jobName}
            jobAddress={leaveReportJob.jobAddress}
          />
        )}
        {turnawayJob && (
          <TurnawayModal
            open={!!turnawayJob}
            onClose={() => setTurnawayJob(null)}
            onSubmitted={() => {
              setTurnawayJob(null)
              void refreshDashboardAssignedJobLists()
            }}
            authUserId={authUser?.id ?? null}
            userRole={role}
            jobId={turnawayJob.id}
            hcpNumber={turnawayJob.hcpNumber}
            jobName={turnawayJob.jobName}
            jobAddress={turnawayJob.jobAddress}
          />
        )}
      </>
    )
    // Job Mode, short (punch list #384): the day's row, the card's top, what waits on him, tomorrow in one line and
    // one door. Your week, the hours block, My Schedule and Training are behind Everything else. The row is the
    // owner's pick of 2026-11-20 (punch list #409): it reads its own hours, and its This week square opens the door
    // and lands on My Time, where the hours are.
    if (jobModeShort) {
      const openEverythingElse = () => {
        setJobModeShowFullDashboard(true)
        setShortShowFullDashboard(true)
      }
      const tomorrowStops = subScheduleDayPartition.tomorrowBlocks.map((b) => ({ timeStart: b.time_start, label: subScheduleLabels.get(b.job_id ?? `bid:${b.bid_id ?? ''}`) ?? (b.job_id == null ? 'Bid' : 'Job') }))
      return (
        <JobModeShortPage
          row={
            <JobModeTopRow
              userId={authUser.id}
              role={role}
              tomorrowJobs={jobModeTomorrowJobs}
              loadHours={jobModeShortLoadHours}
              onHours={() => {
                openEverythingElse()
                // The full page draws on the next frames, and its cards above My Time settle a moment later.
                const land = () => document.getElementById('dash-me')?.scrollIntoView?.({ block: 'start' })
                requestAnimationFrame(() => requestAnimationFrame(land))
                window.setTimeout(land, 700)
              }}
            />
          }
          top={jobModeTop}
          card={<DashboardJobModeCard userId={authUser.id} onLeaveReport={(j) => setLeaveReportJob(j)} onTurnaway={(j) => setTurnawayJob(j)} canClockOut={!dashboardSelfIsSalary} knownJobs={jobsForVisitLabels} short />}
          waiting={
            <>
              <DashboardYourRecordCard userId={authUser.id} role={role} displayName={clockDisplayName ?? ''} isSalary={dashboardSelfIsSalary} title={JOB_MODE_SHORT_WORDS.waiting} />
              {/* Write someone up (punch list #410): Taunya's pick, the short pages show the press. */}
              <WriteSomeoneUpDoor userId={authUser.id} role={role} surface="job-mode-short" style={{ margin: '0.75rem 0' }} />
            </>
          }
          tomorrow={jobModeShortTomorrow(tomorrowStops, jobModeShortScheduleRead({ loading: subScheduleLoading, failed: subScheduleError != null, kept: subScheduleKeptAt != null }))}
          coursesOwed={jobModeShortCoursesOwed}
          onTomorrow={() => {
            recordNavClick(authUser.id, role, 'job-mode-short', '/job-mode/schedule')
            jobModeShortNavigate('/job-mode/schedule')
          }}
          onEverythingElse={() => {
            recordNavClick(authUser.id, role, 'job-mode-short', '#everything-else')
            openEverythingElse()
            window.scrollTo(0, 0)
          }}
          tail={jobModeWindows}
        />
      )
    }
    return (
      <div>
        {/* renderModals={false}: the tail modals never mounted in this early return (their openers are inert in Job Mode) — preserved.
            hideBanners: notification banners live in the Job Mode Inbox tab instead (v2.917).
            hideJobReport (punch list #189, PR 2 on a phone, PR 8 at every width): the row's Job Report button opened
            nothing here, since the report window is the card's own Leave Report; the Tally square stays.
            needsYouDoor (the new phone layout alone): the one-line door to that Inbox tab, the one thing of the banners
            drawn here, so a phone that starts in Job Mode still says what waits on its person. */}
        <DashboardPinnedQuickRow
          {...pinnedQuickRowSharedProps}
          renderModals={false}
          hideBanners
          hideJobReport
          jobModeDay={{ hoursThisWeek: jobModeWeekHours, tomorrowJobs: jobModeTomorrowJobs }}
          needsYouDoor={needsYouJobModeDoorTo != null}
          needsYouDoorTo={needsYouJobModeDoorTo ?? undefined}
        />
        {jobModeTop}
        {/* Write someone up (punch list #410): the same press as the full Dashboard's. Above the job card since
            v2.8507: under it, a job in progress or a leader's quick buttons pushed it beneath the Clock In strip. */}
        <WriteSomeoneUpDoor userId={authUser.id} role={role} surface="job-mode" style={{ marginBottom: '0.75rem' }} />
        <DashboardJobModeCard
          userId={authUser.id}
          onLeaveReport={(j) => setLeaveReportJob(j)}
          onTurnaway={(j) => setTurnawayJob(j)}
          canClockOut={!dashboardSelfIsSalary}
          knownJobs={jobsForVisitLabels}
        />
        {/* Your week (v2.6589, punch list #255): the one progress signal the office picked for this person, and how far it moved this week. */}
        <DashboardYourWeekCard userId={authUser.id} />
        {/* Your record (v2.3368): the three things only this person can put right, no money on it. */}
        <DashboardYourRecordCard userId={authUser.id} role={role} displayName={clockDisplayName ?? ''} isSalary={dashboardSelfIsSalary} />
        {/* My Time: Job Mode shows no My Time section, so the picture of the time added up sits here as a card. */}
        <DashboardMyTimeCard userId={authUser.id} displayName={clockDisplayName ?? ''} isSalary={dashboardSelfIsSalary} onWeek={setJobModeWeekHours} />
        {/* A day the clock missed (v2.4257): Job Mode shows no My Time, so the door sits under the card. */}
        {dashboardSelfIsSalary ? null : <MissedClockInDoor userId={authUser.id} variant="link" />}
        <div style={{ marginTop: '0.75rem' }}>{myScheduleSection}</div>
        {/* Training (v2.5586): the full Dashboard's foot card, here under My Schedule, so a crew member who lives in
            Job Mode meets the course too. Renders nothing while nothing is required of the role. */}
        <div style={{ marginTop: '0.75rem' }} data-job-mode-training>
          <DashboardTrainingSection userId={authUser.id} role={role} />
        </div>
        {/* The way to the full Dashboard, at the foot of the page at every width. A phone hid it while the mode row
            stood above the header (punch list #425). Since #433 the row shows only when the app opens, and the way
            back is otherwise two presses into the gear menu's list, so this press stands here on a phone too. */}
        <div style={{ display: 'flex', justifyContent: 'center', marginTop: '0.75rem' }}>
          <button
            type="button"
            onClick={() => setJobModeShowFullDashboard(true)}
            style={{
              padding: '0.5rem 0.9rem',
              borderRadius: 8,
              border: '1px solid var(--border-strong)',
              background: 'var(--surface)',
              color: 'var(--text-gray-800)',
              fontSize: '0.875rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Show full dashboard
          </button>
        </div>
        {jobModeWindows}
      </div>
    )
  }

  // The short Dashboard, after Job Mode's turn: a leader who works in Job Mode keeps its card.
  if (shortDashboardOn && !shortShowFullDashboard && authUser?.id) {
    return (
      <div>
        <DashboardShortHome
          authUserId={authUser.id}
          role={role}
          displayName={clockDisplayName ?? ''}
          dispatchAged={dispatchAged}
          onRateCrew={teamFeedbackHomeEnabled ? () => setTeamFeedbackWizardOpen(true) : undefined}
          top={
            <Suspense fallback={null}>
              {authUser?.id && canOpenMessages(role) && <PhoneAttention key={authUser.id} dashboard />}
              <DashboardProjectChanges userId={authUser.id} />
              <DashboardTrialVerdictSection authUserId={authUser.id} role={role} />
            </Suspense>
          }
          underGreeting={
            // Write someone up (punch list #410): Taunya's pick, the short pages show the press. Under the greeting
            // since v2.8507: under the list, every line that waited pushed it further down the page.
            <WriteSomeoneUpDoor userId={authUser.id} role={role} surface="short-dashboard" style={{ margin: '0 0 0.9rem' }} />
          }
          // My numbers (punch list #506, PR 4): the same card as the full page's, under what waits on him.
          numbers={<DashboardMyNumbers userId={authUser.id} role={role} under={SHORT_DASHBOARD_WORDS.title} />}
          schedule={myScheduleSection}
          foot={<DashboardTrainingSection userId={authUser.id} role={role} />}
          onEverythingElse={() => {
            setShortShowFullDashboard(true)
            window.scrollTo(0, 0)
          }}
        />
        {teamFeedbackWizardOpen ? <CrewReviewDeck open onClose={() => setTeamFeedbackWizardOpen(false)} userId={authUser.id} source="home_button" skipIntro /> : null}
        {leaveReportJob && (
          <AdditionalReportModal
            open={!!leaveReportJob}
            onClose={() => setLeaveReportJob(null)}
            onSaved={() => {
              setLeaveReportJob(null)
              void refreshDashboardAssignedJobLists()
            }}
            onReportSaved={() => { void refreshDashboardAssignedJobLists(); void loadDashboardReportCounts() }}
            authUserId={authUser.id}
            userRole={role}
            jobId={leaveReportJob.id}
            hcpNumber={leaveReportJob.hcpNumber}
            jobName={leaveReportJob.jobName}
            jobAddress={leaveReportJob.jobAddress}
          />
        )}
      </div>
    )
  }

  const dockAnchorStyle: CSSProperties = { scrollMarginTop: 8 }
  /** Sections offered by the floating bottom dock; mirrors each section's render gate. */
  const dockSections = [
    { id: 'dash-my-schedule', label: 'My Schedule', visible: Boolean(authUser?.id) },
    { id: 'dash-my-numbers', label: 'My numbers', visible: myNumbersDockVisible },
    { id: 'dash-notifications', label: 'Notifications', visible: showFinancials },
    { id: 'dash-clocked-in', label: 'ClockedIn', visible: Boolean(authUser?.id && showClockActivityStrip) },
    { id: 'dash-crew-day', label: 'Who worked', visible: Boolean(authUser?.id) && isCrewDayRole(role) },
    { id: 'dash-my-inbox', label: 'My Inbox', visible: myInboxDockVisible },
    { id: 'dash-your-people', label: 'Team’s open tasks', visible: yourPeopleDockVisible },
    {
      id: 'dash-teams-inbox',
      label: 'Teams Inbox',
      visible: Boolean(authUser?.id && (dispatchInboxEligible || estimatorInboxEligible)),
    },
    {
      id: 'dash-bids',
      label: 'Bids',
      visible:
        (role === 'dev' || role === 'master_technician' || isAssistantLike(role) || role === 'estimator' || role === 'primary') &&
        myBidsDockHasContent,
    },
    { id: 'dash-reports', label: 'Reports', visible: showRecent },
    {
      id: 'dash-ready-to-bill',
      label: 'Ready to Bill',
      visible:
        isDashboardTeamReadyToBillRole(role) &&
        (assignedReadyToBillLoading || assignedReadyToBillJobs.length > 0),
    },
    {
      id: 'dash-assigned-jobs',
      label: 'Assigned Jobs',
      visible: assignedJobsLoading || assignedJobs.length > 0,
    },
    {
      id: 'dash-billing',
      label: 'Billing',
      visible: isAssistantLike(role) || role === 'dev' || role === 'master_technician',
    },
    { id: 'dash-projects', label: 'Projects', visible: projectsCardVisible },
    { id: 'dash-me', label: 'Me', visible: Boolean(authUser?.id) },
    { id: 'dash-training', label: 'Training', visible: Boolean(authUser?.id) && trainingDockVisible },
  ].filter((sec) => sec.visible)

  /** Your people (#273, PR 3c): the office roles only; the section hides itself while nobody has an open one-off card. */
  const yourPeopleSection = (
    <DashboardYourPeopleSection
      authUserId={authUser?.id ?? null}
      enabled={role === 'dev' || role === 'master_technician' || isAssistantLike(role)}
      onVisibleChange={setYourPeopleDockVisible}
    />
  )
  const myInboxCard = (
    <PhoneFold spaced fold={phoneOffice && myInboxDockVisible} section="dash-my-inbox" userId={authUser?.id} title="My Inbox" headline={checklistLoading ? null : myInboxFoldHeadline(todayChecklist, todayYmdInAppTz())}>
    <DashboardMyInboxCard
      authUserId={authUser?.id}
      role={role}
      isMobile={isMobile}
      todayChecklist={todayChecklist}
      setTodayChecklist={setTodayChecklist}
      checklistLoading={checklistLoading}
      userLoading={userLoading}
      setUserError={setUserError}
      getCurrentUserName={getCurrentUserName}
      onVisibleChange={setMyInboxDockVisible}
    />
    </PhoneFold>
  )

  /** ClockedIn dock anchor + clock activity strip; placement varies by role —
      helpers get it just above My Time at the bottom (owner request, v2.1541). */
  const clockActivityStripBlock =
    authUser?.id && showClockActivityStrip ? (
      <PhoneFold spaced fold={phoneOffice} section="dash-clocked-in" userId={authUser.id} title="Who’s in" headline={whosInFoldHeadline(sessionsForStrip.length)}>
        <div id="dash-clocked-in" aria-hidden="true" style={dockAnchorStyle} />
        <DashboardTeamActiveClockStrip
            sessions={sessionsForStrip}
            hoursTodayByUserId={hoursTodayForStrip}
            clockedInTodayRows={myTeam.clockedInTodayStripRows}
            jobsWorkedTodayRows={myTeam.jobsWorkedTodayStripRows}
            jobsWorkedTodayReportKeys={myTeam.jobsWorkedTodayReportKeys}
            jobsWorkedTodayReportIdByKey={myTeam.jobsWorkedTodayReportIdByKey}
            jobsWorkedTodayJobLedgerIdsWithReport={myTeam.jobsWorkedTodayJobLedgerIdsWithReport}
            showScopeToggle={showClockStripScopeToggle}
            clockStripScope={clockStripScope}
            onClockStripScopeChange={setClockStripScopePersist}
            showJobBidColumn={showClockStripScopeToggle}
            onJobBidSaved={(patch) => {
              myTeam.applyOptimisticClockSessionAssign(patch)
              void myTeam.loadPending({ silent: true })
            }}
            onJobBidAssignError={(msg) => showToast(msg, 'error')}
            onApplyScheduleProportionsForSession={applySchedule.requestApply}
            onOpenStripMyTimeEditor={
              showStripSubjectMyTimeEditor ? openStripMyTimeEditor : undefined
            }
            authUserId={authUser.id}
            canApproveClockSessions={showClockStripScopeToggle}
            onClockSessionsMutated={() => {
              void myTeam.loadPending({ silent: true })
            }}
            onMaterializeSalarySession={
              showClockStripScopeToggle ? materializeSalarySessionForStrip : undefined
            }
            enableCopyDayJobMix={showClockStripScopeToggle}
            enableScheduleDayEmail={showClockStripScopeToggle}
            clockStripWorkDateYmd={myTeam.clockStripWorkDateYmd}
            enableCurrentlyInDispatchIcon={
              role === 'dev' || role === 'master_technician' || isAssistantLike(role) || role === 'superintendent'
            }
        />
      </PhoneFold>
    ) : null

  return (
    // The page's top is where Back to top lands focus (v2.8334): it takes focus from a press, never from Tab, and draws no ring around the whole page.
    <div ref={dashboardTopRef} tabIndex={-1} data-dashboard-top="" style={{ paddingBottom: dockSections.length > 1 && !phoneOffice ? '4.5rem' : 0, outline: 'none' }}>
      {dockSections.length > 1 && !phoneOffice ? (
        <SectionDock
          sections={dockSections}
          ariaLabel="Dashboard sections"
          onChipClick={(id) => recordNavClick(authUser?.id, role, 'dock', `#${id}`)}
        />
      ) : null}
      {shortDashboardOn ? (
        <button
          type="button"
          data-short-back
          onClick={leaveEverythingElse}
          style={{ display: 'block', minHeight: 44, margin: '0 0 0.75rem', padding: '0 0.9rem', border: '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text-link)', font: 'inherit', fontSize: '0.9375rem', fontWeight: 600, cursor: 'pointer' }}
        >
          ‹ {jobModeShort ? JOB_MODE_SHORT_WORDS.back : SHORT_DASHBOARD_WORDS.back}
        </button>
      ) : null}
      <QuickEstimateWizard
        open={quickEstimateOpen}
        initialJobId={quickEstimateJobId}
        onClose={() => {
          setQuickEstimateOpen(false)
          setQuickEstimateJobId(null)
        }}
      />
      {showDashboardQuickButtons && quickButtonsPlacement === 'top' && (
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem', justifyContent: 'center' }}>
          {quickActionDefs.map((b) => (
            <Link key={b.key} to={b.to} style={quickActionLinkStyle}>
              {b.label}
            </Link>
          ))}
        </div>
      )}
      {/* Try-out loop: a trial helper this person led today — on top until answered; self-gated. */}
      <Suspense fallback={null}>
        <DashboardProjectChanges userId={authUser?.id} />
        <DashboardTrialVerdictSection authUserId={authUser?.id} role={role} />
      </Suspense>
      <DashboardPinnedQuickRow
        {...pinnedQuickRowSharedProps}
        onMyNumbersVisibleChange={setMyNumbersDockVisible}
        renderModals
        jobReportFirst
        clockSlot={
          authUser?.id ? (
            <ClockInOutButton
              userId={authUser.id}
              userName={clockDisplayName}
              onOpenMyTimeDayEditor={dashboardSelfIsSalary ? undefined : openMyTimePreviewFromClock}
              onClockInSuccess={handleClockInSuccessContractPrompt}
              onFieldReportSaved={() => { void refreshDashboardAssignedJobLists(); void loadDashboardReportCounts() }}
              embedded
              oneLine={phoneOffice}
            />
          ) : undefined
        }
        needsYouDoor={needsYouDoorPlan != null}
        needsYouDoorTo={needsYouDoorPlan?.to}
        needsYouDoorKeepsCards={needsYouDoorPlan?.cardsStay}
        quietSquares={phoneOffice}
        afterJobReportRow={
          <>
            {authUser?.id && canOpenMessages(role) && <PhoneAttention key={authUser.id} dashboard />}
            {/* Write someone up (punch list #410): the one press, right under the row of squares, for a leader or a superintendent. */}
            <WriteSomeoneUpDoor userId={authUser?.id} role={role} surface="dashboard" style={{ marginBottom: '0.75rem' }} />
            {authUser?.id ? <DashboardCustomerWordsStrip userId={authUser.id} /> : null}
            {authUser?.id ? <DashboardYourWeekCard userId={authUser.id} /> : null}
            {authUser?.id ? <DashboardYourRecordCard userId={authUser.id} role={role} displayName={clockDisplayName ?? ''} isSalary={dashboardSelfIsSalary} /> : null}
            {myScheduleSection}
          </>
        }
        interstitial={
          showFinancials ? (
            <>
              <div id="dash-notifications" aria-hidden="true" style={dockAnchorStyle} />
              <DashboardFinancialsSection
                overheadCard={
                  role === 'dev' || role === 'master_technician' ? (
                    <DashboardOverheadCard authUserId={authUser?.id} role={role} />
                  ) : null
                }
              />
            </>
          ) : null
        }
      />
      {authUser?.id && teamFeedbackHomeEnabled && (
        <div style={{ marginBottom: '1rem' }}>
          <button
            type="button"
            onClick={() => setTeamFeedbackWizardOpen(true)}
            style={{
              padding: '0.5rem 1rem',
              fontSize: '1rem',
              fontWeight: 600,
              border: '2px solid #ea580c',
              borderRadius: 8,
              background: 'var(--bg-orange-tint)',
              color: 'var(--text-orange-700)',
              cursor: 'pointer',
            }}
          >
            Rate your crew
          </button>
        </div>
      )}
      {authUser?.id && teamFeedbackWizardOpen && (
        <CrewReviewDeck
          open
          onClose={() => setTeamFeedbackWizardOpen(false)}
          userId={authUser.id}
          source="home_button"
          skipIntro
        />
      )}
      <DashboardContractSigningPromptModal
        open={contractSigningPromptOpen}
        rows={contractSigningPromptRows}
        openingDocId={contractSigningPromptOpeningId}
        onClose={() => setContractSigningPromptOpen(false)}
        onOpenSigningPage={openContractSigningPageForDoc}
      />
      {isAssistantLike(role) && clockActivityStripBlock}
      {isAssistantLike(role) && authUser?.id && (
        <DashboardMyTeamPendingBanner
          pendingApprovalCount={myTeam.pendingApprovalCount}
          loadingSessions={myTeam.loadingSessions}
          onGoToPendingSessions={goToPendingSessionsInMyTeam}
        />
      )}
      {isAssistantLike(role) && (
        <>
          {crewDaySection}
          {myInboxCard}
          {yourPeopleSection}
          {authUser?.id && (dispatchInboxEligible || estimatorInboxEligible) && (
            <PhoneFold
              spaced
              fold={phoneOffice}
              section="dash-teams-inbox"
              userId={authUser.id}
              title="Team inboxes"
              headline={
                dispatchInbox.dispatchRequestsLoading || estimatorInbox.estimatorRequestsLoading
                  ? null
                  : teamsInboxFoldHeadline({ dispatch: dispatchInboxEligible ? dispatchInbox.dispatchRequests : null, estimator: estimatorInboxEligible ? estimatorInbox.estimatorRequests : null }, Date.now())
              }
            >
            <DashboardTeamsInboxCard
              dispatchInbox={dispatchInbox}
              estimatorInbox={estimatorInbox}
              showHelpFeedback={false}
              onOpenDismissedArchive={() => setDispatchDismissedModalOpen(true)}
              onLinkJobPictures={
                jobFormModal
                  ? (jobId) => jobFormModal.openEditJob(jobId, { jobPicturesLinkHighlight: true })
                  : undefined
              }
              onOpenSupplyHouseShare={
                jobDetailModal
                  ? (jobId) => jobDetailModal.openJobDetail({ jobId, openSupplyHouseShare: true })
                  : undefined
              }
              onCreateTripCharge={(args) => setTripChargeTarget(args)}
            />
            </PhoneFold>
          )}
        </>
      )}
      {!isAssistantLike(role) && role !== 'helpers' && clockActivityStripBlock}
      {(role === 'dev' || role === 'master_technician') && authUser?.id && (
        <DashboardMyTeamPendingBanner
          pendingApprovalCount={myTeam.pendingApprovalCount}
          loadingSessions={myTeam.loadingSessions}
          onGoToPendingSessions={goToPendingSessionsInMyTeam}
        />
      )}
      {stripMyTimeEditor && (
        <DashboardMyTimeDayEditorModal
          dateStr={stripMyTimeEditor.dateStr}
          sessions={[]}
          subjectUserId={stripMyTimeEditor.subjectUserId}
          subjectDisplayName={stripMyTimeEditor.displayName}
          showSalariedLabelUnderVisualStrip={stripMyTimeEditor.showSalariedStripFooter}
          prefetchSalarySessionsWhenEmpty
          clockTimesReadOnly={stripMyTimeEditor.clockTimesReadOnly}
          jobLabels={{}}
          bidLabels={{}}
          allowNcnsFromMyTime={showClockStripScopeToggle}
          showMarkNotComingIn={showStripSubjectMyTimeEditor}
          onMarkNotComingIn={
            showStripSubjectMyTimeEditor
              ? () =>
                  handleStripMarkNotComingIn({
                    subjectUserId: stripMyTimeEditor.subjectUserId,
                    displayName: stripMyTimeEditor.displayName,
                    workDateYmd: stripMyTimeEditor.dateStr,
                  })
              : undefined
          }
          onClose={() => setStripMyTimeEditor(null)}
          onSaved={() => {
            void myTeam.loadPending({ silent: true })
            setStripMyTimeEditor(null)
          }}
          onLinkedSessionsUpdated={() => void myTeam.loadPending({ silent: true })}
        />
      )}
      {/* Punch list #188 row 33 (v2.6758): he approves hours, so the pay approved owner reviews what was rejected, with a dev. */}
      {(isDev || (role === 'master_technician' && isPayApprovedMaster)) && authUser?.id && <DashboardDevRejectedNotification />}
      {authUser?.id && dispatchInboxEligible && (
        <DispatchDismissedItemsModal
          open={dispatchDismissedModalOpen}
          onClose={() => setDispatchDismissedModalOpen(false)}
          loadRows={fetchDismissedDispatchInboxRows}
        />
      )}
      {tripChargeTarget && (
        <CreateTripChargeModal
          target={tripChargeTarget}
          onClose={() => setTripChargeTarget(null)}
          onCreated={() => {
            setTripChargeTarget(null)
            void refreshInvoicesRef.current()
          }}
        />
      )}
      {(role === 'dev' || role === 'master_technician') && (
        <>
          {crewDaySection}
          {myInboxCard}
          {yourPeopleSection}
        </>
      )}
      {authUser?.id && (dispatchInboxEligible || estimatorInboxEligible) && !isAssistantLike(role) && (
        <DashboardTeamsInboxCard
          dispatchInbox={dispatchInbox}
          estimatorInbox={estimatorInbox}
          showHelpFeedback={isOwnerOrDev(role)}
          onOpenDismissedArchive={() => setDispatchDismissedModalOpen(true)}
          onLinkJobPictures={
            jobFormModal
              ? (jobId) => jobFormModal.openEditJob(jobId, { jobPicturesLinkHighlight: true })
              : undefined
          }
          onOpenSupplyHouseShare={
            jobDetailModal
              ? (jobId) => jobDetailModal.openJobDetail({ jobId, openSupplyHouseShare: true })
              : undefined
          }
          onCreateTripCharge={
            role === 'dev' || role === 'master_technician'
              ? (args) => setTripChargeTarget(args)
              : undefined
          }
        />
      )}

      {!isAssistantLike(role) && role !== 'dev' && role !== 'master_technician' && (
        <>
          {crewDaySection}
          {myInboxCard}
        </>
      )}
      {/* The Projects bar for a superintendent (punch list #397, PR 5). The leader and a dev have it under Money in; a
          superintendent has no money section, and the board opened for him with no door but the search. He reads it and sets nothing. */}
      {role === 'superintendent' ? <DashboardProjectsStrip /> : null}
      <DashboardMyBidsSection
        authUserId={authUser?.id}
        role={role}
        onContentVisibleChange={setMyBidsDockHasContent}
      />
      <PhoneFold spaced fold={phoneOffice && showRecent} section="dash-reports" userId={authUser?.id} title="Recent reports" headline={recentReportsFoldHeadline(recentReportCounts)}>
        <DashboardRecentReportsSection
          authUserId={authUser?.id}
          role={role}
          submitLinkJobPicturesDispatchRequest={submitLinkJobPicturesDispatchRequest}
          onCounts={setRecentReportCounts}
        />
      </PhoneFold>
      {/* The boot read's failure says its reason and offers Retry where one helps (finding 950). It was one raw red line. */}
      <OfflineRetryPanel failure={bootFailure} onRetry={readBootAgain} surface="dashboard-boot" idempotent style={{ marginBottom: '1rem' }} />
      {userError && <p style={{ color: 'var(--text-red-700)', marginBottom: '1rem' }}>{userError}</p>}

      {zzTestJobsReadFailed ? (
        // Punch list #61 (review on #5246): the job lists below are held, not empty — say so, with a retry.
        <div
          role="alert"
          data-testid="dashboard-zz-read-failed"
          style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem', padding: '0.5rem 0.75rem', marginBottom: '0.75rem', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-amber-tint)', color: 'var(--text-amber-700)', fontSize: '0.875rem' }}
        >
          <span>Could not read the test-job list, so your job lists are held.</span>
          <button
            type="button"
            onClick={retryZzTestJobs}
            style={{ padding: '0.25rem 0.6rem', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text-700)', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}
          >
            Try again
          </button>
        </div>
      ) : null}
      <DashboardTeamReadyToBillSection
        reportCountByJobId={reportCountByJobId}
        role={role}
        isMobile={isMobile}
        assignedReadyToBillJobs={assignedReadyToBillJobs}
        assignedReadyToBillLoading={assignedReadyToBillLoading}
        refreshAssignedReadyToBill={refreshAssignedReadyToBill}
        leaveReportReminderForJobRow={leaveReportReminderForJobRow}
        openJobDetailFromDashboardJobRow={openJobDetailFromDashboardJobRow}
        setViewReportsJob={setViewReportsJob}
        setLeaveReportJob={setLeaveReportJob}
        setSubcontractorJobActivityModalJob={setSubcontractorJobActivityModalJob}
      />


      {/* v2.3131: the viewer's active jobs on a map — team-assigned rows plus a
          superintendent's project jobs; renders nothing when there is no job. */}
      <DashboardJobsMapCard
        role={role}
        assignedJobs={assignedJobs}
        superintendentJobs={superintendentJobs}
        loading={assignedJobsLoading || superintendentJobsLoading}
        isMobile={isMobile}
        openJobDetailFromDashboardJobRow={openJobDetailFromDashboardJobRow}
      />

      {(assignedJobsLoading || assignedJobs.length > 0) && (
        <DashboardAssignedJobsSection
          reportCountByJobId={reportCountByJobId}
          role={role}
          isMobile={isMobile}
          assignedJobs={assignedJobs}
          assignedJobsLoading={assignedJobsLoading}
          assignedJobsSearch={assignedJobsSearch}
          setAssignedJobsSearch={setAssignedJobsSearch}
          filteredAssignedJobs={filteredAssignedJobs}
          openJobDetailFromDashboardJobRow={openJobDetailFromDashboardJobRow}
          setViewReportsJob={setViewReportsJob}
          setSubcontractorJobActivityModalJob={setSubcontractorJobActivityModalJob}
          leaveReportReminderForJobRow={leaveReportReminderForJobRow}
          setLeaveReportJob={setLeaveReportJob}
          setReadyForBillingJob={setReadyForBillingJob}
          setReadyForBillingChecked1={setReadyForBillingChecked1}
          setReadyForBillingChecked2={setReadyForBillingChecked2}
          jobStatusUpdatingId={jobStatusUpdatingId}
          formatDatetime={formatDatetime}
        />
      )}

      {(isAssistantLike(role) || role === 'dev' || role === 'master_technician') && (
        <>
          <PhoneFold
            spaced
            fold={phoneOffice}
            section="dash-billing"
            userId={authUser?.id}
            title="Billing pipeline"
            headline={billingPipelineFoldHeadline({ ready: readyToBillDashboardUnits.length, billed: billedWaitingDashboardUnits.length, loading: readyToBillLoading || waitingForPaymentLoading })}
          >
            <div id="dash-billing" aria-hidden="true" style={dockAnchorStyle} />
            <DashboardBillingPipelineSection {...billingPipelineSectionProps} />
          </PhoneFold>
          {/* The lien month card stood here from v2.6650 until punch list #423: the Dashboard says how the Lien desk stands once, in `DashboardLienDeskCard` beside Needs you. */}
        </>
      )}

      <DashboardUpcomingInspectionsSection
        authUserId={authUser?.id}
        role={role}
        inspectionsButtonVisible={dashboardButtonVisibility?.inspections !== false}
      />

      <DashboardSuperintendentJobsSection
        role={role}
        superintendentJobs={superintendentJobs}
        superintendentJobsLoading={superintendentJobsLoading}
        superintendentJobsExpanded={superintendentJobsExpanded}
        setSuperintendentJobsExpanded={setSuperintendentJobsExpanded}
        assignedJobs={assignedJobs}
        openJobDetailFromDashboardJobRow={openJobDetailFromDashboardJobRow}
        setViewReportsJob={setViewReportsJob}
        isMobile={isMobile}
        setReadyForBillingJob={setReadyForBillingJob}
        setReadyForBillingChecked1={setReadyForBillingChecked1}
        setReadyForBillingChecked2={setReadyForBillingChecked2}
        jobStatusUpdatingId={jobStatusUpdatingId}
      />
      {projectsCardVisible && (
        <DashboardProjectsCard
          assignedSteps={assignedSteps}
          subscribedSteps={subscribedSteps}
          assignedLoading={assignedLoading}
          subscribedLoading={subscribedLoading}
          userLoading={userLoading}
          showAssigned={showAssigned}
          showSubscribed={showSubscribed}
          userNames={userNames}
          role={role}
          getCurrentUserName={getCurrentUserName}
          loadAssignedSteps={loadAssignedSteps}
        />
      )}

      {/* Partner ledger (PARTNERSHIPS_PLAN PR 4) — self-gating: renders only
          when the caller has a live partnership; fail-soft pre-push. */}
      <DashboardPartnerLedgerSection />

      {/* Partner jobs + §5 costing drill-in (PARTNERSHIPS_PLAN PR 7) —
          checked-off jobs only; self-gating + fail-soft. */}
      <DashboardPartnerJobsSection />

      {/* Sub money view (RUN_SUBS_PLAN PR 3.2) — renders only for sub-like
          roles with data; fail-soft before the 3.1 RLS push. */}
      <DashboardSubMoneySection visible={isSubcontractorLikeRole(role)} />

      {/* The HR Report card (v2.2235) sat here until v2.8174: Write someone up, under the row of squares, is its door now (punch list #410). */}

      {authUser?.id && (
        <Suspense fallback={<MyTeamSectionSkeleton />}>
          <DashboardMyTeamSection
            myTeam={myTeam}
            showPendingBannerAtTop={pendingClockBannerAtMyTeamTop}
            onGoToPendingSessions={goToPendingSessionsInMyTeam}
            canApprove={canApproveHours}
          />
        </Suspense>
      )}
      {authUser?.id && (role === 'master_technician' || role === 'helpers' || role === 'subcontractor') && (
        <Suspense fallback={null}>
          <DashboardSupervisorSection authUserId={authUser.id} role={role} onLeaveReport={setLeaveReportJob} />
        </Suspense>
      )}

      {role === 'helpers' && clockActivityStripBlock}
      {authUser?.id && <div id="dash-me" aria-hidden="true" style={dockAnchorStyle} />}
      {authUser?.id && (
        <PhoneFold spaced fold={phoneOffice} section="dash-my-time" userId={authUser.id} title="My Time" headline={myTimeFoldHeadline(myTimeWeekSeconds)}>
          <DashboardMyTimeSection
            userId={authUser.id}
            hoursDaysCorrect={hoursDaysCorrectSet}
            disableDayEditor={dashboardSelfIsSalary}
            onWeekSeconds={setMyTimeWeekSeconds}
          />
        </PhoneFold>
      )}
      {/* v2.1648: field self-service for whoever holds a company vehicle —
          renders nothing for everyone else. Owner placement: just below My Time. */}
      {authUser?.id && <DashboardMyVehicleCard userId={authUser.id} />}
      {/* Training (punch list #111, v2.5567): the courses the role must take, in one colour, at the bottom under My Time.
          Renders nothing while nothing is required of the role or the tables are not on prod yet. */}
      {authUser?.id && <div id="dash-training" aria-hidden="true" style={dockAnchorStyle} />}
      {authUser?.id && <DashboardTrainingSection userId={authUser.id} role={role} onVisibility={setTrainingDockVisible} />}
      {/* Back to top (v2.8334): a quiet press at the foot of the page, for every role, drawn only when the page is two screens or more. */}
      <BackToTop topRef={dashboardTopRef} onPress={() => recordNavClick(authUser?.id, role, 'dashboard', '#back-to-top')} />

      <ApplyScheduleApprovedConfirmModal {...applySchedule.approvedConfirm} />

      {viewReportsJob && (
        <JobReportsModal
          open={!!viewReportsJob}
          onClose={() => setViewReportsJob(null)}
          jobId={viewReportsJob.id}
          hcpNumber={viewReportsJob.hcpNumber}
          jobName={viewReportsJob.jobName}
          jobAddress={viewReportsJob.jobAddress}
          authUserId={authUser?.id ?? null}
          userRole={role}
          onReportSaved={() => { void refreshDashboardAssignedJobLists(); void loadDashboardReportCounts() }}
        />
      )}
      {subcontractorJobActivityModalJob ? (
        <SubcontractorJobActivityModal
          open
          onClose={() => setSubcontractorJobActivityModalJob(null)}
          jobId={subcontractorJobActivityModalJob.id}
          hcpNumber={subcontractorJobActivityModalJob.hcpNumber}
          jobName={subcontractorJobActivityModalJob.jobName}
        />
      ) : null}
      {leaveReportJob && (
        <AdditionalReportModal
          open={!!leaveReportJob}
          onClose={() => setLeaveReportJob(null)}
          onSaved={() => {
            setLeaveReportJob(null)
            void refreshDashboardAssignedJobLists()
          }}
          onReportSaved={() => { void refreshDashboardAssignedJobLists(); void loadDashboardReportCounts() }}
          authUserId={authUser?.id ?? null}
          userRole={role}
          jobId={leaveReportJob.id}
          hcpNumber={leaveReportJob.hcpNumber}
          jobName={leaveReportJob.jobName}
          jobAddress={leaveReportJob.jobAddress}
        />
      )}
      {readyForBillingJob && (
        <div style={DASHBOARD_MODAL_OVERLAY_STYLE}>
          <div style={{ background: 'var(--surface)', padding: '1.5rem', borderRadius: 8, minWidth: 400, maxWidth: 480 }}>
            <h2 style={{ margin: '0 0 1rem', fontSize: '1.25rem' }}>Send to<br />Billing</h2>
            <p style={{ margin: '0 0 1rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
              {readyForBillingJob.hcpNumber} · {readyForBillingJob.jobName}
            </p>
            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', cursor: 'pointer', marginBottom: '0.75rem' }}>
                <input
                  type="checkbox"
                  checked={readyForBillingChecked1}
                  onChange={(e) => setReadyForBillingChecked1(e.target.checked)}
                  style={{ marginTop: 4 }}
                />
                <span>I have reported all the Job Parts I&apos;ve used</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={readyForBillingChecked2}
                  onChange={(e) => setReadyForBillingChecked2(e.target.checked)}
                  style={{ marginTop: 4 }}
                />
                <span>The customer knows the work is done and is satisfied</span>
              </label>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => {
                  setReadyForBillingJob(null)
                  setReadyForBillingChecked1(false)
                  setReadyForBillingChecked2(false)
                }}
                style={{ padding: '0.5rem 1rem', border: '1px solid var(--border-strong)', background: 'var(--surface)', borderRadius: 4, cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!readyForBillingChecked1 || !readyForBillingChecked2 || jobStatusUpdatingId === readyForBillingJob.id}
                onClick={async () => {
                  if (!readyForBillingJob) return
                  const ok = await moveJobToReadyToBillWithStripePrep(readyForBillingJob.id)
                  if (!ok) return
                  setReadyForBillingJob(null)
                  setReadyForBillingChecked1(false)
                  setReadyForBillingChecked2(false)
                }}
                style={{
                  padding: '0.5rem 1rem',
                  background: readyForBillingChecked1 && readyForBillingChecked2 && jobStatusUpdatingId !== readyForBillingJob.id ? '#2563eb' : DEAD_PRESS_FILL,
                  color: readyForBillingChecked1 && readyForBillingChecked2 && jobStatusUpdatingId !== readyForBillingJob.id ? 'white' : DEAD_PRESS_TEXT,
                  border: 'none',
                  borderRadius: 4,
                  cursor: readyForBillingChecked1 && readyForBillingChecked2 && jobStatusUpdatingId !== readyForBillingJob.id ? 'pointer' : 'not-allowed',
                }}
              >
                {jobStatusUpdatingId === readyForBillingJob.id ? '…' : 'Send for billing'}
              </button>
            </div>
          </div>
        </div>
      )}
      {sendRecordJobMeta && (
        <div style={DASHBOARD_MODAL_OVERLAY_STYLE}>
          <div style={{ background: 'var(--surface)', padding: '1.5rem', borderRadius: 8 }}>Loading job…</div>
        </div>
      )}
    </div>
  )
}
