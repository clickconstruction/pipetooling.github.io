import { useState, useEffect, useRef, useMemo, useCallback, useSyncExternalStore, Suspense, Fragment, type CSSProperties } from 'react'
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { SIGN_OUT_WORDS, signOutHere } from '../lib/signOutReach'
import { activeUsersQuery } from '../lib/people/fetchActiveUsers'
import { useLedgerPrefixMap } from '../contexts/LedgerDisplayPrefixContext'
import { DEFAULT_BID_LEDGER_PREFIX } from '../lib/ledgerDisplayPrefixes'
import { useAuth } from '../hooks/useAuth'
import { useDashboardView } from '../hooks/useDashboardView'
import { canHaveShortDashboard, shortPageFor } from '../lib/dashboard/shortDashboard'
import { useIsDigitalTwin } from '../hooks/useIsDigitalTwin'
import type { UserRole } from '../hooks/useAuth'
import { EasterEggHost } from './FloatingEasterEgg'
import { useAssistantDispatchLanding } from '../hooks/useAssistantDispatchLanding'
import { useNavFitCollapse } from '../hooks/useNavFitCollapse'
import { useNavRowFit } from '../hooks/useNavRowFit'
import { NAV_ROW_GAP_REM, NAV_ROW_ICON_HOLD, NAV_ROW_TIGHT_GAP_REM, navRowPressGive } from '../lib/navRowFit'
import { useTheme } from '../contexts/ThemeContext'
import { useChecklistAddModal } from '../contexts/ChecklistAddModalContext'
import AddTaskShortcutBanner from './AddTaskShortcutBanner'
import { addTaskOfferPlace } from '../lib/phoneLayout/addTaskOffer'
import { CustomerWaitingBanner } from './CustomerWaitingBanner'
import { AppHealthStrip } from './AppHealthStrip'
import { useOutboxReplay } from '../hooks/useOutboxReplay'
import { useKeptBoxPhotos } from '../hooks/useKeptBoxPhotos'
import { CustomerWaitingProvider } from '../contexts/CustomerWaitingContext'
import AssistantReadyToBillBanner from './AssistantReadyToBillBanner'
import CustomerContactCardIcon from './icons/CustomerContactCardIcon'
import { RouteChunkBoundary } from './RouteChunkBoundary'
import { RouteLoadingFallback } from './RouteLoadingFallback'
import { consumePendingOpenAddTask } from '../lib/iosPwa'
import { loadAndApplyExtraJobAddressLocalities } from '../lib/jobAddressLocalitySettings'
import { loadAndApplyExtraTxCountyMappings } from '../lib/txCountySettings'
import { useDispatchTaskModal } from '../contexts/DispatchTaskModalContext'
import { useEstimatorTaskModal } from '../contexts/EstimatorTaskModalContext'
import ChecklistAddModal from './ChecklistAddModal'
import { PaintedMapHost } from './paintedMap/PaintedMapHost'
import { DevelopmentWindowHost } from './developments/DevelopmentWindowHost'
import DispatchTaskModal from './DispatchTaskModal'
import EstimatorTaskModal from './EstimatorTaskModal'
import { UserReviewModalOnDemand } from './UserReviewModalOnDemand'
import { UserReviewDeepLinkHandler } from './userReview/UserReviewDeepLinkHandler'
import { PersonDeskDrawerOnDemand } from './personDesk/PersonDeskDrawerOnDemand'
import { PersonDeskDeepLinkHandler } from './personDesk/PersonDeskDeepLinkHandler'
import { PersonQuickSheet } from './personDesk/PersonQuickSheet'
import NewCustomerModal from './NewCustomerModal'
import NewProjectModal from './NewProjectModal'
import EditProjectModal from './projects/EditProjectModal'
import EditCustomerModal from './EditCustomerModal'
import {
  PINNABLE_PATHS,
  pathToLabel,
  getTabFromPath,
  isPinnedIn,
  togglePinned,
  addPinForUser,
  getPinnedForUserFromSupabase,
  migrateLocalPinsToSupabase,
  type PinnedItem,
} from '../lib/pinnedTabs'
import { isPathAllowedForRole, layoutLeavesReaderHere } from '../lib/layoutRouteAccess'
import { recordNavClick, recordNavClickFromEvent } from '../lib/navClickTelemetry'
import { recordJobModeEnabledOncePerSession } from '../lib/jobModeTelemetry'
import DailyGoalsGateOverlay from './DailyGoalsGateOverlay'
import {
  HeaderGlobalSearchNavLayer,
  HeaderGlobalSearchOpenButton,
  HeaderGlobalSearchProvider,
} from './HeaderGlobalSearch'
import { useDailyGoalsGate } from '../contexts/DailyGoalsGateContext'
import { useAppActivityHeartbeat } from '../hooks/useAppActivityHeartbeat'
import { useBidActivityBeat } from '../hooks/useBidActivityBeat'
import { appActivityPageKey } from '../lib/appActivityPage'
import { bidInFrontKey, bidInFrontOf, bidWindowInFront, subscribeBidWindowInFront } from '../lib/bids/bidInFront'
import { hardReloadFromRoot } from '../lib/hardReload'
import { ReloadingScreen } from './ReloadingScreen'
import { askReloadOverWords } from '../lib/reloadOverWords'
import { prefetchDashboardPhase1 } from '../lib/dashboardPrefetch'
import { isAssistantLike, isSubcontractorLikeRole } from '../lib/subcontractorLikeRole'
import { canAccessBanking } from '../lib/bankingAccess'
import { doorsOnlyHeaderSearchEligible, fieldJobLookupEligible, headerSearchEligibleForRole } from '../lib/fieldJobLookup'
import { startDismissalSync, stopDismissalSync } from '../lib/dismissalSync'
import { canLeaveJobFieldReport } from '../lib/canLeaveJobFieldReport'
import { usePageMode } from '../hooks/usePageMode'
import { dispatchModeEligibleForRole } from '../lib/pageMode'
import { TASK_MODE_EXIT_CONTROL, taskModeBounceTarget } from '../lib/taskModeToggle'
import { TaskModeChip } from './TaskModeChip'
import { canOpenRoadmap } from '../lib/roadmapVisibility'
import { usePinModeEnabled } from '../hooks/usePinModeEnabled'
import {
  HEADER_ASK_ESTIMATING_LABEL,
  showHeaderNewBidButton,
  showEstimatorInboxButton,
  showHeaderTaskChecklistButton,
  showTaskDispatchButton,
} from '../lib/headerTaskDispatchEstimatorEligible'
import { impersonationExitDisplayLabel, impersonationExitPlacement, impersonationExitPressName, impersonationExitTitle } from '../lib/impersonationUiLabels'
import { ViewAsExitStrip } from './layout/ViewAsExitStrip'
import { AppTopBanner } from './layout/AppTopBanner'
import { UpdateLine } from './layout/UpdateLine'
import { GearModeList } from './layout/GearModeList'
import { ModeRow, ThreeThirdsIcon } from './layout/ModeRow'
import { MODE_ROW_HOME_ATTR, modeRowDrawnHere, modeRowLandingPath, modeRowPressWrites, modeRowThirdOn, type ModeRowThird } from '../lib/modeRow'
import { useFirstAssistantDispatchPhone } from '../hooks/useFirstAssistantDispatchPhone'
import {
  DISPATCH_MODE_PO_CHANGED_EVENT,
  dispatchModePoRoleAllowed as dispatchModePoRoleAllowed_,
  readDispatchModePoEnabled,
  resolveDispatchModePoEnabled,
  writeDispatchModePoEnabled,
} from '../lib/dispatchModePoToggle'
import { DispatchModeFooter, DispatchModeFooterLive, DISPATCH_MODE_FOOTER_HEIGHT_PX } from './dispatchMode/DispatchModeFooter'
import { APP_BOTTOM_CHROME_VAR, bottomChromeCss, pageBottomPaddingCss } from '../lib/bottomChrome'
import { PhoneDockMoreSheet, type PhoneDockModeRow } from './dispatchMode/PhoneDockMoreSheet'
import { PHONE_DOCK_CHANGED_EVENT, readPhoneDockSlotsRaw, resolveDockSlots, swapDockSlot, writePhoneDockSlots } from '../lib/phoneDock'
import { IMPERSONATION_CHROME_BUTTON_STYLE } from '../lib/impersonationSession'
import { leaveViewAsHere } from '../lib/impersonationExit'
import { useIsPartner } from '../hooks/useIsPartner'
import { BookOpen, Smartphone, Wrench } from 'lucide-react'
import { useModeRowAtOpen } from '../hooks/useModeRowAtOpen'
import { useNewPhoneLayout } from '../hooks/useNewPhoneLayout'
import { NEW_PHONE_LAYOUT_SWITCH_ARIA, NEW_PHONE_LAYOUT_SWITCH_LABEL, newPhoneLayoutSwitchTip, newPhoneLayoutTickShown } from '../lib/phoneLayout/newPhoneLayout'
import { PHONE_BAR_PAD_Y_PX, PHONE_BAR_PRESS_PX, phoneBarPageName, phoneBarPlan, type PhoneBarPress } from '../lib/phoneLayout/phoneBar'
import { PhoneBarPageNameContext } from '../contexts/PhoneBarPageNameContext'
import { PhoneBarGearRows } from './layout/PhoneBarGearRows'
import { MODE_ROW_SWITCH_LABEL, PIN_BAR_SWITCH_LABEL, TELL_THE_DEV_SWITCH_LABEL, switchRowAriaLabel, switchRowTip } from '../lib/gearSwitchWords'
import { GEAR_MODE_PRESS_CONTROL, GEAR_SECTION_LABELS, gearModesRows, gearPagesInOrder } from '../lib/gearMenuSections'
import { GearSectionLabel } from './layout/GearSectionLabel'
import { TellTheDevHeaderButton, TellTheDevRoot } from './tellTheDev/TellTheDevRoot'
import { ClockInAwayAsk } from './clock/ClockInAwayAsk'
import { footPadWithPillReach } from '../lib/tellTheDev/pillReach'
import { GearAnswerDot, NavRowLinkMenuRows, PeopleNavIcon, TellTheDevMenuRow } from './layout/NavRowMenuRows'
import { useFixMode } from '../hooks/useFixMode'
import { PartnerStatementNavLink } from './partner/PartnerStatementNavLink'
import { canOpenMessages } from '../lib/gc/access'
import { isOwnerOrDev } from '../lib/doorRoles'
import { isSisterPath } from '../lib/bridge/sisterPages'
import { canOpenMoneyfill } from '../lib/quickfill/closeWeekChip'
import { MessagesBadge } from './MessagesBadge'
import { JobsTagsBadge } from './JobsTagsBadge'
import { ChecklistTagsBadge } from './ChecklistTagsBadge'
import { ICON_BADGE_PLACE } from '../lib/navBadgeStyle'
import { SKY_UNDER_WORDS } from '../lib/skyUnderWords'
import { DESK_MARKS } from '../lib/messages/deskMarks'

const navStyle = ({ isActive }: { isActive: boolean }) => ({
  fontWeight: isActive ? 600 : undefined,
  textDecoration: isActive ? 'underline' : undefined,
})

const dropdownLinkStyle = ({ isActive }: { isActive: boolean }) => ({
  display: 'block' as const,
  padding: '0.5rem 1rem',
  textDecoration: isActive ? 'underline' : 'none',
  color: 'inherit',
  fontWeight: isActive ? 600 : undefined,
  borderBottom: '1px solid var(--chrome-border)',
})

const IMPERSONATION_KEY = 'impersonation_original'
/** One of the header's presses as a row of the gear menu's Pages group, each in its own place in the order. */
const GEAR_CUSTOMERS_ROW = ['customers'] as const
const GEAR_PEOPLE_ROW = ['people'] as const
/** A gear row's name with its icon: the two show-or-hide switches under the modes. */
// `nowrap`: the menu is as wide as its longest row, so a name with an icon widens it and never folds under its tick.
const SWITCH_ROW_NAME: CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: '0.35rem', whiteSpace: 'nowrap' }

/** The wrench as a row of the gear menu under the new phone layout: the gear wears its answer's dot. */
const WRENCH_IN_GEAR = ['wrench'] as const
/** A press of the phone's one-row top bar (the new phone layout): a 44 px square at least, its mark in the middle. */
const PHONE_BAR_PRESS: CSSProperties = { minWidth: PHONE_BAR_PRESS_PX, minHeight: PHONE_BAR_PRESS_PX, justifyContent: 'center' }
/** A coloured press of that bar, the green phone and Bid: its own look, 40 px tall and a press wide. */
const PHONE_BAR_COLOURED_PRESS: CSSProperties = { height: 40, minWidth: PHONE_BAR_PRESS_PX }

const HEADER_ACTION_BUTTON_HEIGHT = 'calc(1rem + 1.25em)'
// The height above and each press's icon are in em, so the type size is part of the size and lives here.
// A link takes the page's 1rem where a button takes 0.875rem, which drew the green phone bigger than its neighbours.
const HEADER_ACTION_BUTTON_FONT_SIZE = '0.875rem'

const headerActionButtonBase = {
  height: HEADER_ACTION_BUTTON_HEIGHT,
  fontSize: HEADER_ACTION_BUTTON_FONT_SIZE,
  boxSizing: 'border-box' as const,
  display: 'inline-flex' as const,
  alignItems: 'center' as const,
  justifyContent: 'center' as const,
  borderRadius: 4,
  cursor: 'pointer' as const,
  border: 'none' as const,
}

