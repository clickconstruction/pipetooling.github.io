import { AiBidBoard, BidModeSwitch } from '../components/bids/AiBidBoard'
import { AiBidWorkspace } from '../components/bids/AiBidWorkspace'
import { canUseAiBoard, onAiBoard, startingFilter, type AiView } from '../lib/bids/aiBoard'
import {
  AI_MODE_PARAM,
  aiDetailsIn,
  aiListPlaceFor,
  aiModeOn,
  aiOpenBidIn,
  asksForHumanBoard,
  dropAiMode,
  readAiMode,
  withAiDetails,
  withAiMode,
  withAiOpenBid,
  withoutAiPlans,
  writeAiMode,
  type AiOpenBid,
} from '../lib/bids/aiModePlace'
import { useAiListPlace } from '../hooks/useAiListPlace'
import { holdBack, pushKeepingScroll } from '../lib/holdBack'
import { useAstraSurface } from '../components/bids/useAstraSurface'
import { AstraSurfaceContext } from '../components/bids/AstraSurface'
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { canSeeBidBoardJobLinks } from '../lib/bids/bidBoardJobLinks'
import { isOwnerOrDev } from '../lib/doorRoles'
import { laborBookForTrade } from '../lib/bids/laborEntryProvenance'
import { useBidBoardScope } from '../hooks/useBidBoardScope'
import { useBidsLoadGates, useBidsPageData } from '../hooks/useBidsPageData'
import { useBidsDeepLinks } from '../hooks/useBidsDeepLinks'
import { loadBidMarks, refreshBidMarkRequests, setBidMarkPeople, useBidMarks } from '../lib/bids/bidMarksStore'
import { forMeByBid } from '../lib/bids/bidMarkRequests'
import { BID_REVIEWED_EVENT } from '../lib/bids/bidReview'
import { supabase } from '../lib/supabase'
import { upsertBidNotesReadWatermark } from '../lib/userBidNotesReadState'
import { withScopeLabel } from '../lib/bids/bidSentCounts'
import { formatErrorMessage, withSupabaseRetry } from '../utils/errorHandling'
import { useBidClicks } from '../hooks/useBidClicks'
import { BidButtonHistory } from '../components/bids/BidButtonHistory'
import { useAuth } from '../hooks/useAuth'
import { isAssistantLike } from '../lib/subcontractorLikeRole'
import { useWorkingBoardInboxCount } from '../hooks/useWorkingBoardInboxCount'
import { useNarrowViewport640 } from '../hooks/useNarrowViewport640'
import { useBidPricingEngine } from '../hooks/useBidPricingEngine'
import { useBidPricingRows } from '../hooks/useBidPricingRows'
import { useBidCrewRate } from '../hooks/useBidCrewRate'
import { effectiveLaborRate } from '../lib/bids/crewRate'
import { useBidCustomCosts } from '../hooks/useBidCustomCosts'
import { bidTaxRateToSave, effectiveBidTaxRate } from '../lib/bids/bidTaxRate'
import { loadBidTaxRateDefault, saveBidTaxRate } from '../lib/bids/bidTaxRateIo'
import { useToastContext } from '../contexts/ToastContext'
import { useRoleGate } from '../hooks/useRoleGate'
import { isPathAllowedForRole } from '../lib/layoutRouteAccess'
import { useLedgerPrefixMap } from '../contexts/LedgerDisplayPrefixContext'
import {
  formatBidLedgerNumberLabel,
  resolveBidLedgerPrefix,
} from '../lib/ledgerDisplayPrefixes'
import { useNewCustomerModal } from '../contexts/NewCustomerModalContext'
import { useEditCustomerModal } from '../contexts/EditCustomerModalContext'
import { useBidPreview } from '../contexts/BidPreviewModalContext'
import { inActiveWork } from '../lib/bids/bidVisibility'
import { submissionFollowupBidShareUrl } from '../lib/submissionFollowupBidShareUrl'
import type { BreakdownJumpTarget } from '../lib/bids/bidTabRowJump'
import { useChecklistAddModal } from '../contexts/ChecklistAddModalContext'
import { BidsWorkingBoard } from '../components/bids/BidsWorkingBoard'
import { BidsModeToggle } from '../components/gc/BidsModeToggle'
import { TradePicker } from '../components/bids/TradePicker'
import { canOpenGcProjects } from '../lib/gc/access'
import { BidPartyDetailModal } from '../components/bids/BidPartyDetailModal'
import { BidFormModal } from '../components/bids/BidFormModal'
import { useBidWindowState } from '../hooks/useBidWindowState'
import { useBidEditController } from '../hooks/useBidEditController'
import { BidWindowModal } from '../components/bids/BidWindowModal'
import { BidsEstimatorsTab } from '../components/bids/BidsEstimatorsTab'
import { Database } from '../types/database'
import { statusOf } from '../lib/bids/bidVisibility'
import type { BidWithBuilder } from '../types/bidWithBuilder'
import { bidAttestationDisplayName } from '../lib/bidDateSentDisplay'
import { useBidDateSentAttestation } from '../hooks/useBidDateSentAttestation'
import { BidDeleteConfirmModal } from '../components/bids/BidDeleteConfirmModal'
import { BidEvaluateChecklistModal } from '../components/bids/BidEvaluateChecklistModal'
import { BidSentAttestationModal } from '../components/bids/BidSentAttestationModal'
import { BidsBidBoardTab } from '../components/bids/BidsBidBoardTab'
import { canResearchPermits } from '../lib/research/permitResearch'
import {QuickBid,QuickRfi} from '../components/bids/QuickRfi'
import { BidRfiTab } from '../components/bids/BidRfiTab'
import { BidsAuditsTab } from '../components/bids/BidsAuditsTab'
import { BID_FORM_FOCUS_ELEMENT_ID } from '../lib/bids/bidFormFocus'
import { envelopeParamBidNumber } from '../lib/bids/robotLayer'
import { plumbingServiceTypeIdOf } from '../lib/bids/robotQueue'
import OfflineRetryPanel from '../components/OfflineRetryPanel'
import { aiReadNames, type AiReadName } from '../lib/bids/aiBoardReads'
import { useBidRobotLayer } from '../hooks/useBidRobotLayer'
import { BidsRobotOverlays } from '../components/bids/BidsRobotOverlays'
import { BidRobotLine, type BidRobotLineDoors } from '../components/bids/BidRobotLine'
import { BidRobotLineProvider } from '../contexts/BidRobotLineContext'
import { SealedRobotCopyLine } from '../components/bids/SealedRobotCopyLine'
import { SEALED_COPY_TABS } from '../lib/bids/robotCopySeal'
import type { BidFlowDoor, BidFlowStep } from '../lib/bids/bidFlow'
import { landOnBidFlowTarget, landOnElement, parseLandingParam } from '../lib/bids/bidFlowLanding'
import { BidsRobotQueueTab } from '../components/bids/BidsRobotQueueTab'
import { BidBoardRobots } from '../components/bids/BidBoardRobots'
import { plansWaitingBids } from '../lib/bids/bidPlansFolder'
import { BidsRobotMirrorTab } from '../components/bids/BidsRobotMirrorTab'
import { RobotGroupStrip } from '../components/bids/RobotGroupStrip'
import { BidsRobotScoreboardTab } from '../components/bids/BidsRobotScoreboardTab'
import { normalizeBidNumber } from '../lib/bids/confidenceBoard'
import { BidsRobotConsoleTab } from '../components/bids/BidsRobotConsoleTab'
import { RobotCheckedInLine } from '../components/bids/RobotCheckedInLine'
import { BidPlansButton, BidPlansPanel } from '../components/bids/BidPlansPanel'

/** The lenses under the one 🤖 Robots tab (v2.2527); `robot-shadows` is a redirect alias, `robot-queue` / `robot-console` are dev-only. */
import { BID_WORK_TABS, bidOpenOnBidsPage, setBidWindowInFront } from '../lib/bids/bidInFront'
import { bidsClosedWords, bidsTabOpenFor, canOpenBids, isFollowupLens, isRobotLens, isBidWorkflowTab, type BidsTabKey } from '../lib/bids/bidsTabAccess'
import { useOnlineStatus } from '../hooks/useOnlineStatus'
import { followupLensCaption, followupLenses, followupNeedsReasonChipShows, robotLensBarShows, robotLensCaption, robotLenses } from '../lib/bids/bidsLenses'
import { BidsLensBar } from '../components/bids/BidsLensBar'
import { BidCellHistoryProvider } from '../hooks/useBidHistoryCells'
import { BID_HISTORY_PUT_BACK_EVENT, bidPutBackMovesBookPick, type BidHistoryPutBackDetail } from '../lib/bids/bidHistoryPutBack'
import { useBidAuditsPendingCount } from '../hooks/useBidAuditsPendingCount'
import { canWorkRobotAudits } from '../lib/bids/bidAudits'
import { BidSubmissionFollowupTab } from '../components/bids/BidSubmissionFollowupTab'
import { BidsBidCostsTab } from '../components/bids/BidsBidCostsTab'
import { canSeeBidCostDollars, canSeeBidCosts } from '../lib/bids/bidPursuit'
import { ReviewWorksheet, type Reference as RobotReference } from '../components/bids/ReviewWorksheet'
import { BidsRobotTab, RobotBidPicker } from '../components/bids/BidsRobotTab'
import { BidsCountsTab } from '../components/bids/BidsCountsTab'
import { BidsLaborTab } from '../components/bids/BidsLaborTab'
import { BidsPricingTab } from '../components/bids/BidsPricingTab'
import { BidsCoverLetterTab } from '../components/bids/BidsCoverLetterTab'
import { BidsSubmittalsTab } from '../components/bids/BidsSubmittalsTab'
import { BidsTakeoffTab } from '../components/bids/BidsTakeoffTab'
import { BidVersionPicker } from '../components/bids/BidVersionPicker'
import { BidsPricingCalculator } from '../components/bids/BidsPricingCalculator'
import { BidPackageMapModal } from '../components/bids/BidPackageMapModal'
import { computeSharedBidCost } from '../lib/bids/bidPackageMap'
import { downloadApprovalPdf as downloadApprovalPdfDoc } from '../lib/bidDocuments/approvalPdf'
import { readCoverLetterAltsLayout } from '../lib/bids/coverLetterSamePage'
import { WorkingBoardArchiveConfirmDialog } from '../components/bids/WorkingBoardArchiveConfirmDialog'
import { BidsBuilderReviewTab } from '../components/bids/BidsBuilderReviewTab'
import { BidsWhyWeLostLens } from '../components/bids/BidsWhyWeLostLens'
import { BidsCallQueueTab } from '../components/bids/BidsCallQueueTab'
import { BidsWaitingToHearLens } from '../components/bids/BidsWaitingToHearLens'
import { BidsPermitNewsLens } from '../components/bids/BidsPermitNewsLens'
import { BidBoardNewsMarkLost } from '../components/bids/BidBoardNewsMarkLost'
import { PlumbingHistoryContext, usePlumbingHistory } from '../hooks/usePlumbingHistory'
import { useBidPermitNews } from '../hooks/useBidPermitNews'
import { useOurPermitNames } from '../hooks/useOurPermitNames'
import { permitInbox, type PermitNewsDoors } from '../lib/research/bidPermitNews'
import { BidsMoneyLens } from '../components/bids/BidsMoneyLens'
import { BidsJobAccountsLens } from '../components/bids/BidsJobAccountsLens'
import { useBidGcPackets } from '../hooks/useBidGcPackets'
import { BidChangeOrderTab } from '../components/bids/BidChangeOrderTab'
import { BidLienReleaseTab } from '../components/bids/BidLienReleaseTab'
import { archiveFromBoardBlockedReason, bidEligibleForWorkingBoardArchive, canUserArchiveBidOnWorkingBoard, type ArchiveReasonNames } from '../lib/workingBoardArchiveEligibility'
import {
  bidDisplayName,
  getCustomerDisplay,
} from '../lib/bids/bidFormatting'
import { tabStyle, bidsTabStyle } from '../lib/bids/bidStyles'
import { canOpenDayBook } from '../lib/people/dayBookAccess'
import { pricingResolvePanel } from '../lib/bids/pricingResolve'
import { laborEmptyState, loadAfterResolve, shouldLoadCostEstimate } from '../lib/bids/laborTabLoadGate'
import { pickActiveVersion } from '../lib/bids/pickActiveVersion'
import { recordNavClick } from '../lib/navClickTelemetry'
import { ScrollableTabStrip } from '../components/ScrollableTabStrip'
import { useMatchMedia } from '../hooks/useMatchMedia'
import { useTaskModeEnabled } from '../hooks/useTaskModeEnabled'
import { showHeaderNewBidButton } from '../lib/headerTaskDispatchEstimatorEligible'
import { extractContactInfo } from '../lib/bids/bidContactInfo'
import { BID_UPDATE_NOT_APPLIED_MESSAGE, bidUpdateRefused } from '../lib/bids/updateGuard'
import { useBidEditForm } from '../lib/bids/useBidEditForm'
import { rememberSharedBidId } from '../lib/bids/sharedBidPointer'
import { buildRobotStage } from '../lib/bids/robotStage'

type GcBuilder = Database['public']['Tables']['bids_gc_builders']['Row']
type Customer = Database['public']['Tables']['customers']['Row']

