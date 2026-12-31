import { useConsolidatedView } from './useConsolidatedView'
import { initialView } from '../../lib/bids/consolidatedView'
import { boardView, type BoardView } from '../../lib/bids/boardView'
import { BidLabelDesk, BidLabelLine, ReviewLabels } from './BidLabelDesk'
import { BidDecisions, DueReviews, ReviewActions } from './BidReview'
import { BidVisibilityBar, useSiteGroups } from './BidVisibilityBar'
import { compareActivity, defaults, inActiveWork, readFilters, statusOf, visible, type Filters } from '../../lib/bids/bidVisibility'
import { PlumbingHistoryContext } from '../../hooks/usePlumbingHistory'
import { boardPermit } from '../../lib/research/boardPermitShare'
import { BoardPermitShare } from './BoardPermitShare'
import { BidPermitComparison } from './BidPermitComparison'
import { insightRows } from '../../lib/research/estimatingInsights'
import type { PermitComparisons } from '../../lib/research/bidPermitComparison'
import {BidRobotPipeline,RunLink} from './BidRobotPipeline'
import {pipelineEntry} from '../../lib/bids/bidPipeline'
import { RobotLineBar } from './RobotLineView'
import { BidTeamBoard } from './BidTeamBoard'
import { canTryTeamBoard } from '../../lib/bids/teamBoard'
import { questionForBid } from '../../lib/bids/teamQuestions'
import { AstraSurfaceContext } from './AstraSurface'
import { Fragment, useContext, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { bidFollowupColumns, followupChip } from '../../lib/bids/bidNextFollowup'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import { boardAlternateAddOn } from '../../lib/bids/coverLetterAddAlternates'
import { acceptanceWords, bidIsWon, boardAlternateState } from '../../lib/bids/alternateAcceptance'
import { formatCurrency } from '../../lib/format'
import { parseCoverLetterAltTexts } from '../../lib/bids/coverLetterSamePage'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { bidBoardJobLinkLabel, type BidBoardJobLink } from '../../lib/bids/bidBoardJobLinks'
import { BID_ESTIMATE_STATUS_WORDS, isWonOutcome, type BidBoardBudgetChip } from '../../lib/bids/bidBoardBudgetChips'
import { perGcSentSummary, type GcPacket } from '../../lib/bids/gcPackets'
import { BidBoardGcLines, gcRowsWorthShowing } from './BidBoardGcRows'
import type { BidRoomStateSummary } from '../../lib/bids/bidRoomState'
import type { Bid } from '../../types/bids'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import type { useLedgerPrefixMap } from '../../contexts/LedgerDisplayPrefixContext'
import type { useBidPreview } from '../../contexts/BidPreviewModalContext'
import { resolveBidLedgerPrefix, formatBidLedgerNumberLabel, bidNumberMatchesQuery } from '../../lib/ledgerDisplayPrefixes'
import { compareBidsForBidBoardDueDate, compareBidsForBidBoardPendingRecency } from '../../lib/compareBidsForBidBoardDueDate'
import { shouldShowEmptyBidValueAlert } from '../../lib/bidBoardEmptyBidValueAlert'
import { robotRowState, type RobotRowInput } from '../../lib/bids/robotRowState'
import { Bot, ArrowRight, CircleCheck } from 'lucide-react'
import { RobotGlyph } from './RobotGlyph'
import { BidRobotLine } from './BidRobotLine'
import { RobotLineChips } from './RobotLineChips'
import { ROBOT_LINE_GROUP_WORDS, robotLineGroupCounts, type RobotLine, type RobotLineGroup } from '../../lib/bids/robotLine'
import { BidPlanSetsModal } from './BidPlanSetsModal'
import { planSetsForBid, planSetsIconCount, planSetsIconTitle, planSetsPress, type BidPlanSetRow } from '../../lib/bids/bidPlanSets'
import { fetchBidBoardNotesUnreadCounts } from '../../lib/bidBoardNotesUnreadCounts'
import { upsertBidNotesReadWatermark } from '../../lib/userBidNotesReadState'
import { openInExternalBrowser } from '../../lib/openInExternalBrowser'
import { formatAddressWithoutZip } from '../../lib/bids/bidContactInfo'
import { bidDisplayName, bidEditPressName, formatBidValueShort, formatCompactCurrency } from '../../lib/bids/bidFormatting'
import { photosSlot } from '../../lib/bids/bidPhotoWindow'
import { BOARD_LINK_ORDER, boardLinkSlotCount, boardLinkSlots, boardLinksClusterStyle, boardSlotBoxStyle, boardSlotRowStyle, type BoardLinkKind } from '../../lib/bids/bidBoardLinkSlots'
import { BOARD_LINK_MISSING_TITLE, bidFileRows, type BidFileKind } from '../../lib/bids/bidFilesWindow'
import type { BidFormFocus } from '../../lib/bids/bidFormFocus'
import { CameraGlyph } from '../materials/PhotoPress'
import { BidFilesModal } from './BidFilesModal'
import { BID_LINK_ICON_PATHS } from '../../lib/bids/bidLinkIconPaths'
import { BID_PAIR_LETTER, JOB_PAIR_LETTER, JOB_PAIR_SLOTS, jobCameraSlot, jobFolderSlot, type BidJobDoor } from '../../lib/bids/bidBoardJobDoors'
import { JobPhotosWindow } from '../photos/JobPhotosWindow'
import { formatBidDueTime } from '../../lib/bids/formatBidDueTime'
import { bidBoardDueCellParts, bidBoardLastContactParts, bidBoardNoDueDateParts, bidBoardSentLabel, DUE_SOON_WINDOW_DAYS, UNSENT_NO_DUE_DATE_RED_AFTER_DAYS, type BidBoardDateCellParts } from '../../lib/bids/bidBoardDateCells'
import { useNarrowViewport660 } from '../../hooks/useNarrowViewport660'
import { useMeasuredWidth } from '../../hooks/useMeasuredWidth'
import { useGcDifficultyStandings } from '../../hooks/useGcDifficultyStandings'
import { useOptionalAuth } from '../../hooks/useAuth'
import GcDifficultyChip from './GcDifficultyChip'
import BidScoreHoldChip from './BidScoreHoldChip'
import BidCloseoutChip from './BidCloseoutChip'
import MyScoreStrip from './MyScoreStrip'
import { useEstimatorScores } from '../../hooks/useEstimatorScores'
import { closeoutChipsByBid } from '../../lib/scorecard/myScore'
import DifficultyRateSheet from './DifficultyRateSheet'
import { GcDifficultyAsksPress } from './GcDifficultyAsk'
import { useBidScoreReadiness } from '../../hooks/useBidScoreReadiness'
import BidDifficultyPriceModal from './BidDifficultyPriceModal'
import { useDifficultyPrice } from '../../hooks/useDifficultyPrice'
import { difficultyCanRate } from '../../lib/bids/difficultyPrice'
import { pricingRulesFlagIn } from '../../lib/bids/pricingRulesAddress'
import {
  bidBoardSearchPlaceholder,
  bidBoardToolsAskStyle,
  bidBoardToolsFilterStyle,
  bidBoardToolsGroupStyle,
  bidBoardToolsMarkedStyle,
  bidBoardToolsPressStyle,
  bidBoardFilterChipNarrow,
  bidBoardToolsRowLayout,
  bidBoardToolsRowStyle,
  bidBoardToolsSearchStyle,
} from '../../lib/bidBoardToolsRow'
import { getSubmissionSectionKey, type SubmissionSectionKey } from '../../lib/bids/submissionSections'
import { bidSentCounts, scopeLabel, type BidSentScope } from '../../lib/bids/bidSentCounts'
import { buildBidBoardWeeklySentSummaries } from '../../lib/bidBoardWeeklySentStats'
import { bidFollowupTask, canWorkBidFollowup } from '../../lib/bids/bidFollowupTask'
import { BidBoardNotesPanel, type BidBoardNotesTab } from './BidBoardNotesPanel'
import { BidBoardLostSummaryModal } from './BidBoardLostSummaryModal'
import { lossReasonState, lossReasonWords, type BidLossCategoryKey } from '../../lib/bidLossCategories'
import type { BidGcRecipientsMap } from '../../lib/bids/bidGcRecipients'
import { BidWorkingBoardArchivedModal } from './BidWorkingBoardArchivedModal'
import { BidBoardLostStripReason } from './BidBoardLostStripReason'
import { BidBoardCustomerReviewModal } from './BidBoardCustomerReviewModal'
import { BidBoardEstimatingHealthSection } from './BidBoardEstimatingHealthSection'
import { BidBoardMapCard } from './BidBoardMapCard'
import { createBidBoardHoverStore } from '../../lib/bids/bidBoardHoverStore'
import { BidBoardSelfHighlightWheel, useBidBoardSelfHighlight } from './BidBoardSelfHighlightWheel'
import { BidFlowStrip } from './BidFlowStrip'
import { deriveBidFlow, type BidFlowDoor, type BidFlowStep } from '../../lib/bids/bidFlow'
import { BID_FLOW_LANDING_CLASS, landOnBidFlowTarget } from '../../lib/bids/bidFlowLanding'
import { useBidFlowFacts } from '../../hooks/useBidFlowFacts'
import { useBidBoardJobAccountStrips } from '../../hooks/useBidBoardJobAccountStrips'
import { countBidsMissingAccounts, missingAccountsHeaderNote } from '../../lib/bids/bidBoardJobAccounts'
import { BidBoardJobAccountChips } from './BidBoardJobAccountChips'
import { PermitNewsChip } from './PermitChip'
import type { PermitNewsDoors } from '../../lib/research/bidPermitNews'
import { jobAccountFlowFacts, stripJob } from '../../lib/bids/bidBoardJobAccounts'
import { useJobFormModal } from '../../contexts/JobFormModalContext'
import { useBidFlowReview } from '../../hooks/useBidFlowReview'
import { useBidReplyBook } from '../../hooks/useBidReplyBook'
import { BidReplyBookModal } from './BidReplyBookModal'
import { useToastContext } from '../../contexts/ToastContext'
import { bidMarkHoldHandlers } from '../../lib/bids/bidMarkHold'
import { isBidMarked } from '../../lib/bids/bidMarks'
import { setOnlyMarkedBids, toggleBidMarkNow } from '../../lib/bids/bidMarksStore'
import { BID_MARK_SAVE_FAILED, BidMarkInitial, MarkedBidsToggle, useBidMarkRequests, useFinishBidRequests } from './BidMarkControls'
import { bidBoardEmptyWords, bidGroupEmptyWords } from '../../lib/bids/bidsEmptyWords'
import { EmptyState } from '../EmptyState'
import OfflineRetryPanel from '../OfflineRetryPanel'
import { bidBoardBody } from '../../lib/bids/bidBoardBody'
import type { OfflineRecoveryLastError } from '../../lib/offlineRecoveryState'
import { DevelopmentLinePress } from '../developments/DevelopmentLinePress'
import { modalStackDepth } from '../../lib/modalStack'
import { bidWindowLinePress } from '../../lib/bids/bidWindowPhonePress'
import { SAFETY_ORANGE_UNDER_WORDS, TEXT_ON_SAFETY_ORANGE } from '../../lib/bids/bidStyles'
import { bidDevelopmentName, bidMatchesDevelopmentQuery, bidsDrawnOnTheBoard, developmentFilterLabel, filterBidsByDevelopment } from '../../lib/bids/bidBoardDevelopment'
import { developmentFilterIsStale, developmentFilterOptions, readDevelopmentFilterParam, writeDevelopmentFilterParam } from '../../lib/developments/developmentFilterMenu'
import { developmentPageHref } from '../../lib/developments/developmentWindow'
import { openDevelopmentWindow } from '../../lib/developments/developmentWindowDoor'
import { JOBS_BILLING_TAB, jobsBillingCardBySlug, jobsBillingCardVisible } from '../../lib/settings/jobsBillingGroups'
import { DevelopmentFilterPress } from '../developments/DevelopmentFilterPress'

type BidBoardSectionOpenState = {
  unsent: boolean
  pending: boolean
  won: boolean
  startedOrComplete: boolean
  lost: boolean
}

type BidsBidBoardTabProps = {
  robotSummary?: React.ReactNode
  buttonHistory?: React.ReactNode
  permitComparisons?: PermitComparisons
  bids: BidWithBuilder[]
  /** Names of the people on customers, by id: who a bid's call-again day asks for (v2.4421). */
  contactPersonNameById?: Readonly<Record<string, string>>
  /** Tier-2 #20: the trade pill's scope — the pill counts read the one count kernel and wear its label. */
  sentScope: BidSentScope
  /** True until the first bids fetch settles — the board shows a skeleton, not "No bids yet" (J10-F8). */
  loading?: boolean
  /** The last read of the bids, when it failed: drawn with Retry in place of *No bids yet* while the board has no rows (finding 607). */
  readFailure?: OfflineRecoveryLastError | null
  /** Reads the bids again. */
  onRetryRead?: () => void | Promise<unknown>
  /** The page's New Bid, passed when the viewer may make one: the empty board's and the empty Unsent pile's press (punch list #184, sweep C). */
  onNewBid?: () => void
  authUser: { id: string } | null
  isDev: boolean
  /** Punch list #188 row 63 (v2.6764): the health section's estimator labor — the owner or a dev. */
  canSeeEstimatingLabor?: boolean
  /** Journey map P-B2: the pulse / everyone-stands analytics are office-only — off for primaries and superintendents. */
  showEstimatingHealth?: boolean
  /** What the city has on each bid's address, as the chip on its row (punch list #307), for the people who read Prospects → Permits. The page reads it once for the board and for Followup's Permit news (punch list #401), and a chip on a bid with a line there opens it. None when not passed. */
  permitNews?: PermitNewsDoors
  /** The map card and its Map pill — off on the Robot Board, where ZZ shells have no office geography worth a map. */
  showMap?: boolean
  /** v2.2741: jobs made from this bid's signed proposal (only passed for roles that can open Jobs). */
  jobsByBidId?: Map<string, BidBoardJobLink>
  /** Won-row chips (v2.3302): the unlinked job matching the bid's value, and the estimate's state. */
  budgetChips?: ReadonlyMap<string, BidBoardBudgetChip>
  /** v2.5520: the CountTooling projects behind each bid, first import first — one chip per link beyond the bid's own. */
  countSourcesByBid?: ReadonlyMap<string, ReadonlyArray<{ id: string; link: string; project_name: string | null }>>
  /** v2.6169: the plan sets on each bid — the plans icon opens one set directly and offers two or more in a picker; a bid with no row reads as one set, its own plans link. */
  planSetsByBid?: ReadonlyMap<string, ReadonlyArray<BidPlanSetRow>>
  /** Punch list #306: how many photos each bid has, for the photos icon; null while the count has not read. Left out, the icon is not drawn. */
  photoCountsByBid?: ReadonlyMap<string, number> | null
  /**
   * Punch list #306, PR 6: the job each bid became, for the J camera and the J folder beside the bid's own B pair.
   * Null while it reads or when the read failed: the J slots then stand empty. Left out, no pair and no letters are drawn.
   */
  jobDoorsByBid?: ReadonlyMap<string, BidJobDoor> | null
  /** The photos window added a photo: the page reads the counts again. */
  onBidPhotosChanged?: () => void
  /** The Job photos window added a photo to a bid's job: the page reads the job doors again, for the J camera's count. */
  onJobPhotosChanged?: () => void
  /** The Files window set a link, added a set of plans or made the folder: the page reads the bids and their plan sets again. */
  onBidFilesChanged?: () => void
  /** Link a value-matched job to its bid and snapshot the estimate (`snapshot_job_budget_from_bid`); resolves true when it landed. */
  onLinkJobToBid?: (args: { jobId: string; bidId: string; jobLabel: string; bidLabel: string }) => Promise<boolean>
  /** PR 1b: the page's one `list_bid_job_account_strip` read, when the page owns it — the board then skips its own. */
  jobAccountStrips?: ReturnType<typeof useBidBoardJobAccountStrips>
  /** PR 1b: the header's "N missing job accounts" note opens the Job accounts lens. */
  onOpenJobAccountsLens?: () => void
  ledgerPrefixMap: ReturnType<typeof useLedgerPrefixMap>
  bidPreview: ReturnType<typeof useBidPreview> | null
  sectionOpen: BidBoardSectionOpenState
  onSectionOpenChange: React.Dispatch<React.SetStateAction<BidBoardSectionOpenState>>
  deepLinkHighlightId: string | null
  deepLinkHighlightGen: number
  onEditBid: (bid: BidWithBuilder, opts?: { focus?: BidFormFocus }) => void
  onOpenGcBuilderOrCustomer: (bid: BidWithBuilder) => void
  /** The door into Followup → By status. The page passes it only to roles the tab stands for; without it the date is read, not clicked. */
  onLastContactClick?: (bid: BidWithBuilder) => void
  onOpenBidTab: (bid: BidWithBuilder, tab: BidBoardJumpTabKey) => void
  /** v2.3227: the page's door handler (lands, and opens the import dialog for Count & import). Preferred when present. */
  onOpenBidFlowDoor?: (bid: BidWithBuilder, door: BidFlowDoor, step: BidFlowStep) => void
  /** Superintendents have no Pricing / Cover Letter tabs — hide those jumps too. */
  canSeePricingTabs: boolean
  onError: (msg: string | null) => void
  onReloadBids: () => void
  onReloadCustomerContacts: () => void
  lostSummaryModalOpen: boolean
  lostSummaryInitialStaffTab: string | null
  onOpenLostSummary: () => void
  onCloseLostSummary: () => void
  showLostModalLabor: boolean
  onSaveLossReason: (bidId: string, lossReason: string, lossCategory: BidLossCategoryKey | null) => Promise<void>
  workingBoardArchivedBids: BidWithBuilder[]
  /** bid_id → other GCs the bid went to (renders the +N chip on the GC cell). */
  recipientsByBidId: BidGcRecipientsMap
  /** Bids by GC: per-bid GC packets (loaded once in Bids.tsx). */
  gcPacketsByBid: Record<string, GcPacket[]>
  roomStatesByBid?: Record<string, Record<string, BidRoomStateSummary>>
  /** Per-GC note counts (v2.2217): `${bidId}:${gcCustomerId}` → n. */
  gcNoteCounts?: Record<string, number>
  /** The robot's line (punch list #468, step 3) — human board only; omit on the Robot Board. One kernel
      (`robotLine`) writes it: has a robot picked the bid up, and where is it. A decided bid keeps the
      mark with its reference grade (`robotRowState`). */
  robotReadiness?: {
    /** source bid id → its digital-twin copy (bids.twin_source_bid_id pairing). */
    twinBidBySourceId: ReadonlyMap<string, BidWithBuilder>
    /** Everything the kernel needs for one row: shadow run, open questions, presence, division. */
    inputFor: (bid: BidWithBuilder) => RobotRowInput
    offersManual?: (b:BidWithBuilder)=>boolean
    progressFor?: (id:string)=>import('../../lib/bids/robotProgress').RobotProgressRow|null
    onOpenStatus: (bid: BidWithBuilder) => void
    onOpenNeeds: (bid: BidWithBuilder) => void
    onOpenTwinBid: (twin: BidWithBuilder, source: BidWithBuilder) => void
    onOpenGrade: (bid: BidWithBuilder) => void
    /** The line of words and the bar of five for this bid; null for a decided bid and a bid with nothing to say. */
    lineFor: (bid: BidWithBuilder) => RobotLine | null
    /** v2.5751: a press on a left-to-you bid, its words or the line's own press — the sheet with Let the robot back in, whose button writes. */
    onOpenLeft?: (bid: BidWithBuilder) => void
  }
}

const BID_BOARD_UNSENT_SECTION_LABEL = 'Unsent / Working Bids'

const BID_BOARD_SECTION_CONFIG = [
  { key: 'unsent' as const, label: BID_BOARD_UNSENT_SECTION_LABEL, jumpLabel: 'Unsent' },
  { key: 'pending' as const, label: 'Not yet won or lost', jumpLabel: 'Pending' },
  { key: 'won' as const, label: 'Won', jumpLabel: 'Won' },
  { key: 'startedOrComplete' as const, label: 'Started or Complete', jumpLabel: 'Started' },
  { key: 'lost' as const, label: 'Lost', jumpLabel: 'Lost' },
] as const

/** Big sections render only this many rows until "Show all N" is clicked. */
const BID_BOARD_SECTION_ROW_CAP = 25
type CappedSectionKey = 'pending' | 'lost'
const BID_BOARD_CAPPED_SECTIONS: readonly CappedSectionKey[] = ['pending', 'lost']

function isCappedSectionKey(key: SubmissionSectionKey): key is CappedSectionKey {
  return (BID_BOARD_CAPPED_SECTIONS as readonly string[]).includes(key)
}

/** The workflow tabs a board row can jump straight into (v2.2360). */
export type BidBoardJumpTabKey = 'robot' | 'counts' | 'takeoffs' | 'labor' | 'pricing' | 'cover-letter'

/** Font Awesome 640-viewbox paths reused across the table and phone cards. */
const BID_BOARD_ICON_PATHS = {
  /** v2.2741: briefcase — the job made from this bid. */
  job: 'M10 4h4a2 2 0 0 1 2 2v1h3a1 1 0 0 1 1 1v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a1 1 0 0 1 1-1h3V6a2 2 0 0 1 2-2zm0 3h4V6h-4v1zM6 9v3h12V9H6zm0 5v4h12v-4h-5v1H11v-1H6z',
  takeoffs: 'M64 192 L64 448 L576 448 L576 192 L492 192 L492 288 L452 288 L452 192 L368 192 L368 288 L328 288 L328 192 L244 192 L244 288 L204 288 L204 192 L148 192 L148 288 L108 288 L108 192 Z',
  labor: 'M320 96 C302.3 96 288 110.3 288 128 L288 134.7 C215.4 149.5 160 213.9 160 291.2 L160 352 L128 352 C110.3 352 96 366.3 96 384 C96 401.7 110.3 416 128 416 L512 416 C529.7 416 544 401.7 544 384 C544 366.3 529.7 352 512 352 L480 352 L480 291.2 C480 213.9 424.6 149.5 352 134.7 L352 128 C352 110.3 337.7 96 320 96 Z M96 448 L544 448 L544 480 C544 497.7 529.7 512 512 512 L128 512 C110.3 512 96 497.7 96 480 Z',
  pricing: 'M96 64 L272 64 C284.7 64 296.9 69.1 305.9 78.1 L545.9 318.1 C564.6 336.8 564.6 367.2 545.9 385.9 L407.8 524 C389.1 542.7 358.7 542.7 340 524 L100 284 C91 275 85.9 262.8 85.9 250.1 L85.9 112 C85.9 85.5 107.4 64 133.9 64 Z M256 200 A48 48 0 1 0 160 200 A48 48 0 1 0 256 200 Z',
  coverLetter: 'M64 208 L320 368 L576 208 L576 448 C576 465.7 561.7 480 544 480 L96 480 C78.3 480 64 465.7 64 448 Z M64 160 C64 142.3 78.3 128 96 128 L544 128 C561.7 128 576 142.3 576 160 L576 169.5 L320 320 L64 169.5 Z',
  folder: BID_LINK_ICON_PATHS.folder,
  plans: BID_LINK_ICON_PATHS.plans,
  countTool: BID_LINK_ICON_PATHS.count,
  bidSend: BID_LINK_ICON_PATHS.submission,
  counts: 'M348 62.7C330.7 52.7 309.3 52.7 292 62.7L207.8 111.3C190.5 121.3 179.8 139.8 179.8 159.8L179.8 261.7L91.5 312.7C74.2 322.7 63.5 341.2 63.5 361.2L63.5 458.5C63.5 478.5 74.2 497 91.5 507L175.8 555.6C193.1 565.6 214.5 565.6 231.8 555.6L320.1 504.6L408.4 555.6C425.7 565.6 447.1 565.6 464.4 555.6L548.5 507C565.8 497 576.5 478.5 576.5 458.5L576.5 361.2C576.5 341.2 565.8 322.7 548.5 312.7L460.2 261.7L460.2 159.8C460.2 139.8 449.5 121.3 432.2 111.3L348 62.7zM296 356.6L296 463.1L207.7 514.1C206.5 514.8 205.1 515.2 203.7 515.2L203.7 409.9L296 356.6zM527.4 357.2C528.1 358.4 528.5 359.8 528.5 361.2L528.5 458.5C528.5 461.4 527 464 524.5 465.4L440.2 514C439 514.7 437.6 515.1 436.2 515.1L436.2 409.8L527.4 357.2zM412.3 159.8L412.3 261.7L320 315L320 208.5L411.2 155.9C411.9 157.1 412.3 158.5 412.3 159.9z',
  gear: 'M259.1 73.5C262.1 58.7 275.2 48 290.4 48L350.2 48C365.4 48 378.5 58.7 381.5 73.5L396 143.5C410.1 149.5 423.3 157.2 435.3 166.3L503.1 143.8C517.5 139 533.3 145 540.9 158.2L570.8 210C578.4 223.2 575.7 239.8 564.3 249.9L511 297.3C511.9 304.7 512.3 312.3 512.3 320C512.3 327.7 511.8 335.3 511 342.7L564.4 390.2C575.8 400.3 578.4 417 570.9 430.1L541 481.9C533.4 495 517.6 501.1 503.2 496.3L435.4 473.8C423.3 482.9 410.1 490.5 396.1 496.6L381.7 566.5C378.6 581.4 365.5 592 350.4 592L290.6 592C275.4 592 262.3 581.3 259.3 566.5L244.9 496.6C230.8 490.6 217.7 482.9 205.6 473.8L137.5 496.3C123.1 501.1 107.3 495.1 99.7 481.9L69.8 430.1C62.2 416.9 64.9 400.3 76.3 390.2L129.7 342.7C128.8 335.3 128.4 327.7 128.4 320C128.4 312.3 128.9 304.7 129.7 297.3L76.3 249.8C64.9 239.7 62.3 223 69.8 209.9L99.7 158.1C107.3 144.9 123.1 138.9 137.5 143.7L205.3 166.2C217.4 157.1 230.6 149.5 244.6 143.4L259.1 73.5zM320.3 400C364.5 399.8 400.2 363.9 400 319.7C399.8 275.5 363.9 239.8 319.7 240C275.5 240.2 239.8 276.1 240 320.3C240.2 364.5 276.1 400.2 320.3 400z',
  robot: 'M320 64c13 0 24 11 24 24v40h120c40 0 72 32 72 72v192c0 40-32 72-72 72H176c-40 0-72-32-72-72V200c0-40 32-72 72-72h120V88c0-13 11-24 24-24zM48 296c0-18 14-32 32-32v160c-18 0-32-14-32-32v-96zm544-32c18 0 32 14 32 32v96c0 18-14 32-32 32V264zM224 232a40 40 0 100 80 40 40 0 000-80zm192 0a40 40 0 100 80 40 40 0 000-80zM232 400h176c13 0 24 11 24 24s-11 24-24 24H232c-13 0-24-11-24-24s11-24 24-24z',
} as const

/** One jump icon per workflow tab, in tab-strip order — the cluster doubles as
    a mini map of the flow. RFI/CO/Lien stay off the board to keep rows calm. */
const BID_BOARD_JUMP_TABS: Array<{ tab: BidBoardJumpTabKey; icon: keyof typeof BID_BOARD_ICON_PATHS; label: string }> = [
  { tab: 'counts', icon: 'counts', label: 'Open in Counts' },
  { tab: 'takeoffs', icon: 'takeoffs', label: 'Open in Takeoffs' },
  { tab: 'labor', icon: 'labor', label: 'Open in Labor' },
  { tab: 'pricing', icon: 'pricing', label: 'Open in Pricing' },
  { tab: 'cover-letter', icon: 'coverLetter', label: 'Open in Cover Letter' },
]

function BidBoardIcon({ d, size = 20 }: { d: string; size?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width={size} height={size} fill="currentColor" aria-hidden>
      <path d={d} />
    </svg>
  )
}

function bidAddressMapsUrl(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`
}

const BID_BOARD_DUE_CHIP_COLORS = {
  overdue: { background: 'var(--bg-red-100)', color: 'var(--text-red-700)', border: '#fecaca' },
  soon: { background: 'var(--bg-amber-100)', color: 'var(--text-amber-800)', border: 'var(--border-amber-soft)' },
  normal: { background: 'var(--bg-muted)', color: 'var(--text-700)', border: 'var(--border)' },
} as const

export function BidsBidBoardTab({
  robotSummary, buttonHistory,
  permitComparisons,
  bids,
  contactPersonNameById,
  sentScope,
  loading = false,
  readFailure = null,
  onRetryRead,
  onNewBid,
  authUser,
  isDev,
  canSeeEstimatingLabor = false,
  showEstimatingHealth = true,
  permitNews,
  showMap = true,
  jobsByBidId,
  budgetChips,
  countSourcesByBid,
  planSetsByBid,
  photoCountsByBid,
  jobDoorsByBid,
  onBidPhotosChanged,
  onJobPhotosChanged,
  onBidFilesChanged,
  onLinkJobToBid,
  jobAccountStrips: pageJobAccountStrips,
  onOpenJobAccountsLens,
  ledgerPrefixMap,
  bidPreview,
  sectionOpen,
  onSectionOpenChange,
  deepLinkHighlightId,
  deepLinkHighlightGen,
  onEditBid,
  onOpenGcBuilderOrCustomer,
  onLastContactClick,
  onOpenBidTab,
  onOpenBidFlowDoor,
  canSeePricingTabs,
  onError,
  onReloadBids,
  onReloadCustomerContacts,
  lostSummaryModalOpen,
  lostSummaryInitialStaffTab,
  onOpenLostSummary,
  onCloseLostSummary,
  showLostModalLabor,
  onSaveLossReason,
  workingBoardArchivedBids,
  recipientsByBidId,
  gcPacketsByBid,
  roomStatesByBid,
  gcNoteCounts,
  robotReadiness,
}: BidsBidBoardTabProps) {
  // How the viewer's OWN name is boxed on the board (per-account, per-theme —
  // picked via the color wheel on the Health line, v2.1710).
  const {
    pref: selfHighlightPref,
    savePref: saveSelfHighlightPref,
    previewName: selfHighlightPreviewName,
    selfHighlightStyle,
  } = useBidBoardSelfHighlight(authUser?.id)
  const [bidBoardSearchQuery, setBidBoardSearchQuery] = useState('')
  // What the city has on each undecided bid's address: one read for the board (punch list #307).
  // The names that are us on a plumbing permit (Settings → Company): our own permit reads ours, never another name.
  // The development on bids (punch list #208, v2.6019): the house filter beside the search, the
  // Pipeline's house filter mirrored — it appears once any bid on the board has a development.
  // Since the house press (`DevelopmentFilterPress`): the pick lives in the address as `?development=`, so a link to
  // one development's bids can be sent and Back takes the pick off. The menu counts the bids the board draws.
  const [searchParams, setSearchParams] = useSearchParams()
  const developmentFilter = readDevelopmentFilterParam(searchParams)
  const setDevelopmentFilter = useCallback(
    (filter: string, how?: { replace: boolean }) => setSearchParams((prev) => writeDevelopmentFilterParam(prev, filter), how),
    [setSearchParams],
  )
  const developmentMenuBids = bids
  const developmentOptions = useMemo(() => developmentFilterOptions(developmentMenuBids), [developmentMenuBids])
  // A pick the board does not hold (another trade's development, an old link) comes off, once the bids are in: an
  // empty board holds no development at all, and a link must not lose its pick to the first paint.
  useEffect(() => {
    if (!loading && bids.length > 0 && developmentFilterIsStale(developmentFilter, developmentOptions)) setDevelopmentFilter('', { replace: true })
  }, [loading, bids.length, developmentFilter, developmentOptions, setDevelopmentFilter])
  const navigate = useNavigate()
  // Bid marks (v2.4287): the person's own marks — the lighter wash on a row, the hold that makes one, the Marked switch.
  // Marks for a teammate (v2.4297): a row marked for you wears the sender's initial and the wash;
  // a hold on it finishes it. A row you marked for someone wears their initial, outlined.
  const { marks: bidMarks, onlyMarked: onlyMarkedBidsOn, forMe: bidMarksForMe, fromMe: bidMarksFromMe, nameOf: bidMarkNameOf } = useBidMarkRequests()
  const finishBidMarkRequests = useFinishBidRequests()
  const { showToast: showBidMarkToast } = useToastContext()
  const toggleBidMark = (bidId: string) => {
    if (bidMarksForMe.has(bidId)) {
      finishBidMarkRequests(bidId, 'done')
      return
    }
    void toggleBidMarkNow(bidId).catch(() => showBidMarkToast(BID_MARK_SAVE_FAILED, 'error'))
  }
  const isBidMarkedOrForMe = (bidId: string) => isBidMarked(bidMarks, bidId) || bidMarksForMe.has(bidId)
  const renderBidMarkInitial = (bid: BidWithBuilder) => {
    const forMe = bidMarksForMe.get(bid.id)
    if (forMe && forMe.length > 0) return <BidMarkInitial bidId={bid.id} variant="for-me" requests={forMe} name={bidMarkNameOf(forMe[0]!.from_user_id)} size="board" />
    const sent = bidMarksFromMe.get(bid.id)
    if (sent) return <BidMarkInitial bidId={bid.id} variant="sent" requests={[sent]} name={bidMarkNameOf(sent.for_user_id)} size="board" />
    return null
  }
  const [expandedBidBoardBidId, setExpandedBidBoardBidId] = useState<string | null>(null)
  // Bids by GC (v2.2162): per-GC packets for every bid on the board → the GC lines under a row.
  const [bidBoardNotesTab, setBidBoardNotesTab] = useState<BidBoardNotesTab>('all')
  const [bidBoardNotesUnreadByBidId, setBidBoardNotesUnreadByBidId] = useState<Record<string, number>>({})
  const [workingBoardArchivedModalOpen, setWorkingBoardArchivedModalOpen] = useState(false)
  const [customerReviewOpen, setCustomerReviewOpen] = useState(false)
  // The board owns the reply book so the button carries its count and the window opens on replies in hand.
  const [replyBookOpen, setReplyBookOpen] = useState(false)
  const replyBook = useBidReplyBook(authUser?.id)
  const narrowViewport = useNarrowViewport660()
  // GC difficulty (punch list #357 PR 2): the rated GCs, for the chip beside the GC's name; Rate them for the office on the opened row only (PR 3: twenty links on one screen was loud).
  const gcDifficulty = useGcDifficultyStandings(true)
  // #357 PR 4: the price list says who may rate. Its window, Pricing rules, is still mounted here for its address;
  // the tools row's press left in v2.8781, and the door is on a bid's Pricing tab (`PricingRulesDoor`).
  const difficultyPrice = useDifficultyPrice(true)
  const boardRole = useOptionalAuth()?.role
  const canRateGc = difficultyCanRate(difficultyPrice?.body ?? null, boardRole)
  // The house filter's door to the list: for the roles Settings shows Manage developments to.
  const canManageDevelopments = jobsBillingCardVisible(jobsBillingCardBySlug('developments'), boardRole)
  const [pricingRulesOpen, setPricingRulesOpen] = useState(false)
  // #360 PR 3: /bids?tab=bid-board&rules=1 opens Pricing rules (the Scores tab's door to the target), then drops the flag.
  useEffect(() => {
    const flag = pricingRulesFlagIn(window.location.search)
    if (!flag.open) return
    setPricingRulesOpen(true)
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${flag.rest}${window.location.hash}`)
  }, [])
  // #357 PR 5: the master's sheet, opened from a row's GC chip (or Rate them on an opened row) for that bid.
  const [rateSheetBid, setRateSheetBid] = useState<BidWithBuilder | null>(null)
  // v2.6109: under 366 px the tools row cannot hold its fixed parts on one line, so it wraps.
  // On a phone the search takes its own line (`bidBoardToolsRow.ts`); the cards' width is the phone's.
  // The tools row draws by its own measured width and by whether the ask to rate a GC is open (v2.7927).
  const [toolsRowRef, toolsRowWidth] = useMeasuredWidth<HTMLDivElement>()
  const [toolsAskOpen, setToolsAskOpen] = useState(false)
  const toolsRow = bidBoardToolsRowLayout({ phone: narrowViewport, rowWidth: toolsRowWidth, askOpen: toolsAskOpen, filter: developmentFilter ? 'chip' : developmentOptions.length > 0 ? 'house' : 'none' })
  const [sectionShowAll, setSectionShowAll] = useState<Record<CappedSectionKey, boolean>>({
    pending: false,
    lost: false,
  })
  const [dueLegendOpen, setDueLegendOpen] = useState(false)
  /** The robot chip the board is narrowed to (punch list #468, step 3); null shows every bid. */
  const [robotGroup, setRobotGroup] = useState<RobotLineGroup | null>(null)
  const canSwitchBoard = showMap && !!authUser?.id && !!onLastContactClick && canSeePricingTabs && canTryTeamBoard(boardRole)
  const viewKey = 'bid-team-view:' + authUser?.id
  const preference = useMemo(() => {
    try { return boardView(canSwitchBoard, localStorage.getItem(viewKey)) }
    catch { return boardView(canSwitchBoard, null) }
  }, [canSwitchBoard, viewKey])
  const [viewChoice, setViewChoice] = useState<{ key: string; view: BoardView } | null>(null)
  useLayoutEffect(() => {
    // A link must reveal the record even if the saved worklist excludes it.
    if (deepLinkHighlightId) setViewChoice({ key: viewKey, view: 'classic' })
  }, [viewKey, deepLinkHighlightId, deepLinkHighlightGen])
  const view = viewChoice?.key === viewKey && canSwitchBoard ? viewChoice.view : preference
  const team = view === 'team'
  const consolidated = view === 'consolidated'
  const stored = useConsolidatedView(authUser?.id)
  const parkedLink = searchParams.get('review') === 'parked'
  // A reminder must open its parked bids even when My bids or Marked was saved.
  const personal = parkedLink && consolidated ? {
    ...stored, view:{...initialView({...defaults,views:['parked']}),remember:stored.view.remember},
    update:(patch:Parameters<typeof stored.update>[0])=>{
      stored.update({...initialView({...defaults,views:['parked']}),remember:stored.view.remember,...patch})
      setSearchParams(prev=>{const next=new URLSearchParams(prev);next.delete('review');return next})
    }
  } : stored
  const markedOnly = consolidated ? personal.view.marked : onlyMarkedBidsOn
  function chooseView(next: BoardView) {
    if (next === view) return
    setViewChoice({ key: viewKey, view: next })
    if (consolidated || next === "consolidated") setBidBoardSearchQuery("")
    setExpandedBidBoardBidId(null)
    setRobotGroup(null)
    try { localStorage.setItem(viewKey, next) } catch { /* session only */ }
  }

  // v2.6169: the bid whose plan sets the picker lists (two or more sets; one opens itself).
  const [planSetsModalBid, setPlanSetsModalBid] = useState<BidWithBuilder | null>(null)
  // Punch list #306: the bid whose Photos window is open.
  /** The bid's Files window (punch list #306, PR 5): the bid, and the row whose icon was pressed. */
  const [filesWindow, setFilesWindow] = useState<{ bid: BidWithBuilder; startOn: BidFileKind } | null>(null)
  const drawPhotosIcon = photoCountsByBid !== undefined
  /** The job's pair and the letters (PR 6) ride with the photos icon, on a page that hands the doors in. */
  const drawJobPair = drawPhotosIcon && jobDoorsByBid !== undefined
  const [jobPhotosDoor, setJobPhotosDoor] = useState<BidJobDoor | null>(null)
  // v2.3162: a pin click on the map card lights its row the way a deep link does and scrolls to it.
  // A later deep link takes over; the map focus clears itself after a few seconds.
  // v2.3251: row hover → pin pulse. An external store so a hover re-renders the map card only, not every row.
  const mapHoverStore = useMemo(() => createBidBoardHoverStore(), [])
  const [mapFocusBidId, setMapFocusBidId] = useState<string | null>(null)
  const [mapFocusGen, setMapFocusGen] = useState(0)
  const [mapRevealSignal, setMapRevealSignal] = useState(0)
  const rowHighlightId = mapFocusBidId ?? deepLinkHighlightId
  useEffect(() => {
    setMapFocusBidId(null)
  }, [deepLinkHighlightId, deepLinkHighlightGen])
  const focusRowFromMap = useCallback(
    (bidId: string) => {
      const bid = bids.find((b) => b.id === bidId)
      const key = bid ? getSubmissionSectionKey(bid) : null
      if (key) onSectionOpenChange((prev) => (prev[key] ? prev : { ...prev, [key]: true }))
      setMapFocusBidId(bidId)
      setMapFocusGen((g) => g + 1)
    },
    [bids, onSectionOpenChange],
  )
  useEffect(() => {
    if (!mapFocusBidId) return
    const id = mapFocusBidId
    let tries = 0
    let raf = 0
    // The row may render a frame later (its section just opened or uncapped) — retry briefly.
    const tick = () => {
      const el = document.getElementById(`bid-board-row-${id}`)
      if (el) {
        if (typeof el.scrollIntoView === 'function') el.scrollIntoView({ behavior: 'smooth', block: 'center' })
        return
      }
      if (++tries < 12) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    const clear = window.setTimeout(() => setMapFocusBidId((cur) => (cur === id ? null : cur)), 8000)
    return () => {
      cancelAnimationFrame(raf)
      window.clearTimeout(clear)
    }
  }, [mapFocusBidId, mapFocusGen])
  // Item 10 (v2.2943): the lost strip carries the reason picker on uncategorized losses.
  const [lossCategorySavingBidId, setLossCategorySavingBidId] = useState<string | null>(null)
  const bidBoardUnreadFetchSeqRef = useRef(0)
  const bidsForBoardUnreadRef = useRef(bids)
  bidsForBoardUnreadRef.current = bids

  const prefKey = 'bid-visibility:' + authUser?.id
  const [classic, setPreferences] = useState(defaults)
  const preferences = consolidated ? personal.view.filters : classic
  useEffect(() => {
    try { setPreferences(readFilters(localStorage.getItem(prefKey))) } catch { setPreferences(defaults) }
  }, [prefKey])
  const [today, setToday] = useState(() => todayYmdInAppTz())
  useEffect(() => {
    const tick = window.setInterval(() => setToday(todayYmdInAppTz()), 60000)
    return () => window.clearInterval(tick)
  }, [])
  const filters = useMemo<Filters>(() => {
    if (parkedLink) return { ...defaults, views:['parked'] }
    if (developmentFilter) return { ...preferences, sites:[developmentFilter], exclude:false }
    return preferences
  }, [preferences,developmentFilter,parkedLink])
  function clearPersonal(reset:boolean,parked=false){
    const fresh=parked?initialView({...defaults,views:['parked']}):initialView()
    stored.update({...fresh,remember:personal.view.remember,tab:reset?fresh.tab:personal.view.tab})
    if(parkedLink || developmentFilter) setSearchParams(prev=>{
      const params=writeDevelopmentFilterParam(prev,'')
      params.delete('review')
      return params
    })
  }
  const drawGroups = useSiteGroups()
  function changeFilters(patch: Partial<Filters>) {
    const next = { ...filters, ...patch }
    if (consolidated) {
      personal.update({filters:next, ...(patch.views ? {
        tab:next.views.some(v=>v!=='active')?'Pipeline':'Worklist',personKey:undefined,robotKey:undefined
      }:{})})
    } else {
      setPreferences(next)
      try { localStorage.setItem(prefKey, JSON.stringify(next)) } catch { /* session only */ }
    }
    if (developmentFilter || (!consolidated && (parkedLink || patch.sites || patch.exclude != null))) {
      setSearchParams(prev => {
        const params = writeDevelopmentFilterParam(prev, !consolidated && !next.exclude && next.sites.length===1 ? next.sites[0]! : '')
        params.delete('review')
        return params
      })
    }
    onSectionOpenChange(prev=>prev.unsent && prev.pending ? prev : {...prev,unsent:true,pending:true})
  }
  function resetBoard(parked=false){
    setBidBoardSearchQuery('')
    if(!consolidated) setOnlyMarkedBids(false)
    setRobotGroup(null)
    if(consolidated && parked){
      clearPersonal(true,true)
      return
    }
    changeFilters({ ...defaults, views: parked ? ['parked'] : filters.views, group: filters.group })
  }
  useEffect(()=>{
    if(parkedLink) {
      setViewChoice(prev => (prev?.key === viewKey ? prev.view : preference) === 'consolidated' ? prev : { key: viewKey, view: 'classic' })
      onSectionOpenChange(prev=>prev.unsent && prev.pending ? prev : {...prev,unsent:true,pending:true})
    }
  },[parkedLink,viewKey,onSectionOpenChange,preference])
  const searchedBidsForBidBoard = !consolidated && bidBoardSearchQuery.trim()
    ? bids.filter(
        (b) =>
          (b.project_name?.toLowerCase().includes(bidBoardSearchQuery.toLowerCase()) ?? false) ||
          bidNumberMatchesQuery(b as { bid_number?: string | null; service_type_id?: string | null }, bidBoardSearchQuery, ledgerPrefixMap) ||
          (b.address?.toLowerCase().includes(bidBoardSearchQuery.toLowerCase()) ?? false) ||
          (b.customers?.name?.toLowerCase().includes(bidBoardSearchQuery.toLowerCase()) ?? false) ||
          (b.bids_gc_builders?.name?.toLowerCase().includes(bidBoardSearchQuery.toLowerCase()) ?? false) ||
          bidMatchesDevelopmentQuery(b, bidBoardSearchQuery)
      )
    : bids
  const developmentFilteredBidsForBidBoard = team ? filterBidsByDevelopment(searchedBidsForBidBoard, developmentFilter) : searchedBidsForBidBoard
  const markedBidsForBidBoard = markedOnly ? developmentFilteredBidsForBidBoard.filter((b) => isBidMarkedOrForMe(b.id)) : developmentFilteredBidsForBidBoard
  // The robot chips (punch list #468, step 3): how many of these bids stand in each of the line's states, and
  // the one the board is narrowed to. A decided bid has no line, so a lit chip leaves it out.
  const astra = useContext(AstraSurfaceContext)
  const groupWords = astra ? { ...ROBOT_LINE_GROUP_WORDS, waits: 'Needs an estimator', left: 'Opted out' } : ROBOT_LINE_GROUP_WORDS
  const robotLineOf = robotReadiness?.lineFor
  const [pipelineId, setPipelineId] = useState<string>()
  const pipelineBids = useMemo(()=>new Map(bidsDrawnOnTheBoard(bids).map(b=>[b.id,b])),[bids])
  const entryFor=(b:BidWithBuilder)=>pipelineEntry(b.id,astra?.row?.(b.id),robotReadiness?.progressFor?.(b.id)??null,robotLineOf?.(b)??null,astra?.fleet?.queued??0)

  // Counted over the bids a pile draws, so a chip's number is the number of cards it narrows to.
  const robotGroupCounts = robotLineOf
    ? robotLineGroupCounts(
        markedBidsForBidBoard
          .filter((b) => {
            const k = getSubmissionSectionKey(b)
            return !!k && (team ? inActiveWork(b) : visible(b,filters,today))
          })
          .map((b) => robotLineOf(b)),
      )
    : null
  const robotChipsShown = robotGroupCounts != null && (robotGroup != null || Object.values(robotGroupCounts).some((n) => n > 0))
  const candidates = robotGroup && robotLineOf ? markedBidsForBidBoard.filter((b) => robotLineOf(b)?.group === robotGroup) : markedBidsForBidBoard
  const filteredBidsForBidBoard = useMemo(()=>candidates.filter(b =>
    b.id===deepLinkHighlightId || (team ? inActiveWork(b) : visible(b,filters,today))
  ),[candidates,deepLinkHighlightId,team,filters,today])
  // What the board draws under its head: a read still out, a read that failed, an empty list, or rows (finding 607).
  const boardBody = bidBoardBody({ loading, readFailed: readFailure != null, total: bids.length, shown: filteredBidsForBidBoard.length })
  const [retryingRead, setRetryingRead] = useState(false)
  // Empty words (punch list #184, sweep C): what hides the board's bids, and the presses that bring them back.
  const boardHiddenBy = {
    query: bidBoardSearchQuery,
    clearQuery: () => setBidBoardSearchQuery(''),
    onlyMarked: onlyMarkedBidsOn,
    showEveryBid: () => consolidated ? personal.update({marked:false}) : setOnlyMarkedBids(false),
    development: developmentFilter ? developmentFilterLabel(developmentFilter, developmentOptions) : '',
    clearDevelopment: () => setDevelopmentFilter(''),
    robot: robotGroup && robotLineOf ? groupWords[robotGroup] : '',
    clearRobot: () => setRobotGroup(null),
  }

  // Keep Team board mounted while a search temporarily returns no rows, so correcting it retains Sent bids.
  const focused = !team && !filters.views.includes('active')
  const sections = focused
    ? BID_BOARD_SECTION_CONFIG.filter(({ key }) => key === 'unsent' || key === 'pending' ||
        bids.some(b => b.id === deepLinkHighlightId && getSubmissionSectionKey(b) === key))
    : BID_BOARD_SECTION_CONFIG
  const emptyBoard = boardBody === 'empty' && focused
    ? <EmptyState main="No bids match these views." next={{ label: 'Show active bids', onPress: () => changeFilters({ views: ['active'] }) }} />
    : boardBody === 'empty'
    ? <EmptyState {...bidBoardEmptyWords({ ...boardHiddenBy, total: bids.length, newBid: onNewBid })} />
    : null

  const allBuckets = useMemo(() => {
    const result:Record<SubmissionSectionKey,BidWithBuilder[]> = {unsent:[],pending:[],won:[],startedOrComplete:[],lost:[]}
    if(consolidated) for (const bid of bids) {
      const stage=getSubmissionSectionKey(bid)
      if(stage) result[stage].push(bid)
    }
    return result
  },[bids,consolidated])
  const bidBoardBuckets = useMemo(() => {
    const buckets: Record<SubmissionSectionKey, BidWithBuilder[]> = {
      unsent: [],
      pending: [],
      won: [],
      startedOrComplete: [],
      lost: [],
    }
    const sortedForBoard = [...filteredBidsForBidBoard].sort(compareBidsForBidBoardDueDate)
    for (const bid of sortedForBoard) {
      const k = getSubmissionSectionKey(bid)
      if (!k) continue
      if (team && k === 'unsent' && bid.working_board_archived_at) continue
      buckets[k].push(bid)
    }
    // Pending reads newest-first (most recently sent on top, bid_due_date
    // fallback) — the awaiting-an-answer list, not a due-date worklist (v2.1760).
    buckets.pending.sort(compareBidsForBidBoardPendingRecency)
    if (!team && filters.order !== 'board') {
      for (const rows of [buckets.unsent, buckets.pending]) rows.sort((a,b)=>compareActivity(a,b,filters.order))
    }
    return buckets
  }, [filteredBidsForBidBoard,team,filters.order])
  // Job accounts on the won row (v2.3520): ONE strip read for the Won and Started or Complete sections —
  // the job-created trigger (v2.3069) moves a bid to Started the moment its job opens, so the rows that
  // have a job live there, and a still-Won bid reads "after the job is opened".
  const jobAccountBidIds = useMemo(
    () => [...bidBoardBuckets.won, ...bidBoardBuckets.startedOrComplete].map((b) => b.id),
    [bidBoardBuckets.won, bidBoardBuckets.startedOrComplete],
  )
  const ownJobAccountStrips = useBidBoardJobAccountStrips(jobAccountBidIds, jobAccountBidIds.length > 0 && !pageJobAccountStrips)
  const jobAccountStrips = pageJobAccountStrips ?? ownJobAccountStrips
  const missingAccountsNoteFor = (bids: readonly BidWithBuilder[]): string | null =>
    jobAccountStrips.loaded ? missingAccountsHeaderNote(countBidsMissingAccounts(bids.map((b) => b.id), jobAccountStrips.byBid)) : null
  const showsJobAccounts = (bid: BidWithBuilder): boolean => bid.outcome === 'won' || bid.outcome === 'started_or_complete'

  // Tier-2 #20: the pill counts come from the one count kernel (per bid, the pill's trade). The
  // buckets above use the same pile rule (`getSubmissionSectionKey` + the archived-working
  // exclusion), so a pill and its section header can never disagree.
  const boardCounts = useMemo(() => bidSentCounts(filteredBidsForBidBoard, { scope: sentScope, packetsByBid: gcPacketsByBid }), [filteredBidsForBidBoard, sentScope, gcPacketsByBid])
  // Bid flow facts for the rows on the board, loaded once per list (chunked, never per row).
  const bidFlowIds = useMemo(() => filteredBidsForBidBoard.map((b) => b.id), [filteredBidsForBidBoard])
  // #360 PR 2: the priced bids the Scores tab would hold (labor not estimated, rows with no cost), for the row's chip.
  const scoreHolds = useBidScoreReadiness(filteredBidsForBidBoard)
  // #360 PR 5: the estimating score from team-scores. The scoreboard's gate reads everyone's for the closeout chips;
  // whoever can be a bid's estimator or account manager reads their own row. Nothing draws until the function answers.
  const scoresView = boardRole === 'dev' || boardRole === 'master_technician' ? 'bids' : boardRole === 'estimator' || boardRole === 'assistant' || boardRole === 'controller' ? 'mine' : null
  const estimating = useEstimatorScores(scoresView)
  const closeoutChips = useMemo(() => closeoutChipsByBid(estimating?.estimator ?? null), [estimating])
  const { factsByBid: bidFlowFactsByBid } = useBidFlowFacts(bidFlowIds)
  // Doors on the board: the Edit window, one of the five jump tabs, or the Mark reviewed action (v2.3201).
  const bidFlowReview = useBidFlowReview(filteredBidsForBidBoard)
  const bidFlowDoorAllowed = (door: BidFlowDoor) =>
    door != null && (canSeePricingTabs || (door !== 'pricing' && door !== 'cover-letter'))
  // v2.3574: the won lane's facts ride on the strip from the page-wide job-account read.
  const bidFlowFactsFor = (bid: BidWithBuilder) => {
    const base = bidFlowFactsByBid[bid.id]
    if (!showsJobAccounts(bid)) return base
    return { ...(base ?? { hasRfq: null, hasCounts: null, hasTakeoffLines: null, hasPriceAssignments: null, hasRoom: null }), jobAccounts: jobAccountFlowFacts(jobAccountStrips.byBid.get(bid.id) ?? [], jobAccountStrips.loaded) }
  }
  const jobFormModal = useJobFormModal()
  const openBidFlowDoor = (bid: BidWithBuilder, door: BidFlowDoor, step?: BidFlowStep) => {
    if (door === 'review') {
      void bidFlowReview.markReviewed(bid)
      return
    }
    if (door === 'accounts') {
      // The Job accounts question for the bid's job — the same door the row's "…" chip opens.
      const job = stripJob(jobAccountStrips.byBid.get(bid.id) ?? [])
      if (job && jobFormModal) jobFormModal.openJobAccountsPrompt(job.id)
      return
    }
    // v2.3227: the page owns the door when it can — one handler lands and opens dialogs.
    if (onOpenBidFlowDoor && step) {
      onOpenBidFlowDoor(bid, door, step)
      return
    }
    if (door === 'edit') onEditBid(bid)
    else if (door) onOpenBidTab(bid, door)
    // v2.3216: land on the field the step is about once the destination renders.
    if (step) landOnBidFlowTarget(step.target)
  }
  const pillCounts: Record<SubmissionSectionKey, number> = {
    unsent: bidBoardBuckets.unsent.length,
    pending: boardCounts.waiting,
    won: boardCounts.won,
    startedOrComplete: boardCounts.started,
    lost: boardCounts.lost,
  }

  // "Missing" clears when either a structured category or free text exists (v2.1799),
  // matching the Lost summary's red-row rule and the Why we lost lens queue — read over the bid
  // AND its GC cards since v2.6409 (`lossReasonState`).
  const lostBidsMissingLossReasonCount = useMemo(() => {
    return bidBoardBuckets.lost.filter((b) => {
      const s = lossReasonState(b as { loss_category?: string | null; loss_reason?: string | null }, gcPacketsByBid[b.id])
      return !s.categorized && !s.hasNote
    }).length
  }, [bidBoardBuckets.lost, gcPacketsByBid])

  const bidBoardWeeklySentSummaries = useMemo(
    () => buildBidBoardWeeklySentSummaries(filteredBidsForBidBoard),
    [filteredBidsForBidBoard]
  )

  function toggleBidBoardSection(key: 'unsent' | 'pending' | 'won' | 'startedOrComplete' | 'lost') {
    onSectionOpenChange((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  function jumpToBidBoardSection(key: SubmissionSectionKey | 'health' | 'map') {
    if (key === 'map') {
      // v2.3162: the Map pill also un-hides a collapsed map card.
      setMapRevealSignal((n) => n + 1)
    } else if (key !== 'health') {
      onSectionOpenChange((prev) => (prev[key] ? prev : { ...prev, [key]: true }))
    }
    const targetId = key === 'health' ? 'bid-board-health-section' : key === 'map' ? 'bid-board-map-card' : `bid-board-section-${key}`
    requestAnimationFrame(() => {
      document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  // A deep-linked row past the render cap would have nothing to scroll to —
  // uncap its section before the highlight scroll (Bids.tsx) fires.
  useEffect(() => {
    if (!rowHighlightId) return
    setSectionShowAll((prev) => {
      let next = prev
      for (const key of BID_BOARD_CAPPED_SECTIONS) {
        if (
          !next[key] &&
          bidBoardBuckets[key].findIndex((b) => b.id === rowHighlightId) >= BID_BOARD_SECTION_ROW_CAP
        ) {
          next = { ...next, [key]: true }
        }
      }
      return next
    })
  }, [rowHighlightId, bidBoardBuckets])

  useEffect(() => {
    if (!expandedBidBoardBidId) return
    const id = requestAnimationFrame(() => {
      document.getElementById(`bid-board-notes-${expandedBidBoardBidId}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    })
    return () => cancelAnimationFrame(id)
  }, [expandedBidBoardBidId])

  useEffect(() => {
    if (!expandedBidBoardBidId) return
    const onKey = (e: KeyboardEvent) => {
      // Escape belongs to the window on top while one is open (the Development window, a bid's): the row under it stays as it was.
      if (e.key === 'Escape' && modalStackDepth() === 0) setExpandedBidBoardBidId(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [expandedBidBoardBidId])

  useEffect(() => {
    if (expandedBidBoardBidId) setBidBoardNotesTab('all')
  }, [expandedBidBoardBidId])

  useEffect(() => {
    if (!authUser?.id || bids.length === 0) {
      bidBoardUnreadFetchSeqRef.current += 1
      setBidBoardNotesUnreadByBidId({})
      return
    }
    const seq = ++bidBoardUnreadFetchSeqRef.current
    let cancelled = false
    const payload = bids.map((b) => ({ id: b.id, customer_id: b.customer_id ?? null }))
    void fetchBidBoardNotesUnreadCounts(authUser.id, payload)
      .then((map) => {
        if (!cancelled && seq === bidBoardUnreadFetchSeqRef.current) setBidBoardNotesUnreadByBidId(map)
      })
      .catch(() => {
        if (!cancelled && seq === bidBoardUnreadFetchSeqRef.current) setBidBoardNotesUnreadByBidId({})
      })
    return () => {
      cancelled = true
    }
  }, [bids, authUser?.id])

  useEffect(() => {
    if (!expandedBidBoardBidId || !authUser?.id) return
    const bidId = expandedBidBoardBidId
    let cancelled = false
    void (async () => {
      try {
        await upsertBidNotesReadWatermark(authUser.id, bidId)
      } catch {
        return
      }
      if (cancelled) return
      setBidBoardNotesUnreadByBidId((prev) => ({ ...prev, [bidId]: 0 }))
      const payload = bidsForBoardUnreadRef.current.map((b) => ({ id: b.id, customer_id: b.customer_id ?? null }))
      const seq = ++bidBoardUnreadFetchSeqRef.current
      try {
        const map = await fetchBidBoardNotesUnreadCounts(authUser.id, payload)
        if (!cancelled && seq === bidBoardUnreadFetchSeqRef.current) setBidBoardNotesUnreadByBidId(map)
      } catch {
        if (!cancelled && seq === bidBoardUnreadFetchSeqRef.current) {
          setBidBoardNotesUnreadByBidId((prev) => ({ ...prev, [bidId]: 0 }))
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [expandedBidBoardBidId, authUser?.id])

  const plumbing = useContext(PlumbingHistoryContext)
  const insights = useMemo(() => consolidated && plumbing && permitComparisons ?
    insightRows(bids,permitComparisons,plumbing.labels?.rows??undefined,plumbing.history,plumbing.references?.rows??undefined) : [],
    [consolidated,bids,permitComparisons,plumbing])
  function comparisonFor(bid: BidWithBuilder) {
    return boardPermit(permitComparisons?.get(bid.id), plumbing?.history?.profiles.get(bid.id), boardValueFor(bid))
  }
  function renderPermitShare(bid: BidWithBuilder) {
    const comparison = comparisonFor(bid)
    return comparison && <BoardPermitShare key={bid.id} id={bid.id}
      name={bid.project_name || 'Plumbing bid'} comparison={comparison} />
  }
  // Working bids still need their review controls when the value column appears.
  const showWorkingAmount = !team && !narrowViewport && bidBoardBuckets.unsent.some(bid => comparisonFor(bid) != null)

  function bidBoardTableHead(hideBidColumn: boolean) {
    const th: React.CSSProperties = {
      padding: '0.0625rem 0.3rem',
      textAlign: 'center',
      borderBottom: '1px solid var(--border)',
      fontSize: '0.6875rem',
      lineHeight: 1.25,
    }
    return (
      <thead style={{ background: 'var(--bg-subtle)' }}>
        <tr>
          <th style={{ ...th, whiteSpace: 'nowrap', textAlign: 'right', paddingRight: '0.4rem' }} title="Bid number — Counts on the left, Edit on the right" aria-label="Bid number with Counts and Edit actions">
            Bid #
          </th>
          <th style={{ ...th, textAlign: 'left', paddingLeft: '0.4rem' }} title="Project name and GC or builder" aria-label="Project name and GC or builder">Project Name<br />GC/Builder</th>
          {!hideBidColumn ? <th style={th}>Bid</th> : null}
          <th style={th}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
              <span>Due<br />Date</span>
              <button
                type="button"
                onClick={() => setDueLegendOpen(true)}
                title="What do the due-date colors mean?"
                aria-label="What do the due-date colors mean?"
                style={{
                  padding: '0.15rem',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  flexDirection: 'column',
                  gap: 2,
                }}
              >
                {(['overdue', 'soon', 'normal'] as const).map((k) => (
                  <span
                    key={k}
                    aria-hidden
                    style={{
                      width: 14,
                      height: 5,
                      borderRadius: 2,
                      background: BID_BOARD_DUE_CHIP_COLORS[k].background,
                      border: `1px solid ${BID_BOARD_DUE_CHIP_COLORS[k].border}`,
                    }}
                  />
                ))}
              </button>
            </span>
          </th>
          <th style={th} title="Estimator, with the account manager underneath when it's someone else" aria-label="Estimator and account manager">Estimator<br />Account Man</th>
          <th style={th}>Last<br />Contact</th>
          <th style={th} title="Project folder, job plans, Count Tool, and bid submission links" aria-label="Artifact links">Links</th>
        </tr>
      </thead>
    )
  }

  function toggleBidBoardRowExpanded(bidId: string) {
    setExpandedBidBoardBidId((cur) => (cur === bidId ? null : bidId))
  }

  /** Row/card click-to-expand; ignores clicks on interactive descendants. */
  function handleBidBoardRowClick(e: React.MouseEvent, bidId: string) {
    if ((e.target as HTMLElement).closest('a, button, input, textarea, select, label')) return
    toggleBidBoardRowExpanded(bidId)
  }

  /** The robot mark in the number cluster: a decided bid's reference grade and nothing else (punch list #468,
      step 3). A live bid says its robot in words on the status line. */
  function renderRobotIcon(bid: BidWithBuilder, actionStyle: React.CSSProperties) {
    if (!robotReadiness) return null
    const state = robotRowState(robotReadiness.inputFor(bid))
    if (state.kind !== 'grade') return null
    return (
      <button type="button" onClick={() => robotReadiness.onOpenGrade(bid)} title={state.title} aria-label={state.title} style={{ ...actionStyle, position: 'relative' }}>
        <RobotGlyph state={state} size={17} />
      </button>
    )
  }

  /** The robot's status line: has a robot picked it up, and where is it (`BidRobotLine`). */
  // Only required, unresolved prerequisites belong in the action queue.
  function robotBlock(bid: BidWithBuilder) {
    if (!robotReadiness || bid.outcome || bid.bid_date_sent) return null
    const row = astra?.row?.(bid.id)
    if (row && row.state !== 'ready') return null
    const input = robotReadiness.inputFor(bid)
    const state = robotRowState(input)
    if (state.kind !== 'needs') return null
    const gap = state.gaps.find(g => g.required)
    if (!gap) return null
    const mine = row ? row.mine : !!authUser?.id && bid.estimator_id === authUser.id
    const owner = Array.isArray(bid.estimator) ? bid.estimator[0] : bid.estimator
    const reason = gap.key === 'plans' ? 'No plans are linked to this bid.'
      : gap.key === 'plans-unreadable' ? (gap.copyIntake ? 'The robot can’t access the plans.' : 'The robot can’t read the plan file.')
      : gap.key === 'service-type' ? 'This bid has no trade.' : gap.label
    const action = gap.key === 'plans' ? 'Link plans' : gap.key === 'plans-unreadable' ? (gap.copyIntake?'Fix access':'Check PDF') : 'Set trade'
    return {reason, action, mine, owner:owner?.name || (bid.estimator_id ? 'Assigned estimator' : 'No estimator assigned')}
  }

  function gapAction(bid: BidWithBuilder, action:string){
    if(action==='Link plans') onEditBid(bid,{focus:'plansLink'})
    else if(action==='Set trade') onEditBid(bid)
    else robotReadiness?.onOpenNeeds(bid)
  }
  function renderRobotLine(bid: BidWithBuilder, separateBar = false) {
    if (!robotReadiness) return null
    if (authUser?.id && authUser.id !== bid.estimator_id && questionForBid(astra?.fleet, bid)) {
      return <button type="button" className="pipe-open" onClick={() => onOpenBidTab(bid, 'robot')}>View question</button>
    }
    const block = robotBlock(bid)
    if (block) return (
      <div className={'robot-issue'+(block.mine?'':' other')}>
        <strong><Bot size={16} aria-hidden="true"/> Robot can’t start</strong>
        <div>{block.reason}</div>
        {block.mine ? <button type="button" onClick={()=>gapAction(bid,block.action)}>{block.action} <ArrowRight size={14} aria-hidden="true"/></button> : <div>Next step · {block.owner}</div>}
      </div>
    )
    const row = astra?.row?.(bid.id)
    if(row?.state==='ready' && row.mine) return (
      <div className="robot-issue clear">
        <strong><CircleCheck size={15} aria-hidden="true"/> Ready for a count</strong>
        <button type="button" onClick={()=>astra?.open(bid.id)}>Request count <ArrowRight size={14} aria-hidden="true"/></button>
      </div>
    )
    const message = entryFor(bid)
    if (message) return <>
      <RunLink item={message} summary={row ? robotLineOf?.(bid) : null} separateBar={separateBar} open={()=>setPipelineId(bid.id)}/>
      {message.row && ['review','waiting','stale','held','reassigned'].includes(message.row.state) && message.row.mine &&
        <button type="button" className="pipe-open" onClick={() => {
          if (row && !row.hidden && (row.state === 'waiting' || row.state === 'review')) onOpenBidTab(bid, 'robot')
          else astra?.open(bid.id)
        }}>{message.row.hidden ? 'Check visibility' : message.row.state==='waiting'?'Answer question':message.row.state==='review'?'Review draft':'Check request'}</button>}
      {!message.row && robotLineOf?.(bid)?.press && <BidRobotLine inlineBackIn={!separateBar && !narrowViewport} separateBar={separateBar} bid={bid} doors={robotReadiness} onOpenCounts={(b)=>onOpenBidTab(b,'counts')} thumb={narrowViewport}/>}
    </>
    if(!row && bid.estimator_id===authUser?.id && robotLineOf?.(bid)?.group==='none' &&
      robotRowState(robotReadiness.inputFor(bid)).kind==='queued' && bid.robot_way==='blind' && robotReadiness.offersManual?.(bid) &&
      robotReadiness.inputFor(bid).serviceTypeName?.toLowerCase()==='plumbing')
      return <button type="button" className="pipe-open" onClick={()=>robotReadiness.onOpenStatus(bid)}>Blind · Choose “Show me Astra’s suggestions” to request a count</button>
    return <BidRobotLine inlineBackIn={!separateBar && !narrowViewport} separateBar={separateBar} bid={bid} doors={robotReadiness} onOpenCounts={(b) => onOpenBidTab(b, 'counts')} thumb={narrowViewport} />
  }

  /** Counts button · bid number (+ unread-notes badge) · Edit gear. */
  function renderEstimateJumps(bid: BidWithBuilder, actionStyle?: React.CSSProperties) {
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.15rem' }}>
        {BID_BOARD_JUMP_TABS.filter((j) => canSeePricingTabs || (j.tab !== 'pricing' && j.tab !== 'cover-letter')).map((j) => (
          <button
            key={j.tab}
            type="button"
            data-click-bid={bid.id} data-bid-action={`Board/open-${j.tab}`} onClick={() => onOpenBidTab(bid, j.tab)}
            title={j.label}
            aria-label={`${j.label} — ${bid.project_name ?? 'bid'}`}
            style={actionStyle}
            onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--text-blue-500)' }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)' }}
          >
            <BidBoardIcon d={BID_BOARD_ICON_PATHS[j.icon]} size={18} />
          </button>
        ))}
      </span>
    )
  }

  function renderBidBoardBidNumberCluster(bid: BidWithBuilder, stacked = false) {
    const robotParts = stacked ? robotLineOf?.(bid)?.bar : null
    const notesUnreadRaw = bidBoardNotesUnreadByBidId[bid.id] ?? 0
    const badgeText = notesUnreadRaw > 9 ? '9+' : notesUnreadRaw > 0 ? String(notesUnreadRaw) : null
    const actionStyle: React.CSSProperties = {
      padding: 0,
      width: '1.75rem',
      height: '1.75rem',
      background: 'none',
      border: 'none',
      cursor: 'pointer',
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: 'var(--text-muted)',
      borderRadius: 6,
    }
    const num = (bid as { bid_number?: string | null }).bid_number?.trim()
    const pref = resolveBidLedgerPrefix((bid as Bid).service_type_id, ledgerPrefixMap)
    const label = num ? formatBidLedgerNumberLabel(pref, num) : null
    let numberNode: React.ReactNode = '-'
    if (num) {
      // A lone "5" reads as a count; a lowercase "b" marks it as a bid number
      // without the full trade prefix (the trade is already chosen above the
      // board). The prefixed label still carries the tooltip/aria text.
      const marked = (
        <>
          <span style={{ fontSize: '0.75em', fontWeight: 600 }}>b</span>
          {num}
        </>
      )
      numberNode = !bidPreview ? (
        <span title={label ?? undefined}>{marked}</span>
      ) : (
        <button
          type="button"
          data-click-bid={bid.id} data-bid-action="Board/preview-bid" onClick={() => bidPreview.openBidPreviewFromBid(bid)}
          title={`Preview bid ${label}`}
          aria-label={`Preview bid ${label}`}
          style={{
            background: 'none',
            border: 'none',
            padding: 0,
            color: 'var(--text-blue-500)',
            cursor: 'pointer',
            textDecoration: 'underline',
            font: 'inherit',
          }}
        >
          {marked}
        </button>
      )
    }
    if (consolidated) return (
      <div className="bc-number">
        <div>{numberNode}{badgeText && <sup title="Unread notes">{badgeText}</sup>}</div>
        <BidFlowStrip variant="hairline" flow={deriveBidFlow(bid, bidFlowFactsFor(bid))} bidLabel={label ?? undefined} />
        {robotReadiness && (
          <button type="button" className="bt-robot-status" aria-haspopup="dialog"
            title={robotParts ? 'Open robot progress' : 'No visible robot stages · Open robot status'}
            aria-label={`Robot progress for ${bid.project_name || label || 'bid'}`}
            onClick={() => robotReadiness.onOpenStatus(bid)}>
            {robotParts ? <RobotLineBar parts={robotParts} underEstimate /> :
              <span className="bc-idle" aria-label="No visible robot stages" role="img"><i/><i/><i/><i/><i/></span>}
          </button>
        )}
      </div>
    )
    return (
      <span className={stacked ? 'bt-shortcuts' : undefined} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.15rem', whiteSpace: 'nowrap' }}>
        {badgeText != null ? (
          <span
            title={`${notesUnreadRaw} unread note${notesUnreadRaw === 1 ? '' : 's'}`}
            aria-label={`${notesUnreadRaw} unread note${notesUnreadRaw === 1 ? '' : 's'}`}
            style={{
              minWidth: '0.9375rem',
              height: '0.9375rem',
              padding: notesUnreadRaw > 9 ? '0 3px' : 0,
              borderRadius: 999,
              background: '#ef4444',
              color: '#fff',
              fontSize: '0.5625rem',
              fontWeight: 700,
              lineHeight: '0.9375rem',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxSizing: 'content-box',
              marginRight: '0.1rem',
            }}
          >
            {badgeText}
          </span>
        ) : null}
        {/* v2.3200: the jump icons keep their doors; the flow hairline runs under them (docs: see-where-a-bid-is-in-the-flow). */}
        <span className={stacked ? 'bt-jumps' : undefined} style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'stretch' }}>
          {renderEstimateJumps(bid, actionStyle)}
          <BidFlowStrip variant="hairline" flow={deriveBidFlow(bid, bidFlowFactsFor(bid))} bidLabel={label ?? undefined} />
          {robotParts && robotReadiness && (
            <button
              type="button"
              className="bt-robot-status"
              aria-haspopup="dialog"
              aria-label={`Robot progress for ${bid.project_name || label || 'bid'}`}
              title="Open robot progress"
              onClick={() => robotReadiness.onOpenStatus(bid)}
            >
              <RobotLineBar parts={robotParts} underEstimate />
            </button>
          )}
        </span>
        {robotReadiness ? renderRobotIcon(bid, actionStyle) : null}
        {numberNode}
        <button
          type="button"
          data-click-bid={bid.id} data-bid-action="Board/edit-bid" onClick={() => onEditBid(bid)}
          title="Edit bid"
          aria-label={bidEditPressName(bid)}
          style={actionStyle}
          onMouseEnter={(e) => { e.currentTarget.style.color = '#3b82f6' }}
          onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)' }}
        >
          <BidBoardIcon d={BID_BOARD_ICON_PATHS.gear} />
        </button>
      </span>
    )
  }

  /**
   * The artifact links, each in its own place (punch list #306). The photos icon comes first and is always there:
   * grey until the bid has photos, blue with their count after; it opens the bid's Files window on the photos. Then
   * one fixed slot a link kind (`boardLinkSlots`: folder, plans, CountTooling, submission), so an icon sits in the same
   * spot on every row. A link the bid has is blue and goes straight out; one it does not have is grey and opens the
   * Files window on its row (PR 5). A second CountTooling project follows the slots. A won bid's chips sit on their
   * own line above the icons. '—' only where the page draws no photos icon and the bid has nothing.
   */
  function renderBidBoardLinksCluster(bid: BidWithBuilder, touch = false, planPreview?: React.ReactNode) {
    const fileGrid = consolidated || !!planPreview
    const links: Array<{ kind: BoardLinkKind; href: string; title: string; d: string; /** v2.6169: the plans icon with two or more sets opens the picker instead of a link; `count` rides on the icon. */ pick?: () => void; count?: string | null }> = []
    if (bid.drive_link) links.push({ kind: 'folder', href: bid.drive_link, title: 'Project folder', d: BID_BOARD_ICON_PATHS.folder })
    // v2.6169: the bid's plan sets — one set is the link it always was (its title names the set); two or more open the picker.
    const planSets = planSetsForBid(planSetsByBid?.get(bid.id) ?? [], bid)
    const planPress = planSetsPress(planSets)
    if (planPress === 'open') links.push({ kind: 'plans', href: planSets[0]!.link, title: planSetsIconTitle(planSets), d: BID_BOARD_ICON_PATHS.plans })
    else if (planPress === 'pick') links.push({ kind: 'plans', href: `plans:${bid.id}`, title: planSetsIconTitle(planSets), d: BID_BOARD_ICON_PATHS.plans, pick: () => setPlanSetsModalBid(bid), count: planSetsIconCount(planSets) })
    if (bid.count_tooling_plans_link) links.push({ kind: 'count', href: bid.count_tooling_plans_link, title: 'CountTooling plans', d: BID_BOARD_ICON_PATHS.countTool })
    // v2.5520: a second counter's project rides beside the bid's own link, named by its project.
    for (const src of countSourcesByBid?.get(bid.id) ?? []) {
      if (src.link === bid.count_tooling_plans_link || links.some((l) => l.href === src.link)) continue
      links.push({ kind: 'count', href: src.link, title: `CountTooling plans · ${src.project_name ?? 'another project'}`, d: BID_BOARD_ICON_PATHS.countTool })
    }
    if (bid.bid_submission_link) links.push({ kind: 'submission', href: bid.bid_submission_link, title: 'Bid submission', d: BID_BOARD_ICON_PATHS.bidSend })
    const job = jobsByBidId?.get(bid.id) ?? null
    const budgetChip = isWonOutcome(bid.outcome) ? (budgetChips?.get(bid.id) ?? null) : null
    if (links.length === 0 && !job && !budgetChip && !drawPhotosIcon) return planPreview ?? <span style={{ color: 'var(--text-muted)' }}>—</span>
    const photos = drawPhotosIcon ? photosSlot(photoCountsByBid == null ? null : (photoCountsByBid.get(bid.id) ?? 0)) : null
    const chipBase: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: '0.25rem', padding: '0.1rem 0.45rem', borderRadius: 9999, fontSize: '0.7rem', fontWeight: 700, whiteSpace: 'nowrap', lineHeight: 1.3, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-700)' }
    const { slots, extra } = boardLinkSlots(links)
    const slotBox = boardSlotBoxStyle(touch)
    /** An icon wearing its pair's letter at its corner, in the icon's own colour: B the bid's, J the job's. */
    const lettered = (letter: string, icon: React.ReactNode) =>
      drawJobPair ? (
        <span style={{ position: 'relative', display: 'inline-flex' }}>
          {icon}
          <span aria-hidden data-pair-letter={letter} style={{ position: 'absolute', left: -5, top: -5, fontSize: '0.56rem', fontWeight: 800, lineHeight: 1 }}>
            {letter}
          </span>
        </span>
      ) : (
        icon
      )
    const door = drawJobPair ? (jobDoorsByBid?.get(bid.id) ?? null) : null
    const jobCamera = door ? jobCameraSlot(door) : null
    const jobFolder = door ? jobFolderSlot(door) : null
    const drawLink = (l: (typeof links)[number]) =>
          l.pick ? (
            <button
              key={`${l.title}:${l.href}`}
              type="button"
              title={l.title}
              aria-label={l.title}
              data-testid="bid-board-plan-sets-press"
              onClick={(e) => { e.stopPropagation(); l.pick?.() }}
              style={{ color: 'var(--text-blue-500)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.1rem', background: 'none', border: 'none', padding: 0, cursor: 'pointer', font: 'inherit' }}
            >
              <BidBoardIcon d={l.d} />
              {l.count ? <span style={{ fontSize: '0.66rem', fontWeight: 700, lineHeight: 1, color: 'var(--text-blue-700)' }}>{l.count}</span> : null}
            </button>
          ) : (
          <a
            key={`${l.title}:${l.href}`}
            href={l.href}
            target="_blank"
            rel="noopener noreferrer"
            title={l.title}
            aria-label={l.title}
            onClick={(e) => { e.preventDefault(); openInExternalBrowser(l.href) }}
            style={{ color: 'var(--text-blue-500)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
          >
            {l.kind === 'folder' ? lettered(BID_PAIR_LETTER, <BidBoardIcon d={l.d} />) : <BidBoardIcon d={l.d} />}
          </a>
          )
    const hasChips = Boolean(budgetChip || job)
    return (
      <span style={boardLinksClusterStyle(touch)}>
        {hasChips ? (
          <span style={{ display: 'inline-flex', gap: '0.45rem', alignItems: 'center', justifyContent: touch ? 'flex-start' : 'center', flexWrap: 'wrap' }}>
        {budgetChip && !job && budgetChip.valueMatch ? (
          <span style={{ ...chipBase, borderColor: '#f59e0b', color: 'var(--text-amber-700)' }} title={`Job ${bidBoardJobLinkLabel(budgetChip.valueMatch.hcpNumber)} carries this bid's value to the dollar but is not linked to it. Link stamps the job with the bid and snapshots the estimate as its budget.`} data-testid="bid-board-value-match">
            {bidBoardJobLinkLabel(budgetChip.valueMatch.hcpNumber)} matches by value
            {onLinkJobToBid ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  void onLinkJobToBid({ jobId: budgetChip.valueMatch!.jobId, bidId: bid.id, jobLabel: bidBoardJobLinkLabel(budgetChip.valueMatch!.hcpNumber), bidLabel: bidDisplayName(bid) })
                }}
                style={{ background: 'none', border: 'none', padding: 0, color: 'var(--text-blue-700)', cursor: 'pointer', font: 'inherit', fontWeight: 700 }}
              >
                Link
              </button>
            ) : null}
          </span>
        ) : null}
        {budgetChip ? (
          budgetChip.estimate.kind === 'none' ? (
            <Link to={`/bids?bidId=${encodeURIComponent(bid.id)}&tab=labor`} onClick={(e) => e.stopPropagation()} style={{ ...chipBase, borderColor: 'var(--border-red)', color: 'var(--text-red-700)', textDecoration: 'none' }} title="This won bid has no cost estimate — a job made from it burns against an assumed margin. Cost it on the Labor tab." data-testid="bid-board-estimate-chip">
              no cost estimate · Cost it →
            </Link>
          ) : (
            <span style={{ ...chipBase, borderColor: budgetChip.estimate.kind === 'costed' ? 'var(--border-green)' : '#f59e0b', color: budgetChip.estimate.kind === 'costed' ? 'var(--text-green-700)' : 'var(--text-amber-700)' }} title={budgetChip.estimate.kind === 'costed' ? "The Cost Estimate tab has hours and a labor rate — a linked job's budget reads from it" : 'Hours without a labor rate — set the rate on the Labor tab so the budget carries dollars'} data-testid="bid-board-estimate-chip">
              {BID_ESTIMATE_STATUS_WORDS[budgetChip.estimate.kind](budgetChip.estimate.hours)}
            </span>
          )
        ) : null}
        {job ? (
          <Link
            to={`/jobs?edit=${job.jobId}`}
            title={`Open job ${bidBoardJobLinkLabel(job.hcpNumber)} — made from this bid's signed proposal`}
            aria-label={`Open job ${bidBoardJobLinkLabel(job.hcpNumber)}`}
            onClick={(e) => e.stopPropagation()}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.25rem',
              padding: '0.1rem 0.45rem 0.1rem 0.35rem',
              borderRadius: 9999,
              border: '1px solid var(--border-green)',
              background: 'var(--bg-green-tint)',
              color: 'var(--text-green-700)',
              fontSize: '0.72rem',
              fontWeight: 700,
              fontVariantNumeric: 'tabular-nums',
              letterSpacing: '0.01em',
              textDecoration: 'none',
              whiteSpace: 'nowrap',
              lineHeight: 1.3,
            }}
          >
            <BidBoardIcon d={BID_BOARD_ICON_PATHS.job} size={13} />
            {bidBoardJobLinkLabel(job.hcpNumber)}
          </Link>
        ) : null}
          </span>
        ) : null}
        <span data-bid-board-link-slots="" className={fileGrid ? 'bt-file-grid' : undefined} style={fileGrid ? undefined : boardSlotRowStyle(boardLinkSlotCount(Boolean(photos)) + (drawJobPair ? JOB_PAIR_SLOTS : 0), touch)}>
          {photos ? (
            <span style={slotBox}>
          <button
            type="button"
            title={photos.title}
            aria-label={`Photos: ${photos.title}`}
            data-testid="bid-board-photos-press"
            data-photos-state={photos.state}
            onClick={(e) => { e.stopPropagation(); setFilesWindow({ bid, startOn: 'photos' }) }}
            style={{ color: photos.state === 'blue' ? 'var(--text-blue-500)' : 'var(--text-faint)', opacity: photos.state === 'blue' ? 1 : 0.6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.1rem', background: 'none', border: 'none', padding: 0, cursor: 'pointer', font: 'inherit', width: '100%', minHeight: touch ? 40 : 24 }}
          >
            {lettered(BID_PAIR_LETTER, <CameraGlyph size={touch ? 24 : 20} />)}
            {photos.count ? <span style={{ fontSize: '0.66rem', fontWeight: 700, lineHeight: 1, color: 'var(--text-blue-700)' }}>{photos.count}</span> : null}
          </button>
            </span>
          ) : null}
          {slots.map((l, at) => {
            const kind = BOARD_LINK_ORDER[at]!
            return (
              <Fragment key={at}>
              <span style={slotBox}>
                {l ? (
                  drawLink(l)
                ) : drawPhotosIcon ? (
                  <button
                    type="button"
                    title={BOARD_LINK_MISSING_TITLE[kind]}
                    aria-label={BOARD_LINK_MISSING_TITLE[kind]}
                    data-testid="bid-board-missing-link"
                    data-link-kind={kind}
                    onClick={(e) => { e.stopPropagation(); setFilesWindow({ bid, startOn: kind }) }}
                    style={{ color: 'var(--text-faint)', opacity: 0.6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'none', border: 'none', padding: 0, cursor: 'pointer', font: 'inherit', width: '100%', minHeight: touch ? 40 : 24 }}
                  >
                    {kind === 'folder' ? lettered(BID_PAIR_LETTER, <BidBoardIcon d={BID_LINK_ICON_PATHS[kind]} size={touch ? 24 : 20} />) : <BidBoardIcon d={BID_LINK_ICON_PATHS[kind]} size={touch ? 24 : 20} />}
                  </button>
                ) : null}
              </span>
              {/* Classic reserves both job slots. Team board keeps the bid links together and shows a job pair only when linked. */}
              {kind === 'folder' && planPreview}
              {kind === 'folder' && drawJobPair && (!fileGrid || door) ? (
                <>
                  <span style={slotBox} data-job-pair-slot="camera">
                    {door && jobCamera ? (
                      <button
                        type="button"
                        title={jobCamera.title}
                        aria-label={jobCamera.title}
                        data-testid="bid-board-job-photos-press"
                        data-photos-state={jobCamera.state}
                        onClick={(e) => { e.stopPropagation(); setJobPhotosDoor(door) }}
                        style={{ color: jobCamera.state === 'blue' ? 'var(--text-blue-500)' : 'var(--text-faint)', opacity: jobCamera.state === 'blue' ? 1 : 0.6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.1rem', background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit', width: '100%', minHeight: touch ? 40 : 24 }}
                      >
                        {lettered(JOB_PAIR_LETTER, <CameraGlyph size={touch ? 24 : 20} />)}
                        {jobCamera.count ? <span style={{ fontSize: '0.66rem', fontWeight: 700, lineHeight: 1, color: 'var(--text-blue-700)' }}>{jobCamera.count}</span> : null}
                      </button>
                    ) : null}
                  </span>
                  <span style={slotBox} data-job-pair-slot="folder">
                    {jobFolder?.href ? (
                      <a
                        href={jobFolder.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={jobFolder.title}
                        aria-label={jobFolder.title}
                        data-testid="bid-board-job-folder-link"
                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); openInExternalBrowser(jobFolder.href as string) }}
                        style={{ color: 'var(--text-blue-500)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                      >
                        {lettered(JOB_PAIR_LETTER, <BidBoardIcon d={BID_LINK_ICON_PATHS.folder} size={touch ? 24 : 20} />)}
                      </a>
                    ) : jobFolder ? (
                      <span title={jobFolder.title} role="img" aria-label={jobFolder.title} data-testid="bid-board-job-folder-none" style={{ color: 'var(--text-faint)', opacity: 0.6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                        {lettered(JOB_PAIR_LETTER, <BidBoardIcon d={BID_LINK_ICON_PATHS.folder} size={touch ? 24 : 20} />)}
                      </span>
                    ) : null}
                  </span>
                </>
              ) : null}
              </Fragment>
            )
          })}
          {extra.map((l) => (
            <span key={`${l.title}:${l.href}`} style={slotBox}>
              {drawLink(l)}
            </span>
          ))}
        </span>
      </span>
    )
  }

  /** Weekday+date on top, signed day count below — (+4) days after, (-2) until.
      Sent bids render quiet (gray chip); decided bids also drop the day count. */
  /** "sent 1/2" pill on multi-GC bids (v2.2411): the per-GC roll-up at a glance —
      amber while a GC's letter is still out, green ✓ once every packet went. */
  function renderGcSentBadge(bidId: string) {
    const s = perGcSentSummary(gcPacketsByBid[bidId])
    if (!s) return null
    const remaining = s.total - s.sent
    return (
      <span
        title={s.complete ? "Every GC's letter is out" : `${remaining} of ${s.total} GC letter${s.total === 1 ? '' : 's'} not sent yet`}
        style={{
          fontSize: '0.6875rem',
          fontWeight: 700,
          padding: '0.05rem 0.4rem',
          borderRadius: 999,
          whiteSpace: 'nowrap',
          fontVariantNumeric: 'tabular-nums',
          background: s.complete ? 'var(--bg-green-tint)' : 'var(--bg-amber-tint)',
          color: s.complete ? 'var(--text-green-700)' : 'var(--text-amber-700)',
        }}
      >
        sent {s.sent}/{s.total}{s.complete ? ' ✓' : ''}
      </span>
    )
  }

  function renderBidBoardDueChip(bid: BidWithBuilder, inline = false) {
    const parts = bidBoardDueCellParts(bid.bid_due_date, new Date(), bid.outcome, bid.bid_date_sent)
    if (!parts) {
      // J10-F4: an unsent bid with no due date used to render a silent dash and could never turn red.
      const noDue = bidBoardNoDueDateParts(bid)
      if (!noDue) return <span style={{ color: 'var(--text-muted)' }}>—</span>
      const c = BID_BOARD_DUE_CHIP_COLORS[noDue.urgency]
      return (
        <span
          title={
            noDue.urgency === 'overdue'
              ? `No due date and on the board ${noDue.ageDays} days — give it a due date or archive it (red after ${UNSENT_NO_DUE_DATE_RED_AFTER_DAYS} days)`
              : `No due date — turns red after ${UNSENT_NO_DUE_DATE_RED_AFTER_DAYS} days on the board`
          }
          style={{
            display: 'inline-flex',
            flexDirection: inline ? 'row' : 'column',
            alignItems: 'center',
            gap: inline ? '0.3rem' : 0,
            padding: '0.15rem 0.55rem',
            borderRadius: inline ? 999 : 10,
            fontSize: '0.6875rem',
            fontWeight: 700,
            whiteSpace: 'nowrap',
            lineHeight: 1.2,
            fontVariantNumeric: 'tabular-nums',
            background: c.background,
            color: c.color,
            border: `1px dashed ${c.border}`,
          }}
        >
          <span>{noDue.label}</span>
          {noDue.deltaLabel ? <span style={{ fontSize: '0.625rem', fontWeight: 600, opacity: 0.85 }}>{noDue.deltaLabel}</span> : null}
        </span>
      )
    }
    const colors = BID_BOARD_DUE_CHIP_COLORS[parts.urgency]
    // J10-F2: Pending sorts by sent date — print it under the due chip so the sort key is visible
    // on every row (multi-GC rows also carry per-GC sent dates in their pills).
    const sentLabel = !parts.decided && bid.bid_date_sent ? bidBoardSentLabel(bid.bid_date_sent) : null
    const chip = (
      <span
        style={{
          display: 'inline-flex',
          flexDirection: inline ? 'row' : 'column',
          alignItems: 'center',
          gap: inline ? '0.3rem' : 0,
          padding: '0.15rem 0.55rem',
          borderRadius: inline ? 999 : 10,
          fontSize: '0.6875rem',
          fontWeight: 700,
          whiteSpace: 'nowrap',
          lineHeight: 1.2,
          fontVariantNumeric: 'tabular-nums',
          background: colors.background,
          color: colors.color,
          border: `1px solid ${colors.border}`,
        }}
      >
        <span>{parts.dateLabel}</span>
        {!parts.decided ? (
          <span style={{ fontSize: '0.625rem', fontWeight: 600, opacity: 0.85 }}>{parts.deltaLabel}</span>
        ) : null}
      </span>
    )
    if (!sentLabel) return chip
    return (
      <span style={{ display: 'inline-flex', flexDirection: inline ? 'row' : 'column', alignItems: 'center', gap: inline ? '0.35rem' : '0.1rem' }}>
        {chip}
        <span style={{ fontSize: '0.625rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{sentLabel}</span>
      </span>
    )
  }

  /** The call-again day of a sent, undecided bid (v2.4421): a chip under Last contact, or after it on a card. */
  function bidFollowupChipFor(bid: BidWithBuilder) {
    if (bid.outcome != null || !bid.bid_date_sent) return null
    const personId = bidFollowupColumns(bid).personId
    return followupChip({ bid, sentIso: bid.bid_date_sent, lastContactIso: bid.last_contact ?? null, todayYmd: todayYmdInAppTz(), nowIso: new Date().toISOString(), personName: personId ? contactPersonNameById?.[personId] ?? null : null })
  }
  const followupChipTone: Record<'red' | 'amber' | 'blue', CSSProperties> = {
    red: { background: 'var(--bg-red-tint)', color: 'var(--text-red-800)', border: '1px solid var(--border-red)' },
    amber: { background: 'var(--bg-amber-tint)', color: 'var(--text-amber-700)', border: '1px solid var(--border-amber)' },
    blue: { background: 'var(--bg-blue-tint)', color: 'var(--text-blue-700)', border: '1px solid var(--border-blue)' },
  }
  function renderBidFollowupChip(bid: BidWithBuilder, size: 'short' | 'full') {
    const chip = bidFollowupChipFor(bid)
    if (!chip) return null
    return (
      <span
        data-testid="bid-followup-chip"
        title={chip.title}
        style={{ display: 'inline-block', fontSize: size === 'short' ? '0.625rem' : '0.7rem', fontWeight: 600, lineHeight: 1.3, padding: size === 'short' ? '0 0.3rem' : '0.05rem 0.5rem', borderRadius: 999, whiteSpace: 'nowrap', ...followupChipTone[chip.tone] }}
      >
        {'☎'} {size === 'short' ? chip.short : chip.label}
      </span>
    )
  }

  function renderBidBoardLastContact(bid: BidWithBuilder, parts: BidBoardDateCellParts | null) {
    if (!onLastContactClick) {
      return parts ? (
        <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1.2 }}>
          <span>{parts.dateLabel}</span>
          <span style={{ fontSize: '0.625rem', color: 'var(--text-muted)' }}>{parts.deltaLabel}</span>
        </span>
      ) : null
    }
    return (
      <button
        type="button"
        onClick={() => onLastContactClick(bid)}
        title={parts ? 'Update last contact' : 'Log a contact'}
        style={{
          background: 'none',
          border: 'none',
          color: 'var(--text-blue-500)',
          cursor: 'pointer',
          padding: 0,
          textDecoration: 'none',
          font: 'inherit',
          lineHeight: 1.2,
        }}
      >
        {parts ? (
          <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center' }}>
            <span>{parts.dateLabel}</span>
            <span style={{ fontSize: '0.625rem', color: 'var(--text-muted)' }}>{parts.deltaLabel}</span>
          </span>
        ) : (
          '+'
        )}
      </button>
    )
  }

  /** #360 PR 2: *Can't be scored* on a priced bid the Scores tab would hold; a press to Labor while the bid is still on the desk. */
  function renderScoreHoldChip(bid: BidWithBuilder) {
    const hold = scoreHolds.get(bid.id)
    const closed = closeoutChips.get(bid.id)
    if (!hold && !closed) return null
    return (
      <>
        {hold ? <BidScoreHoldChip hold={hold} onOpenDoor={bid.bid_date_sent ? null : (tab) => onOpenBidTab(bid, tab)} /> : null}
        {/* #360 PR 5: what the job made against the estimate, once it closed. */}
        <BidCloseoutChip chip={closed} />
      </>
    )
  }

  function renderBidBoardBidValue(bid: BidWithBuilder) {
    return shouldShowEmptyBidValueAlert(bid) ? (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onEditBid(bid, { focus: 'bidValue' })
        }}
        title="Bid sent without a value. Click to edit and add a bid value."
        aria-label="Bid sent without a value. Click to edit and add a bid value."
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 18,
          height: 18,
          padding: 0,
          border: 'none',
          background: '#dc2626',
          color: '#fff',
          borderRadius: 999,
          cursor: 'pointer',
          fontSize: '0.6875rem',
          fontWeight: 700,
          lineHeight: 1,
        }}
      >
        <span aria-hidden>$</span>
      </button>
    ) : (
      <>
        {formatBidValueShort(boardValueFor(bid))}
        {renderAlternateAddOnChip(bid)}
      </>
    )
  }

  /** v2.4211: the board's value is the agreed value once a won bid's customer took an alternate; the sent value otherwise. */
  function boardValueFor(bid: BidWithBuilder): number | null {
    const took = bidIsWon(bid.outcome) && (bid.accepted_alternate_tags ?? []).length > 0
    if (took && bid.agreed_value != null) return Number(bid.agreed_value)
    return bid.bid_value != null ? Number(bid.bid_value) : null
  }

  /** v2.4195: "+$3.2k alt" beside the value — the offered with-and-without alternates the letter last stamped on a send. */
  function renderAlternateAddOnChip(bid: BidWithBuilder) {
    // v2.4211: once the bid is won the chip is the answer — green with the alternate, grey without.
    const words = acceptanceWords(bid)
    const state = boardAlternateState(bid)
    if (state === 'unanswered') {
      // v2.4225: won, and an alternate still waits for the customer's answer — ask, never assume "declined".
      return (
        <span
          data-testid="bid-board-alt-unanswered"
          title={`Won ${words} Answer it on Edit Bid (the Won section) or on the Counts tab's alternate heading. Until then its rows stay in the job.`}
          style={{ marginLeft: '0.3rem', fontSize: '0.62rem', fontWeight: 700, letterSpacing: '0.03em', padding: '0 0.3rem', borderRadius: 3, border: '1px solid var(--text-amber-700)', color: 'var(--text-amber-700)', background: 'var(--bg-amber-tint)', whiteSpace: 'nowrap', verticalAlign: 'middle' }}
        >
          alt ?
        </span>
      )
    }
    if (bidIsWon(bid.outcome) && words) {
      const took = (bid.accepted_alternate_tags ?? []).length > 0
      return (
        <span title={`Won ${words}${took && bid.agreed_value != null ? ` — agreed value $${formatCurrency(Number(bid.agreed_value))}, sent as $${formatCurrency(Number(bid.bid_value ?? 0))}` : ''}`} style={{ marginLeft: '0.3rem', fontSize: '0.62rem', fontWeight: 700, letterSpacing: '0.03em', padding: '0 0.3rem', borderRadius: 3, border: `1px solid ${took ? 'var(--text-green-700)' : 'var(--border-strong)'}`, color: took ? 'var(--text-green-700)' : 'var(--text-muted)', whiteSpace: 'nowrap', verticalAlign: '1px' }}>
          {took ? 'alt taken' : 'alt declined'}
        </span>
      )
    }
    const addOn = boardAlternateAddOn(parseCoverLetterAltTexts(bid.cover_letter_alt_texts))
    if (!addOn) return null
    return (
      <span
        title={`Alternate${addOn.parts.length === 1 ? '' : 's'} priced in addition to the bid: ${addOn.parts.map((p) => `${p.key.replace(/^group:/, '')} +$${formatCurrency(p.amount)}`).join(' · ')} — the value is the base bid`}
        style={{ marginLeft: '0.3rem', fontSize: '0.62rem', fontWeight: 700, letterSpacing: '0.03em', padding: '0 0.3rem', borderRadius: 3, border: '1px solid var(--text-amber-700)', color: 'var(--text-amber-700)', whiteSpace: 'nowrap', verticalAlign: '1px' }}
      >
        +{formatCompactCurrency(addOn.total)} alt
      </span>
    )
  }

  /** Detail strip (address / due + time / bid / team) + the notes panel below it. */
  function renderBidBoardExpandedContent(bid: BidWithBuilder) {
    const due = bidBoardDueCellParts(bid.bid_due_date)
    const dueTime = formatBidDueTime(bid.bid_due_time)
    const estRaw = bid.estimator
    const estNorm = estRaw == null ? null : Array.isArray(estRaw) ? estRaw[0] ?? null : estRaw
    const labelStyle: React.CSSProperties = {
      display: 'block',
      fontSize: '0.625rem',
      fontWeight: 700,
      letterSpacing: '0.06em',
      textTransform: 'uppercase',
      color: 'var(--text-muted)',
      marginBottom: '0.1rem',
    }
    return (
      <>
        {/* v2.3200: the whole poster, one click away, above the bid's details. */}
        <BidFlowStrip
          variant="full"
          flow={deriveBidFlow(bid, bidFlowFactsFor(bid))}
          bidLabel={bid.project_name ?? undefined}
          canOpenDoor={bidFlowDoorAllowed}
          onOpenDoor={(door, step) => openBidFlowDoor(bid, door, step)}
          reviewStamp={bidFlowReview.stampFor(bid)}
        />
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '0.5rem 1.75rem',
            fontSize: '0.8125rem',
            textAlign: 'left',
            marginBottom: '0.85rem',
          }}
        >
          <div>
            <span style={labelStyle}>Project</span>
            {bid.project_name ?? <span style={{ color: 'var(--text-muted)' }}>—</span>}
          </div>
          <div>
            <span style={labelStyle}>GC/Builder</span>
            {bid.customers?.name ?? bid.bids_gc_builders?.name ?? <span style={{ color: 'var(--text-muted)' }}>—</span>}
            {bid.customer_id ? <span style={{ marginLeft: '0.4rem' }}><GcDifficultyChip standing={gcDifficulty.get(bid.customer_id)} customerId={bid.customer_id} canRate={canRateGc} onRate={canRateGc ? () => setRateSheetBid(bid) : undefined} /></span> : null}
            {scoreHolds.get(bid.id) || closeoutChips.get(bid.id) ? <span style={{ marginLeft: '0.4rem', display: 'inline-flex', gap: '0.3rem', flexWrap: 'wrap' }}>{renderScoreHoldChip(bid)}</span> : null}
          </div>
          {bidDevelopmentName(bid) ? (
            <div>
              <span style={labelStyle}>Development</span>
              <DevelopmentLinePress bid={bid} variant="field" />
            </div>
          ) : null}
          <div>
            <span style={labelStyle}>Address</span>
            {bid.address ? (
              <a
                href={bidAddressMapsUrl(bid.address)}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: 'var(--text-blue-500)', textDecoration: 'none' }}
              >
                {formatAddressWithoutZip(bid.address)}
              </a>
            ) : (
              <span style={{ color: 'var(--text-muted)' }}>—</span>
            )}
          </div>
          <div>
            <span style={labelStyle}>Due</span>
            {due ? `${due.dateLabel}${dueTime ? ` · ${dueTime}` : ''}` : <span style={{ color: 'var(--text-muted)' }}>—</span>}
          </div>
          <div>
            <span style={labelStyle}>Bid</span>
            {bid.bid_value != null && Number(bid.bid_value) > 0 ? (
              <>{formatCompactCurrency(boardValueFor(bid) ?? Number(bid.bid_value))}{renderAlternateAddOnChip(bid)}</>
            ) : (
              <span style={{ color: 'var(--text-muted)' }}>not set yet</span>
            )}
          </div>
          <div>
            <span style={labelStyle}>Estimator</span>
            {estNorm ? estNorm.name || estNorm.email : <span style={{ color: 'var(--text-muted)' }}>—</span>}
          </div>
          <div>
            <span style={labelStyle}>Distance</span>
            {bid.distance_from_office != null && bid.distance_from_office !== '' ? (
              `${Number.isNaN(Number(bid.distance_from_office)) ? bid.distance_from_office : Math.round(Number(bid.distance_from_office))} mi`
            ) : (
              <span style={{ color: 'var(--text-muted)' }}>—</span>
            )}
          </div>
        </div>
        <BidBoardNotesPanel
          bid={bid}
          followup={authUser && canWorkBidFollowup(boardRole) ? bidFollowupTask(
            bid.id,
            bid.bid_number?.trim() ? formatBidLedgerNumberLabel(resolveBidLedgerPrefix(bid.service_type_id, ledgerPrefixMap), bid.bid_number.trim()) : '',
            bid.project_name,
            bid.customers?.name ?? bid.bids_gc_builders?.name,
          ) : undefined}
          notesTab={bidBoardNotesTab}
          onNotesTabChange={setBidBoardNotesTab}
          onLoadError={(m) => onError(m)}
          onMutated={() => { onReloadBids() }}
          onMutatedCustomer={() => { onReloadCustomerContacts(); onReloadBids() }}
          idPrefix="bid-board"
        />
      </>
    )
  }

  // Keep the same GC, plan readiness, development, scoring and permit controls on both boards.
  function renderProjectContext(bid: BidWithBuilder) {
    return (
      <>
        {renderGcSentBadge(bid.id)}
        {gcRowsWorthShowing(gcPacketsByBid[bid.id]) ? (
          // Bids by GC (in-cell, v2.2183): one line per GC — name · sent · state pill — in place of the GC name.
          <div style={{ alignSelf: 'stretch', minWidth: 0 }}><BidBoardGcLines bidId={bid.id} bidLabel={bidDisplayName(bid)} bidOutcome={bid.outcome ?? null} packets={gcPacketsByBid[bid.id] ?? []} onChanged={onReloadBids} gcNoteCounts={gcNoteCounts} roomStates={roomStatesByBid?.[bid.id]} jobLink={jobsByBidId?.get(bid.id) ?? null} dense /></div>
        ) : (bid.customers || bid.bids_gc_builders) ? (
          <button
            type="button"
            onClick={() => onOpenGcBuilderOrCustomer(bid)}
            title={bid.customers?.name ?? bid.bids_gc_builders?.name ?? undefined}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-blue-500)',
              cursor: 'pointer',
              padding: 0,
              textDecoration: 'none',
              font: 'inherit',
              maxWidth: '100%',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              textAlign: 'left',
            }}
          >
            {bid.customers?.name ?? bid.bids_gc_builders?.name ?? '—'}
          </button>
        ) : (
          '-'
        )}
        {bid.customer_id ? <GcDifficultyChip standing={gcDifficulty.get(bid.customer_id)} customerId={bid.customer_id} onRate={canRateGc ? () => setRateSheetBid(bid) : undefined} /> : null}
        {renderScoreHoldChip(bid)}
        {/* The house line is a press (v2.8766): it opens the development in a window over the board. */}
        <DevelopmentLinePress bid={bid} style={{ display: 'inline-flex' }} />
        {!gcRowsWorthShowing(gcPacketsByBid[bid.id]) && (recipientsByBidId[bid.id]?.length ?? 0) > 0 ? (
          <span
            title={`Also sent to: ${recipientsByBidId[bid.id]!.map((r) => r.name).join(', ')}`}
            style={{
              fontSize: '0.6875rem',
              fontWeight: 600,
              padding: '0.05rem 0.4rem',
              borderRadius: 999,
              background: 'var(--bg-muted)',
              color: 'var(--text-700)',
            }}
          >
            +{recipientsByBidId[bid.id]!.length} GC{recipientsByBidId[bid.id]!.length === 1 ? '' : 's'}
          </span>
        ) : null}
        {/* v2.3520: job accounts under the GC, for every won bid — packets or a plain GC button alike. */}
        {showsJobAccounts(bid) ? <BidBoardJobAccountChips bidId={bid.id} loaded={jobAccountStrips.loaded} rows={jobAccountStrips.byBid.get(bid.id) ?? []} onChanged={jobAccountStrips.reload} /> : null}
        {team && <BidPermitComparison key={bid.id} bidId={bid.id} basis={permitComparisons?.get(bid.id)} amount={boardValueFor(bid)} label="Board" />}
        {permitNews?.chips.get(bid.id) ? <span title="What the city has on this bid's address" style={{ minWidth: 0, maxWidth: '100%' }}><PermitNewsChip bidId={bid.id} news={permitNews} /></span> : null}
      </>
    )
  }

  function renderBidBoardTableRow(bid: BidWithBuilder, hideBidColumn: boolean) {
    const expanded = expandedBidBoardBidId === bid.id
    const colCount = hideBidColumn && !showWorkingAmount ? 6 : 7
    const lcParts = bidBoardLastContactParts(bid.last_contact)
    return (
      <Fragment key={bid.id}>
        <tr
          data-click-bid={bid.id} data-bid-action="Board/toggle-row" id={`bid-board-row-${bid.id}`}
          className={bid.id === rowHighlightId ? `${BID_FLOW_LANDING_CLASS} bid-mark-board-row` : 'bid-mark-board-row'}
          data-marked={isBidMarkedOrForMe(bid.id) ? 'true' : undefined}
          data-deeplink-gen={bid.id === deepLinkHighlightId ? deepLinkHighlightGen : undefined}
          {...bidMarkHoldHandlers(`board:${bid.id}`, () => toggleBidMark(bid.id))}
          onClick={(e) => handleBidBoardRowClick(e, bid.id)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && e.target === e.currentTarget) toggleBidBoardRowExpanded(bid.id)
          if ((e.key === 'h' || e.key === 'H') && e.target === e.currentTarget) toggleBidMark(bid.id)
          }}
          tabIndex={0}
          onMouseEnter={() => mapHoverStore.set(bid.id)}
          onMouseLeave={() => mapHoverStore.set(null)}
          aria-expanded={expanded}
          aria-controls={`bid-board-notes-${bid.id}`}
          style={{
            borderBottom: '1px solid var(--border)',
            cursor: 'pointer',
          }}
        >
          <td style={{ position: 'relative', padding: '0.0625rem 0.4rem 0.0625rem 0.15rem', textAlign: 'right', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>
            {renderBidMarkInitial(bid)}
            <div className="bv-number-stack">
              {renderBidBoardBidNumberCluster(bid)}
              <div className="bv-row-robot">{renderRobotLine(bid)}</div>
            </div>
            <span aria-hidden="true" className="bid-mark-hold-fill" />
          </td>
          <td
            style={{
              padding: '0.0625rem 0.0625rem 0.0625rem 0.4rem',
              maxWidth: 200,
              textAlign: 'left',
              fontSize: '0.8125rem',
              lineHeight: 1.4,
              verticalAlign: 'middle',
            }}
          >
            {/* One line each, ellipsized — the row dropdown carries the full text.
                maxWidth sits on this div, not the td: auto table layout ignores td max-width. */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '0.25rem', maxWidth: gcRowsWorthShowing(gcPacketsByBid[bid.id]) ? 250 : 200, minWidth: 0 }}>
              <span
                title={bid.project_name ?? undefined}
                style={{ maxWidth: '100%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: '0.9375rem', fontWeight: 600 }}
              >
                {bid.project_name ?? '-'}
              </span>
              <ReviewActions bid={bid} part="details" />
              {renderProjectContext(bid)}
            </div>
          </td>
          {/* v2.4264: the value reads at the estimator name's size, in tabular figures — the owner could not read it at the cell's 11px. */}
          {colCount === 7 ? (
            <td style={{ padding: '0.0625rem', textAlign: 'center', fontSize: '0.9375rem', fontWeight: 600, fontVariantNumeric: 'tabular-nums', lineHeight: 1.35, whiteSpace: 'nowrap' }}>
              {renderBidBoardBidValue(bid)}{renderPermitShare(bid)}
            </td>
          ) : null}
          <td style={{ padding: '0.0625rem 0.2rem', textAlign: 'center', fontSize: '0.6875rem', lineHeight: 1.35 }}>
            {renderBidBoardDueChip(bid)}
            <ReviewActions bid={bid} part="controls" />
          </td>
          <td
            style={{
              padding: '0.0625rem',
              textAlign: 'center',
              fontSize: '0.6875rem',
              lineHeight: 1.35,
              wordBreak: 'break-word',
              verticalAlign: 'middle',
            }}
          >
            {(() => {
              const amRaw = bid.account_manager
              const amNorm = amRaw == null ? null : Array.isArray(amRaw) ? amRaw[0] ?? null : amRaw
              const estRaw = bid.estimator
              const estNorm = estRaw == null ? null : Array.isArray(estRaw) ? estRaw[0] ?? null : estRaw
              const amLine = amNorm ? (amNorm.name || amNorm.email) : '—'
              const estLine = estNorm ? (estNorm.name || estNorm.email) : '—'
              const isSelfAm = Boolean(authUser?.id && amNorm?.id === authUser.id)
              const isSelfEst = Boolean(authUser?.id && estNorm?.id === authUser.id)
              // One person wearing both hats prints once. Match on id when both
              // sides have one, else fall back to the displayed name. A missing
              // account manager prints nothing rather than a second em dash.
              const sameStaff = Boolean(
                amNorm && estNorm && (amNorm.id && estNorm.id ? amNorm.id === estNorm.id : amLine === estLine)
              )
              const showAmLine = Boolean(amNorm) && !sameStaff
              const selfLineStyle = {
                // Per-user, per-theme pick (color wheel on the Health line);
                // theme-aware default when the viewer never chose (v2.1710).
                ...selfHighlightStyle,
                padding: '0.125rem 0.35rem',
                borderRadius: 4,
                display: 'inline-block' as const,
                maxWidth: '100%',
                textAlign: 'center' as const,
                boxSizing: 'border-box' as const,
              }
              return (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.15rem' }}>
                  <span
                    title={isSelfEst ? 'You' : sameStaff ? 'Estimator and account manager' : 'Estimator'}
                    style={{ fontSize: '0.9375rem', fontWeight: 600, ...(isSelfEst ? selfLineStyle : {}) }}
                  >
                    {estLine}
                  </span>
                  {showAmLine ? (
                    <span
                      title={isSelfAm ? 'You' : 'Account manager'}
                      style={{ color: 'var(--text-muted)', ...(isSelfAm ? selfLineStyle : {}) }}
                    >
                      {amLine}
                    </span>
                  ) : null}
                </div>
              )
            })()}
          </td>
          <td style={{ padding: '0.0625rem', textAlign: 'center', fontSize: '0.6875rem', lineHeight: 1.35 }}>
            {renderBidBoardLastContact(bid, lcParts)}
            {(() => {
              const chip = renderBidFollowupChip(bid, 'short')
              return chip ? <div style={{ marginTop: '0.1rem' }}>{chip}</div> : null
            })()}
          </td>
          <td style={{ padding: '0.0625rem 0.2rem', textAlign: 'center' }}>
            {renderBidBoardLinksCluster(bid)}
            <BidLabelLine bid={bid} />
          </td>
        </tr>
        {bid.outcome === 'lost' ? (
          <tr
            aria-label={`Loss reason: ${lossReasonWords(lossReasonState(bid as { loss_category?: string | null; loss_reason?: string | null }, gcPacketsByBid[bid.id]))}`}
            style={{ background: 'var(--bg-subtle)' }}
          >
            <td
              colSpan={colCount}
              style={{
                padding: '0.5rem 1rem 0.5rem 2rem',
                borderTop: '1px solid var(--border)',
                borderBottom: expanded ? undefined : '1px solid var(--border)',
                verticalAlign: 'top',
                fontSize: '0.8125rem',
                lineHeight: 1.45,
                color: 'var(--text-700)',
                whiteSpace: 'normal',
                wordBreak: 'break-word',
              }}
            >
              {renderLostStripReason(bid)}
            </td>
          </tr>
        ) : null}
        {expanded ? (
          <tr data-click-bid={bid.id} id={`bid-board-notes-${bid.id}`} style={{ background: 'var(--bg-subtle)' }}>
            <td colSpan={colCount} style={{ padding: '1rem', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)', verticalAlign: 'top' }}>
              {renderBidBoardExpandedContent(bid)}
            </td>
          </tr>
        ) : null}
      </Fragment>
    )
  }

  /**
   * The lost strip's "Why did we lose?" content, shared by the table row and the
   * phone card — `BidBoardLostStripReason` since v2.6409, reading the bid AND its GC
   * cards. Item 10 (v2.2943): an uncategorized loss is flagged out of the robot gate
   * denominators, so the strip nudges and carries the six reason chips right there —
   * one tap writes `bids.loss_category` (the same write as the Lost summary modal)
   * without opening anything.
   */
  function renderLostStripReason(bid: BidWithBuilder) {
    const lossReason = (bid as { loss_reason?: string | null }).loss_reason?.trim()
    return (
      <BidBoardLostStripReason
        bid={bid as { id: string; loss_category?: string | null; loss_reason?: string | null }}
        packets={gcPacketsByBid[bid.id]}
        saving={lossCategorySavingBidId === bid.id}
        onSelect={(key) => {
          setLossCategorySavingBidId(bid.id)
          void onSaveLossReason(bid.id, lossReason ?? '', key).finally(() => setLossCategorySavingBidId(null))
        }}
      />
    )
  }

  /** Phone (<660px) card row — same data, no horizontal scrolling. */
  function renderBidBoardCard(bid: BidWithBuilder) {
    const expanded = expandedBidBoardBidId === bid.id
    const lcParts = bidBoardLastContactParts(bid.last_contact)
    const estRaw = bid.estimator
    const estNorm = estRaw == null ? null : Array.isArray(estRaw) ? estRaw[0] ?? null : estRaw
    const hasLinks = Boolean(bid.drive_link || bid.plans_link || bid.count_tooling_plans_link || bid.bid_submission_link || (planSetsByBid?.get(bid.id)?.length ?? 0) > 0)
    return (
      <div
        key={bid.id}
        data-click-bid={bid.id} data-bid-action="Board/toggle-row" id={`bid-board-row-${bid.id}`}
        className={bid.id === rowHighlightId ? `${BID_FLOW_LANDING_CLASS} bid-mark-board-row` : 'bid-mark-board-row'}
        data-marked={isBidMarkedOrForMe(bid.id) ? 'true' : undefined}
        data-deeplink-gen={bid.id === deepLinkHighlightId ? deepLinkHighlightGen : undefined}
        {...bidMarkHoldHandlers(`board:${bid.id}`, () => toggleBidMark(bid.id))}
        onClick={(e) => handleBidBoardRowClick(e, bid.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && e.target === e.currentTarget) toggleBidBoardRowExpanded(bid.id)
          if ((e.key === 'h' || e.key === 'H') && e.target === e.currentTarget) toggleBidMark(bid.id)
        }}
        tabIndex={0}
        role="button"
        aria-expanded={expanded}
        aria-controls={`bid-board-notes-${bid.id}`}
        style={{
          border: '1px solid var(--border)',
          borderRadius: 8,
          padding: '0.5rem 0.6rem',
          background: 'var(--surface)',
          cursor: 'pointer',
          position: 'relative',
        }}
      >
        <span aria-hidden="true" className="bid-mark-hold-fill" />
        {/* Header row wraps (v2.3171): the icon cluster (5–7 buttons + the number) plus the
            inline due chip + "sent" label need up to ~390px, and a 375px phone card is ~320px
            wide. `nowrap` here pushed the chip past the card and gave the whole Bid Board a
            sideways scroll; wrapping drops the chip to its own right-aligned line instead. */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem 0.4rem', flexWrap: 'wrap', minWidth: 0 }}>
          {renderBidMarkInitial(bid)}
          {renderBidBoardBidNumberCluster(bid)}
          <span style={{ marginLeft: 'auto' }}>{renderBidBoardDueChip(bid, true)}</span>
        </div>
        <ReviewActions bid={bid}/>
        <div
          style={{
            fontSize: '1.0625rem',
            fontWeight: 600,
            margin: '0.2rem 0 0.15rem',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {bid.project_name ?? '-'}
        </div>
        {renderRobotLine(bid)}
        {renderGcSentBadge(bid.id)}
        {gcRowsWorthShowing(gcPacketsByBid[bid.id]) ? (
          <div style={{ margin: '0.1rem 0 0.25rem' }}>
            <BidBoardGcLines bidId={bid.id} bidLabel={bidDisplayName(bid)} bidOutcome={bid.outcome ?? null} packets={gcPacketsByBid[bid.id] ?? []} onChanged={onReloadBids} gcNoteCounts={gcNoteCounts} roomStates={roomStatesByBid?.[bid.id]} jobLink={jobsByBidId?.get(bid.id) ?? null} phone />
          </div>
        ) : null}
        {/* v2.3520: job accounts under the GC, for every won bid — packets or a plain GC button alike. */}
        {showsJobAccounts(bid) ? <BidBoardJobAccountChips bidId={bid.id} loaded={jobAccountStrips.loaded} rows={jobAccountStrips.byBid.get(bid.id) ?? []} onChanged={jobAccountStrips.reload} /> : null}
        {permitNews?.chips.get(bid.id) ? <div style={{ margin: '0.15rem 0', minWidth: 0 }}><PermitNewsChip bidId={bid.id} news={permitNews} /></div> : null}
        {/* The card is the phone's layout: the line is padded to a thumb's height, and its margin gives the same back (`bidWindowLinePress`). */}
        <DevelopmentLinePress bid={bid} style={{ margin: '0.1rem 0 0.15rem', ...bidWindowLinePress(narrowViewport, { height: 15, marginTop: 2 }) }} />
        <div
          style={{
            fontSize: '0.75rem',
            color: 'var(--text-muted)',
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.15rem 0.35rem',
          }}
        >
          {gcRowsWorthShowing(gcPacketsByBid[bid.id]) ? null : (bid.customers || bid.bids_gc_builders) ? (
            <button
              type="button"
              onClick={() => onOpenGcBuilderOrCustomer(bid)}
              style={{ background: 'none', border: 'none', color: 'var(--text-blue-500)', cursor: 'pointer', padding: 0, font: 'inherit' }}
            >
              {bid.customers?.name ?? bid.bids_gc_builders?.name ?? '—'}
            </button>
          ) : null}
          {bid.customer_id ? <GcDifficultyChip standing={gcDifficulty.get(bid.customer_id)} customerId={bid.customer_id} onRate={canRateGc ? () => setRateSheetBid(bid) : undefined} /> : null}
          {renderScoreHoldChip(bid)}
          {estNorm ? <span>{gcRowsWorthShowing(gcPacketsByBid[bid.id]) ? '' : '· '}{estNorm.name || estNorm.email}</span> : null}
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
            · {renderBidBoardBidValue(bid)}{renderPermitShare(bid)}
          </span>
          {onLastContactClick ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
              · Last contact{' '}
              <button
                type="button"
                onClick={() => onLastContactClick(bid)}
                style={{ background: 'none', border: 'none', color: 'var(--text-blue-500)', cursor: 'pointer', padding: 0, font: 'inherit' }}
              >
                {lcParts ? `${lcParts.dateLabel} ${lcParts.deltaLabel}` : '+'}
              </button>
            </span>
          ) : lcParts ? (
            <span>· Last contact {lcParts.dateLabel} {lcParts.deltaLabel}</span>
          ) : null}
          {renderBidFollowupChip(bid, 'full')}
        </div>
        {hasLinks || drawPhotosIcon ? <div style={{ marginTop: '0.35rem' }}>{renderBidBoardLinksCluster(bid, true)}</div> : null}
        <BidLabelLine bid={bid} phone />
        {bid.outcome === 'lost' ? (
          <div style={{ marginTop: '0.35rem', fontSize: '0.75rem', color: 'var(--text-700)' }}>
            {renderLostStripReason(bid)}
          </div>
        ) : null}
        {expanded ? (
          <div
            data-click-bid={bid.id} id={`bid-board-notes-${bid.id}`}
            onClick={(e) => e.stopPropagation()}
            style={{ borderTop: '1px dashed var(--border)', marginTop: '0.5rem', paddingTop: '0.5rem', cursor: 'default' }}
          >
            {renderBidBoardExpandedContent(bid)}
          </div>
        ) : null}
      </div>
    )
  }

  const compactMark = !team || toolsRow.markedCompact
  const showToolWords = consolidated || toolsRow.words && (team || (toolsRowWidth ?? 0) > 1210)
  const boardTools = (
    <>
        {!consolidated && <GcDifficultyAsksPress style={bidBoardToolsAskStyle(narrowViewport)} onOpenChange={setToolsAskOpen} />}
        <div data-bid-board-tools-group style={bidBoardToolsGroupStyle()}>
          {!consolidated && <MarkedBidsToggle compact={compactMark} style={bidBoardToolsMarkedStyle(compactMark)} />}
          {team && <button
            type="button"
            onClick={() => setWorkingBoardArchivedModalOpen(true)}
            title="Archived bids"
            aria-label={`Archived bids${workingBoardArchivedBids.length > 0 ? ` (${workingBoardArchivedBids.length})` : ''}`}
            style={bidBoardToolsPressStyle(false)}
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width="16" height="16" fill="currentColor" aria-hidden="true" style={{ display: 'block' }}>
              <path d="M64 128C64 110.3 78.3 96 96 96L544 96C561.7 96 576 110.3 576 128L576 160C576 177.7 561.7 192 544 192L96 192C78.3 192 64 177.7 64 160L64 128zM96 240L544 240L544 480C544 515.3 515.3 544 480 544L160 544C124.7 544 96 515.3 96 480L96 240zM248 304C234.7 304 224 314.7 224 328C224 341.3 234.7 352 248 352L392 352C405.3 352 416 341.3 416 328C416 314.7 405.3 304 392 304L248 304z" />
            </svg>
            {workingBoardArchivedBids.length > 0 ? `(${workingBoardArchivedBids.length})` : ''}
          </button>}
          <button
            type="button"
            onClick={() => setReplyBookOpen(true)}
            title="Reply book: wording the team reuses"
            aria-label={`Reply book${replyBook.entries.length > 0 ? ` (${replyBook.entries.length})` : ''}`}
            style={bidBoardToolsPressStyle(!showToolWords)}
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: 'block' }}>
              <path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              <path d="M8 8h8M8 12h5" />
            </svg>
            {showToolWords ? 'Reply book' : null}
            {showToolWords && replyBook.entries.length > 0 ? <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>({replyBook.entries.length})</span> : null}
          </button>
          <button type="button" onClick={() => setCustomerReviewOpen(true)} title="Customer review" aria-label="Customer review" style={bidBoardToolsPressStyle(!showToolWords)}>
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: 'block' }}>
              <circle cx="9" cy="8" r="3.5" />
              <path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.900 1.900 6.500 5.500" />
              <path d="M16 4.800a3.500 3.500 0 0 1 0 6.400M18.500 14.900c1.700.8 2.700 2.500 3 5.100" />
            </svg>
            {showToolWords ? 'Customer review' : null}
          </button>
        </div>
    </>
  )
  const switcher = canSwitchBoard && <div className="bt-line bt-switch" role="group" aria-label="Bid Board view">
        <button type="button" aria-pressed={view === 'classic'} onClick={() => chooseView('classic')}>Classic</button>
        <button type="button" aria-pressed={team} onClick={() => chooseView('team')}>Team board</button>
        <button type="button" aria-pressed={consolidated} onClick={() => chooseView('consolidated')}>Consolidated</button>
        {team && <small>Go, Pass and waits are personal to this browser.</small>}
        <span className="bt-my-pref"><BidBoardSelfHighlightWheel labelled pref={selfHighlightPref} onSave={saveSelfHighlightPref} previewName={selfHighlightPreviewName}/></span>
      </div>
  function renderBoardMap(rows: BidWithBuilder[]) {
    return (
          <BidBoardMapCard
            bids={rows}
            ledgerPrefixMap={ledgerPrefixMap}
            isMobile={narrowViewport}
            loading={loading}
            onOpenBid={bidPreview ? (b) => bidPreview.openBidPreviewFromBid(b) : null}
            onEditBid={(b) => onEditBid(b)}
            onFocusRow={focusRowFromMap}
            revealSignal={mapRevealSignal}
            onReloadBids={onReloadBids}
            hoverStore={mapHoverStore}
          />
    )
  }

  return (
    <BidLabelDesk key={authUser?.id} bids={bids} comparisons={permitComparisons}>
    <BidDecisions reload={onReloadBids} showParked={()=>resetBoard(true)} hasReviews={bids.some(b=>statusOf(b)==='parked')}>
    <div>
      {pipelineId && robotReadiness && pipelineBids.has(pipelineId) &&
        <BidRobotPipeline key={authUser?.id} id={pipelineId} entries={[...pipelineBids.values()].flatMap(b=>entryFor(b)??[])}
          bids={pipelineBids} fleet={astra?.fleet} refresh={astra?.refresh}
          close={()=>setPipelineId(undefined)} details={robotReadiness.onOpenStatus}/>}
      {(!consolidated || boardBody==='failed' || boardBody==='reading') && <>{buttonHistory}{robotSummary}{switcher}</>}
      {team ? (
      <div ref={toolsRowRef} data-bid-board-tools-row style={bidBoardToolsRowStyle()}>
        <input
          type="text"
          placeholder={bidBoardSearchPlaceholder(narrowViewport)}
          value={bidBoardSearchQuery}
          onChange={(e) => setBidBoardSearchQuery(e.target.value)}
          style={bidBoardToolsSearchStyle(narrowViewport)}
        />
        {/* The house press: grey with nothing picked, a chip with the name and an × with one. It shows once a bid on
            the board has a development, and stays while a pick is on so the pick can always be seen and cleared. */}
        {developmentOptions.length > 0 || developmentFilter ? (
          <DevelopmentFilterPress
            records={developmentMenuBids}
            filter={developmentFilter}
            onChange={setDevelopmentFilter}
            noun={{ one: 'bid', many: 'bids' }}
            phone={narrowViewport}
            narrow={bidBoardFilterChipNarrow({ phone: narrowViewport, rowWidth: toolsRowWidth, askOpen: toolsAskOpen })}
            onOpen={(development) => {
              if (!openDevelopmentWindow(development)) navigate(developmentPageHref(development.id))
            }}
            onManage={canManageDevelopments ? () => navigate(`/settings?tab=${JOBS_BILLING_TAB}#${jobsBillingCardBySlug('developments').anchor}`) : undefined}
            style={bidBoardToolsFilterStyle(narrowViewport, Boolean(developmentFilter))}
          />
        ) : null}
        {/* #357 PR 5: the asks at the end of a job, for the job's master; nothing with none open. It leads the presses. */}
        {boardTools}
      </div>
      ) : !consolidated && (
        <div ref={toolsRowRef} data-bid-board-tools-row>
          <BidVisibilityBar reviewLabels={<ReviewLabels />} filters={filters} change={changeFilters} clear={()=>resetBoard()} sites={developmentOptions}
            today={today} bids={bids} shown={bidBoardBuckets.unsent.length + bidBoardBuckets.pending.length} search={bidBoardSearchQuery}
            setSearch={setBidBoardSearchQuery} extra={!!(onlyMarkedBidsOn || robotGroup)}
            manage={canManageDevelopments ? () => navigate(`/settings?tab=${JOBS_BILLING_TAB}#${jobsBillingCardBySlug('developments').anchor}`) : undefined}
            tools={boardTools}/>
        </div>
      )}
      {!consolidated && (!focused || filters.views.includes('parked')) && <DueReviews bids={bids} today={today}/>}
      {/* #360 PR 5: the estimator's own row, for whoever has a bid in the window; the gate's people have the Scores tab. */}
      {scoresView === 'mine' ? (
        <MyScoreStrip
          read={estimating}
          onOpenLabor={(bidId) => {
            const b = bids.find((x) => x.id === bidId)
            if (b) onOpenBidTab(b, 'labor')
          }}
        />
      ) : null}
      {boardBody === 'reading' ? (
        // J10-F8: the first fetch has not settled — say so instead of a false "No bids yet".
        <div role="status" aria-label="Loading bids" style={{ border: '1px solid var(--border)', borderRadius: 4, padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          <div style={{ fontSize: '0.8125rem', fontWeight: 500, color: 'var(--text-muted)' }}>Loading bids…</div>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} aria-hidden style={{ height: '1.6rem', borderRadius: 6, background: 'var(--bg-muted)', opacity: 0.9 - i * 0.15 }} />
          ))}
        </div>
      ) : boardBody === 'failed' ? (
        // Finding 607: a read that failed is not an empty board. Its reason, and a way to read again.
        <div data-bids-read-failed style={{ border: '1px solid var(--border)', borderRadius: 4, padding: '1rem' }}>
          <OfflineRetryPanel
            failure={readFailure}
            surface="bid-board"
            idempotent
            busy={retryingRead}
            onRetry={async () => {
              if (!onRetryRead) return
              setRetryingRead(true)
              try {
                await onRetryRead()
              } finally {
                setRetryingRead(false)
              }
            }}
          />
        </div>
      ) : emptyBoard && (view === 'classic' || (!bids.length && !consolidated)) ? (
        <div style={{ border: '1px solid var(--border)', borderRadius: 4 }}>
          {emptyBoard}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {(team || consolidated) && authUser && onLastContactClick ? (
            <BidTeamBoard key={consolidated ? 'compact:'+authUser.id : authUser.id} userId={authUser.id} selfStyle={selfHighlightStyle}
              consolidated={consolidated ? {
                filters, personal, clearPersonal,
                visibleIds:new Set(filteredBidsForBidBoard.map(b=>b.id)), isMarked:isBidMarkedOrForMe,
                prefixes:ledgerPrefixMap, open:b=>bidPreview ? bidPreview.openBidPreviewFromBid(b) : onEditBid(b),
                visibility:{filters,change:changeFilters,clear:()=>clearPersonal(false),sites:developmentOptions,today,bids,
                  shown:bidBoardBuckets.unsent.length+bidBoardBuckets.pending.length,extra:markedOnly,tools:null,
                  manage:canManageDevelopments ? () => navigate(`/settings?tab=${JOBS_BILLING_TAB}#${jobsBillingCardBySlug('developments').anchor}`) : undefined},
                more:<>{switcher}{boardTools}{buttonHistory}</>,
                insights, phone:narrowViewport, review:<ReviewLabels/>,
                historyNotice: plumbing?.failed || plumbing?.references?.rows===null ? <button type="button" onClick={plumbing.retry}>Partial history · retry values</button> : !plumbing?.history ? <small>Waiting for comparison history</small> : null,
                asks:<GcDifficultyAsksPress style={bidBoardToolsAskStyle(narrowViewport)} onOpenChange={setToolsAskOpen} />,
                notices:<>{robotSummary}<DueReviews bids={bids} today={today}/></>,
                highlight: rowHighlightId, map: focused ? undefined : renderBoardMap,
                health: showEstimatingHealth && !focused,
                jumps: bid => renderEstimateJumps(bid),
                customer: onOpenGcBuilderOrCustomer,
                labels: bid => <BidLabelLine bid={bid} phone={narrowViewport} />,
              } : undefined}
              searching={!!bidBoardSearchQuery.trim()} emptyBoard={emptyBoard}
              robotStatus={robotLineOf ? (b) => {
                const block=robotBlock(b)
                if(block) return block.mine ? 'Needs you' : 'Blocked'
                const item=astra?.row?.(b.id)
                if(item){
                  if (item.state==='queued') return 'Queued'
                  if (item.state==='running') return 'Working'
                  if (item.state==='approved') return 'Done'
                  if (item.state==='waiting') return 'Question'
                  if (item.state==='review') return 'Review'
                  if (['held','stale','reassigned'].includes(item.state)) return 'On hold'
                  if (item.state==='ready') return 'Ready'
                  if (item.state==='cancelled') return 'No request'
                }
                const line=robotLineOf(b)
                if(!line) return 'No status'
                if(line.group==='waits' && (robotReadiness?.inputFor(b).openQuestions??0)>0) return 'Question'

                return ({none:'Not started',left:'Opted out',working:'Working',done:'Done',waits:'Needs an estimator',blind:'Blind'})[line.group]
              }:undefined} buckets={consolidated ? allBuckets : bidBoardBuckets} packets={gcPacketsByBid}
              flow={b => deriveBidFlow(b, bidFlowFactsFor(b))} value={boardValueFor}
              shortcuts={b => renderBidBoardBidNumberCluster(b, true)}
              context={b => <>{consolidated && robotReadiness && renderRobotIcon(b, {})}{renderRobotLine(b, true)}{renderProjectContext(b)}</>}
              links={(b, preview) => renderBidBoardLinksCluster(b, narrowViewport, preview)}
              due={b => renderBidBoardDueChip(b)}
              contact={b => <>{renderBidBoardLastContact(b, bidBoardLastContactParts(b.last_contact))}{renderBidFollowupChip(b, 'short')}</>}
              price={b => onOpenBidTab(b, 'pricing')}
              mark={b => bidMarksForMe.has(b.id) ? <>{renderBidMarkInitial(b)} For you</> : (
                <button type="button" aria-label="Mark bid" aria-pressed={isBidMarkedOrForMe(b.id)} onClick={() => toggleBidMark(b.id)}>
                  {isBidMarkedOrForMe(b.id) ? '◆' : '◇'}
                </button>
              )}
              expanded={expandedBidBoardBidId} expand={toggleBidBoardRowExpanded}
              details={renderBidBoardExpandedContent}
              alternate={renderAlternateAddOnChip} edit={onEditBid} call={onLastContactClick}
              step={(b, step) => { if (bidFlowDoorAllowed(step.door)) openBidFlowDoor(b, step.door, step) }}
              letter={b => onOpenBidTab(b, 'cover-letter')}
              sets={b => planSetsForBid(planSetsByBid?.get(b.id) ?? [], b).length} picker={setPlanSetsModalBid}
            />
          ) : <>
          <nav
            aria-label="Bid Board sections"
            style={{
              position: 'sticky',
              top: 0,
              zIndex: 5,
              background: 'var(--bg-page)',
              display: 'flex',
              gap: '0.4rem',
              alignItems: 'center',
              overflowX: 'auto',
              WebkitOverflowScrolling: 'touch',
              padding: '0.35rem 0.125rem 0.5rem',
              borderBottom: '1px solid var(--border)',
              margin: '0 0 -0.5rem',
            }}
          >
            {/* Tier-2 #20: the scope sits where the numbers are — every pill count is this trade's (or all trades'). */}
            {/* v2.3213 (owner): plain text, not a bubble — the trade name as a label for the row. */}
            <span
              title="Every count on this page — pills, section headers, rows — is for the trade selected in the pill row above the tabs. The Dashboard's bid cards count all trades."
              style={{
                flex: '0 0 auto',
                fontSize: '0.8rem',
                fontWeight: 700,
                color: 'var(--text-strong)',
                padding: '0.2rem 0.15rem 0.2rem 0',
                whiteSpace: 'nowrap',
              }}
            >
              {scopeLabel(sentScope)}:
            </span>
            {[
              // v2.3162: the map card sits above the sections, so its pill comes first.
              // A pill only jumps to something that renders: no Map pill without the
              // card, no Health pill without the section (the Robot Board has neither).
              ...(showMap && !focused ? [{ key: 'map' as const, jumpLabel: 'Map', count: null }] : []),
              ...sections.map(({ key, jumpLabel }) => ({
                key: key as SubmissionSectionKey | 'health' | 'map',
                jumpLabel,
                count: pillCounts[key] as number | null,
              })),
              ...(showEstimatingHealth && !focused ? [{ key: 'health' as const, jumpLabel: 'Health', count: null }] : []),
            ].map(({ key, jumpLabel, count }) => (
              <button
                key={key}
                type="button"
                onClick={() => jumpToBidBoardSection(key)}
                title={key === 'health' ? 'Jump to Estimating Health' : key === 'map' ? 'Jump to the map (shows it if hidden)' : `Jump to ${jumpLabel}`}
                style={{
                  flex: '0 0 auto',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  padding: '0.3rem 0.7rem',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 999,
                  background: 'var(--surface)',
                  color: 'var(--text-700)',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {jumpLabel}
                {count != null ? (
                  <span
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      borderRadius: 999,
                      padding: '0.05rem 0.4rem',
                      fontVariantNumeric: 'tabular-nums',
                      background: key === 'pending' && count > 0 ? SAFETY_ORANGE_UNDER_WORDS : 'var(--bg-muted)',
                      color: key === 'pending' && count > 0 ? TEXT_ON_SAFETY_ORANGE : 'var(--text-muted)',
                    }}
                  >
                    {count}
                  </span>
                ) : null}
              </button>
            ))}
            {/* Far right of the Health line: pick how YOUR name is boxed when
                you're a bid's Estimator or Account Man (v2.1710). */}
            {!canSwitchBoard && <span style={{ marginLeft: 'auto', display: 'inline-flex' }}>
              <BidBoardSelfHighlightWheel
                pref={selfHighlightPref}
                onSave={saveSelfHighlightPref}
                previewName={selfHighlightPreviewName}
              />
            </span>}
          </nav>
          {robotChipsShown && robotGroupCounts ? <RobotLineChips labels={groupWords} counts={robotGroupCounts} active={robotGroup} onPick={setRobotGroup} thumb={narrowViewport} /> : null}
          {/* v2.3162: the map is a second view of the same filtered list — pins follow the search
              and the trade pill; a pin lights its row below. Collapsible per device. */}
          {showMap && !focused ? (
            renderBoardMap(filteredBidsForBidBoard)
          ) : null}
          {sections.map(({ key, label }) => {
            const sectionBids = bidBoardBuckets[key]
            const isOpen = sectionOpen[key]
            const capExpanded = isCappedSectionKey(key) ? sectionShowAll[key] : true
            const capApplies = isCappedSectionKey(key) && sectionBids.length > BID_BOARD_SECTION_ROW_CAP
            const visibleSectionBids =
              capApplies && !capExpanded ? sectionBids.slice(0, BID_BOARD_SECTION_ROW_CAP) : sectionBids
            return (
              <div key={key} id={`bid-board-section-${key}`} style={{ scrollMarginTop: '3.25rem' }}>
                {key === 'lost' ? (
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.5rem',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => toggleBidBoardSection(key)}
                      aria-expanded={isOpen}
                      style={{
                        margin: 0,
                        fontSize: '1rem',
                        fontWeight: 600,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        padding: 0,
                        border: 'none',
                        background: 'none',
                        cursor: 'pointer',
                        color: 'inherit',
                      }}
                    >
                      <span aria-hidden>{isOpen ? '\u25BC' : '\u25B6'}</span>
                      {label} ({sectionBids.length})
                    </button>
                    {isOpen ? (
                      <span style={{ position: 'relative', display: 'inline-flex' }}>
                        <button
                          type="button"
                          onClick={onOpenLostSummary}
                          aria-label={
                            lostBidsMissingLossReasonCount > 0
                              ? `Open bid tabs summary for lost bids; ${lostBidsMissingLossReasonCount} lost without a recorded reason for loss`
                              : 'Open bid tabs summary for lost bids'
                          }
                          title={
                            lostBidsMissingLossReasonCount > 0
                              ? `Open bid tabs summary for lost bids (${lostBidsMissingLossReasonCount} missing reason for loss)`
                              : 'Open bid tabs summary for lost bids'
                          }
                          style={{
                            padding: '0.35rem 0.75rem',
                            fontSize: '0.8125rem',
                            borderRadius: 4,
                            border: '1px solid var(--border-strong)',
                            background: 'var(--surface)',
                            cursor: 'pointer',
                            color: 'var(--text-700)',
                          }}
                        >
                          Bid Tabs on Lost
                        </button>
                        {lostBidsMissingLossReasonCount > 0 ? (
                          <span
                            aria-hidden
                            style={{
                              position: 'absolute',
                              top: -4,
                              right: -4,
                              minWidth: '0.875rem',
                              height: '0.875rem',
                              padding: lostBidsMissingLossReasonCount > 9 ? '0 3px' : 0,
                              borderRadius: 999,
                              background: SAFETY_ORANGE_UNDER_WORDS,
                              color: TEXT_ON_SAFETY_ORANGE,
                              fontSize: '0.5625rem',
                              fontWeight: 700,
                              lineHeight: '0.875rem',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              pointerEvents: 'none',
                              boxSizing: 'content-box',
                            }}
                          >
                            {lostBidsMissingLossReasonCount > 99 ? '99+' : lostBidsMissingLossReasonCount}
                          </span>
                        ) : null}
                      </span>
                    ) : null}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => toggleBidBoardSection(key)}
                    aria-expanded={isOpen}
                    style={{
                      margin: 0,
                      fontSize: '1rem',
                      fontWeight: 600,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      padding: 0,
                      border: 'none',
                      background: 'none',
                      cursor: 'pointer',
                      color: 'inherit',
                    }}
                  >
                    <span aria-hidden>{isOpen ? '\u25BC' : '\u25B6'}</span>
                    {key==='unsent' && (filters.views.length > 1 || filters.views[0] !== 'active') ? 'Unsent / ' + filters.views.map(v => v.charAt(0).toUpperCase() + v.slice(1)).join(' + ') : label} ({sectionBids.length})
                    {(key === 'won' || key === 'startedOrComplete') && missingAccountsNoteFor(sectionBids) ? (
                      onOpenJobAccountsLens ? (
                        <span
                          role="link"
                          tabIndex={0}
                          data-testid={`${key}-missing-accounts`}
                          title="Bids whose job still has a supply house with no job account — open the Job accounts lens, grouped by house"
                          onClick={(e) => {
                            e.stopPropagation()
                            onOpenJobAccountsLens()
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              e.stopPropagation()
                              onOpenJobAccountsLens()
                            }
                          }}
                          style={{ fontSize: '0.72rem', fontWeight: 500, color: 'var(--text-link)', textDecoration: 'underline dotted', textUnderlineOffset: 3, cursor: 'pointer' }}
                        >
                          · {missingAccountsNoteFor(sectionBids)} →
                        </span>
                      ) : (
                        <span data-testid={`${key}-missing-accounts`} title="Bids whose job still has a supply house with no job account — the chips under each GC say which" style={{ fontSize: '0.72rem', fontWeight: 500, color: 'var(--text-muted)' }}>
                          · {missingAccountsNoteFor(sectionBids)}
                        </span>
                      )
                    ) : null}
                  </button>
                )}
                {isOpen && narrowViewport && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.25rem' }}>
                    {sectionBids.length === 0 ? (
                      <div style={{ border: '1px solid var(--border)', borderRadius: 4 }}>
                        <EmptyState {...bidGroupEmptyWords({ ...boardHiddenBy, group: key, newBid: onNewBid })} />
                      </div>
                    ) : (
                      key==='unsent' || key==='pending' ? drawGroups(visibleSectionBids,filters,false,renderBidBoardCard, 6, key) : visibleSectionBids.map(renderBidBoardCard)
                    )}
                    {capApplies ? (
                      <button
                        type="button"
                        onClick={() =>
                          setSectionShowAll((prev) =>
                            isCappedSectionKey(key) ? { ...prev, [key]: !prev[key] } : prev
                          )
                        }
                        aria-expanded={capExpanded}
                        style={{
                          padding: '0.5rem',
                          background: 'none',
                          border: '1px dashed var(--border-strong)',
                          borderRadius: 8,
                          cursor: 'pointer',
                          color: 'var(--text-blue-500)',
                          fontSize: '0.8125rem',
                          fontWeight: 600,
                        }}
                      >
                        {capExpanded
                          ? `Show first ${BID_BOARD_SECTION_ROW_CAP} ▴`
                          : `Show all ${sectionBids.length} ▾`}
                      </button>
                    ) : null}
                  </div>
                )}
                {isOpen && !narrowViewport && (
                  <div style={{ border: '1px solid var(--border)', borderRadius: 4, overflow: 'auto', marginTop: '0.25rem' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 900 }}>
                      {bidBoardTableHead(key === 'unsent' && !showWorkingAmount)}
                      <tbody>
                        {sectionBids.length === 0 ? (
                          <tr>
                            <td colSpan={key === 'unsent' && !showWorkingAmount ? 6 : 7} style={{ padding: 0 }}>
                              <EmptyState {...bidGroupEmptyWords({ ...boardHiddenBy, group: key, newBid: onNewBid })} />
                            </td>
                          </tr>
                        ) : (
                          key==='unsent' || key==='pending' ? drawGroups(visibleSectionBids,filters,true,bid=>renderBidBoardTableRow(bid,key==='unsent'),key==='pending' || showWorkingAmount ? 7 : 6, key) : visibleSectionBids.map(bid=>renderBidBoardTableRow(bid,false))
                        )}
                        {capApplies ? (
                          <tr>
                            {/* capped sections are pending/lost, which always show the Bid column */}
                            <td colSpan={7} style={{ padding: 0, background: 'var(--bg-subtle)', borderTop: '1px solid var(--border)' }}>
                              <button
                                type="button"
                                onClick={() =>
                                  setSectionShowAll((prev) =>
                                    isCappedSectionKey(key) ? { ...prev, [key]: !prev[key] } : prev
                                  )
                                }
                                aria-expanded={capExpanded}
                                style={{
                                  width: '100%',
                                  padding: '0.5rem',
                                  background: 'none',
                                  border: 'none',
                                  cursor: 'pointer',
                                  color: 'var(--text-blue-500)',
                                  fontSize: '0.8125rem',
                                  fontWeight: 600,
                                }}
                              >
                                {capExpanded
                                  ? `Show first ${BID_BOARD_SECTION_ROW_CAP} ▴`
                                  : `Show all ${sectionBids.length} ▾`}
                              </button>
                            </td>
                          </tr>
                        ) : null}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )
          })}
          </>}
          <BidBoardLostSummaryModal
            open={lostSummaryModalOpen}
            onClose={onCloseLostSummary}
            initialStaffTabUserId={lostSummaryInitialStaffTab}
            lostBids={bidBoardBuckets.lost}
            packetsByBid={gcPacketsByBid}
            ledgerPrefixMap={ledgerPrefixMap}
            showLaborColumn={showLostModalLabor}
            onSaveLossReason={onSaveLossReason}
            onOpenBid={(bid) => {
              onCloseLostSummary()
              onEditBid(bid)
            }}
            onPreviewBid={(bid) => {
              onCloseLostSummary()
              bidPreview?.openBidPreviewFromBid(bid)
            }}
          />
          {authUser?.id ? (
            <BidWorkingBoardArchivedModal
              open={workingBoardArchivedModalOpen}
              onClose={() => setWorkingBoardArchivedModalOpen(false)}
              userId={authUser.id}
              archivedBids={workingBoardArchivedBids}
              orgWideColumnLabels={isDev}
              onUnarchived={() => { onReloadBids() }}
              onOpenPreviewBid={(bid) => {
                bidPreview?.openBidPreviewFromBid(bid)
              }}
            />
          ) : null}
          {showEstimatingHealth && !focused && (
          <div id="bid-board-health-section" style={{ scrollMarginTop: '3.25rem' }}>
            <BidBoardEstimatingHealthSection
              weeklySentSummaries={bidBoardWeeklySentSummaries}
              filteredBids={filteredBidsForBidBoard}
              canSeeEstimatingLabor={canSeeEstimatingLabor}
              openBid={bidPreview ? (b) => bidPreview.openBidPreviewFromBid(b) : undefined}
            />
          </div>
          )}
        </div>
      )}
      {customerReviewOpen ? <BidBoardCustomerReviewModal onClose={() => setCustomerReviewOpen(false)} /> : null}
      {replyBookOpen ? <BidReplyBookModal book={replyBook} onClose={() => setReplyBookOpen(false)} /> : null}
      {pricingRulesOpen ? <BidDifficultyPriceModal role={boardRole} onClose={() => setPricingRulesOpen(false)} /> : null}
      {rateSheetBid?.customer_id ? (
        <DifficultyRateSheet
          customerId={rateSheetBid.customer_id}
          customerName={rateSheetBid.customers?.name ?? rateSheetBid.bids_gc_builders?.name ?? ''}
          bid={{
            id: rateSheetBid.id,
            label: rateSheetBid.bid_number?.trim() ? formatBidLedgerNumberLabel(resolveBidLedgerPrefix(rateSheetBid.service_type_id, ledgerPrefixMap), rateSheetBid.bid_number.trim()) : null,
            project: rateSheetBid.project_name,
            serviceTypeId: rateSheetBid.service_type_id,
            bidValue: rateSheetBid.bid_value != null ? Number(rateSheetBid.bid_value) : null,
            pricedRevenueUsd: rateSheetBid.priced_revenue_usd,
            pricedCostUsd: rateSheetBid.priced_cost_usd,
            pricedDifficultyUsd: rateSheetBid.priced_difficulty_usd,
          }}
          role={boardRole}
          onClose={() => setRateSheetBid(null)}
        />
      ) : null}
      {filesWindow
        ? (() => {
            // The page's own row for the bid, so a link saved in the window shows on its row at once.
            const fb = bids.find((b) => b.id === filesWindow.bid.id) ?? filesWindow.bid
            return (
              <BidFilesModal
                bid={{ id: fb.id, label: [(fb as { bid_number?: string | null }).bid_number?.trim() ? `b${(fb as { bid_number?: string | null }).bid_number?.trim()}` : '', bidDisplayName(fb)].filter(Boolean).join(' ') || 'This bid' }}
                rows={bidFileRows({
                  photoCount: photoCountsByBid == null ? null : (photoCountsByBid.get(fb.id) ?? 0),
                  driveLink: fb.drive_link,
                  planSets: planSetsForBid(planSetsByBid?.get(fb.id) ?? [], fb),
                  countLink: fb.count_tooling_plans_link,
                  countSources: countSourcesByBid?.get(fb.id) ?? [],
                  submissionLink: fb.bid_submission_link,
                })}
                links={{ driveLink: fb.drive_link ?? null, countLink: fb.count_tooling_plans_link ?? null, submissionLink: fb.bid_submission_link ?? null, plansLink: fb.plans_link ?? null, pricedOnSetId: (fb as { priced_on_set_id?: string | null }).priced_on_set_id ?? null }}
                startOn={filesWindow.startOn}
                onClose={() => setFilesWindow(null)}
                onChanged={onBidPhotosChanged}
                onFilesChanged={onBidFilesChanged}
                onEditBid={(focus) => onEditBid(fb, { focus })}
              />
            )
          })()
        : null}
      {jobPhotosDoor ? <JobPhotosWindow job={{ id: jobPhotosDoor.jobId, hcp_number: jobPhotosDoor.hcpNumber, google_drive_link: jobPhotosDoor.driveLink }} onClose={() => setJobPhotosDoor(null)} onChanged={onJobPhotosChanged} /> : null}
      {planSetsModalBid ? (
        <BidPlanSetsModal
          bid={planSetsModalBid}
          items={planSetsForBid(planSetsByBid?.get(planSetsModalBid.id) ?? [], planSetsModalBid)}
          onClose={() => setPlanSetsModalBid(null)}
          onEditBid={() => onEditBid(planSetsModalBid)}
        />
      ) : null}
      {dueLegendOpen ? (
        <div
          role="dialog"
          aria-modal
          aria-label="Due date colors"
          onClick={() => setDueLegendOpen(false)}
          onKeyDown={(e) => { if (e.key === 'Escape') setDueLegendOpen(false) }}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            paddingTop: 'var(--app-top-chrome, 0px)',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ background: 'var(--surface)', borderRadius: 8, padding: '1.25rem 1.5rem', maxWidth: 440, width: '90%' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Due date colors</h2>
              <button
                type="button"
                onClick={() => setDueLegendOpen(false)}
                aria-label="Close"
                style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.1rem', lineHeight: 1, color: 'inherit' }}
              >
                ×
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', fontSize: '0.875rem' }}>
              {(
                [
                  { key: 'overdue' as const, sample: '(+4)', text: 'Past the due date — the bottom line counts days late.' },
                  { key: 'soon' as const, sample: '(-2)', text: `Due today or within the next ${DUE_SOON_WINDOW_DAYS} days.` },
                  { key: 'normal' as const, sample: '(-12)', text: `Due more than ${DUE_SOON_WINDOW_DAYS} days out.` },
                ]
              ).map(({ key, sample, text }) => (
                <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <span
                    style={{
                      flex: '0 0 auto',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                      padding: '0.15rem 0.55rem',
                      borderRadius: 10,
                      fontSize: '0.6875rem',
                      fontWeight: 700,
                      fontVariantNumeric: 'tabular-nums',
                      background: BID_BOARD_DUE_CHIP_COLORS[key].background,
                      color: BID_BOARD_DUE_CHIP_COLORS[key].color,
                      border: `1px solid ${BID_BOARD_DUE_CHIP_COLORS[key].border}`,
                    }}
                  >
                    {sample}
                  </span>
                  <span>{text}</span>
                </div>
              ))}
              <div style={{ color: 'var(--text-muted)', fontSize: '0.8125rem', lineHeight: 1.45 }}>
                Colors apply to unsent bids only — once a bid is sent, its chip goes quiet (and once it's Won, Lost, or
                Started, the day count drops too), so red and amber always mean a bid still needs to go out.
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
    </BidDecisions>
    </BidLabelDesk>
  )
}
