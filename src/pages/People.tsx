import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { CardAndFooterWindow } from '../components/people/CardAndFooterWindow'
import { TeamCardsWindow } from '../components/people/TeamCardsWindow'
import type { UserRole } from '../hooks/useAuth'
import { PeoplePageTabRows } from '../components/people/PeoplePageTabRows'
import { PeoplePayLoginLine } from '../components/people/PeoplePayLoginLine'
import { peopleTabRows } from '../lib/people/peopleTabRows'
import { useNewPhoneLayout } from '../hooks/useNewPhoneLayout'
import { usePhoneBarNamesPage } from '../contexts/PhoneBarPageNameContext'
import { canDeleteFromContractLibrary, canUseContractFormStudio } from '../lib/contracts/contractLibraryRoles'
import { payReportPeriodWord, typedConfirmMessage, typedWordMatches } from '../lib/typedConfirm'
import { isControllerOrDev } from '../lib/doorRoles'
import { canManageActivityGrants, canPickOfficeJob, canSeePayrollViews, canSeeReviewTab, canSeeScoreboardTab, canUseUsersTags } from '../lib/people/peopleDoorGates'
import {
  PEOPLE_ROLE_READING_WORDS,
  PEOPLE_TAB_GROUP_MEMORY_KEY,
  fallbackViewFor,
  groupOfTab,
  isPeopleTab,
  landingViewForGroup,
  parseGroupMemory,
  peopleRoleWait,
  rememberTab,
  visibleTabGroups,
  type PeopleTab,
  type PeopleTabGroupId,
} from '../lib/people/peopleTabGroups'
import { effectiveHoursForDisplay, canEditRecordedHours, salariedWeekOf } from '../lib/salariedEffectiveHours'
import { type TeamSummaryInlineHandle } from '../components/people/teamSummary/TeamSummaryInline'
import type { TeamSummaryRow } from '../components/people/teamSummary/types'
import { WriteupsContractsSubTab } from '../components/writeups/WriteupsContractsSubTab'
import PeopleEmploymentTab from '../components/people/PeopleEmploymentTab'
import PeopleVehiclesTab from '../components/people/PeopleVehiclesTab'
import PeopleHousingTab from '../components/people/PeopleHousingTab'
import PeopleLicensesTab from '../components/people/PeopleLicensesTab'
import PeopleOffsetsTab from '../components/people/PeopleOffsetsTab'
import { PayrollViewSwitch } from '../components/people/PayrollViewSwitch'
import { payrollViewFromParam, payrollViewParams, type PayrollView } from '../lib/people/payrollViewSwitch'
import PeopleContractsTab from '../components/people/PeopleContractsTab'
import PeopleSubsTab from '../components/people/PeopleSubsTab'
import PeopleHrTab from '../components/people/PeopleHrTab'
import PeopleOverheadTab from '../components/people/PeopleOverheadTab'
import PeopleReviewTab from '../components/people/PeopleReviewTab'
import PeopleDayBookTab from '../components/people/PeopleDayBookTab'
import { dropDayBookDoorParams, type DayBookDoor } from '../lib/people/dayBookDoor'
import { dropHrPersonParams } from '../lib/people/hrPersonLink'
import PeopleWhosWhereTab from '../components/people/PeopleWhosWhereTab'
import PeopleUtilizationTab from '../components/people/PeopleUtilizationTab'
import PeopleSpendingTab from '../components/people/PeopleSpendingTab'
import { canOpenSpending } from '../lib/people/spendingAccess'
import { canSetStandingSchedule } from '../lib/people/workingHours'
import { PeopleScoreboardTab } from '../components/people/PeopleScoreboardTab'
import { PeopleScoresTab } from '../components/people/PeopleScoresTab'
import PeoplePayStubsTab, { type PayStubRow } from '../components/people/PeoplePayStubsTab'
import PeoplePayLedgerView from '../components/people/PeoplePayLedgerView'
import PayRunPaymentsView from '../components/people/PayRunPaymentsView'
import { PeopleUsersTab } from '../components/people/PeopleUsersTab'
import {
  KIND_LABELS,
  KINDS,
} from '../components/people/peopleUsersTabShared'
import { PeopleHoursTeams } from '../components/people/PeopleHoursTeams'
import { usePeopleHoursTeams } from '../hooks/usePeopleHoursTeams'
import { PeopleHoursDueSummaries } from '../components/people/PeopleHoursDueSummaries'
import { PeopleHoursSessions } from '../components/people/PeopleHoursSessions'
import { PeopleHoursWeekRange } from '../components/people/PeopleHoursWeekRange'
import { clampHoursRangeToFloor } from '../lib/people/assistantHoursWindow'
import { useAssistantHoursWindow } from '../hooks/useAssistantHoursWindow'
import { PeopleHoursGrid } from '../components/people/PeopleHoursGrid'
import { PeopleHoursGridJobHighlight, type HoursGridJobHighlightPick } from '../components/people/PeopleHoursGridJobHighlight'
import { PeopleHoursAlignModal } from '../components/people/PeopleHoursAlignModal'
import { buildAlignHoursQueue } from '../lib/people/alignHoursQueue'
import { PeopleHoursPendingBanner } from '../components/people/PeopleHoursPendingBanner'
import {
  getDaysInRange,
  HOURS_TAB_SECTION_CHEVRON,
  HOURS_TAB_SECTION_SHELL,
  HOURS_TAB_SECTION_TOGGLE_BTN,
  hoursTabSectionHeaderGap,
} from '../components/people/peopleHoursTabShared'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { buildPayStubHtml, openPayStubWindow } from '../lib/peopleDocuments/buildPayStubHtml'
import { PayStubViewModal } from '../components/pay/PayStubViewModal'
import { usePeopleAccess } from '../hooks/usePeopleAccess'
import { useCrewJobMap } from '../hooks/useCrewJobMap'
import { usePayConfig } from '../hooks/usePayConfig'
import { usePeopleHoursData, type PeopleHoursRealtimeCallbacks } from '../hooks/usePeopleHoursData'
import {
  usePeopleRoster,
  type Person,
  type UserRow,
  type PersonKind,
  type UsePeopleRosterDeps,
} from '../hooks/usePeopleRoster'
import { canBeIndividualContractor } from '../lib/people/individualContractor'
import { IndividualContractorTick } from '../components/people/IndividualContractorTick'
import { useUsersTabTags } from '../hooks/useUsersTabTags'
import { usePayStubsData } from '../hooks/usePayStubsData'
import { usePayrollPreviewPricing } from '../hooks/usePayrollPreviewPricing'
import { useDraftPayrollPendingApprovals } from '../hooks/useDraftPayrollPendingApprovals'
import { usePayrollCatchUp } from '../hooks/usePayrollCatchUp'
import { useBulkGeneratePayStubs } from '../hooks/useBulkGeneratePayStubs'
import type { PayReportRun } from '../lib/pay/bulkPayReports'
import { peopleMissingPayReports } from '../lib/pay/missingPayReports'
import type { PayWeekFromPage } from '../components/people/PayWeekStops'
import { BulkGeneratePayStubsConfirm } from '../components/pay/BulkGeneratePayStubsConfirm'
import { InviteAsUserModal } from '../components/people/InviteAsUserModal'
import { PAY_WINDOW_PHONE_CSS } from '../lib/pay/payWindowPhone'
import { PEOPLE_TYPED_BOX_PHONE_CSS } from '../lib/people/peopleTypedBoxPhone'
import { payrollForecastUnpaidRows } from '../lib/pay/payrollForecastRows'
import { RecordPayStubPaymentModal } from '../components/pay/RecordPayStubPaymentModal'
import { useRecordPayStubPayment } from '../hooks/useRecordPayStubPayment'
import { DraftPayrollModal } from '../components/pay/DraftPayrollModal'
import { PeopleHoursPayTools } from '../components/people/PeopleHoursPayTools'
import { foldHoursApproved, hoursApprovedLandsOnStops, type HoursApprovedNudge } from '../lib/people/payWeekLinks'
import { PayrollCatchUpModal } from '../components/pay/PayrollCatchUpModal'
import { HirePersonModal } from '../components/people/HirePersonModal'
import { DESK_EDITOR_Z } from '../components/personDesk/personDeskShared'
import { attachLogin } from '../lib/people/attachLogin'
import { runFreshDelete } from '../lib/people/freshPersonDelete'
import { PayrollForecastModal } from '../components/pay/PayrollForecastModal'
import { DraftPayrollPersonHoursBreakdownModal } from '../components/pay/DraftPayrollPersonHoursBreakdownModal'
import { summarizeStubDayBreakdown } from '../lib/officeJobRateSplit'
import { generatePayStubRecord, type GeneratePayStubResult } from '../lib/pay/generatePayStub'
import { fetchPayReportInputs } from '../lib/pay/payReportInputs'
import { findPersonUserDuplicates, mergePersonIntoUser } from '../lib/mergePersonUserDuplicates'
import { usePeopleMergeDuplicates } from '../hooks/usePeopleMergeDuplicates'
import PeopleMergeDuplicatesBanner from '../components/people/PeopleMergeDuplicatesBanner'
import { buildAddSessionPeople } from '../lib/people/buildAddSessionPeople'
import { useAuth } from '../hooks/useAuth'
import { isAssistantLike } from '../lib/subcontractorLikeRole'
import { useDocumentVisibility } from '../hooks/useDocumentVisibility'
import { useHoursGridFirstColWidthPx } from '../hooks/useHoursGridFirstColWidthPx'
import { useNarrowViewport640 } from '../hooks/useNarrowViewport640'
import { useToastContext } from '../contexts/ToastContext'
import { useRoleGate } from '../hooks/useRoleGate'
import { useLedgerPrefixMap } from '../contexts/LedgerDisplayPrefixContext'
import { useConfirmDialog } from '../contexts/ConfirmDialogContext'
import { HoursUnassignedModal } from '../components/HoursUnassignedModal'
import { MatchClockSessionsModal, fetchUnassignedClockSessionCount } from '../components/people/MatchClockSessionsModal'
import { PeopleHoursDayAuditModal } from '../components/PeopleHoursDayAuditModal'
import { PeopleHoursDashboardClockStrip } from '../components/people/PeopleHoursDashboardClockStrip'
import { buildHoursGridLiveByCell } from '../lib/people/hoursGridLiveByCell'
import { buildHoursGridRoster, EMPTY_HOURS_ROSTER_MESSAGE, payConfigRowsForRoster } from '../lib/people/hoursGridRoster'
import { EmptyState } from '../components/EmptyState'
import OfflineRetryPanel from '../components/OfflineRetryPanel'
import { jobHighlightEmptyWords } from '../lib/people/peopleEmptyWords'
import { hoursGridDayCost, recordedHoursLookup, sortPeopleByTotalDesc } from '../lib/people/hoursGridCost'
import { buildArchivedRoster, buildPayRosterIndex, fetchRosterPeople, NO_ARCHIVED_ROSTER, type ArchivedRoster, type PayRosterIndex } from '../lib/people/rosterPeople'
import { ClockSessionEditSplitModal } from '../components/ClockSessionEditSplitModal'
import { DashboardMyTimeDayEditorModal } from '../components/DashboardMyTimeDayEditorModal'
import { ReviewHoursModal } from '../components/ReviewHoursModal'
import PeopleAppActivityPanel from '../components/people/PeopleAppActivityPanel'
import TeamFeedbackDevSettingsBlock from '../components/team-feedback/TeamFeedbackDevSettingsBlock'
import { SalariedWorkdaysBulkModal } from '../components/people/SalariedWorkdaysBulkModal'
import { usePeopleHoursManualDraftEditor } from '../hooks/usePeopleHoursManualDraftEditor'
import { PeopleHoursManualDraftEditor } from '../components/people/PeopleHoursManualDraftEditor'
import { useTypedStamps } from '../hooks/useTypedStamps'
import { needsSecondLook, typedStampsVersion } from '../lib/clock/typedHours'
import {
  buildClosedPendingHoursSumsByCell,
  buildHoursGridNameJoin,
  buildPeopleHoursPendingByCellMap,
  pendingByCellKey,
  summarizePeopleHoursPendingByCell,
  type PeopleHoursPendingCellEntry,
} from '../lib/peopleHoursPendingByCell'
import { countClosedPendingSessions, describePendingOutsideVisibleWeek, pendingOutsideVisibleWeek, previousCompletePayWeek } from '../lib/payWeekAnchor'
import { describePendingElsewhereAlone } from '../lib/pendingElsewhereWords'
import { companyWeekRangeAt } from '../utils/companyWeek'
import { denverCalendarDayKey, formatWorkDateYmdWeekdayShortFriendly, localCalendarDayKey } from '../utils/dateUtils'
import { PeopleHoursPendingCellPopover } from '../components/people/PeopleHoursPendingCellPopover'
import { useSessionsBidDays } from '../hooks/useSessionsBidDay'
import { PeopleHoursBulkApprovePendingModal } from '../components/people/PeopleHoursBulkApprovePendingModal'
import { PeopleHoursApprovalsQueueModal } from '../components/people/PeopleHoursApprovalsQueueModal'
import { PeopleHoursPhoneView, type HoursPhoneViewKey } from '../components/people/PeopleHoursPhoneView'
import { PersonDeskPage } from '../components/personDesk/PersonDeskPage'
import { useOptionalPersonDesk } from '../contexts/PersonDeskContext'
import { canOpenPersonDesk } from '../lib/people/personDeskGates'
import { usePendingHoursApprovalsNudge } from '../hooks/usePendingHoursApprovalsNudge'
import type { ClockSessionRow } from '../types/clockSessions'
import { formatErrorMessage } from '../utils/errorHandling'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../lib/deadPress'

/** The People page is the one caller that needs the App Activity gate resolved. */
const PEOPLE_PAGE_ACCESS_OPTIONS = { activityViewer: true }

/** Pay History overlays: base layer; nested dialogs (e.g. Record payment from Draft Payroll) must be higher. */
const Z_PEOPLE_PAY_MODAL = 1100
const Z_PEOPLE_PAY_MODAL_NESTED = 1200
/** Above Draft Payroll when opening per-person hours / job breakdown. */
const Z_PEOPLE_DRAFT_PAYROLL_HOURS_BREAKDOWN = 1215

/** People → Hours tab: collapsible section keys + DOM ids for in-page navigation. */
type HoursTabSectionId =
  | 'week'
  | 'clockStrip'
  | 'sessions'
  | 'grid'
  | 'payTools'
  | 'dueSummaries'
  | 'teams'

/** Sections with chevron open/close state (`payTools` toolbar and `week` range are always visible). */
type HoursTabCollapsibleSectionId = Exclude<HoursTabSectionId, 'payTools' | 'week'>

const HOURS_TAB_SECTION_SCROLL_ID: Record<HoursTabSectionId, string> = {
  week: 'people-hours-week',
  clockStrip: 'people-hours-clock-strip',
  sessions: 'people-hours-sessions',
  grid: 'people-hours-grid',
  payTools: 'people-hours-pay-tools',
  dueSummaries: 'people-hours-due-summaries',
  teams: 'people-hours-teams',
}

const INITIAL_HOURS_TAB_SECTIONS_OPEN: Record<HoursTabCollapsibleSectionId, boolean> = {
  clockStrip: true,
  sessions: true,
  grid: true,
  dueSummaries: false,
  teams: false,
}

const HOURS_TAB_SECTIONS_STACK_GAP = '0.75rem'

const HOURS_TAB_SECTIONS_STACK: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: HOURS_TAB_SECTIONS_STACK_GAP,
}

/** `PeopleTab` (the 22 view keys) and their six groups live in `src/lib/people/peopleTabGroups.ts` (v2.2811). */

/** Users tab: email/phone on its own row below the name line at ≤640px. */
/** Max UUIDs in Realtime `user_id=in.(...)` for People Hours (avoid oversized filters). */
const PEOPLE_HOURS_CLOCK_REALTIME_MAX_USER_IDS = 150