export default function Bids() {
  const { user: authUser, profileName, role: authRole, readOnly } = useAuth()
  // Bid marks (v2.4287): the person's own marks, loaded once per sign-in for every bid surface.
  useEffect(() => {
    if (authUser?.id) void loadBidMarks(authUser.id)
  }, [authUser?.id])
  // Marks for a teammate (v2.4297): the store names people from the Bids roster, and re-reads
  // the requests whenever the tab comes back so "seen" and "done" reach the sender.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refreshBidMarkRequests()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])
  const { showToast } = useToastContext()
  const newCustomerModal = useNewCustomerModal()
  const bidPreview = useBidPreview()
  // v2.2390 (Wendi): on the Bids page, a bid-name click opens the tabbed Bid
  // window on its Bid face — not the old standalone preview (which stays for
  // Dashboard / global search / customer profiles, per the flip guide).
  const bidPreviewOnBidsPage = bidPreview
    ? { ...bidPreview, openBidPreviewFromBid: (bid: BidWithBuilder) => openEditBid(bid, { tab: 'bid' }) }
    : null
  const ledgerPrefixMap = useLedgerPrefixMap()
  const checklistAddModal = useChecklistAddModal()
  const editCustomerModal = useEditCustomerModal()
  const location = useLocation()
  const navigate = useNavigate()
  const [, setSearchParams] = useSearchParams()
  const narrowViewport640 = useNarrowViewport640()
  // Header layout: one row (trades | board tabs | New Bid) needs ~1150px; below
  // that the board tabs drop to their own single-row scrollable strip (v2.1331).
  const wideBidsHeader = useMatchMedia('(min-width: 1151px)')
  // v2.6167: every role that can make a bid has Bid in the app header (Layout's press, off in Task Mode).
  // Below the wide header the page's New Bid wrapped onto a row of its own under the trades, so there the
  // header's press is the one New Bid.
  const [taskModeEnabled] = useTaskModeEnabled(authUser?.id ?? null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedServiceTypeId, setSelectedServiceTypeId] = useState<string>('')
  // What the page loads and who is looking (hooks/useBidsPageData): the role, the trades, the bids, the customers.
  const pageData = useBidsPageData({ authUserId: authUser?.id, selectedServiceTypeId, setSelectedServiceTypeId, setLoading, setError })
  const {
    myRole,
    serviceTypes,
    estimatorServiceTypeIds,
    primaryServiceTypeIds,
    superintendentServiceTypeIds,
    fixtureTypes,
    bids,
    setBids,
    bidsLoaded,
    bidsReadFailure,
    customers,
    setCustomers,
    lastContactFromEntries,
    lastMethodContactFromEntries,
    bidGcRecipientsByBidId,
    customerContacts,
    customerContactPersons,
    estimatorUsers,
    twinUserIds,
    loadRole,
    loadFixtureTypes,
    loadBids,
    loadCustomers,
    loadCustomerContacts,
    loadCustomerContactPersons,
  } = pageData
  // Role gates that say something (v2.2882): a superintendent's link to an
  // office-only tab toasts once and lands on the Bid board — not a silent rewrite.
  const { bounce: roleGateBounce } = useRoleGate(myRole, authUser?.id)
  // No signal is not a refusal (punch list #306): the words say which, and the role is read again when the signal is back.
  const online = useOnlineStatus()
  const wasOnline = useRef(online)
  useEffect(() => {
    const back = online && !wasOnline.current
    wasOnline.current = online
    if (back && myRole == null && authUser?.id) void loadRole()
    // The role's loader is made new on every draw: the signal coming back is the one thing this waits on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online])
  // Marks for a teammate (v2.4297): the people a bid can be marked for, and who sent one.
  useEffect(() => {
    setBidMarkPeople(
      estimatorUsers
        .filter((u) => canOpenBids(u.role as Parameters<typeof canOpenBids>[0]))
        .map((u) => ({ id: u.id, name: (u.name ?? '').trim() || u.email || 'Someone', role: u.role ?? null })),
    )
  }, [estimatorUsers])
  const [activeTab, setActiveTab] = useState<BidsTabKey>('bid-board')
  
  // AI mode's place (punch list #517, PR 3): `lib/bids/aiModePlace` holds the rules, the address holds the open bid.
  const [aiPressed, setAiPressed] = useState<boolean | null>(null)
  const aiRemembered = useMemo(() => readAiMode(authUser?.id), [authUser?.id])
  const [aiListPlace, setAiListPlace] = useAiListPlace(authUser?.id)
  const [workspace, setWorkspace] = useState<AiOpenBid | null>(null)
  const workspaceClosing = useRef(false)
  const [tabSaving, setTabSaving] = useState(false)
  const canSwitch = canUseAiBoard(myRole)
  const aiBoard = canSwitch && aiModeOn(location.search, aiPressed, aiRemembered)
  const aiDetails = aiBoard ? aiDetailsIn(location.search) : null
  const boardOpen = activeTab === 'bid-board'
  // A strip with no peek scrolls the whole page up to itself when the tab changes, which loses the AI board's place.
  const stripPeek = aiBoard && (boardOpen || workspace) ? 0 : undefined

  // Service Types state
  
  // Helper function to find fixture_type_id by name
  const getFixtureTypeIdByName = (name: string): string | null => {
    const normalized = name.trim().toLowerCase()
    const match = fixtureTypes.find(ft => ft.name.toLowerCase() === normalized)
    return match?.id || null
  }

  // Helper function to get or auto-create fixture type. Returns { id, error } so callers can surface the real error.
  // serviceTypeIdOverride: when opening from a bid's Pricing tab, use the bid's service_type_id for robustness.
  async function getOrCreateFixtureTypeId(name: string, serviceTypeIdOverride?: string): Promise<{ id: string } | { id: null; error?: string }> {
    const trimmedName = name.trim()
    if (!trimmedName) return { id: null }
    const serviceTypeId = serviceTypeIdOverride ?? selectedServiceTypeId
    if (!serviceTypeId) {
      return { id: null, error: 'No service type selected. Please select Plumbing, Electrical, or HVAC.' }
    }
    // Check if it already exists (case-insensitive match)
    const existingId = getFixtureTypeIdByName(trimmedName)
    if (existingId) return { id: existingId }
    // Auto-create new fixture type
    const maxSeqResult = await supabase
      .from('fixture_types')
      .select('sequence_order')
      .eq('service_type_id', serviceTypeId)
      .order('sequence_order', { ascending: false })
      .limit(1)
      .single()
    
    const nextSeq = (maxSeqResult.data?.sequence_order ?? 0) + 1
    
    const { data, error } = await supabase
      .from('fixture_types')
      .insert({
        service_type_id: serviceTypeId,
        name: trimmedName,
        category: 'Other',
        sequence_order: nextSeq
      })
      .select('id')
      .single()
    
    if (error || !data) {
      return { id: null, error: error?.message ?? 'Failed to create fixture type' }
    }
    
    // Reload fixture types to update autocomplete suggestions
    await loadFixtureTypes()
    
    return { id: data.id }
  }

  // Bids by GC (v2.2162/v2.2164): one packet load for the board, the Followup lenses and By builder.
  const { packetsByBid: gcPacketsByBid, noteCounts: gcNoteCounts, roomStatesByBid } = useBidGcPackets(bids, bidGcRecipientsByBidId)

  // Bid Board
  // The Bid window's own state (hooks/useBidWindowState): open, face, bid, focus, saving, close guard, refresh key, delete window.
  const bidWindow = useBidWindowState()
  const {
    bidFormOpen,
    bidWindowInitialTab,
    pendingBidFormFocus,
    setPendingBidFormFocus,
    editingBid,
    setEditingBid,
    savingBid,
    bidCloseFlushState,
    setBidCloseFlushState,
    bidWindowRefreshKey,
    deleteConfirmProjectName,
    setDeleteConfirmProjectName,
    deletingBid,
    deleteBidModalOpen,
    setDeleteBidModalOpen,
  } = bidWindow
  /** Projects for the bid form's linked-project picker; null = not fetched yet (lazy, on first form open). */
  const [projectsForPicker, setProjectsForPicker] = useState<Array<{ id: string; name: string | null; project_number: string | null }> | null>(null)
  const [viewingCustomer, setViewingCustomer] = useState<Customer | null>(null)
  const [viewingGcBuilder, setViewingGcBuilder] = useState<GcBuilder | null>(null)
  const [bidFormServiceTypeSwitchOpen, setBidFormServiceTypeSwitchOpen] = useState(false)
  const [gcCustomerDropdownOpen, setGcCustomerDropdownOpen] = useState(false)
  const [evaluateModalOpen, setEvaluateModalOpen] = useState(false)
  const [showSentBidScript, setShowSentBidScript] = useState(false)
  const [showBidQuestionScript, setShowBidQuestionScript] = useState(false)

  // "Only my bids" filter (shared across all eight workflow tab list views): bids the
  // current user is the account manager or estimator for. On by default (v2.2704).
  const [onlyMyBids, setOnlyMyBids] = useState(true)
  // A bid someone marked for you (v2.4297) is yours too, so Only my bids never hides it.
  const { requests: bidMarkRequests } = useBidMarks()
  const bidsMarkedForMe = useMemo(() => forMeByBid(bidMarkRequests, authUser?.id ?? null), [bidMarkRequests, authUser?.id])
  const isMyBid = useCallback(
    (bid: BidWithBuilder) =>
      !!authUser?.id && (bid.account_manager_id === authUser.id || bid.estimator_id === authUser.id || bidsMarkedForMe.has(bid.id)),
    [authUser?.id, bidsMarkedForMe],
  )
  // Bid Date Sent: the field, the checklist a new date needs, the note typed with it (hooks/useBidDateSentAttestation).
  // A bid open in the Bid window is the bid in front (#469, call W1): the window keeps no bid in the address, so the
  // page says so, and the bids of the day count the time. Shut, or the page gone, it says nothing.
  // The page's word to the beat is said below, once the tabs' own bids are declared (finding 1034).
  const bidWindowBidId = bidFormOpen ? (editingBid?.id ?? null) : null
  const attestation = useBidDateSentAttestation({ serverBidDateSent: editingBid?.bid_date_sent ?? null, userId: authUser?.id ?? null })
  const bidDateSent = attestation.bidDateSent

  const bidForm = useBidEditForm()
  const { gcCustomerId } = bidForm.values

  // Counts tab (selection stays in parent for cross-tab sync via setSharedBid; tab-local
  // UI state + handlers live in BidsCountsTab)
  const [selectedBidForCounts, setSelectedBidForCounts] = useState<BidWithBuilder | null>(null)

  // Submission & Followup tab (selection + section/scroll state stay in parent for cross-tab
  // sync and URL deep-linking; tab-local UI state lives in BidSubmissionFollowupTab)
  const [selectedBidForSubmission, setSelectedBidForSubmission] = useState<BidWithBuilder | null>(null)

  // RFI tab (selection stays in parent for cross-tab sync via setSharedBid; form/search state lives in BidRfiTab)
  const [selectedBidForRfi, setSelectedBidForRfi] = useState<BidWithBuilder | null>(null)

  // Change Order tab (selection stays in parent for cross-tab sync via setSharedBid; form/search state lives in BidChangeOrderTab)
  const [selectedBidForChangeOrder, setSelectedBidForChangeOrder] = useState<BidWithBuilder | null>(null)

  // Lien Release tab (selection stays in parent for cross-tab sync via setSharedBid; form/search/collapse state lives in BidLienReleaseTab)
  const [selectedBidForLienRelease, setSelectedBidForLienRelease] = useState<BidWithBuilder | null>(null)
  // Robot rounds PR 6 (v2.5736, punch list #142): the Plans panel, one press from every bid tab.
  const [plansPanelOpen, setPlansPanelOpen] = useState(false)

  const submissionSummaryCardRef = useRef<HTMLDivElement>(null)
  const [submissionSectionOpen, setSubmissionSectionOpen] = useState({ unsent: true, pending: true, won: true, startedOrComplete: true, lost: false })
  const [bidBoardSectionOpen, setBidBoardSectionOpen] = useState({ unsent: true, pending: true, won: true, startedOrComplete: true, lost: false })
  // The board's scope (hooks/useBidBoardScope): the People | Robots split, the sent counts, the job chips.
  const {
    peopleBids,
    robotBids,
    sentScope,
    lostBidsNeedingReasonCount,
    jobsByBidId,
    bidBoardBudgetChips,
    bidBoardCountSources,
    bidBoardPlanSets,
    bidBoardPhotoCounts,
    bidBoardJobDoors,
    refreshBidPhotoCounts,
    refreshBidJobDoors,
    refreshBidFiles,
    jobAccountStrips,
    jobAccountsMissingCount,
    moneyStrips,
    moneyPastWordCount,
    linkJobToBidFromBoard,
  } = useBidBoardScope({ bids, twinUserIds, selectedServiceTypeId, serviceTypes, gcPacketsByBid, myRole, showToast })
  // Permit news (punch list #401): one read of the city's permits, for the board's chips and for Followup's
  // lens with its red count. The count is the reader's own bids' lines that nobody has answered.
  const canPermits = canResearchPermits(myRole)
  const ourPermitNames = useOurPermitNames(canPermits)
  const permitNews = useBidPermitNews(peopleBids, canPermits, ourPermitNames, plumbingServiceTypeIdOf(serviceTypes))
  const plumbingHistory = usePlumbingHistory(canPermits && authUser ? authUser.id + '|' + myRole : null, peopleBids, permitNews.comparisons, permitNews.standing)
  const followupWork = useMemo(() => peopleBids.filter(inActiveWork), [peopleBids])
  const peopleBidById = useMemo(() => new Map(peopleBids.map((b) => [b.id, b])), [peopleBids])
  const permitNewsInbox = useMemo(
    () =>
      permitInbox(permitNews, (bidId) => {
        const bid = peopleBidById.get(bidId)
        return bid != null && isMyBid(bid)
      }),
    [permitNews, peopleBidById, isMyBid],
  )
  const permitNewsToAnswer = permitNewsInbox.mine.fresh.length
  // The chip on a bid wherever it is chased: a door to its line on the lens, which opens marked on that bid.
  const [permitNewsFocusBidId, setPermitNewsFocusBidId] = useState<string | null>(null)
  // The press is set below, once the tab switch it uses is in scope.
  const openPermitNewsRef = useRef<(bidId: string) => void>(() => {})
  const permitNewsDoors = useMemo<PermitNewsDoors | undefined>(
    () => (canPermits ? { chips: permitNews.chips, lineBidIds: new Set(permitNews.news.map((n) => n.bidId)), onOpen: (bidId) => openPermitNewsRef.current(bidId) } : undefined),
    [canPermits, permitNews],
  )
  const permitNewsBids = useMemo(
    () => new Map(peopleBids.map((b) => [b.id, { id: b.id, bid_number: b.bid_number, project_name: b.project_name, address: b.address, bid_date_sent: b.bid_date_sent, created_at: b.created_at, last_contact: b.last_contact, bid_value: b.bid_value, gcName: b.customers?.name ?? b.bids_gc_builders?.name ?? null }])),
    [peopleBids],
  )
  // Who a bid's call-again day asks for (v2.4421): the board prints the name beside the day.
  const contactPersonNameById = useMemo(() => {
    const out: Record<string, string> = {}
    for (const p of customerContactPersons) out[p.id] = p.name
    return out
  }, [customerContactPersons])
  // v2.3201: a bid was just marked reviewed → reload the rows so every flow strip reads the stamp.
  useEffect(() => {
    const reload = () => {
      void loadBids()
    }
    window.addEventListener(BID_REVIEWED_EVENT, reload)
    return () => window.removeEventListener(BID_REVIEWED_EVENT, reload)
    // loadBids reads the latest trade filter through refs/state when it runs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // The robot layer (hooks/useBidRobotLayer): the twin pairing, shadow runs, the robots' open
  // questions and the writes behind the robot icon; BidsRobotOverlays draws its five windows.
  const robot = useBidRobotLayer({ authUserId: authUser?.id, myRole, bids, setBids, robotBids, serviceTypes, showToast })
  const {
    twinBidBySourceId,
    shadowRunByBidNumber,
    robotMirrorCount,
    setRobotMirrorCount,
    referencePresence,
    setRobotGradeBid,
    setRobotStatusBid: openLegacyStatus,
    setRobotNeedsBid,
    setRobotNeedsBidId,
    robotRowInputFor,
    robotRowStateForScoreboard,
    robotQuestionsWaiting,
    robotRowStateFor,
    robotProgressFor,

    robotProgressRowFor,
    robotLineFor: legacyLineFor,
    setRobotComparePair,
    setRobotLeftBid,
    focusAuditId,
    setFocusAuditId,
    offerRobotEnvelope,
    openEnvelopeFromMirror,
    noteBestEffortGap,
    noteRobotReviewRevision,
  } = robot
  const preview = useContext(AstraSurfaceContext)
  const connected = useAstraSurface(authUser?.id, myRole, !preview, peopleBidById, estimatorUsers, openLegacyStatus)
  const astra = preview ?? connected.surface
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const id = params.get('astra')
    if (!id || !astra?.row?.(id)?.mine || !peopleBidById.has(id)) return
    astra.open(id)
    params.delete('astra')
    setSearchParams(params, { replace: true })
  }, [astra, location.search, peopleBidById, setSearchParams])
  /** AI mode's Refresh and its Retry: the reads behind who needs a person (punch list #517). The board reads the steps itself. */
  const readAiBoardAgain = (read: AiReadName) => {
    if (read === 'questions') void robot.loadRobotQuestions()
    else if (read === 'work') robot.reloadRobotWork()
    else if (read === 'astra') void (preview?.refresh ?? connected.refresh)()
  }
  const robotLineFor = useCallback((bid: BidWithBuilder) => astra?.line(bid.id) ?? legacyLineFor(bid), [astra, legacyLineFor])
  const setRobotStatusBid = useCallback((bid: BidWithBuilder) => {
    if (astra?.line(bid.id)) astra.open(bid.id)
    else openLegacyStatus(bid)
  }, [astra, openLegacyStatus])
  // Deep link from Standing rulings (v2.3212): /bids?tab=bid-board&bidId=…&robot=needs
  // opens that bid's robot needs sheet once the bid is in hand, then drops the flag.
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    if (params.get('robot') !== 'needs') return
    const id = params.get('bidId')
    if (id && !bids.some((b) => b.id === id)) return // bids not in hand yet — try again on the next render
    if (id) setRobotNeedsBidId(id)
    // Drop the flag whether or not it found its bid: the board's own deep-link
    // handler consumes bidId separately, and a stale `robot=needs` must not
    // reopen the sheet on the next visit.
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.delete('robot')
      return next
    }, { replace: true })
  }, [location.search, bids, setSearchParams, setRobotNeedsBidId])
  // Landing from a URL (v2.3216): /bids?tab=…&bidId=…&focus=<element-id[,fallback]> —
  // the same landing the strip's doors do, so a link can point at a field.
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    if (!params.has('focus')) return
    const id = params.get('bidId')
    if (id && !bids.some((b) => b.id === id)) return
    const targets = parseLandingParam(params.get('focus'))
    if (targets.length) landOnBidFlowTarget(targets)
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.delete('focus')
      return next
    }, { replace: true })
  }, [location.search, bids, setSearchParams])
  // Dev door (v2.3222): /bids?envelope=<bid number> force-opens the envelope on that bid's scored shadow — support and testing, never for estimators.
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const wanted = params.get('envelope')
    if (!wanted || myRole !== 'dev') return
    const target = bids.find((b) => (b.bid_number ?? '').trim() === envelopeParamBidNumber(wanted))
    if (!target) return
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.delete('envelope')
      return next
    }, { replace: true })
    void offerRobotEnvelope(target.id, { force: true })
  }, [location.search, bids, myRole, setSearchParams, offerRobotEnvelope])
  // Audits tab gating (v2.2517): tab shows whenever audits exist; label carries the
  // pending count so a waiting robot bid is visible from anywhere on the Bids page.
  // Presence follows the robot-audit audience (v2.2920): the bid_audits write set,
  // the same list the Needs-You card reads — not "whoever RLS lets SELECT".
  const auditGate = useBidAuditsPendingCount(!!authUser?.id && canWorkRobotAudits(myRole))
  const [lostSummaryModalOpen, setLostSummaryModalOpen] = useState(false)
  const [lostSummaryInitialStaffTab, setLostSummaryInitialStaffTab] = useState<string | null>(null)

  const canAddChecklistFromSubmission = useMemo(
    () =>
      myRole === 'dev' ||
      myRole === 'master_technician' ||
      isAssistantLike(myRole) ||
      myRole === 'primary' ||
      myRole === 'estimator',
    [myRole],
  )

  const showLostModalLabor = useMemo(
    () => myRole === 'dev' || myRole === 'master_technician',
    [myRole],
  )

  const closeLostSummaryModal = useCallback(() => {
    setLostSummaryModalOpen(false)
    setLostSummaryInitialStaffTab(null)
  }, [])

  const openSubmissionFollowupChecklistTask = useCallback(() => {
    const bid = selectedBidForSubmission
    if (!bid?.id || !checklistAddModal || !authUser?.id) return
    const url = submissionFollowupBidShareUrl(bid.id)
    const num = bid.bid_number?.trim()
    const title = num
      ? `Submission follow-up {{1:${formatBidLedgerNumberLabel(resolveBidLedgerPrefix(bid.service_type_id, ledgerPrefixMap), num)}}}`
      : `Submission follow-up ${bidDisplayName(bid).trim() || 'Bid'} [1]`
    checklistAddModal.openAddModal({ preset: { title, links: [url] } })
  }, [selectedBidForSubmission, checklistAddModal, authUser?.id, ledgerPrefixMap])

  /**
   * One-shot deep links (v2.2043): once a `?bidId=` jump has been applied
   * (scroll + highlight), drop the param — so revisiting the tab, reloading,
   * or clicking around never replays an old jump. The scroll happens exactly
   * once, on the click that asked for it.
   */
  const [archiveWorkingBoardBusyBidId, setArchiveWorkingBoardBusyBidId] = useState<string | null>(null)
  const [workingBoardArchiveConfirmBidId, setWorkingBoardArchiveConfirmBidId] = useState<string | null>(null)
  const [workingBoardArchiveConfirmLabel, setWorkingBoardArchiveConfirmLabel] = useState<string | null>(null)
  const closeWorkingBoardArchiveConfirm = useCallback(() => {
    setWorkingBoardArchiveConfirmBidId(null)
    setWorkingBoardArchiveConfirmLabel(null)
  }, [])

  const [, setTick] = useState(0)

  // Takeoffs tab
  const [selectedBidForTakeoff, setSelectedBidForTakeoff] = useState<BidWithBuilder | null>(null)
  
  
  

  // Labor tab (selection + shared PO review modal + shared tax/distance stay parent-owned; rest moved to BidsLaborTab)
  const [selectedBidForCostEstimate, setSelectedBidForCostEstimate] = useState<BidWithBuilder | null>(null)
  const [costEstimatePOModalTaxPercent, setCostEstimatePOModalTaxPercent] = useState('8.25')
  const [costEstimateDistanceInput, setCostEstimateDistanceInput] = useState('')

  // Pricing tab
  const [selectedBidForPricing, setSelectedBidForPricing] = useState<BidWithBuilder | null>(null)
  // The bid in front, said to the beat (#469 call W1, finding 1034): the Bid window's bid, else the bid open on the
  // tab in front. A press on a tab drops the bid from the address and the bid stays open, so the address alone lost
  // the time on Takeoffs and Labor. No bid open, or the page gone, and it says nothing.
  const bidPageFront = bidOpenOnBidsPage({
    windowBidId: bidWindowBidId,
    activeTab,
    onTab: { counts: selectedBidForCounts?.id, takeoffs: selectedBidForTakeoff?.id, labor: selectedBidForCostEstimate?.id, pricing: selectedBidForPricing?.id },
  })
  const bidPageFrontId = bidPageFront?.bidId ?? null
  useEffect(() => {
    if (!bidPageFrontId) return
    setBidWindowInFront({ bidId: bidPageFrontId, tab: activeTab })
    return () => setBidWindowInFront(null)
  }, [bidPageFrontId, activeTab])
  // Robot rounds PR 6 (v2.5736): the bid the active detail tab holds — the Plans panel opens on it.
  const plansBid: BidWithBuilder | null =
    activeTab === 'robot' || activeTab === 'counts' || activeTab === 'takeoffs' || activeTab === 'labor'
      ? (selectedBidForCounts ?? selectedBidForPricing)
      : activeTab === 'pricing' || activeTab === 'cover-letter' || activeTab === 'submittals'
        ? (selectedBidForPricing ?? selectedBidForCounts)
        : activeTab === 'submission-followup'
          ? selectedBidForSubmission
          : activeTab === 'rfi'
            ? selectedBidForRfi
            : activeTab === 'change-order'
              ? selectedBidForChangeOrder
              : activeTab === 'lien-release'
                ? selectedBidForLienRelease
                : null
  // Resolve the tab's current row again before exposing a draft action.
  const quickId = activeTab === 'robot' ? plansBid?.id : activeTab === 'counts' ? selectedBidForCounts?.id :
    activeTab === 'pricing' ? selectedBidForPricing?.id : activeTab === 'takeoffs' ? selectedBidForTakeoff?.id :
    activeTab === 'labor' ? selectedBidForCostEstimate?.id : undefined
  // v2.5737: the Dashboard's "The robot answered your question" line lands here with ?plans=1 — open the panel once the bid is in hand, then drop the flag.
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    if (params.get('plans') !== '1') return
    if (!plansBid) return
    setPlansPanelOpen(true)
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.delete('plans')
      return next
    }, { replace: true })
  }, [location.search, plansBid, setSearchParams])

  // v2.2400 (Wendi): the Margin breakdown's jump chips hand the destination tab a row to
  // land on — the tab scrolls to it and flashes it (Jobs → Pipeline idiom), then clears this.
  const [bidTabRowJump, setBidTabRowJump] = useState<BreakdownJumpTarget | null>(null)

  const {
    countRows, setCountRows, skipNextLoadCountRowsRef,
    takeoffCountRows,
    takeoffRoughPartLines, setTakeoffRoughPartLines,
    takeoffRoughCatalogLowestByPartId, setTakeoffRoughCatalogLowestByPartId,
    materialTemplates,
    takeoffBookVersions,
    takeoffBookEntries, setTakeoffBookEntries,
    selectedTakeoffBookVersionId, setSelectedTakeoffBookVersionId,
    takeoffBookEntriesVersionId, setTakeoffBookEntriesVersionId,
    costEstimate, setCostEstimate,
    costEstimateLaborRows, setCostEstimateLaborRows,
    costEstimateUnmatchedLaborRows, setCostEstimateUnmatchedLaborRows, applyUnmatchedLaborRow, removeUnmatchedLaborRow,
    costEstimateCountRows, setCostEstimateCountRows,
    costEstimateFixtureMaterials,
    costEstimateMaterialTotalRoughIn,
    costEstimateMaterialTotalTopOut,
    costEstimateMaterialTotalTrimSet,
    laborRateInput, setLaborRateInput,
    drivingCostRate, setDrivingCostRate,
    hoursPerTrip, setHoursPerTrip,
    laborBookVersions,
    laborBookEntries,
    selectedLaborBookVersionId, setSelectedLaborBookVersionId,
    laborBookEntriesVersionId, setLaborBookEntriesVersionId,
    costEstimateBidIdRef,
    estimatorCostUseFlat,
    estimatorCostPerCount,
    estimatorCostFlatAmount,
    travelPeople, setTravelPeople,
    travelNights, setTravelNights,
    travelMealsRate, setTravelMealsRate,
    travelHotelRate, setTravelHotelRate,
    costEstimateEquipmentRows, setCostEstimateEquipmentRows,
    pricingEquipmentRows,
    costEstimatePermitRows, setCostEstimatePermitRows,
    pricingPermitRows,
    costEstimateSubcontractorRows, setCostEstimateSubcontractorRows,
    pricingSubcontractorRows,
    costEstimateWasteRows, setCostEstimateWasteRows,
    pricingWasteRows,
    costEstimateOtherRows, setCostEstimateOtherRows,
    pricingOtherRows,
    teamLaborDataForBids,
    bidAssignedCosts,
    priceBookVersions,
    templatePriceBookVersions,
    defaultPriceBookTemplateId, versionClonePricingSourceId, rememberLastPriceBookTemplate,
    priceBookEntries, setPriceBookEntries,
    bidPricingAssignments,
    bidCountRowCustomPrices,
    bidCountRowSubmissionHides,
    bidVersions, selectedBidVersionId, setSelectedBidVersionId, selectedBidVersionIdRef, switchActiveVersion,
    pricingResolve, retryPricingResolve, costEstimateResolve,
    selectedPricingVersionId, setSelectedPricingVersionId, pricingPricesReady,
    pricingCountRows,
    pricingCostEstimate,
    pricingLaborRows,
    pricingMaterialTotalRoughIn,
    pricingMaterialTotalTopOut,
    pricingMaterialTotalTrimSet,
    pricingLaborRate,
    pricingFixtureMaterialsFromTakeoff,
    refreshAfterCountsChange, loadMaterialTemplates,
    loadTakeoffBookVersions, loadTakeoffBookEntries, saveBidSelectedTakeoffBookVersion,
    loadCostEstimateData,
    loadLaborBookVersions, loadLaborBookEntries,
    loadTemplatePriceBookVersions, loadBidPricings, loadBidVersions, loadPriceBookEntries, loadBidPricingAssignments, loadPricingDataForBid,
    saveBidSelectedPriceBookVersion,
  } = useBidPricingEngine({
    selectedBidForCounts,
    selectedBidForTakeoff,
    selectedBidForCostEstimate,
    selectedBidForPricing,
    activeTab,
    selectedServiceTypeId,
    authUser,
    twinUserIds,
    setError,
    loadBids,
  })


  // Bid history Put back (punch list #73, PR 4): a value put back from the History window reads the
  // open bid again: its counts, takeoff lines and labor (refreshAfterCountsChange), its prices, and
  // the bid itself for an Edit Bid value. The latest handler sits in a ref so one listener serves.
  const onBidPutBackRef = useRef<(d: BidHistoryPutBackDetail) => void>(() => {})
  onBidPutBackRef.current = (d) => {
    if (d.table === 'bids') void loadBids()
    if (selectedBidForCounts?.id === d.bidId) refreshAfterCountsChange()
    // A put back on the bid's book pick re-resolves the book inside the pricing engine (v2.5130);
    // reloading the current book's prices here would race it with the old book's rows.
    if (selectedBidForPricing?.id === d.bidId && !bidPutBackMovesBookPick(d.table)) {
      void Promise.all([loadBidPricingAssignments(d.bidId, selectedPricingVersionId), loadPricingDataForBid(d.bidId)])
    }
  }
  useEffect(() => {
    const hear = (e: Event) => {
      const d = (e as CustomEvent<BidHistoryPutBackDetail>).detail
      if (d?.bidId) onBidPutBackRef.current(d)
    }
    window.addEventListener(BID_HISTORY_PUT_BACK_EVENT, hear)
    return () => window.removeEventListener(BID_HISTORY_PUT_BACK_EVENT, hear)
  }, [])

  // Cover Letter tab
  const [coverLetterInclusionsByBid, setCoverLetterInclusionsByBid] = useState<Record<string, string>>({})
  const [coverLetterExclusionsByBid, setCoverLetterExclusionsByBid] = useState<Record<string, string>>({})
  const [coverLetterTermsByBid, setCoverLetterTermsByBid] = useState<Record<string, string>>({})
  const [coverLetterIncludeDesignDrawingPlanDateByBid, setCoverLetterIncludeDesignDrawingPlanDateByBid] = useState<Record<string, boolean>>({})
  const [coverLetterCustomAmountByBid, setCoverLetterCustomAmountByBid] = useState<Record<string, string>>({})
  const [coverLetterUseCustomAmountByBid, setCoverLetterUseCustomAmountByBid] = useState<Record<string, boolean>>({})
  const [coverLetterIncludeSignatureByBid, setCoverLetterIncludeSignatureByBid] = useState<Record<string, boolean>>({})
  const [coverLetterIncludeFixturesPerPlanByBid, setCoverLetterIncludeFixturesPerPlanByBid] = useState<Record<string, boolean>>({})

  // Package map (v2.2374): the 🗺 Map button on the Send to strip opens a read-only
  // tree of the bid — GC packets → versions → prices. Cost (for margins) rides the
  // Pricing tab's loaded data; opening the map loads it when it isn't this bid's yet.
  const [packageMapBid, setPackageMapBid] = useState<{
    id: string
    bid_number: string | null
    project_name: string | null
    bid_date_sent: string | null
    selected_price_book_version_id: string | null
    distance_from_office: string | null
    gcName: string | null
  } | null>(null)
  function openPackageMap(bid: BidWithBuilder, gcName: string | null) {
    setPackageMapBid({
      id: bid.id,
      bid_number: bid.bid_number ?? null,
      project_name: bid.project_name ?? null,
      bid_date_sent: bid.bid_date_sent ?? null,
      selected_price_book_version_id: bid.selected_price_book_version_id ?? null,
      distance_from_office: bid.distance_from_office ?? null,
      gcName,
    })
    if ((pricingCostEstimate as { bid_id?: string } | null)?.bid_id !== bid.id) void loadPricingDataForBid(bid.id)
  }
  const packageMapSharedCost =
    packageMapBid && (pricingCostEstimate as { bid_id?: string } | null)?.bid_id === packageMapBid.id
      ? computeSharedBidCost({
          costEstimate: pricingCostEstimate,
          laborRows: pricingLaborRows,
          materialTotalRoughIn: pricingMaterialTotalRoughIn,
          materialTotalTopOut: pricingMaterialTotalTopOut,
          materialTotalTrimSet: pricingMaterialTotalTrimSet,
          laborRate: pricingLaborRate,
          distanceFromOffice: packageMapBid.distance_from_office,
          countRowsLen: pricingCountRows.length,
          equipmentRows: pricingEquipmentRows,
          permitRows: pricingPermitRows,
          subcontractorRows: pricingSubcontractorRows,
          wasteRows: pricingWasteRows,
          otherRows: pricingOtherRows,
          teamLaborCost: teamLaborDataForBids.find((r) => r.bidId === packageMapBid.id)?.bidCost ?? 0,
        })
      : null
  /** Map click-through: VIEW the price on the Pricing tab (session-only — never re-stars). */
  async function openPriceFromPackageMap(versionId: string | null, pricingId: string) {
    const bidId = packageMapBid?.id
    setPackageMapBid(null)
    if (!bidId) return
    if (versionId && versionId !== selectedBidVersionId) await switchActiveVersion(bidId, versionId)
    setSelectedPricingVersionId(pricingId)
    void loadPriceBookEntries(pricingId)
    if (activeTab !== 'pricing') selectBidsTab('pricing')
  }

  /** Set selected bid for Counts, Takeoffs, Labor, Pricing, Submission, RFI, Change Order, and Lien Release so selection stays in sync across tabs. */
  function setSharedBid(bid: BidWithBuilder | null) {
    rememberSharedBidId(bid?.id ?? null) // survives a refresh after a tab click strips bidId (J11-F2/N2)
    setSelectedBidForCounts(bid)
    setSelectedBidForTakeoff(bid)
    setSelectedBidForCostEstimate(bid)
    setSelectedBidForPricing(bid)
    setSelectedBidForSubmission(bid)
    setSelectedBidForRfi(bid)
    setSelectedBidForChangeOrder(bid)
    setSelectedBidForLienRelease(bid)
  }

  const sayWaitForSave = () => showToast('Wait for the current tab to finish saving.', 'info')
  const waitForSave = tabSaving && !!workspace
  useEffect(
    () => (waitForSave ? holdBack(() => showToast('Wait for the current tab to finish saving.', 'info')) : undefined),
    [waitForSave, showToast],
  )

  function pressAiMode(ai: boolean) {
    setAiPressed(ai)
    writeAiMode(authUser?.id, ai)
    setSearchParams((p) => withAiMode(p, ai), { replace: true })
  }

  /** The open bid closes the way the browser's Back does: the address goes back to the board, and the effect below closes it. */
  function closeWorkspace() {
    if (tabSaving) return sayWaitForSave()
    if (workspaceClosing.current) return
    if ((location.state as { aiBoardBelow?: boolean } | null)?.aiBoardBelow) {
      workspaceClosing.current = true
      navigate(-1)
    } else setSearchParams({ tab: 'bid-board', [AI_MODE_PARAM]: 'ai' }, { replace: true })
  }

  /**
   * A bid's details over the AI list, on a screen too narrow for both. They open and close as a bid does: the address
   * names them, opening adds one entry, and *Next bid* adds none.
   */
  function showAiDetails(bidId: string | null) {
    if (workspaceClosing.current) return
    const put = (p: URLSearchParams) => withAiDetails(p, bidId)
    if (bidId && aiDetails) setSearchParams(put, { replace: true, state: location.state })
    else if (bidId) pushKeepingScroll(() => setSearchParams(put, { state: { aiListBelow: true } }))
    else if ((location.state as { aiListBelow?: boolean } | null)?.aiListBelow) {
      workspaceClosing.current = true
      navigate(-1)
    } else setSearchParams(put, { replace: true })
  }

  /** Open a bid over the AI board, or move the open one to another tab. Opening adds one entry to the browser's history; moving adds none. */
  function goToWorkspace(bid: BidWithBuilder, view: AiView) {
    setAiPressed(true)
    setWorkspace({ id: bid.id, view })
    if (view !== 'plans') {
      setActiveTab(view)
      setSharedBid(bid)
    }
    const open = (p: URLSearchParams) => withAiOpenBid(p, { id: bid.id, view })
    if (workspace) setSearchParams(open, { replace: true, state: location.state })
    else pushKeepingScroll(() => setSearchParams(open, { state: { aiBoardBelow: true } }))
  }

  function openWorkspace(bid: BidWithBuilder, tab: AiView) {
    if (!aiBoard || (tab !== 'plans' && !bidsTabOpenFor(tab, myRole))) return
    if (tabSaving && tab !== 'plans' && tab !== activeTab) return sayWaitForSave()
    goToWorkspace(bid, tab)
  }

  // The address says which bid is open over the AI board: a reload comes back to it, and the browser's Back closes it.
  useEffect(() => {
    const open = canSwitch ? aiOpenBidIn(location.search) : null
    workspaceClosing.current = false
    if (open) {
      setAiPressed(true)
      setWorkspace((was) => (was?.id === open.id && was.view === open.view ? was : open))
      return
    }
    // A link only Human's board can answer shows Human for this visit. What the device remembers stays.
    if (asksForHumanBoard(location.search)) setAiPressed(false)
    if (!aiDetailsIn(location.search)) window.history.scrollRestoration = 'auto'
    if (!workspace) return
    setWorkspace(null)
    setTabSaving(false)
    window.history.scrollRestoration = 'auto'
    if (new URLSearchParams(location.search).get('tab') !== 'bid-board') return
    setSharedBid(null)
    refreshBidFiles()
    astra?.refresh?.()
    // Runs when the address changes, never when a bid, a file or Astra's work is read again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search, canSwitch])

  useEffect(() => {
    if (!myRole) return
    const next = withoutAiPlans(new URLSearchParams(location.search), canSwitch)
    if (next) setSearchParams(next, { replace: true })
  }, [location.search, myRole, canSwitch, setSearchParams])

  /** Clear bid selection and remove bidId from URL so tab switches don't restore the old bid. */
  function closeSharedBidAndClearUrl() {
    if (focusedBid) return closeWorkspace()
    setSharedBid(null)
    setSearchParams((p) => {
      const next = new URLSearchParams(p)
      next.delete('bidId')
      return next
    }, { replace: true })
  }

  /** Select a bid and sync URL so tab switches show the same bid. */
  function selectBidAndSyncUrl(bid: BidWithBuilder, tab: typeof activeTab) {
    if (aiBoard && (boardOpen || focusedBid) && isBidWorkflowTab(tab) && peopleBidById.has(bid.id)) return goToWorkspace(bid, tab)
    setSharedBid(bid)
    setSearchParams((p) => {
      const next = new URLSearchParams(p)
      dropAiMode(next)
      next.set('tab', tab)
      next.set('bidId', bid.id)
      return next
    }, { replace: true })
  }

  const [countsImportRequest, setCountsImportRequest] = useState(0)
  // Robot fixtures (punch list #221, PR 3b): the status sheet's door opens the window on the Counts tab; Open sheet
  // in the window opens the Plans panel at that page.
  const [reference,setReference] = useState<RobotReference>()
  const referenceTab = useRef(activeTab)
  useEffect(() => {
    if (reference && referenceTab.current !== activeTab && reference.tab !== activeTab)
      setReference(undefined)
    referenceTab.current = activeTab
  }, [activeTab, reference])
  const [robotFixturesRequest, setRobotFixturesRequest] = useState(0)
  const [plansPanelPage, setPlansPanelPage] = useState<{ page: number; nonce: number } | null>(null)
  // Bid flow doors (v2.3216): a step on any strip opens its destination — the Edit
  // window or one of the workflow tabs — and then LANDS on the field the step is
  // about (scroll, focus, a fading ring). One handler for the five workflow-tab
  // strips; the board's opened row does the same through its own props.
  function bidFlowDoorAllowed(door: BidFlowDoor): boolean {
    return door != null && (myRole !== 'superintendent' || (door !== 'pricing' && door !== 'cover-letter'))
  }
  function openBidFlowDoor(bid: BidWithBuilder, door: BidFlowDoor, step: BidFlowStep) {
    if (!bidFlowDoorAllowed(door)) return
    if (door === 'edit') openEditBid(bid)
    // 'accounts' (v2.3574) is the Bid Board's own door — the board opens the Job accounts question before it reaches here.
    else if (door && door !== 'review' && door !== 'accounts') selectBidAndSyncUrl(bid, door)
    // v2.3227: Count & import opens the Import Counts dialog itself; the landing
    // then rings the paste box (the button is the fallback if the dialog is slow).
    if (door === 'counts' && step.key === 'count') setCountsImportRequest((n) => n + 1)
    landOnBidFlowTarget(step.target)
  }

  useEffect(() => {
    if (activeTab !== 'submission-followup') return
    const id = setInterval(() => setTick((t) => t + 1), 60_000)
    return () => clearInterval(id)
  }, [activeTab])

  useEffect(() => {
    if (activeTab !== 'submission-followup' || !selectedBidForSubmission?.id || !authUser?.id) return
    void (async () => {
      try {
        await upsertBidNotesReadWatermark(authUser.id, selectedBidForSubmission.id)
      } catch {
        /* ignore if migration not applied or RLS */
      }
    })()
  }, [activeTab, selectedBidForSubmission?.id, authUser?.id])

  useEffect(() => {
    if (!bidFormOpen || !pendingBidFormFocus) return
    const which = pendingBidFormFocus
    const timeoutId = window.setTimeout(() => {
      const el = document.getElementById(BID_FORM_FOCUS_ELEMENT_ID[which])
      if (el instanceof HTMLElement) {
        // One landing style (v2.3228): the same blue ring + fade the bid flow doors
        // use, instead of the amber outline this effect used to paint inline.
        landOnElement(el)
        if (el instanceof HTMLInputElement) el.select()
        // v2.3334: one settle pass once the bid window has finished laying out its
        // sections — an instant scroll to the same spot, a no-op when the smooth
        // landing above already got there and the only scroll that runs at all in
        // a hidden document (smooth scrolling is skipped there). Scheduled here,
        // not in the effect, because resetting the pending focus below re-runs the
        // effect and its cleanup.
        window.setTimeout(() => {
          if (!el.isConnected) return
          try {
            el.scrollIntoView({ behavior: 'auto', block: 'center' })
          } catch {
            /* jsdom */
          }
        }, 600)
      }
      setPendingBidFormFocus(null)
    }, 50)
    return () => window.clearTimeout(timeoutId)
  }, [bidFormOpen, pendingBidFormFocus, setPendingBidFormFocus])

  const archiveWorkingBoardBid = useCallback(
    async (bidId: string) => {
      if (!authUser?.id) return
      const bid = bids.find((b) => b.id === bidId)
      if (!canUserArchiveBidOnWorkingBoard(bid, authUser.id, myRole)) {
        showToast('You can only archive unsent bids that are not won, lost, or started/complete.', 'error')
        return
      }
      setArchiveWorkingBoardBusyBidId(bidId)
      try {
        const archivedRows = await withSupabaseRetry(
          async () =>
            supabase
              .from('bids')
              .update({
                working_board_archived_at: new Date().toISOString(),
                working_board_archived_by: authUser.id,
              })
              .eq('id', bidId)
              .select('id'),
          'archive working board bid',
        )
        if (bidUpdateRefused(archivedRows)) throw new Error(BID_UPDATE_NOT_APPLIED_MESSAGE)
        const rows = await loadBids()
        showToast('Archived. Put it back from this window, or from Bid Board → Archived.', 'success')
        setEditingBid((prev) => {
          if (!prev || prev.id !== bidId) return prev
          const fresh = rows.find((b) => b.id === bidId)
          return fresh ?? prev
        })
      } catch (e: unknown) {
        showToast(formatErrorMessage(e, 'Failed to archive bid'), 'error')
      } finally {
        setArchiveWorkingBoardBusyBidId(null)
      }
    },
    [authUser?.id, bids, myRole, showToast, loadBids, setEditingBid],
  )

  const unarchiveWorkingBoardBid = useCallback(
    async (bidId: string) => {
      if (!authUser?.id) return
      setArchiveWorkingBoardBusyBidId(bidId)
      try {
        const rows0 = await withSupabaseRetry(
          async () =>
            supabase
              .from('bids')
              .update({ working_board_archived_at: null, working_board_archived_by: null })
              .eq('id', bidId)
              .select('id'),
          'unarchive working board bid',
        )
        if (bidUpdateRefused(rows0)) throw new Error(BID_UPDATE_NOT_APPLIED_MESSAGE)
        const rows = await loadBids()
        showToast('Back on the Unsent / Working board.', 'success')
        setEditingBid((prev) => {
          if (!prev || prev.id !== bidId) return prev
          const fresh = rows.find((b) => b.id === bidId)
          return fresh ?? prev
        })
      } catch (e: unknown) {
        showToast(formatErrorMessage(e, 'Failed to put the bid back on the board'), 'error')
      } finally {
        setArchiveWorkingBoardBusyBidId(null)
      }
    },
    [authUser?.id, showToast, loadBids, setEditingBid],
  )

  // The Estimator / Account Man dropdowns' names, so a refusal can say who may archive the bid.
  const archiveReasonNames = useMemo<ArchiveReasonNames>(
    () => Object.fromEntries(estimatorUsers.map((u) => [u.id, u.name || u.email])),
    [estimatorUsers],
  )

  const promptArchiveWorkingBoardBid = useCallback(
    (bidId: string) => {
      if (!authUser?.id) return
      const bid = bids.find((b) => b.id === bidId)
      // A greyed button still fires: say why, with the door, in the kernel's words.
      const blocked = archiveFromBoardBlockedReason(bid, authUser.id, myRole, archiveReasonNames, gcPacketsByBid[bidId])
      if (blocked) {
        showToast(blocked, 'error')
        return
      }
      if (!canUserArchiveBidOnWorkingBoard(bid, authUser.id, myRole)) {
        showToast('You can only archive unsent bids that are not won, lost, or started/complete.', 'error')
        return
      }
      const label =
        (bid?.project_name?.trim() || bid?.bid_number?.trim() || '').trim() || 'this bid'
      setWorkingBoardArchiveConfirmBidId(bidId)
      setWorkingBoardArchiveConfirmLabel(label)
    },
    [authUser?.id, bids, myRole, showToast, archiveReasonNames, gcPacketsByBid],
  )

  useEffect(() => {
    if (!workingBoardArchiveConfirmBidId) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeWorkingBoardArchiveConfirm()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [workingBoardArchiveConfirmBidId, closeWorkingBoardArchiveConfirm])

  async function downloadApprovalPdf() {
    const b = selectedBidForSubmission
    if (!b) return
    await downloadApprovalPdfDoc({
      bid: b,
      serviceTypes,
      coverLetter: {
        useCustomAmount: coverLetterUseCustomAmountByBid[b.id] === true,
        customAmount: coverLetterCustomAmountByBid[b.id] ?? '',
        inclusions: coverLetterInclusionsByBid[b.id] ?? '',
        // The bid's own entries; the PDF falls back to the org's wording, then the built-in, as the letter does.
        exclusions: coverLetterExclusionsByBid[b.id],
        terms: coverLetterTermsByBid[b.id],
        includeDesignDrawingPlanDate: coverLetterIncludeDesignDrawingPlanDateByBid[b.id] !== false,
        includeFixturesPerPlan: coverLetterIncludeFixturesPerPlanByBid[b.id] !== false,
        includeSignature: coverLetterIncludeSignatureByBid[b.id] === true,
        altsLayout: readCoverLetterAltsLayout(),
      },
    })
  }

  useEffect(() => {
    loadRole()
  }, [authUser?.id])

  useEffect(() => {
    const params = new URLSearchParams(location.search)
    if (params.get('lostSummary') !== '1') return
    const tabUid = params.get('lostSummaryTab')?.trim() || null
    setLostSummaryInitialStaffTab(tabUid)
    setBidBoardSectionOpen((p) => ({ ...p, lost: true }))
    setLostSummaryModalOpen(true)
    setActiveTab('bid-board')
    setSearchParams(
      (p) => {
        const next = new URLSearchParams(p)
        next.delete('lostSummary')
        next.delete('lostSummaryTab')
        return next
      },
      { replace: true },
    )
  }, [location.search, setSearchParams])

  /** Journey map P-B1: the only Bids tabs a primary (customer-side principal) may hold. */

  // Lazy projects fetch for the bid form's linked-project picker (first open only).
  useEffect(() => {
    if (!bidFormOpen || projectsForPicker !== null) return
    let cancelled = false
    void (async () => {
      const { data } = await supabase.from('projects').select('id, name, project_number').order('name')
      if (cancelled) return
      setProjectsForPicker((data ?? []) as Array<{ id: string; name: string | null; project_number: string | null }>)
    })()
    return () => {
      cancelled = true
    }
  }, [bidFormOpen, projectsForPicker])

  // Projects card "+ Bid" deep link (?newBid=true&project=<id>): open New Bid
  // pre-linked to the project. Gated on auth so a cold load doesn't fire before
  // the session resolves (handle-gating rule); params strip once it fires.
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    if (params.get('newBid') !== 'true') return
    if (!authUser?.id) return
    const projectIdParam = params.get('project')?.trim() || null
    void (async () => {
      let project: { id: string; name: string | null } | null = null
      if (projectIdParam) {
        const { data } = await supabase.from('projects').select('id, name').eq('id', projectIdParam).maybeSingle()
        project = (data as { id: string; name: string | null } | null) ?? null
      }
      openNewBidFromProject(project)
    })()
    setSearchParams((p) => {
      const next = new URLSearchParams(p)
      next.delete('newBid')
      next.delete('project')
      return next
    }, { replace: true })
    // openNewBidFromProject reads latest form/service-type state when the IIFE runs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search, authUser?.id, setSearchParams])

  // The URL router and everything a link to a bid does (hooks/useBidsDeepLinks).
  const {
    bidBoardDeepLinkHighlightId,
    bidBoardDeepLinkHighlightGen,
    builderReviewDeepLinkHighlightCustomerId,
    builderReviewDeepLinkHighlightGen,
    workingBoardDeepLinkBidId,
    onWorkingBoardDeepLinkHandled,
    applyBidBoardDeepLinkToBid,
    applyBuilderReviewDeepLinkFromBid,
    openBuilderLensForCustomer,
  } = useBidsDeepLinks({
    bids,
    serviceTypeCount: serviceTypes.length,
    selectedServiceTypeId,
    setSelectedServiceTypeId,
    myRole,
    authUserId: authUser?.id,
    twinUserIds,
    hasSelectedBid: !!selectedBidForCounts,
    showToast,
    roleGateBounce,
    setActiveTab,
    setSharedBid,
    setSelectedBidForSubmission,
    setSubmissionSectionOpen,
    setBidBoardSectionOpen,
    submissionSummaryCardRef,
    openNewBid: () => openNewBid(),
    openEditBid: (bid) => openEditBid(bid),
  })

  // The load gates (hooks/useBidsPageData): the trades once the role is known, then the page's data per trade or, on By builder, for every trade.
  useBidsLoadGates(pageData, {
    activeTab,
    selectedServiceTypeId,
    setLoading,
    loadBooks: () => [loadTakeoffBookVersions(), loadLaborBookVersions(), loadTemplatePriceBookVersions(), loadMaterialTemplates()],
  })

  useEffect(() => {
    if ((activeTab !== 'labor' && activeTab !== 'takeoffs') || !selectedBidForCostEstimate?.id) {
      if (!selectedBidForCostEstimate?.id) {
        costEstimateBidIdRef.current = null
        setCostEstimate(null)
        setCostEstimateLaborRows([])
        setCostEstimateUnmatchedLaborRows([])
        setCostEstimateCountRows([])
        setSelectedLaborBookVersionId(null)
        setCostEstimateDistanceInput('')
      }
      return
    }
    setCostEstimateDistanceInput(selectedBidForCostEstimate.distance_from_office ?? '')
    const bidId = selectedBidForCostEstimate.id
    const bidJustChanged = costEstimateBidIdRef.current !== bidId
    if (bidJustChanged) {
      costEstimateBidIdRef.current = bidId
      // The trade's one book when none is saved for this bid (v2.3597: the robot book, never an archived one)
      const savedLaborBookId = selectedBidForCostEstimate.selected_labor_book_version_id
      if (!savedLaborBookId && laborBookVersions.length > 0) {
        const tradeBookId = laborBookForTrade(laborBookVersions)?.id
        if (tradeBookId) {
          setSelectedLaborBookVersionId(tradeBookId)
        }
      } else {
        setSelectedLaborBookVersionId(savedLaborBookId ?? null)
      }
    }
    const laborBookVersionId = bidJustChanged
      ? (selectedBidForCostEstimate.selected_labor_book_version_id ?? laborBookForTrade(laborBookVersions)?.id ?? null)
      : selectedLaborBookVersionId
    // J11-F1: count rows are per Version, and the engine reads the active version from a
    // bid-tagged ref. Loading before that ref points at THIS bid filtered on the wrong version
    // and rendered "Add fixtures in the Counts tab first." on every versioned bid until a tab
    // round-trip. Mirror the Counts effect: resolve the version first, then load.
    let cancelled = false
    void (async () => {
      if (!shouldLoadCostEstimate({ bidId, resolvedFor: selectedBidVersionIdRef.current, versionId: selectedBidVersionId })) {
        if (selectedBidVersionIdRef.current?.bidId === bidId) return // ref ahead of state; the pending state change re-runs this effect
        const versions = (await loadBidVersions(bidId)) ?? []
        if (cancelled) return
        const picked = pickActiveVersion({ savedVersionId: selectedBidForCostEstimate.selected_bid_version_id, bidVersions: versions })
        setSelectedBidVersionId(bidId, picked)
        if (!loadAfterResolve({ picked, versionId: selectedBidVersionId })) return // the state change re-runs this effect
      }
      if (cancelled) return
      await loadCostEstimateData(bidId, laborBookVersionId)
    })()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeTab,
    selectedBidForCostEstimate?.id,
    selectedBidForCostEstimate?.selected_labor_book_version_id,
    selectedLaborBookVersionId,
    laborBookVersions,
    selectedBidVersionId,
  ])

  // J11 telemetry: the genuine empty state, once per bid it is shown for. `version_resolved`
  // is true by construction (the panel kernel never yields 'empty' while unresolved) — a row
  // with anything else means the false-empty bug is back.
  const laborPanel = laborEmptyState({
    resolved: pricingResolvePanel(costEstimateResolve, selectedBidForCostEstimate?.id ?? null) !== 'skeleton',
    rowCount: costEstimateCountRows.length,
  })
  useEffect(() => {
    if (activeTab !== 'labor' || laborPanel !== 'empty' || !selectedBidForCostEstimate?.id) return
    recordNavClick(
      authUser?.id,
      myRole,
      'labor_tab_empty_state_shown',
      `/bids?tab=labor&rows=${costEstimateCountRows.length}&version_resolved=${costEstimateResolve.bidId === selectedBidForCostEstimate.id}`,
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, laborPanel, selectedBidForCostEstimate?.id])


  // The Edit Bid controller (hooks/useBidEditController): the Bid window's doors, its autosave and close
  // guard, Create bid / Create and open counts, delete — called where this code stood.
  const {
    openNewBid,
    openNewBidFromProject,
    openNewBidWithCustomer,
    openEditBid,
    closeBidForm,
    saveLossReasonFromLostSummaryModal,
    tradeSwitch,
    bidAutosave,
    markBidOutcomePersistedByPanel,
    requestCloseBidForm,
    closeBidFormWithoutSaving,
    saveBid,
    saveBidAndOpenCounts,
    deleteBid,
    besideOffered,
  } = useBidEditController({
    plumbingServiceTypeId: plumbingServiceTypeIdOf(serviceTypes),
    bidWindow,
    bidForm,
    attestation,
    authUser,
    profileName,
    myRole,
    bids,
    loadBids,
    selectedServiceTypeId,
    setSelectedServiceTypeId,
    setError,
    showToast,
    noteRobotReviewRevision,
    offerRobotEnvelope,
    syncFreshBidIntoSelections,
    openCountsForBid,
  })

  function handleLastContactClick(bid: BidWithBuilder) {
    setSelectedBidForSubmission(bid)
    setActiveTab('submission-followup')
  }

  /** After a bid row changes, every tab holding that bid gets the fresh copy. */
  function syncFreshBidIntoSelections(bidId: string, rows: BidWithBuilder[]) {
    const fresh = rows.find((b) => b.id === bidId)
    if (!fresh) return
    if (selectedBidForCounts?.id === bidId) setSelectedBidForCounts(fresh)
    if (selectedBidForSubmission?.id === bidId) setSelectedBidForSubmission(fresh)
    if (selectedBidForTakeoff?.id === bidId) setSelectedBidForTakeoff(fresh)
    if (selectedBidForCostEstimate?.id === bidId) setSelectedBidForCostEstimate(fresh)
    if (selectedBidForPricing?.id === bidId) setSelectedBidForPricing(fresh)
  }

  function openCountsForBid(bidId: string, rows: BidWithBuilder[]) {
    const bid = rows.find((b) => b.id === bidId)
    if (bid && aiBoard && (boardOpen || focusedBid)) {
      goToWorkspace(bid, 'counts')
    } else if (bid) {
      setSharedBid(bid)
      setActiveTab('counts')
      setSearchParams((p) => {
        const next = new URLSearchParams(p)
        next.set('tab', 'counts')
        next.set('bidId', bidId)
        return next
      }, { replace: true })
    } else {
      setActiveTab('counts')
      setSearchParams((p) => {
        const next = new URLSearchParams(p)
        next.set('tab', 'counts')
        return next
      }, { replace: true })
    }
  }

  async function saveBidSubmissionQuickAdd(bidId: string, value: string) {
    const { data: updatedRows, error: err } = await supabase
      .from('bids')
      .update({ bid_submission_link: value.trim() || null })
      .eq('id', bidId)
      .select('id')
    if (err) {
      setError(err.message)
      return
    }
    if (bidUpdateRefused(updatedRows)) {
      setError(BID_UPDATE_NOT_APPLIED_MESSAGE)
      return
    }
    const rows = await loadBids()
    const fresh = rows.find((b) => b.id === bidId)
    if (fresh) {
      if (selectedBidForCounts?.id === bidId) setSelectedBidForCounts(fresh)
      if (selectedBidForSubmission?.id === bidId) setSelectedBidForSubmission(fresh)
      if (selectedBidForTakeoff?.id === bidId) setSelectedBidForTakeoff(fresh)
      if (selectedBidForCostEstimate?.id === bidId) setSelectedBidForCostEstimate(fresh)
      if (selectedBidForPricing?.id === bidId) setSelectedBidForPricing(fresh)
    }
  }

  function openGcBuilderOrCustomerModal(bid: BidWithBuilder) {
    if (bid.customer_id && bid.customers) {
      setViewingCustomer(bid.customers)
      setViewingGcBuilder(null)
    } else if (bid.gc_builder_id && bid.bids_gc_builders) {
      setViewingGcBuilder(bid.bids_gc_builders)
      setViewingCustomer(null)
    }
  }

  const bidsTyped = bids as BidWithBuilder[]

  const boardBids = useMemo(() => peopleBids.map(b => ({...b, lastEntry:lastContactFromEntries[b.id]})), [peopleBids,lastContactFromEntries])
  const workingBoardEligibleBids = useMemo(() => {
    if (!authUser?.id) return []
    return bids.filter(
      (b) =>
        (b.estimator_id === authUser.id || b.account_manager_id === authUser.id) &&
        bidEligibleForWorkingBoardArchive(b),
    )
  }, [bids, authUser?.id])

  const workingBoardVisibleBids = useMemo(() => {
    return workingBoardEligibleBids.filter((b) => statusOf(b) === 'active')
  }, [workingBoardEligibleBids])

  const workingBoardArchivedBids = useMemo(() => {
    if (myRole === 'dev') {
      return bids.filter((b) => bidEligibleForWorkingBoardArchive(b) && !!b.working_board_archived_at)
    }
    return workingBoardEligibleBids.filter((b) => !!b.working_board_archived_at)
  }, [bids, myRole, workingBoardEligibleBids])

  /** One place for tab switches: state + the ?tab= URL param (v2.1331 dedupe). */
  const selectBidsTab = (tab: typeof activeTab) => {
    if (focusedBid && isBidWorkflowTab(tab)) return goToWorkspace(focusedBid, tab)
    setActiveTab(tab)
    // The mode leaves the address with the board; the page keeps it for the way back.
    if (canSwitch && boardOpen && !asksForHumanBoard(location.search)) setAiPressed(aiBoard)
    setSearchParams((p) => {
      const next = new URLSearchParams(p)
      dropAiMode(next)
      next.set('tab', tab)
      // Clicking a tab yourself means "take me to the page", never "replay my
      // old deep-link jump" (v2.2043) — drop any lingering bidId.
      next.delete('bidId')
      return next
    })
  }
  // A permit chip pressed on a bid opens Followup's Permit news marked on that bid (punch list #401). The mark leaves with the lens.
  useEffect(() => {
    openPermitNewsRef.current = (bidId) => {
      setPermitNewsFocusBidId(bidId)
      selectBidsTab('permit-news')
    }
  })
  useEffect(() => {
    if (activeTab !== 'permit-news') setPermitNewsFocusBidId(null)
  }, [activeTab])

  /** The version bar above Counts, Takeoffs, Pricing and the Cover Letter; the last two also carry the pricing resolve panel. */
  const renderBidVersionPicker = (bid: BidWithBuilder, options?: { withResolvePanel?: boolean }) => {
    const gcName = bid.customers?.name ?? bid.bids_gc_builders?.name ?? null
    return (
      <BidVersionPicker
        onGoToCoverLetter={() => selectBidsTab('cover-letter')}
        bidId={bid.id}
        bidVersions={bidVersions}
        selectedBidVersionId={selectedBidVersionId}
        currentPricingId={selectedPricingVersionId}
        fallbackPricingSourceId={versionClonePricingSourceId}
        onSwitch={(versionId) => switchActiveVersion(bid.id, versionId)}
        reloadVersions={() => Promise.all([loadBidVersions(bid.id), loadBidPricings(bid.id)]).then(() => {})}
        pricingSourceNames={Object.fromEntries([...priceBookVersions, ...templatePriceBookVersions].map((v) => [v.id, v.name]))}
        bidGcName={gcName}
        bidDateSent={bid.bid_date_sent ?? null}
        resolvePanel={options?.withResolvePanel ? pricingResolvePanel(pricingResolve, bid.id) : undefined}
        onOpenMap={() => openPackageMap(bid, gcName)}
      />
    )
  }
  const BIDS_WORKING_TAB_LABEL = 'Unsent/Working'

  const { inboxCount: workingInboxCount } = useWorkingBoardInboxCount(authUser?.id, workingBoardVisibleBids)
  const workingInboxBadgeText = workingInboxCount > 9 ? '9+' : String(workingInboxCount)
  const bidsWorkingTabButton = (
    <span
      data-tabkey="working"
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        flexShrink: 0,
      }}
    >
      <button
        type="button"
        onClick={() => selectBidsTab('working')}
        aria-label={
          workingInboxCount > 0
            ? `${BIDS_WORKING_TAB_LABEL}, ${workingInboxCount} in inbox`
            : BIDS_WORKING_TAB_LABEL
        }
        style={tabStyle(activeTab === 'working')}
      >
        {BIDS_WORKING_TAB_LABEL}
      </button>
      {workingInboxCount > 0 ? (
        <span
          aria-hidden
          style={{
            position: 'absolute',
            top: 2,
            right: 2,
            minWidth: '0.875rem',
            height: '0.875rem',
            padding: '0 0.2rem',
            borderRadius: 9999,
            background: '#dc2626',
            color: 'white',
            fontSize: '0.625rem',
            fontWeight: 700,
            lineHeight: '0.875rem',
            textAlign: 'center',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxSizing: 'content-box',
          }}
        >
          {workingInboxBadgeText}
        </span>
      ) : null}
    </span>
  )

  const bidsBidCostsTabButton =
    canSeeBidCosts(myRole) ? (
      <button
        type="button"
        data-tabkey="bid-costs"
        onClick={() => selectBidsTab('bid-costs')}
        style={tabStyle(activeTab === 'bid-costs')}
      >
        Bid Costs
      </button>
    ) : null

  const bidsEstimatorsTabButton = (
    <button
      type="button"
      data-tabkey="estimators"
      onClick={() => selectBidsTab('estimators')}
      style={tabStyle(activeTab === 'estimators')}
    >
      Estimators
    </button>
  )

  /** The five board tabs as one single-row strip (centers when it fits, scrolls when it doesn't). */
  const bidsBoardTabsStrip = (
    <ScrollableTabStrip activeKey={activeTab} activePeek={stripPeek} ariaLabel="Bid boards">
      <button
        type="button"
        data-tabkey="bid-board"
        onClick={() => selectBidsTab('bid-board')}
        style={tabStyle(activeTab === 'bid-board')}
      >
        Bid Board
      </button>
      {bidsTabOpenFor('robot-board', myRole) && (astra || robotBids.length > 0 || auditGate.anyAudits) ? (
        /* Pending-audit count renders as the same red inbox pill as Unsent/Working
           (v2.2531) — same "needs you" semantic, same visual language. */
        <span
          data-tabkey={activeTab === 'audits' ? 'audits' : 'robot-board'}
          style={{
            position: 'relative',
            display: 'inline-flex',
            alignItems: 'center',
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            onClick={() => {
              // Robots group (Followup precedent): entering lands on Audits when work is
              // pending (or it's the only lens), else the Robot Board. Re-clicking while
              // inside keeps the lens you picked.
              const inGroup = isRobotLens(activeTab)
              const landing =
                auditGate.anyAudits && (auditGate.pending > 0 || robotBids.length === 0)
                  ? 'audits'
                  : 'robot-board'
              selectBidsTab(inGroup ? activeTab : landing)
            }}
            style={tabStyle(isRobotLens(activeTab))}
            title="Robot Board and Audits, merged — twin-owned bids and the human audit queue, lenses inside"
            aria-label={
              auditGate.pending > 0
                ? `Team robot activity, ${auditGate.pending} audit${auditGate.pending === 1 ? '' : 's'} pending`
                : 'Team robot activity'
            }
          >
            {/* J10-F10: the tab read "🤖 9+" with no word for sighted users — name it. */}
            {'\u{1F916}'} Team robot activity
          </button>
          {auditGate.pending > 0 ? (
            <span
              aria-hidden
              title={`${auditGate.pending} robot audit${auditGate.pending === 1 ? '' : 's'} pending`}
              style={{
                position: 'absolute',
                top: 2,
                right: 2,
                minWidth: '0.875rem',
                height: '0.875rem',
                padding: '0 0.2rem',
                borderRadius: 9999,
                background: '#dc2626',
                color: 'white',
                fontSize: '0.625rem',
                fontWeight: 700,
                lineHeight: '0.875rem',
                textAlign: 'center',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxSizing: 'content-box',
              }}
            >
              {auditGate.pending > 9 ? '9+' : String(auditGate.pending)}
            </span>
          ) : null}
        </span>
      ) : null}
      {bidsTabOpenFor('builder-review', myRole) && (
      <span style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
      <button
        type="button"
        data-tabkey="builder-review"
        onClick={() => {
          // v2.2473: entering the group lands on the NEW Call queue lens by
          // default (superintendents can't see it — they keep By builder).
          // Re-clicking while already inside keeps the lens you picked (it
          // still clears any lingering bidId, per v2.2043).
          const inGroup = isFollowupLens(activeTab)
          selectBidsTab(inGroup ? activeTab : myRole === 'superintendent' ? 'builder-review' : 'call-queue')
        }}
        style={tabStyle(isFollowupLens(activeTab))}
        title="Builder Review and Submission & Followup, merged — flip between lenses inside"
      >
        Calls and follow-up
      </button>
      {/* Punch list #401: the reader's own permit news nobody has answered. The number is its own press, into the lens. */}
      {canPermits && permitNewsToAnswer > 0 ? (
        <button
          type="button"
          data-testid="followup-permit-news-count"
          onClick={() => {
            setPermitNewsFocusBidId(null)
            selectBidsTab('permit-news')
          }}
          aria-label={`${permitNewsToAnswer} permit news ${permitNewsToAnswer === 1 ? 'line' : 'lines'} to answer`}
          title="Permit news to answer on your bids"
          style={{ font: 'inherit', marginLeft: '-0.3rem', minWidth: '1.15rem', height: '1.15rem', padding: '0 0.3rem', borderRadius: 9999, border: 0, background: '#dc2626', color: 'white', fontSize: '0.68rem', fontWeight: 700, lineHeight: '1.15rem', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
        >
          {permitNewsToAnswer > 9 ? '9+' : String(permitNewsToAnswer)}
        </button>
      ) : null}
      </span>
      )}
      {bidsTabOpenFor('working', myRole) && bidsWorkingTabButton}
      {bidsTabOpenFor('bid-costs', myRole) && bidsBidCostsTabButton}
      {bidsTabOpenFor('estimators', myRole) && bidsEstimatorsTabButton}
    </ScrollableTabStrip>
  )

  const { customCosts: bidCountRowCustomCosts, reloadCustomCosts: reloadBidCustomCosts } = useBidCustomCosts(selectedBidForPricing?.id ?? null, selectedBidVersionId)

  // The crew rate stands in for a bid with no typed labor rate (punch list #128, PR 0): a bid whose
  // hours came from the book has a labor cost before anyone opens Labor. `effectiveLaborRate` was
  // the Labor tab's own read; Pricing, the print and the letter now read the same number.
  const { crewRate: pricingCrewRate } = useBidCrewRate(!!selectedBidForPricing)
  const pricingLaborRateEffective = effectiveLaborRate({ override: pricingLaborRate, companyRate: pricingCrewRate?.companyRate ?? null })

  // The sales tax rate lives on the bid (punch list #128 PR 1, v2.5653): the box on Takeoffs reads
  // `bids.tax_rate_pct`, else the company default, and writes the bid on blur. Before the migration
  // is pushed the column is absent from the row and the default stands, as it always did.
  const [bidTaxRateDefault, setBidTaxRateDefault] = useState<number | null>(null)
  useEffect(() => {
    let cancelled = false
    void loadBidTaxRateDefault(supabase).then((pct) => {
      if (!cancelled) setBidTaxRateDefault(pct)
    })
    return () => {
      cancelled = true
    }
  }, [])
  const taxRateBid = selectedBidForTakeoff ?? selectedBidForPricing ?? selectedBidForCostEstimate
  const taxRateBidOwn = (taxRateBid as (BidWithBuilder & { tax_rate_pct?: number | null }) | null)?.tax_rate_pct ?? null
  useEffect(() => {
    setCostEstimatePOModalTaxPercent(String(effectiveBidTaxRate(taxRateBidOwn, bidTaxRateDefault).pct))
  }, [taxRateBid?.id, taxRateBidOwn, bidTaxRateDefault])
  const commitBidTaxPercent = async (text: string) => {
    const bid = taxRateBid
    if (!bid) return
    const next = bidTaxRateToSave(text, bidTaxRateDefault)
    if (next === undefined) {
      setCostEstimatePOModalTaxPercent(String(effectiveBidTaxRate(taxRateBidOwn, bidTaxRateDefault).pct))
      showToast('The tax rate is a number from 0 to 100.', 'warning')
      return
    }
    if (next === taxRateBidOwn) return
    const { error } = await saveBidTaxRate(supabase, bid.id, next)
    if (error) {
      showToast(`Could not save the tax rate: ${error}`, 'error')
      return
    }
    const patch = (b: BidWithBuilder) => (b.id === bid.id ? ({ ...b, tax_rate_pct: next } as BidWithBuilder) : b)
    setBids((prev) => prev.map(patch))
    setSharedBid(patch(bid))
  }

  const { pricingRowsForGrid, pricingPackageSource, coverLetterPricingRows } = useBidPricingRows({
    selectedBidForPricing,
    selectedPricingVersionId,
    pricingCountRows,
    pricingCostEstimate,
    pricingMaterialTotalRoughIn,
    pricingMaterialTotalTopOut,
    pricingMaterialTotalTrimSet,
    pricingLaborRate: pricingLaborRateEffective.rate,
    costEstimatePOModalTaxPercent,
    bidPricingAssignments,
    bidCountRowCustomPrices,
    bidCountRowCustomCosts,
    bidCountRowSubmissionHides,
    priceBookEntries,
    pricingLaborRows,
    pricingFixtureMaterialsFromTakeoff,
  })

  const canPackageAndSendBidPricing =
    myRole === 'dev' ||
    myRole === 'master_technician' ||
    isAssistantLike(myRole) ||
    myRole === 'estimator'

  function getGcBuilderPhone(): string {
    if (gcCustomerId) {
      const customer = customers.find((c) => c.id === gcCustomerId)
      if (customer) {
        return extractContactInfo(customer.contact_info ?? null).phone || '—'
      }
    }
    if (editingBid?.bids_gc_builders) {
      return editingBid.bids_gc_builders.contact_number ?? '—'
    }
    return '—'
  }

  function getGcBuilderEmail(): string {
    if (gcCustomerId) {
      const customer = customers.find((c) => c.id === gcCustomerId)
      if (customer) {
        return extractContactInfo(customer.contact_info ?? null).email || '—'
      }
    }
    if (editingBid?.bids_gc_builders) {
      return editingBid.bids_gc_builders.email ?? '—'
    }
    return '—'
  }

  // Builder Review: customers sorted by last contact (oldest or newest first, nulls last)
  const wonBidsForCustomer = viewingCustomer ? bids.filter((b) => b.customer_id === viewingCustomer.id && b.outcome === 'won') : []
  const lostBidsForCustomer = viewingCustomer ? bids.filter((b) => b.customer_id === viewingCustomer.id && b.outcome === 'lost') : []
  const wonBidsForBuilder = viewingGcBuilder ? bids.filter((b) => b.gc_builder_id === viewingGcBuilder.id && b.outcome === 'won') : []
  const lostBidsForBuilder = viewingGcBuilder ? bids.filter((b) => b.gc_builder_id === viewingGcBuilder.id && b.outcome === 'lost') : []
  const allBidsForCustomer = viewingCustomer ? bids.filter((b) => b.customer_id === viewingCustomer.id) : []
  const allBidsForBuilder = viewingGcBuilder ? bids.filter((b) => b.gc_builder_id === viewingGcBuilder.id) : []

  // For estimators or primaries with restrictions, only show allowed service types
  const visibleServiceTypes = (myRole === 'estimator' && estimatorServiceTypeIds && estimatorServiceTypeIds.length > 0)
    ? serviceTypes.filter((st) => estimatorServiceTypeIds.includes(st.id))
    : (myRole === 'primary' && primaryServiceTypeIds && primaryServiceTypeIds.length > 0)
      ? serviceTypes.filter((st) => primaryServiceTypeIds.includes(st.id))
      : (myRole === 'superintendent' && superintendentServiceTypeIds && superintendentServiceTypeIds.length > 0)
        ? serviceTypes.filter((st) => superintendentServiceTypeIds.includes(st.id))
        : serviceTypes

  /** The trades as one picker; dimmed on Builder Review (all-trade roster). */
  const bidsTradePicker =
    visibleServiceTypes.length > 0 ? (
      <TradePicker
        trades={visibleServiceTypes}
        selectedId={selectedServiceTypeId}
        onPick={(id) => {
          setSelectedServiceTypeId(id)
          closeSharedBidAndClearUrl()
        }}
        off={activeTab === 'builder-review'}
        phone={narrowViewport640}
      />
    ) : null

  /**
   * GC mode, door 1 (v2.4832): the Trades | GC switch sits before the trades, for the office and
   * estimators. Below the wide header its pieces join the header's own wrapping row, so on a phone
   * the switch takes one row and the trades keep theirs beside New Bid.
   */
  const bidsTradeSegments = canOpenGcProjects(myRole) ? (
    <div style={{ display: wideBidsHeader ? 'flex' : 'contents', alignItems: 'center', gap: '0.6rem' }}>
      <BidsModeToggle mode="trades" />
      {bidsTradePicker && <div style={{ display: 'flex', marginRight: 'auto' }}>{bidsTradePicker}</div>}
    </div>
  ) : (
    bidsTradePicker
  )

  // The header's New Bid, and the same press for the empty lists that name it (punch list #184, sweep C).
  const newBidPress = visibleServiceTypes.length > 0 && myRole !== 'primary' ? openNewBid : undefined
  // v2.6167: below the wide header the app header's Bid press is the one New Bid; the empty lists keep theirs.
  const headerHasNewBid = showHeaderNewBidButton(myRole, taskModeEnabled && !!authUser?.id, location.pathname)
  const bidsNewBidButton =
    newBidPress && (wideBidsHeader || !headerHasNewBid) ? (
      <button
        type="button"
        data-click-bid="" data-bid-action="Board/new-bid" onClick={openNewBid}
        style={{
          padding: '0.5rem 1rem',
          background: '#2563eb',
          color: 'white',
          border: 'none',
          borderRadius: 4,
          cursor: 'pointer',
          flexShrink: 0,
        }}
      >
        New Bid
      </button>
    ) : null


  // A picker with no selection must not inherit a bid still open on a different tab.
  const clickBidId = bidFormOpen ? bidWindowBidId
    : BID_WORK_TABS.some(tab => tab === activeTab) ? bidPageFrontId
    : activeTab === 'submittals' || activeTab === 'cover-letter' ? selectedBidForPricing?.id
    : plansBid?.id
  const captureBidClick = useBidClicks(
    readOnly || twinUserIds.has(authUser?.id ?? '') ? undefined : authUser?.id,
    myRole,
    { tab: activeTab, bidId: clickBidId },
  )

  const focusedView = !workspace ? null : workspace.view === 'plans' ? 'plans' : isBidWorkflowTab(activeTab) ? activeTab : null
  const focusedBid = aiBoard && workspace && focusedView && (boardOpen || focusedView === 'plans' || plansBid?.id === workspace.id)
    ? peopleBidById.get(workspace.id) : undefined
  // The workspace has the one way back, so a tab inside it draws no × of its own.
  const closeTab = focusedBid && focusedView ? undefined : closeSharedBidAndClearUrl

  // A link to a bid the AI board leaves out (sent, won, lost) opens it in Human, for this visit.
  useEffect(() => {
    const bid = bidBoardDeepLinkHighlightId ? peopleBidById.get(bidBoardDeepLinkHighlightId) : undefined
    if (!aiBoard || !boardOpen || !bid || onAiBoard(bid, selectedServiceTypeId, gcPacketsByBid[bid.id])) return
    setAiPressed(false)
    showToast('This bid is outside Open bids. It opened in All boards.', 'info')
    // Once for each landing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bidBoardDeepLinkHighlightId, bidBoardDeepLinkHighlightGen])

  if (loading) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center' }}>
        Loading…
      </div>
    )
  }

  if (!canOpenBids(myRole)) {
    return (
      <div style={{ padding: '2rem' }}>
        <p>{bidsClosedWords(myRole, online)}</p>
      </div>
    )
  }

  // Punch list #468, step 3: the robot line of one of our bids, with its presses wired, for the Working board's
  // cards and the head of the bid's tabs. A robot's own shell has no line.
  const robotLineDoors: BidRobotLineDoors = {
    twinBidBySourceId,
    inputFor: robotRowInputFor,
    lineFor: robotLineFor,
    onOpenStatus: setRobotStatusBid,
    onOpenNeeds: setRobotNeedsBid,
    onOpenTwinBid: (twin, source) => setRobotComparePair({ source, twin }),
    onOpenLeft: setRobotLeftBid,
  }
  /** What the plan tools need of one bid, for Human's Plans panel and AI mode's Plans. */
  const planToolsFor = (bid: BidWithBuilder | null) => {
    const row = bid ? robotProgressRowFor(bid.id) : null
    return {
      shellBidId: bid ? (twinBidBySourceId.get(bid.id)?.id ?? null) : null,
      canWrite: (['dev', 'master_technician', 'assistant', 'controller', 'estimator'] as readonly string[]).includes(myRole ?? ''),
      userId: authUser?.id ?? null,
      shadowSealed: bid ? (robotProgressFor(bid.id)?.sealed ?? (twinBidBySourceId.has(bid.id) ? false : null)) : null,
      fixturesReady: bid && row ? buildRobotStage(row, bid, Date.now()).fixturesOpen : false,
    }
  }
  const switcher = canSwitch && boardOpen ? <BidModeSwitch ai={aiBoard} change={pressAiMode} /> : null
  const inWorkspace = (tabs: React.ReactNode) => focusedBid && focusedView ? (
    <AiBidWorkspace key={focusedBid.id} bid={focusedBid} role={myRole} view={focusedView}
      close={closeWorkspace} change={(tab) => openWorkspace(focusedBid, tab)} saving={tabSaving}
      sets={bidBoardPlanSets.get(focusedBid.id)}
      plans={{ ...planToolsFor(focusedBid), addPlans: () => openEditBid(focusedBid, { focus: 'plansLink' }) }}>
      {tabs}
    </AiBidWorkspace>
  ) : tabs
  const robotLineSlot = (bidId: string) => {
    const bid = peopleBids.find((b) => b.id === bidId)
    return bid ? <BidRobotLine bid={bid} doors={robotLineDoors} onOpenCounts={(b) => selectBidAndSyncUrl(b, 'counts')} thumb={narrowViewport640} /> : null
  }
  const quickRow = quickId ? peopleBidById.get(quickId) : undefined
  const quickAccess = quickRow && bidsLoaded && !bidsReadFailure && authUser?.id && !readOnly && !twinUserIds.has(authUser.id) &&
    canWorkRobotAudits(myRole) && bidsTabOpenFor('rfi',myRole) && quickRow.estimator_id===authUser.id &&
    quickRow.robot_way==='beside' && !quickRow.robot_opt_out && !quickRow.bid_date_sent && !quickRow.outcome
    ? {bid:quickRow,user:authUser.id}:null

  return (
    <AstraSurfaceContext.Provider value={astra}>
    <PlumbingHistoryContext.Provider value={plumbingHistory}>
    <BidRobotLineProvider slot={robotLineSlot}>
      <style>{`
        @media (max-width: 768px) {
          .pageWrap {
            max-width: 100% !important;
            margin: 0 !important;
            padding: 0 0.5rem !important;
          }
        }
      `}</style>
      <div className="pageWrap" onClickCapture={captureBidClick} style={{ maxWidth: '1400px', margin: '0 auto' }}>
        {error && (
          <div style={{ padding: '0.75rem', background: 'var(--bg-red-100)', color: 'var(--text-red-800)', borderRadius: 4, marginBottom: '1rem' }}>
            {error}
          </div>
        )}


      {/* Header (v2.1331): the trade picker + board tabs + New Bid. One row on wide
          screens; below ~1150px the picker + New Bid share a row and the board tabs drop
          to their own single-row scrollable strip. */}
      {/* v2.6167: below the wide header the strips stack, so the gap between them is a hair, not a row.
          v2.9860: the wide header's two rows sit closer too, and the rule under them nearer the body. */}
      <div style={{ marginBottom: wideBidsHeader ? '0.3rem' : '0.25rem' }}>
        {wideBidsHeader ? (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'auto minmax(0, 1fr) auto',
              alignItems: 'center',
              gap: '0.75rem',
            }}
          >
            {bidsTradeSegments ?? <span />}
            {bidsBoardTabsStrip}
            {bidsNewBidButton ?? <span />}
          </div>
        ) : (
          <>
            {(bidsTradeSegments || bidsNewBidButton) && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.5rem',
                  flexWrap: 'wrap',
                  marginBottom: '0.5rem',
                }}
              >
                {bidsTradeSegments ?? <span />}
                {bidsNewBidButton}
              </div>
            )}
            {switcher ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ flex: 1, minWidth: 0 }}>{bidsBoardTabsStrip}</div>
                {switcher}
              </div>
            ) : bidsBoardTabsStrip}
          </>
        )}
      </div>

      {/* Bid-detail tabs (v2.1331): one row always — centered while they fit,
          horizontally scrollable with edge fades when they don't. v2.5736: the Plans
          button at the row's end opens the Plans panel on the bid the tab holds. */}
      <div style={{ borderBottom: '2px solid var(--border)', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <div style={{ flex: '1 1 auto', minWidth: 0 }}>
        <ScrollableTabStrip activeKey={activeTab} activePeek={stripPeek} ariaLabel="Bid detail tabs">
        {bidsTabOpenFor('robot', myRole) && (
          <button type="button" data-tabkey="robot" onClick={() => selectBidsTab('robot')}
            style={bidsTabStyle(activeTab === 'robot', 'robot')}>Robot Review</button>
        )}
        {bidsTabOpenFor('counts', myRole) && (
        <>
        <button
          type="button"
          data-tabkey="counts"
          onClick={() => selectBidsTab('counts')}
          style={bidsTabStyle(activeTab === 'counts', 'counts')}
        >
          Counts
        </button>
        <button
          type="button"
          data-tabkey="takeoffs"
          onClick={() => selectBidsTab('takeoffs')}
          style={tabStyle(activeTab === 'takeoffs')}
        >
          Takeoffs
        </button>
        <button
          type="button"
          data-tabkey="labor"
          onClick={() => selectBidsTab('labor')}
          style={tabStyle(activeTab === 'labor')}
        >
          Labor
        </button>
        </>
        )}
        {bidsTabOpenFor('pricing', myRole) && (
        <>
        <button
          type="button"
          data-tabkey="pricing"
          onClick={() => selectBidsTab('pricing')}
          style={bidsTabStyle(activeTab === 'pricing', 'pricing')}
        >
          Pricing
        </button>
        <button
          type="button"
          data-tabkey="cover-letter"
          onClick={() => selectBidsTab('cover-letter')}
          style={bidsTabStyle(activeTab === 'cover-letter', 'cover-letter')}
        >
          Cover Letter
        </button>
        <button
          type="button"
          data-tabkey="submittals"
          onClick={() => selectBidsTab('submittals')}
          style={tabStyle(activeTab === 'submittals')}
        >
          Submittals
        </button>
        </>
        )}
        {/* v2.1387: Submission & Followup lives inside the merged Followup tab
            (top strip) as the "By status" lens — its standalone button is gone. */}
        {bidsTabOpenFor('counts', myRole) && (
        <span style={{ color: 'var(--text-faint)', padding: '0 0.1rem', position: 'relative', top: '-1px', fontSize: '0.875rem' }}>|</span>
        )}
        <button
          type="button"
          data-tabkey="rfi"
          onClick={() => selectBidsTab('rfi')}
          style={tabStyle(activeTab === 'rfi')}
        >
          RFI
        </button>
        <button
          type="button"
          data-tabkey="change-order"
          onClick={() => selectBidsTab('change-order')}
          style={tabStyle(activeTab === 'change-order')}
        >
          Change Order
        </button>
        <button
          type="button"
          data-tabkey="lien-release"
          onClick={() => selectBidsTab('lien-release')}
          style={tabStyle(activeTab === 'lien-release')}
        >
          Lien Release
        </button>
        </ScrollableTabStrip>
        </div>
        <BidPlansButton bid={plansBid} onOpen={() => setPlansPanelOpen(true)} />
        {wideBidsHeader && switcher}
      </div>
      <BidPlansPanel
        bid={plansBid}
        {...planToolsFor(plansBid)}
        open={plansPanelOpen && !!plansBid}
        onClose={() => setPlansPanelOpen(false)}
        openAtPage={plansPanelPage}
      />

      <WorkingBoardArchiveConfirmDialog
        bidId={workingBoardArchiveConfirmBidId}
        label={workingBoardArchiveConfirmLabel}
        onCancel={closeWorkingBoardArchiveConfirm}
        onConfirm={(id) => { closeWorkingBoardArchiveConfirm(); void archiveWorkingBoardBid(id) }}
      />

      {/* Robots group lens bar — Robot Board, Audits, Scoreboard (and the dev Queue and
          Console) as lenses under the 🤖 tab (same segmented-control chrome as the Followup
          lenses). Each lens keeps its own visibility gate; the bar only shows when
          there's more than one lens. The Shadows lens folded into the Scoreboard
          (v2.3221); its URL key still lands there. */}
      {isRobotLens(activeTab) && (astra || robotLensBarShows({ robotBidCount: robotBids.length, anyAudits: auditGate.anyAudits, role: myRole })) && (
        <BidsLensBar
          lenses={robotLenses({ role: myRole, activeTab, mirrorCount: astra ? null : robotMirrorCount, auditsPending: auditGate.pending })}
          activeKey={activeTab}
          onSelect={selectBidsTab}
        >
          {/* v2.4256 (punch list #63): the one line that says what the open lens is for, like the Followup bar's. */}
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{astra && activeTab === 'robot-board' ? 'Astra requests and robot comparisons' : robotLensCaption(activeTab)} <RobotCheckedInLine /></span>
        </BidsLensBar>
      )}
      {/* v2.4256: the group's header — the program in six numbers on every lens, each tile a door (was the Robot Board's alone). */}
      {activeTab === 'robot-board' && astra?.board}
      {activeTab === 'robot-console' && myRole === 'dev' && astra?.console}
      {astra && (activeTab === 'robot-board' || activeTab === 'robot-console') && <h3>Other robot activity</h3>}
      {isRobotLens(activeTab) && (
        <RobotGroupStrip
          bids={peopleBids}
          robotBids={robotBids}
          auditPending={auditGate.pending}
          rowStateFor={robotRowStateFor}
          activeKey={activeTab}
          canOpen={(key) => bidsTabOpenFor(key, myRole)}
          onOpen={selectBidsTab}
        />
      )}

      {/* Audits Tab — the robot feedback loop's human side (v2.2517). */}
      {activeTab === 'audits' && <BidsAuditsTab authUser={authUser} myRole={myRole} focusAuditId={focusAuditId} />}

      {/* Robot Queue lens (v2.2542, dev only) — requested above ready; prompts live here. */}
      {activeTab === 'robot-queue' && myRole === 'dev' && (
        <BidsRobotQueueTab bids={peopleBids} twinBidBySourceId={twinBidBySourceId} plumbingServiceTypeId={plumbingServiceTypeIdOf(serviceTypes)} shadowRunByBidNumber={shadowRunByBidNumber} referencePresence={referencePresence} onOpenBid={openEditBid} onAddPlans={() => selectBidsTab('robot-board')} />
      )}

      {/* Scoreboard (v2.2560; every audit role since v2.3221) — the rule, your part,
          job types closest to ready, and every run: live bids then practice on past bids. */}
      {activeTab === 'robot-scoreboard' && canWorkRobotAudits(myRole) && (
        <BidsRobotScoreboardTab
          auditPending={auditGate.pending}
          questionsWaiting={robotQuestionsWaiting}
          bids={peopleBids}
          robotBids={robotBids}
          viewerId={authUser?.id ?? null}
          isDev={myRole === 'dev'}
          stateFor={robotRowStateForScoreboard}
          onOpenBid={(bidId) => {
            const target = bids.find((b) => b.id === bidId)
            if (target) applyBidBoardDeepLinkToBid(target)
          }}
          onOpenBidNumber={(bidNumber) => {
            const target = bids.find((b) => normalizeBidNumber(b.bid_number) === normalizeBidNumber(bidNumber))
            if (target) applyBidBoardDeepLinkToBid(target)
          }}
          onOpenAudits={() => selectBidsTab('audits')}
          onOpenBidBoard={() => selectBidsTab('bid-board')}
          onAddPlans={() => selectBidsTab('robot-board')}
        />
      )}

      {/* Console lens (v2.3224, dev only) — the operator's desk; the Queue is one door away. */}
      {activeTab === 'robot-console' && myRole === 'dev' && (
        <BidsRobotConsoleTab bids={peopleBids} twinBidBySourceId={twinBidBySourceId} plumbingServiceTypeId={plumbingServiceTypeIdOf(serviceTypes)} shadowRunByBidNumber={shadowRunByBidNumber} onOpenQueue={() => selectBidsTab('robot-queue')} />
      )}

      {/* Robot Board (v2.3222) — a mirror of the Bid Board: our bids, the same sections, a
          robot column. The ZZ shells never list; they open from a row's doors. */}
      {activeTab === 'robot-board' && (
        <BidsRobotMirrorTab
          bids={peopleBids}
          robotBids={robotBids}
          loading={!bidsLoaded}
          isDev={myRole === 'dev'}
          highlightBidId={bidBoardDeepLinkHighlightId}
          onEditBid={openEditBid}
          onCompare={(source, twin) => setRobotComparePair({ source, twin })}
          onOpenShell={(twin) => selectBidAndSyncUrl(twin, 'counts')}
          onOpenAudit={(auditId) => { setFocusAuditId(auditId); selectBidsTab('audits') }}
          onReviewNow={openEnvelopeFromMirror}
          // v2.3225: the live bids with no run list too, from the icon's own kernel, with their doors.
          rowStateFor={robotRowStateFor}
          progressFor={robotProgressFor}
          lineFor={robotLineFor}
          onOpenNeeds={setRobotNeedsBid}
          onPasteThePlans={(bid) => openEditBid(bid, { focus: 'plansLink' })}
          onOpenStatus={setRobotStatusBid}
          onAddBidValue={(bid) => openEditBid(bid, { focus: 'bidValue' })}
          onRowCount={setRobotMirrorCount}
        />
      )}

      {/* Bid Board Tab */}
      {aiBoard && (boardOpen || focusedBid) && (
        !bidsLoaded || (bidsReadFailure && !peopleBids.length) ?
          bidsReadFailure ? <OfflineRetryPanel failure={bidsReadFailure} surface="ai-board" idempotent onRetry={() => void loadBids()} /> : <p role="status">Loading bids…</p> :
          <AiBidBoard key={selectedServiceTypeId} trade={selectedServiceTypeId} openBidId={focusedBid?.id ?? null}
            place={aiListPlaceFor(selectedServiceTypeId, aiListPlace)} setPlace={setAiListPlace}
            landOn={bidBoardDeepLinkHighlightId} landing={bidBoardDeepLinkHighlightGen}
            isMine={isMyBid} start={startingFilter(myRole)}
            bids={peopleBids} robot={robotLineDoors} sets={bidBoardPlanSets} packets={gcPacketsByBid}
            open={openWorkspace} edit={openEditBid} details={aiDetails} showDetails={showAiDetails}
            reads={{ ...robot.robotReads, astra: connected.read }} readAgain={readAiBoardAgain}
            refresh={() => { void loadBids(); refreshBidFiles(); aiReadNames.forEach(readAiBoardAgain) }} />
      )}
      {boardOpen && !aiBoard && (
        <BidsBidBoardTab
          buttonHistory={myRole === 'dev' && <BidButtonHistory bids={peopleBids} />}
          robotSummary={preview ? preview.summary :
            <BidBoardRobots key={authUser?.id + '/' + myRole} role={myRole} astra={astra}
              bids={peopleBidById} waiting={plansWaitingBids(peopleBids, serviceTypes)}
              failed={typeof connected.read !== 'string'} retry={connected.refresh}
              openBoard={() => selectBidsTab('robot-board')}
              addPlans={bid => openEditBid(bid, { focus: 'plansLink' })} />}
          permitComparisons={canPermits ? permitNews.comparisons : undefined}
          permitNews={permitNewsDoors}
          contactPersonNameById={contactPersonNameById}
          jobAccountStrips={jobAccountStrips}
          onOpenJobAccountsLens={() => selectBidsTab('job-accounts')}
          bids={boardBids}
          sentScope={sentScope}
          loading={!bidsLoaded}
          readFailure={bidsReadFailure}
          onRetryRead={() => loadBids()}
          onNewBid={newBidPress}
          authUser={authUser}
          isDev={myRole === 'dev'}
          canSeeEstimatingLabor={isOwnerOrDev(myRole)}
          showMap
          showEstimatingHealth={myRole !== 'primary' && myRole !== 'superintendent'}
          jobsByBidId={jobsByBidId}
          budgetChips={bidBoardBudgetChips}
          countSourcesByBid={bidBoardCountSources}
          planSetsByBid={bidBoardPlanSets}
          photoCountsByBid={bidBoardPhotoCounts}
          jobDoorsByBid={bidBoardJobDoors}
          onBidPhotosChanged={refreshBidPhotoCounts}
          onJobPhotosChanged={refreshBidJobDoors}
          onBidFilesChanged={() => { refreshBidFiles(); void loadBids() }}
          onLinkJobToBid={canSeeBidBoardJobLinks(myRole) ? linkJobToBidFromBoard : undefined}
                ledgerPrefixMap={ledgerPrefixMap}
          bidPreview={bidPreviewOnBidsPage}
          sectionOpen={bidBoardSectionOpen}
          onSectionOpenChange={setBidBoardSectionOpen}
          deepLinkHighlightId={bidBoardDeepLinkHighlightId}
          deepLinkHighlightGen={bidBoardDeepLinkHighlightGen}
          onEditBid={openEditBid}
          onOpenGcBuilderOrCustomer={openGcBuilderOrCustomerModal}
          // Set by state, so the router's gate never runs: the door goes only to roles By status stands for.
          onLastContactClick={bidsTabOpenFor('submission-followup', myRole) ? handleLastContactClick : undefined}
          onOpenBidTab={(bid, tab) => selectBidAndSyncUrl(bid, tab)}
          onOpenBidFlowDoor={openBidFlowDoor}
          canSeePricingTabs={myRole !== 'superintendent'}
          onError={setError}
          onReloadBids={() => { void loadBids() }}
          onReloadCustomerContacts={() => { void loadCustomerContacts() }}
          lostSummaryModalOpen={lostSummaryModalOpen}
          lostSummaryInitialStaffTab={lostSummaryInitialStaffTab}
          onOpenLostSummary={() => setLostSummaryModalOpen(true)}
          onCloseLostSummary={closeLostSummaryModal}
          showLostModalLabor={showLostModalLabor}
                onSaveLossReason={saveLossReasonFromLostSummaryModal}
          workingBoardArchivedBids={workingBoardArchivedBids}
          gcNoteCounts={gcNoteCounts}
          gcPacketsByBid={gcPacketsByBid}
          roomStatesByBid={roomStatesByBid}
          recipientsByBidId={bidGcRecipientsByBidId}
          robotReadiness={{
            twinBidBySourceId,
            offersManual: (b) => robot.robotWayChoiceFor(b)?.choices.includes('beside') ?? false,
            progressFor: robotProgressRowFor,
            inputFor: robotRowInputFor,
            lineFor: robotLineFor,
            onOpenStatus: setRobotStatusBid,
            onOpenNeeds: setRobotNeedsBid,
            onOpenTwinBid: (twin, source) => setRobotComparePair({ source, twin }),
            onOpenGrade: setRobotGradeBid,
            // v2.5751: the left-to-you mark's tap.
            onOpenLeft: setRobotLeftBid,
          }}
        />
      )}

      <BidsRobotOverlays serviceTypes={serviceTypes} robot={robot} authUser={authUser} selectBidsTab={selectBidsTab} selectBidAndSyncUrl={selectBidAndSyncUrl} openEditBid={openEditBid} openRobotFixtures={(bid) => { selectBidAndSyncUrl(bid, 'counts'); setRobotFixturesRequest((n) => n + 1) }} />

      {/* Builder Review Tab */}
      {isFollowupLens(activeTab) && (
        <BidsLensBar lenses={followupLenses({ role: myRole, jobAccountsMissing: jobAccountsMissingCount, moneyPastWord: moneyPastWordCount, permitNewsToAnswer: canPermits ? permitNewsToAnswer : 0 })} activeKey={activeTab} onSelect={selectBidsTab}>
          {followupNeedsReasonChipShows({ role: myRole, activeTab, lostNeedingReason: lostBidsNeedingReasonCount }) ? (
            <button
              type="button"
              onClick={() => selectBidsTab('why-we-lost')}
              title="Lost bids with no reason recorded — open the Why we lost queue"
              style={{
                padding: '0.2rem 0.65rem',
                fontSize: '0.78rem',
                fontWeight: 600,
                borderRadius: 999,
                border: 'none',
                background: 'var(--bg-red-tint)',
                color: 'var(--text-red-800)',
                cursor: 'pointer',
              }}
            >
              {withScopeLabel(`${lostBidsNeedingReasonCount} need a reason`, sentScope)}
            </button>
          ) : null}
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{followupLensCaption(activeTab)}</span>
        </BidsLensBar>
      )}
      {activeTab === 'call-queue' && (
        <BidsCallQueueTab
          bids={followupWork}
          permitNews={permitNewsDoors}
          sentScope={sentScope}
          gcPacketsByBid={gcPacketsByBid}
          ledgerPrefixMap={ledgerPrefixMap}
          lastContactFromEntries={lastMethodContactFromEntries}
          narrowViewport640={narrowViewport640}
          authUserId={authUser?.id ?? null}
          onError={setError}
          onReloadBids={() => { void loadBids() }}
          onOpenBuilderCard={applyBuilderReviewDeepLinkFromBid}
          contactPersons={customerContactPersons}
          onReloadContactPersons={() => { void loadCustomerContactPersons() }}
        />
      )}
      {activeTab === 'why-we-lost' && (
        <BidsWhyWeLostLens
          bids={peopleBids}
          sentScope={sentScope}
          gcPacketsByBid={gcPacketsByBid}
          ledgerPrefixMap={ledgerPrefixMap}
          recipientsByBidId={bidGcRecipientsByBidId}
          narrowViewport640={narrowViewport640}
          onError={setError}
          onReloadBids={() => { void loadBids() }}
          onOpenBuilderCard={applyBuilderReviewDeepLinkFromBid}
        />
      )}
      {activeTab === 'waiting-to-hear' && (
        <BidsWaitingToHearLens
          bids={followupWork}
          permitNews={permitNewsDoors}
          sentScope={sentScope}
          gcPacketsByBid={gcPacketsByBid}
          roomStatesByBid={roomStatesByBid}
          ledgerPrefixMap={ledgerPrefixMap}
          lastContactFromEntries={lastMethodContactFromEntries}
          recipientsByBidId={bidGcRecipientsByBidId}
          narrowViewport640={narrowViewport640}
          authUserId={authUser?.id ?? null}
          onError={setError}
          onReloadBids={() => { void loadBids() }}
          onOpenBuilderCard={applyBuilderReviewDeepLinkFromBid}
        />
      )}
      {activeTab === 'permit-news' && canPermits && (
        <BidsPermitNewsLens
          inbox={permitNewsInbox}
          bidsById={permitNewsBids}
          nameOf={(userId) => (userId === authUser?.id ? 'You' : (archiveReasonNames[userId] ?? 'A teammate'))}
          onOpenBid={(bidId) => {
            const bid = peopleBidById.get(bidId)
            if (bid) openEditBid(bid)
          }}
          onOpenCallQueue={() => selectBidsTab('call-queue')}
          renderMarkLost={(bidId, close) => {
            const bid = peopleBidById.get(bidId)
            return bid ? <BidBoardNewsMarkLost bid={bid} bidLabel={bidDisplayName(bid)} packets={gcPacketsByBid[bid.id]} gcNoteCounts={gcNoteCounts} roomStates={roomStatesByBid?.[bid.id]} jobLink={jobsByBidId?.get(bid.id) ?? null} onChanged={() => { void loadBids() }} onClose={close} /> : null
          }}
          narrow={narrowViewport640}
          focusBidId={permitNewsFocusBidId}
        />
      )}
      {activeTab === 'job-accounts' && (
        <BidsJobAccountsLens
          bids={peopleBids}
          strips={jobAccountStrips}
          ledgerPrefixMap={ledgerPrefixMap}
          authUserId={authUser?.id ?? null}
          narrowViewport640={narrowViewport640}
        />
      )}
      {activeTab === 'money' && (
        <BidsMoneyLens
          bids={peopleBids}
          strips={moneyStrips}
          ledgerPrefixMap={ledgerPrefixMap}
          authUserId={authUser?.id ?? null}
          narrowViewport640={narrowViewport640}
        />
      )}
      {activeTab === 'builder-review' && (
        <BidsBuilderReviewTab
          bids={peopleBids}
          gcPacketsByBid={gcPacketsByBid}
          customers={customers}
          customerContacts={customerContacts}
          customerContactPersons={customerContactPersons}
          lastContactFromEntries={lastContactFromEntries}
          authUser={authUser}
          narrowViewport640={narrowViewport640}
          deepLinkHighlightCustomerId={builderReviewDeepLinkHighlightCustomerId}
          deepLinkHighlightGen={builderReviewDeepLinkHighlightGen}
          onLoadCustomers={loadCustomers}
          onReloadCustomerContacts={() => { void loadCustomerContacts() }}
          onReloadContactPersons={() => { void loadCustomerContactPersons() }}
          onReloadBids={() => { void loadBids() }}
          onError={setError}
          onEditBid={openEditBid}
          onNewBidWithCustomer={openNewBidWithCustomer}
          onNewBid={newBidPress}
          onViewSubmissions={bidsTabOpenFor('submission-followup', myRole) ? handleLastContactClick : undefined}
          canOpenMap={isPathAllowedForRole(myRole, '/map', false)}
          marginRole={myRole}
          onSetCustomers={setCustomers}
          newCustomerModal={newCustomerModal}
          editCustomerModal={editCustomerModal}
        />
      )}

      {activeTab === 'working' && authUser?.id ? (
        <div>
          <p style={{ margin: '0 0 0.75rem', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
            Drag unsent bids between columns. You see bids where you are Estimator or Account manager. New bids appear in Inbox until moved.
          </p>
          <BidsWorkingBoard
            userId={authUser.id}
            eligibleBids={workingBoardEligibleBids}
            visibleBids={workingBoardVisibleBids}
            deepLinkBidId={workingBoardDeepLinkBidId}
            onDeepLinkHandled={onWorkingBoardDeepLinkHandled}
            onLoadError={(m) => setError(m)}
            onMutatedNotes={() => { void loadBids() }}
            onMutatedNotesCustomer={() => { void loadCustomerContacts(); void loadBids() }}
            onOpenPreviewBid={(bidId) => {
              const b = bids.find((x) => x.id === bidId)
              if (b) openEditBid(b, { tab: 'bid' })
              else void bidPreview?.openBidPreview(bidId)
            }}
            tradeName={serviceTypes.find((st) => st.id === selectedServiceTypeId)?.name ?? null}
            onOpenBidBoard={() => selectBidsTab('bid-board')}
            robotLineFor={robotLineSlot}
          />
        </div>
      ) : null}

      {/* Bid Costs Tab — office roles; dollars for dev / master / controller (v2.3336) */}
      {canSeeBidCosts(myRole) && activeTab === 'bid-costs' && (
        <BidsBidCostsTab
          bids={bids}
          teamLaborData={teamLaborDataForBids}
          bidAssignedCosts={bidAssignedCosts}
          onSelectBid={setSharedBid}
          onCostIt={(bid) => {
            setSharedBid(bid)
            selectBidsTab('labor')
          }}
          onOpenBid={(bid) => openEditBid(bid, { tab: 'bid' })}
          showDollars={canSeeBidCostDollars(myRole)}
        />
      )}

      {/* Estimators Tab - viewable by everyone */}
      {activeTab === 'estimators' && (
        <BidsEstimatorsTab
          active={activeTab === 'estimators'}
          viewerRole={myRole === 'controller' ? 'assistant' : myRole}
          showDayBookDoor={canOpenDayBook(myRole)}
          onOpenBidPreview={(bidId) => {
            const b = bids.find((x) => x.id === bidId)
            if (b) openEditBid(b, { tab: 'bid' })
            else void bidPreview?.openBidPreview(bidId)
          }}
        />
      )}

      {/* Punch list #468, call 10: a robot's copy the server holds closed says why its tabs are empty. */}
      {SEALED_COPY_TABS.has(activeTab) ? (
        <SealedRobotCopyLine bid={plansBid} sourceBidNumber={plansBid?.twin_source_bid_id ? (bids.find((b) => b.id === plansBid.twin_source_bid_id)?.bid_number ?? null) : null} />
      ) : null}

      {/* Bid history (punch list #73, PR 3): one read of the open bid's cell history, shared by the four tabs' cells while Past values is on. */}
      {inWorkspace(<>
      <QuickBid.Provider value={quickAccess}>
      {quickAccess && activeTab !== 'robot' && <QuickRfi key={quickAccess.bid.id} bidId={quickAccess.bid.id}/>}
      <BidCellHistoryProvider bidId={activeTab === 'counts' ? selectedBidForCounts?.id : activeTab === 'takeoffs' ? selectedBidForTakeoff?.id : activeTab === 'labor' ? selectedBidForCostEstimate?.id : activeTab === 'pricing' ? selectedBidForPricing?.id : null}>
      {reference && activeTab===reference.tab && reference.owner===authUser?.id && !readOnly &&
        bidsTabOpenFor(reference.tab,myRole) && canWorkRobotAudits(myRole) &&
        reference.version===(selectedBidVersionId??null) &&
        (activeTab==='counts'?selectedBidForCounts:activeTab==='labor'?selectedBidForCostEstimate:
          activeTab==='pricing'?selectedBidForPricing:selectedBidForTakeoff)?.id===reference.bid &&
        peopleBidById.get(reference.bid)?.estimator_id===reference.owner &&
        peopleBidById.get(reference.bid)?.robot_way==='beside' && !peopleBidById.get(reference.bid)?.robot_opt_out &&
        !peopleBidById.get(reference.bid)?.bid_date_sent && !peopleBidById.get(reference.bid)?.outcome &&
        <ReviewWorksheet key={reference.token} reference={reference} close={()=>setReference(undefined)}/>}
      {activeTab === 'robot' && canWorkRobotAudits(myRole) && (
        !bidsLoaded || bidsReadFailure ? (
          bidsReadFailure ? <OfflineRetryPanel failure={bidsReadFailure} surface="robot-review" idempotent onRetry={() => void loadBids()} /> :
            <p role="status">Loading bids…</p>
        ) : plansBid && peopleBidById.has(plansBid.id) ? (
          <BidsRobotTab bid={peopleBidById.get(plansBid.id)!} userId={authUser?.id}
            restricted={!!readOnly || twinUserIds.has(authUser?.id ?? '')}
            worksheets={{
              allowed:tab=>bidsTabOpenFor(tab,myRole),
              open:(tab,indices,token)=>{
                if(!authUser?.id || !bidsTabOpenFor(tab,myRole))return
                if(tabSaving)return sayWaitForSave()
                setReference({tab,indices,token,bid:plansBid.id,owner:authUser.id,version:plansBid.selected_bid_version_id??null})
                selectBidAndSyncUrl(plansBid,tab)
              },
            }}
            trade={robotRowInputFor(plansBid).serviceTypeName}
            legacyWork={twinBidBySourceId.has(plansBid.id)}
            questions={robot.openQuestionsByBidId.get(plansBid.id)?.map(q => q.question) ?? []}
            questionRead={robot.robotReads.questions} refreshQuestions={() => void robot.loadRobotQuestions()}
            statusOpen={robot.robotStatusBid?.id === plansBid.id}
            status={() => setRobotStatusBid(plansBid)} needs={() => setRobotNeedsBid(plansBid)}
            plans={() => focusedBid ? openWorkspace(focusedBid, 'plans') : setPlansPanelOpen(true)}
            edit={() => openEditBid(plansBid, plansBid.plans_link ? undefined : { focus: 'plansLink' })}
            close={closeTab} />
        ) : <RobotBidPicker bids={peopleBids} isMine={isMyBid} onlyMine={onlyMyBids} setMine={setOnlyMyBids}
          review={{
            userId: authUser?.id,
            restricted: !!readOnly || twinUserIds.has(authUser?.id ?? '') || !canWorkRobotAudits(myRole),
            trainingIds: robot.trainingIds,
            lineFor: robotLineFor,
            questions: robot.openQuestionsByBidId,
            capped: robot.questionsCapped,
            reads: { ...robot.robotReads, astra: preview ? 'read' : connected.read },
            refresh: () => {
              readAiBoardAgain('astra')
              readAiBoardAgain('questions')
              readAiBoardAgain('work')
            },
          }}
          prefixMap={ledgerPrefixMap} select={bid => selectBidAndSyncUrl(bid, 'robot')} />
      )}
      {/* Counts Tab */}
      {activeTab === 'counts' && (
        <>
        {selectedBidForCounts && renderBidVersionPicker(selectedBidForCounts)}
        <BidsCountsTab
          onOpenBidFlowDoor={openBidFlowDoor}
          openImportRequest={countsImportRequest}
          openRobotFixturesRequest={robotFixturesRequest}
          onOpenPlansAt={(page) => { setPlansPanelPage({ page, nonce: Date.now() }); setPlansPanelOpen(true) }}
          bidFlowDoorAllowed={bidFlowDoorAllowed}
          bids={bids}
          selectedBidForCounts={selectedBidForCounts}
          rowJump={bidTabRowJump?.tab === 'counts' ? bidTabRowJump : null}
          onRowJumpHandled={() => setBidTabRowJump(null)}
          activeBidVersionId={selectedBidVersionId}
          narrowViewport640={narrowViewport640}
          bidPreview={bidPreviewOnBidsPage}
          countRows={countRows}
          setCountRows={setCountRows}
          refreshAfterCountsChange={refreshAfterCountsChange}
          skipNextLoadCountRowsRef={skipNextLoadCountRowsRef}
          onSelectBid={(bid) => selectBidAndSyncUrl(bid, 'counts')}
          onlyMyBids={onlyMyBids}
          setOnlyMyBids={setOnlyMyBids}
          isMyBid={isMyBid}
          ledgerPrefixMap={ledgerPrefixMap}
          onClose={closeTab}
          onCountSourceLinkSaved={async (bidId) => {
            const rows = await loadBids()
            const fresh = rows.find((b) => b.id === bidId)
            if (fresh && selectedBidForCounts?.id === bidId) setSelectedBidForCounts(fresh)
          }}
        />
        </>
      )}

      {/* Takeoffs Tab */}
      {activeTab === 'takeoffs' && (
        <>
        {selectedBidForTakeoff && renderBidVersionPicker(selectedBidForTakeoff)}
        <BidsTakeoffTab
          onOpenBidFlowDoor={openBidFlowDoor}
          bidFlowDoorAllowed={bidFlowDoorAllowed}
          bids={bidsTyped}
          rowJump={bidTabRowJump?.tab === 'takeoffs' ? bidTabRowJump : null}
          onRowJumpHandled={() => setBidTabRowJump(null)}
          selectedBidForTakeoff={selectedBidForTakeoff}
          selectedBidVersionId={selectedBidVersionId}
          selectedBidForCostEstimate={selectedBidForCostEstimate}
          narrowViewport640={narrowViewport640}
          bidPreview={bidPreviewOnBidsPage}
          error={error}
          setError={setError}
          selectedServiceTypeId={selectedServiceTypeId}
          serviceTypes={serviceTypes}
          loadBids={loadBids}
          activeTab={activeTab}
          costEstimatePOModalTaxPercent={costEstimatePOModalTaxPercent}
          setCostEstimatePOModalTaxPercent={setCostEstimatePOModalTaxPercent}
          onCommitTaxPercent={(text) => void commitBidTaxPercent(text)}
          takeoffCountRows={takeoffCountRows}
          takeoffRoughPartLines={takeoffRoughPartLines}
          setTakeoffRoughPartLines={setTakeoffRoughPartLines}
                                      takeoffRoughCatalogLowestByPartId={takeoffRoughCatalogLowestByPartId}
          setTakeoffRoughCatalogLowestByPartId={setTakeoffRoughCatalogLowestByPartId}
                                      materialTemplates={materialTemplates}
          takeoffBookVersions={takeoffBookVersions}
          takeoffBookEntries={takeoffBookEntries}
          setTakeoffBookEntries={setTakeoffBookEntries}
          selectedTakeoffBookVersionId={selectedTakeoffBookVersionId}
          setSelectedTakeoffBookVersionId={setSelectedTakeoffBookVersionId}
          takeoffBookEntriesVersionId={takeoffBookEntriesVersionId}
          setTakeoffBookEntriesVersionId={setTakeoffBookEntriesVersionId}
          costEstimateCountRows={costEstimateCountRows}
          costEstimateMaterialTotalRoughIn={costEstimateMaterialTotalRoughIn}
          loadTakeoffBookVersions={loadTakeoffBookVersions}
          loadTakeoffBookEntries={loadTakeoffBookEntries}
          saveBidSelectedTakeoffBookVersion={saveBidSelectedTakeoffBookVersion}
          loadMaterialTemplates={loadMaterialTemplates}
          onSelectBid={(bid) => selectBidAndSyncUrl(bid, 'takeoffs')}
          onlyMyBids={onlyMyBids}
          setOnlyMyBids={setOnlyMyBids}
          isMyBid={isMyBid}
          ledgerPrefixMap={ledgerPrefixMap}
          onClose={closeTab}
          onEditBid={openEditBid}
        />
        </>
      )}

      {/* Labor Tab */}
      {activeTab === 'labor' && (
        <BidsLaborTab
          onSavingChange={focusedBid ? setTabSaving : undefined}
          onOpenBidFlowDoor={openBidFlowDoor}
          bidFlowDoorAllowed={bidFlowDoorAllowed}
          bids={bidsTyped}
          rowJump={bidTabRowJump?.tab === 'labor' ? bidTabRowJump : null}
          onRowJumpHandled={() => setBidTabRowJump(null)}
          selectedBidVersionId={selectedBidVersionId}
          selectedBidForCostEstimate={selectedBidForCostEstimate}
          setSelectedBidForCostEstimate={setSelectedBidForCostEstimate}
          narrowViewport640={narrowViewport640}
          bidPreview={bidPreviewOnBidsPage}
          error={error}
          setError={setError}
          fixtureTypes={fixtureTypes}
          getOrCreateFixtureTypeId={getOrCreateFixtureTypeId}
          loadBids={loadBids}
          costEstimatePOModalTaxPercent={costEstimatePOModalTaxPercent}
          costEstimateDistanceInput={costEstimateDistanceInput}
          setCostEstimateDistanceInput={setCostEstimateDistanceInput}
          costEstimate={costEstimate}
          costEstimateLaborRows={costEstimateLaborRows}
          setCostEstimateLaborRows={setCostEstimateLaborRows}
          costEstimateUnmatchedLaborRows={costEstimateUnmatchedLaborRows}
          onUseUnmatchedLaborRow={applyUnmatchedLaborRow}
          onRemoveUnmatchedLaborRow={removeUnmatchedLaborRow}
          costEstimateCountRows={costEstimateCountRows}
          costEstimateFixtureMaterials={costEstimateFixtureMaterials}
          panel={laborPanel}
          costEstimateMaterialTotalRoughIn={costEstimateMaterialTotalRoughIn}
          costEstimateMaterialTotalTopOut={costEstimateMaterialTotalTopOut}
          costEstimateMaterialTotalTrimSet={costEstimateMaterialTotalTrimSet}
          teamLaborDataForBids={teamLaborDataForBids}
          showLaborDollars={canSeeBidCostDollars(myRole)}
          laborRateInput={laborRateInput}
          setLaborRateInput={setLaborRateInput}
          drivingCostRate={drivingCostRate}
          setDrivingCostRate={setDrivingCostRate}
          hoursPerTrip={hoursPerTrip}
          setHoursPerTrip={setHoursPerTrip}
          estimatorCostUseFlat={estimatorCostUseFlat}
          estimatorCostPerCount={estimatorCostPerCount}
          estimatorCostFlatAmount={estimatorCostFlatAmount}
          travelPeople={travelPeople}
          setTravelPeople={setTravelPeople}
          travelNights={travelNights}
          setTravelNights={setTravelNights}
          travelMealsRate={travelMealsRate}
          setTravelMealsRate={setTravelMealsRate}
          travelHotelRate={travelHotelRate}
          setTravelHotelRate={setTravelHotelRate}
          equipmentRows={costEstimateEquipmentRows}
          setEquipmentRows={setCostEstimateEquipmentRows}
          permitRows={costEstimatePermitRows}
          setPermitRows={setCostEstimatePermitRows}
          subcontractorRows={costEstimateSubcontractorRows}
          setSubcontractorRows={setCostEstimateSubcontractorRows}
          wasteRows={costEstimateWasteRows}
          setWasteRows={setCostEstimateWasteRows}
          otherRows={costEstimateOtherRows}
          setOtherRows={setCostEstimateOtherRows}
          laborBookVersions={laborBookVersions}
          laborBookEntries={laborBookEntries}
          selectedLaborBookVersionId={selectedLaborBookVersionId}
          laborBookEntriesVersionId={laborBookEntriesVersionId}
          setLaborBookEntriesVersionId={setLaborBookEntriesVersionId}
          loadLaborBookVersions={loadLaborBookVersions}
          loadLaborBookEntries={loadLaborBookEntries}
          viewerUserId={authUser?.id ?? null}
          viewerRole={authRole}
          selectedServiceTypeName={serviceTypes.find((st) => st.id === selectedServiceTypeId)?.name ?? null}
          onSelectBid={(bid) => selectBidAndSyncUrl(bid, 'labor')}
          onlyMyBids={onlyMyBids}
          setOnlyMyBids={setOnlyMyBids}
          isMyBid={isMyBid}
          ledgerPrefixMap={ledgerPrefixMap}
          onClose={closeTab}
          onEditBid={openEditBid}
        />
      )}

      {/* Pricing Tab */}
      {activeTab === 'pricing' && (
        <>
        {selectedBidForPricing && (
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem' }}>
          <div style={{ flex: '1 1 auto', minWidth: 0 }}>
          {renderBidVersionPicker(selectedBidForPricing, { withResolvePanel: true })}
          </div>
          {/* v2.2376: the Old/New pills moved beside the bid title inside BidsPricingTab (Wendi) — the old portal slot is gone. */}
          </div>
        )}
        <BidsPricingTab
          robotReview={(() => {
            const bid = selectedBidForPricing
            if (!bid || !authUser || bid.estimator_id !== authUser.id || readOnly || twinUserIds.has(authUser.id) || !canWorkRobotAudits(myRole) || !peopleBidById.has(bid.id) || bid.robot_opt_out) return
            const row = astra?.row?.(bid.id)
            if (row?.hidden || row?.mine === false) return
            const questions = robot.robotReads.questions === 'read' ? robot.openQuestionsByBidId.get(bid.id)?.length ?? 0 : 0
            if (!questions && row?.state !== 'review') return
            return { questions, open: () => tabSaving ? sayWaitForSave() : selectBidAndSyncUrl(bid,'robot') }
          })()}
          permitComparisons={canPermits ? permitNews.comparisons : undefined}
          onOpenBidFlowDoor={openBidFlowDoor}
          bidFlowDoorAllowed={bidFlowDoorAllowed}
          bids={bidsTyped}
          bidVersions={bidVersions}
          onSwitchBidVersion={(versionId) => { if (selectedBidForPricing) void switchActiveVersion(selectedBidForPricing.id, versionId) }}
          reloadBidVersions={() => (selectedBidForPricing ? Promise.all([loadBidVersions(selectedBidForPricing.id), loadBidPricings(selectedBidForPricing.id)]).then(() => {}) : Promise.resolve())}
          selectedBidForPricing={selectedBidForPricing}
          resolvePanel={pricingResolvePanel(pricingResolve, selectedBidForPricing?.id ?? null)}
          onRetryResolve={retryPricingResolve}
          narrowViewport640={narrowViewport640}
          bidPreview={bidPreviewOnBidsPage}
          error={error}
          setError={setError}
          selectedServiceTypeId={selectedServiceTypeId}
          fixtureTypes={fixtureTypes}
          getOrCreateFixtureTypeId={getOrCreateFixtureTypeId}
          loadBids={loadBids}
          costEstimatePOModalTaxPercent={costEstimatePOModalTaxPercent}
          canPackageAndSendBidPricing={canPackageAndSendBidPricing}
          estimatorUsers={estimatorUsers}
          ledgerPrefixMap={ledgerPrefixMap}
          profileName={profileName}
          priceBookVersions={priceBookVersions}
          priceBookEntries={priceBookEntries}
          setPriceBookEntries={setPriceBookEntries}
          bidPricingAssignments={bidPricingAssignments}
          bidCountRowCustomPrices={bidCountRowCustomPrices}
          bidCountRowCustomCosts={bidCountRowCustomCosts}
          reloadBidCustomCosts={reloadBidCustomCosts}
          bidCountRowSubmissionHides={bidCountRowSubmissionHides}
          selectedBidVersionId={selectedBidVersionId}
          selectedPricingVersionId={selectedPricingVersionId}
          setSelectedPricingVersionId={setSelectedPricingVersionId}
          pricingPricesReady={pricingPricesReady}
          pricingCountRows={pricingCountRows}
          pricingCostEstimate={pricingCostEstimate}
          pricingLaborRows={pricingLaborRows}
          pricingMaterialTotalRoughIn={pricingMaterialTotalRoughIn}
          pricingMaterialTotalTopOut={pricingMaterialTotalTopOut}
          pricingMaterialTotalTrimSet={pricingMaterialTotalTrimSet}
          pricingLaborRate={pricingLaborRateEffective.rate}
          pricingLaborRateSource={pricingLaborRateEffective.source}
          setCostEstimatePOModalTaxPercent={setCostEstimatePOModalTaxPercent}
          onCommitTaxPercent={(text) => void commitBidTaxPercent(text)}
          onPatchBid={(bidId, patch) => {
            const apply = (b: BidWithBuilder) => (b.id === bidId ? ({ ...b, ...patch } as BidWithBuilder) : b)
            setBids((prev) => prev.map(apply))
            if (selectedBidForPricing?.id === bidId) setSharedBid(apply(selectedBidForPricing))
          }}
          pricingFixtureMaterialsFromTakeoff={pricingFixtureMaterialsFromTakeoff}
          teamLaborDataForBids={teamLaborDataForBids}
          templatePriceBookVersions={templatePriceBookVersions}
          defaultPriceBookTemplateId={defaultPriceBookTemplateId}
          loadTemplatePriceBookVersions={loadTemplatePriceBookVersions}
          rememberLastPriceBookTemplate={rememberLastPriceBookTemplate}
          loadBidPricings={loadBidPricings}
          loadPriceBookEntries={loadPriceBookEntries}
          loadBidPricingAssignments={loadBidPricingAssignments}
          reloadPricingForBid={loadPricingDataForBid}
          saveBidSelectedPriceBookVersion={saveBidSelectedPriceBookVersion}
          pricingRowsForGrid={pricingRowsForGrid}
          pricingPackageSource={pricingPackageSource}
          onSelectBid={(bid) => selectBidAndSyncUrl(bid, 'pricing')}
          pricingEquipmentRows={pricingEquipmentRows}
          pricingPermitRows={pricingPermitRows}
          pricingSubcontractorRows={pricingSubcontractorRows}
          pricingWasteRows={pricingWasteRows}
          pricingOtherRows={pricingOtherRows}
          onlyMyBids={onlyMyBids}
          setOnlyMyBids={setOnlyMyBids}
          isMyBid={isMyBid}
          onClose={closeTab}
          onEditBid={openEditBid}
          onNavigateBidToTab={(bid, tab) => selectBidAndSyncUrl(bid, tab)}
          onNavigateBidToTabRow={(bid, tab, target) => {
            setBidTabRowJump({ tab, ...target })
            selectBidAndSyncUrl(bid, tab)
          }}
        />
        {/* v2.2359: the Pricing Tape — floating tape calculator, desktop only */}
        <BidsPricingCalculator />
        </>
      )}
      </BidCellHistoryProvider>
      </QuickBid.Provider>

      {/* Cover Letter Tab */}
      {activeTab === 'cover-letter' && (
        <>
        {selectedBidForPricing && renderBidVersionPicker(selectedBidForPricing, { withResolvePanel: true })}
        <BidsCoverLetterTab
          permitComparisons={canPermits ? permitNews.comparisons : undefined}
          onSavingChange={focusedBid ? setTabSaving : undefined}
          onOpenBidFlowDoor={openBidFlowDoor}
          bidFlowDoorAllowed={bidFlowDoorAllowed}
          bids={bidsTyped}
          selectedBidForPricing={selectedBidForPricing}
          narrowViewport640={narrowViewport640}
          bidPreview={bidPreviewOnBidsPage}
          serviceTypes={serviceTypes}
          pricingCountRows={pricingCountRows}
          coverLetterPricingRows={coverLetterPricingRows}
          activePricingName={priceBookVersions.find((v) => v.id === selectedPricingVersionId)?.name ?? null}
          activeBidVersionId={selectedBidVersionId}
          versionGcFingerprint={bidVersions.map((v) => `${v.id}:${v.customer_id ?? ''}`).join('|')}
          bidPricings={priceBookVersions}
          reloadBidPricings={() => (selectedBidForPricing ? loadBidPricings(selectedBidForPricing.id).then(() => {}) : Promise.resolve())}
          bidVersions={bidVersions}
          reloadBidVersions={() => (selectedBidForPricing ? loadBidVersions(selectedBidForPricing.id).then(() => {}) : Promise.resolve())}
          loadBids={loadBids}
          onBidSentRecorded={(id) => { void noteBestEffortGap(id).then(() => offerRobotEnvelope(id)) }}
          onBestEffortRecorded={(id) => { void offerRobotEnvelope(id) }}
          onOpenRobotEnvelope={(id) => { void offerRobotEnvelope(id, { force: true }) }}
          coverLetterInclusionsByBid={coverLetterInclusionsByBid}
          setCoverLetterInclusionsByBid={setCoverLetterInclusionsByBid}
          coverLetterExclusionsByBid={coverLetterExclusionsByBid}
          setCoverLetterExclusionsByBid={setCoverLetterExclusionsByBid}
          coverLetterTermsByBid={coverLetterTermsByBid}
          setCoverLetterTermsByBid={setCoverLetterTermsByBid}
          coverLetterIncludeDesignDrawingPlanDateByBid={coverLetterIncludeDesignDrawingPlanDateByBid}
          setCoverLetterIncludeDesignDrawingPlanDateByBid={setCoverLetterIncludeDesignDrawingPlanDateByBid}
          coverLetterCustomAmountByBid={coverLetterCustomAmountByBid}
          setCoverLetterCustomAmountByBid={setCoverLetterCustomAmountByBid}
          coverLetterUseCustomAmountByBid={coverLetterUseCustomAmountByBid}
          setCoverLetterUseCustomAmountByBid={setCoverLetterUseCustomAmountByBid}
          coverLetterIncludeSignatureByBid={coverLetterIncludeSignatureByBid}
          setCoverLetterIncludeSignatureByBid={setCoverLetterIncludeSignatureByBid}
          coverLetterIncludeFixturesPerPlanByBid={coverLetterIncludeFixturesPerPlanByBid}
          setCoverLetterIncludeFixturesPerPlanByBid={setCoverLetterIncludeFixturesPerPlanByBid}
          onSelectBid={(bid) => selectBidAndSyncUrl(bid, 'cover-letter')}
          onlyMyBids={onlyMyBids}
          setOnlyMyBids={setOnlyMyBids}
          isMyBid={isMyBid}
          ledgerPrefixMap={ledgerPrefixMap}
          onClose={closeTab}
          onEditBid={openEditBid}
          onSaveBidSubmissionQuickAdd={saveBidSubmissionQuickAdd}
        />
        </>
      )}

      {/* Submittals Tab (Submittals stage 2b): a lens on the product decisions made on the Pricing compare */}
      {activeTab === 'submittals' && (
        <BidsSubmittalsTab
          bids={bidsTyped}
          selectedBid={selectedBidForPricing}
          narrowViewport640={narrowViewport640}
          bidPreview={bidPreviewOnBidsPage}
          onSelectBid={(bid) => selectBidAndSyncUrl(bid, 'submittals')}
          onClose={closeTab}
          onOpenPricing={(bid) => selectBidAndSyncUrl(bid, 'pricing')}
          onlyMyBids={onlyMyBids}
          setOnlyMyBids={setOnlyMyBids}
          isMyBid={isMyBid}
        />
      )}

      {/* Submission & Followup Tab */}
      {activeTab === 'submission-followup' && (
        <BidSubmissionFollowupTab
          bids={bids}
          sentScope={sentScope}
          gcPacketsByBid={gcPacketsByBid}
          authUser={authUser}
          selectedBid={selectedBidForSubmission}
          onSelectBid={(bid) => selectBidAndSyncUrl(bid, 'submission-followup')}
          onClearBid={() => setSelectedBidForSubmission(null)}
          onEditBid={openEditBid}
          onOpenParty={openGcBuilderOrCustomerModal}
          onOpenBuilderLens={openBuilderLensForCustomer}
          lastContactFromEntries={lastContactFromEntries}
          customerContacts={customerContacts}
                  estimatorUsers={estimatorUsers}
          onError={(m) => setError(m)}
          onReloadBids={() => { void loadBids() }}
          onReloadCustomerContacts={() => { void loadCustomerContacts() }}
          canAddChecklistTask={canAddChecklistFromSubmission}
          onAddChecklistTask={openSubmissionFollowupChecklistTask}
          onShowSentBidScript={() => setShowSentBidScript(true)}
          onShowBidQuestionScript={() => setShowBidQuestionScript(true)}
          onDownloadApprovalPdf={() => { void downloadApprovalPdf() }}
          summaryCardRef={submissionSummaryCardRef}
          submissionSectionOpen={submissionSectionOpen}
          setSubmissionSectionOpen={setSubmissionSectionOpen}
          onNewBid={newBidPress}
        />
      )}

      {/* RFI Tab */}
      {activeTab === 'rfi' && (
        <BidRfiTab
          bids={bids}
          authUser={authUser}
          onlyMyBids={onlyMyBids}
          setOnlyMyBids={setOnlyMyBids}
          isMyBid={isMyBid}
          selectedBid={selectedBidForRfi}
          onSelectBid={(bid) => selectBidAndSyncUrl(bid, 'rfi')}
          onClose={closeTab && (() => setSelectedBidForRfi(null))}
          onEditBid={(bid) => openEditBid(bid)}
        />
      )}
      {/* Change Order Tab */}
      {activeTab === 'change-order' && (
        <BidChangeOrderTab
          bids={bids}
          authUser={authUser}
          onlyMyBids={onlyMyBids}
          setOnlyMyBids={setOnlyMyBids}
          isMyBid={isMyBid}
          selectedBid={selectedBidForChangeOrder}
          onSelectBid={(bid) => selectBidAndSyncUrl(bid, 'change-order')}
          onClose={closeTab}
          onEditBid={(bid) => openEditBid(bid)}
        />
      )}

      {/* Lien Release Tab */}
      {activeTab === 'lien-release' && (
        <BidLienReleaseTab
          bids={bids}
          onlyMyBids={onlyMyBids}
          setOnlyMyBids={setOnlyMyBids}
          isMyBid={isMyBid}
          selectedBid={selectedBidForLienRelease}
          onSelectBid={(bid) => selectBidAndSyncUrl(bid, 'lien-release')}
          onClose={closeTab}
          onEditBid={openEditBid}
        />
      )}

      </>)}

      {/* New/Edit Bid Modal — editing an existing bid opens the tabbed Bid window
          (Bid · Edit, mirrors the Job window); New Bid keeps the plain form. */}
      {(() => {
        const bidFormModalElement = (
          <BidFormModal
            open={bidFormOpen}
            editingBid={editingBid}
            onOpenEvaluateChecklist={() => setEvaluateModalOpen(true)}
            closeBidForm={closeBidForm}
            saveBid={saveBid}
            form={bidForm}
            projects={projectsForPicker ?? []}
            estimatorUsers={estimatorUsers}
            myRole={myRole === 'controller' ? 'assistant' : myRole}
            visibleServiceTypes={visibleServiceTypes}
            bidDateSent={bidDateSent}
            handleBidDateSentInputChange={attestation.handleInputChange}
            handleBidDateSentBlur={attestation.handleBlur}
            onGcRollupDateChanged={(d) => {
              // v2.2407: the per-GC panel rewrote the derived roll-up in the DB — mirror it into
              // the form state so Save writes the same value and attestation never trips.
              const norm = d ?? ''
              attestation.resetTo(norm)
              const sentBidId = editingBid?.id ?? null
              void loadBids().then(() => { if (sentBidId && norm) void offerRobotEnvelope(sentBidId) })
            }}
            pendingAttestationForDate={attestation.pendingForDate}
            pendingBidDateSentAttestation={attestation.pending}
            gcCustomerDropdownOpen={gcCustomerDropdownOpen}
            setGcCustomerDropdownOpen={setGcCustomerDropdownOpen}
            customers={customers}
            loadCustomers={loadCustomers}
            openNewCustomerModal={newCustomerModal?.openNewCustomerModal}
            getCustomerDisplay={getCustomerDisplay}
            getGcBuilderPhone={getGcBuilderPhone}
            getGcBuilderEmail={getGcBuilderEmail}
            saveBidAndOpenCounts={saveBidAndOpenCounts}
            besideOffered={besideOffered}
            savingBid={savingBid}
            autosave={
              editingBid
                ? {
                    status: bidAutosave.status,
                    dirty: bidAutosave.isDirty(),
                    retry: () => void bidAutosave.flush(),
                    closeFlushState: bidCloseFlushState,
                    retryClose: () => void requestCloseBidForm(),
                    keepEditing: () => setBidCloseFlushState('idle'),
                    closeWithoutSaving: closeBidFormWithoutSaving,
                  }
                : undefined
            }
            onOutcomeRollupPersisted={markBidOutcomePersistedByPanel}
            setDeleteBidModalOpen={setDeleteBidModalOpen}
            setDeleteConfirmProjectName={setDeleteConfirmProjectName}
            setError={setError}
            archiveFromBoardBlockedReason={archiveFromBoardBlockedReason(editingBid ?? undefined, authUser?.id, myRole, archiveReasonNames, editingBid ? gcPacketsByBid[editingBid.id] : undefined)}
            archivedFromBoard={Boolean(editingBid?.working_board_archived_at)}
            archiveFromUnsentWorkingBusy={archiveWorkingBoardBusyBidId === editingBid?.id}
            onRequestArchiveFromUnsentWorking={
              editingBid ? () => promptArchiveWorkingBoardBid(editingBid.id) : undefined
            }
            onRequestUnarchiveFromBoard={
              editingBid ? () => { void unarchiveWorkingBoardBid(editingBid.id) } : undefined
            }
            serviceTypeSwitchSiblings={tradeSwitch.siblings}
            onServiceTypeSwitchModalOpen={tradeSwitch.refreshSiblings}
            onDuplicateBidToServiceType={tradeSwitch.duplicateToTrade}
            onOpenExistingBidFromServiceTypeSwitch={tradeSwitch.openExistingSibling}
            embedded={Boolean(bidFormOpen && editingBid)}
            onServiceTypeSwitchOpenChange={setBidFormServiceTypeSwitchOpen}
          />
        )
        if (bidFormOpen && editingBid) {
          return (
            <BidWindowModal
              key={`${editingBid.id}:${bidWindowInitialTab}`}
              bidId={editingBid.id}
              initialTab={bidWindowInitialTab}
              onRequestClose={() => void requestCloseBidForm()}
              onNavigateToBidsTab={(tab, bidId) => {
                void requestCloseBidForm().then((closed) => {
                  if (closed) navigate(`/bids?tab=${tab}&bidId=${bidId}`)
                })
              }}
              refreshKey={bidWindowRefreshKey}
              escBlocked={
                deleteBidModalOpen ||
                evaluateModalOpen ||
                attestation.modalOpen ||
                bidFormServiceTypeSwitchOpen ||
                gcCustomerDropdownOpen
              }
            >
              {bidFormModalElement}
            </BidWindowModal>
          )
        }
        return bidFormModalElement
      })()}

      {attestation.modalOpen && (
        <BidSentAttestationModal modal={attestation.modal} signerName={authUser?.id ? bidAttestationDisplayName(estimatorUsers, authUser.id) : null} />
      )}

      {/* Add/Edit Contact Person modal (Builder Review) */}
      {/* Delete bid confirmation modal */}
      {deleteBidModalOpen && editingBid && (
        <BidDeleteConfirmModal
          projectName={editingBid.project_name}
          confirmValue={deleteConfirmProjectName}
          onConfirmValueChange={(value) => { setDeleteConfirmProjectName(value); setError(null) }}
          error={error}
          deleting={deletingBid}
          onDelete={deleteBid}
          onCancel={() => { setDeleteBidModalOpen(false); setDeleteConfirmProjectName(''); setError(null) }}
        />
      )}


      {/* GC/Builder view modal (customer) */}
      <BidPartyDetailModal
        open={!!viewingCustomer}
        name={viewingCustomer?.name ?? ''}
        address={viewingCustomer?.address ?? null}
        contactRows={(() => {
          if (!viewingCustomer) return []
          const c = extractContactInfo(viewingCustomer.contact_info)
          return [
            ...(c.phone ? [{ label: 'Phone', value: c.phone }] : []),
            ...(c.email ? [{ label: 'Email', value: c.email }] : []),
          ]
        })()}
        wonBids={wonBidsForCustomer}
        lostBids={lostBidsForCustomer}
        allBids={allBidsForCustomer}
        onClose={() => setViewingCustomer(null)}
        onSelectBid={(bid) => openEditBid(bid)}
      />

      {/* GC/Builder view modal (legacy bids_gc_builders) */}
      <BidPartyDetailModal
        open={!!viewingGcBuilder}
        name={viewingGcBuilder?.name ?? ''}
        address={viewingGcBuilder?.address ?? null}
        contactRows={viewingGcBuilder ? [{ label: 'Contact number', value: viewingGcBuilder.contact_number || '—' }] : []}
        wonBids={wonBidsForBuilder}
        lostBids={lostBidsForBuilder}
        allBids={allBidsForBuilder}
        onClose={() => setViewingGcBuilder(null)}
        onSelectBid={(bid) => openEditBid(bid)}
      />

      {/* Checklist modal */}
      {evaluateModalOpen && <BidEvaluateChecklistModal onClose={() => setEvaluateModalOpen(false)} />}

      {/* Sent Bid Script modal */}
      {showSentBidScript && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, paddingTop: 'var(--app-top-chrome, 0px)' }}>
          <div role="dialog" aria-modal="true" style={{ background: 'var(--surface)', padding: '1.5rem', borderRadius: 8, maxWidth: 600, width: '90%', maxHeight: 'min(80vh, 100%)', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem' }}>Sent Bid Script</h3>
              <button
                type="button"
                onClick={() => setShowSentBidScript(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.1rem', lineHeight: 1 }}
              >
                ×
              </button>
            </div>
            <div style={{ fontFamily: 'inherit', fontSize: '0.95rem', lineHeight: 1.6, margin: 0 }}>
              {[
                'This is [Master] from Click Plumbing and Electrical',
                'We just sent you our bid for [project name] [time since sent] from my email [your email]',
                'I wanted to make sure you received our email for your proposed work',
                'Is there else you need from me?',
                'If not I wanted to make myself available if you have any questions',
                "and if you know if there is a price point that we're above or below you would like to meet for your project",
              ].map((line, i) => (
                <div key={i} style={{ marginBottom: '0.5rem' }}>{i + 1}) {line}</div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Bid Question Script modal */}
      {showBidQuestionScript && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, paddingTop: 'var(--app-top-chrome, 0px)' }}>
          <div role="dialog" aria-modal="true" style={{ background: 'var(--surface)', padding: '1.5rem', borderRadius: 8, maxWidth: 600, width: '90%', maxHeight: 'min(80vh, 100%)', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem' }}>Bid Question Script</h3>
              <button
                type="button"
                onClick={() => setShowBidQuestionScript(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.1rem', lineHeight: 1 }}
              >
                ×
              </button>
            </div>
            <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: '0.95rem', lineHeight: 1.5, margin: 0 }}>
We saw some structural issues with your plans and I wanted to get clarity...
            </pre>
          </div>
        </div>
      )}

      {packageMapBid && (
        <BidPackageMapModal
          bid={packageMapBid}
          bidGcName={packageMapBid.gcName}
          bidVersions={bidVersions}
          selectedBidVersionId={selectedBidVersionId}
          selectedPricingVersionId={selectedPricingVersionId}
          sharedCost={packageMapSharedCost}
          onClose={() => setPackageMapBid(null)}
          onOpenPrice={(versionId, pricingId) => void openPriceFromPackageMap(versionId, pricingId)}
        />
      )}

            </div>
    </BidRobotLineProvider>
    </PlumbingHistoryContext.Provider>
    </AstraSurfaceContext.Provider>
  )
}