export default function Layout() {
  const navigate = useNavigate()
  const location = useLocation()
  const { user: authUser, role, profileName, estimatorProspectsAccess, readOnly } = useAuth()
  const isDigitalTwin = useIsDigitalTwin()
  // The outbox's one sender (punch list #163 PR 2): queued presses go out in order when the signal returns.
  const outboxReplay = useOutboxReplay(authUser?.id)
  // A box photo kept with no signal sends by itself (Take from a box).
  useKeptBoxPhotos(authUser?.id)
  // Partner nav (v2.2165): the Statement link shows only for accounts with a live partnership.
  const partnerNav = useIsPartner(role, authUser?.id)
  // My logbook is in the menu for every signed-in person (punch list #504, PR 4): it holds the places the app
  // keeps from their own clock presses, which are theirs to read whether or not the office showed the logbook.
  const showMyLogbook = Boolean(authUser?.id) && !isDigitalTwin
  const { theme, override: themeOverride, setOverride: setThemeOverride } = useTheme()
  useAppActivityHeartbeat(authUser?.id, appActivityPageKey(location.pathname, location.search))
  // The bids of the day (punch list #445): the bid in the Bids page's address, while the person is at work on it.
  // A bid open in the Bid window on the Bid Board or Followup counts too (#469, call W1): the page reports it.
  const bidWindowFront = useSyncExternalStore(subscribeBidWindowInFront, bidWindowInFront, bidWindowInFront)
  const bidInFront = bidInFrontOf(location.pathname, location.search, bidWindowFront)
  useBidActivityBeat(authUser?.id, bidInFront, bidInFrontKey(bidInFront))
  // T5-08 (X16): alert dismissals follow the person — mirror saves to the server, seed this device at sign-in.
  useEffect(() => {
    if (!authUser?.id) return
    void startDismissalSync(authUser.id)
    return () => stopDismissalSync()
  }, [authUser?.id])
  // One page mode at a time (`pageMode.ts`): Task Mode, Job Mode or Dispatch Mode, or none. The three
  // `…Enabled` values are what the menu ticks, so each is on only when the page is drawn in that mode,
  // and each setter switches to that mode or, off, back to the one stored under it.
  const pageMode = usePageMode(authUser?.id ?? null, role)
  const { job: jobModeEnabled, task: taskModeEnabled, dispatch: dispatchModeEnabled } = pageMode.ticks
  const setPageMode = pageMode.set
  const setJobModeEnabled = useCallback((next: boolean, source: 'gear' | 'card' = 'gear') => setPageMode('job', next, source), [setPageMode])
  const setTaskModeEnabled = useCallback((next: boolean) => setPageMode('task', next), [setPageMode])
  const setDispatchModeEnabled = useCallback((next: boolean) => setPageMode('dispatch', next), [setPageMode])
  // Job Mode's own toggle is role-aware (v2.2877): with nothing stored it is on for sub-like roles.
  const jobModeMenuEligible = canLeaveJobFieldReport(role)
  // Task Mode: checklist-only lens, any role.
  const taskModeActive = taskModeEnabled
  // The pin bar's switch (v2.1972; the row read Pin Mode until v2.8043): whether the page-bottom pin bar renders. Existing
  // pins (Dashboard quick bar, Settings management) work regardless.
  const [pinModeEnabled, setPinModeEnabled] = usePinModeEnabled(authUser?.id ?? null)
  // Tell the dev's switch (punch list #380; the row read Fix Mode until v2.8043): whether the wrench shows. On until this person switches it off here.
  const [fixModeEnabled, setFixModeEnabled] = useFixMode(authUser?.id ?? null)
  // Assistants and masters get Dispatch Mode ON by default (until they explicitly turn it off).
  // Staff only: every /dispatch-mode* tab is outside the superintendent allowlist, so offering
  // them the toggle rendered a footer of dead tabs (they keep /schedule-dispatch editing itself).
  const dispatchModeMenuEligible = dispatchModeEligibleForRole(role)
  const dispatchModeActive = dispatchModeEnabled

  // Org-added address-split cities (Stages/Billing rows, lien prefill) and
  // city→county extras (property legal panels) — hydrate once per session.
  useEffect(() => {
    if (!authUser?.id) return
    void loadAndApplyExtraJobAddressLocalities()
    void loadAndApplyExtraTxCountyMappings()
  }, [authUser?.id])

  // Assistants returning after a gap land on the schedule instead of the dashboard — one rule
  // (`assistantDispatchLanding.ts`): 5 minutes in Dispatch Mode, 1 hour on a phone otherwise,
  // and only from `/` or `/dashboard`, so a deep link is never bounced.
  useAssistantDispatchLanding(dispatchModeActive)
  const jobModeFooterActive = jobModeEnabled
  // Job Mode header "Contact:" row — the dispatch line phone plus the three task
  // buttons spelled out; falls back to the icon buttons (with the phone kept on
  // the left) when the viewport is too narrow to fit the labels.
  const jobModeContactPhone = useFirstAssistantDispatchPhone(jobModeFooterActive)
  // Dispatch Mode PO tab: gear-menu opt-in (only offered while Dispatch Mode is on);
  // tab itself is limited to the roles the PO-minting RPC allows.
  const [dispatchModePoStored, setDispatchModePoStored] = useState<boolean | null>(() =>
    readDispatchModePoEnabled(authUser?.id ?? null),
  )
  useEffect(() => {
    setDispatchModePoStored(readDispatchModePoEnabled(authUser?.id ?? null))
    const onChange = () => setDispatchModePoStored(readDispatchModePoEnabled(authUser?.id ?? null))
    window.addEventListener(DISPATCH_MODE_PO_CHANGED_EVENT, onChange)
    return () => window.removeEventListener(DISPATCH_MODE_PO_CHANGED_EVENT, onChange)
  }, [authUser?.id])
  const dispatchModePoRoleAllowed = dispatchModePoRoleAllowed_(role)
  // No explicit choice yet → the daily minters (assistants, master technicians) get the tab; dev opts in (v2.2903).
  const dispatchModePoEnabled = resolveDispatchModePoEnabled(dispatchModePoStored, role)
  const dispatchModePoTabActive = dispatchModeActive && dispatchModePoRoleAllowed && dispatchModePoEnabled
  const { gateOpen: dailyGoalsGateOpen } = useDailyGoalsGate()
  const [impersonating, setImpersonating] = useState(
    () => typeof window !== 'undefined' && !!localStorage.getItem(IMPERSONATION_KEY)
  )
  const [gearOpen, setGearOpen] = useState(false)
  /** Hard Reload was pressed and the page has not left yet (punch list #406): *Reloading…* stands over it. */
  const [reloadingNow, setReloadingNow] = useState(false)
  const gearRef = useRef<HTMLDivElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  // The current user's pins (unfiltered) — drives the pin button's pinned state. Loaded from
  // Supabase so pins sync across devices; refreshed on the pins-changed event + window focus.
  const [pins, setPins] = useState<PinnedItem[]>([])
  // Bid-scoped pins (v2.1335): on /bids with a bid selected (?bidId=), the Pin
  // button pins THAT bid's tab — the pin deep-links back to the exact bid.
  const pinBidId =
    location.pathname === '/bids' ? new URLSearchParams(location.search).get('bidId') : null
  const ledgerPrefixMap = useLedgerPrefixMap()
  /** "BP352"-style label for a bid pin; falls back to 'Bid' if the fetch fails. */
  const resolveBidPinLabel = useCallback(
    async (bidId: string): Promise<string> => {
      try {
        const { data } = await supabase
          .from('bids')
          .select('bid_number, service_type_id')
          .eq('id', bidId)
          .single()
        const num = (data?.bid_number ?? '').toString().trim()
        if (!num) return 'Bid'
        const prefix =
          (data?.service_type_id ? ledgerPrefixMap[data.service_type_id]?.bid : undefined) ??
          DEFAULT_BID_LEDGER_PREFIX
        return `${prefix}${num}`
      } catch {
        return 'Bid'
      }
    },
    [ledgerPrefixMap],
  )
  const [viewportNarrow, setViewportNarrow] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches
  )
  // The Modes rows this person's gear menu holds: the three as a list with one dot, at every width
  // (`gearModesRows`). On a phone the mode row shows only when the app opens, then shrinks into the gear
  // (punch list #433), so the list is the door from then on. The row's own switch, Modes at open, is the
  // phone's, and the Show group draws it where the row is drawn.
  const modeRowHere = modeRowDrawnHere(role, viewportNarrow)
  const gearModes = gearModesRows({ jobEligible: jobModeMenuEligible, dispatchEligible: dispatchModeMenuEligible })
  const [modeRowAtOpen, setModeRowAtOpen] = useModeRowAtOpen()
  // The desktop header's width varies by role (dev shows far more items than a
  // sub), so above the 640px floor we collapse based on whether the row
  // actually fits rather than a second fixed breakpoint.
  const navRef = useRef<HTMLElement | null>(null)
  // Content key: everything that changes how wide the desktop row is without
  // resizing the window. `role` is the big one — it is null on cold load and
  // flips ~0.5s later, bringing the rest of the links with it. Nothing here may
  // depend on `isMobile`, which is derived from this hook's own answer.
  const navContentKey = `${role ?? ''}|${impersonating ? 1 : 0}|${jobModeFooterActive ? 1 : 0}|${taskModeActive ? 1 : 0}`
  const navOverflowCollapsed = useNavFitCollapse(navRef, !viewportNarrow, navContentKey)
  const isMobile = viewportNarrow || navOverflowCollapsed
  const jobModeContactRowFits = jobModeFooterActive && !isMobile
  // The role dock (punch list #30, PR 1): on a phone with Dispatch Mode on, an assistant's bar
  // is her four (Jobs · Schedule · Quickfill · Inbox) plus More, and a long-press swaps a slot
  // per device (`phoneDock.ts`). Every other role keeps the fixed bar; the desktop keeps its
  // menus. While the dock is up the hamburger, the gear and the header's page icons hide —
  // the More sheet carries them.
  const [phoneDockRaw, setPhoneDockRaw] = useState<string | null>(() => readPhoneDockSlotsRaw(authUser?.id ?? null))
  useEffect(() => {
    const read = () => setPhoneDockRaw(readPhoneDockSlotsRaw(authUser?.id ?? null))
    read()
    window.addEventListener(PHONE_DOCK_CHANGED_EVENT, read)
    window.addEventListener('storage', read)
    return () => {
      window.removeEventListener(PHONE_DOCK_CHANGED_EVENT, read)
      window.removeEventListener('storage', read)
    }
  }, [authUser?.id])
  const phoneDockSlots = useMemo(() => resolveDockSlots(role, phoneDockRaw), [role, phoneDockRaw])
  const phoneDockActive = dispatchModeActive && isMobile && phoneDockSlots != null
  // The new phone layout (`lib/phoneLayout`): one tick per device, off until someone ticks it, and only ever on at a
  // phone's width. Off, every line below draws what it drew before the switch. On, the bars are drawn its way: the
  // Home Screen offer is a row of the Dashboard, the top bar is one row of 52 px or less with the page's name, and the
  // tabs stand at 52 px. `phoneBarOneRow` is that top bar. The role dock's row has no gear to take a press, so it keeps its own.
  const newPhoneLayout = useNewPhoneLayout()
  const phoneBars = newPhoneLayout.on
  const phoneBarOneRow = phoneBars && !phoneDockActive
  // The Home Screen offer for the Add Task icon: a phone draws it on the Dashboard alone, as a line or as the new layout's quiet row.
  const addTaskOffer = addTaskOfferPlace({ phoneBars, narrow: viewportNarrow, pathname: location.pathname })
  const newPhoneLayoutTick = Boolean(authUser?.id) && newPhoneLayoutTickShown({ role, stored: newPhoneLayout.stored, phoneWidth: viewportNarrow })
  // The phone's row is one line, always (`lib/navRowFit.ts`, the owner's ask of 2026-11-18): when it has no room
  // the wrench, then the people press, then the customers press become rows of the gear menu. The row is measured,
  // since what it holds differs by role and by mode. With the dock up there is no gear, so nothing moves.
  const navRowIconLinks = role != null && !isSubcontractorLikeRole(role) && role !== 'primary' && role !== 'superintendent' && !taskModeActive && !phoneDockActive
  const navRowHasCustomers = navRowIconLinks && !(isMobile && (role === 'dev' || role === 'master_technician'))
  const navRowHasPeople = navRowIconLinks && role !== 'estimator'
  const navRowHasWrench = isMobile && fixModeEnabled && !!authUser?.id
  const navRow = useNavRowFit(
    navRef,
    isMobile,
    // On the one-row bar none of the three is drawn in the row, so there is nothing to measure out of it.
    { wrench: navRowHasWrench && !phoneDockActive && !phoneBarOneRow, people: navRowHasPeople && !phoneBarOneRow, customers: navRowHasCustomers && !phoneBarOneRow },
    `${navContentKey}|${fixModeEnabled ? 1 : 0}|${phoneDockActive ? 1 : 0}|${partnerNav.isPartner ? 1 : 0}|${phoneBarOneRow ? 1 : 0}`,
  )
  const navRowGap = `${navRow.tight ? NAV_ROW_TIGHT_GAP_REM : NAV_ROW_GAP_REM}rem`
  // A person on Short (punch list #365, PR 4): the bar's Dashboard tab opens the short page, whichever mode is on.
  const dashboardViewForBar = useDashboardView(authUser?.id ?? null, role)
  const shortDashboardHome = dashboardViewForBar === 'short' && canHaveShortDashboard(role)
  // Job Mode, short (punch list #384): for a superintendent on Short, Job Mode's Dashboard tab is the way home too.
  const jobModeShortHome = dashboardViewForBar === 'short' && shortPageFor(role, true) === 'job_mode'
  const [phoneDockSheet, setPhoneDockSheet] = useState<{ open: boolean; swapIndex: number | null }>({ open: false, swapIndex: null })
  const closePhoneDockSheet = useCallback(() => setPhoneDockSheet({ open: false, swapIndex: null }), [])
  useEffect(() => {
    if (!phoneDockActive) closePhoneDockSheet()
  }, [phoneDockActive, closePhoneDockSheet])
  // Two presses, each named for what it ends (punch list #524): this device's session alone, or every device's.
  const signOutEverywhere = () => signOutHere('everywhere')
  const signOutThisDevice = () => signOutHere('device')
  // What a note to the dev says was on (punch list #380).
  const tellTheDevModes = useMemo(
    () => [jobModeFooterActive ? 'Job Mode' : '', dispatchModeActive ? 'Dispatch Mode' : '', taskModeActive ? 'Task Mode' : ''].filter(Boolean),
    [jobModeFooterActive, dispatchModeActive, taskModeActive],
  )
  // The More sheet's Modes rows: the gear menu's toggles, same gates, same handlers.
  const phoneDockModes: PhoneDockModeRow[] = !authUser?.id
    ? []
    : [
        ...(gearModes.job
          ? [{
              key: 'job',
              label: 'Job Mode',
              on: jobModeEnabled,
              onToggle: () => {
                const next = !jobModeEnabled
                if (next) recordJobModeEnabledOncePerSession(authUser?.id, role, 'gear')
                setJobModeEnabled(next, 'gear')
              },
            }]
          : []),
        ...(dispatchModeMenuEligible
          ? [{ key: 'dispatch', label: 'Dispatch Mode', on: dispatchModeEnabled, onToggle: () => setDispatchModeEnabled(!dispatchModeEnabled) }]
          : []),
        ...(dispatchModeActive && dispatchModePoRoleAllowed
          ? [{ key: 'po', label: 'PO tab', on: dispatchModePoEnabled, onToggle: () => writeDispatchModePoEnabled(authUser.id, !dispatchModePoEnabled) }]
          : []),
        ...(gearModes.task ? [{ key: 'task', label: 'Task Mode', on: taskModeEnabled, onToggle: () => setTaskModeEnabled(!taskModeEnabled) }] : []),
        // Not modes: each shows or hides one thing, so the sheet lists them under Show and each wears its thing's icon.
        { key: 'pin', label: PIN_BAR_SWITCH_LABEL, group: 'show', icon: <PinIcon filled={false} size={18} />, on: pinModeEnabled, onToggle: () => setPinModeEnabled(!pinModeEnabled) },
        { key: 'fix', label: TELL_THE_DEV_SWITCH_LABEL, group: 'show', icon: <Wrench size={18} strokeWidth={2.25} aria-hidden />, on: fixModeEnabled, onToggle: () => setFixModeEnabled(!fixModeEnabled) },
        // The mode row's switch, where the row is drawn: the dock has no gear, so the sheet holds it.
        ...(modeRowHere
          ? [{ key: 'modes-at-open', label: MODE_ROW_SWITCH_LABEL, group: 'show' as const, icon: <ThreeThirdsIcon size={18} />, on: modeRowAtOpen, onToggle: () => setModeRowAtOpen(!modeRowAtOpen) }]
          : []),
        // The new phone layout's tick: the dock has no gear, so the sheet is where a phone with it on switches it off.
        ...(newPhoneLayoutTick
          ? [{ key: 'phone-layout', label: NEW_PHONE_LAYOUT_SWITCH_LABEL, group: 'show' as const, icon: <Smartphone size={18} strokeWidth={2.25} aria-hidden />, on: newPhoneLayout.stored, onToggle: () => newPhoneLayout.setStored(!newPhoneLayout.stored) }]
          : []),
        { key: 'dark', label: 'Dark Mode', group: 'show', on: theme === 'dark', onToggle: () => setThemeOverride(theme === 'dark' ? 'light' : 'dark') },
      ]
  const [pinForUsers, setPinForUsers] = useState<Array<{ id: string; name: string; email: string; role: UserRole | null; estimatorProspectsAccess: boolean }>>([])
  const [pinForUserId, setPinForUserId] = useState('')
  const [pinForMessage, setPinForMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [pinForSaving, setPinForSaving] = useState(false)
  const [pinForOpen, setPinForOpen] = useState(false)
  const pinForRef = useRef<HTMLDivElement>(null)
  const checklistAddModal = useChecklistAddModal()
  const dispatchTaskModal = useDispatchTaskModal()
  const estimatorTaskModal = useEstimatorTaskModal()
  const dashboardPrefetchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Open the Add Task modal when launched via the /task home-screen shortcut (intent persisted
  // in localStorage so it survives the sign-in hard reload) or a ?addTask=1 deep link.
  const addTaskOpenHandledRef = useRef(false)
  useEffect(() => {
    if (addTaskOpenHandledRef.current) return
    if (!checklistAddModal) return
    const params = new URLSearchParams(location.search)
    const fromParam = params.get('addTask') === '1'
    const fromFlag = consumePendingOpenAddTask()
    if (!fromParam && !fromFlag) return
    addTaskOpenHandledRef.current = true
    checklistAddModal.openAddModal()
    if (fromParam) {
      params.delete('addTask')
      const qs = params.toString()
      navigate({ pathname: location.pathname, search: qs ? `?${qs}` : '' }, { replace: true })
    }
  }, [checklistAddModal, location.search, location.pathname, navigate])
  // Office roles get the full search; helpers + subcontractors get the read-only job
  // lookup (T5-01 / J28-F2) — jobs only, no money evidence, a card instead of Job Detail —
  // with the guides for their role; the estimator, primary and superintendent get the
  // pages, Settings cards and guides alone (go anywhere, punch list #181, PR 4).
  const fieldJobLookup = fieldJobLookupEligible(role, taskModeActive)
  const doorsOnlySearch = doorsOnlyHeaderSearchEligible(role, taskModeActive)
  const headerSearchEligible = headerSearchEligibleForRole(role, taskModeActive)
  // The new phone layout: this person's row as it is drawn today, press by press under each press's own gate below,
  // and where each one goes (`phoneBarPlan`). Null with the switch off, so the row is the row it was.
  const phoneBarNow = phoneBars
    ? phoneBarPlan(
        ([
          !isSubcontractorLikeRole(role) && !phoneDockActive && 'menu',
          !taskModeActive && role !== 'estimator' && 'home',
          !taskModeActive && partnerNav.isPartner && 'statement',
          !taskModeActive && headerSearchEligible && 'search',
          navRowHasWrench && 'tell-the-dev',
          jobModeFooterActive && jobModeContactPhone != null && 'call-office',
          showTaskDispatchButton(role) && !taskModeActive && 'task-dispatch',
          showEstimatorInboxButton(role) && !taskModeActive && 'ask-estimating',
          showHeaderTaskChecklistButton(role) && 'task',
          showHeaderNewBidButton(role, taskModeActive, location.pathname) && 'new-bid',
          navRowHasCustomers && 'customers',
          navRowHasPeople && 'people',
          !phoneDockActive && 'gear',
        ] as const).filter((p): p is PhoneBarPress => p !== false),
        // Job Mode's first tab opens the Dashboard, so home is that tab. Dispatch Mode's opens the Dispatch home.
        { dashboardTab: jobModeFooterActive },
      )
    : null
  /** A press of the row that is a row of the gear menu instead, under the new phone layout. */
  const inGearRows = (press: PhoneBarPress) => phoneBarNow != null && phoneBarNow.gearRows.includes(press)

  // Task Mode is a hard lens: whatever route the user lands on (post-login
  // default, deep link, stale bookmark), bounce to the checklist. The landing
  // is honest (Tier-2 #41): the TaskModeChip above the page says the mode is on
  // and carries the Exit; the gear toggle stays reachable too.
  useEffect(() => {
    if (!taskModeActive) return
    const to = taskModeBounceTarget(location.pathname)
    if (to) navigate(to, { replace: true })
  }, [taskModeActive, location.pathname, navigate])
  const exitTaskMode = useCallback(() => {
    recordNavClick(authUser?.id, role, TASK_MODE_EXIT_CONTROL, location.pathname)
    setTaskModeEnabled(false)
  }, [authUser?.id, role, location.pathname, setTaskModeEnabled])
  // A press in the gear menu's mode list. It goes through the mode row's own rule (`modeRow.ts`), so the
  // list on a desk and the row on a phone write the same values and land on the same page.
  const pickGearMode = useCallback(
    (third: ModeRowThird) => {
      setGearOpen(false)
      if (third === modeRowThirdOn(pageMode.mode)) return
      recordNavClick(authUser?.id, role, GEAR_MODE_PRESS_CONTROL, `#${third}`)
      if (third === 'job') recordJobModeEnabledOncePerSession(authUser?.id, role, 'gear')
      for (const write of modeRowPressWrites(third)) setPageMode(write.key, write.on, 'gear')
      const to = modeRowLandingPath(third, location.pathname)
      if (to) navigate(to)
    },
    [authUser?.id, role, pageMode.mode, setPageMode, location.pathname, navigate],
  )
  const navSearchOverlayBg = impersonating && isMobile ? 'var(--bg-amber-100)' : 'var(--chrome-bg)'

  const scheduleDashboardPrefetch = useCallback(() => {
    if (!authUser?.id) return
    if (dashboardPrefetchTimerRef.current) clearTimeout(dashboardPrefetchTimerRef.current)
    dashboardPrefetchTimerRef.current = setTimeout(() => {
      dashboardPrefetchTimerRef.current = null
      void prefetchDashboardPhase1(authUser.id)
    }, 150)
  }, [authUser?.id])

  useEffect(() => {
    return () => {
      if (dashboardPrefetchTimerRef.current) clearTimeout(dashboardPrefetchTimerRef.current)
    }
  }, [])

  useEffect(() => {
    const mql = window.matchMedia('(max-width: 640px)')
    const handler = () => setViewportNarrow(mql.matches)
    handler()
    mql.addEventListener('change', handler)
    return () => mql.removeEventListener('change', handler)
  }, [])

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (gearRef.current && !gearRef.current.contains(e.target as Node)) {
        setGearOpen(false)
      }
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
      if (pinForRef.current && !pinForRef.current.contains(e.target as Node)) {
        setPinForOpen(false)
      }
    }
    if (gearOpen || menuOpen || pinForOpen) {
      document.addEventListener('mousedown', handleClickOutside)
      return () => document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [gearOpen, menuOpen, pinForOpen])

  useEffect(() => {
    if (role == null) return
    // A site's link stays where it was opened (finding 1053): the Documents page says it is not for this login.
    if (!layoutLeavesReaderHere(role, location.pathname, location.search, estimatorProspectsAccess)) {
      navigate(role === 'estimator' ? '/bids' : '/dashboard', { replace: true })
    }
  }, [role, location.pathname, location.search, navigate, estimatorProspectsAccess])

  useEffect(() => {
    if (!authUser?.id) {
      setPins([])
      return
    }
    const uid = authUser.id
    let cancelled = false
    const load = async () => {
      const list = await getPinnedForUserFromSupabase(uid)
      if (!cancelled) setPins(list)
    }
    // One-time per device: lift any legacy localStorage pins into Supabase, then load.
    // Always load, even if the migration fails — never let it block first paint of the pins.
    void migrateLocalPinsToSupabase(uid).then(load, load)
    const handler = () => void load()
    window.addEventListener('pipetooling-pins-changed', handler)
    window.addEventListener('focus', handler)
    return () => {
      cancelled = true
      window.removeEventListener('pipetooling-pins-changed', handler)
      window.removeEventListener('focus', handler)
    }
  }, [authUser?.id])

  // Reload on bfcache restore during impersonation to avoid stale auth state
  useEffect(() => {
    const handler = (e: PageTransitionEvent) => {
      if (e.persisted && localStorage.getItem(IMPERSONATION_KEY)) {
        window.location.reload()
      }
    }
    window.addEventListener('pageshow', handler)
    return () => window.removeEventListener('pageshow', handler)
  }, [])

  // Intercept back during impersonation to avoid risky navigation
  useEffect(() => {
    if (!impersonating) return
    const handler = () => {
      navigate('/dashboard', { replace: true })
    }
    window.addEventListener('popstate', handler)
    return () => window.removeEventListener('popstate', handler)
  }, [impersonating, navigate])

  useEffect(() => {
    // Punch list #188 row 32 (v2.6753): pinning a page for a person is a leader's nudge, so the owner holds it with a dev.
    if (isOwnerOrDev(role)) {
      // Tier-2 #19 (J28-F10): "Pin for someone" offers live accounts only — no archived ghosts, no twins.
      activeUsersQuery('id, name, email, role, estimator_prospects_access', { includeDev: true, withLogin: true }).then(({ data }) => {
        const rows = (data ?? []) as Array<{ id: string; name: string; email: string; role: string | null; estimator_prospects_access: boolean | null }>
        const users = rows.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          role: (u.role ?? null) as UserRole | null,
          estimatorProspectsAccess: u.estimator_prospects_access ?? false,
        }))
        setPinForUsers(users)
        if (users.length > 0 && !pinForUserId) setPinForUserId(users[0]?.id ?? '')
      })
    }
  }, [role])

  async function handleBackToMyAccount() {
    setImpersonating(false)
    // The kernel puts the dev's session back or signs this browser out, and takes the flag off last.
    await leaveViewAsHere()
  }

  const impersonationExitLabel = useMemo(
    () => impersonationExitDisplayLabel(profileName, authUser?.email ?? null, { compact: isMobile }),
    [profileName, authUser?.email, isMobile],
  )
  // On a phone the way back has a line of its own above the header; at a desk it stays in the row (v2.7782).
  // `viewportNarrow`, not `isMobile`: a desk header that collapsed for want of room still has room for it.
  const impersonationExitWhere = impersonationExitPlacement(impersonating, viewportNarrow)
  const impersonationTooltipTitle = useMemo(
    () => impersonationExitTitle(profileName, authUser?.email ?? null),
    [profileName, authUser?.email],
  )

  const canShowMaterialsNav =
    !taskModeActive &&
    !isSubcontractorLikeRole(role) &&
    (role === null ||
      role === 'estimator' ||
      role === 'primary' ||
      role === 'dev' ||
      role === 'master_technician' ||
      isAssistantLike(role) ||
      role === 'superintendent')

  // Task Mode: the trimmed nav already carries the Checklist text link, so the
  // header icon duplicate hides with the rest of the icon cluster.
  const canShowChecklistNav =
    !taskModeActive &&
    (role === null ||
      role === 'dev' ||
      role === 'master_technician' ||
      isAssistantLike(role) ||
      role === 'estimator' ||
      role === 'primary' ||
      role === 'superintendent' ||
      isSubcontractorLikeRole(role))

  // Roadmap (Tier-2 #41): the RLS edit set — dev / master / assistant-like / primary — never under Task Mode.
  // Its door is the gear menu's row above Partnerships (v2.6258); the header lost the link.
  const canShowRoadmapNav = canOpenRoadmap(role, taskModeActive)

  const canShowMapNav =
    (role === 'dev' ||
      role === 'master_technician' ||
      isAssistantLike(role) ||
      role === 'estimator') &&
    !taskModeActive
  // The gear menu's Pages group: who gets which page is here, and the order is the kernel's (`gearMenuSections.ts`).
  // Customers and People are rows only where the phone's header had no room for them (`navRow.inMenu`); Materials,
  // Checklist and Map only on a phone, where the header carries no link to them.
  const gearPages = gearPagesInOrder({
    checklist: isMobile && canShowChecklistNav,
    calendar: !taskModeActive,
    materials: isMobile && canShowMaterialsNav,
    map: isMobile && canShowMapNav,
    customers: navRow.inMenu.includes('customers'),
    people: navRow.inMenu.includes('people'),
    documents:
      (role === 'estimator' ||
        role === 'primary' ||
        role === 'superintendent' ||
        role === null ||
        role === 'dev' ||
        role === 'master_technician' ||
        isAssistantLike(role)) &&
      !taskModeActive,
    banking: canAccessBanking(role) && !taskModeActive,
    roadmap: canShowRoadmapNav,
    partnerships: role === 'dev' && !taskModeActive,
  })

  const dashboardIcon = (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width="1em" height="1em" fill="currentColor" aria-hidden="true" style={{ verticalAlign: 'middle' }}>
      <path d="M298.2 72.6C310.5 61.2 329.5 61.2 341.7 72.6L432 156.3L432 144C432 126.3 446.3 112 464 112L496 112C513.7 112 528 126.3 528 144L528 245.5L565.8 280.6C575.4 289.6 578.6 303.5 573.8 315.7C569 327.9 557.2 336 544 336L528 336L528 512C528 547.3 499.3 576 464 576L176 576C140.7 576 112 547.3 112 512L112 336L96 336C82.8 336 71 327.9 66.2 315.7C61.4 303.5 64.6 289.5 74.2 280.6L298.2 72.6zM304 384C277.5 384 256 405.5 256 432L256 528L384 528L384 432C384 405.5 362.5 384 336 384L304 384z" />
    </svg>
  )
  const quickfillIcon = (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width="1em" height="1em" fill="currentColor" aria-hidden="true" style={{ verticalAlign: 'middle' }}>
      <path d="M305 151.1L320 171.8L335 151.1C360 116.5 400.2 96 442.9 96C516.4 96 576 155.6 576 229.1L576 231.7C576 343.9 436.1 474.2 363.1 529.9C350.7 539.3 335.5 544 320 544C304.5 544 289.2 539.4 276.9 529.9C203.9 474.2 64 343.9 64 231.7L64 229.1C64 155.6 123.6 96 197.1 96C239.8 96 280 116.5 305 151.1z" />
    </svg>
  )
  // Money-bill glyph (rounded rect with punched center + edge circles), same 640-grid style as the other nav icons.
  const moneyfillIcon = (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width="1em" height="1em" fill="currentColor" fillRule="evenodd" aria-hidden="true" style={{ verticalAlign: 'middle' }}>
      <path d="M96 128 L544 128 C579.3 128 608 156.7 608 192 L608 448 C608 483.3 579.3 512 544 512 L96 512 C60.7 512 32 483.3 32 448 L32 192 C32 156.7 60.7 128 96 128 Z M320 224 C267 224 224 267 224 320 C224 373 267 416 320 416 C373 416 416 373 416 320 C416 267 373 224 320 224 Z M128 296 C114.7 296 104 306.7 104 320 C104 333.3 114.7 344 128 344 C141.3 344 152 333.3 152 320 C152 306.7 141.3 296 128 296 Z M512 296 C498.7 296 488 306.7 488 320 C488 333.3 498.7 344 512 344 C525.3 344 536 333.3 536 320 C536 306.7 525.3 296 512 296 Z" />
    </svg>
  )
  // Compass glyph (v2.2723) — The Bridge, dev only. Same 640-grid style as the other nav icons.
  const bridgeIcon = (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width="1em" height="1em" fill="currentColor" fillRule="evenodd" aria-hidden="true" style={{ verticalAlign: 'middle' }}>
      <path d="M320 64 C178.6 64 64 178.6 64 320 C64 461.4 178.6 576 320 576 C461.4 576 576 461.4 576 320 C576 178.6 461.4 64 320 64 Z M320 128 C426 128 512 214 512 320 C512 426 426 512 320 512 C214 512 128 426 128 320 C128 214 214 128 320 128 Z M432 208 L272 272 L208 432 L368 368 Z M320 296 C333.3 296 344 306.7 344 320 C344 333.3 333.3 344 320 344 C306.7 344 296 333.3 296 320 C296 306.7 306.7 296 320 296 Z" />
    </svg>
  )
  // Flag glyph (Font Awesome flag) for the gear menu's Roadmap row (v2.6258).
  const roadmapIcon = (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 512" width="1em" height="1em" fill="currentColor" aria-hidden="true" style={{ verticalAlign: 'middle' }}>
      <path d="M64 32C64 14.3 49.7 0 32 0S0 14.3 0 32V64 368 480c0 17.7 14.3 32 32 32s32-14.3 32-32V352l64.3-16.1c41.1-10.3 84.6-5.5 122.5 13.4c44.2 22.1 95.5 24.8 141.7 7.4l34.7-13c12.5-4.7 20.8-16.6 20.8-30V66.1c0-23-24.2-38-44.8-27.7l-9.6 4.8c-46.3 23.2-100.8 23.2-147.1 0c-35.1-17.6-75.4-22-113.5-12.5L64 48V32z" />
    </svg>
  )
  // Handshake glyph (Font Awesome handshake-simple), same 640-grid style as the other nav icons.
  const partnershipsIcon = (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width="1em" height="1em" fill="currentColor" aria-hidden="true" style={{ verticalAlign: 'middle' }}>
      <path d="M300.9 149.2L184.3 278.8C179.7 283.9 179.9 291.8 184.8 296.7C215.3 327.2 264.8 327.2 295.3 296.7L327.1 264.9C331.3 260.7 336.6 258.4 342 258C348.8 257.4 355.8 259.7 361 264.9L537.6 440L608 384L608 96L496 160L472.2 144.1C456.4 133.6 437.9 128 418.9 128L348.5 128C347.4 128 346.2 128 345.1 128.1C328.2 129 312.3 136.6 300.9 149.2zM148.6 246.7L255.4 128L215.8 128C190.3 128 165.9 138.1 147.9 156.1L144 160L32 96L32 384L188.4 514.3C211.4 533.5 240.4 544 270.3 544L286 544L279 537C269.6 527.6 269.6 512.4 279 503.1C288.4 493.8 303.6 493.7 312.9 503.1L353.9 544.1L362.9 544.1C382 544.1 400.7 539.8 417.7 531.8L391 505C381.6 495.6 381.6 480.4 391 471.1C400.4 461.8 415.6 461.7 424.9 471.1L456.9 503.1L474.4 485.6C483.3 476.7 485.9 463.8 482 452.5L344.1 315.7L329.2 330.6C279.9 379.9 200.1 379.9 150.8 330.6C127.8 307.6 126.9 270.7 148.6 246.6z" />
    </svg>
  )
  const reviewIcon = (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width="1em" height="1em" fill="currentColor" aria-hidden="true" style={{ verticalAlign: 'middle' }}>
      <path d="M262.8 65.8C271.8 62.1 282.1 64.1 289 71L345 127C354.4 136.4 354.4 151.6 345 160.9L289 216.9C282.1 223.8 271.8 225.8 262.8 222.1C253.8 218.4 248 209.7 248 200L248 176L224 176C206.3 176 192 190.3 192 208L192 422.7C220.3 435 240 463.2 240 496C240 540.2 204.2 576 160 576C115.8 576 80 540.2 80 496C80 463.2 99.7 435 128 422.7L128 208C128 155 171 112 224 112L248 112L248 88C248 78.3 253.8 69.5 262.8 65.8zM456 144C456 157.3 466.7 168 480 168C493.3 168 504 157.3 504 144C504 130.7 493.3 120 480 120C466.7 120 456 130.7 456 144zM448 217.3C419.7 205 400 176.8 400 144C400 99.8 435.8 64 480 64C524.2 64 560 99.8 560 144C560 176.8 540.3 205 512 217.3L512 432C512 485 469 528 416 528L392 528L392 552C392 561.7 386.2 570.5 377.2 574.2C368.2 577.9 357.9 575.9 351 569L295 513C285.6 503.6 285.6 488.4 295 479.1L351 423.1C357.9 416.2 368.2 414.2 377.2 417.9C386.2 421.6 392 430.3 392 440L392 464L416 464C433.7 464 448 449.7 448 432L448 217.3zM136 496C136 509.3 146.7 520 160 520C173.3 520 184 509.3 184 496C184 482.7 173.3 472 160 472C146.7 472 136 482.7 136 496z" />
    </svg>
  )
  const bankingIcon = (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width="20" height="20" fill="currentColor" aria-hidden="true">
      <path d="M335.9 84.2C326.1 78.6 314 78.6 304.1 84.2L80.1 212.2C67.5 219.4 61.3 234.2 65 248.2C68.7 262.2 81.5 272 96 272L128 272L128 480L128 480L76.8 518.4C68.7 524.4 64 533.9 64 544C64 561.7 78.3 576 96 576L544 576C561.7 576 576 561.7 576 544C576 533.9 571.3 524.4 563.2 518.4L512 480L512 272L544 272C558.5 272 571.2 262.2 574.9 248.2C578.6 234.2 572.4 219.4 559.8 212.2L335.8 84.2zM464 272L464 480L400 480L400 272L464 272zM352 272L352 480L288 480L288 272L352 272zM240 272L240 480L176 480L176 272L240 272zM320 160C337.7 160 352 174.3 352 192C352 209.7 337.7 224 320 224C302.3 224 288 209.7 288 192C288 174.3 302.3 160 320 160z" />
    </svg>
  )
  const documentsIcon = (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width="20" height="20" fill="currentColor" aria-hidden="true">
      <path d="M264 112L376 112C380.4 112 384 115.6 384 120L384 160L256 160L256 120C256 115.6 259.6 112 264 112zM208 120L208 160L128 160C92.7 160 64 188.7 64 224L64 320L576 320L576 224C576 188.7 547.3 160 512 160L432 160L432 120C432 89.1 406.9 64 376 64L264 64C233.1 64 208 89.1 208 120zM576 368L384 368L384 384C384 401.7 369.7 416 352 416L288 416C270.3 416 256 401.7 256 384L256 368L64 368L64 480C64 515.3 92.7 544 128 544L512 544C547.3 544 576 515.3 576 480L576 368z" />
    </svg>
  )
  const materialsIcon = (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width="20" height="20" fill="currentColor" aria-hidden="true">
      <path d="M288 64L288 128C288 136.8 295.2 144 304 144L336 144C344.8 144 352 136.8 352 128L352 64L384 64C419.3 64 448 92.7 448 128L448 256C448 261.5 447.3 266.9 446 272L194 272C192.7 266.9 192 261.5 192 256L192 128C192 92.7 220.7 64 256 64L288 64zM384 576C372.8 576 362.2 573.1 353 568C362.5 551.5 368 532.4 368 512L368 384C368 363.6 362.5 344.5 353 328C362.2 322.9 372.7 320 384 320L416 320L416 384C416 392.8 423.2 400 432 400L464 400C472.8 400 480 392.8 480 384L480 320L512 320C547.3 320 576 348.7 576 384L576 512C576 547.3 547.3 576 512 576L384 576zM64 384C64 348.7 92.7 320 128 320L160 320L160 384C160 392.8 167.2 400 176 400L208 400C216.8 400 224 392.8 224 384L224 320L256 320C291.3 320 320 348.7 320 384L320 512C320 547.3 291.3 576 256 576L128 576C92.7 576 64 547.3 64 512L64 384z" />
    </svg>
  )
  const mapNavIcon = (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width="20" height="20" fill="currentColor" aria-hidden="true">
      <path d="M352 348.4C416.1 333.9 464 276.5 464 208C464 128.5 399.5 64 320 64C240.5 64 176 128.5 176 208C176 276.5 223.9 333.9 288 348.4L288 544C288 561.7 302.3 576 320 576C337.7 576 352 561.7 352 544L352 348.4zM328 160C297.1 160 272 185.1 272 216C272 229.3 261.3 240 248 240C234.7 240 224 229.3 224 216C224 158.6 270.6 112 328 112C341.3 112 352 122.7 352 136C352 149.3 341.3 160 328 160z" />
    </svg>
  )
  const checklistNavIcon = (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width="20" height="20" fill="currentColor" aria-hidden="true">
      <path d="M584 352C597.3 352 608 362.7 608 376L608 480C608 515.3 579.3 544 544 544L96 544C60.7 544 32 515.3 32 480L32 376C32 362.7 42.7 352 56 352C69.3 352 80 362.7 80 376L80 480C80 488.8 87.2 496 96 496L544 496C552.8 496 560 488.8 560 480L560 376C560 362.7 570.7 352 584 352zM448 96C483.3 96 512 124.7 512 160L512 384C512 419.3 483.3 448 448 448L192 448C156.7 448 128 419.3 128 384L128 160C128 124.7 156.7 96 192 96L448 96zM410.9 180.6C400.2 172.8 385.2 175.2 377.4 185.9L291.8 303.6L265.3 276.2C256.1 266.7 240.9 266.4 231.4 275.6C221.9 284.8 221.6 300 230.8 309.5L277.2 357.5C282.1 362.6 289 365.3 296.1 364.8C303.2 364.3 309.7 360.7 313.9 355L416.2 214.1C424 203.4 421.6 188.4 410.9 180.6z" />
    </svg>
  )
  const helpIcon = (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width="20" height="20" fill="currentColor" aria-hidden="true">
      <path d="M224 224C224 171 267 128 320 128C373 128 416 171 416 224C416 266.7 388.1 302.9 349.5 315.4C321.1 324.6 288 350.7 288 392L288 416C288 433.7 302.3 448 320 448C337.7 448 352 433.7 352 416L352 392C352 390.3 352.6 387.9 355.5 384.7C358.5 381.4 363.4 378.2 369.2 376.3C433.5 355.6 480 295.3 480 224C480 135.6 408.4 64 320 64C231.6 64 160 135.6 160 224C160 241.7 174.3 256 192 256C209.7 256 224 241.7 224 224zM320 576C342.1 576 360 558.1 360 536C360 513.9 342.1 496 320 496C297.9 496 280 513.9 280 536C280 558.1 297.9 576 320 576z" />
    </svg>
  )
  const calendarNavIcon = (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width="20" height="20" fill="currentColor" aria-hidden="true">
      <path d="M224 64C241.7 64 256 78.3 256 96L256 128L384 128L384 96C384 78.3 398.3 64 416 64C433.7 64 448 78.3 448 96L448 128L480 128C515.3 128 544 156.7 544 192L544 480C544 515.3 515.3 544 480 544L160 544C124.7 544 96 515.3 96 480L96 192C96 156.7 124.7 128 160 128L192 128L192 96C192 78.3 206.3 64 224 64zM160 304L160 336C160 344.8 167.2 352 176 352L208 352C216.8 352 224 344.8 224 336L224 304C224 295.2 216.8 288 208 288L176 288C167.2 288 160 295.2 160 304zM288 304L288 336C288 344.8 295.2 352 304 352L336 352C344.8 352 352 344.8 352 336L352 304C352 295.2 344.8 288 336 288L304 288C295.2 288 288 295.2 288 304zM432 288C423.2 288 416 295.2 416 304L416 336C416 344.8 423.2 352 432 352L464 352C472.8 352 480 344.8 480 336L480 304C480 295.2 472.8 288 464 288L432 288zM160 432L160 464C160 472.8 167.2 480 176 480L208 480C216.8 480 224 472.8 224 464L224 432C224 423.2 216.8 416 208 416L176 416C167.2 416 160 423.2 160 432zM304 416C295.2 416 288 423.2 288 432L288 464C288 472.8 295.2 480 304 480L336 480C344.8 480 352 472.8 352 464L352 432C352 423.2 344.8 416 336 416L304 416zM416 432L416 464C416 472.8 423.2 480 432 480L464 480C472.8 480 480 472.8 480 464L480 432C480 423.2 472.8 416 464 416L432 416C423.2 416 416 423.2 416 432z" />
    </svg>
  )

  function renderMobileHeaderLinks() {
    // The new phone layout's one-row bar: home where no tab is the Dashboard, then the page's name in words.
    // Search moves to the right end, and a partner's Statement is a row of the gear menu.
    if (phoneBarOneRow && phoneBarNow) {
      return (
        <>
          {phoneBarNow.bar.includes('home') ? (
            <NavLink
              to="/dashboard"
              style={{ display: 'inline-flex', alignItems: 'center', padding: '0.5rem', color: 'inherit', textDecoration: 'none', flexShrink: 0, ...PHONE_BAR_PRESS }}
              end
              title="Dashboard"
              aria-label="Dashboard"
              onPointerEnter={scheduleDashboardPrefetch}
            >
              {dashboardIcon}
            </NavLink>
          ) : null}
          <span
            data-phone-bar-page
            style={{ flex: '1 1 0', minWidth: 0, padding: '0 0.25rem', fontSize: '1.0625rem', fontWeight: 700, lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
          >
            {phoneBarPageName(location.pathname)}
          </span>
        </>
      )
    }
    if (taskModeActive) return null
    const iconLinkStyle = ({ isActive }: { isActive: boolean }) => ({
      display: 'inline-flex' as const,
      alignItems: 'center',
      padding: '0.5rem',
      color: 'inherit',
      textDecoration: 'none',
      ...(isActive && { borderBottom: '1px solid currentColor' }),
    })
    return (
      <span style={{ display: 'flex', gap: '0.25rem', alignItems: 'center' }}>
        {role !== 'estimator' ? (
          <NavLink
            to="/dashboard"
            style={iconLinkStyle}
            end
            title="Dashboard"
            aria-label="Dashboard"
            onPointerEnter={scheduleDashboardPrefetch}
          >
            {dashboardIcon}
          </NavLink>
        ) : null}
        {partnerNav.isPartner ? <PartnerStatementNavLink variant="icon" style={iconLinkStyle} /> : null}
        {headerSearchEligible && <HeaderGlobalSearchOpenButton placement="strip" isMobile={isMobile} />}
      </span>
    )
  }

  // The Bridge's mark is lit on the Bridge and on every sister page under its row of tabs (punch list #463, step 1).
  const bridgeMarkLit = isSisterPath(location.pathname)

  function renderNavLinks(onNavClick?: () => void, excludeHeaderLinks?: boolean) {
    const linkStyle = onNavClick ? dropdownLinkStyle : navStyle
    const dashboardContent = dashboardIcon
    if (taskModeActive) {
      // Task Mode has no other page, so its Checklist count holds job tags too (punch list #375).
      return (
        <NavLink to="/checklist" style={linkStyle} onClick={onNavClick}><span style={{ position: 'relative', display: 'inline-block' }}>Checklist<ChecklistTagsBadge kinds="both" /></span></NavLink>
      )
    }
    if (role === 'estimator') {
      return (
        <>
          {excludeHeaderLinks && onNavClick ? (
            <NavLink
              to="/dashboard"
              end
              onClick={onNavClick}
              onPointerEnter={scheduleDashboardPrefetch}
              title="Dashboard"
              aria-label="Dashboard"
              style={({ isActive }) => ({
                ...dropdownLinkStyle({ isActive }),
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.5rem 1rem',
                width: '100%',
                boxSizing: 'border-box',
              })}
            >
              {dashboardContent}
              Dashboard
            </NavLink>
          ) : null}
          {!excludeHeaderLinks && (
            <NavLink
              to="/dashboard"
              style={({ isActive }) => ({
                ...linkStyle({ isActive }),
                display: onNavClick ? 'flex' : 'inline-flex',
                alignItems: 'center',
                ...(onNavClick && { width: '100%', boxSizing: 'border-box' }),
              })}
              end
              onClick={onNavClick}
              onPointerEnter={scheduleDashboardPrefetch}
              title="Dashboard"
              aria-label="Dashboard"
            >
              {dashboardContent}
            </NavLink>
          )}
          {partnerNav.isPartner ? (
            onNavClick ? (
              <PartnerStatementNavLink variant="row" style={linkStyle} onClick={onNavClick} />
            ) : !excludeHeaderLinks ? (
              <PartnerStatementNavLink
                variant="icon"
                style={({ isActive }) => ({ ...linkStyle({ isActive }), display: 'inline-flex', alignItems: 'center' })}
              />
            ) : null
          ) : null}
          <NavLink to="/estimates" style={linkStyle} onClick={onNavClick}>Estimates</NavLink>
          <NavLink to="/bids" style={linkStyle} onClick={onNavClick}>Bids</NavLink>
          <NavLink to="/customers" style={linkStyle} onClick={onNavClick}>Customers</NavLink>
          {!readOnly && <NavLink to="/estimator-jobs" style={linkStyle} onClick={onNavClick}>My jobs</NavLink>}
          {estimatorProspectsAccess ? (
            <NavLink to="/prospects" style={linkStyle} onClick={onNavClick}>Prospects</NavLink>
          ) : (
            <NavLink to="/prospects?tab=permits" style={linkStyle} onClick={onNavClick}>Permits</NavLink>
          )}
          {canOpenMessages(role) && <NavLink to="/messages" style={linkStyle} onClick={onNavClick}><span style={{ position: 'relative', display: 'inline-block' }}>Messages<MessagesBadge /></span></NavLink>}
          {onNavClick ? <NavLink to="/checklist" style={linkStyle} onClick={onNavClick}>Checklist</NavLink> : null}
        </>
      )
    }
    if (role === 'primary' || role === null) {
      return (
        <>
          {!excludeHeaderLinks && (
            <NavLink
              to="/dashboard"
              style={({ isActive }) => ({ ...linkStyle({ isActive }), display: onNavClick ? 'flex' : 'inline-flex', alignItems: 'center', ...(onNavClick && { width: '100%', boxSizing: 'border-box' }) })}
              end
              onClick={onNavClick}
              onPointerEnter={scheduleDashboardPrefetch}
              title="Dashboard"
              aria-label="Dashboard"
            >
              {dashboardContent}
            </NavLink>
          )}
          <NavLink to="/estimates" style={linkStyle} onClick={onNavClick}>Estimates</NavLink>
          <NavLink to="/jobs" style={linkStyle} onClick={onNavClick}><span style={{ position: 'relative', display: 'inline-block' }}>Jobs<JobsTagsBadge /></span></NavLink>
          <NavLink to="/bids" style={linkStyle} onClick={onNavClick}>Bids</NavLink>
        </>
      )
    }
    return (
      <>
        {!excludeHeaderLinks && (role === 'dev' || role === 'master_technician' || isAssistantLike(role)) && (
          <NavLink to="/quickfill" style={({ isActive }) => ({ ...linkStyle({ isActive }), display: onNavClick ? 'flex' : 'inline-flex', alignItems: 'center', ...(onNavClick && { width: '100%', boxSizing: 'border-box' }) })} onClick={onNavClick} title="Quickfill" aria-label="Quickfill">
            {quickfillIcon}
          </NavLink>
        )}
        {!excludeHeaderLinks && canOpenMoneyfill(role) && (
          <NavLink to="/moneyfill" style={({ isActive }) => ({ ...linkStyle({ isActive }), display: onNavClick ? 'flex' : 'inline-flex', alignItems: 'center', ...(onNavClick && { width: '100%', boxSizing: 'border-box' }) })} onClick={onNavClick} title="Moneyfill" aria-label="Moneyfill">
            {moneyfillIcon}
          </NavLink>
        )}
        {!excludeHeaderLinks && isOwnerOrDev(role) && (
          <NavLink to="/people?tab=review" style={({ isActive }) => ({ ...linkStyle({ isActive }), display: onNavClick ? 'flex' : 'inline-flex', alignItems: 'center', ...(onNavClick && { width: '100%', boxSizing: 'border-box' }) })} onClick={onNavClick} title="Review" aria-label="Review">
            {reviewIcon}
          </NavLink>
        )}
        {!excludeHeaderLinks && isOwnerOrDev(role) && (
          <NavLink to="/bridge" style={() => ({ ...linkStyle({ isActive: bridgeMarkLit }), display: onNavClick ? 'flex' : 'inline-flex', alignItems: 'center', ...(onNavClick && { width: '100%', boxSizing: 'border-box' }) })} onClick={onNavClick} title="The Bridge" aria-label="The Bridge">
            {bridgeIcon}
          </NavLink>
        )}
        {!excludeHeaderLinks && (
          <NavLink
            to="/dashboard"
            style={({ isActive }) => ({ ...linkStyle({ isActive }), display: onNavClick ? 'flex' : 'inline-flex', alignItems: 'center', ...(onNavClick && { width: '100%', boxSizing: 'border-box' }) })}
            end
            onClick={onNavClick}
            onPointerEnter={scheduleDashboardPrefetch}
            title="Dashboard"
            aria-label="Dashboard"
          >
            {dashboardContent}
          </NavLink>
        )}
        {partnerNav.isPartner ? (
          onNavClick ? (
            <PartnerStatementNavLink variant="row" style={linkStyle} onClick={onNavClick} />
          ) : !excludeHeaderLinks ? (
            <PartnerStatementNavLink
              variant="icon"
              style={({ isActive }) => ({ ...linkStyle({ isActive }), display: 'inline-flex', alignItems: 'center' })}
            />
          ) : null
        ) : null}
        {!isSubcontractorLikeRole(role) && (
          <>
            {(role === 'dev' || role === 'master_technician' || isAssistantLike(role) || role === 'superintendent') && (
              <>
                <NavLink to="/estimates" style={linkStyle} onClick={onNavClick}>Estimates</NavLink>
                <NavLink to="/jobs" style={linkStyle} onClick={onNavClick}><span style={{ position: 'relative', display: 'inline-block' }}>Jobs<JobsTagsBadge /></span></NavLink>
              </>
            )}
            {(role === 'dev' || role === 'master_technician' || isAssistantLike(role) || role === 'superintendent') && (
              <NavLink
                to="/schedule-dispatch"
                style={({ isActive }) => ({
                  ...linkStyle({ isActive }),
                  ...(isAssistantLike(role) ? { fontWeight: 700 } : {}),
                })}
                onClick={onNavClick}
                title="Schedule"
                aria-label="Schedule"
              >
                Schedule
              </NavLink>
            )}
            {(role === 'dev' || role === 'master_technician' || isAssistantLike(role)) && (
              <>
                <NavLink to="/projects" style={linkStyle} onClick={onNavClick}>Projects</NavLink>
                <NavLink to="/bids" style={linkStyle} onClick={onNavClick}>Bids</NavLink>
                <NavLink to="/prospects" style={linkStyle} onClick={onNavClick}>Prospects</NavLink>
              </>
            )}
            {/* Messages in the header (residential R2): the GC office team, as `canOpenMessages` says. Its count (R7) is everyone waiting on us. */}
            {canOpenMessages(role) && <NavLink to="/messages" style={linkStyle} onClick={onNavClick}><span style={{ position: 'relative', display: 'inline-block' }}>Messages<MessagesBadge /></span></NavLink>}
            {role === 'superintendent' && (
              <>
                <NavLink to="/projects" style={linkStyle} onClick={onNavClick}>Projects</NavLink>
                <NavLink to="/bids" style={linkStyle} onClick={onNavClick}>Bids</NavLink>
              </>
            )}
            {role === 'master_technician' && onNavClick ? (
              <>
                <NavLink to="/checklist" style={linkStyle} onClick={onNavClick}><span style={{ position: 'relative', display: 'inline-block' }}>Checklist<ChecklistTagsBadge /></span></NavLink>
                <NavLink to="/customers" style={linkStyle} onClick={onNavClick}>Customers</NavLink>
                <NavLink to="/people" style={linkStyle} onClick={onNavClick}>People</NavLink>
              </>
            ) : null}
          </>
        )}
      </>
    )
  }

  const layoutBody = (
    // Customer Waiting (v2.3248): one app-wide subscription behind the banner slot
    // below and the Needs You item inside the Outlet. Inert for ineligible viewers.
    <CustomerWaitingProvider>
      <DailyGoalsGateOverlay />
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          minHeight: '100vh',
          // v2.2184: fixed page chrome (the Quickfill / Dashboard section dock) and windows read this to
          // sit ABOVE the Dispatch / Job mode footer instead of behind it. Set here, not on <main>, so
          // the Person desk and the header's windows, mounted outside <main>, read it too (v2.4380).
          // It is the footer's measured height (v2.8035), not 60 px plus the inset, which a phone with a
          // home indicator stands 10 px under.
          [APP_BOTTOM_CHROME_VAR as string]: bottomChromeCss(dispatchModeActive || jobModeFooterActive, DISPATCH_MODE_FOOTER_HEIGHT_PX),
          // The new phone layout: the header row's own room above and below, which the nav and the search bar over it
          // both read. 3 px with 44 px presses and the row's line is a 51 px bar. The status bar's inset still wins.
          ...(phoneBars ? { ['--app-nav-pad-y' as string]: `${PHONE_BAR_PAD_Y_PX}px` } : null),
        }}
        {...(dailyGoalsGateOpen ? { inert: true as const } : {})}
      >
      {/* The lines above the header (v2.8053): each is an `AppTopBanner`, a direct child here. The first one showing
          pays the phone's status bar, and the lines, the View-as strip and the header under it pay none.
          Under the new phone layout the Add Task offer is a quiet row of the Dashboard instead, mounted in <main> below. */}
      {/* The mode row (punch list #425): Task Mode, Dashboard and Job Mode, the first line of all. On a phone's Dashboard it takes no room: it is drawn over the top for five seconds when the app opens, then shrinks into the gear (#433). */}
      <ModeRow
        userId={authUser?.id ?? null}
        role={role}
        pathname={location.pathname}
        mode={pageMode.mode}
        setMode={setPageMode}
        onLand={(to) => navigate(to)}
        atOpen={modeRowAtOpen}
      />
      {/* Keyed by the role, which lands after the first draw, so the offer is decided once the role is known. */}
      {addTaskOffer === 'line' ? <AddTaskShortcutBanner key={role ?? 'no-role'} role={role} /> : null}
      {isDigitalTwin && (
        <AppTopBanner
          role="status"
          style={{
            background: 'var(--bg-violet-100)',
            borderBottom: '1px solid var(--border-violet)',
            color: 'var(--text-violet-800)',
            fontSize: '0.8125rem',
            textAlign: 'center',
          }}
        >
          🤖 <strong>DIGITAL TWIN — {(profileName ?? authUser?.email ?? 'unnamed').toString()}.</strong> Agent-operated account; its activity is tracked separately from people.
        </AppTopBanner>
      )}
      {readOnly && (
        <AppTopBanner
          role="status"
          style={{
            background: 'var(--bg-amber-100)',
            borderBottom: '1px solid #f59e0b',
            color: 'var(--text-amber-800)',
            fontSize: '0.8125rem',
            textAlign: 'center',
          }}
        >
          <strong>Training mode — read-only.</strong> Explore anything; clock in/out still works, but no other change will save until a dev, a controller or a pay-approved leader turns this off.
        </AppTopBanner>
      )}
      {/* Customer Waiting (v2.3248): a portal request is open and high — follows inbox members on every page. */}
      <CustomerWaitingBanner />
      {/* A new version is ready (v2.9297): a line in the page's flow, so it covers nothing. `UpdatePrompt` says when. */}
      <UpdateLine />
      {/* The way back from View as, on a phone (v2.7782): its own line above the header, never a press of the icon row. */}
      {impersonationExitWhere === 'strip' && (
        <ViewAsExitStrip label={impersonationExitLabel} title={impersonationTooltipTitle} onExit={handleBackToMyAccount} />
      )}
      <div className="appNavChrome">
      {/* The app-health strip (#183 PR 1, v2.6009): the chrome's first row, in flow above the nav; the slow line, Retry, No signal; since #163 PR 2 the queue's bar too. */}
      <AppHealthStrip onTryNow={outboxReplay.tryNow} />
      <nav
        ref={navRef}
        className="appNav"
        data-navtrack="top-nav"
        onClickCapture={(e) => recordNavClickFromEvent(authUser?.id, role, e)}
        style={{
          borderBottom: impersonating && isMobile ? '1px solid #f59e0b' : '1px solid var(--chrome-border)',
          background: impersonating && isMobile ? 'var(--bg-amber-100)' : undefined,
          display: 'flex',
          gap: navRowGap,
          alignItems: 'center',
        }}
      >
        {isMobile ? (
          // The one-row bar's left end holds the page's name, which takes what room is left and shortens before anything else.
          <div data-nav-row-left style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', ...(phoneBarOneRow ? { flex: '1 1 0', minWidth: 0 } : { flexShrink: 0 }) }}>
            {!isSubcontractorLikeRole(role) && !phoneDockActive && (
            <div ref={menuRef} style={{ position: 'relative' }}>
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                title="Menu"
                aria-expanded={menuOpen}
                aria-controls="mobile-nav"
                aria-label="Open menu"
                style={{
                  position: 'relative',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '0.5rem',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: 'inherit',
                  ...(phoneBarOneRow ? PHONE_BAR_PRESS : null),
                }}
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width="24" height="24" fill="currentColor" aria-hidden="true">
                  <path d="M96 160C96 142.3 110.3 128 128 128L512 128C529.7 128 544 142.3 544 160C544 177.7 529.7 192 512 192L128 192C110.3 192 96 177.7 96 160zM96 320C96 302.3 110.3 288 128 288L512 288C529.7 288 544 302.3 544 320C544 337.7 529.7 352 512 352L128 352C110.3 352 96 337.7 96 320zM544 480C544 497.7 529.7 512 512 512L128 512C110.3 512 96 497.7 96 480C96 462.3 110.3 448 128 448L512 448C529.7 448 544 462.3 544 480z" />
                </svg>
                {/* The Jobs count rides the menu button too (punch list #363), for the roles whose menu holds Jobs. */}
                {role !== 'helpers' ? <JobsTagsBadge onMenuButton /> : null}
              </button>
              {menuOpen && (
                <div
                  id="mobile-nav"
                  data-navtrack="mobile-menu"
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: '100%',
                    marginTop: 4,
                    background: 'var(--menu-bg)',
                    border: '1px solid var(--chrome-border)',
                    borderRadius: 8,
                    boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -2px rgba(0,0,0,0.1)',
                    minWidth: 160,
                    zIndex: 50,
                  }}
                >
                  {(role === 'dev' || role === 'master_technician' || isAssistantLike(role)) && (
                    <NavLink
                      to="/quickfill"
                      onClick={() => setMenuOpen(false)}
                      style={({ isActive }) => ({
                        ...dropdownLinkStyle({ isActive }),
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        padding: '0.5rem 1rem',
                        width: '100%',
                        boxSizing: 'border-box',
                      })}
                      title="Quickfill"
                      aria-label="Quickfill"
                    >
                      {quickfillIcon}
                      Quickfill
                    </NavLink>
                  )}
                  {canOpenMoneyfill(role) && (
                    <NavLink
                      to="/moneyfill"
                      onClick={() => setMenuOpen(false)}
                      style={({ isActive }) => ({
                        ...dropdownLinkStyle({ isActive }),
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        padding: '0.5rem 1rem',
                        width: '100%',
                        boxSizing: 'border-box',
                      })}
                      title="Moneyfill"
                      aria-label="Moneyfill"
                    >
                      {moneyfillIcon}
                      Moneyfill
                    </NavLink>
                  )}
                  {isOwnerOrDev(role) && (
                    <NavLink
                      to="/bridge"
                      onClick={() => setMenuOpen(false)}
                      style={() => ({
                        ...dropdownLinkStyle({ isActive: bridgeMarkLit }),
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        padding: '0.5rem 1rem',
                        width: '100%',
                        boxSizing: 'border-box',
                      })}
                      title="The Bridge"
                      aria-label="The Bridge"
                    >
                      {bridgeIcon}
                      Bridge
                    </NavLink>
                  )}
                  {(role === 'master_technician' || role === 'dev') && (
                    <NavLink
                      to="/people?tab=review"
                      onClick={() => setMenuOpen(false)}
                      style={({ isActive }) => ({
                        ...dropdownLinkStyle({ isActive }),
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        padding: '0.5rem 1rem',
                        width: '100%',
                        boxSizing: 'border-box',
                      })}
                      title="Review"
                      aria-label="Review"
                    >
                      {reviewIcon}
                      Review
                    </NavLink>
                  )}
                  {renderNavLinks(() => setMenuOpen(false), true)}
                  {role === 'dev' && (
                    <NavLink
                      to="/customers"
                      onClick={() => setMenuOpen(false)}
                      style={({ isActive }) => ({
                        ...dropdownLinkStyle({ isActive }),
                        display: 'block',
                        padding: '0.5rem 1rem',
                        width: '100%',
                        boxSizing: 'border-box',
                      })}
                      title="Customers"
                      aria-label="Customers"
                    >
                      Customers
                    </NavLink>
                  )}
                </div>
              )}
            </div>
            )}
            {renderMobileHeaderLinks()}
          </div>
        ) : (
          <span style={{ display: 'flex', alignItems: 'center', gap: '.9rem' }}>
            {renderNavLinks()}
          </span>
        )}
        {/* On a phone this end may be narrower than what it holds, so the way back from View as can shorten instead of the row breaking. */}
        {/* A tight row's coloured presses give up padding by what the row is still short (`navRowPressGive`), so the
            gear never leaves the screen: on a 320 px phone the Bids page's row was 9 px too long with its gaps closed. */}
        <span data-nav-row-right style={{ marginLeft: 'auto', display: 'flex', gap: navRowGap, alignItems: 'center', ...(isMobile && { minWidth: 0 }) }}>
          {/* Tell the dev (punch list #380): on a phone the wrench sits here, since nothing may float over Job Mode's bars.
              On a row with no room for it, it is the gear menu's first row instead (`lib/navRowFit.ts`). */}
          {navRowHasWrench && !navRow.inMenu.includes('wrench') && !inGearRows('tell-the-dev') && (
            <span data-nav-row-press="wrench" style={{ display: 'inline-flex', flexShrink: 0 }}>
              <TellTheDevHeaderButton />
            </span>
          )}
          {headerSearchEligible && <HeaderGlobalSearchOpenButton placement="toolbar" isMobile={isMobile} />}
          {/* The one-row bar (the new phone layout): Search is the first press of the right end, the same press as the strip's. */}
          {phoneBarOneRow && phoneBarNow?.bar.includes('search') ? <HeaderGlobalSearchOpenButton placement="strip" isMobile={isMobile} style={PHONE_BAR_PRESS} /> : null}
          {/* Job Mode: the three task buttons become a labeled "Contact:" row when the
              viewport fits; small viewports keep the icon buttons with a phone on the left. */}
          {jobModeContactRowFits && (
            <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-muted)' }}>
              Contact:
            </span>
          )}
          {jobModeFooterActive && jobModeContactPhone && (
            <a
              href={`tel:${jobModeContactPhone.telHref}`}
              title={`Call the office at ${jobModeContactPhone.display}`}
              aria-label={`Call the office at ${jobModeContactPhone.display}`}
              style={{
                ...headerActionButtonBase,
                ...navRowPressGive(navRow.tight),
                padding: '0.5rem 0.5rem',
                background: '#15803d',
                color: 'white',
                textDecoration: 'none',
                ...(phoneBarOneRow ? PHONE_BAR_COLOURED_PRESS : null),
              }}
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="1.25em" height="1.25em" fill="currentColor" aria-hidden="true" style={NAV_ROW_ICON_HOLD}>
                <path d="M164.9 24.6c-7.7-18.6-28-28.5-47.4-23.2L31.4 24.9C13.4 29.8 0 46.3 0 64C0 311.4 200.6 512 448 512c17.7 0 34.2-13.4 39.1-31.4l23.5-86.1c5.3-19.4-4.6-39.7-23.2-47.4l-96-40c-16.3-6.8-35.2-2.1-46.3 11.6L304.7 368C234.3 334.7 177.3 277.7 144 207.3L193.3 167c13.7-11.2 18.4-30 11.6-46.3l-40-96z" />
              </svg>
            </a>
          )}
          {showTaskDispatchButton(role) && !taskModeActive && jobModeContactRowFits && (
            <button
              type="button"
              onClick={() => dispatchTaskModal?.openDispatchModal()}
              title="Task Dispatch"
              aria-label="Task Dispatch"
              style={{
                ...headerActionButtonBase,
                padding: '0.5rem 0.75rem',
                // White on the deep sky (v2.6186), 5.93:1: white on #0ea5e9 read 2.77:1, and the owner likes white on blue.
                // Every sky press reads the same pair since v2.6196 (lib/skyUnderWords). The two desks' pairs and icons
                // are one record since v2.6507 (lib/messages/deskMarks), shared with the band on a New row on Messages.
                background: DESK_MARKS.dispatch.fill,
                color: DESK_MARKS.dispatch.ink,
                fontWeight: 600,
                fontSize: '0.875rem',
              }}
            >
              dispatch
            </button>
          )}
          {showEstimatorInboxButton(role) && !taskModeActive && jobModeContactRowFits && (
            <button
              type="button"
              onClick={() => estimatorTaskModal?.openEstimatorModal()}
              title={HEADER_ASK_ESTIMATING_LABEL}
              aria-label={HEADER_ASK_ESTIMATING_LABEL}
              style={{
                ...headerActionButtonBase,
                padding: '0.5rem 0.75rem',
                background: DESK_MARKS.estimating.fill,
                color: DESK_MARKS.estimating.ink,
                fontWeight: 600,
                fontSize: '0.875rem',
              }}
            >
              estimating
            </button>
          )}
          {showHeaderTaskChecklistButton(role) && jobModeContactRowFits && (
            <button
              type="button"
              onClick={() => checklistAddModal?.openAddModal()}
              title="Task"
              aria-label="Task"
              style={{
                ...headerActionButtonBase,
                padding: '0.5rem 0.75rem',
                background: '#2563eb',
                color: 'white',
                fontWeight: 600,
                fontSize: '0.875rem',
              }}
            >
              teammate
            </button>
          )}
          {showTaskDispatchButton(role) && !taskModeActive && !jobModeContactRowFits && !inGearRows('task-dispatch') && (
            <button
              type="button"
              onClick={() => dispatchTaskModal?.openDispatchModal()}
              title="Task Dispatch"
              aria-label="Task Dispatch"
              style={{
                ...headerActionButtonBase,
                ...navRowPressGive(navRow.tight),
                padding: '0.5rem 0.5rem',
                background: DESK_MARKS.dispatch.fill,
                color: DESK_MARKS.dispatch.ink,
              }}
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox={DESK_MARKS.dispatch.icon.viewBox} width="1.25em" height="1.25em" fill="currentColor" aria-hidden="true" style={NAV_ROW_ICON_HOLD}>
                <path d={DESK_MARKS.dispatch.icon.path} />
              </svg>
            </button>
          )}
          {showEstimatorInboxButton(role) && !taskModeActive && !jobModeContactRowFits && !inGearRows('ask-estimating') && (
            <button
              type="button"
              onClick={() => estimatorTaskModal?.openEstimatorModal()}
              title={HEADER_ASK_ESTIMATING_LABEL}
              aria-label={HEADER_ASK_ESTIMATING_LABEL}
              style={{
                ...headerActionButtonBase,
                ...navRowPressGive(navRow.tight),
                padding: '0.5rem 0.5rem',
                background: DESK_MARKS.estimating.fill,
                color: DESK_MARKS.estimating.ink,
              }}
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox={DESK_MARKS.estimating.icon.viewBox} width="1.25em" height="1.25em" fill="currentColor" aria-hidden="true" style={NAV_ROW_ICON_HOLD}>
                <path d={DESK_MARKS.estimating.icon.path} />
              </svg>
            </button>
          )}
          {showHeaderTaskChecklistButton(role) && !jobModeContactRowFits && !inGearRows('task') && (
            <button
              type="button"
              onClick={() => checklistAddModal?.openAddModal()}
              title="Task"
              aria-label="Task"
              style={{
                ...headerActionButtonBase,
                ...navRowPressGive(navRow.tight),
                padding: '0.5rem 0.5rem',
                background: '#2563eb',
                color: 'white',
                fontWeight: 500,
              }}
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width="1.25em" height="1.25em" fill="currentColor" aria-hidden="true" style={NAV_ROW_ICON_HOLD}>
                <path d="M530.8 134.1C545.1 144.5 548.3 164.5 537.9 178.8L281.9 530.8C276.4 538.4 267.9 543.1 258.5 543.9C249.1 544.7 240 541.2 233.4 534.6L105.4 406.6C92.9 394.1 92.9 373.8 105.4 361.3C117.9 348.8 138.2 348.8 150.7 361.3L252.2 462.8L486.2 141.1C496.6 126.8 516.6 123.6 530.9 134z" />
              </svg>
            </button>
          )}
          {showHeaderNewBidButton(role, taskModeActive, location.pathname) && (
            <button
              type="button"
              onClick={() => navigate('/bids?new=true')}
              title="New Bid"
              aria-label="New Bid"
              style={{
                ...headerActionButtonBase,
                ...navRowPressGive(navRow.tight),
                padding: '0.5rem 1rem',
                background: '#2563eb',
                color: 'white',
                fontWeight: 500,
                ...(phoneBarOneRow ? PHONE_BAR_COLOURED_PRESS : null),
              }}
            >
              Bid
            </button>
          )}
          <span data-navtrack="icon-cluster" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.125rem' }}>
            {canShowMapNav && !isMobile && (
              <NavLink
                to="/map"
                style={({ isActive }) => ({
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: '0.5rem',
                  color: 'inherit',
                  textDecoration: 'none',
                  ...(isActive && { borderBottom: '1px solid currentColor' }),
                })}
                title="Map"
                aria-label="Map"
              >
                {mapNavIcon}
              </NavLink>
            )}
            {canShowMaterialsNav && !isMobile && (
              <NavLink
                to="/materials"
                style={({ isActive }) => ({
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: '0.5rem',
                  color: 'inherit',
                  textDecoration: 'none',
                  ...(isActive && { borderBottom: '1px solid currentColor' }),
                })}
                title="Materials"
                aria-label="Materials"
              >
                {materialsIcon}
              </NavLink>
            )}
          {canShowChecklistNav && !isMobile && (
          <NavLink
            to="/checklist"
            style={({ isActive }) => ({
              display: 'inline-flex',
              alignItems: 'center',
              padding: '0.5rem',
              color: 'inherit',
              textDecoration: 'none',
              ...(isActive && { borderBottom: '1px solid currentColor' }),
            })}
            title="Checklist"
            aria-label="Checklist"
          >
            {/* The count of tagged task notes rides the icon (punch list #375), as the Jobs count rides its word. */}
            <span style={{ position: 'relative', display: 'inline-flex' }}>
              {checklistNavIcon}
              <ChecklistTagsBadge style={{ top: '-0.6rem', right: '-0.7rem' }} />
            </span>
          </NavLink>
          )}
          {navRowIconLinks && (
            <>
              {navRowHasCustomers && !navRow.inMenu.includes('customers') && !inGearRows('customers') && (
                <NavLink
                  to="/customers"
                  data-nav-row-press="customers"
                  style={({ isActive }) => ({
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: '0.5rem',
                    color: 'inherit',
                    textDecoration: 'none',
                    ...(isActive && { borderBottom: '1px solid currentColor' }),
                  })}
                  title="Customers"
                  aria-label="Customers"
                >
                  <CustomerContactCardIcon size={20} />
                </NavLink>
              )}
              {navRowHasPeople && !navRow.inMenu.includes('people') && !inGearRows('people') && (
                <NavLink
                  to="/people"
                  data-nav-row-press="people"
                  style={({ isActive }) => ({
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: '0.5rem',
                    color: 'inherit',
                    textDecoration: 'none',
                    ...(isActive && { borderBottom: '1px solid currentColor' }),
                  })}
                  title="People"
                  aria-label="People"
                >
                  <PeopleNavIcon />
                </NavLink>
              )}
            </>
          )}
            {!phoneDockActive && (
            <div ref={gearRef} style={{ position: 'relative' }}>
            {/* The mode row shrinks into this press when it leaves (`MODE_ROW_HOME_ATTR`), so a person sees where the modes are kept. */}
            <button
              type="button"
              onClick={() => setGearOpen((o) => !o)}
              title="Settings"
              {...{ [MODE_ROW_HOME_ATTR]: '' }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '0.5rem',
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                color: 'inherit',
                ...(phoneBarOneRow ? PHONE_BAR_PRESS : null),
              }}
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width="20" height="20" fill="currentColor" aria-hidden="true">
                <path d="M259.1 73.5C262.1 58.7 275.2 48 290.4 48L350.2 48C365.4 48 378.5 58.7 381.5 73.5L396 143.5C410.1 149.5 423.3 157.2 435.3 166.3L503.1 143.8C517.5 139 533.3 145 540.9 158.2L570.8 210C578.4 223.2 575.7 239.8 564.3 249.9L511 297.3C511.9 304.7 512.3 312.3 512.3 320C512.3 327.7 511.8 335.3 511 342.7L564.4 390.2C575.8 400.3 578.4 417 570.9 430.1L541 481.9C533.4 495 517.6 501.1 503.2 496.3L435.4 473.8C423.3 482.9 410.1 490.5 396.1 496.6L381.7 566.5C378.6 581.4 365.5 592 350.4 592L290.6 592C275.4 592 262.3 581.3 259.3 566.5L244.9 496.6C230.8 490.6 217.7 482.9 205.6 473.8L137.5 496.3C123.1 501.1 107.3 495.1 99.7 481.9L69.8 430.1C62.2 416.9 64.9 400.3 76.3 390.2L129.7 342.7C128.8 335.3 128.4 327.7 128.4 320C128.4 312.3 128.9 304.7 129.7 297.3L76.3 249.8C64.9 239.7 62.3 223 69.8 209.9L99.7 158.1C107.3 144.9 123.1 138.9 137.5 143.7L205.3 166.2C217.4 157.1 230.6 149.5 244.6 143.4L259.1 73.5zM320.3 400C364.5 399.8 400.2 363.9 400 319.7C399.8 275.5 363.9 239.8 319.7 240C275.5 240.2 239.8 276.1 240 320.3C240.2 364.5 276.1 400.2 320.3 400z" />
              </svg>
            </button>
            {/* On a phone the Checklist link is inside this menu, so its count rides the button too (punch list #375). */}
            {isMobile && canShowChecklistNav ? <ChecklistTagsBadge style={ICON_BADGE_PLACE} /> : null}
            {/* The wrench's answer dot rides the gear too while the wrench is one of its rows. */}
            <GearAnswerDot inMenu={inGearRows('tell-the-dev') ? WRENCH_IN_GEAR : navRow.inMenu} />
            {gearOpen && (
              <div
                data-navtrack="gear-menu"
                style={{
                  position: 'absolute',
                  right: 0,
                  top: '100%',
                  marginTop: 4,
                  background: 'var(--menu-bg)',
                  border: '1px solid var(--chrome-border)',
                  borderRadius: 8,
                  boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -2px rgba(0,0,0,0.1)',
                  minWidth: 168,
                  zIndex: 50,
                  // A label's grey strip may be the first row: keep it inside the rounded corners.
                  overflow: 'hidden',
                  // The one-row bar's menu holds the presses that left the row, so it is longer: it scrolls inside the
                  // screen, clear of the bars at the foot, where the rows under them could only be reached by scrolling the page.
                  ...(phoneBarOneRow ? { maxHeight: `calc(100dvh - 5.5rem - ${pageBottomPaddingCss()})`, overflowY: 'auto' as const, overscrollBehavior: 'contain' as const } : null),
                }}
              >
                {/* The new phone layout: the presses that left the one-row bar, each a named row in the row's own order. */}
                {phoneBarNow && phoneBarNow.gearRows.length > 0 ? (
                  <PhoneBarGearRows
                    rows={phoneBarNow.gearRows}
                    onClose={() => setGearOpen(false)}
                    onTaskDispatch={() => dispatchTaskModal?.openDispatchModal()}
                    onAskEstimating={() => estimatorTaskModal?.openEstimatorModal()}
                    onTask={() => checklistAddModal?.openAddModal()}
                  />
                ) : null}
                <TellTheDevMenuRow inMenu={navRow.inMenu} onClose={() => setGearOpen(false)} />
                {/* The menu reads in groups, each under its label (`gearMenuSections.ts`). Modes change the page. */}
                {authUser?.id && gearModes.label && <GearSectionLabel label={GEAR_SECTION_LABELS.modes} />}
                {/* The three modes as a list with one dot (`GearModeList`), at every width. */}
                {authUser?.id ? <GearModeList rows={gearModes.list} on={modeRowThirdOn(pageMode.mode)} onPick={pickGearMode} /> : null}
                {dispatchModeMenuEligible && authUser?.id && (
                  <button
                    type="button"
                    onClick={() => {
                      setDispatchModeEnabled(!dispatchModeEnabled)
                      setGearOpen(false)
                    }}
                    title={dispatchModeEnabled ? 'Turn Dispatch Mode off' : 'Turn Dispatch Mode on'}
                    aria-label="Toggle Dispatch Mode"
                    aria-pressed={dispatchModeEnabled}
                    style={{
                      display: 'flex',
                      width: '100%',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                      padding: '0.5rem 1rem',
                      textAlign: 'left',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: 'inherit',
                      color: 'inherit',
                      borderBottom: '1px solid var(--chrome-border)',
                      boxSizing: 'border-box',
                      fontWeight: dispatchModeEnabled ? 600 : 400,
                    }}
                  >
                    <span>Dispatch Mode</span>
                    <span
                      aria-hidden="true"
                      style={{
                        display: 'inline-flex',
                        width: 16,
                        height: 16,
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: 3,
                        border: '1px solid var(--border-400)',
                        background: dispatchModeEnabled ? SKY_UNDER_WORDS : 'var(--surface)',
                        color: 'white',
                        fontSize: '0.75rem',
                        lineHeight: 1,
                      }}
                    >
                      {dispatchModeEnabled ? '✓' : ''}
                    </span>
                  </button>
                )}
                {dispatchModeActive && dispatchModePoRoleAllowed && authUser?.id && (
                  <button
                    type="button"
                    onClick={() => {
                      writeDispatchModePoEnabled(authUser.id, !dispatchModePoEnabled)
                      setGearOpen(false)
                    }}
                    title={dispatchModePoEnabled ? 'Hide the PO tab from the Dispatch Mode footer' : 'Add a PO tab to the Dispatch Mode footer'}
                    aria-label="Toggle Dispatch Mode PO tab"
                    aria-pressed={dispatchModePoEnabled}
                    style={{
                      display: 'flex',
                      width: '100%',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                      padding: '0.5rem 1rem 0.5rem 1.75rem',
                      textAlign: 'left',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: 'inherit',
                      color: 'inherit',
                      borderBottom: '1px solid var(--chrome-border)',
                      boxSizing: 'border-box',
                      fontWeight: dispatchModePoEnabled ? 600 : 400,
                    }}
                  >
                    <span>PO tab</span>
                    <span
                      aria-hidden="true"
                      style={{
                        display: 'inline-flex',
                        width: 16,
                        height: 16,
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: 3,
                        border: '1px solid var(--border-400)',
                        background: dispatchModePoEnabled ? SKY_UNDER_WORDS : 'var(--surface)',
                        color: 'white',
                        fontSize: '0.75rem',
                        lineHeight: 1,
                      }}
                    >
                      {dispatchModePoEnabled ? '✓' : ''}
                    </span>
                  </button>
                )}
                {/* The modes end here. The rows under Show change no page: each shows or hides one thing. */}
                <GearSectionLabel label={GEAR_SECTION_LABELS.show} />
                {authUser?.id && (
                  <button
                    type="button"
                    onClick={() => {
                      setPinModeEnabled(!pinModeEnabled)
                      setGearOpen(false)
                    }}
                    title={switchRowTip('pin', pinModeEnabled)}
                    aria-label={switchRowAriaLabel('pin')}
                    aria-pressed={pinModeEnabled}
                    style={{
                      display: 'flex',
                      width: '100%',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                      padding: '0.5rem 1rem',
                      textAlign: 'left',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: 'inherit',
                      color: 'inherit',
                      borderBottom: '1px solid var(--chrome-border)',
                      boxSizing: 'border-box',
                      fontWeight: pinModeEnabled ? 600 : 400,
                    }}
                  >
                    <span style={SWITCH_ROW_NAME}>
                      <PinIcon filled={false} size={20} />
                      {PIN_BAR_SWITCH_LABEL}
                    </span>
                    <span
                      aria-hidden="true"
                      style={{
                        display: 'inline-flex',
                        width: 16,
                        height: 16,
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: 3,
                        border: '1px solid var(--border-400)',
                        background: pinModeEnabled ? '#6366f1' : 'var(--surface)',
                        color: 'white',
                        fontSize: '0.75rem',
                        lineHeight: 1,
                      }}
                    >
                      {pinModeEnabled ? '✓' : ''}
                    </span>
                  </button>
                )}
                {authUser?.id && (
                  <button
                    type="button"
                    onClick={() => {
                      setFixModeEnabled(!fixModeEnabled)
                      setGearOpen(false)
                    }}
                    title={switchRowTip('fix', fixModeEnabled)}
                    aria-label={switchRowAriaLabel('fix')}
                    aria-pressed={fixModeEnabled}
                    style={{
                      display: 'flex',
                      width: '100%',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                      padding: '0.5rem 1rem',
                      textAlign: 'left',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: 'inherit',
                      color: 'inherit',
                      borderBottom: '1px solid var(--chrome-border)',
                      boxSizing: 'border-box',
                      fontWeight: fixModeEnabled ? 600 : 400,
                    }}
                  >
                    <span style={SWITCH_ROW_NAME}>
                      <Wrench size={20} strokeWidth={2.25} aria-hidden />
                      {TELL_THE_DEV_SWITCH_LABEL}
                    </span>
                    <span
                      aria-hidden="true"
                      style={{
                        display: 'inline-flex',
                        width: 16,
                        height: 16,
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: 3,
                        border: '1px solid var(--border-400)',
                        background: fixModeEnabled ? '#15803d' : 'var(--surface)',
                        color: 'white',
                        fontSize: '0.75rem',
                        lineHeight: 1,
                      }}
                    >
                      {fixModeEnabled ? '✓' : ''}
                    </span>
                  </button>
                )}
                {/* The mode row's switch (punch list #433): the phone's, ticked until someone unticks it, drawn where the row is.
                    Ticked from the Dashboard, the row shows there and then, and shrinks back into the gear. */}
                {authUser?.id && modeRowHere && (
                  <button
                    type="button"
                    onClick={() => {
                      setModeRowAtOpen(!modeRowAtOpen)
                      setGearOpen(false)
                    }}
                    title={switchRowTip('modes', modeRowAtOpen)}
                    aria-label={switchRowAriaLabel('modes')}
                    aria-pressed={modeRowAtOpen}
                    style={{
                      display: 'flex',
                      width: '100%',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                      padding: '0.5rem 1rem',
                      textAlign: 'left',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: 'inherit',
                      color: 'inherit',
                      borderBottom: '1px solid var(--chrome-border)',
                      boxSizing: 'border-box',
                      fontWeight: modeRowAtOpen ? 600 : 400,
                    }}
                  >
                    <span style={SWITCH_ROW_NAME}>
                      <ThreeThirdsIcon size={20} />
                      {MODE_ROW_SWITCH_LABEL}
                    </span>
                    <span
                      aria-hidden="true"
                      style={{
                        display: 'inline-flex',
                        width: 16,
                        height: 16,
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: 3,
                        border: '1px solid var(--border-400)',
                        background: modeRowAtOpen ? '#15803d' : 'var(--surface)',
                        color: 'white',
                        fontSize: '0.75rem',
                        lineHeight: 1,
                      }}
                    >
                      {modeRowAtOpen ? '✓' : ''}
                    </span>
                  </button>
                )}
                {/* The new phone layout's tick (`lib/phoneLayout`): this device's, a trial, drawn at a phone's width for
                    the roles in the trial and for anyone on a device that has it on. */}
                {newPhoneLayoutTick && (
                  <button
                    type="button"
                    onClick={() => {
                      newPhoneLayout.setStored(!newPhoneLayout.stored)
                      setGearOpen(false)
                    }}
                    title={newPhoneLayoutSwitchTip(newPhoneLayout.stored)}
                    aria-label={NEW_PHONE_LAYOUT_SWITCH_ARIA}
                    aria-pressed={newPhoneLayout.stored}
                    style={{
                      display: 'flex',
                      width: '100%',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                      padding: '0.5rem 1rem',
                      textAlign: 'left',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: 'inherit',
                      color: 'inherit',
                      borderBottom: '1px solid var(--chrome-border)',
                      boxSizing: 'border-box',
                      fontWeight: newPhoneLayout.stored ? 600 : 400,
                    }}
                  >
                    <span style={SWITCH_ROW_NAME}>
                      <Smartphone size={20} strokeWidth={2.25} aria-hidden />
                      {NEW_PHONE_LAYOUT_SWITCH_LABEL}
                    </span>
                    <span
                      aria-hidden="true"
                      style={{
                        display: 'inline-flex',
                        width: 16,
                        height: 16,
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: 3,
                        border: '1px solid var(--border-400)',
                        background: newPhoneLayout.stored ? '#15803d' : 'var(--surface)',
                        color: 'white',
                        fontSize: '0.75rem',
                        lineHeight: 1,
                      }}
                    >
                      {newPhoneLayout.stored ? '✓' : ''}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setThemeOverride(theme === 'dark' ? 'light' : 'dark')}
                  title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                  aria-label="Toggle dark mode"
                  aria-pressed={theme === 'dark'}
                  style={{
                    display: 'flex',
                    width: '100%',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.5rem',
                    padding: '0.5rem 1rem',
                    textAlign: 'left',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: 'inherit',
                    color: 'inherit',
                    borderBottom: themeOverride !== null ? 'none' : '1px solid var(--chrome-border)',
                    boxSizing: 'border-box',
                    fontWeight: theme === 'dark' ? 600 : 400,
                  }}
                >
                  <span>Dark Mode</span>
                  <span
                    aria-hidden="true"
                    style={{
                      display: 'inline-flex',
                      width: 16,
                      height: 16,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: 3,
                      border: '1px solid var(--border-400)',
                      background: theme === 'dark' ? '#15803d' : 'var(--surface)',
                      color: 'white',
                      fontSize: '0.75rem',
                      lineHeight: 1,
                    }}
                  >
                    {theme === 'dark' ? '✓' : ''}
                  </span>
                </button>
                {themeOverride !== null && (
                  <button
                    type="button"
                    onClick={() => setThemeOverride(null)}
                    title="Follow the time of day: light 4am–8pm, dark 8pm–4am"
                    style={{
                      display: 'block',
                      width: '100%',
                      padding: '0 1rem 0.5rem',
                      textAlign: 'left',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      color: 'var(--text-muted)',
                      fontSize: '0.8125rem',
                      borderBottom: '1px solid var(--chrome-border)',
                      boxSizing: 'border-box',
                    }}
                  >
                    Auto (dark 8pm–4am)
                  </button>
                )}
                {gearPages.length > 0 && <GearSectionLabel label={GEAR_SECTION_LABELS.pages} />}
                {/* One block per page, drawn in the kernel's order: the gates are in `gearPages` above. */}
                {gearPages.map((page) => (<Fragment key={page}>
                {page === 'roadmap' && (
                  <NavLink
                    to="/roadmap"
                    onClick={() => setGearOpen(false)}
                    style={({ isActive }) => ({
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      padding: '0.5rem 1rem',
                      textDecoration: 'none',
                      color: 'inherit',
                      borderBottom: '1px solid var(--chrome-border)',
                      boxSizing: 'border-box',
                      ...(isActive && { fontWeight: 600 }),
                    })}
                    title="Roadmap"
                    aria-label="Roadmap"
                  >
                    {roadmapIcon}
                    Roadmap
                  </NavLink>
                )}
                {page === 'partnerships' && (
                  <NavLink
                    to="/partnerships"
                    onClick={() => setGearOpen(false)}
                    style={({ isActive }) => ({
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      padding: '0.5rem 1rem',
                      textDecoration: 'none',
                      color: 'inherit',
                      borderBottom: '1px solid var(--chrome-border)',
                      boxSizing: 'border-box',
                      ...(isActive && { fontWeight: 600 }),
                    })}
                    title="Partnerships"
                    aria-label="Partnerships"
                  >
                    {partnershipsIcon}
                    Partnerships
                  </NavLink>
                )}
                {page === 'documents' && (
                  <NavLink
                    to="/documents"
                    onClick={() => setGearOpen(false)}
                    style={({ isActive }) => ({
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      padding: '0.5rem 1rem',
                      textDecoration: 'none',
                      color: 'inherit',
                      borderBottom: '1px solid var(--chrome-border)',
                      boxSizing: 'border-box',
                      ...(isActive && { fontWeight: 600 }),
                    })}
                    title="Documents"
                    aria-label="Documents"
                  >
                    {documentsIcon}
                    Documents
                  </NavLink>
                )}
                {page === 'customers' && <NavRowLinkMenuRows inMenu={GEAR_CUSTOMERS_ROW} onClose={() => setGearOpen(false)} />}
                {page === 'people' && <NavRowLinkMenuRows inMenu={GEAR_PEOPLE_ROW} onClose={() => setGearOpen(false)} />}
                {page === 'materials' && (
                  <NavLink
                    to="/materials"
                    onClick={() => setGearOpen(false)}
                    style={({ isActive }) => ({
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      padding: '0.5rem 1rem',
                      textDecoration: 'none',
                      color: 'inherit',
                      borderBottom: '1px solid var(--chrome-border)',
                      boxSizing: 'border-box',
                      ...(isActive && { fontWeight: 600 }),
                    })}
                    title="Materials"
                    aria-label="Materials"
                  >
                    {materialsIcon}
                    Materials
                  </NavLink>
                )}
                {page === 'checklist' && (
                  <NavLink
                    to="/checklist"
                    onClick={() => setGearOpen(false)}
                    style={({ isActive }) => ({
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      padding: '0.5rem 1rem',
                      textDecoration: 'none',
                      color: 'inherit',
                      borderBottom: '1px solid var(--chrome-border)',
                      boxSizing: 'border-box',
                      ...(isActive && { fontWeight: 600 }),
                    })}
                    title="Checklist"
                    aria-label="Checklist"
                  >
                    {checklistNavIcon}
                    <span style={{ position: 'relative', display: 'inline-block' }}>Checklist<ChecklistTagsBadge /></span>
                  </NavLink>
                )}
                {page === 'map' && (
                  <NavLink
                    to="/map"
                    onClick={() => setGearOpen(false)}
                    style={({ isActive }) => ({
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      padding: '0.5rem 1rem',
                      textDecoration: 'none',
                      color: 'inherit',
                      borderBottom: '1px solid var(--chrome-border)',
                      boxSizing: 'border-box',
                      ...(isActive && { fontWeight: 600 }),
                    })}
                    title="Map"
                    aria-label="Map"
                  >
                    {mapNavIcon}
                    Map
                  </NavLink>
                )}
                {page === 'banking' && (
                  <NavLink
                    to="/banking"
                    onClick={() => setGearOpen(false)}
                    style={({ isActive }) => ({
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      padding: '0.5rem 1rem',
                      textDecoration: 'none',
                      color: 'inherit',
                      borderBottom: '1px solid var(--chrome-border)',
                      boxSizing: 'border-box',
                      ...(isActive && { fontWeight: 600 }),
                    })}
                    title="Banking"
                    aria-label="Banking"
                  >
                    {bankingIcon}
                    Banking
                  </NavLink>
                )}
                {page === 'calendar' && (
                <NavLink
                  to="/calendar"
                  onClick={() => setGearOpen(false)}
                  style={({ isActive }) => ({
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.5rem 1rem',
                    textDecoration: 'none',
                    color: 'inherit',
                    borderBottom: '1px solid var(--chrome-border)',
                    boxSizing: 'border-box',
                    ...(isActive && { fontWeight: 600 }),
                  })}
                  title="Calendar"
                  aria-label="Calendar"
                >
                  {calendarNavIcon}
                  Calendar
                </NavLink>
                )}
                </Fragment>))}
                {!taskModeActive && <GearSectionLabel label={GEAR_SECTION_LABELS.help} />}
                {!taskModeActive && showMyLogbook && (
                <NavLink
                  to="/my-logbook"
                  onClick={() => setGearOpen(false)}
                  style={({ isActive }) => ({
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.5rem 1rem',
                    textDecoration: 'none',
                    color: 'inherit',
                    borderBottom: '1px solid var(--chrome-border)',
                    boxSizing: 'border-box',
                    ...(isActive && { fontWeight: 600 }),
                  })}
                  title="My logbook"
                  aria-label="My logbook"
                  data-testid="nav-my-logbook"
                >
                  <BookOpen size={20} strokeWidth={2.25} aria-hidden />
                  My logbook
                </NavLink>
                )}
                {!taskModeActive && (
                <NavLink
                  to="/help"
                  onClick={() => setGearOpen(false)}
                  style={({ isActive }) => ({
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.5rem 1rem',
                    textDecoration: 'none',
                    color: 'inherit',
                    borderBottom: '1px solid var(--chrome-border)',
                    boxSizing: 'border-box',
                    ...(isActive && { fontWeight: 600 }),
                  })}
                  title="Help"
                  aria-label="Help"
                >
                  {helpIcon}
                  Help
                </NavLink>
                )}
                {!taskModeActive && (
                <NavLink
                  to="/settings"
                  onClick={() => setGearOpen(false)}
                  style={{
                    display: 'block',
                    padding: '0.5rem 1rem',
                    textDecoration: 'none',
                    color: 'inherit',
                    borderBottom: '1px solid var(--chrome-border)',
                  }}
                >
                  Settings
                </NavLink>
                )}
                {/* Leaving and reloading sit last, under a band and no label. */}
                <div aria-hidden="true" data-testid="gear-leave-band" style={{ height: 7, background: 'var(--bg-muted)', borderBottom: '1px solid var(--chrome-border)' }} />
                <button
                  type="button"
                  onClick={async () => {
                    setGearOpen(false)
                    await signOutThisDevice()
                  }}
                  title={SIGN_OUT_WORDS.deviceWhy}
                  data-testid="gear-sign-out-device"
                  style={{
                    display: 'block',
                    width: '100%',
                    whiteSpace: 'nowrap',
                    padding: '0.5rem 1rem',
                    textAlign: 'left',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: 'inherit',
                    color: 'var(--text-red-600)',
                    borderBottom: '1px solid var(--chrome-border)',
                  }}
                >
                  {SIGN_OUT_WORDS.device}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setGearOpen(false)
                    await signOutEverywhere()
                  }}
                  title={SIGN_OUT_WORDS.everywhereWhy}
                  data-testid="gear-sign-out-everywhere"
                  style={{
                    display: 'block',
                    width: '100%',
                    whiteSpace: 'nowrap',
                    padding: '0.5rem 1rem',
                    textAlign: 'left',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: 'inherit',
                    color: 'var(--text-red-600)',
                    borderBottom: '1px solid var(--chrome-border)',
                  }}
                >
                  {SIGN_OUT_WORDS.everywhere}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGearOpen(false)
                    // Over typed words the press is asked first, and the page is walked through each place (v2.8513).
                    // The reload waits on the wipe for up to three seconds, so the page says so the moment it starts (#406).
                    askReloadOverWords(() => {
                      setReloadingNow(true)
                      hardReloadFromRoot()
                    })
                  }}
                  style={{
                    display: 'block',
                    width: '100%',
                    padding: '0.5rem 1rem',
                    textAlign: 'left',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: 'inherit',
                    color: 'var(--text-red-600)',
                    borderBottom: 'none',
                  }}
                >
                  Hard Reload
                </button>
              </div>
            )}
            {reloadingNow ? <ReloadingScreen /> : null}
          </div>
            )}
          </span>
          {impersonationExitWhere === 'header' && (
            <button
              type="button"
              onClick={handleBackToMyAccount}
              title={impersonationTooltipTitle}
              aria-label={impersonationExitPressName(impersonationExitLabel)}
              data-nav-row-squeeze
              style={{
                ...IMPERSONATION_CHROME_BUTTON_STYLE,
                maxWidth: isMobile ? '8.5rem' : '18rem',
                // On a phone's row with no room left this is the part that shortens (`lib/navRowFit.ts`).
                ...(isMobile && { minWidth: 0 }),
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {impersonationExitLabel}
            </button>
          )}
        </span>
      </nav>
      {headerSearchEligible ? <HeaderGlobalSearchNavLayer /> : null}
      </div>
      <main
        className="appMain"
        style={{
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          // The Job Mode press bar (punch list #189, PR 2) sets `--job-mode-press-bar` to its height while it is
          // pinned above the footer on a phone, so the card's foot never scrolls under it; 0px otherwise. The
          // card only mounts with Job Mode on, which keeps one of the two footers up, so the bar never needs
          // the plain branch — and that branch must stay unset, or it would override `.appMain`'s own padding.
          // With a foot bar up the Tell the dev pill floats above it, so its reach is added here (finding 411).
          paddingBottom: dispatchModeActive || jobModeFooterActive ? footPadWithPillReach(pageBottomPaddingCss()) : undefined,
        }}
      >
        {/* The mode row is the way out of Task Mode for the roles it is drawn for; the estimator, who has no row, keeps the strip. */}
        {taskModeActive && !modeRowHere ? <TaskModeChip onExit={exitTaskMode} /> : null}
        <AssistantReadyToBillBanner />
        {/* The new phone layout: the Add Task offer left the top of every page for one quiet row of the Dashboard.
            Keyed by the role, which lands after the first draw, so the offer is decided once the role is known. */}
        {addTaskOffer === 'quiet' ? <AddTaskShortcutBanner key={role ?? 'no-role'} role={role} quiet /> : null}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <RouteChunkBoundary resetKey={location.pathname}>
            <Suspense fallback={<RouteLoadingFallback />}>
              {/* The one-row bar names the page, so a page can leave its own title undrawn (`PhoneBarPageNameContext`). */}
              <PhoneBarPageNameContext.Provider value={phoneBarOneRow}>
                <Outlet />
              </PhoneBarPageNameContext.Provider>
            </Suspense>
          </RouteChunkBoundary>
        </div>
        <EasterEggHost userId={authUser?.id ?? null} />
        {/* J28-N2 (v2.2902): the Dashboard is where pins land, so it is not a pin target — with Pin
            Mode on it says so instead of showing nothing (it is no longer in PINNABLE_PATHS). */}
        {authUser?.id && pinModeEnabled && location.pathname === '/dashboard' && (
          <div
            role="note"
            style={{
              padding: '0.5rem 1rem',
              borderTop: '1px solid var(--chrome-border)',
              background: 'var(--bg-subtle)',
              textAlign: 'center',
              fontSize: '0.8125rem',
              color: 'var(--text-muted)',
            }}
          >
            The pin bar is on. Pins land here on the Dashboard, so the Dashboard itself can't be pinned. Open the page you want as a shortcut and its pin bar shows.
          </div>
        )}
        {authUser?.id && pinModeEnabled && PINNABLE_PATHS.includes(location.pathname as typeof PINNABLE_PATHS[number]) && (
          <div
            style={{
              padding: '0.5rem 1rem',
              borderTop: '1px solid var(--chrome-border)',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              gap: '0.75rem',
              flexWrap: 'wrap',
              background: 'var(--bg-subtle)',
            }}
          >
            <button
              type="button"
              onClick={() => {
                const path = location.pathname
                const tab = getTabFromPath(path, location.search)
                const tabVal = tab ?? null
                const bidVal = pinBidId
                // Optimistic flip so the button responds instantly; the event refresh reconciles
                // (and replaces the placeholder bid label with the fetched "BP352"-style one).
                setPins((prev) =>
                  isPinnedIn(prev, path, tabVal, bidVal)
                    ? prev.filter(
                        (p) =>
                          !(
                            p.path === path &&
                            (p.tab ?? null) === tabVal &&
                            (p.bidId ?? null) === bidVal
                          ),
                      )
                    : [
                        ...prev,
                        {
                          path,
                          label: bidVal ? 'Bid' : pathToLabel(path),
                          ...(tab ? { tab } : {}),
                          ...(bidVal ? { bidId: bidVal } : {}),
                        },
                      ],
                )
                // On failure, force a reload so the optimistic flip reconciles with DB truth.
                void (async () => {
                  const label = bidVal ? await resolveBidPinLabel(bidVal) : pathToLabel(path)
                  await togglePinned(authUser.id, path, label, tab ?? undefined, bidVal)
                })().catch(() => window.dispatchEvent(new CustomEvent('pipetooling-pins-changed')))
              }}
              title={
                isPinnedIn(pins, location.pathname, getTabFromPath(location.pathname, location.search), pinBidId)
                  ? pinBidId
                    ? 'Unpin this bid from dashboard'
                    : 'Unpin from dashboard'
                  : pinBidId
                    ? "Pin this bid's tab to dashboard"
                    : 'Pin to dashboard'
              }
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.35rem 0.75rem',
                fontSize: '0.875rem',
                background: isPinnedIn(pins, location.pathname, getTabFromPath(location.pathname, location.search), pinBidId)
                  ? 'var(--bg-indigo-100)'
                  : 'transparent',
                color: isPinnedIn(pins, location.pathname, getTabFromPath(location.pathname, location.search), pinBidId)
                  ? 'var(--text-indigo-800)'
                  : 'var(--text-muted)',
                border: '1px solid var(--border-strong)',
                borderRadius: 6,
                cursor: 'pointer',
              }}
            >
              {isPinnedIn(pins, location.pathname, getTabFromPath(location.pathname, location.search), pinBidId) ? (
                <>
                  <PinIcon filled />
                  {pinBidId ? 'Unpin bid' : 'Unpin'}
                </>
              ) : (
                <>
                  <PinIcon filled={false} />
                  {pinBidId ? 'Pin bid' : 'Pin'}
                </>
              )}
            </button>
            {isOwnerOrDev(role) && pinForUsers.length > 0 && (
              <div ref={pinForRef} style={{ position: 'relative' }}>
                <button
                  type="button"
                  onClick={() => setPinForOpen((o) => !o)}
                  title="Pin for someone"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '0.35rem 0.5rem',
                    background: pinForOpen ? 'var(--bg-indigo-100)' : 'transparent',
                    color: pinForOpen ? 'var(--text-indigo-800)' : 'var(--text-muted)',
                    border: '1px solid var(--border-strong)',
                    borderRadius: 6,
                    cursor: 'pointer',
                  }}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width="16" height="16" fill="currentColor" aria-hidden="true">
                    <path d="M128 96C110.3 96 96 110.3 96 128L96 224C96 241.7 110.3 256 128 256C145.7 256 160 241.7 160 224L160 160L224 160C241.7 160 256 145.7 256 128C256 110.3 241.7 96 224 96L128 96zM160 416C160 398.3 145.7 384 128 384C110.3 384 96 398.3 96 416L96 512C96 529.7 110.3 544 128 544L224 544C241.7 544 256 529.7 256 512C256 494.3 241.7 480 224 480L160 480L160 416zM416 96C398.3 96 384 110.3 384 128C384 145.7 398.3 160 416 160L480 160L480 224C480 241.7 494.3 256 512 256C529.7 256 544 241.7 544 224L544 128C544 110.3 529.7 96 512 96L416 96zM544 416C544 398.3 529.7 384 512 384C494.3 384 480 398.3 480 416L480 480L416 480C398.3 480 384 494.3 384 512C384 529.7 398.3 544 416 544L512 544C529.7 544 544 529.7 544 512L544 416z" />
                  </svg>
                </button>
                {pinForOpen && (
                  <div
                    style={{
                      position: 'absolute',
                      bottom: '100%',
                      left: 0,
                      marginBottom: 4,
                      padding: '0.5rem',
                      background: 'var(--surface)',
                      border: '1px solid var(--chrome-border)',
                      borderRadius: 8,
                      boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -2px rgba(0,0,0,0.1)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      zIndex: 50,
                    }}
                  >
                    <select
                      value={pinForUserId}
                      onChange={(e) => setPinForUserId(e.target.value)}
                      style={{
                        padding: '0.35rem 0.5rem',
                        fontSize: '0.8125rem',
                        border: '1px solid var(--chrome-border)',
                        borderRadius: 6,
                        background: 'var(--surface)',
                        minWidth: 120,
                      }}
                      aria-label="Pin for user"
                    >
                      {pinForUsers.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name?.trim() || u.email || u.id.slice(0, 8)}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={pinForSaving}
                      onClick={async () => {
                        if (!pinForUserId) return
                        const path = location.pathname
                        const target = pinForUsers.find((u) => u.id === pinForUserId)
                        const targetName = target?.name?.trim() || target?.email || 'That user'
                        // A pin to a page the target's role allowlist rejects would just bounce
                        // them to /dashboard on tap — refuse it here instead (v2.2325).
                        if (target && !isPathAllowedForRole(target.role, path, target.estimatorProspectsAccess)) {
                          setPinForMessage({ type: 'error', text: `${targetName} can't open this page — their role doesn't have access.` })
                          setTimeout(() => setPinForMessage(null), 4000)
                          return
                        }
                        const tab = getTabFromPath(path, location.search)
                        const label = pinBidId ? await resolveBidPinLabel(pinBidId) : pathToLabel(path)
                        const item = {
                          path,
                          label,
                          ...(tab ? { tab } : {}),
                          ...(pinBidId ? { bidId: pinBidId } : {}),
                        }
                        setPinForSaving(true)
                        setPinForMessage(null)
                        const { error } = await addPinForUser(pinForUserId, item)
                        setPinForSaving(false)
                        if (error) {
                          setPinForMessage({ type: 'error', text: error.message })
                          setTimeout(() => setPinForMessage(null), 4000)
                        } else {
                          const name = pinForUsers.find((u) => u.id === pinForUserId)?.name?.trim() || pinForUsers.find((u) => u.id === pinForUserId)?.email || 'User'
                          setPinForMessage({ type: 'success', text: `Pinned for ${name}.` })
                          setTimeout(() => setPinForMessage(null), 3000)
                          setPinForOpen(false)
                          // addPinForUser already wrote this user's pin to the (now unified)
                          // user_pinned_tabs table and fired the refresh event — no extra toggle.
                        }
                      }}
                      style={{
                        padding: '0.35rem 0.6rem',
                        fontSize: '0.8125rem',
                        background: 'var(--bg-blue-tint)',
                        color: 'var(--text-blue-700)',
                        border: '1px solid var(--border-blue)',
                        borderRadius: 6,
                        cursor: pinForSaving ? 'not-allowed' : 'pointer',
                        fontWeight: 500,
                      }}
                    >
                      Pin for
                    </button>
                  </div>
                )}
              </div>
            )}
            {pinForMessage && (
              <span
                style={{
                  fontSize: '0.875rem',
                  color: pinForMessage.type === 'success' ? 'var(--text-green-600)' : 'var(--text-red-700)',
                  fontWeight: 500,
                }}
              >
                {pinForMessage.text}
              </span>
            )}
          </div>
        )}
      </main>
      {dispatchModeActive ? (
        <DispatchModeFooterLive
          showPoTab={dispatchModePoTabActive}
          slots={phoneDockActive ? phoneDockSlots : null}
          onOpenMore={phoneDockActive ? (swapIndex) => setPhoneDockSheet({ open: true, swapIndex }) : undefined}
          shortHome={shortDashboardHome}
          compact={phoneBars}
        />
      ) : null}
      {phoneDockActive && phoneDockSlots ? (
        <PhoneDockMoreSheet
          open={phoneDockSheet.open}
          swapIndex={phoneDockSheet.swapIndex}
          onClose={closePhoneDockSheet}
          role={role}
          userId={authUser?.id ?? null}
          slots={phoneDockSlots}
          customized={phoneDockRaw != null}
          onSwap={(index, key) => writePhoneDockSlots(authUser?.id, swapDockSlot(phoneDockSlots, index, key))}
          onReset={() => writePhoneDockSlots(authUser?.id, null)}
          modes={phoneDockModes}
          onSignOut={signOutEverywhere}
          onSignOutThisDevice={signOutThisDevice}
          showMyLogbook={showMyLogbook}
        />
      ) : null}
      {jobModeFooterActive ? <DispatchModeFooter variant="job" shortHome={jobModeShortHome} compact={phoneBars} /> : null}
      <TellTheDevRoot isMobile={isMobile} phoneWidth={viewportNarrow} modes={tellTheDevModes} fixMode={fixModeEnabled} />
      {/* Where the team is (punch list #504): the one question a clock in away from the job asks, whichever press made it. */}
      <ClockInAwayAsk />
      <ChecklistAddModal />
      {/* Painted maps (punch list #345): the one host that answers a line under an address, whatever window it sits in. */}
      <PaintedMapHost />
      {/* The Development window: the one host that answers a bid's house line, on the Bid Board or in the Bid window. */}
      <DevelopmentWindowHost />
      <DispatchTaskModal />
      <EstimatorTaskModal />
      <UserReviewModalOnDemand />
      <UserReviewDeepLinkHandler />
      <PersonDeskDrawerOnDemand />
      <PersonDeskDeepLinkHandler />
      <PersonQuickSheet />
      <NewCustomerModal />
      <NewProjectModal />
      <EditProjectModal />
      <EditCustomerModal />
    </div>
    </CustomerWaitingProvider>
  )

  // ALWAYS wrap in the provider: on cold load `role` is null and flips to the real
  // role ~0.5s later — a conditional wrapper here changed the returned tree's type at
  // that moment, remounting the entire app body (route pages, tabs, open modals) and
  // re-running every loader. The provider itself is inert when `enabled` is false
  // (hotkeys + data load gated; the UI entry points above already gate themselves).
  return (
    <HeaderGlobalSearchProvider
      enabled={headerSearchEligible}
      fieldLookup={fieldJobLookup}
      doorsOnly={doorsOnlySearch}
      authUserId={authUser?.id ?? null}
      navOverlayBackground={navSearchOverlayBg}
      isMobile={isMobile}
      taskModeActive={taskModeActive}
    >
      {layoutBody}
    </HeaderGlobalSearchProvider>
  )
}

function PinIcon({ filled: _filled, size = 14 }: { filled: boolean; size?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width={size} height={size} fill="currentColor" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path d="M352 348.4C416.1 333.9 464 276.5 464 208C464 128.5 399.5 64 320 64C240.5 64 176 128.5 176 208C176 276.5 223.9 333.9 288 348.4L288 544C288 561.7 302.3 576 320 576C337.7 576 352 561.7 352 544L352 348.4zM328 160C297.1 160 272 185.1 272 216C272 229.3 261.3 240 248 240C234.7 240 224 229.3 224 216C224 158.6 270.6 112 328 112C341.3 112 352 122.7 352 136C352 149.3 341.3 160 328 160z" />
    </svg>
  )
}