export default function People() {
  const [searchParams, setSearchParams] = useSearchParams()
  /** Payroll tab view (v2.2168, dev-only): **Pay run** (the per-report table, key "reports") or **Balances** (the per-person ledger, key "ledger" — v2.3317 renamed the labels only; the key and the ?view=ledger&person=<name> deep-link are unchanged). */
  // v2.3577: a third view, Payments — one row per payment made; ?view=payments deep-links it.
  const [payrollView, setPayrollView] = useState<PayrollView>(() => payrollViewFromParam(searchParams.get('view')))
  /** The place beside the Payroll view's switch, where the open view draws its own header (punch list #470). */
  const [payrollHeaderSlot, setPayrollHeaderSlot] = useState<HTMLDivElement | null>(null)
  const { user: authUser, role: authRole, profileName: authProfileName, readOnly: authReadOnly } = useAuth()
  const isDocVisible = useDocumentVisibility()
  const { showToast } = useToastContext()
  const prefixMap = useLedgerPrefixMap()
  const confirmDialog = useConfirmDialog()
  const narrowViewport = useNarrowViewport640()
  // The new phone layout (`lib/phoneLayout/phoneTabRows.ts`): the rows of tabs are one scrolling line each and the top bar names the page.
  const newPhoneLayout = useNewPhoneLayout()
  const barNamesPage = usePhoneBarNamesPage()
  const { widthPx: hoursGridFirstColWidthPx, measurer: hoursGridFirstColMeasurer } = useHoursGridFirstColWidthPx()
  const hoursGridFirstColW = hoursGridFirstColWidthPx ?? 200
  const rosterDepsRef = useRef(null as unknown as UsePeopleRosterDeps)
  const {
    users,
    people,
    setPeople,
    archivedPeople,
    setArchivedPeople,
    creatorNames,
    formOpen,
    editing,
    kind,
    setKind,
    name,
    setName,
    email,
    setEmail,
    phone,
    setPhone,
    notes,
    setNotes,
    individualContractor,
    setIndividualContractor,
    saving,
    loadPeople,
    loadArchivedPeople,
    linkPersonToAccount,
    handleSave,
    openAdd,
    openEdit,
    closeForm,
  } = usePeopleRoster(authUser?.id, rosterDepsRef)
  const usersRef = useRef<UserRow[]>([])
  usersRef.current = users
  const peopleHoursClockRealtimeInFilter = useMemo(() => {
    const ids = [...new Set(users.map((u) => u.id).filter(Boolean))].sort()
    if (ids.length === 0 || ids.length > PEOPLE_HOURS_CLOCK_REALTIME_MAX_USER_IDS) return null
    return `user_id=in.(${ids.join(',')})`
  }, [users])
  const peopleRosterRef = useRef<Person[]>([])
  peopleRosterRef.current = people
  const offsetPersonNameOptions = useMemo(
    () =>
      [...new Set([...people.map((p) => p.name), ...users.map((u) => u.name)])]
        .filter((n): n is string => Boolean(n?.trim()))
        .sort((a, b) => a.localeCompare(b)),
    [people, users],
  )
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [archivingId, setArchivingId] = useState<string | null>(null)
  const [restoringId, setRestoringId] = useState<string | null>(null)
  /** The invite window (v2.9262): the roster row a dev pressed Invite as user on. */
  const [inviteFor, setInviteFor] = useState<Person | null>(null)
  /**
   * Add-to-roster follow-ons (v2.2762): attach a login and/or open the new person's desk. Since v2.6514 the add makes a
   * users row with no login, so the invite was a dead door (invite-user refuses a row that exists); v2.6789 attaches the
   * login on the row's own id right after the save, and opens the desk only once the form has closed — one window at a
   * time, and the invite confirm that used to sit under the drawer is gone.
   */
  const [rosterFormAttachLoginAfter, setRosterFormAttachLoginAfter] = useState(false)
  const [rosterFormOpenDeskAfter, setRosterFormOpenDeskAfter] = useState(true)
  const personDesk = useOptionalPersonDesk()
  async function handleRosterFormSubmit(e: React.FormEvent) {
    const wasEditing = Boolean(editing)
    const saved = await handleSave(e)
    if (!saved || wasEditing) return
    const wantAttach = rosterFormAttachLoginAfter && isDev && Boolean(saved.email?.trim()) && Boolean(saved.account_user_id)
    setRosterFormAttachLoginAfter(false)
    let attached = false
    if (wantAttach && saved.account_user_id && saved.email) {
      try {
        const r = await attachLogin(supabase, { userId: saved.account_user_id, email: saved.email, redirectTo: new URL('dashboard', window.location.href).href })
        showToast(`${saved.name} is on the roster. Sign-in email sent to ${r.email}.`, 'success')
        attached = true
        void loadPeople()
      } catch (err) {
        showToast(formatErrorMessage(err, 'The login was not attached.'), 'error')
      }
    }
    // A failed attach lands on the desk's Attach form so the one press left is in view.
    const toAttach = wantAttach && !attached
    if (personDesk?.canOpen && (rosterFormOpenDeskAfter || toAttach)) {
      personDesk.open({ userId: saved.account_user_id, personId: saved.id, displayName: saved.name, section: toAttach ? 'access' : null, flow: toAttach ? 'attach_login' : null })
    }
  }
  const [activeTab, setActiveTab] = useState<PeopleTab>('users')
  /** Per-group last-view memory (v2.2811): clicking a group tab lands on the view you used last there. Device-local. */
  const [tabGroupMemory, setTabGroupMemory] = useState<Partial<Record<PeopleTabGroupId, PeopleTab>>>(() => {
    try {
      return parseGroupMemory(window.localStorage.getItem(PEOPLE_TAB_GROUP_MEMORY_KEY))
    } catch {
      return {}
    }
  })
  useEffect(() => {
    setTabGroupMemory((m) => {
      const next = rememberTab(m, activeTab)
      if (next !== m) {
        try {
          window.localStorage.setItem(PEOPLE_TAB_GROUP_MEMORY_KEY, JSON.stringify(next))
        } catch {
          /* private mode / blocked storage: memory is per-session only */
        }
      }
      return next
    })
  }, [activeTab])

  // Pay/Hours tab state
  const [hoursTabLoading, setHoursTabLoading] = useState(false)
  /** True once the Hours tab load effect has entered its first loading cycle (past the 80ms delay). Used so deep-link scroll runs after content is stable, not during the pre-load gap that is followed by a loading spinner that unmounts the anchor. */
  const hoursTabFirstLoadCycleStartedRef = useRef(false)
  const hoursTableScrollRef = useRef<HTMLDivElement>(null)
  const hoursFocusClearTimeoutRef = useRef<number | null>(null)
  const { canAccessPay, canAccessVehicles, canAccessHours, canAccessLicenses, canAccessContracts, isDev, isAssistant, canSeePushStatus, canSeeDayBook, canPickDayBookPerson, canSeeWhosWhere, accessResolved, accessFailure, retryAccess, canSeeActivityTab, activityAccessResolved } = usePeopleAccess(authUser?.id, PEOPLE_PAGE_ACCESS_OPTIONS)
  /** The role is read and it answered: a read that failed is a failure, never *no role* (finding 582). */
  const roleRead = accessResolved && !accessFailure
  const canOpenHoursTab = canAccessPay || canAccessHours
  // Role gates that say something (v2.2882): a deep link to a Pay tab this role
  // can't open toasts once and lands on Users — no more tab strip over a blank page.
  const { bounce: roleGateBounce } = useRoleGate(authRole, authUser?.id)
  const usersTabTags = useUsersTabTags({
    isDev,
    activeTab,
    people,
    users,
    authUserId: authUser?.id,
    showToast,
  })
  const {
    payConfig,
    payConfigById,
    payConfigDraft,
    payConfigOfficeWageDraft,
    payConfigSaving,
    salaryTemplateByPersonName,
    loadPayConfig,
    loadPayConfigSalaryTemplateIndicators,
    upsertPayConfig,
    updatePayConfigHourlyWage,
    updatePayConfigOfficeHourlyWage,
  } = usePayConfig({
    canAccessPay,
    canAccessHours,
    setError,
    showToast,
    peopleRosterRef,
    usersRef,
  })
  /** Hire (v2.3701): the one form for a new person, opened from People → Users; on a Kind when an empty roster group or People → Subs opens it (punch list #184, sweep C). */
  const [hireOpen, setHireOpen] = useState<{ kind?: PersonKind } | null>(null)
  const openHire = useCallback((kind?: PersonKind) => setHireOpen({ kind }), [])
  const [salariedWorkdaysModalOpen, setSalariedWorkdaysModalOpen] = useState(false)

  useEffect(() => {
    if (activeTab !== 'hours') {
      setSalariedWorkdaysModalOpen(false)
    }
  }, [activeTab])
  const [reviewHoursModalOpen, setReviewHoursModalOpen] = useState(false)
  /** Who is archived (#29), by the row's id first, then its name: the Hours grid, Teams (v2.4862), Offsets (v2.4865), Contracts (v2.4867) and Review (v2.4910). */
  const [archivedRoster, setArchivedRoster] = useState<ArchivedRoster>(NO_ARCHIVED_ROSTER)
  /** People spine (v2.3698): the roster view's verdict per pay row — who is a person. Null until loaded (no verdict). */
  const [payRoster, setPayRoster] = useState<PayRosterIndex | null>(null)
  const [rejectedSectionOpen, setRejectedSectionOpen] = useState(false)
  const [hoursTabSectionsOpen, setHoursTabSectionsOpen] = useState<Record<HoursTabCollapsibleSectionId, boolean>>(
    () => ({ ...INITIAL_HOURS_TAB_SECTIONS_OPEN }),
  )

  const jumpToHoursTabSection = useCallback((id: HoursTabSectionId) => {
    if (id !== 'payTools' && id !== 'week') {
      setHoursTabSectionsOpen((prev) => ({ ...prev, [id]: true }))
    }
    const domId = HOURS_TAB_SECTION_SCROLL_ID[id]
    requestAnimationFrame(() => {
      document.getElementById(domId)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }, [])
  const [selectedJobHighlight, setSelectedJobHighlight] = useState<HoursGridJobHighlightPick | null>(null)
  const [editClockSession, setEditClockSession] = useState<ClockSessionRow | null>(null)
  const [hoursMyTimeEditor, setHoursMyTimeEditor] = useState<{
    subjectUserId: string
    subjectDisplayName: string
    dateStr: string
    /**
     * Set when opened from the Draft Payroll Hours breakdown: widens the editor's save fence to
     * the snapshotted pay period (saveableRangeOverride) and re-opens the breakdown for this
     * person on close/save.
     */
    payrollOrigin?: { personName: string; periodStart: string; periodEnd: string }
    /** Plain fence widening (e.g. Payroll ledger upcoming-week drilldown) with no reopen choreography. */
    saveableRange?: { start: string; end: string }
  } | null>(null)
  // Bumped after a My-Time save so the Payroll ledger's upcoming-payroll data refetches.
  const [ledgerUpcomingRefreshTick, setLedgerUpcomingRefreshTick] = useState(0)
  const [hoursDaysCorrect, setHoursDaysCorrect] = useState<Set<string>>(new Set())
  /** Live mirror of hoursDaysCorrect so usePeopleHoursData.saveHours can guard against locked days. */
  const hoursDaysCorrectRef = useRef(hoursDaysCorrect)
  hoursDaysCorrectRef.current = hoursDaysCorrect
  const [hoursDisplayOrder, setHoursDisplayOrder] = useState<Record<string, number>>({})
  const hoursTeams = usePeopleHoursTeams({ canAccessPay, setError, archived: archivedRoster, payConfig, getCostForPersonDate })
  const { loadTeams } = hoursTeams
  // The week the Hours tab opens on is the company's, as its day view is (finding 900): read once, so both ends agree.
  const [hoursOpeningWeek] = useState(() => companyWeekRangeAt(Date.now()))
  const [hoursDateStart, setHoursDateStart] = useState(hoursOpeningWeek.start)
  // Pay History tab state
  const {
    payStubs,
    payStubPaymentsByStubId,
    payStubDeductionsByStubId,
    payStubAdditionalByStubId,
    payStubLineMaps,
    loadPayStubs,
    deletePayStub,
    deletingPayStubId,
    payStubDeleteConfirm,
    setPayStubDeleteConfirm,
  } = usePayStubsData({ canAccessPay, setError })
  const recordPayment = useRecordPayStubPayment({ authUserId: authUser?.id, payStubLineMaps, loadPayStubs, setError })
  const { markingPayStubId, openPayStubMarkPaidModal } = recordPayment
  // Ledger Actions → View: in-app pay-stub viewer (full built HTML document + modal title).
  const [payStubViewModal, setPayStubViewModal] = useState<{ title: string; html: string; printOnOpen?: boolean } | null>(null)
  const [payStubPeriodStart, setPayStubPeriodStart] = useState(() => {
    const d = new Date()
    const day = d.getDay()
    const start = new Date(d)
    start.setDate(d.getDate() - day)
    return localCalendarDayKey(start)
  })
  const [payStubPeriodEnd, setPayStubPeriodEnd] = useState(() => {
    const d = new Date()
    const day = d.getDay()
    const start = new Date(d)
    start.setDate(d.getDate() - day + 6)
    return localCalendarDayKey(start)
  })
  const [generatingPayStubPerson, setGeneratingPayStubPerson] = useState<string | null>(null)
  const [draftPayrollModalOpen, setDraftPayrollModalOpen] = useState(false)
  /**
   * A phone on the Pay run opens on the pay week's four stops (punch list #524, way 2). The stops read what Draft
   * Payroll reads for the same period, so its counts and its prices load while they are on the screen too.
   */
  const payWeekStopsOn = narrowViewport && activeTab === 'pay_stubs' && canAccessPay && !(canSeePayrollViews(canAccessPay, authRole) && payrollView !== 'reports')
  /** The pay period whose hours are the ones now held, as `start:end`. The stops count nobody before it matches. */
  const [payWeekHoursReadFor, setPayWeekHoursReadFor] = useState<string | null>(null)
  // The stops open on the last full pay week, the one Draft payroll's press names.
  useEffect(() => {
    if (!payWeekStopsOn) return
    const week = previousCompletePayWeek()
    setPayStubPeriodStart(week.start)
    setPayStubPeriodEnd(week.end)
  }, [payWeekStopsOn])
  /** T5-03 (J7-9): approvals since the Hours → Draft Payroll chip last cleared. */
  const [hoursApprovedNudge, setHoursApprovedNudge] = useState<HoursApprovedNudge | null>(null)
  const noteHoursApproved = (approved: number | null) => setHoursApprovedNudge((prev) => foldHoursApproved(prev, approved))
  /** On a phone the green line lands on the pay week's stops and opens no window (punch list #524, way 2). */
  const hoursNudgeLandsOnStops = hoursApprovedLandsOnStops({ phone: narrowViewport, canAccessPay })
  const openDraftPayrollFromHours = () => {
    const week = hoursApprovedNudge?.week
    if (week) {
      setPayStubPeriodStart(week.start)
      setPayStubPeriodEnd(week.end)
    }
    setHoursApprovedNudge(null)
    setSearchParams((p) => {
      const next = new URLSearchParams(p)
      next.set('tab', 'pay_stubs')
      // The stops are the Pay run's: a link that named Balances or Payments would land beside them.
      if (hoursNudgeLandsOnStops) next.delete('view')
      return next
    })
    setActiveTab('pay_stubs')
    if (hoursNudgeLandsOnStops) setPayrollView('reports')
    else setDraftPayrollModalOpen(true)
  }
  const [forecastModalOpen, setForecastModalOpen] = useState(false)
  const [draftPayrollHoursBreakdownPerson, setDraftPayrollHoursBreakdownPerson] = useState<string | null>(null)
  const draftPayrollRealtimeSnapRef = useRef({
    draftOpen: false,
    activeTab: '' as string,
    canAccessPay: false,
    periodStart: '',
    periodEnd: '',
  })
  const { draftPayrollPendingApprovalCount, draftPayrollPendingApprovalLoading, draftPayrollPendingApprovalError, draftPayrollPendingByUserId, loadDraftPayrollPendingApprovals } =
    useDraftPayrollPendingApprovals({ draftOpen: draftPayrollModalOpen || payWeekStopsOn, canAccessPay, periodStart: payStubPeriodStart, periodEnd: payStubPeriodEnd })
  /** Punch list #217 (people-docs-1): the pending sessions by pay name, so Draft Payroll's bars can dot the rows they belong to. */
  const draftPayrollPendingByPerson = useMemo(() => {
    const out: Record<string, number> = {}
    for (const u of users) {
      const n = draftPayrollPendingByUserId[u.id]
      if (n && u.name) out[u.name.trim()] = (out[u.name.trim()] ?? 0) + n
    }
    return out
  }, [users, draftPayrollPendingByUserId])
  /** The clock-session realtime feed re-counts through this, so it always calls the newest loader. */
  const loadDraftPayrollPendingApprovalsRef = useRef(loadDraftPayrollPendingApprovals)
  loadDraftPayrollPendingApprovalsRef.current = loadDraftPayrollPendingApprovals
  const [hoursFocusRequest, setHoursFocusRequest] = useState<{ workDate: string; personName: string } | null>(null)
  const [hoursFlashWorkDate, setHoursFlashWorkDate] = useState<string | null>(null)
  const [hoursFlashPersonName, setHoursFlashPersonName] = useState<string | null>(null)
  const [hoursDateEnd, setHoursDateEnd] = useState(hoursOpeningWeek.end)
  /** Earliest Hours-tab date visible to this viewer, or null for no limit (non-assistants, or the unlimited setting). */
  const { floorYmd: hoursFloorYmd } = useAssistantHoursWindow(isAssistant)
  // Snap-back invariant: no code path may leave the range below the floor.
  useEffect(() => {
    if (!hoursFloorYmd) return
    const clamped = clampHoursRangeToFloor(hoursDateStart, hoursDateEnd, hoursFloorYmd)
    if (clamped.start !== hoursDateStart) setHoursDateStart(clamped.start)
    if (clamped.end !== hoursDateEnd) setHoursDateEnd(clamped.end)
  }, [hoursFloorYmd, hoursDateStart, hoursDateEnd])
  const setHoursDateStartClamped = useCallback(
    (value: string) => setHoursDateStart(hoursFloorYmd && value < hoursFloorYmd ? hoursFloorYmd : value),
    [hoursFloorYmd]
  )
  const setHoursDateEndClamped = useCallback(
    (value: string) => setHoursDateEnd(hoursFloorYmd && value < hoursFloorYmd ? hoursFloorYmd : value),
    [hoursFloorYmd]
  )
  /** Stable fan-out behaviors for the hours/clock Realtime subscription; assigned below once the refresh refs exist. */
  const realtimeCallbacksRef = useRef<PeopleHoursRealtimeCallbacks>({
    onPeopleHoursChange: () => {},
    onClockSessionsChange: () => {},
  })
  const {
    peopleHours,
    pendingClockSessions,
    approvedClockSessions,
    rejectedClockSessions,
    activeClockSessions,
    pendingApprovalClockSessions,
    hoursClockSessionsSearch,
    setHoursClockSessionsSearch,
    loadPeopleHours,
    loadPendingClockSessions,
    loadApprovedClockSessions,
    loadRejectedClockSessions,
    loadAllClockSessions,
    saveHours,
  } = usePeopleHoursData({
    canAccessHours,
    canAccessPay,
    peopleRosterRef,
    authUser,
    hoursDaysCorrectRef,
    setError,
    showToast,
    activeTab,
    hoursDateStart,
    hoursDateEnd,
    isDocVisible,
    peopleHoursClockRealtimeInFilter,
    realtimeCallbacksRef,
  })
  const { hoursManualDraftEditor, setHoursManualDraftEditor, openManualHoursDraftFromBlur } = usePeopleHoursManualDraftEditor({
    users,
    pendingClockSessions,
    approvedClockSessions,
    prefixMap,
    saveHours,
    showToast,
    setHoursMyTimeEditor,
  })
  const { mergeDuplicates, mergingPersonName, handleMergeDuplicate, dropMergeDuplicate } = usePeopleMergeDuplicates({
    enabled: activeTab === 'hours' && canAccessPay,
    people,
    users,
    payConfig,
    setError,
    loadPayConfig,
    afterMerge: () => {
      if (activeTab === 'hours') {
        loadPeopleHours(hoursDateStart, hoursDateEnd)
      }
    },
  })
  const {
    crewJobsByDatePerson,
    loadCrewJobsForHoursRange,
    mergeCrewJobsForDateRange,
    loadCrewJobsRef,
    draftPayrollCrewMergeFetchIdRef,
  } = useCrewJobMap(hoursDateStart, hoursDateEnd)
  /** People → Hours: anchor + entry for the inline pending sessions popover. */
  const [pendingCellPopover, setPendingCellPopover] = useState<{
    anchorEl: HTMLElement
    entry: PeopleHoursPendingCellEntry
  } | null>(null)
  const [bulkApprovePendingOpen, setBulkApprovePendingOpen] = useState(false)
  /** All-weeks approvals queue (the Needs You card's door; also the Hours header button + banner "All weeks"). */
  const [approvalsQueueOpen, setApprovalsQueueOpen] = useState(false)
  /** `&typed=1` beside `approvals=1` (the Needs You *Look at them* action): the queue opens on its Typed by hand filter. */
  const [approvalsQueueTypedOnly, setApprovalsQueueTypedOnly] = useState(false)
  /** `&typist=<user id>` beside `typed=1` (the *Hours added in bulk* door, v2.4281): the queue narrows to what that person typed. */
  const [approvalsQueueTypist, setApprovalsQueueTypist] = useState<{ id: string; name: string | null } | null>(null)
  const [approvalsQueueReloadKey, setApprovalsQueueReloadKey] = useState(0)
  /** Hours on a phone (v2.3889, punch list #30 PR 5d): Who's in · Approvals · Week & sessions; the tab as it was is the third view. */
  const [hoursPhoneView, setHoursPhoneView] = useState<HoursPhoneViewKey>('in')
  const hoursPhone = narrowViewport && canAccessHours
  const hoursPhoneRest = !hoursPhone || hoursPhoneView === 'sessions'
  /** People → Hours "Align hours" modal: week sessions with no job/bid, one pass to link them. */
  const [alignHoursOpen, setAlignHoursOpen] = useState(false)
  const alignHoursSessions = useMemo(
    () => [...pendingApprovalClockSessions, ...approvedClockSessions],
    [pendingApprovalClockSessions, approvedClockSessions],
  )
  // The bids of each day on People → Hours (punch list #488): one read for the Sessions list, the Pending window and
  // the week grid's strips together, over the week's sessions of every status but rejected, since a person's whole
  // day says which bid fell in which session.
  const hoursBidDaySessions = useMemo(() => [...pendingClockSessions, ...approvedClockSessions], [pendingClockSessions, approvedClockSessions])
  const { ofSession: hoursBidDayOf, ofDay: hoursBidDayStripOf } = useSessionsBidDays(hoursBidDaySessions, prefixMap)
  const alignHoursQueueCount = useMemo(
    () => buildAlignHoursQueue(alignHoursSessions).totalSessions,
    [alignHoursSessions],
  )
  const [editingUserNote, setEditingUserNote] = useState<{ id: string; name: string; notes: string; phone: string } | null>(null)
  const [cardFor, setCardFor] = useState<{ userId: string; name: string } | null>(null)
  const [teamCardsOpen, setTeamCardsOpen] = useState(false)
  const [teamCardsKey, setTeamCardsKey] = useState(0)
  const [userNoteSaving, setUserNoteSaving] = useState(false)
  const [authUserRole, setAuthUserRole] = useState<string | null>(null)
  // Page-owned dependencies the roster loaders/handlers reach into. Assigned
  // here (after the values they reference are declared) and read lazily by
  // usePeopleRoster via the ref, so the hook can be called at the top of the
  // component while still observing the latest values when a handler runs.
  rosterDepsRef.current = {
    setLoading,
    setError,
    setAuthUserRole,
    isDev,
    authUserRole,
  }
  // Overhead reads pay-gated data (clock_sessions RLS + people_pay_config
  // wages both require pay_approved_masters membership for masters), so a
  // non-approved master would only ever see a silently-zero tab — gate on
  // pay approval like the Payroll tab does.
  const canAccessOverheadTab =
    authRole === 'dev' || (authRole === 'master_technician' && canAccessPay)
  const canDeletePeopleContracts = canDeleteFromContractLibrary(authRole)
  // Punch list #188 row 78 (v2.6765): the controller deletes a pay report behind the period's last day, typed.
  const [payStubDeleteTyped, setPayStubDeleteTyped] = useState('')
  // Punch list #188 PR 4 (v2.6757): the doors the owner and the controller now hold, one gate each in peopleDoorGates.ts.
  const canSeeReview = canSeeReviewTab(isDev, authRole)
  const canSeeScoreboard = canSeeScoreboardTab(isDev, canAccessPay, authRole)
  const canSeePayrollLedgerViews = canSeePayrollViews(canAccessPay, authRole)
  const canSeeActivity = canSeeActivityTab || canManageActivityGrants(isDev, authRole)

  // Hours tab state (unassigned hours modal)
  const [hoursUnassignedModal, setHoursUnassignedModal] = useState<{ personName: string } | null>(null)
  const [matchSessionsOpen, setMatchSessionsOpen] = useState(false)
  const [unassignedSessionCount, setUnassignedSessionCount] = useState<number | null>(null)
  /** Company-wide pending count (all weeks) for the Hours header's Approvals badge — the RPC re-gates by role. */
  const { approvals: pendingApprovalsAllWeeks, refresh: refreshPendingApprovalsCount } = usePendingHoursApprovalsNudge(
    activeTab === 'hours' && canOpenHoursTab,
  )
  const [hoursDayAuditModal, setHoursDayAuditModal] = useState<{ personName: string; workDate: string } | null>(null)

  // Offset form state — only the Record-payment "the extra as an advance" entry point lives here.
  // The Offsets tab UI (list, search, apply-to-stub, add/edit) is in PeopleOffsetsTab.

  // Drilldown modal awareness: while a drilldown modal is open we defer
  // any data-driven refresh so the user's current investigation isn't
  // wiped out (the React table would re-sort and the open modal's body
  // would re-derive on the new rows mid-read). When the modal closes
  // we drain any pending refresh by bumping `teamSummaryDrainTick`.
  const teamSummaryModalOpenRef = useRef(false)
  const teamSummaryRefreshPendingRef = useRef(false)
  const [teamSummaryDrainTick, setTeamSummaryDrainTick] = useState(0)
  // Review → Hours-breakdown → click day-header bridge. The TeamSummaryInline
  // component calls `onOpenDayEditor(personName, workDate)`; we mount
  // DashboardMyTimeDayEditorModal via the shared `hoursMyTimeEditor` state.
  // After save we refresh the Team Summary AND re-open the Hours drilldown
  // for that person so updated numbers show immediately:
  //   1. `reviewHoursDayEditorPersonRef` remembers which person triggered the
  //      editor; set on open, read in onSaved, cleared on close.
  //   2. On save we bust `teamSummaryDataCacheRef`, flip `teamSummaryModalOpenRef`
  //      off (so the deferred-refresh guard doesn't skip), bump
  //      `teamSummaryDrainTick`, and stash personName in
  //      `reviewHoursReopenAfterLoadRef`.
  //   3. After the new rows render we call `teamSummaryInlineRef.openDrilldown`
  //      directly — no postMessage round-trip the iframe needed.
  const teamSummaryInlineRef = useRef<TeamSummaryInlineHandle | null>(null)
  const reviewHoursDayEditorPersonRef = useRef<string | null>(null)
  const reviewHoursReopenAfterLoadRef = useRef<string | null>(null)
  // v2.542 — cache the rows the inline iframe just rendered so the popup
  // ("Open in new window") doesn't re-issue `loadTeamSummaryData()` against
  // Supabase for the exact same period. The auto-refresh effect clears this
  // when any dep changes; `loadTeamSummaryData().then(...)` re-populates it
  // with the cache key snapshotted at fetch time.
  const teamSummaryDataCacheRef = useRef<{
    rows: TeamSummaryRow[]
    cacheKey: string
  } | null>(null)
  const loadPeopleHoursRef = useRef<() => void>()
  loadPeopleHoursRef.current = () => {
    if (
      activeTab === 'hours' &&
      (canAccessHours || canAccessPay)
    ) {
      loadPeopleHours(hoursDateStart, hoursDateEnd)
    }
  }

  /** Badge for the Currently-clocked-in header's "Match sessions" button. */
  const refreshUnassignedSessionCount = useCallback(() => {
    void fetchUnassignedClockSessionCount().then(setUnassignedSessionCount)
  }, [])
  useEffect(() => {
    if (activeTab !== 'hours' || !canAccessHours) return
    refreshUnassignedSessionCount()
  }, [activeTab, canAccessHours, refreshUnassignedSessionCount])

  useEffect(() => {
    const tab = searchParams.get('tab')
    if (tab === 'team_costs') {
      setSearchParams((p) => {
        const next = new URLSearchParams(p)
        next.set('tab', 'hours')
        return next
      }, { replace: true })
      setActiveTab('hours')
    } else if (tab === 'pay') {
      setSearchParams((p) => {
        const next = new URLSearchParams(p)
        next.set('tab', 'hours')
        return next
      }, { replace: true })
      setActiveTab('hours')
    } else if (tab === 'teams') {
      // Legacy: the Teams tab was removed (v2.1292) and the Team leads list with it
      // (v2.5088). Old links land on Users.
      setSearchParams((p) => {
        const next = new URLSearchParams(p)
        next.set('tab', 'users')
        return next
      }, { replace: true })
      setActiveTab('users')
    } else if (isPeopleTab(tab)) {
      // 'scoreboard' has no URL gate deliberately — isDev resolves async and a
      // gate here bounces dev cold deep links to Users (the activity-tab race).
      // The render site is isDev-gated, matching Review's long-standing pattern.
      if (tab === 'overhead' && !canAccessOverheadTab) {
        setSearchParams((p) => {
          const next = new URLSearchParams(p)
          next.set('tab', 'users')
          return next
        }, { replace: true })
        setActiveTab('users')
        return
      }
      if (tab === 'activity' && roleRead && activityAccessResolved && !canSeeActivityTab) {
        setSearchParams((p) => {
          const next = new URLSearchParams(p)
          next.set('tab', 'users')
          return next
        }, { replace: true })
        setActiveTab('users')
        return
      }
      // Pay-group gates (v2.2882, C25 J7-5): Payroll / Employment / Offsets need
      // `canAccessPay`, Hours needs hours-or-pay. Every flag starts false while
      // usePeopleAccess loads, so gate only once `accessResolved` — before that the
      // tab is set and the (already flag-gated) render site simply waits. A role
      // that never gets the flag used to see the tab strip and then nothing.
      const payGated = tab === 'employment' || tab === 'pay_stubs' || tab === 'offsets'
      if (roleRead && ((payGated && !canAccessPay) || (tab === 'hours' && !canOpenHoursTab))) {
        const { toTab } = roleGateBounce(tab === 'hours' ? 'hours' : 'payroll', `/people?tab=${tab}`)
        const target = (toTab ?? 'users') as PeopleTab
        setSearchParams((p) => {
          const next = new URLSearchParams(p)
          next.set('tab', target)
          return next
        }, { replace: true })
        setActiveTab(target)
        return
      }
      // Writeups waits for `accessResolved` the same way (v2.6419): gated on the flag alone, a
      // dev's cold `/people?tab=writeups` bounced to Users before the role had been read.
      if (roleRead && tab === 'writeups' && !canAccessContracts) {
        setSearchParams((p) => {
          const next = new URLSearchParams(p)
          next.set('tab', 'users')
          return next
        }, { replace: true })
        setActiveTab('users')
        return
      }
      // HR is a dev's alone, and its render site is gated. A link to it opened by anyone else drew Paperwork with no
      // section chosen and an empty page (punch list #315). Once the role is read it lands on the group's first
      // section that person may open, and the file's person and theme leave the address with it.
      if (roleRead && tab === 'hr' && !isDev) {
        const target = fallbackViewFor('hr', { contracts: canAccessContracts, licenses: canAccessLicenses, writeups: canAccessContracts })
        setSearchParams((p) => {
          const next = new URLSearchParams(p)
          next.set('tab', target)
          return dropHrPersonParams(next)
        }, { replace: true })
        setActiveTab(target)
        return
      }
      setActiveTab(tab)
    } else if (!tab) {
      setSearchParams((p) => {
        const next = new URLSearchParams(p)
        next.set('tab', 'users')
        return next
      }, { replace: true })
    }
  }, [searchParams, activityAccessResolved, canSeeActivityTab, canAccessContracts, canAccessLicenses, canAccessOverheadTab, canAccessPay, canOpenHoursTab, roleRead, isDev, roleGateBounce, setSearchParams])

  useEffect(() => {
    if (searchParams.get('tab') !== 'contracts') return
    if (searchParams.get('contracts_sub') !== 'writeups') return
    setSearchParams((p) => {
      const next = new URLSearchParams(p)
      next.set('tab', 'writeups')
      next.delete('contracts_sub')
      return next
    }, { replace: true })
  }, [searchParams, setSearchParams])

  // `?tab=hours&approvals=1` (the Dashboard Needs You "Open approvals" action) opens the
  // all-weeks queue on arrival and strips the flag so a reload doesn't reopen it.
  useEffect(() => {
    if (searchParams.get('approvals') !== '1') return
    if (!(canAccessHours || canAccessPay)) return
    setActiveTab('hours')
    setApprovalsQueueTypedOnly(searchParams.get('typed') === '1')
    const typistId = searchParams.get('typist')
    setApprovalsQueueTypist(typistId ? { id: typistId, name: searchParams.get('typistName') || null } : null)
    setApprovalsQueueOpen(true)
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.set('tab', 'hours')
      next.delete('approvals')
      next.delete('typed')
      next.delete('typist')
      next.delete('typistName')
      return next
    }, { replace: true })
  }, [searchParams, canAccessHours, canAccessPay, setSearchParams])

  // `?tab=hours&match=1` (the Overhead Man hours card's "Match hours to a job" door) opens
  // Match sessions on arrival and strips the flag so a reload doesn't reopen it.
  useEffect(() => {
    if (searchParams.get('match') !== '1') return
    if (!canAccessHours) return
    setActiveTab('hours')
    setMatchSessionsOpen(true)
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.set('tab', 'hours')
      next.delete('match')
      return next
    }, { replace: true })
  }, [searchParams, canAccessHours, setSearchParams])

  useEffect(() => {
    const section = searchParams.get('section')
    if (section !== 'rejected' || !canAccessHours) return
    const tab = searchParams.get('tab')
    if (tab !== 'hours') {
      setSearchParams((p) => {
        const next = new URLSearchParams(p)
        next.set('tab', 'hours')
        return next
      }, { replace: true })
    }
  }, [searchParams, canAccessHours, setSearchParams])

  useLayoutEffect(() => {
    const section = searchParams.get('section')
    if (section !== 'rejected' || activeTab !== 'hours' || !canAccessHours) return
    if (hoursTabLoading) return
    if (!hoursTabFirstLoadCycleStartedRef.current) return
    setHoursTabSectionsOpen((prev) => ({ ...prev, sessions: true }))
    setRejectedSectionOpen(true)
    const el = document.getElementById('people-hours-rejected')
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.delete('section')
      return next
    }, { replace: true })
  }, [searchParams, activeTab, canAccessHours, hoursTabLoading, setSearchParams])

  useEffect(() => {
    if (activeTab === 'hours') return
    if (hoursFocusClearTimeoutRef.current !== null) {
      window.clearTimeout(hoursFocusClearTimeoutRef.current)
      hoursFocusClearTimeoutRef.current = null
    }
    setHoursFocusRequest(null)
    setHoursFlashWorkDate(null)
    setHoursFlashPersonName(null)
  }, [activeTab])

  useLayoutEffect(() => {
    if (activeTab !== 'hours' || !canAccessHours || hoursTabLoading || !hoursFocusRequest) return
    const wd = hoursFocusRequest.workDate
    if (!getDaysInRange(hoursDateStart, hoursDateEnd).includes(wd)) return

    setHoursFlashWorkDate(wd)
    setHoursFlashPersonName(hoursFocusRequest.personName)

    const pn = hoursFocusRequest.personName
    const scroll = () => {
      const el = document.getElementById(`people-hours-col-${wd}`)
      const wrap = hoursTableScrollRef.current
      if (el && wrap) {
        const center =
          el.offsetLeft - wrap.clientWidth / 2 + el.offsetWidth / 2
        wrap.scrollTo({ left: Math.max(0, center), behavior: 'smooth' })
      }
      el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
      const row = document.querySelector(`[data-hours-person="${CSS.escape(pn)}"]`)
      row?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' })
    }
    requestAnimationFrame(() => {
      requestAnimationFrame(scroll)
    })

    if (hoursFocusClearTimeoutRef.current !== null) {
      window.clearTimeout(hoursFocusClearTimeoutRef.current)
    }
    hoursFocusClearTimeoutRef.current = window.setTimeout(() => {
      setHoursFlashWorkDate(null)
      setHoursFlashPersonName(null)
      setHoursFocusRequest(null)
      hoursFocusClearTimeoutRef.current = null
    }, 2500)

    return () => {
      if (hoursFocusClearTimeoutRef.current !== null) {
        window.clearTimeout(hoursFocusClearTimeoutRef.current)
        hoursFocusClearTimeoutRef.current = null
      }
    }
  }, [activeTab, canAccessHours, hoursTabLoading, hoursFocusRequest, hoursDateStart, hoursDateEnd])

  const canEditCrewJobs = canAccessPay || (isAssistantLike(authUserRole) && canAccessHours)

  const openHoursMyTimeFromSession = useCallback((s: ClockSessionRow) => {
    if (!s.user_id?.trim()) return
    setHoursMyTimeEditor({
      subjectUserId: s.user_id,
      subjectDisplayName: s.users?.name?.trim() ?? 'Unknown',
      dateStr: s.work_date,
    })
  }, [])

  const openHoursMyTimeForGridCell = useCallback((personName: string, workDate: string) => {
    const u = users.find((x) => (x.name ?? '').trim() === personName.trim())
    if (!u?.id) return
    setHoursMyTimeEditor({
      subjectUserId: u.id,
      subjectDisplayName: u.name?.trim() ?? personName,
      dateStr: workDate,
    })
  }, [users])

  const hoursAllowNcnsFromMyTime =
    isDev || authUserRole === 'master_technician' || isAssistantLike(authUserRole)

  async function archivePerson(id: string) {
    if (
      !(await confirmDialog({
        message: 'Archive this person? They will be hidden from the roster but can be restored.',
        confirmLabel: 'Archive',
      }))
    )
      return
    setArchivingId(id)
    setError(null)
    const { error: err } = await supabase.from('people').update({ archived_at: new Date().toISOString() }).eq('id', id)
    if (err) setError(err.message)
    else setPeople((prev) => prev.filter((p) => p.id !== id))
    setArchivingId(null)
    await loadArchivedPeople()
  }

  async function restorePerson(id: string) {
    setRestoringId(id)
    setError(null)
    const { error: err } = await supabase.from('people').update({ archived_at: null }).eq('id', id)
    if (err) setError(err.message)
    else {
      setArchivedPeople((prev) => prev.filter((p) => p.id !== id))
      await loadPeople()
    }
    setRestoringId(null)
  }

  function isAlreadyUser(email: string | null): boolean {
    if (!email?.trim()) return false
    const e = email.trim().toLowerCase()
    return users.some((u) => u.email && u.email.toLowerCase() === e)
  }

  /**
   * After the invite window sent an invite for a roster row: read the roster again, and fold a duplicate the
   * invite left (a roster row and an account under one address) into the account.
   */
  async function afterInvite(sentEmail: string) {
    setError(null)
    await loadPeople()
    const { data: usersData } = await supabase
      .from('users')
      .select('id, email, name')
      .is('archived_at', null)
      .in('role', ['assistant', 'controller' as 'assistant', 'master_technician', 'subcontractor', 'helpers', 'estimator', 'primary', 'superintendent'])
    const usersAfterInvite = (usersData ?? []) as Array<{ id: string; email: string | null; name: string }>
    const dups = findPersonUserDuplicates(people, usersAfterInvite, payConfig)
    const invitedDup = dups.find((d) => d.email.toLowerCase() === sentEmail.trim().toLowerCase())
    if (invitedDup) {
      const userId = usersAfterInvite.find((u) => u.email?.toLowerCase() === invitedDup.email?.toLowerCase())?.id
      try {
        await mergePersonIntoUser(
          invitedDup.personName,
          invitedDup.userDisplayName,
          payConfig,
          userId,
          people.map((p) => ({ id: p.id, name: p.name, email: p.email })),
        )
        await loadPayConfig()
        dropMergeDuplicate(invitedDup.personName)
      } catch (mergeErr) {
        setError(formatErrorMessage(mergeErr, 'Merge failed'))
      }
    }
  }

  /**
   * v2.6789: a row made by mistake. The dry run first, then the typed confirm and the delete, or the holds named with
   * Archive offered instead (the desk, where Archive… is). The same people who may archive.
   */
  const canDeleteFreshPerson = isDev || authUserRole === 'controller' || (authUserRole === 'master_technician' && canAccessPay)
  async function deleteFreshRow(row: { userId: string; name: string }) {
    try {
      const outcome = await runFreshDelete({
        client: supabase,
        userId: row.userId,
        name: row.name,
        confirm: (opts) => confirmDialog(opts),
        archiveInstead: () => personDesk?.open({ userId: row.userId, displayName: row.name, section: 'access' }),
      })
      if (outcome === 'deleted') {
        showToast(`${row.name} deleted. The roster row went with them.`, 'success')
        void loadPeople()
        void loadPayConfig()
      }
    } catch (err) {
      showToast(formatErrorMessage(err, 'The person was not deleted.'), 'error')
    }
  }

  // v2.3702: the Users tab's Pay lens edits the pay-config map, which only the Hours / Payroll / Review
  // tabs used to load — load it (and the salaried-template indicator) while the Users tab is up.
  // Found live: without this the lens showed every wage blank.
  useEffect(() => {
    if (activeTab !== 'users' || !canAccessPay) return
    void loadPayConfig()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loadPayConfig is a stable page-level loader
  }, [activeTab, canAccessPay])
  useEffect(() => {
    if (activeTab !== 'users' || !canAccessPay) return
    void loadPayConfigSalaryTemplateIndicators()
  }, [activeTab, canAccessPay, payConfig, users, loadPayConfigSalaryTemplateIndicators])

  /** v2.3702 Account lens: training mode — the desk's own write, the same guard (`users_guard_privileged_columns`). */
  async function setTrainingMode(userId: string, on: boolean) {
    const { data, error: e } = await supabase.from('users').update({ read_only: on }).eq('id', userId).select('id, read_only')
    if (e) showToast(e.message, 'error')
    else if (!data?.[0]) showToast('That change did not apply — you may not have permission to change this account.', 'error')
    else {
      showToast(on ? 'Training mode on — every write is blocked for them' : 'Training mode off', 'success')
      void loadPeople()
    }
  }

  /**
   * People spine (v2.3698): one read of the roster view answers two questions. The pay lists take
   * its verdict (a sample, a twin or an archived person with a pay-config row is not on them), and
   * since v2.4671 (#29) the archived folds and filters take who is archived from it (`buildArchivedRoster`):
   * Offsets, Contracts, Review, the Teams filter, the Hours grid.
   */
  async function loadRosterPeople() {
    if (!canAccessPay && !canAccessHours && !canAccessContracts) return
    try {
      const rows = await fetchRosterPeople(supabase)
      setPayRoster(buildPayRosterIndex(rows))
      setArchivedRoster(buildArchivedRoster(rows))
    } catch {
      // No verdict: every pay row stays (the pre-v2.3698 list), never a blank grid, and nothing folds as archived.
    }
  }

  async function loadHoursDaysCorrect(start: string, end: string) {
    if (!canAccessHours && !canAccessPay) return
    const { data, error } = await (supabase as any)
      .from('hours_days_correct')
      .select('work_date')
      .gte('work_date', start)
      .lte('work_date', end)
    if (error) {
      setError(error.message)
      return
    }
    setHoursDaysCorrect((prev) => {
      const next = new Set(prev)
      for (const d of getDaysInRange(start, end)) next.delete(d)
      for (const r of (data ?? []) as { work_date: string }[]) next.add(r.work_date)
      return next
    })
  }

  async function toggleHoursDayCorrect(workDate: string) {
    if (!canAccessHours && !canAccessPay) return
    const isCorrect = hoursDaysCorrect.has(workDate)
    if (isCorrect) {
      const { error } = await (supabase as any).from('hours_days_correct').delete().eq('work_date', workDate)
      if (error) setError(error.message)
      else setHoursDaysCorrect((prev) => { const next = new Set(prev); next.delete(workDate); return next })
    } else {
      const { error } = await (supabase as any).from('hours_days_correct').insert({ work_date: workDate, marked_by: authUser?.id ?? null })
      if (error) setError(error.message)
      else setHoursDaysCorrect((prev) => { const next = new Set(prev); next.add(workDate); return next })
    }
  }

  async function generatePayStub(
    personNameArg: string,
    options?: { periodStart?: string; periodEnd?: string; quiet?: boolean },
  ): Promise<PayReportRun> {
    const personName = personNameArg.trim()
    if (!authUser?.id) return { ok: false, why: 'No one is signed in. Sign in again, then generate.' }
    if (!personName) return { ok: false, why: 'This row has no name to make a report for.' }
    // Catch-up rows (v2.2034) generate for their own week; default unchanged.
    const start = options?.periodStart ?? payStubPeriodStart
    const end = options?.periodEnd ?? payStubPeriodEnd
    const cfg = payConfig[personName]
    // The money and the two inserts live in the kernel (v2.3700) so the Person desk's Leave flow
    // can generate the final report too. Nothing opens afterwards (v2.4216): the row turns into
    // View / Record payment and a toast says the report is there.
    const matches = users.filter((u) => (u.name ?? '').trim() === personName)
    let generated: GeneratePayStubResult
    try {
      generated = await generatePayStubRecord(supabase, {
        personName,
        periodStart: start,
        periodEnd: end,
        payConfig: cfg,
        userId: matches.length === 1 ? matches[0]!.id : null,
        createdBy: authUser.id,
      })
    } catch (e) {
      const why = formatErrorMessage(e, 'Failed to create pay report')
      // Generate N reports (quiet) lists each person with the reason, so one error line never holds only the last one.
      if (!options?.quiet) setError(why)
      return { ok: false, why }
    }
    for (const w of generated.warnings) showToast(w, 'info')
    await loadPayStubs()
    if (!options?.quiet) showToast(`Pay report drafted for ${personName} — View opens it, Record payment marks it paid.`, 'success')
    return { ok: true }
  }

  /** Assemble the full pay-stub HTML document for a saved stub (shared by the window-view and modal-view paths). */
  async function buildPayStubViewHtml(stub: PayStubRow): Promise<string> {
    const start = stub.period_start
    const end = stub.period_end
    const cfg = payConfig[stub.person_name]
    const isSalary = cfg?.is_salary ?? false
    const { data: daysData } = await supabase.from('pay_stub_days').select('work_date, hours_at_time, office_hours, office_rate, job_hours, job_rate').eq('pay_stub_id', stub.id).order('work_date')
    let dayRows: Array<{ work_date: string; hours: number }>
    if (daysData && daysData.length > 0) {
      dayRows = (daysData as { work_date: string; hours_at_time: number }[]).map((r) => ({ work_date: r.work_date, hours: r.hours_at_time }))
    } else {
      const { data: hoursData } = await supabase.from('people_hours').select('work_date, hours').eq('person_name', stub.person_name).gte('work_date', start).lte('work_date', end)
      const hoursRows = ((hoursData ?? []) as { work_date: string; hours: number }[]).map((r) => ({ work_date: r.work_date, hours: r.hours }))
      const daysInRange = getDaysInRange(start, end)
      dayRows = daysInRange.map((d) => {
        const hrs = isSalary ? (() => { const day = new Date(d + 'T12:00:00').getDay(); return day >= 1 && day <= 5 ? 8 : 0 })() : (hoursRows.find((r) => r.work_date === d)?.hours ?? 0)
        return { work_date: d, hours: hrs }
      })
    }
    const rateSplit = summarizeStubDayBreakdown((daysData ?? []) as Parameters<typeof summarizeStubDayBreakdown>[0]) ?? undefined
    const wage = cfg?.hourly_wage ?? 0
    const inputs = await fetchPayReportInputs(supabase, { personName: stub.person_name, periodStart: start, periodEnd: end, dayRows, payStubId: stub.id, users, people, includePayments: true })
    const html = buildPayStubHtml({
      personName: stub.person_name,
      periodStart: start,
      periodEnd: end,
      hourlyWage: wage,
      hoursRows: dayRows.map((r) => ({ date: r.work_date, hours: r.hours })),
      hoursTotal: stub.hours_total,
      grossPay: stub.gross_pay,
      ...inputs,
      rateSplit,
    })
    return html
  }

  async function viewPayStub(stub: PayStubRow) {
    const html = await buildPayStubViewHtml(stub)
    // The same refusal as Print's below: a tab a phone will not open becomes the app's own window.
    if (narrowViewport || !openPayStubWindow(html, false)) showPayStubInModal(stub, html, false)
  }

  /** Ledger Actions → View: same document as viewPayStub, shown in an in-app modal with a Print button. */
  async function viewPayStubInModal(stub: PayStubRow) {
    showPayStubInModal(stub, await buildPayStubViewHtml(stub), false)
  }

  function showPayStubInModal(stub: PayStubRow, html: string, printOnOpen: boolean) {
    setPayStubViewModal({
      title: `Pay report — ${stub.person_name} (${stub.period_start} – ${stub.period_end})`,
      html,
      printOnOpen,
    })
  }

  /** Ledger Actions → Print: the same document as viewPayStub, sent to the print dialog (one builder since v2.3874). */
  async function printPayStub(stub: PayStubRow) {
    const html = await buildPayStubViewHtml(stub)
    // An iPhone refuses a tab that opens after the report is read, and says nothing (punch list #516). On a phone, and
    // wherever the tab is refused, the report opens in the app's own window and prints from there.
    if (narrowViewport || !openPayStubWindow(html, true)) showPayStubInModal(stub, html, true)
  }

  async function loadHoursDisplayOrder() {
    if (!canAccessHours && !canAccessPay) return
    const { data } = await supabase.from('people_hours_display_order').select('person_name, sequence_order')
    const map: Record<string, number> = {}
    for (const r of (data ?? []) as { person_name: string; sequence_order: number }[]) {
      map[r.person_name] = r.sequence_order
    }
    setHoursDisplayOrder(map)
  }

  async function moveHoursRow(personName: string, direction: 'up' | 'down') {
    const idx = showPeopleForHours.indexOf(personName)
    if (idx < 0) return
    const otherIdx = direction === 'up' ? idx - 1 : idx + 1
    if (otherIdx < 0 || otherIdx >= showPeopleForHours.length) return
    const otherName = showPeopleForHours[otherIdx]
    if (!otherName) return
    const newOrderA = otherIdx
    const newOrderB = idx
    setHoursDisplayOrder((prev) => ({
      ...prev,
      [personName]: newOrderA,
      [otherName]: newOrderB,
    }))
    await Promise.all([
      supabase.from('people_hours_display_order').upsert({ person_name: personName, sequence_order: newOrderA }, { onConflict: 'person_name' }),
      supabase.from('people_hours_display_order').upsert({ person_name: otherName, sequence_order: newOrderB }, { onConflict: 'person_name' }),
    ])
  }

  useEffect(() => {
    if (activeTab !== 'hours' || !canOpenHoursTab) {
      hoursTabFirstLoadCycleStartedRef.current = false
      return
    }
    const t = setTimeout(() => {
      hoursTabFirstLoadCycleStartedRef.current = true
      setHoursTabLoading(true)
      const loads: Promise<unknown>[] = [
        loadPayConfig(),
        loadPeopleHours(hoursDateStart, hoursDateEnd),
        loadHoursDisplayOrder(),
      ]
      if (canAccessHours) {
        loads.push(
          loadHoursDaysCorrect(hoursDateStart, hoursDateEnd),
          loadPendingClockSessions(hoursDateStart, hoursDateEnd),
          loadApprovedClockSessions(hoursDateStart, hoursDateEnd),
          loadRejectedClockSessions(hoursDateStart, hoursDateEnd),
        )
      }
      if (canAccessPay) {
        loads.push(loadTeams())
      }
      // J7-6: the archived-name set decides which pay-config rows the grid hides. It used to load
      // only under canAccessPay, so an hours-only assistant saw every archived helper as a
      // zero-hour row the owner's grid did not have. Every viewer who can open the grid loads it
      // (since v2.4671 from the roster read, which also brings the pay roster's verdict).
      if (canAccessHours || canAccessPay) {
        loads.push(loadRosterPeople())
      }
      void Promise.all(loads).finally(() => setHoursTabLoading(false))
    }, 80)
    return () => clearTimeout(t)
  }, [activeTab, canOpenHoursTab, canAccessHours, canAccessPay, hoursDateStart, hoursDateEnd])

  // Employment tab reads payConfig + template indicators; load them here since the
  // hours-tab load cycle (the usual owner) may never have run this session.
  useEffect(() => {
    if (activeTab !== 'employment' || !canAccessPay) return
    const t = setTimeout(() => {
      void loadPayConfig()
      void loadPayConfigSalaryTemplateIndicators()
    }, 80)
    return () => clearTimeout(t)
  }, [activeTab, canAccessPay])

  // Balances estimates unreported weeks at current pay config (v2.3689); the map's usual
  // owner is the hours-tab cycle, which may never have run this session.
  useEffect(() => {
    if (activeTab !== 'pay_stubs' || payrollView !== 'ledger' || !canAccessPay) return
    const t = setTimeout(() => void loadPayConfig(), 80)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, payrollView, canAccessPay])

  useEffect(() => {
    if (activeTab === 'pay_stubs' && canAccessPay && payStubPeriodStart <= payStubPeriodEnd) {
      const t = setTimeout(() => {
        void loadPeopleHours(payStubPeriodStart, payStubPeriodEnd).then((landed) => {
          if (landed) setPayWeekHoursReadFor(`${payStubPeriodStart}:${payStubPeriodEnd}`)
        })
        loadHoursDaysCorrect(payStubPeriodStart, payStubPeriodEnd)
      }, 80)
      return () => clearTimeout(t)
    }
  }, [activeTab, canAccessPay, payStubPeriodStart, payStubPeriodEnd])

  useEffect(() => {
    draftPayrollRealtimeSnapRef.current = {
      draftOpen: draftPayrollModalOpen || payWeekStopsOn,
      activeTab,
      canAccessPay,
      periodStart: payStubPeriodStart,
      periodEnd: payStubPeriodEnd,
    }
  }, [draftPayrollModalOpen, payWeekStopsOn, activeTab, canAccessPay, payStubPeriodStart, payStubPeriodEnd])

  useEffect(() => {
    if (!draftPayrollModalOpen) {
      setDraftPayrollHoursBreakdownPerson(null)
      // A payroll-origin day editor has no anchor once Draft Payroll closes underneath it.
      setHoursMyTimeEditor((prev) => (prev?.payrollOrigin ? null : prev))
    }
  }, [draftPayrollModalOpen])

  useEffect(() => {
    if (activeTab === 'review' && canSeeReview) {
      const t = setTimeout(() => {
        void loadPayConfig()
        void loadRosterPeople()
      }, 80)
      return () => clearTimeout(t)
    }
  }, [activeTab, isDev])

  /** Contracts groups archived people at the bottom (v2.1409), Offsets folds them into an Archived users section (v2.1669) and so does Payroll → Balances (punch list #470) — all three need the archived-name set, which otherwise only loads for pay/hours/review surfaces. */
  useEffect(() => {
    if ((activeTab === 'contracts' && canAccessContracts) || activeTab === 'offsets' || (activeTab === 'pay_stubs' && payrollView === 'ledger')) {
      const t = setTimeout(() => {
        void loadRosterPeople()
      }, 80)
      return () => clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loadRosterPeople is a stable page-level loader (same convention as the review-tab effect above)
  }, [activeTab, canAccessContracts, payrollView])

  // ---- Inline Team Summary callbacks (replace the old iframe postMessage handlers) ----
  //
  // The React `<TeamSummaryInline>` component calls these directly when
  // the user clicks a name cell or a day header inside the Hours
  // breakdown drilldown. Behavior parity with the iframe version is
  // intentional: name-click toggles the per-person panel below the
  // table, day-click opens DashboardMyTimeDayEditorModal (looking up
  // the linked user from `usersRef`).
  const handleInlineOpenDayEditor = useCallback(
    (personName: string, workDate: string) => {
      const trimmedName = personName.trim()
      const trimmedDate = workDate.trim()
      if (!trimmedName || !trimmedDate) return
      const u = usersRef.current.find(
        (x) => (x.name ?? '').trim() === trimmedName,
      )
      if (!u?.id) {
        showToast(
          `No user account is linked to "${trimmedName}". Link the roster name in People → Users to open My Time.`,
          'error',
        )
        return
      }
      reviewHoursDayEditorPersonRef.current = trimmedName
      setHoursMyTimeEditor({
        subjectUserId: u.id,
        subjectDisplayName: u.name?.trim() ?? trimmedName,
        dateStr: trimmedDate,
      })
    },
    [showToast],
  )
  // Draft Payroll → Hours breakdown → day click bridge. Hides the breakdown (the editor's
  // overlay z-index 1200 sits below the breakdown's 1215) and opens the shared My Time editor
  // with the pay period as the save fence (payrollOrigin → saveableRangeOverride). The breakdown
  // re-opens on editor close/save; its re-mount refetches fresh rows.
  const handleDraftPayrollBreakdownOpenDayEditor = useCallback(
    (personName: string, dateYmd: string) => {
      const trimmedName = personName.trim()
      const trimmedDate = dateYmd.trim()
      if (!trimmedName || !trimmedDate) return
      const u = usersRef.current.find(
        (x) => (x.name ?? '').trim() === trimmedName,
      )
      if (!u?.id) {
        showToast(
          `No user account is linked to "${trimmedName}". Link the roster name in People → Users to open My Time.`,
          'error',
        )
        return
      }
      setDraftPayrollHoursBreakdownPerson(null)
      setHoursMyTimeEditor({
        subjectUserId: u.id,
        subjectDisplayName: u.name?.trim() ?? trimmedName,
        dateStr: trimmedDate,
        payrollOrigin: {
          personName: trimmedName,
          periodStart: payStubPeriodStart,
          periodEnd: payStubPeriodEnd,
        },
      })
    },
    [showToast, payStubPeriodStart, payStubPeriodEnd],
  )
  // Drilldown modal open/close — defer auto-refresh while a modal is
  // open so the user's open breakdown doesn't get re-derived under
  // them. Mirrors the iframe `team-summary-modal-open/close` bridge.
  const handleInlineDrilldownOpenChange = useCallback((open: boolean) => {
    teamSummaryModalOpenRef.current = open
    if (!open && teamSummaryRefreshPendingRef.current) {
      teamSummaryRefreshPendingRef.current = false
      setTeamSummaryDrainTick((n) => n + 1)
    }
  }, [])

  useEffect(() => {
    if (!draftPayrollModalOpen || !canAccessPay) return
    if (payStubPeriodStart > payStubPeriodEnd) return
    const t = setTimeout(() => {
      void loadHoursDaysCorrect(payStubPeriodStart, payStubPeriodEnd)
      mergeCrewJobsForDateRange(payStubPeriodStart, payStubPeriodEnd)
    }, 80)
    return () => {
      clearTimeout(t)
      draftPayrollCrewMergeFetchIdRef.current += 1
    }
  }, [draftPayrollModalOpen, canAccessPay, payStubPeriodStart, payStubPeriodEnd])

  useEffect(() => {
    if (activeTab !== 'hours' || !canAccessHours) return
    const t = setTimeout(() => loadCrewJobsForHoursRange(), 80)
    return () => clearTimeout(t)
  }, [activeTab, hoursDateStart, hoursDateEnd, canAccessHours])

  const loadAllClockSessionsRef = useRef<() => void>()
  loadAllClockSessionsRef.current = () => {
    loadAllClockSessions(hoursDateStart, hoursDateEnd)
  }

  // Fan-out behaviors for the Realtime subscription owned by usePeopleHoursData. Assigned each render
  // (reads the live refresh refs, which are also used by the clock-session mutator callbacks below).
  realtimeCallbacksRef.current.onPeopleHoursChange = () => {
    loadPeopleHoursRef.current?.()
  }
  realtimeCallbacksRef.current.onClockSessionsChange = () => {
    loadAllClockSessionsRef.current?.()
    const snap = draftPayrollRealtimeSnapRef.current
    if (
      snap.draftOpen &&
      snap.activeTab === 'pay_stubs' &&
      snap.canAccessPay &&
      snap.periodStart <= snap.periodEnd
    ) {
      void loadDraftPayrollPendingApprovalsRef.current(snap.periodStart, snap.periodEnd)
    }
  }

  function getHoursForPersonDate(personName: string, workDate: string): number {
    const row = peopleHours.find((h) => h.person_name === personName && h.work_date === workDate)
    return row?.hours ?? 0
  }

  function canEditHours(personName: string): boolean {
    return canEditRecordedHours(payConfig[personName])
  }

  /** Hours-surface display (record_hours_but_salary people show their logged hours). */
  function getDisplayHours(personName: string, workDate: string): number {
    return effectiveHoursForDisplay(payConfig[personName], workDate, getHoursForPersonDate(personName, workDate))
  }

  /**
   * Pending (unapproved) closed clock sessions on the Hours grid: avoids showing 0 after creating
   * a session from manual entry until approval merges into people_hours. Excludes revoked sessions
   * (which still load via the `approved_at IS NULL AND rejected_at IS NULL` filter because revoke
   * only sets `revoked_at`) so revoked hours drop off the grid as soon as `people_hours` updates.
   */
  const hoursGridNameJoin = useMemo(() => buildHoursGridNameJoin(users), [users])
  /** A day's bids as a strip in its cell (punch list #488), by the join the cell's pending sums use. */
  const hoursBidStripForCell = useCallback(
    (personName: string, workDate: string) => {
      const userId = hoursGridNameJoin.userIdByPersonName.get(personName.trim())
      return userId ? hoursBidDayStripOf(userId, workDate) : undefined
    },
    [hoursGridNameJoin, hoursBidDayStripOf],
  )
  /** v2.839: one memoized raw-sums map replaces per-cell users.find scans and shares the badge map's join, so cell and badge can never disagree. */
  const pendingHoursSumsByCell = useMemo(
    () => buildClosedPendingHoursSumsByCell(pendingClockSessions, hoursGridNameJoin.personNameByUserId),
    [pendingClockSessions, hoursGridNameJoin],
  )
  function sumClosedPendingClockHoursForPersonDate(personName: string, workDate: string): number {
    return pendingHoursSumsByCell.get(pendingByCellKey(personName.trim(), workDate)) ?? 0
  }
  /** Approved clock hours per cell (v2.4263): the grid stops before a typed 0 writes over them. */
  const approvedHoursSumsByCell = useMemo(
    () => buildClosedPendingHoursSumsByCell(approvedClockSessions, hoursGridNameJoin.personNameByUserId),
    [approvedClockSessions, hoursGridNameJoin],
  )
  const approvedClockHoursForCell = useCallback(
    (personName: string, workDate: string) => approvedHoursSumsByCell.get(pendingByCellKey(personName.trim(), workDate)) ?? 0,
    [approvedHoursSumsByCell],
  )
  const onTypedOverClockHours = useCallback(
    (personName: string, workDate: string, clockHours: number) => {
      void (async () => {
        const ok = await confirmDialog({
          message: `${personName} · ${formatWorkDateYmdWeekdayShortFriendly(workDate)} has ${clockHours.toFixed(2)} h approved from the clock. A 0 typed here would take those hours out of pay without changing the clock. Open the day and change the sessions instead — that is recorded, and someone else looks at it.`,
          confirmLabel: 'Open the day',
        })
        if (ok) openHoursMyTimeForGridCell(personName, workDate)
      })()
    },
    [confirmDialog, openHoursMyTimeForGridCell],
  )

  /** Hours matrix: max(people_hours, pending clock) so manual-offer → session path stays visible; salary-only rows unchanged. */
  function getHoursGridDisplayHours(personName: string, workDate: string): number {
    return effectiveHoursForDisplay(
      payConfig[personName],
      workDate,
      Math.max(getHoursForPersonDate(personName, workDate), sumClosedPendingClockHoursForPersonDate(personName, workDate)),
    )
  }

  function getCostForPersonDate(personName: string, workDate: string): number {
    return hoursGridDayCost(payConfig[personName], workDate, getHoursForPersonDate(personName, workDate))
  }

  const { getPayrollEffectiveHours, getPayrollCostForPersonDate } = usePayrollPreviewPricing({
    enabled: (draftPayrollModalOpen || payWeekStopsOn) && canAccessPay,
    periodStart: payStubPeriodStart,
    periodEnd: payStubPeriodEnd,
    payConfig,
    users,
    getHoursForPersonDate,
  })

  /** Widens Hours tab range if needed so a payroll-modal date can appear as a column (en-CA strings sort chronologically). Never widens below the assistant floor. */
  function ensureHoursRangeIncludesDate(workDate: string) {
    if (workDate < hoursDateStart) setHoursDateStartClamped(workDate)
    if (workDate > hoursDateEnd) setHoursDateEnd(workDate)
  }

  // One roster for every role (J7-6): pay-config rows minus archived account names, minus what the
  // roster view says is not a person (a twin, a sample, an archived roster row — v2.3698), in org
  // display order. Both the RPC and the view load for hours-only viewers too (see the hours-tab load
  // cycle) and run with owner rights, so every viewer gets the same list.
  const showPeopleForHours = useMemo(
    () => buildHoursGridRoster({ payConfigRows: payConfigRowsForRoster(payConfig), archived: archivedRoster, payRoster, displayOrder: hoursDisplayOrder }),
    [payConfig, archivedRoster, payRoster, hoursDisplayOrder],
  )
  const hoursDays = useMemo(() => getDaysInRange(hoursDateStart, hoursDateEnd), [hoursDateStart, hoursDateEnd])
  // ── Payroll catch-up (v2.2034): earlier weeks with hours but no report ──
  const {
    catchUpModalOpen,
    setCatchUpModalOpen,
    catchUpRows,
    catchUpLoading,
    catchUpScanFrom,
    catchUpGeneratingKey,
    catchUpUnreportedCount,
    extendCatchUpScan,
    loadUnreportedWeeksForPerson,
    generateCatchUpReport,
  } = usePayrollCatchUp({
    enabled: draftPayrollModalOpen && canAccessPay,
    canAccessPay,
    periodStart: payStubPeriodStart,
    payConfig,
    peopleNames: showPeopleForHours,
    payStubs,
    generateReport: (personName, weekStart, weekEnd) => generatePayStub(personName, { periodStart: weekStart, periodEnd: weekEnd }),
    setError,
  })
  const { bulkGeneratingPayStubs, bulkGenerateConfirm, setBulkGenerateConfirm, bulkGenerateMissingPayStubsInModal, runBulkGeneratePayStubs, bulkFailures, retryBulkFailure, retryingBulkPerson } = useBulkGeneratePayStubs({
    periodStart: payStubPeriodStart,
    periodEnd: payStubPeriodEnd,
    peopleNames: showPeopleForHours,
    payStubs,
    costForPersonDate: getPayrollCostForPersonDate,
    generateReport: (personName) => generatePayStub(personName, { quiet: true }),
    setError,
    showToast,
  })
  /**
   * The pay week for a phone's Payroll tab (punch list #524, way 2). The people still owed a report are
   * `peopleMissingPayReports`' answer on the prices Draft Payroll uses, so the stop's count is the window's own.
   * **Generate** hands its people to the confirm that exists, and nothing is made until that is confirmed.
   */
  const payWeekForPhone: PayWeekFromPage | undefined = (() => {
    if (!payWeekStopsOn || payStubPeriodStart > payStubPeriodEnd) return undefined
    const start = payStubPeriodStart
    const end = payStubPeriodEnd
    const days = getDaysInRange(start, end)
    return {
      week: { start, end },
      people: showPeopleForHours.map((person) => ({
        person,
        hours: days.reduce((sum, d) => sum + getPayrollEffectiveHours(person, d), 0),
        estGross: days.reduce((sum, d) => sum + getPayrollCostForPersonDate(person, d), 0),
      })),
      missing: peopleMissingPayReports({ people: showPeopleForHours, payStubs, start, end, days, costForPersonDate: getPayrollCostForPersonDate }),
      hoursRead: payWeekHoursReadFor === `${start}:${end}`,
      pending: draftPayrollPendingApprovalCount === null ? null : { count: draftPayrollPendingApprovalCount, byPerson: draftPayrollPendingByPerson },
      pendingError: draftPayrollPendingApprovalError,
      generating: bulkGeneratingPayStubs,
      failures: bulkFailures,
      canOpenHours: canAccessHours,
      onShiftWeek: shiftPayStubWeek,
      onOpenApprovals: () =>
        setSearchParams((p) => {
          const next = new URLSearchParams(p)
          next.set('tab', 'hours')
          next.set('approvals', '1')
          return next
        }),
      onGenerate: (people) => {
        if (people.length > 0) setBulkGenerateConfirm({ start, end, candidates: people })
      },
      onOpenDraftPayroll: () => setDraftPayrollModalOpen(true),
      onRetryFailure: (person) => void retryBulkFailure(person),
      retryingPerson: retryingBulkPerson,
    }
  })()
  const addSessionPeople = useMemo(
    () => buildAddSessionPeople(showPeopleForHours, users),
    [showPeopleForHours, users],
  )
  // Cost-desc, the old cost-matrix default order — Due summaries keep reading this list.
  // The same figure `getCostForPersonDate` gives, summed once per person over the range.
  const showPeopleForMatrix = useMemo(() => {
    const hoursFor = recordedHoursLookup(peopleHours)
    return sortPeopleByTotalDesc(showPeopleForHours, (p) => hoursDays.reduce((s, d) => s + hoursGridDayCost(payConfig[p], d, hoursFor(p, d)), 0))
  }, [showPeopleForHours, hoursDays, payConfig, peopleHours])

  const forecastUnpaidRows = useMemo(() => payrollForecastUnpaidRows(payStubs, payStubLineMaps), [payStubs, payStubLineMaps])

  function shiftHoursWeek(delta: number) {
    const dStart = new Date(hoursDateStart + 'T12:00:00')
    const dEnd = new Date(hoursDateEnd + 'T12:00:00')
    dStart.setDate(dStart.getDate() + delta * 7)
    dEnd.setDate(dEnd.getDate() + delta * 7)
    const clamped = clampHoursRangeToFloor(
      localCalendarDayKey(dStart),
      localCalendarDayKey(dEnd),
      hoursFloorYmd
    )
    setHoursDateStart(clamped.start)
    setHoursDateEnd(clamped.end)
  }

  /** Draft Payroll's default period: the last full Sun–Sat week, the same one its press names. */
  function getPriorWeekPayStubRangeEnCa(): { periodStart: string; periodEnd: string } {
    const week = previousCompletePayWeek()
    return { periodStart: week.start, periodEnd: week.end }
  }

  function shiftPayStubWeek(delta: number) {
    const dStart = new Date(payStubPeriodStart + 'T12:00:00')
    const dEnd = new Date(payStubPeriodEnd + 'T12:00:00')
    dStart.setDate(dStart.getDate() + delta * 7)
    dEnd.setDate(dEnd.getDate() + delta * 7)
    setPayStubPeriodStart(localCalendarDayKey(dStart))
    setPayStubPeriodEnd(localCalendarDayKey(dEnd))
  }

  /** Align Hours tab range with Draft Payroll period so pending sessions match the banner count. */
  function openHoursForDraftPayrollPeriod(periodStart: string, periodEnd: string) {
    if (!canAccessHours) return
    if (periodStart <= periodEnd) {
      setHoursDateStart(periodStart)
      setHoursDateEnd(periodEnd)
    }
    setDraftPayrollModalOpen(false)
    setActiveTab('hours')
    setSearchParams((p) => {
      const next = new URLSearchParams(p)
      next.set('tab', 'hours')
      return next
    })
  }

  function navigateToHoursForReviewDate(workDate: string, personName: string) {
    ensureHoursRangeIncludesDate(workDate)
    setHoursFocusRequest({ workDate, personName })
    setActiveTab('hours')
    setSearchParams((p) => {
      const next = new URLSearchParams(p)
      next.set('tab', 'hours')
      return next
    })
  }

  /** People → Hours: per-cell pending closed sessions where pending hours > saved people_hours. Drives the amber badge, column dot, person row total badge, and roll-up pill. */
  const peopleHoursPendingByCellMap = useMemo(
    () =>
      buildPeopleHoursPendingByCellMap({
        pendingClockSessions,
        peopleHours,
        peopleNames: showPeopleForHours,
        workDates: hoursDays,
        users,
        isSalaryOnly: (name) => !canEditHours(name),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pendingClockSessions, peopleHours, showPeopleForHours, hoursDays, users, payConfig],
  )
  // Typed hours (v2.4247): the pending sessions someone typed hours onto — the cell badge wears a pencil for them.
  const pendingClockSessionIds = useMemo(() => pendingClockSessions.map((s) => s.id), [pendingClockSessions])
  const pendingClockSessionsVersion = useMemo(() => typedStampsVersion(pendingClockSessions), [pendingClockSessions])
  const { stamps: pendingTypedStamps } = useTypedStamps(pendingClockSessionIds, pendingClockSessionsVersion)
  const typedPendingSessionIds = useMemo(() => {
    const out = new Set<string>()
    for (const [id, stamp] of pendingTypedStamps) if (needsSecondLook(stamp)) out.add(id)
    return out
  }, [pendingTypedStamps])
  /** People → Hours (punch list #446): who is on the clock, cell by cell. The grid draws each as a green press that opens My Time and reads the clock itself. */
  const hoursGridLiveByCell = useMemo(
    () =>
      buildHoursGridLiveByCell({
        activeClockSessions,
        peopleNames: showPeopleForHours,
        workDates: hoursDays,
        users,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- showPeopleForHours is rebuilt each render; payConfig/archived/roster/order are its inputs
    [activeClockSessions, hoursDays, users, payConfig, archivedRoster, payRoster, hoursDisplayOrder],
  )
  const peopleHoursPendingSummary = useMemo(
    () => summarizePeopleHoursPendingByCell(peopleHoursPendingByCellMap),
    [peopleHoursPendingByCellMap],
  )
  /** "+N sessions in earlier weeks" (Tier-1 #15, J7-2): all-weeks RPC count minus the closed pending sessions loaded for the visible range. */
  const pendingOutsideWeekLine = useMemo(
    () =>
      describePendingOutsideVisibleWeek(
        pendingOutsideVisibleWeek(pendingApprovalsAllWeeks?.sessions ?? null, countClosedPendingSessions(pendingClockSessions)),
        hoursDateEnd,
        denverCalendarDayKey(Date.now()),
      ),
    [pendingApprovalsAllWeeks?.sessions, pendingClockSessions, hoursDateEnd],
  )

  /** The same count by itself, for a week that holds no pending session (finding 565). */
  const pendingOutsideWeekAloneLine = useMemo(
    () =>
      describePendingElsewhereAlone(
        pendingOutsideVisibleWeek(pendingApprovalsAllWeeks?.sessions ?? null, countClosedPendingSessions(pendingClockSessions)),
        hoursDateEnd,
        denverCalendarDayKey(Date.now()),
      ),
    [pendingApprovalsAllWeeks?.sessions, pendingClockSessions, hoursDateEnd],
  )

  /** Refresh / dismiss the per-cell pending popover when the underlying data changes (post-approve / post-reject). */
  useEffect(() => {
    if (!pendingCellPopover) return
    const key = pendingByCellKey(
      pendingCellPopover.entry.personName,
      pendingCellPopover.entry.workDate,
    )
    const next = peopleHoursPendingByCellMap.get(key)
    if (!next) {
      setPendingCellPopover(null)
      return
    }
    if (next !== pendingCellPopover.entry) {
      setPendingCellPopover((prev) => (prev ? { ...prev, entry: next } : prev))
    }
  }, [peopleHoursPendingByCellMap, pendingCellPopover])
  /** Close bulk approve modal when nothing is pending anymore. */
  useEffect(() => {
    if (bulkApprovePendingOpen && peopleHoursPendingSummary.totalSessions === 0) {
      setBulkApprovePendingOpen(false)
    }
  }, [bulkApprovePendingOpen, peopleHoursPendingSummary.totalSessions])

  const { jobHighlightPeople, jobHighlightCells } = useMemo(() => {
    const people = new Set<string>()
    const cells = new Set<string>()
    const jobId = selectedJobHighlight?.id
    if (!jobId) {
      return { jobHighlightPeople: people, jobHighlightCells: cells }
    }
    for (const personName of showPeopleForHours) {
      for (const d of hoursDays) {
        const key = `${d}:${personName}`
        const row = crewJobsByDatePerson[key]
        const unified = row?.unifiedAssignments ?? []
        if (unified.some((a) => a.type === 'job' && a.id === jobId)) {
          people.add(personName)
          cells.add(`${personName}:${d}`)
        }
      }
    }
    return { jobHighlightPeople: people, jobHighlightCells: cells }
  }, [selectedJobHighlight?.id, hoursDays, showPeopleForHours, crewJobsByDatePerson])

  function hasAssignmentsForDate(personName: string, workDate: string): boolean {
    const key = `${workDate}:${personName}`
    const row = crewJobsByDatePerson[key]
    if (!row) return false
    return (row.unifiedAssignments?.length ?? 0) > 0
  }

  function isCorrectDayMissingJob(personName: string, workDate: string): boolean {
    if (!hoursDaysCorrect.has(workDate)) return false
    const hours = getDisplayHours(personName, workDate)
    if (hours <= 0) return false
    return !hasAssignmentsForDate(personName, workDate)
  }

  function getRunPayrollReviewDayItems(
    personName: string,
    periodDays: string[]
  ): Array<{ workDate: string; issue: 'not_correct' | 'missing_job' }> {
    const items: Array<{ workDate: string; issue: 'not_correct' | 'missing_job' }> = []
    for (const d of periodDays) {
      if (!hoursDaysCorrect.has(d)) {
        items.push({ workDate: d, issue: 'not_correct' })
      } else if (isCorrectDayMissingJob(personName, d)) {
        items.push({ workDate: d, issue: 'missing_job' })
      }
    }
    items.sort((a, b) => a.workDate.localeCompare(b.workDate))
    return items
  }

  function hasUnassignedCorrectDays(personName: string): boolean {
    return hoursDays.some((d) => isCorrectDayMissingJob(personName, d))
  }

  const canEditUserNotes = authUserRole !== null && ['dev', 'master_technician', 'assistant', 'controller'].includes(authUserRole)
  /** v2.3611 Supervision: who may flip a helper's or sub's switch — mirrors `users_guard_privileged_columns`. */
  const canSetNeedsSupervision = authUserRole !== null && ['dev', 'master_technician', 'assistant'].includes(authUserRole)
  const setNeedsSupervision = useCallback(
    async (userId: string, needsSupervision: boolean) => {
      setError(null)
      // Reconcile from what the DB returned: RLS filters a blocked UPDATE to zero rows, the guard raises.
      const { data, error: err } = await supabase.from('users').update({ needs_supervision: needsSupervision }).eq('id', userId).select('id, needs_supervision')
      if (err) {
        setError(err.message)
        return
      }
      if (!data?.[0]) {
        setError('That change did not apply — you may not have permission to change this account.')
        return
      }
      showToast(needsSupervision ? 'Back under supervision.' : 'Marked as able to run a job.', 'success')
      await loadPeople()
    },
    [loadPeople, showToast],
  )
  const canCreatePeopleInRoster = canEditUserNotes
  const showSalariedWorkdaysHoursButton = canEditUserNotes && activeTab === 'hours' && canAccessHours

  const writeupUserSelectOptions = useMemo(
    () =>
      [...users]
        .filter((u) => (u.name ?? '').trim().length > 0)
        .map((u) => ({ value: u.id, label: u.name }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [users]
  )

  // Six top-level groups; every view keeps its own gate (v2.2811). A group shows when any of
  // its views would have shown as a tab before; the second row lists the active group's views.
  const visiblePeopleTabs: Partial<Record<PeopleTab, boolean>> = {
    users: true,
    subs: true,
    person: canOpenPersonDesk(authRole),
    spending: canOpenSpending(authRole),
    day_book: canSeeDayBook,
    whos_where: canSeeWhosWhere,
    // Utilization (design spike): the hours people said they can work against the clock. Needs the clock's read, like Hours.
    utilization: canOpenHoursTab,
    hours: canOpenHoursTab,
    pay_stubs: canAccessPay,
    offsets: canAccessPay,
    employment: canAccessPay,
    overhead: canAccessOverheadTab,
    contracts: canAccessContracts,
    licenses: canAccessLicenses,
    writeups: canAccessContracts,
    hr: isDev,
    vehicles: canAccessVehicles,
    housing: canAccessPay,
    review: canSeeReview,
    // The superintendents' scoreboard (punch list #234 PR 4): a dev and a pay-approved master; the read carries labor dollars.
    scoreboard: canSeeScoreboard,
    // Scores (team scorecard, design spike 2026-11-15): the field and estimating numbers; the read carries wages, so the scoreboard's gate.
    scores: canSeeScoreboard,
    activity: canSeeActivity,
    feedback: isDev,
  }
  const tabGroups = visibleTabGroups(visiblePeopleTabs)
  const roleWait = peopleRoleWait({ roleRead, failed: accessFailure != null, tabVisible: visiblePeopleTabs[activeTab] === true })
  const activeGroupId = groupOfTab(activeTab)
  const activeGroup = tabGroups.find((g) => g.id === activeGroupId)
  /** The second row: only when the active group offers a choice. */
  const activeSubTabs = activeGroup && activeGroup.views.length > 1 ? activeGroup : null
  // The two rows are `PeoplePageTabRows`, which keeps the lit section in view (v2.8130). Under the new phone layout
  // each row is one scrolling line, and the title is left to the top bar while it names the page. A phone reads
  // the one-line rows with the switch off too (`peopleTabRows`, punch list #523).
  const tabRows = peopleTabRows({ narrow: narrowViewport, phoneLayoutOn: newPhoneLayout.on, barNamesPage })
  /** Where the Day book was left, for the next time its tab opens (its params leave the URL with it). */
  const dayBookMemoryRef = useRef<DayBookDoor | null>(null)
  function goToPeopleTab(tab: PeopleTab) {
    setActiveTab(tab)
    setSearchParams((p) => {
      const next = new URLSearchParams(p)
      next.set('tab', tab)
      // The Day book's week and person leave the URL with it; the page remembers them.
      if (tab !== 'day_book') dropDayBookDoorParams(next)
      // HR's person and theme leave with it (hrPersonLink): another tab would read the roster id as its own.
      if (activeTab === 'hr' && tab !== 'hr') dropHrPersonParams(next)
      return next
    })
  }

  if (loading) return <p>Loading...</p>

  // The pay tools of Hours (punch list #523): a desk draws them over the sections, a phone under its switch on all three views.
  const hoursPayTools = canAccessPay ? (
    <PeopleHoursPayTools
      nudge={hoursApprovedNudge ? { ...hoursApprovedNudge, stops: hoursNudgeLandsOnStops } : null}
      onOpenDraftPayroll={openDraftPayrollFromHours}
      onDismissNudge={() => setHoursApprovedNudge(null)}
      onReviewHours={() => setReviewHoursModalOpen(true)}
      gap={HOURS_TAB_SECTIONS_STACK_GAP}
    />
  ) : null

  return (
    <div>
      {hoursGridFirstColMeasurer}
      {/* Every typed box at 16 px on a phone, on every tab: an iPhone zooms the page into a smaller one. */}
      <style data-people-typed-boxes>{PEOPLE_TYPED_BOX_PHONE_CSS}</style>
      <PeoplePageTabRows
        groups={tabGroups}
        activeGroupId={activeGroupId}
        subTabs={activeSubTabs}
        activeTab={activeTab}
        rows={tabRows}
        onGroup={(g) => {
          const target = landingViewForGroup(g, tabGroupMemory)
          if (!target) return
          goToPeopleTab(target)
        }}
        onView={goToPeopleTab}
      />
      {/* A login with no pay access has Hours alone under Pay. The line names the login and says who Payroll opens
          for, so a second login on a phone is not read as a fault (punch list #524). */}
      <PeoplePayLoginLine roleRead={roleRead} inPayGroup={activeGroupId === 'pay'} canAccessPay={canAccessPay} name={authProfileName} email={authUser?.email} role={authRole} />
      {/* Until the role is read the page cannot say what this person may open (finding 582). A section that waits on
          it says so, and a read that failed says why and offers Retry, where the body stood empty with no word. */}
      {roleWait === 'failed' ? (
        <OfflineRetryPanel failure={accessFailure} onRetry={retryAccess} surface="people-role" idempotent />
      ) : roleWait === 'reading' ? (
        <p role="status" data-testid="people-role-reading" style={{ margin: '0.75rem 0', color: 'var(--text-muted)' }}>
          {PEOPLE_ROLE_READING_WORDS}
        </p>
      ) : null}

      {activeTab === 'subs' && <PeopleSubsTab onOpenHire={canCreatePeopleInRoster && authUser?.id ? () => openHire('sub') : undefined} />}

      {activeTab === 'users' && (
        <PeopleUsersTab
          reloadRoster={() => {
            void loadPeople()
            void loadArchivedPeople()
          }}
          isDev={isDev}
          canUseTags={canUseUsersTags(isDev, authRole)}
          narrowViewport={narrowViewport}
          users={users}
          people={people}
          error={error}
          setError={setError}
          canAccessContracts={canAccessContracts}
          canSeePushStatus={canSeePushStatus}
          canEditUserNotes={canEditUserNotes}
          setNeedsSupervision={canSetNeedsSupervision ? setNeedsSupervision : undefined}
          canCreatePeopleInRoster={canCreatePeopleInRoster}
          onOpenHire={canCreatePeopleInRoster && authUser?.id ? openHire : undefined}
          payLens={
            canAccessPay && Object.keys(payConfig).length > 0
              ? { payConfig, payConfigDraft, payConfigOfficeWageDraft, payConfigSaving, salaryTemplateByPersonName, onUpsertPayConfig: upsertPayConfig, onHourlyWageChange: updatePayConfigHourlyWage, onOfficeHourlyWageChange: updatePayConfigOfficeHourlyWage }
              : undefined
          }
          setTrainingMode={isDev || authUserRole === 'controller' || (authUserRole === 'master_technician' && canAccessPay) ? setTrainingMode : undefined}
          canEditWorkdayOverrides={isDev || authUserRole === 'master_technician' || authUserRole === 'assistant' || authUserRole === 'controller'}
          authUserId={authUser?.id}
          creatorNames={creatorNames}
          archivedPeople={archivedPeople}
          usersTabTags={usersTabTags}
          showToast={showToast}
          setEditingUserNote={setEditingUserNote}
          openCardAndFooter={canEditUserNotes ? setCardFor : undefined}
          openTeamCards={canEditUserNotes ? () => setTeamCardsOpen(true) : undefined}
          openAdd={openAdd}
          openEdit={openEdit}
          linkPersonToAccount={linkPersonToAccount}
          archivePerson={archivePerson}
          archivingId={archivingId}
          restorePerson={restorePerson}
          restoringId={restoringId}
          isAlreadyUser={isAlreadyUser}
          inviteAsUser={(p) => setInviteFor(p)}
          deleteFreshPerson={canDeleteFreshPerson ? (row) => void deleteFreshRow(row) : undefined}
        />
      )}
      {inviteFor ? (
        <InviteAsUserModal
          person={{ personId: inviteFor.id, name: inviteFor.name, email: inviteFor.email, kind: inviteFor.kind, archived: false, accountUserId: inviteFor.account_user_id ?? null, endDate: null }}
          onClose={() => setInviteFor(null)}
          onSent={(sent) => void afterInvite(sent.email)}
          onChanged={() => void loadPeople()}
        />
      ) : null}

      {activeTab === 'overhead' && canAccessOverheadTab && (
        <PeopleOverheadTab
          payConfig={payConfig}
          authUser={authUser}
          setError={setError}
          canAccessOverheadTab={canAccessOverheadTab}
          canPickOfficeJob={canPickOfficeJob(isDev, authRole)}
          loadPayConfig={loadPayConfig}
        />
      )}

      {/* One line under the Pay tabs (punch list #470): the view's switch at the left, as the page's name, and
          the open view's own header in the place beside it. The rule over it keeps 1.5rem clear for every tab;
          this line takes 1rem of that back, so it stands 8px under the rule. */}
      {activeTab === 'pay_stubs' && canSeePayrollLedgerViews ? (
        <div data-payroll-header-line style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem 0.75rem', marginTop: '-1rem', marginBottom: '0.4rem' }}>
          <PayrollViewSwitch
            view={payrollView}
            tall={narrowViewport}
            onPick={(v) => {
              setPayrollView(v)
              setSearchParams(payrollViewParams(searchParams, v), { replace: true })
            }}
          />
          <div ref={setPayrollHeaderSlot} style={{ display: 'contents' }} />
        </div>
      ) : null}

      {activeTab === 'pay_stubs' && canSeePayrollLedgerViews && payrollView === 'ledger' && (
        <PeoplePayLedgerView
          payStubs={payStubs}
          payStubPaymentsByStubId={payStubPaymentsByStubId}
          payStubDeductionsByStubId={payStubDeductionsByStubId}
          payStubAdditionalByStubId={payStubAdditionalByStubId}
          onViewStub={(stub) => void viewPayStubInModal(stub)}
          onRecordPayment={openPayStubMarkPaidModal}
          onError={setError}
          loadPayStubs={loadPayStubs}
          loadUnreportedWeeks={loadUnreportedWeeksForPerson}
          onGenerateReport={generateCatchUpReport}
          authUserId={authUser?.id ?? null}
          showToast={showToast}
          headerSlot={payrollHeaderSlot}
          archived={archivedRoster}
        />
      )}

      {activeTab === 'pay_stubs' && canSeePayrollLedgerViews && payrollView === 'payments' && (
        <PayRunPaymentsView onViewStub={(stub) => void viewPayStubInModal(stub)} headerSlot={payrollHeaderSlot} />
      )}

      {activeTab === 'pay_stubs' && canAccessPay && !(canSeePayrollLedgerViews && payrollView !== 'reports') && (
        <PeoplePayStubsTab
          payStubs={payStubs}
          payStubPaymentsByStubId={payStubPaymentsByStubId}
          payStubDeductionsByStubId={payStubDeductionsByStubId}
          payStubAdditionalByStubId={payStubAdditionalByStubId}
          payConfig={payConfig}
          users={users}
          authUser={authUser}
          canDeletePayReports={isControllerOrDev(authRole)}
          error={error}
          onError={setError}
          loadPayStubs={loadPayStubs}
          loadPayConfig={loadPayConfig}
          onPrintStub={printPayStub}
          onViewStub={(stub) => void viewPayStubInModal(stub)}
          onRecordPayment={openPayStubMarkPaidModal}
          markingPayStubId={markingPayStubId}
          onRequestDeleteStub={(stub) => setPayStubDeleteConfirm(stub)}
          deletingPayStubId={deletingPayStubId}
          onOpenMyTimeForDay={({ dateStr, subjectUserId, subjectDisplayName, saveableRange }) =>
            setHoursMyTimeEditor({ dateStr, subjectUserId, subjectDisplayName, saveableRange })
          }
          upcomingRefreshTick={ledgerUpcomingRefreshTick}
          onOpenForecast={() => setForecastModalOpen(true)}
          forecastDisabled={forecastUnpaidRows.length === 0}
          onOpenDraftPayroll={() => {
            const { periodStart, periodEnd } = getPriorWeekPayStubRangeEnCa()
            setPayStubPeriodStart(periodStart)
            setPayStubPeriodEnd(periodEnd)
            setDraftPayrollModalOpen(true)
          }}
          draftPayrollDisabled={showPeopleForHours.length === 0}
          headerSlot={canSeePayrollLedgerViews ? payrollHeaderSlot : undefined}
          payWeek={payWeekForPhone}
        />
      )}

      {hireOpen && authUser?.id ? (
        <HirePersonModal
          authUserId={authUser.id}
          isDev={isDev}
          canAccessPay={canAccessPay}
          canAccessContracts={canAccessContracts}
          canSetSchedule={canSetStandingSchedule(authRole)}
          initialKind={hireOpen.kind}
          onClose={() => setHireOpen(null)}
          onHired={() => {
            void loadPeople()
            void loadPayConfig()
          }}
        />
      ) : null}
      {activeTab === 'hours' || activeTab === 'pay_stubs' || activeTab === 'offsets' || activeTab === 'employment' || activeTab === 'overhead' ? <style>{PAY_WINDOW_PHONE_CSS}</style> : null}
      {payStubDeleteConfirm && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: Z_PEOPLE_PAY_MODAL_NESTED, paddingTop: 'var(--app-top-chrome, 0px)' }}>
          <div role="dialog" data-pay-window aria-modal="true" style={{ background: 'var(--surface)', padding: '1.5rem', borderRadius: 8, minWidth: 320, maxWidth: 400 }}>
            <h2 style={{ margin: '0 0 1rem', fontSize: '1.25rem' }}>Delete {payStubDeleteConfirm.person_name}’s pay report?</h2>
            <p style={{ margin: '0 0 1rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
              Period {new Date(payStubDeleteConfirm.period_start + 'T12:00:00').toLocaleDateString()} – {new Date(payStubDeleteConfirm.period_end + 'T12:00:00').toLocaleDateString()}. A dev can put it back for 90 days from Settings → Data &amp; recovery → Recently deleted.
            </p>
            <p style={{ margin: '0 0 0.5rem', fontSize: '0.875rem' }}>{typedConfirmMessage('delete this pay report', payReportPeriodWord(payStubDeleteConfirm.period_end))}</p>
            <input
              type="text"
              aria-label="The period's last day"
              value={payStubDeleteTyped}
              onChange={(e) => setPayStubDeleteTyped(e.target.value)}
              placeholder={payReportPeriodWord(payStubDeleteConfirm.period_end)}
              autoComplete="off"
              style={{ width: '100%', padding: '0.5rem', marginBottom: '1rem', boxSizing: 'border-box' }}
            />
            <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => {
                  setPayStubDeleteConfirm(null)
                  setPayStubDeleteTyped('')
                }}
                style={{ padding: '0.5rem 1rem', border: '1px solid var(--border-strong)', background: 'var(--surface)', borderRadius: 4, cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingPayStubId === payStubDeleteConfirm.id || !typedWordMatches(payReportPeriodWord(payStubDeleteConfirm.period_end), payStubDeleteTyped)}
                onClick={() => {
                  setPayStubDeleteTyped('')
                  void deletePayStub(payStubDeleteConfirm)
                }}
                style={{
                  padding: '0.5rem 1rem',
                  background: deletingPayStubId !== payStubDeleteConfirm.id ? '#dc2626' : DEAD_PRESS_FILL,
                  color: deletingPayStubId !== payStubDeleteConfirm.id ? 'white' : DEAD_PRESS_TEXT,
                  border: 'none',
                  borderRadius: 4,
                  cursor: deletingPayStubId !== payStubDeleteConfirm.id ? 'pointer' : 'not-allowed',
                }}
              >
                {deletingPayStubId === payStubDeleteConfirm.id ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      <BulkGeneratePayStubsConfirm
        confirm={bulkGenerateConfirm}
        onCancel={() => setBulkGenerateConfirm(null)}
        onConfirm={(candidates) => {
          setBulkGenerateConfirm(null)
          void runBulkGeneratePayStubs(candidates)
        }}
      />

      <RecordPayStubPaymentModal recordPayment={recordPayment} personNameOptions={offsetPersonNameOptions} onOffsetError={(msg) => showToast(msg, 'error')} />

      {forecastModalOpen && activeTab === 'pay_stubs' && canAccessPay && (
        <PayrollForecastModal
          open
          onClose={() => setForecastModalOpen(false)}
          unpaidRows={forecastUnpaidRows}
          zIndex={Z_PEOPLE_PAY_MODAL}
        />
      )}

      {draftPayrollModalOpen && activeTab === 'pay_stubs' && canAccessPay && (
        <DraftPayrollModal
          open
          onClose={() => setDraftPayrollModalOpen(false)}
          zIndex={Z_PEOPLE_PAY_MODAL}
          periodStart={payStubPeriodStart}
          periodEnd={payStubPeriodEnd}
          onChangePeriodStart={setPayStubPeriodStart}
          onChangePeriodEnd={setPayStubPeriodEnd}
          onShiftWeek={shiftPayStubWeek}
          bulkGenerating={bulkGeneratingPayStubs}
          pendingLoading={draftPayrollPendingApprovalLoading}
          pendingError={draftPayrollPendingApprovalError}
          pendingCount={draftPayrollPendingApprovalCount}
          canAccessHours={canAccessHours}
          onOpenHoursForPeriod={openHoursForDraftPayrollPeriod}
          peopleNames={showPeopleForHours}
          payStubs={payStubs}
          payStubPaymentsByStubId={payStubPaymentsByStubId}
          payStubDeductionsByStubId={payStubDeductionsByStubId}
          payStubAdditionalByStubId={payStubAdditionalByStubId}
          getCostForPersonDate={getPayrollCostForPersonDate}
          getEffectiveHours={getPayrollEffectiveHours}
          getRunPayrollReviewDayItems={getRunPayrollReviewDayItems}
          onBulkGenerateRemaining={bulkGenerateMissingPayStubsInModal}
          bulkFailures={bulkFailures}
          onRetryBulkFailure={(person) => void retryBulkFailure(person)}
          retryingBulkPerson={retryingBulkPerson}
          onGenerateReport={async (person) => {
            setGeneratingPayStubPerson(person)
            setError(null)
            await generatePayStub(person)
            setGeneratingPayStubPerson(null)
          }}
          onViewStub={(stub) => void viewPayStub(stub)}
          onRecordPayment={openPayStubMarkPaidModal}
          canDeletePayReports={isControllerOrDev(authRole)}
          onRequestDeleteStub={(stub) => setPayStubDeleteConfirm(stub)}
          deletingPayStubId={deletingPayStubId}
          markingPayStubId={markingPayStubId}
          generatingPayStubPerson={generatingPayStubPerson}
          showToast={showToast}
          onNavigateToHoursForReviewDate={navigateToHoursForReviewDate}
          onOpenHoursBreakdown={(name) => setDraftPayrollHoursBreakdownPerson(name)}
          catchUpCount={catchUpUnreportedCount}
          onOpenCatchUp={() => setCatchUpModalOpen(true)}
          pendingByPerson={draftPayrollPendingByPerson}
          isSalaryPerson={(person) => payConfig[person]?.is_salary ?? false}
          salaryWeek={(person) => salariedWeekOf(payConfig[person])}
        />
      )}

      {draftPayrollModalOpen && activeTab === 'pay_stubs' && canAccessPay && (
        <PayrollCatchUpModal
          open={catchUpModalOpen}
          onClose={() => setCatchUpModalOpen(false)}
          zIndex={Z_PEOPLE_PAY_MODAL + 50}
          rows={catchUpRows ?? []}
          loading={catchUpLoading}
          scannedFrom={catchUpScanFrom}
          payStubs={payStubs}
          payStubPaymentsByStubId={payStubPaymentsByStubId}
          payStubDeductionsByStubId={payStubDeductionsByStubId}
          payStubAdditionalByStubId={payStubAdditionalByStubId}
          generatingKey={catchUpGeneratingKey}
          markingPayStubId={markingPayStubId}
          onGenerateForWeek={generateCatchUpReport}
          onViewStub={(stub) => void viewPayStub(stub)}
          onRecordPayment={openPayStubMarkPaidModal}
          onOpenWeek={(weekStart, weekEnd) => {
            setPayStubPeriodStart(weekStart)
            setPayStubPeriodEnd(weekEnd)
            setCatchUpModalOpen(false)
          }}
          onExtendScan={extendCatchUpScan}
        />
      )}

      {draftPayrollHoursBreakdownPerson &&
      draftPayrollModalOpen &&
      activeTab === 'pay_stubs' &&
      canAccessPay ? (
        <DraftPayrollPersonHoursBreakdownModal
          open
          personName={draftPayrollHoursBreakdownPerson}
          periodStart={payStubPeriodStart}
          periodEnd={payStubPeriodEnd}
          hourlyWage={Number(payConfig[draftPayrollHoursBreakdownPerson]?.hourly_wage ?? 0)}
          isSalary={payConfig[draftPayrollHoursBreakdownPerson]?.is_salary ?? false}
          zIndex={Z_PEOPLE_DRAFT_PAYROLL_HOURS_BREAKDOWN}
          onClose={() => setDraftPayrollHoursBreakdownPerson(null)}
          onOpenDayEditor={(d) => handleDraftPayrollBreakdownOpenDayEditor(draftPayrollHoursBreakdownPerson, d)}
        />
      ) : null}

      {activeTab === 'hours' && canOpenHoursTab && (
        <>
        <div>
          {hoursTabLoading ? (
            <p style={{ color: 'var(--text-muted)' }}>Loading…</p>
          ) : (
          <>
          {error && <p style={{ color: 'var(--text-red-700)', marginBottom: '1rem' }}>{error}</p>}
          {hoursPhone ? (
            <PeopleHoursPhoneView
              view={hoursPhoneView}
              onView={setHoursPhoneView}
              viewer={{ role: authRole, isDev, canAccessPay, canAccessHours, canAccessVehicles, canAccessLicenses, canAccessContracts, readOnly: authReadOnly }}
              viewerUserId={authUser?.id ?? null}
              reloadKey={approvalsQueueReloadKey}
              onChanged={() => {
                loadAllClockSessionsRef.current?.()
                loadPeopleHoursRef.current?.()
                refreshPendingApprovalsCount()
              }}
              tools={hoursPayTools}
              onApproved={noteHoursApproved}
            />
          ) : null}
          {hoursPhone ? null : hoursPayTools}
          {canAccessPay && reviewHoursModalOpen ? (
            <ReviewHoursModal
              people={showPeopleForMatrix}
              initialPersonIndex={0}
              initialStartDate={hoursDateStart}
              initialEndDate={hoursDateEnd}
              hoursRowsForPerson={(p) =>
                peopleHours.filter((h) => h.person_name === p).map((h) => ({ work_date: h.work_date, hours: h.hours }))
              }
              canAddToJob={canAccessPay}
              canMarkReviewed={canAccessPay}
              onReviewedChange={() => {}}
              onClose={() => setReviewHoursModalOpen(false)}
            />
          ) : null}
          {/* On a phone the tab as it was — the clock strip, the grid with its day sheets, the sessions — is the third view (v2.3889): hidden, not unmounted, under the other two. */}
          <div style={hoursPhoneRest ? HOURS_TAB_SECTIONS_STACK : { display: 'none' }}>
          <div
            id="people-hours-sections-nav"
            data-pay-window
            role="navigation"
            aria-label="Hours sections"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '0.35rem',
              alignItems: 'center',
              justifyContent: 'center',
              width: '100%',
            }}
          >
            {canAccessHours ? (
              <button type="button" onClick={() => jumpToHoursTabSection('clockStrip')} style={{ padding: '0.25rem 0.55rem', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--bg-muted)', cursor: 'pointer', fontSize: '0.8125rem' }}>
                Clock strip
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => jumpToHoursTabSection('week')}
              style={{ padding: '0.25rem 0.55rem', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--bg-muted)', cursor: 'pointer', fontSize: '0.8125rem' }}
            >
              Week
            </button>
            {canAccessHours ? (
              <button type="button" onClick={() => jumpToHoursTabSection('grid')} style={{ padding: '0.25rem 0.55rem', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--bg-muted)', cursor: 'pointer', fontSize: '0.8125rem' }}>
                Hours grid
              </button>
            ) : null}
            {canAccessHours ? (
              <button type="button" onClick={() => jumpToHoursTabSection('sessions')} style={{ padding: '0.25rem 0.55rem', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--bg-muted)', cursor: 'pointer', fontSize: '0.8125rem' }}>
                Sessions
              </button>
            ) : null}
            {canAccessPay ? (
              <button type="button" onClick={() => jumpToHoursTabSection('dueSummaries')} style={{ padding: '0.25rem 0.55rem', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--bg-muted)', cursor: 'pointer', fontSize: '0.8125rem' }}>
                Due totals
              </button>
            ) : null}
            {canAccessPay ? (
              <button type="button" onClick={() => jumpToHoursTabSection('teams')} style={{ padding: '0.25rem 0.55rem', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--bg-muted)', cursor: 'pointer', fontSize: '0.8125rem' }}>
                Teams
              </button>
            ) : null}
          </div>
          {canAccessHours ? (
          <section id="people-hours-clock-strip" style={HOURS_TAB_SECTION_SHELL}>
            <div data-pay-window style={{ ...hoursTabSectionHeaderGap(hoursTabSectionsOpen.clockStrip), display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                aria-expanded={hoursTabSectionsOpen.clockStrip}
                onClick={() => setHoursTabSectionsOpen((p) => ({ ...p, clockStrip: !p.clockStrip }))}
                style={HOURS_TAB_SECTION_TOGGLE_BTN}
              >
                <span aria-hidden style={HOURS_TAB_SECTION_CHEVRON}>{hoursTabSectionsOpen.clockStrip ? '▼' : '▶'}</span>
                Currently clocked in
              </button>
              <button
                type="button"
                onClick={() => setMatchSessionsOpen(true)}
                aria-label="Match unassigned clock sessions to jobs and bids"
                style={{
                  marginLeft: 'auto',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.25rem 0.7rem',
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  borderRadius: 8,
                  cursor: 'pointer',
                  // Amber "needs sorting" voice when sessions are waiting; quiet outline at zero.
                  ...((unassignedSessionCount ?? 0) > 0
                    ? { border: '1px solid #f59e0b', background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)' }
                    : { border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-muted)' }),
                }}
              >
                Match sessions
                {(unassignedSessionCount ?? 0) > 0 ? (
                  <span style={{ background: '#d97706', color: '#fff', borderRadius: 999, padding: '0 0.45rem', fontSize: '0.71875rem', fontWeight: 800, lineHeight: 1.5 }}>
                    {unassignedSessionCount}
                  </span>
                ) : null}
              </button>
              <button
                type="button"
                onClick={() => setApprovalsQueueOpen(true)}
                aria-label="Open the hours approvals queue for every week"
                title="Every pending session, all weeks"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.25rem 0.7rem',
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  borderRadius: 8,
                  cursor: 'pointer',
                  ...((pendingApprovalsAllWeeks?.sessions ?? 0) > 0
                    ? { border: '1px solid #f59e0b', background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)' }
                    : { border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-muted)' }),
                }}
              >
                Approvals
                {(pendingApprovalsAllWeeks?.sessions ?? 0) > 0 ? (
                  <span style={{ background: '#d97706', color: '#fff', borderRadius: 999, padding: '0 0.45rem', fontSize: '0.71875rem', fontWeight: 800, lineHeight: 1.5 }}>
                    {pendingApprovalsAllWeeks?.sessions}
                  </span>
                ) : null}
              </button>
            </div>
            {hoursTabSectionsOpen.clockStrip ? <PeopleHoursDashboardClockStrip onSessionsChanged={() => loadAllClockSessionsRef.current?.()} addSessionPeople={addSessionPeople} minDateYmd={hoursFloorYmd} /> : null}
          </section>
          ) : null}
          <PeopleHoursWeekRange
            narrowViewport={narrowViewport}
            hoursDateStart={hoursDateStart}
            hoursDateEnd={hoursDateEnd}
            setHoursDateStart={setHoursDateStartClamped}
            setHoursDateEnd={setHoursDateEndClamped}
            shiftHoursWeek={shiftHoursWeek}
            minDateYmd={hoursFloorYmd}
          />
          {canAccessHours && (
          <>
          <section id="people-hours-grid" style={HOURS_TAB_SECTION_SHELL}>
            <div data-pay-window style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', ...hoursTabSectionHeaderGap(hoursTabSectionsOpen.grid) }}>
              <button
                type="button"
                aria-expanded={hoursTabSectionsOpen.grid}
                onClick={() => setHoursTabSectionsOpen((p) => ({ ...p, grid: !p.grid }))}
                style={HOURS_TAB_SECTION_TOGGLE_BTN}
              >
                <span aria-hidden style={HOURS_TAB_SECTION_CHEVRON}>{hoursTabSectionsOpen.grid ? '▼' : '▶'}</span>
                Hours grid
              </button>
              {canEditCrewJobs ? (
                <button
                  type="button"
                  onClick={() => setAlignHoursOpen(true)}
                  disabled={alignHoursQueueCount === 0}
                  title="Link this week's clock sessions that have no job or bid"
                  style={{
                    padding: '0.25rem 0.55rem',
                    border: '1px solid var(--border-strong)',
                    borderRadius: 4,
                    background: 'var(--bg-muted)',
                    cursor: alignHoursQueueCount === 0 ? 'not-allowed' : 'pointer',
                    fontSize: '0.8125rem',
                    color: alignHoursQueueCount === 0 ? 'var(--text-muted)' : undefined,
                  }}
                >
                  Align hours{alignHoursQueueCount > 0 ? ` (${alignHoursQueueCount})` : ''}
                </button>
              ) : null}
            </div>
            {hoursTabSectionsOpen.grid ? (
            <>
          {showPeopleForHours.length === 0 ? (
            <p style={{ color: 'var(--text-muted)' }}>{EMPTY_HOURS_ROSTER_MESSAGE}</p>
          ) : (
            <>
              <PeopleHoursGridJobHighlight
                selectedJobHighlight={selectedJobHighlight}
                setSelectedJobHighlight={setSelectedJobHighlight}
              />
              {selectedJobHighlight && jobHighlightPeople.size === 0 ? (
                <div style={{ marginBottom: '0.5rem' }}>
                  <EmptyState compact {...jobHighlightEmptyWords(() => setSelectedJobHighlight(null))} />
                </div>
              ) : null}
              <PeopleHoursPendingBanner
                summary={peopleHoursPendingSummary}
                canAccessHours={canAccessHours}
                canAccessPay={canAccessPay}
                onReviewApprove={() => setBulkApprovePendingOpen(true)}
                onOpenQueue={() => setApprovalsQueueOpen(true)}
                outsideWeekLine={pendingOutsideWeekLine}
                outsideWeekAloneLine={pendingOutsideWeekAloneLine}
              />
              <PeopleHoursGrid
                hoursTableScrollRef={hoursTableScrollRef}
                hoursGridFirstColW={hoursGridFirstColW}
                hoursDays={hoursDays}
                showPeopleForHours={showPeopleForHours}
                peopleHoursPendingByCellMap={peopleHoursPendingByCellMap}
                liveByCell={hoursGridLiveByCell}
                myTimeOpen={hoursMyTimeEditor != null}
                jobHighlightPeople={jobHighlightPeople}
                jobHighlightCells={jobHighlightCells}
                hoursFlashWorkDate={hoursFlashWorkDate}
                hoursFlashPersonName={hoursFlashPersonName}
                hoursDaysCorrect={hoursDaysCorrect}
                typedPendingSessionIds={typedPendingSessionIds}
                approvedClockHoursForCell={approvedClockHoursForCell}
                onTypedOverClockHours={onTypedOverClockHours}
                users={users}
                canEditCrewJobs={canEditCrewJobs}
                canAccessHours={canAccessHours}
                canAccessPay={canAccessPay}
                hasUnassignedCorrectDays={hasUnassignedCorrectDays}
                canEditHours={canEditHours}
                isCorrectDayMissingJob={isCorrectDayMissingJob}
                getHoursGridDisplayHours={getHoursGridDisplayHours}
                moveHoursRow={moveHoursRow}
                setHoursUnassignedModal={setHoursUnassignedModal}
                setHoursDayAuditModal={setHoursDayAuditModal}
                openHoursMyTimeForGridCell={openHoursMyTimeForGridCell}
                setPendingCellPopover={setPendingCellPopover}
                toggleHoursDayCorrect={toggleHoursDayCorrect}
                saveHours={saveHours}
                openManualHoursDraftFromBlur={openManualHoursDraftFromBlur}
                bidStripForCell={hoursBidStripForCell}
              />
            </>
          )}
            </>
            ) : null}
          </section>
          <PeopleHoursSessions
            open={hoursTabSectionsOpen.sessions}
            onToggle={() => setHoursTabSectionsOpen((p) => ({ ...p, sessions: !p.sessions }))}
            canAccessPay={canAccessPay}
            authUserId={authUser?.id}
            activeClockSessions={activeClockSessions}
            pendingApprovalClockSessions={pendingApprovalClockSessions}
            approvedClockSessions={approvedClockSessions}
            rejectedClockSessions={rejectedClockSessions}
            hoursClockSessionsSearch={hoursClockSessionsSearch}
            setHoursClockSessionsSearch={setHoursClockSessionsSearch}
            showSalariedWorkdaysHoursButton={showSalariedWorkdaysHoursButton}
            onOpenSalariedWorkdays={() => setSalariedWorkdaysModalOpen(true)}
            prefixMap={prefixMap}
            openHoursMyTimeFromSession={openHoursMyTimeFromSession}
            setEditClockSession={setEditClockSession}
            setError={setError}
            reloadSessions={() => loadAllClockSessionsRef.current?.()}
            reloadHours={() => loadPeopleHoursRef.current?.()}
            rejectedSectionOpen={rejectedSectionOpen}
            onToggleRejected={() => setRejectedSectionOpen((o) => !o)}
            bidDayOf={hoursBidDayOf}
          />
          </>
          )}
          {canAccessPay && (
          <div style={HOURS_TAB_SECTIONS_STACK}>
            <>
            {error && <p style={{ color: 'var(--text-red-700)', marginBottom: '1rem' }}>{error}</p>}
            <PeopleHoursDueSummaries
              open={hoursTabSectionsOpen.dueSummaries}
              onToggle={() => setHoursTabSectionsOpen((p) => ({ ...p, dueSummaries: !p.dueSummaries }))}
              teams={hoursTeams}
            />
            <PeopleHoursTeams
              open={hoursTabSectionsOpen.teams}
              onToggle={() => setHoursTabSectionsOpen((p) => ({ ...p, teams: !p.teams }))}
              canAccessPay={canAccessPay}
              showPeopleForMatrix={showPeopleForMatrix}
              teams={hoursTeams}
            />
            {canAccessPay && (
              <PeopleMergeDuplicatesBanner duplicates={mergeDuplicates} mergingPersonName={mergingPersonName} onMerge={handleMergeDuplicate} />
            )}
            </>
          </div>
          )}
          </div>
          </>
          )}
        </div>
        {canAccessHours ? (
          <SalariedWorkdaysBulkModal
            open={salariedWorkdaysModalOpen}
            onClose={() => setSalariedWorkdaysModalOpen(false)}
            payConfig={payConfig}
            users={users}
          />
        ) : null}
        </>
      )}

      {activeTab === 'employment' && canAccessPay && (
        <PeopleEmploymentTab
          users={users}
          authUserId={authUser?.id ?? null}
          payConfig={payConfig}
          payConfigById={payConfigById}
          payConfigDraft={payConfigDraft}
          payConfigOfficeWageDraft={payConfigOfficeWageDraft}
          payConfigSaving={payConfigSaving}
          salaryTemplateByPersonName={salaryTemplateByPersonName}
          onUpsertPayConfig={upsertPayConfig}
          onHourlyWageChange={updatePayConfigHourlyWage}
          onOfficeHourlyWageChange={updatePayConfigOfficeHourlyWage}
          onViewPayReport={(stub) => void viewPayStubInModal(stub)}
        />
      )}

      {activeTab === 'vehicles' && canAccessVehicles && (
        <PeopleVehiclesTab users={users} />
      )}

      {activeTab === 'housing' && canAccessPay && (
        <PeopleHousingTab users={users} />
      )}

      {activeTab === 'offsets' && canAccessPay && (
        <PeopleOffsetsTab
          people={people}
          users={users}
          payStubs={payStubs}
          payStubDeductionsByStubId={payStubDeductionsByStubId}
          payStubAdditionalByStubId={payStubAdditionalByStubId}
          loadPayStubs={loadPayStubs}
          archived={archivedRoster}
        />
      )}

      {activeTab === 'licenses' && canAccessLicenses && (
        <PeopleLicensesTab people={people} users={users} />
      )}

      {activeTab === 'contracts' && canAccessContracts && (
        <PeopleContractsTab
          people={people}
          users={users}
          archived={archivedRoster}
          canDeletePeopleContracts={canDeletePeopleContracts}
          currentUserId={authUser?.id ?? null}
          canUseFormStudio={isDev || canUseContractFormStudio(authRole)}
        />
      )}

      {activeTab === 'writeups' && canAccessContracts && authUser?.id ? (
        <WriteupsContractsSubTab
          users={users}
          userOptions={writeupUserSelectOptions}
          authUserId={authUser.id}
          isDev={isDev}
          myRole={authRole}
        />
      ) : null}

      {activeTab === 'scoreboard' && canSeeScoreboard && <PeopleScoreboardTab />}
      {activeTab === 'scores' && canSeeScoreboard && <PeopleScoresTab />}
      {/* 'hr' follows Scoreboard's pattern: no URL gate (isDev resolves async), render-site gated. */}
      {activeTab === 'hr' && isDev && <PeopleHrTab />}
      {/* 'person' (v2.2710): the Person Desk as a page; gate mirrors canOpenPersonDesk (office roles). */}
      {activeTab === 'person' && canOpenPersonDesk(authRole) && <PersonDeskPage />}
      {activeTab === 'review' && canSeeReview && (
        <PeopleReviewTab
          payConfig={payConfig}
          archived={archivedRoster}
          payRoster={payRoster}
          authUser={authUser}
          isDev={isDev}
          users={users}
          people={people}
          onOpenDayEditor={handleInlineOpenDayEditor}
          onDrilldownOpenChange={handleInlineDrilldownOpenChange}
          teamSummaryInlineRef={teamSummaryInlineRef}
          teamSummaryDataCacheRef={teamSummaryDataCacheRef}
          teamSummaryModalOpenRef={teamSummaryModalOpenRef}
          teamSummaryRefreshPendingRef={teamSummaryRefreshPendingRef}
          reviewHoursReopenAfterLoadRef={reviewHoursReopenAfterLoadRef}
          teamSummaryDrainTick={teamSummaryDrainTick}
          getDaysInRange={getDaysInRange}
        />
      )}

      {activeTab === 'feedback' && isDev && (
        <div>
          <TeamFeedbackDevSettingsBlock layout="standalone" />
        </div>
      )}

      {activeTab === 'day_book' && canSeeDayBook && (
        <PeopleDayBookTab authUserId={authUser?.id ?? null} authRole={authRole} canPickPerson={canPickDayBookPerson} memory={dayBookMemoryRef} />
      )}
      {activeTab === 'whos_where' && canSeeWhosWhere && <PeopleWhosWhereTab authRole={authRole} />}
      {activeTab === 'utilization' && canOpenHoursTab && <PeopleUtilizationTab authRole={authRole} authUserId={authUser?.id ?? null} />}
      {activeTab === 'spending' && canOpenSpending(authRole) && <PeopleSpendingTab canSeePayroll={canAccessPay} />}
      {activeTab === 'activity' && (
        <div>
          {!activityAccessResolved ? (
            <p style={{ color: 'var(--text-muted)' }}>Loading…</p>
          ) : canSeeActivityTab ? (
            <PeopleAppActivityPanel
              enabled={activityAccessResolved && canSeeActivity}
              canManageGrants={canManageActivityGrants(isDev, authRole)}
              users={users}
              authUserId={authUser?.id ?? null}
            />
          ) : null}
        </div>
      )}

      {/* v2.6789: every window this page opens sits on the desk's editor rung (DESK_EDITOR_Z, above the drawer's DESK_Z), so none is ever under the drawer. */}
      {formOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: DESK_EDITOR_Z, paddingTop: 'var(--app-top-chrome, 0px)' }} onClick={(e) => { if (e.target === e.currentTarget && !saving) closeForm() }}>
          <div role="dialog" aria-modal="true" aria-labelledby="roster-form-title" style={{ background: 'var(--surface)', padding: '1.25rem 1.5rem', borderRadius: 8, width: 'min(480px, 94vw)', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div>
              <h2 id="roster-form-title" style={{ margin: 0, fontSize: '1.125rem' }}>{editing ? 'Edit person' : 'Add to roster'}</h2>
              {!editing ? (
                <p style={{ margin: '0.25rem 0 0', fontSize: '0.8125rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                  A person with no login. Their hours, portal, paperwork and pay work from this alone. {isDev ? 'You can attach a login now, or later from their desk.' : 'A dev attaches a login later from their desk.'}
                </p>
              ) : null}
            </div>
            <form onSubmit={handleRosterFormSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {!editing && (
                <div>
                  <span style={{ display: 'block', marginBottom: 4, fontSize: '0.8125rem', fontWeight: 600 }}>They are a…</span>
                  <div role="radiogroup" aria-label="Kind" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
                    {KINDS.map((k) => (
                      <button
                        key={k}
                        type="button"
                        role="radio"
                        aria-checked={kind === k}
                        disabled={saving}
                        onClick={() => setKind(k)}
                        style={{ fontSize: '0.8125rem', fontWeight: 600, borderRadius: 999, padding: '0.15rem 0.65rem', cursor: 'pointer', fontFamily: 'inherit', border: kind === k ? '1px solid #2563eb' : '1px solid var(--border)', background: kind === k ? '#2563eb' : 'var(--surface)', color: kind === k ? '#fff' : 'var(--text-700)' }}
                      >
                        {KIND_LABELS[k].replace(/ies$/, 'y').replace(/s$/, '')}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <label htmlFor="p-name" style={{ display: 'block', marginBottom: 4, fontSize: '0.8125rem', fontWeight: 600 }}>Name *</label>
                <input id="p-name" type="text" value={name} onChange={(e) => setName(e.target.value)} required disabled={saving} autoFocus style={{ width: '100%', padding: '0.45rem' }} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                <div>
                  <label htmlFor="p-email" style={{ display: 'block', marginBottom: 4, fontSize: '0.8125rem', fontWeight: 600 }}>Email</label>
                  <input id="p-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={saving} style={{ width: '100%', padding: '0.45rem' }} />
                </div>
                <div>
                  <label htmlFor="p-phone" style={{ display: 'block', marginBottom: 4, fontSize: '0.8125rem', fontWeight: 600 }}>Phone</label>
                  <input id="p-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} disabled={saving} style={{ width: '100%', padding: '0.45rem' }} />
                </div>
              </div>
              <div>
                <label htmlFor="p-notes" style={{ display: 'block', marginBottom: 4, fontSize: '0.8125rem', fontWeight: 600 }}>Notes</label>
                <textarea id="p-notes" value={notes} onChange={(e) => setNotes(e.target.value)} disabled={saving} rows={2} style={{ width: '100%', padding: '0.45rem' }} />
              </div>
              {/* One person working for themselves, or a worker of a sub that is a company: the office says so on the sub's own file (punch list #457, call A). */}
              {editing && canBeIndividualContractor(kind) ? <IndividualContractorTick checked={individualContractor} onChange={setIndividualContractor} disabled={saving} /> : null}
              {!editing ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.8125rem' }}>
                  {isDev ? (
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }} title={email.trim() ? 'The login lands on this same person. They choose a password from the email.' : 'Needs an email'}>
                      <input type="checkbox" checked={rosterFormAttachLoginAfter && Boolean(email.trim())} disabled={saving || !email.trim()} onChange={(e) => setRosterFormAttachLoginAfter(e.target.checked)} />
                      Also attach a login (sends them a sign-in email)
                    </label>
                  ) : null}
                  {personDesk?.canOpen ? (
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <input type="checkbox" checked={rosterFormOpenDeskAfter} disabled={saving} onChange={(e) => setRosterFormOpenDeskAfter(e.target.checked)} />
                      Open their desk after saving
                    </label>
                  ) : null}
                </div>
              ) : null}
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button type="button" onClick={closeForm} disabled={saving}>Cancel</button>
                <button type="submit" disabled={saving} style={{ background: '#2563eb', color: '#fff', border: '1px solid #2563eb', borderRadius: 4, padding: '0.35rem 0.8rem', fontWeight: 600, cursor: saving ? 'not-allowed' : 'pointer' }}>
                  {saving ? 'Saving…' : editing ? 'Save' : `Add${name.trim() ? ` ${name.trim()}` : ''}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Punch list #313: a business card and an email footer for the team, and for one teammate. */}
      {teamCardsOpen ? <TeamCardsWindow reloadKey={teamCardsKey} onClose={() => setTeamCardsOpen(false)} onOpenCard={setCardFor} /> : null}
      {cardFor ? (
        <CardAndFooterWindow
          userId={cardFor.userId}
          name={cardFor.name}
          role={authUserRole as UserRole | null}
          onClose={() => {
            setCardFor(null)
            setTeamCardsKey((k) => k + 1)
          }}
        />
      ) : null}
      {editingUserNote && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: DESK_EDITOR_Z, paddingTop: 'var(--app-top-chrome, 0px)' }}>
          <div role="dialog" aria-modal="true" style={{ background: 'var(--surface)', padding: '1rem 2rem 2rem', borderRadius: 8, maxWidth: 500, width: '90%' }}>
            <h3 style={{ margin: '0 0 0.25rem 0', fontSize: '1.125rem' }}>Full name, title, and phone</h3>
            <p style={{ margin: '0 0 1rem 0', fontSize: '0.875rem', color: 'var(--text-muted)' }}>{editingUserNote.name}</p>
            <label
              style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, marginBottom: '0.35rem' }}
              htmlFor="editing-user-full-name-title"
            >
              Full name and title
            </label>
            <textarea
              id="editing-user-full-name-title"
              value={editingUserNote.notes}
              onChange={(e) => setEditingUserNote((prev) => (prev ? { ...prev, notes: e.target.value } : null))}
              rows={4}
              placeholder="e.g. Jane Doe, Journeyman Plumber"
              style={{ width: '100%', padding: '0.5rem', marginBottom: '0.75rem', resize: 'vertical' }}
              autoFocus
            />
            <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, marginBottom: '0.35rem' }} htmlFor="editing-user-phone">
              Phone
            </label>
            <input
              id="editing-user-phone"
              type="tel"
              value={editingUserNote.phone}
              onChange={(e) => setEditingUserNote((prev) => (prev ? { ...prev, phone: e.target.value } : null))}
              placeholder="Phone number"
              style={{ width: '100%', padding: '0.5rem', marginBottom: '1rem', boxSizing: 'border-box' }}
            />
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                onClick={async () => {
                  if (!editingUserNote) return
                  setUserNoteSaving(true)
                  setError(null)
                  const trimmedNotes = editingUserNote.notes.trim()
                  const trimmedPhone = editingUserNote.phone.trim()
                  const { error: err } = await supabase
                    .from('users')
                    .update({ notes: trimmedNotes || null, phone: trimmedPhone || null })
                    .eq('id', editingUserNote.id)
                  setUserNoteSaving(false)
                  if (err) setError(err.message)
                  else {
                    await loadPeople()
                    setEditingUserNote(null)
                  }
                }}
                disabled={userNoteSaving}
                style={{ padding: '0.5rem 1rem' }}
              >
                {userNoteSaving ? 'Saving...' : 'Save'}
              </button>
              <button type="button" onClick={() => setEditingUserNote(null)} disabled={userNoteSaving} style={{ padding: '0.5rem 1rem' }}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <MatchClockSessionsModal
        open={matchSessionsOpen}
        onClose={() => {
          setMatchSessionsOpen(false)
          refreshUnassignedSessionCount()
        }}
        onSessionsChanged={() => {
          refreshUnassignedSessionCount()
          loadAllClockSessionsRef.current?.()
          loadPeopleHoursRef.current?.()
        }}
      />

      {hoursUnassignedModal && canEditCrewJobs && (
        <HoursUnassignedModal
          personName={hoursUnassignedModal.personName}
          hoursDateStart={hoursDateStart}
          hoursDateEnd={hoursDateEnd}
          onClose={() => setHoursUnassignedModal(null)}
          onSaved={() => loadCrewJobsRef.current?.()}
          canEditCrewJobs={canEditCrewJobs}
        />
      )}

      {hoursDayAuditModal && (
        <PeopleHoursDayAuditModal
          personName={hoursDayAuditModal.personName}
          workDate={hoursDayAuditModal.workDate}
          onClose={() => setHoursDayAuditModal(null)}
          initialCrewRow={crewJobsByDatePerson[`${hoursDayAuditModal.workDate}:${hoursDayAuditModal.personName}`] ?? null}
          canEditCrewJobs={canEditCrewJobs}
          crewJobsByDatePerson={crewJobsByDatePerson}
          hoursDateStart={hoursDateStart}
          hoursDateEnd={hoursDateEnd}
          onCrewSaved={() => loadCrewJobsRef.current?.()}
          showToast={showToast}
        />
      )}

      {pendingCellPopover ? (
        <PeopleHoursPendingCellPopover
          entry={pendingCellPopover.entry}
          anchorEl={pendingCellPopover.anchorEl}
          authUserId={authUser?.id ?? null}
          canApprove={canAccessHours || canAccessPay}
          canReject={canAccessHours || canAccessPay}
          onClose={() => setPendingCellPopover(null)}
          onChanged={() => {
            loadAllClockSessionsRef.current?.()
            loadPeopleHoursRef.current?.()
          }}
          onApproved={noteHoursApproved}
          onError={(message) => setError(message)}
          onShowToast={(message, variant) => showToast?.(message, variant)}
          onOpenInMyTime={() =>
            openHoursMyTimeForGridCell(
              pendingCellPopover.entry.personName,
              pendingCellPopover.entry.workDate,
            )
          }
          bidDayOf={hoursBidDayOf}
        />
      ) : null}

      {approvalsQueueOpen ? (
        <PeopleHoursApprovalsQueueModal
          reloadKey={approvalsQueueReloadKey}
          authUserId={authUser?.id}
          startTypedOnly={approvalsQueueTypedOnly}
          startTypist={approvalsQueueTypist}
          onOpenDay={(day) => setHoursMyTimeEditor({ subjectUserId: day.userId, subjectDisplayName: day.personName, dateStr: day.workDate })}
          onClose={() => {
            setApprovalsQueueOpen(false)
            setApprovalsQueueTypedOnly(false)
            setApprovalsQueueTypist(null)
          }}
          onChanged={() => {
            loadAllClockSessionsRef.current?.()
            loadPeopleHoursRef.current?.()
            refreshPendingApprovalsCount()
          }}
          onApproved={noteHoursApproved}
          onEditSession={(s) => {
            setEditClockSession(s)
            setError(null)
          }}
        />
      ) : null}

      {bulkApprovePendingOpen ? (
        <PeopleHoursBulkApprovePendingModal
          pendingByCellMap={peopleHoursPendingByCellMap}
          payConfigFor={(name) => payConfig[name]}
          onClose={() => setBulkApprovePendingOpen(false)}
          onApproved={() => {
            loadAllClockSessionsRef.current?.()
            loadPeopleHoursRef.current?.()
            noteHoursApproved(null)
          }}
          onError={(message) => setError(message)}
          onShowToast={(message, variant) => showToast?.(message, variant)}
        />
      ) : null}

      {editClockSession && (
        <ClockSessionEditSplitModal
          session={{
            id: editClockSession.id,
            user_id: editClockSession.user_id,
            clocked_in_at: editClockSession.clocked_in_at,
            clocked_out_at: editClockSession.clocked_out_at,
            work_date: editClockSession.work_date,
            notes: editClockSession.notes,
            job_ledger_id: editClockSession.job_ledger_id,
            bid_id: editClockSession.bid_id,
            approved_at: editClockSession.approved_at,
          }}
          onClose={() => setEditClockSession(null)}
          onSaved={() => {
            loadAllClockSessionsRef.current?.()
            setApprovalsQueueReloadKey((k) => k + 1)
          }}
          showToast={showToast}
        />
      )}

      <PeopleHoursManualDraftEditor
        hoursManualDraftEditor={hoursManualDraftEditor}
        setHoursManualDraftEditor={setHoursManualDraftEditor}
        saveHours={saveHours}
        loadAllClockSessionsRef={loadAllClockSessionsRef}
        loadPeopleHoursRef={loadPeopleHoursRef}
      />

      {payStubViewModal && (
        <PayStubViewModal
          title={payStubViewModal.title}
          html={payStubViewModal.html}
          printOnOpen={payStubViewModal.printOnOpen}
          zIndex={Z_PEOPLE_PAY_MODAL_NESTED}
          onClose={() => setPayStubViewModal(null)}
        />
      )}

      {alignHoursOpen && (
        <PeopleHoursAlignModal
          sessions={alignHoursSessions}
          authUserId={authUser?.id}
          onOpenDayEditor={openHoursMyTimeFromSession}
          onClose={() => {
            setAlignHoursOpen(false)
            loadAllClockSessionsRef.current?.()
            loadPeopleHoursRef.current?.()
          }}
        />
      )}

      {hoursMyTimeEditor && (
        <DashboardMyTimeDayEditorModal
          dateStr={hoursMyTimeEditor.dateStr}
          sessions={[]}
          subjectUserId={hoursMyTimeEditor.subjectUserId}
          subjectDisplayName={hoursMyTimeEditor.subjectDisplayName}
          jobLabels={{}}
          bidLabels={{}}
          allowNcnsFromMyTime={hoursAllowNcnsFromMyTime}
          saveableRangeOverride={
            hoursMyTimeEditor.payrollOrigin
              ? {
                  start: hoursMyTimeEditor.payrollOrigin.periodStart,
                  end: hoursMyTimeEditor.payrollOrigin.periodEnd,
                }
              : hoursMyTimeEditor.saveableRange
          }
          onClose={() => {
            // Cancelling without saving: nothing changed, no Team Summary
            // refresh needed. Just clear the review-origin marker so a
            // subsequent unrelated open doesn't accidentally trigger a
            // re-open of the Hours drilldown.
            const payrollOrigin = hoursMyTimeEditor.payrollOrigin
            reviewHoursDayEditorPersonRef.current = null
            setHoursMyTimeEditor(null)
            // Draft Payroll origin: bring the Hours breakdown back (it was hidden while the
            // editor was open — its overlay z sits above the editor's).
            if (payrollOrigin) setDraftPayrollHoursBreakdownPerson(payrollOrigin.personName)
          }}
          onSaved={() => {
            const payrollOrigin = hoursMyTimeEditor.payrollOrigin
            const reopenPersonName = reviewHoursDayEditorPersonRef.current
            reviewHoursDayEditorPersonRef.current = null
            setHoursMyTimeEditor(null)
            loadAllClockSessionsRef.current?.()
            loadPeopleHoursRef.current?.()
            // Ledger upcoming-payroll data derives from clock sessions — refetch after any save.
            setLedgerUpcomingRefreshTick((n) => n + 1)
            if (payrollOrigin) {
              // Draft Payroll origin: explicit refresh — the hours-tab refreshers above are
              // gated to activeTab === 'hours' and the realtime clock-sessions handler only
              // reloads pending-approval counts, so the payroll totals would go stale.
              loadPeopleHours(payrollOrigin.periodStart, payrollOrigin.periodEnd)
              void loadHoursDaysCorrect(payrollOrigin.periodStart, payrollOrigin.periodEnd)
              void loadDraftPayrollPendingApprovals(payrollOrigin.periodStart, payrollOrigin.periodEnd)
              // Re-open the breakdown; the re-mount refetches fresh rows (people_hours was
              // resynced server-side by the save path).
              setDraftPayrollHoursBreakdownPerson(payrollOrigin.personName)
              return
            }
            // Review → Hours drilldown bridge: refresh the Team Summary
            // rows so the numbers reflect the save, then re-open the
            // Hours drilldown for the same person. After the new rows
            // commit, `openTeamSummaryWindow('inline')` calls
            // `teamSummaryInlineRef.openDrilldown(pn, 'hours')` and
            // clears the ref — see the early-return inline branch.
            if (reopenPersonName) {
              teamSummaryDataCacheRef.current = null
              teamSummaryModalOpenRef.current = false
              reviewHoursReopenAfterLoadRef.current = reopenPersonName
              setTeamSummaryDrainTick((n) => n + 1)
            }
          }}
          onLinkedSessionsUpdated={() => {
            loadAllClockSessionsRef.current?.()
            loadPeopleHoursRef.current?.()
            // Draft Payroll origin: Adjust times saves fire this path (closing the editor with no
            // dirty timeline changes then exits via onClose, not onSaved), so refresh the
            // payroll-period data here or the Draft Payroll rows stay stale behind the breakdown.
            const payrollOrigin = hoursMyTimeEditor.payrollOrigin
            if (payrollOrigin) {
              loadPeopleHours(payrollOrigin.periodStart, payrollOrigin.periodEnd)
              void loadHoursDaysCorrect(payrollOrigin.periodStart, payrollOrigin.periodEnd)
              void loadDraftPayrollPendingApprovals(payrollOrigin.periodStart, payrollOrigin.periodEnd)
            }
          }}
        />
      )}

    </div>
  )
}
