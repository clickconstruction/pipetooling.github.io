import { buildBidEntryRecencyMaps } from '../lib/bids/bidContacts'
import { BidDecisions } from '../components/bids/BidReview'
/**
 * The Development page (punch list #208 PR 2, design spike 2026-10-28): `/developments/:id`, the
 * Customer Hub's sibling. The head (the house, the name, the customer, the address the members
 * share, the site's people, the counts with the waiting one first), a jump strip over one page of
 * cards: What changed (with *You last looked* inside it), Pieces (each bid with the job it became),
 * Plans and Questions. It opens from the house line on a Bid window or a Job window.
 *
 * The spike reads the real site without a write: the members by `development_id`, and the records at
 * the members' address that are not in it behind the toggle *Show the N here*, so the owner can walk
 * the page full while PR 1's *Put it in* fills the development one record at a time (PR 3 fills it
 * in one press).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { LIEN_DESK_PATH } from '../lib/lien/lienDeskRoute'
import DevelopmentHouseIcon from '../components/icons/DevelopmentHouseIcon'
import { DevelopmentFeed } from '../components/developments/DevelopmentFeed'
import { HistoryLegendPress } from '../components/developments/HistoryLegendWindow'
import { DevelopmentPaintedMapsStrip } from '../components/paintedMap/JobPaintedMapsStrip'
import { SITE_SECRECY_ANCHOR, SITE_SECRECY_WORDS } from '../lib/addresses/siteSecrecy'
import { DevelopmentJumpStrip, DEVELOPMENT_JUMP_ANCHOR, DEVELOPMENT_PHONE_QUERY, type DevelopmentJumpKey, type DevelopmentLook } from '../components/developments/DevelopmentJumpStrip'
import { DevelopmentPieces } from '../components/developments/DevelopmentPieces'
import { SiteChangeOrdersList } from '../components/developments/SiteChangeOrdersList'
import { useChangeOrderRemind } from '../components/changeOrders/useChangeOrderRemind'
import { useOpenJobOnBill } from '../hooks/useOpenJobOnBill'
import { billItLineIds } from '../lib/changeOrders/changeOrderBilling'
import type { ChangeOrderPress, ContractChangeOrderLine } from '../lib/changeOrders/contractChangeOrders'
import { buildSiteChangeOrders, changeOrderCountCard, changeOrderHistoryLines, changeOrderTileWords, changeOrdersCardMeta, changeOrdersLookWords, pieceChangeOrderTags, siteGcDeskLines } from '../lib/developments/siteChangeOrders'
import type { PairingProps } from '../components/developments/DevelopmentPairCells'
import { DevelopmentBackfillSheet, type BackfillSheetValues } from '../components/developments/DevelopmentBackfillSheet'
import { DevelopmentGcContactSheet } from '../components/developments/DevelopmentGcContactSheet'
import { gcContactDoneWords, gcContactTargets, type GcContactValues } from '../lib/developments/gcContact'
import { putGcContactOnBids, restoreGcContacts } from '../lib/developments/gcContactWrites'
import { makeBidFromJob, undoBackfill } from '../lib/developments/backfillWrites'
import { hideFromBoardAgain, putAllInDevelopment, putBackOnBoard, putInDevelopment, takeOutOfDevelopment } from '../lib/developments/chipWrites'
import { putInConfirmRows, putInLabel, putInOutcomeWords, putInPreviewLines } from '../lib/developments/putIn'
import { askRow, askSentWords, askTitleForSitePlans, type AskDraft } from '../lib/developments/ask'
import { sendAsk } from '../lib/developments/askWrites'
import { DevelopmentAskSheet, type AskAboutOption, type AskPreset } from '../components/developments/DevelopmentAskSheet'
import { DevelopmentChipConfirm, type ChipConfirmRow } from '../components/developments/DevelopmentChipConfirm'
import { useJobFormModal } from '../contexts/JobFormModalContext'
import { useAuth } from '../hooks/useAuth'
import { DevelopmentSitePapers } from '../components/developments/DevelopmentSitePapers'
import { SiteAskPress } from '../components/developments/SiteAskPress'
import { SigningCodePress } from '../components/contracts/SigningCodePress'
import { PrintCodesSection } from '../components/contracts/PrintCodesSection'
import { SiteSecrecy } from '../components/jobs/SiteSecrecy'
import { DevelopmentPartsCard, type SitePlansWrites } from '../components/developments/DevelopmentPartsCard'
import { DevelopmentPlansByDate } from '../components/developments/DevelopmentPlansByDate'
import { PlansViewSwitch } from '../components/developments/PlansViewSwitch'
import { JobCardsProvider } from '../components/developments/JobChip'
import { jobHoverCardLookup } from '../lib/developments/jobHoverCard'
import { DevelopmentQuestionsLook } from '../components/developments/DevelopmentQuestionsLook'
import { Card, capStyle, FoldButton, money, shortDay, SmallButton, LinkButton } from '../components/developments/developmentPageBits'
import { DevelopmentCounts, type CountTileSpec } from '../components/developments/DevelopmentCounts'
import { buildCountTiles } from '../lib/developments/countTiles'
import { buildAtAddressCard, buildCountCard, type CountCard, type CountDoor, type CountFootDoor, type CountKey, type CountPress } from '../lib/developments/countCards'
import { DevelopmentNotInChips, type NotInChip } from '../components/developments/DevelopmentNotInChips'
import { DevelopmentMoney } from '../components/developments/DevelopmentMoney'
import { DevelopmentScoreboard } from '../components/developments/DevelopmentScoreboard'
import { DevelopmentTimeline, type SiteTimelineViewRead } from '../components/developments/DevelopmentTimeline'
import { assembleSiteTimelineJobs, overheadSinceWords, siteChargeEventsFromCostRows } from '../lib/developments/siteTimeline'
import { scoreboardPartGroups, scoreboardPeopleCut, scoreboardWindowRange, type ScoreboardCut, type ScoreboardWindowKey } from '../lib/developments/scoreboardCuts'
import { buildCostSummary, costSummaryPrintHtml } from '../lib/developments/costSummaryPrint'
import { openHtmlPrintWindow } from '../lib/jobsDocuments/printWindow'
import { OVERHEAD_POOL_FIRST_YMD } from '../lib/jobs/overheadAllocation'
import { useSiteTimeline } from '../hooks/useSiteTimeline'
import { useSiteValueEvents } from '../hooks/useSiteValueEvents'
import { ymdFromDateOnlyOrIso } from '../lib/jobChargesTimeline'
import { buildScoreboard, nextScoreboardSort, scoreboardColumnsFor, scoreboardMembers, SCOREBOARD_DEFAULT_SORT, type ScoreboardSort } from '../lib/developments/scoreboard'
import { useSiteCardHolders } from '../hooks/useSiteCardHolders'
import { useSiteLabor } from '../hooks/useSiteLabor'
import { useSiteOverhead } from '../hooks/useSiteOverhead'
import { buildSiteMoney, moneyLookWords, MONEY_SORT_LABELS, sortMoneyRows, unbilledTileWords, type MoneySortMode } from '../lib/developments/siteMoney'
import { developmentDoorFor, jobDoorClosedWords, OFFICE_READS_MONEY, OFFICE_READS_MONEY_CHIP } from '../lib/developments/readDoor'
import { isFolded, readFolds, readMoneySort, readMoneyView, readPlansView, readScoreboardCut, readScoreboardWindow, toggleFold, writeFolds, writeMoneySort, writeMoneyView, writePlansView, writeScoreboardCut, writeScoreboardWindow, type MoneyView, type PlansView } from '../lib/developments/devicePrefs'
import { calendarYmdInAppTzFromIso, todayYmdInAppTz } from '../utils/dateUtils'
import { foldSameDayRuns } from '../lib/developments/historyFolds'
import OfflineRetryPanel from '../components/OfflineRetryPanel'
import { useBidPreview } from '../contexts/BidPreviewModalContext'
import { useJobDetailModal } from '../contexts/JobDetailModalContext'
import { useLedgerPrefixMap } from '../contexts/LedgerDisplayPrefixContext'
import { useToastContext } from '../contexts/ToastContext'
import { useMatchMedia } from '../hooks/useMatchMedia'
import { fetchDevelopmentPage, readHistoryBodies, readHistoryBody, type DevelopmentPageData } from '../lib/developments/fetchDevelopmentPage'
import { bidMoney, bidStatusWord, bidUndecided, headCounts, NOBODY_ON_SITE_WORDS, onSiteNames, requestIsOpen, shadowBidIds, sharedAddressWords, sitePeople, withoutShadowBids, type MemberBid, type MemberJob, type MemberRequest, type Members } from '../lib/developments/overview'
import { buildPieceRows } from '../lib/developments/pieces'
import { buildPlansView, plansAskOnRecord, type PlanCarrier } from '../lib/developments/plans'
import { buildSitePlansView, sitePlansCountWords, sitePlansNeedWords } from '../lib/plans/sitePlans'
import { supabaseJobPlansIo, type SitePlansRead } from '../lib/plans/planSetsIo'
import { buildPlansByDate, plansByDateCrewNote, plansByDateUnsentWords, type PlansByDateClock, type PlansByDateInput } from '../lib/plans/plansByDate'
import { buildPlansByDateCards, type PbdCardAction } from '../lib/plans/plansByDateCards'
import { useConfirmDialog, usePromptDialog } from '../contexts/ConfirmDialogContext'
import { SHEET_COUNT_PROBLEM, sheetCountOf } from '../lib/plans/planSets'
import { BidScheduleSheet } from '../components/bids/BidScheduleSheet'
import { scheduleDraftOf, type BidScheduleColumns } from '../lib/bids/bidSchedule'
import { writeBidSchedule } from '../lib/bids/bidScheduleWrites'
import { moveLineForPaper, papersFromRows, type Paper } from '../lib/papers/papers'
import { canSeeSiteCosts } from '../lib/developments/siteCosts'
import { useSiteCosts } from '../hooks/useSiteCosts'
import { readIncludeAddress, readLastLooked, readNotThese, writeIncludeAddress, writeLastLooked, writeNotThese } from '../lib/developments/sinceYouLooked'
import { siteDropWords, suggestPairs, type PairSuggestion } from '../lib/developments/pairing'
import { markWonConfirm, markedWonBack, pairAllConfirm, pairConfirm, pairedAllBack, pairedWords, unpairConfirm, unpairedWords, type PairingConfirm } from '../lib/developments/pairingConfirm'
import { markBidsWon, pairJobToBid, pairMany, unmarkBidsWon, unpairJob, unpairMany } from '../lib/developments/pairingWrites'
import { batchOutcomeWords, countedLabel, pluralNoun } from '../lib/batchWords'
import { buildWhatChanged, filterChangeLines, placeSinceLine, type ChangeLine } from '../lib/developments/whatChanged'
import { aboutIsPiece, entryBodyIsHead, entryLine, mailLines, narrowLines, setLines, narrowedWords, onRecordNotes, withBodies, type HistoryChip, type HistoryDraft, type HistoryEntry, type HistoryPiece } from '../lib/developments/history'
import { keepHistoryEntry } from '../lib/developments/historyWrites'
import { DevelopmentHistoryChips, DevelopmentHistoryComposer } from '../components/developments/DevelopmentHistoryTools'
import { aboutGroups, aboutKeyOfPiece, aboutRows, type AboutGroup } from '../lib/developments/aboutPicker'
import { TakeoffPartSearchIcon } from '../components/icons/TakeoffPartSearchIcon'
import { EmptyState } from '../components/EmptyState'
import { DevelopmentLineWindow } from '../components/developments/DevelopmentLineWindow'
import { formatBidLedgerNumberLabel, formatJobLedgerNumberLabel, resolveBidLedgerPrefix, resolveJobLedgerPrefix } from '../lib/ledgerDisplayPrefixes'
import { labelJobsLedgerStatusForDashboard } from '../lib/jobsLedgerStatusPipeline'
import { extractContactFromCustomer } from '../lib/jobs/jobFormCustomerDisplay'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../lib/offlineRecoveryState'
import { telHrefFor } from '../lib/phoneContact'
import { formatErrorMessage } from '../utils/errorHandling'
import { canOpenMessages } from '../lib/gc/access'
import { gcDeskChangeOrderLines, gcDeskSeatFor } from '../lib/changeOrders/gcDeskChangeOrders'
import { changeOrdersHref } from '../lib/gc/changeOrdersLink'
import { useBidPlanSetsByBid } from '../hooks/useBidPlanSetsByBid'
import { threadHrefByKind } from '../lib/messages/customerThread'
import type { ContactKind } from '../lib/contacts/kernel'
import type { Database } from '../types/database'
import { DevelopmentPhotosLook } from '../components/developments/DevelopmentPhotosLook'
import { DevelopmentTripsCard } from '../components/developments/DevelopmentTripsCard'
import { DevelopmentScheduleCard } from '../components/developments/DevelopmentScheduleCard'
import { scoreboardTripCut } from '../lib/trips/tripScoreboardCut'
import SiteMaterialsReportModal from '../components/materials/SiteMaterialsReportModal'
import { useSitePhotos } from '../hooks/useSitePhotos'
import { useSiteTrips } from '../hooks/useSiteTrips'
import { useSiteIsFar } from '../hooks/useSiteIsFar'
import { useSiteStartChecks, type SiteStartJob } from '../hooks/useSiteStartChecks'
import { useLandOnLook } from '../hooks/useLandOnLook'
import { asksForTripsLook, DEVELOPMENT_LOOK_PARAM, tripIdAsked, tripRowAnchor, tripRowAsked } from '../lib/trips/jobTrips'
import { asksForMaterialsReport, withoutReport } from '../lib/materials/siteReportDoor'
import { plansByDateTrips } from '../lib/trips/tripLane'
import { photosCardMeta, photosLookWords } from '../lib/photos/sitePhotos'
import { tripHistoryLines } from '../lib/trips/tripHistory'
import { NO_TRIP_PEOPLE, tripOfRecord } from '../lib/trips/tripRecord'
import { tripsStripWords } from '../lib/trips/tripsLook'
import { scheduleLookWords } from '../lib/startChecks/startChecks'
import { siteContactName } from '../lib/startChecks/siteContact'
import { isOfficeRole } from '../lib/doorRoles'
import { foldPhotoBatches } from '../lib/developments/photoLines'


export default function DevelopmentPage() {
  const { id: developmentId = '' } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const phone = useMatchMedia(DEVELOPMENT_PHONE_QUERY)
  // The Money look's order and folds, and which looks are folded, remembered on the device.
  const [moneySort, setMoneySort] = useState<MoneySortMode>(() => readMoneySort(developmentId))
  // The Money look's view (v2.6407): where the money is, or the scoreboard; the device remembers it. The board's order is a look, forgotten on leaving.
  const [moneyView, setMoneyView] = useState<MoneyView>(() => readMoneyView(developmentId))
  const setMoneyViewMode = (view: MoneyView) => {
    setMoneyView(view)
    writeMoneyView(developmentId, view)
  }
  // The Plans look's view: the parts table, or the sets by date; the device remembers it.
  const [plansView, setPlansView] = useState<PlansView>(() => readPlansView(developmentId))
  const setPlansViewMode = (view: PlansView) => {
    setPlansView(view)
    writePlansView(developmentId, view)
  }
  const [scoreSort, setScoreSort] = useState<ScoreboardSort>(SCOREBOARD_DEFAULT_SORT)
  // The Scoreboard's cut and window (v2.6558, punch list #250 PR 4): the device remembers both.
  const [scoreCut, setScoreCut] = useState<ScoreboardCut>(() => readScoreboardCut(developmentId))
  const setScoreCutMode = (cut: ScoreboardCut) => {
    setScoreCut(cut)
    writeScoreboardCut(developmentId, cut)
  }
  const [scoreWindow, setScoreWindow] = useState<ScoreboardWindowKey>(() => readScoreboardWindow(developmentId))
  const setScoreWindowMode = (key: ScoreboardWindowKey) => {
    setScoreWindow(key)
    writeScoreboardWindow(developmentId, key)
  }
  const scoreWindowRange = useMemo(() => scoreboardWindowRange(scoreWindow, todayYmdInAppTz()), [scoreWindow])
  // The cost summary print's note (v2.6534): the costs still reading, or the window blocked.
  const [costPrintNote, setCostPrintNote] = useState<string | null>(null)
  const [moneyFolds, setMoneyFolds] = useState<ReadonlySet<string>>(() => readFolds(developmentId, 'money'))
  const [lookFolds, setLookFolds] = useState<ReadonlySet<string>>(() => readFolds(developmentId, 'looks'))
  const setMoneySortMode = (mode: MoneySortMode) => {
    setMoneySort(mode)
    writeMoneySort(developmentId, mode)
  }
  const toggleMoneyFold = (key: string, defaultFolded: boolean) =>
    setMoneyFolds((prev) => {
      const next = toggleFold(prev, key, defaultFolded)
      writeFolds(developmentId, 'money', next)
      return next
    })
  const toggleLook = (key: string) =>
    setLookFolds((prev) => {
      const next = toggleFold(prev, key, false)
      writeFolds(developmentId, 'looks', next)
      return next
    })
  const prefixes = useLedgerPrefixMap()
  const bidPreview = useBidPreview()
  const jobDetail = useJobDetailModal()
  const jobForm = useJobFormModal()
  const openJobOnBill = useOpenJobOnBill()
  const { user: authUser, role, loading: authLoading, profileName } = useAuth()
  // The reader's door (PR 6): the office reads every table and the money; an estimator reads the pieces through the definer read and sees no dollar and no Job window.
  const door = developmentDoorFor(role)
  // Who reads the mail tied to the site's bids and jobs, and gets its door: the roles that open Messages (v2.7479).
  const readsMail = canOpenMessages(role)
  // The reader's place on the GC desk (punch list #491, PR 6): the money team reads its change orders with their price, the rest of the GC office without, anyone else none.
  const gcDeskSeat = gcDeskSeatFor(role)
  // A set kept from a History line's window (punch list #368): the page reads again when the window closes, not under it.
  const [setsGen, setSetsGen] = useState(0)
  const keptFilesInWindow = useRef(false)
  const moneyShown = door === 'office'
  const { showToast, showActionToast } = useToastContext()

  const [data, setData] = useState<DevelopmentPageData | null>(null)
  const [failure, setFailure] = useState<OfflineRecoveryLastError | null>(null)
  const [loading, setLoading] = useState(true)
  // `?all=1` opens the page with the address matches drawn (a link the owner can share while the spike runs).
  const [includeAddress, setIncludeAddress] = useState(() => searchParams.get('all') === '1' || readIncludeAddress(developmentId))
  const [lastLooked, setLastLooked] = useState<string | null>(() => readLastLooked(developmentId))
  const [hideNotInIt, setHideNotInIt] = useState(false)
  const [pairMode, setPairMode] = useState(false)
  // The material location report (punch list #268): the site's cages and boxes on one paper, read when the window opens.
  const [reportOpen, setReportOpen] = useState(false)
  // `?report=materials` (punch list #330): the site's materials screen links here to print, and the window opens by itself for the office door.
  const reportAsked = asksForMaterialsReport(searchParams)
  useEffect(() => {
    if (reportAsked && moneyShown) setReportOpen(true)
  }, [reportAsked, moneyShown])
  // On close the mark leaves the address too (finding 325): it stayed, so a reload drew the paper again. A replace,
  // so Back still goes to the materials screen the person came from.
  const closeReport = () => {
    setReportOpen(false)
    const next = withoutReport(searchParams)
    if (next) setSearchParams(next, { replace: true })
  }
  const [olderOpen, setOlderOpen] = useState(false)
  const [feedQuery, setFeedQuery] = useState('')
  // The History look (the owner's pick A of history-mockup.html): the chips that narrow, the piece from a Pieces row, the whole of a long line, the composer's door, and the entries people keep (read with the page, a kept one prepended).
  const [histChip, setHistChip] = useState<HistoryChip>('all')
  const [histPiece, setHistPiece] = useState<HistoryPiece | null>(null)
  const [lineOpen, setLineOpen] = useState<ChangeLine | null>(null)
  const [writing, setWriting] = useState(false)
  // The composer folds by default (the owner, 2026-10-30): the stream reads first, *Write a line* opens the box.
  const [composing, setComposing] = useState(false)
  // Ask a question (PR 4): the window's preset from the press that opened it, and the send in flight.
  const [ask, setAsk] = useState<AskPreset | null>(null)
  const [asking, setAsking] = useState(false)
  const [keeping, setKeeping] = useState(false)
  const [kept, setKept] = useState<HistoryEntry[]>([])
  // The list reads each entry's first words (punch list #280, v2.6735); the whole bodies come once when a search is typed, since a search reads every word, and a kept line never changes, so a body read holds across reloads.
  const [bodies, setBodies] = useState<Map<string, string> | null>(null)
  const bodiesRead = useRef<'idle' | 'reading' | 'failed'>('idle')
  const entries = useMemo<HistoryEntry[]>(() => withBodies([...kept, ...(data?.historyEntries ?? [])], bodies), [kept, data, bodies])
  const searchingHeads = !!feedQuery.trim() && entries.some(entryBodyIsHead)
  useEffect(() => {
    if (!feedQuery.trim()) {
      // The box cleared: a read that failed may try again on the next search.
      if (bodiesRead.current === 'failed') bodiesRead.current = 'idle'
      return
    }
    if (!searchingHeads || !developmentId || bodiesRead.current !== 'idle') return
    bodiesRead.current = 'reading'
    let live = true
    readHistoryBodies(developmentId).then(
      (map) => {
        if (!live) return
        bodiesRead.current = 'idle'
        setBodies((prev) => (prev ? new Map([...prev, ...map]) : map))
      },
      (e) => {
        if (!live) return
        bodiesRead.current = 'failed'
        showToast(formatErrorMessage(e, 'The long lines could not be read whole, so the search reads their first words.'), 'error', 6000)
      },
    )
    return () => {
      live = false
      if (bodiesRead.current === 'reading') bodiesRead.current = 'idle'
    }
  }, [feedQuery, searchingHeads, developmentId, showToast])
  const [busy, setBusy] = useState(false)
  // A bump after the ask-everyone window closes, so Papers for this site reads what just went.
  const [papersLook, setPapersLook] = useState(0)
  // Whether secrecy is on for this site, as its block at the foot of the page read it. The head says so and leads there (finding 20).
  const [secrecyOn, setSecrecyOn] = useState(false)
  const [notThese, setNotThese] = useState<Set<string>>(() => readNotThese(developmentId))
  const [backfillJob, setBackfillJob] = useState<MemberJob | null>(null)
  // The GC contact sheet (the Gray Fox spike, 2026-11-02): the head's contact edited here, onto the site's bids.
  const [gcSheet, setGcSheet] = useState(false)
  const [chipConfirm, setChipConfirm] = useState<{ title: string; rows: ChipConfirmRow[]; preview: React.ReactNode; previewCaption: string; confirmLabel: string; onConfirm: () => void } | null>(null)
  const [nowMs] = useState(() => Date.now())

  const load = useCallback(async () => {
    // The door is known only once the role is: a read before that would take the overview door for the office.
    if (!developmentId || authLoading) return
    setLoading(true)
    setFailure(null)
    try {
      // The tied mail is read for the roles that open Messages, under the rows' own policies (v2.7479).
      setData(await fetchDevelopmentPage(developmentId, includeAddress, door, { mail: readsMail, gcDesk: gcDeskSeat }))
    } catch (e) {
      setFailure(recoveryFailureFromError(e, 'The development could not be read.'))
    } finally {
      setLoading(false)
    }
  }, [developmentId, includeAddress, authLoading, door, readsMail, gcDeskSeat])

  useEffect(() => {
    void load()
  }, [load])

  // The line's window closes; when a mail's files were kept as a set from it, the page reads again now, not under the window.
  const closeLineWindow = useCallback(() => {
    setLineOpen(null)
    if (!keptFilesInWindow.current) return
    keptFilesInWindow.current = false
    setSetsGen((g) => g + 1)
    void load()
  }, [load])

  const bidLabel = useCallback((b: MemberBid) => formatBidLedgerNumberLabel(resolveBidLedgerPrefix(b.service_type_id, prefixes), b.bid_number), [prefixes])
  const jobLabel = useCallback((j: MemberJob) => formatJobLedgerNumberLabel(resolveJobLedgerPrefix(j.service_type_id, prefixes), j.hcp_number, j.click_number), [prefixes])

  const shown: Members | null = useMemo(() => {
    if (!data) return null
    const members = includeAddress ? { bids: [...data.inIt.bids, ...data.atAddress.bids], jobs: [...data.inIt.jobs, ...data.atAddress.jobs] } : data.inIt
    const { lastActivityByBid } = buildBidEntryRecencyMaps(data.submissionEntries ?? [])
    return {...members, bids:members.bids.map(b=>({...b,lastEntry:lastActivityByBid[b.id]}))}
  }, [data, includeAddress])

  // The robot estimators' shadow bids (the Gray Fox spike, 2026-11-02): drawn in the table with a chip, left out of the head's people and the counts.
  const shadows = useMemo(() => (shown && data ? shadowBidIds(shown.bids, data.twinUserIds) : new Set<string>()), [shown, data])
  const counted: Members | null = useMemo(() => (shown && data ? withoutShadowBids(shown, data.twinUserIds) : null), [shown, data])
  const counts = useMemo(() => (counted && data ? headCounts(counted, data.requests, nowMs) : null), [counted, data, nowMs])
  const people = useMemo(() => (counted && data ? sitePeople({ members: counted, names: data.names, teamMembers: data.teamMembers, jobLabel }) : null), [counted, data, jobLabel])
  // The job chips' hover cards (v2.6353): the words for every job the page holds, the ones at the address too, from the rows it read; a chip asks by id, and nothing is fetched on a hover.
  const jobCardFor = useMemo(() => (shown && data ? jobHoverCardLookup([...shown.jobs, ...data.atAddress.jobs], { names: data.names, teamMembers: data.teamMembers, crewRead: new Set(shown.jobs.map((j) => j.id)), bids: [...shown.bids, ...data.atAddress.bids], jobLabel, bidLabel, stageLabel: labelJobsLedgerStatusForDashboard, money, shortDay, moneyShown }) : () => null), [shown, data, jobLabel, bidLabel, moneyShown])
  // The link-grouped view feeds the Jobs & bids table's Plans cell and History; the Plans look itself reads by part (v2.6302).
  const plans = useMemo(() => (shown && data ? buildPlansView({ members: shown, bidChanges: data.bidChanges, names: data.names, bidLabel, jobLabel }) : null), [shown, data, bidLabel, jobLabel])
  // The site's parts and their sets (punch list #239, PR 3): one read, again after every write.
  const siteIo = useMemo(() => supabaseJobPlansIo(), [])
  const [siteRead, setSiteRead] = useState<SitePlansRead | null>(null)
  const [sitePapers, setSitePapers] = useState<Paper[]>([])
  const [siteGen, setSiteGen] = useState(0)
  const developmentIdForParts = data?.development.id ?? null
  useEffect(() => {
    let live = true
    if (!developmentIdForParts) return
    siteIo.readSite(developmentIdForParts).then(
      async (r) => {
        if (!live) return
        setSiteRead(r)
        // The papers on the parts (the papers train), read beside the sets; a failed read leaves the column empty.
        try {
          const pr = await siteIo.readPapers(r.parts.map((p) => p.id))
          if (live) setSitePapers(papersFromRows(pr.rows, pr.requests))
        } catch {
          if (live) setSitePapers([])
        }
      },
      () => live && setSiteRead({ parts: [], sets: [], names: {} }),
    )
    return () => {
      live = false
    }
  }, [siteIo, developmentIdForParts, siteGen])
  const siteView = useMemo(
    () =>
      shown && siteRead
        ? buildSitePlansView({
            parts: siteRead.parts,
            sets: siteRead.sets,
            jobs: shown.jobs.map((j) => ({ id: j.id, label: jobLabel(j), plan_part_id: j.plan_part_id ?? null, kind: j.kind ?? null, hcp_number: j.hcp_number, click_number: j.click_number, bid_id: j.bid_id, revenue: j.revenue, status: j.status, billing_only: j.billing_only ?? null, name: j.job_name?.trim() || j.job_address?.trim() || null })),
            bids: shown.bids.map((b) => ({ id: b.id, label: bidLabel(b), plans_link: b.plans_link })),
          })
        : null,
    [shown, siteRead, jobLabel, bidLabel],
  )
  const canWritePlans = role === 'dev' || role === 'master_technician' || role === 'assistant' || role === 'controller' || role === 'estimator'
  const labelOfJobId = useCallback(
    (id: string) => {
      const j = shown?.jobs.find((x) => x.id === id)
      return j ? jobLabel(j) : 'the job'
    },
    [shown, jobLabel],
  )
  const siteWrites = useMemo<SitePlansWrites | undefined>(() => {
    if (!canWritePlans || !developmentIdForParts) return undefined
    const after = (fallback: string) => async (act: () => Promise<unknown>): Promise<boolean> => {
      try {
        await act()
        setSiteGen((n) => n + 1)
        return true
      } catch (e) {
        showToast(formatErrorMessage(e, fallback), 'error')
        return false
      }
    }
    return {
      addPart: (name) => after('The part did not save.')(() => siteIo.makeSitePart({ developmentId: developmentIdForParts, name, position: (siteRead?.parts.length ?? 0) + 1, userId: authUser?.id ?? null })),
      addSet: (partId, draft, makeCurrent, replacesSetId) => after('The set did not save.')(() => siteIo.addSet({ partId, draft, makeCurrent, replacesSetId, marksUpSetId: null, jobId: null, userId: authUser?.id ?? null })),
      buildFrom: (partId, setId) => after('The set did not switch.')(() => siteIo.makeCurrent(partId, setId, authUser?.id ?? null)),
      removeSet: (setId) => after('The set did not come off.')(() => siteIo.removeSet(setId)),
      removePaper: (setId) => after('The paper did not come off.')(() => siteIo.removeSet(setId)),
      // A paper onto another part (v2.6632): the row moves, then the site's History gets the line the trigger would not write.
      movePaper: async (paper, toPartId) => {
        const partName = (id: string) => siteRead?.parts.find((p) => p.id === id)?.name ?? 'a part'
        const ok = await after('The paper did not move.')(() => siteIo.movePaper(paper.id, toPartId))
        if (!ok) return false
        if (authUser?.id) {
          try {
            const entry = await keepHistoryEntry({ about: { kind: 'site' }, happenedAt: new Date().toISOString(), source: 'note', body: moveLineForPaper(paper, partName(paper.part_id), partName(toPartId)) }, developmentIdForParts, { userId: authUser.id, name: data?.names.get(authUser.id) ?? null })
            setKept((prev) => [entry, ...prev])
          } catch (e) {
            showToast(`The paper moved; its History line did not keep: ${formatErrorMessage(e)}`, 'error', 6000)
          }
        }
        return true
      },
      writeChanges: (setId, changes) => after('What changed did not save.')(() => siteIo.updateChanges(setId, changes)),
      changeLink: (setId, link) => after('The link did not save.')(() => siteIo.updateLink(setId, link)),
      // Many jobs onto one part (the Gray Fox spike, 2026-11-02): one write per job, the ones that will not take it named afterwards, the page read again.
      putJobsOnPart: async (partId, jobIds) => {
        const results = await Promise.allSettled(jobIds.map((id) => siteIo.pickPart(id, partId)))
        const failed = results.map((r, i) => (r.status === 'rejected' ? { id: jobIds[i]!, reason: formatErrorMessage(r.reason, 'the write did not take') } : null)).filter((x): x is { id: string; reason: string } => x !== null)
        const words = batchOutcomeWords({ verb: 'put on the part', past: 'put on the part', done: jobIds.length - failed.length, failed: failed.length, noun: 'job' })
        showToast(failed.length ? `${words.line} ${failed.map((f) => `${labelOfJobId(f.id)}: ${f.reason}`).join(' ')}` : words.line, words.tone, 7000)
        setSiteGen((n) => n + 1)
        void load()
        return failed.length < jobIds.length
      },
    }
  }, [canWritePlans, developmentIdForParts, siteIo, siteRead?.parts, authUser?.id, showToast, load, labelOfJobId, data?.names])
  // The jobs' costs for the Jobs & bids table (v2.6215): dev and controller read them, one batched read for the site.
  const shownJobIds = useMemo(() => (shown ? shown.jobs.map((j) => j.id) : []), [shown])
  // The addresses of the site's jobs and bids: a paper that names one of them is this development's paper (punch list #439).
  const siteAddresses = useMemo(() => (shown ? [...shown.jobs.map((j) => j.job_address ?? null), ...shown.bids.map((b) => b.address ?? null)] : []), [shown])
  const costsByJobId = useSiteCosts(shownJobIds, canSeeSiteCosts(role))
  // The Timeline is the finance seats' (v2.6493, punch list #257): a device that remembered it for another role opens on the money.
  const moneyViewShown: MoneyView = moneyView === 'timeline' && !canSeeSiteCosts(role) ? 'money' : moneyView
  // The scoreboard's reads (v2.6407): the clock for the office door, the day ledger for the finance seats, both only while that view is open; the Timeline reads the clock too.
  const scoreboardOpen = moneyShown && moneyViewShown === 'scoreboard'
  const timelineOpen = moneyShown && moneyViewShown === 'timeline'
  // The Plans look's By date view reads the clock's days too, for its crew lane, in the office door and only while it is open.
  const plansByDateOpen = plansView === 'date' && !isFolded(lookFolds, 'plans', false)
  // The Trips look (punch list #379): the site's trips, read in the office door. The look shows on a site with a trip or far from the shop, and while it is open it reads the clock's days too.
  const siteAddress = useMemo(() => (shown ? sharedAddressWords(shown) : null), [shown])
  const siteTrips = useSiteTrips({ developmentId, jobIds: shownJobIds, address: siteAddress, enabled: !!data && moneyShown })
  const tripsOpen = siteTrips.shows && !isFolded(lookFolds, 'trips', false)
  // `?look=trips` (punch list #379, PR 6): the Job window's line links here, and the page lands on its Trips look once it shows. The card of a trip's bar on Plans by date makes the same move.
  const goToTrips = useLandOnLook({ asked: asksForTripsLook(searchParams) && siteTrips.shows, askKey: tripIdAsked(searchParams) ?? 'look', targetId: tripRowAsked(searchParams), anchorId: DEVELOPMENT_JUMP_ANCHOR.trips, unfold: () => (isFolded(lookFolds, 'trips', false) ? toggleLook('trips') : undefined) })
  // The Schedule look (punch list #382, PR 5): every stage ahead on the site with what must be true before it. It reads
  // only the jobs this person is on the desk of, and shows only when one of them has a stage line. Who we ask is the GC's
  // contact on the bids, as the head names them. The site's distance is read only while its notice is on the default.
  const scheduleJobs = useMemo<SiteStartJob[]>(
    () => (shown ? shown.jobs.map((j) => ({ id: j.id, label: jobLabel(j), bidId: j.bid_id ?? null, address: j.job_address ?? null, part: siteRead?.parts.find((p) => p.id === (j.plan_part_id ?? null))?.name?.trim() || (j.job_name ?? '').trim() || jobLabel(j) })) : []),
    [shown, jobLabel, siteRead?.parts],
  )
  const [scheduleWantsFar, setScheduleWantsFar] = useState(false)
  const siteFar = useSiteIsFar(siteAddress, scheduleWantsFar)
  const siteStart = useSiteStartChecks({ developmentId: developmentId ?? '', jobs: scheduleJobs, contact: siteContactName({ gcContact: people?.gcContact?.name, siteGc: data?.gcCustomer?.name, siteCustomer: data?.customer?.name }), far: siteFar, enabled: !!data && !!developmentId, role, todayYmd: todayYmdInAppTz() })
  const scheduleNeedsFar = siteStart.shows && !siteStart.notice.own
  useEffect(() => {
    if (scheduleNeedsFar) setScheduleWantsFar(true)
  }, [scheduleNeedsFar])
  // `?look=schedule` lands the page on the look once it shows, as `?look=trips` does.
  useLandOnLook({ asked: searchParams.get(DEVELOPMENT_LOOK_PARAM) === 'schedule' && siteStart.shows, askKey: 'schedule', anchorId: DEVELOPMENT_JUMP_ANCHOR.schedule, unfold: () => (isFolded(lookFolds, 'schedule', false) ? toggleLook('schedule') : undefined) })
  // One trip, opened from its name on this page (a History line, a Plans by date card, a Scoreboard row): the look opens, the card opens the trip's row and the page lands on that row. `?trip=` asks the same from a link.
  const [tripOpen, setTripOpen] = useState<{ id: string; n: number } | null>(null)
  const openTrip = (id: string) => {
    setTripOpen({ id, n: Date.now() })
    goToTrips(tripRowAnchor(id))
  }
  const [tripAddSignal, setTripAddSignal] = useState(0)
  // How many runs of punches the Trips card says look like a trip (PR 5), for the strip's amber words.
  const [tripOffers, setTripOffers] = useState(0)
  const laborRead = useSiteLabor(shownJobIds, scoreboardOpen || timelineOpen || (moneyShown && plansByDateOpen) || tripsOpen)
  // By date: the site's sets, bids, work days and kept History lines against time; no money, so both doors draw it.
  const plansByDateClock: PlansByDateClock = !moneyShown ? 'closed' : !laborRead || laborRead.state === 'reading' ? 'reading' : laborRead.state === 'failed' ? 'failed' : laborRead.labor.daysKnown ? 'read' : 'closed'
  const plansByDateInput = useMemo<PlansByDateInput | null>(() => {
    if (!plansByDateOpen || !counted || !data || !siteRead) return null
    const labor = laborRead?.state === 'read' ? laborRead.labor : null
    const aboutWords = (a: { kind: string; id?: string }) => {
      if (a.kind === 'job') {
        const j = counted.jobs.find((x) => x.id === a.id)
        return j ? jobLabel(j) : null
      }
      if (a.kind === 'bid') {
        const b = counted.bids.find((x) => x.id === a.id)
        return b ? bidLabel(b) : null
      }
      return a.kind === 'customer' ? 'the customer' : null
    }
    return {
      parts: siteRead.parts,
      sets: siteRead.sets,
      bids: counted.bids.map((b) => ({ id: b.id, label: bidLabel(b), name: b.project_name, sent: b.bid_date_sent, plansDated: b.design_drawing_plan_date, outcome: b.outcome, outcomeAt: b.outcome_at, scheduleStart: b.schedule_start ?? null, scheduleEnd: b.schedule_end ?? null, scheduleNoEnd: b.schedule_open_ended === true })),
      jobs: counted.jobs.map((j) => {
        const days = new Set<string>()
        for (const person of labor?.byJobId.get(j.id)?.people ?? []) for (const d of person.byWorkDate ?? []) days.add(d.ymd)
        return { id: j.id, label: jobLabel(j), name: j.job_name?.trim() || j.job_address?.trim() || null, partId: j.plan_part_id ?? null, days: plansByDateClock === 'read' ? [...days] : null, firstWorkDay: j.first_work_date ?? null, lastWorkDay: j.last_work_date }
      }),
      history: data.historyEntries.map((h) => ({ id: h.id, happenedAt: h.happenedAt, source: h.source, body: h.body, byName: h.byName ?? h.agentLabel, about: aboutWords(h.about), bodyChars: h.bodyChars })),
      // The Trips lane (punch list #379, PR 6), only on a site with a trip; the trips are read for the office door alone.
      trips: siteTrips.records?.length ? plansByDateTrips(siteTrips.records, todayYmdInAppTz()) : undefined,
      names: siteRead.names,
      clock: plansByDateClock,
      today: todayYmdInAppTz(),
      toYmd: (raw) => ymdFromDateOnlyOrIso(raw, calendarYmdInAppTzFromIso),
    }
  }, [plansByDateOpen, counted, data, siteRead, laborRead, plansByDateClock, bidLabel, jobLabel, siteTrips.records])
  const plansByDate = useMemo(() => (plansByDateInput ? buildPlansByDate(plansByDateInput) : null), [plansByDateInput])
  // Every item's card: its details and the presses this reader has. A job opens for the office door only; anyone on the page can ask and keep a line.
  const plansByDateCards = useMemo(
    () => (plansByDateInput && plansByDate ? buildPlansByDateCards(plansByDateInput, plansByDate, { canWritePlans, canOpenJobs: moneyShown, canKeep: true, canAsk: true, canEditBids: canWritePlans }) : null),
    [plansByDateInput, plansByDate, canWritePlans, moneyShown],
  )
  // A bid's schedule, set from its card on the By date view: the bid whose window is open.
  const [scheduleFor, setScheduleFor] = useState<string | null>(null)
  // The By date view's *+ New set* lands on the parts table's own form.
  const [startSetOn, setStartSetOn] = useState<{ partId: string; nonce: number } | null>(null)
  const confirmDialog = useConfirmDialog()
  const promptDialog = usePromptDialog()
  const overheadRead = useSiteOverhead(shownJobIds, (scoreboardOpen || timelineOpen) && canSeeSiteCosts(role))
  // Who holds the card each counted charge went on (v2.6457): the card id alone out of each bank record, while the board is open.
  const cardTxIds = useMemo(() => (costsByJobId?.state === 'read' ? [...costsByJobId.byJobId.values()].flatMap((r) => r.breakdown.cardLines.map((l) => l.txId).filter((id): id is string => !!id)) : []), [costsByJobId])
  const cardHoldersRead = useSiteCardHolders(cardTxIds, scoreboardOpen && canSeeSiteCosts(role))
  // The window needs the clock's days (v2.6558): the man-hours fallback has none, so the window chips are not offered and the board stays whole-life.
  const scoreWindowOffered = laborRead?.state !== 'read' || laborRead.labor.daysKnown
  const scoreWindowApplied = scoreboardOpen && scoreWindowOffered ? scoreWindowRange : null
  // The dated charge events the window sums subs and parts from: the Timeline's own builder over the cost rows, only while a window is on; fuel is a card charge here, so no fuel read.
  const scoreEvents = useMemo(
    () => (scoreWindowApplied && costsByJobId?.state === 'read' && costsByJobId.rows ? siteChargeEventsFromCostRows(costsByJobId.rows, { fuelTxIds: new Set(), toYmd: (raw) => ymdFromDateOnlyOrIso(raw, calendarYmdInAppTzFromIso) }) : null),
    [scoreWindowApplied, costsByJobId],
  )
  // The Timeline's own read (v2.6493): the fuel split of the site's card charges, once the cost rows are in and only while the view is open.
  const timelineRead = useSiteTimeline(costsByJobId, timelineOpen)
  // The value line's percent events (v2.6499): the reports and the hand-set percents, one chunked read each, only while the view is open.
  const valueRead = useSiteValueEvents(shownJobIds, timelineOpen)
  // The Timeline's jobs: the cost rows the Costs column totals, the clock's days and the page's payments, in the Money look's order; nothing until the reads are in. A clock that would not read leaves team labor off and the chart says so.
  const timelineJobs = useMemo(() => {
    if (!timelineOpen || !counted || !data || costsByJobId?.state !== 'read' || !costsByJobId.rows || !laborRead || laborRead.state === 'reading' || timelineRead.state !== 'read') return null
    const siteMoneyNow = buildSiteMoney({ members: counted, invoices: data.invoices, names: data.names, teamMembers: data.teamMembers, jobLabel, paySpeed: data.paySpeed, payCalendars: data.payCalendars, acceptedByInvoice: data.acceptedByInvoice, todayYmd: todayYmdInAppTz() })
    const order = siteMoneyNow.sections.flatMap((s) => sortMoneyRows(s.rows, moneySort, s.key).map((r) => r.jobId))
    return assembleSiteTimelineJobs({
      jobIds: counted.jobs.map((j) => j.id),
      order,
      jobLabel: labelOfJobId,
      costs: costsByJobId.rows,
      labor: laborRead.state === 'read' ? laborRead.labor : null,
      payments: data.payments,
      fuelTxIds: timelineRead.fuelTxIds,
      toYmd: (raw) => ymdFromDateOnlyOrIso(raw, calendarYmdInAppTzFromIso),
      // The amber band (v2.6498): the day ledger lands after the lines, and the chart redraws with it.
      overhead: overheadRead.state === 'read' ? overheadRead.byJobId : null,
      // The value line (v2.6499): each job's percent events, its price and its own percent for the fallback, the site's bills for the paid rule.
      values: valueRead.state === 'read' ? valueRead.byJobId : null,
      jobRows: counted.jobs,
      invoices: data.invoices,
    })
  }, [timelineOpen, counted, data, costsByJobId, laborRead, timelineRead, overheadRead, valueRead, jobLabel, labelOfJobId, moneySort])
  const timelineView: SiteTimelineViewRead =
    costsByJobId?.state === 'failed'
      ? { state: 'failed', reason: costsByJobId.reason ?? 'the site’s costs did not read' }
      : timelineJobs
        ? {
            state: 'ready',
            jobs: timelineJobs,
            fuelKnown: timelineRead.state === 'read' && timelineRead.fuelKnown,
            teamLaborNote: laborRead?.state === 'failed' ? 'The clock’s rows did not read, so team labor is not on the chart.' : laborRead?.state === 'read' && !laborRead.labor.daysKnown ? 'Team labor is not dated for this reader, so it is not on the chart.' : null,
            overheadNote: overheadRead.state === 'reading' ? 'The overhead ledger is still reading. The amber band lands with it.' : overheadRead.state === 'failed' ? 'The overhead ledger did not read, so the amber band is not on the chart.' : null,
            overheadSinceLabel: overheadRead.state === 'read' ? overheadSinceWords(OVERHEAD_POOL_FIRST_YMD) : null,
            valueNote: valueRead.state === 'reading' ? 'The reports are still reading. The value line comes with them.' : valueRead.state === 'failed' ? `The reports did not read, so value created is not on the chart: ${valueRead.reason}` : null,
            siteName: data?.development.name ?? '',
            customerName: data?.customer?.name ?? null,
            printedBy: profileName ?? null,
          }
        : { state: 'reading' }
  // The site's photos (punch list #247): the census and the row, read once for the strip's sixth look and the Photos card.
  const shownBidIds = useMemo(() => (shown ? shown.bids.map((b) => b.id) : []), [shown])
  const sitePhotos = useSitePhotos({ jobIds: shownJobIds, bidIds: shownBidIds, enabled: !!data })
  useEffect(()=>{
    if (!data || searchParams.get('review')!=='parked') return
    setLookFolds(prev=>{const next=new Set(prev);next.delete('pieces');return next})
    const frame=requestAnimationFrame(()=>document.getElementById(DEVELOPMENT_JUMP_ANCHOR.pieces)?.scrollIntoView({block:'start'}))
    return ()=>cancelAnimationFrame(frame)
  },[searchParams,data])
  const pieces = useMemo(() => (shown && data && plans ? buildPieceRows({ members: shown, requests: data.requests, plans, customerName: data.customer?.name ?? null, nowMs }) : []), [shown, data, plans, nowMs])
  // The crews' photos as History lines (punch list #247, PR 2): the Photos look's rows, folded by job, person and hour.
  const photoLines = useMemo<ChangeLine[]>(
    () =>
      shown && data
        ? foldPhotoBatches(sitePhotos.rows, {
            job: (id) => {
              const j = shown.jobs.find((x) => x.id === id)
              return j ? { kind: 'job', id, label: `${jobLabel(j)} ${(j.job_name ?? '').trim()}`.trim() } : null
            },
            bid: (id) => {
              const b = shown.bids.find((x) => x.id === id)
              return b ? { kind: 'bid', id, label: `${bidLabel(b)} ${(b.project_name ?? '').trim()}`.trim() } : null
            },
            siteName: data.development.name,
          })
        : [],
    [shown, data, sitePhotos.rows, jobLabel, bidLabel],
  )
  // The mail tied to the site's bids and jobs in Messages (v2.7479): one line a mail, at its own time, with the door to its thread.
  const tiedMailLines = useMemo<ChangeLine[]>(
    () =>
      shown && data
        ? mailLines(data.tiedMail ?? [], {
            job: (id) => {
              const j = shown.jobs.find((x) => x.id === id)
              return j ? { kind: 'job', id, label: `${jobLabel(j)} ${(j.job_name ?? '').trim()}`.trim() } : null
            },
            bid: (id) => {
              const b = shown.bids.find((x) => x.id === id)
              return b ? { kind: 'bid', id, label: `${bidLabel(b)} ${(b.project_name ?? '').trim()}`.trim() } : null
            },
            contacts: data.mailContacts ?? [],
            names: data.names,
            // Job activity's own door for a tied line: the Messages page, or GC projects' Messages for a trade partner or an architect.
            threadHref: readsMail ? (kind, contactId, messageId) => threadHrefByKind((kind ?? 'customer') as ContactKind, contactId, messageId) : null,
            // The files on a bid's mail, for the press that keeps them as a set of plans (punch list #368).
            files: data.tiedMailFiles ?? [],
            bidShort: (id) => {
              const b = shown.bids.find((x) => x.id === id)
              return b ? bidLabel(b) : null
            },
          })
        : [],
    [shown, data, jobLabel, bidLabel, readsMail],
  )
  // A set of plans added to one of the site's bids draws its own line (punch list #368), however it was added.
  const bidSetsByBid = useBidPlanSetsByBid(shownBidIds, !!data, setsGen)
  const newSetLines = useMemo<ChangeLine[]>(
    () =>
      shown && data
        ? setLines([...bidSetsByBid.values()].flat(), {
            bid: (id) => {
              const b = shown.bids.find((x) => x.id === id)
              return b ? { kind: 'bid', id, label: `${bidLabel(b)} ${(b.project_name ?? '').trim()}`.trim() } : null
            },
            robotLink: (bidId) => shown.bids.find((x) => x.id === bidId)?.plans_link ?? null,
            fromMail: new Set((data.tiedMailFiles ?? []).map((f) => f.bid_plan_set_id).filter((id): id is string => !!id)),
            names: data.names,
          })
        : [],
    [shown, data, bidSetsByBid, bidLabel],
  )
  // A trip's lines in History (punch list #379): the day it leaves and the day it is back, read from its days.
  const tripLines = useMemo(() => (data && siteTrips.records ? tripHistoryLines({ trips: siteTrips.records.map((record) => ({ record, trip: tripOfRecord(record, NO_TRIP_PEOPLE) })), siteName: data.development.name, todayYmd: todayYmdInAppTz() }) : []), [data, siteTrips.records])
  // The site's change orders (punch list #491): one list for the card, the strip, the tile, the pieces' tags and History.
  // A row on a job says where its money stands (PR 8). Bill it opens the Job window, so it shows by the office door alone.
  const siteChangeOrders = useMemo(
    () => buildSiteChangeOrders({ members: shown ?? { bids: [], jobs: [] }, rows: data?.changeOrders ?? [], billing: data?.changeOrderBilling ?? null, canBill: door === 'office', bidLabel, jobLabel }),
    [shown, data, door, bidLabel, jobLabel],
  )
  // The amounts are for whoever reads the site's money: everyone else reads the row, its state and its days.
  const changeOrderMoney = canSeeSiteCosts(role)
  // The GC desk's change orders on the site's jobs (PR 6): a group of their own under the list, read only, each a door to the GC desk.
  const siteGcDesk = useMemo(
    () =>
      siteGcDeskLines({
        members: shown ?? { bids: [], jobs: [] },
        lines: gcDeskChangeOrderLines({ projects: data?.gcDeskChangeOrders?.projects ?? [], rows: data?.gcDeskChangeOrders?.rows ?? [], money: gcDeskSeat === 'money' }),
        jobLabel,
      }),
    [shown, data, jobLabel, gcDeskSeat],
  )
  const changeOrderLines = useMemo(() => changeOrderHistoryLines(siteChangeOrders, changeOrderMoney ? money : null), [siteChangeOrders, changeOrderMoney])
  const changeOrderTags = useMemo(() => pieceChangeOrderTags(siteChangeOrders, pieces), [siteChangeOrders, pieces])
  const changeOrderRemind = useChangeOrderRemind()
  const feed = useMemo<ChangeLine[]>(
    () =>
      shown && data
        ? buildWhatChanged({
            members: shown,
            requests: data.requests,
            submissionEntries: data.submissionEntries,
            bidChanges: data.bidChanges,
            statusEvents: data.statusEvents,
            invoices: data.invoices,
            payments: data.payments,
            threadNotes: data.threadNotes,
            bidNotes: data.bidNotes,
            entryLines: entries.map((e) =>
              entryLine(e, {
                site: data.development.name,
                job: (id) => {
                  const j = shown.jobs.find((x) => x.id === id)
                  return j ? { kind: 'job', id, label: `${jobLabel(j)} ${(j.job_name ?? '').trim()}`.trim() } : null
                },
                bid: (id) => {
                  const b = shown.bids.find((x) => x.id === id)
                  return b ? { kind: 'bid', id, label: `${bidLabel(b)} ${(b.project_name ?? '').trim()}`.trim() } : null
                },
                customer: (id) => (data.customer && data.customer.id === id ? data.customer.name : null),
              }),
            ),
            photoLines,
            mailLines: [...tiedMailLines, ...newSetLines, ...tripLines],
            changeOrderLines,
            customerContacts: data.customerContacts,
            customerNames: new Map(data.customers.map((c) => [c.id, c.name])),
            names: data.names,
            bidLabel,
            jobLabel,
            stageLabel: labelJobsLedgerStatusForDashboard,
            money,
            shortDay,
            siteName: data.development.name,
            nowMs,
          })
        : [],
    [shown, data, entries, photoLines, tiedMailLines, newSetLines, tripLines, changeOrderLines, bidLabel, jobLabel, nowMs],
  )
  const since = useMemo(() => placeSinceLine(feed, lastLooked), [feed, lastLooked])
  // What shows a trip (punch list #379, PR 5): the day of each History line that is not a trip's own.
  const tripHistoryDays = useMemo(() => feed.filter((l) => l.kind !== 'trip').map((l) => calendarYmdInAppTzFromIso(l.at)), [feed])
  // The runs fold (the Gray Fox spike, 2026-11-02): one act's many lines read as one with the count; a search sees every line.
  const feedShown = useMemo(() => {
    const narrowed = narrowLines(feed, histChip, histPiece)
    return feedQuery.trim() ? narrowed : foldSameDayRuns(narrowed, calendarYmdInAppTzFromIso)
  }, [feed, histChip, histPiece, feedQuery])
  const sinceShown = useMemo(() => placeSinceLine(feedShown, lastLooked), [feedShown, lastLooked])
  // The Plans question read back (PR 5): the open one, or the newest answered.
  const plansAsk = useMemo(() => (data ? plansAskOnRecord(data.requests, nowMs) : null), [data, nowMs])
  // The About picker's groups (v2.6205): the site, the pieces written about last, jobs and bids newest first, the customer.
  const historyGroups = useMemo<AboutGroup[]>(() => {
    if (!shown || !data) return []
    const customer = data.customer ? { id: data.customer.id, name: data.customer.name } : null
    return aboutGroups(aboutRows({ development: { name: data.development.name }, customer, jobs: shown.jobs, bids: shown.bids, jobLabel, bidLabel }), entries)
  }, [shown, data, entries, jobLabel, bidLabel])
  // The undated notes the records carry (the owner, mid-build: *all the job, bid, and customer comments along side it*), drawn under the chips.
  const onRecord = useMemo(() => (shown && data ? onRecordNotes(shown, data.customers, { bidLabel, jobLabel }) : []), [shown, data, bidLabel, jobLabel])
  const notInIt = useMemo(() => {
    const s = new Set<string>()
    for (const b of data?.atAddress.bids ?? []) s.add(`bid:${b.id}`)
    for (const j of data?.atAddress.jobs ?? []) s.add(`job:${j.id}`)
    return s
  }, [data])

  // Pair mode (the owner's ask): the unpaired bids and jobs among the rows shown, and the suggestions by name.
  const unpairedBids = useMemo(() => (shown ? shown.bids.filter((b) => !shown.jobs.some((j) => j.bid_id === b.id)) : []), [shown])
  const unpairedJobs = useMemo(() => (shown ? shown.jobs.filter((j) => !j.bid_id) : []), [shown])
  const suggestions = useMemo<PairSuggestion[]>(() => {
    if (!shown || !data) return []
    const drop = siteDropWords({ developmentName: data.development.name, address: sharedAddressWords(shown), customerName: data.customer?.name ?? null })
    return suggestPairs({ bids: unpairedBids, jobs: unpairedJobs, drop }).filter((s) => !notThese.has(`${s.bidId}:${s.jobId}`))
  }, [shown, data, unpairedBids, unpairedJobs, notThese])
  const wonCandidates = useMemo(() => (shown ? shown.bids.filter((b) => !b.outcome && shown.jobs.some((j) => j.bid_id === b.id)) : []), [shown])
  const pairedBids = useMemo(
    () => (shown ? shown.bids.filter((b) => shown.jobs.some((j) => j.bid_id === b.id)).map((b) => ({ bid: b, jobLabels: shown.jobs.filter((j) => j.bid_id === b.id).map(jobLabel) })) : []),
    [shown, jobLabel],
  )
  const hiddenJobIds = useMemo(() => new Set([...notThese].filter((k) => k.startsWith('nobid:')).map((k) => k.slice('nobid:'.length))), [notThese])

  const run = async (work: () => Promise<void>) => {
    setBusy(true)
    try {
      await work()
      await load()
    } catch (e) {
      showToast(formatErrorMessage(e, 'The change did not take.'), 'error')
    } finally {
      setBusy(false)
    }
  }
  const labelOfBid = (id: string) => {
    const b = shown?.bids.find((x) => x.id === id)
    return b ? bidLabel(b) : 'the bid'
  }
  const labelOfJob = (id: string) => {
    const j = shown?.jobs.find((x) => x.id === id)
    return j ? jobLabel(j) : 'the job'
  }
  // The pairing's writes (the pairing step): each opens a confirm window in the chips' shape first, and its toast carries the way back.
  const labels = { bidLabel, jobLabel }
  const jobsOfBid = (bidId: string) => shown?.jobs.filter((j) => j.bid_id === bidId) ?? []
  const previewBlock = (lines: string[], more: number) => (
    <div style={{ fontSize: '0.8rem', display: 'grid', gap: 2 }}>
      {lines.map((l) => (
        <div key={l}>{l}</div>
      ))}
      {more > 0 ? <div style={{ color: 'var(--text-faint)' }}>and {more} more</div> : null}
    </div>
  )
  const confirmThen = (w: PairingConfirm, work: () => Promise<void>) =>
    setChipConfirm({
      title: w.title,
      rows: w.rows,
      preview: previewBlock(w.previewLines, w.previewMore),
      previewCaption: w.previewCaption,
      confirmLabel: w.confirmLabel,
      onConfirm: () => {
        setChipConfirm(null)
        void run(work)
      },
    })
  const doPair = (bidId: string, jobId: string) => {
    if (!data || !shown) return
    const bid = shown.bids.find((x) => x.id === bidId)
    const job = shown.jobs.find((x) => x.id === jobId)
    if (!bid || !job) return
    const w = pairConfirm({ bid, job, bidJobs: jobsOfBid(bidId), suggestion: suggestions.find((s) => s.bidId === bidId && s.jobId === jobId) ?? null, customerName: data.customer?.name ?? null, developmentName: data.development.name, labels })
    confirmThen(w, async () => {
      await pairJobToBid(jobId, bidId)
      const t = pairedWords(bid, job, labels)
      showActionToast(t.line, {
        label: t.back,
        onClick: () =>
          void run(async () => {
            await unpairJob(jobId)
            showToast(t.undone, 'success')
          }),
      })
    })
  }
  const doPairAll = () => {
    if (!data || !shown) return
    const pairs = suggestions
      .map((s) => {
        const bid = unpairedBids.find((b) => b.id === s.bidId)
        const job = unpairedJobs.find((j) => j.id === s.jobId)
        return bid && job ? { bid, job, suggestion: s } : null
      })
      .filter((p): p is { bid: MemberBid; job: MemberJob; suggestion: PairSuggestion } => p !== null)
    if (pairs.length === 0) return
    const w = pairAllConfirm({ pairs, pairedNow: shown.jobs.filter((j) => !!j.bid_id).length, unpairedBids: unpairedBids.length, unpairedJobs: unpairedJobs.length, developmentName: data.development.name, labels })
    confirmThen(w, async () => {
      const r = await pairMany(pairs.map((p) => ({ jobId: p.job.id, bidId: p.bid.id })))
      const words = batchOutcomeWords({ verb: 'Pair', past: 'paired', done: r.done, failed: r.failed.length, noun: 'pair' })
      const line = r.failed.length ? `${words.line} ${r.failed.map((f) => `${labelOfJob(f.jobId)}: ${f.reason}`).join(' ')}` : words.line
      const took = pairs.filter((p) => !r.failed.some((f) => f.jobId === p.job.id)).map((p) => p.job.id)
      if (took.length === 0) {
        showToast(line, words.tone)
        return
      }
      const back = pairedAllBack(took.length)
      showActionToast(
        line,
        {
          label: back.back,
          onClick: () =>
            void run(async () => {
              const u = await unpairMany(took)
              const undone = batchOutcomeWords({ verb: 'unpair', past: 'unpaired', done: u.done, failed: u.failed.length, noun: 'pair' })
              showToast(u.failed.length ? `${undone.line} ${u.failed.map((f) => `${labelOfJob(f.jobId)}: ${f.reason}`).join(' ')}` : back.undone, undone.tone)
            }),
        },
        { type: words.tone },
      )
    })
  }
  const doUnpair = (jobId: string, bidId: string) => {
    if (!data || !shown) return
    const bid = shown.bids.find((x) => x.id === bidId)
    const job = shown.jobs.find((x) => x.id === jobId)
    if (!bid || !job) return
    const w = unpairConfirm({ bid, job, bidJobs: jobsOfBid(bidId), customerName: data.customer?.name ?? null, developmentName: data.development.name, labels })
    confirmThen(w, async () => {
      await unpairJob(jobId)
      const t = unpairedWords(bid, job, labels)
      showActionToast(t.line, {
        label: t.back,
        onClick: () =>
          void run(async () => {
            await pairJobToBid(jobId, bidId)
            showToast(t.undone, 'success')
          }),
      })
    })
  }
  const doMarkWon = () => {
    if (!data || !shown || wonCandidates.length === 0) return
    const bids = wonCandidates.map((b) => ({ bid: b, jobs: jobsOfBid(b.id) }))
    const w = markWonConfirm({ bids, wonNow: shown.bids.filter((b) => bidStatusWord(b) === 'won').length, undecidedNow: shown.bids.filter(bidUndecided).length, labels })
    confirmThen(w, async () => {
      const ids = bids.map((x) => x.bid.id)
      const r = await markBidsWon(ids)
      const words = batchOutcomeWords({ verb: 'mark won', past: 'marked', done: r.done, failed: r.failed.length, noun: ['bid won', 'bids won'] })
      const line = r.failed.length ? `${words.line} ${r.failed.map((f) => `${labelOfBid(f.bidId)}: ${f.reason}`).join(' ')}` : words.line
      const took = ids.filter((id) => !r.failed.some((f) => f.bidId === id))
      if (took.length === 0) {
        showToast(line, words.tone)
        return
      }
      const back = markedWonBack(took.length)
      showActionToast(
        line,
        {
          label: back.back,
          onClick: () =>
            void run(async () => {
              const u = await unmarkBidsWon(took)
              const undone = batchOutcomeWords({ verb: 'undo', past: 'undone', done: u.done, failed: u.failed.length, noun: 'bid' })
              showToast(u.failed.length ? `${undone.line} ${u.failed.map((f) => `${labelOfBid(f.bidId)}: ${f.reason}`).join(' ')}` : back.undone, undone.tone)
            }),
        },
        { type: words.tone },
      )
    })
  }
  const notTheseFor = (sug: PairSuggestion) => {
    const next = new Set(notThese)
    next.add(`${sug.bidId}:${sug.jobId}`)
    writeNotThese(developmentId, next)
    setNotThese(next)
  }
  const rememberNotThese = (keys: string[], toggle = false) => {
    const next = new Set(notThese)
    for (const k of keys) {
      if (toggle && next.has(k)) next.delete(k)
      else next.add(k)
    }
    writeNotThese(developmentId, next)
    setNotThese(next)
  }
  const doMakeBid = (job: MemberJob, v: BackfillSheetValues) =>
    void run(async () => {
      if (!authUser?.id || !data) throw new Error('Sign in first.')
      const made = await makeBidFromJob({
        jobId: job.id,
        jobLabel: jobLabel(job),
        projectName: v.projectName,
        address: job.job_address,
        customerId: job.customer_id,
        developmentId: job.development_id ?? data.development.id,
        serviceTypeId: job.service_type_id,
        estimatorId: job.account_manager_user_id ?? null,
        wonFor: v.wonFor,
        wonOn: v.wonOn,
        createdBy: authUser.id,
      })
      setBackfillJob(null)
      const label = made.bidNumber ? `${formatBidLedgerNumberLabel(resolveBidLedgerPrefix(job.service_type_id, prefixes), made.bidNumber)} ${v.projectName}` : v.projectName
      showActionToast(`Made ${label}${v.wonFor != null ? `, won for ${money(v.wonFor)}` : ''}, paired with ${jobLabel(job)}.`, {
        label: 'Undo',
        onClick: () =>
          void run(async () => {
            await undoBackfill(job.id, made.bidId)
            showToast(`Undone: ${label} is gone and ${jobLabel(job)} has no bid again.`, 'success')
          }),
      })
    })
  const doPutGcContact = (v: GcContactValues) => {
    if (!shown || !people) return
    const before = gcContactTargets(shown.bids, people.gcContact)
    if (before.length === 0) return
    setGcSheet(false)
    void run(async () => {
      const n = await putGcContactOnBids(
        before.map((b) => b.id),
        v,
      )
      showActionToast(gcContactDoneWords(v.name, n), {
        label: 'Put it back',
        onClick: () =>
          void run(async () => {
            await restoreGcContacts(before)
            showToast(`The GC contact is as it was on ${before.length} ${before.length === 1 ? 'bid' : 'bids'}.`, 'success')
          }),
      })
    })
  }
  const doMakeJob = (bid: MemberBid) => {
    if (!jobForm) return
    jobForm.openNewJob({ prefillBidId: bid.id, onSaved: () => void load() })
  }
  const pieceWords = (kind: 'bid' | 'job', id: string): string => {
    if (kind === 'bid') {
      const b = shown?.bids.find((x) => x.id === id)
      return b ? `${bidLabel(b)} ${(b.project_name ?? '').trim()}`.trim() : 'the bid'
    }
    const j = shown?.jobs.find((x) => x.id === id)
    return j ? `${jobLabel(j)} ${(j.job_name ?? '').trim()}`.trim() : 'the job'
  }
  const houseLine = (name: string) => (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--text-muted)', fontSize: '0.82rem' }}>
      <DevelopmentHouseIcon size={12} /> {name}
    </span>
  )
  const doPutIn = (kind: 'bid' | 'job', id: string) => {
    if (!data || !shown) return
    const name = data.development.name
    const words = pieceWords(kind, id)
    const customer = data.customer?.name ?? '—'
    const rows: ChipConfirmRow[] = []
    let preview: React.ReactNode = null
    if (kind === 'job') {
      const j = shown.jobs.find((x) => x.id === id)
      if (!j) return
      rows.push(
        { label: 'Development', before: '—', after: name, changes: true },
        { label: 'Customer', before: (j.customer_name ?? customer).trim() || '—', after: null, changes: false },
        { label: 'Address', before: (j.job_address ?? '').trim() || '—', after: null, changes: false },
        { label: 'Stage', before: labelJobsLedgerStatusForDashboard(j.status), after: null, changes: false },
        { label: 'Revenue', before: j.revenue ? money(j.revenue) : '$0', after: null, changes: false },
        { label: 'Pipeline house filter', before: `${data.inIt.jobs.length} ${pluralNoun('job', data.inIt.jobs.length)}`, after: `${data.inIt.jobs.length + 1} ${pluralNoun('job', data.inIt.jobs.length + 1)}`, changes: true },
      )
      preview = (
        <div>
          <div>
            <span style={{ color: 'var(--text-link)', fontWeight: 700 }}>{jobLabel(j)}</span> <strong>{(j.job_name ?? '').trim()}</strong>
            {(j.customer_name ?? '').trim() || data.customer?.name ? <span style={{ color: 'var(--text-muted)' }}> · {(j.customer_name ?? '').trim() || data.customer?.name}</span> : null}
          </div>
          {houseLine(name)}
        </div>
      )
    } else {
      const b = shown.bids.find((x) => x.id === id)
      if (!b) return
      const value = bidMoney(b)
      rows.push(
        { label: 'Development', before: '—', after: name, changes: true },
        { label: 'Customer', before: customer, after: null, changes: false },
        { label: 'Address', before: (b.address ?? '').trim() || '—', after: null, changes: false },
        { label: 'Status', before: bidStatusWord(b), after: null, changes: false },
        { label: 'Price', before: value != null ? money(value) : 'no price yet', after: null, changes: false },
        { label: 'Bid Board house filter', before: `${data.inIt.bids.length} ${pluralNoun('bid', data.inIt.bids.length)}`, after: `${data.inIt.bids.length + 1} ${pluralNoun('bid', data.inIt.bids.length + 1)}`, changes: true },
      )
      preview = (
        <div>
          <div>
            <span style={{ color: 'var(--text-link)', fontWeight: 700 }}>{bidLabel(b)}</span> <strong>{(b.project_name ?? '').trim()}</strong>
          </div>
          {houseLine(name)}
        </div>
      )
    }
    setChipConfirm({
      title: `Put ${words} in ${name}?`,
      rows,
      preview,
      previewCaption: kind === 'job' ? 'As it will read on the Pipeline and the Job window' : 'As it will read on the Bid Board and the Bid window',
      confirmLabel: `Put it in ${name}`,
      onConfirm: () => {
        setChipConfirm(null)
        void run(async () => {
          await putInDevelopment(kind, id, data.development.id)
          showActionToast(`Put ${words} in ${name}.`, {
            label: 'Take it out',
            onClick: () =>
              void run(async () => {
                await takeOutOfDevelopment(kind, id)
                showToast(`${words} is out of ${name} again.`, 'success')
              }),
          })
        })
      },
    })
  }
  // Put the N in (PR 3): the window shows the counts now and after and the pieces, then one transaction.
  const doPutAllIn = () => {
    if (!data) return
    const name = data.development.name
    const at = data.atAddress
    const rows = putInConfirmRows({ atAddress: at, inIt: data.inIt, name, address: address ?? null, customerName: data.customer?.name ?? null })
    const preview = putInPreviewLines(at, { bidLabel, jobLabel })
    setChipConfirm({
      title: putInLabel(at, name),
      rows: rows.map((r) => ({ label: r.label, before: r.before, after: r.after, changes: r.changes })),
      preview: previewBlock(preview.lines, preview.more),
      previewCaption: 'The jobs and bids that go in',
      confirmLabel: putInLabel(at, name),
      onConfirm: () => {
        setChipConfirm(null)
        void run(async () => {
          const moved = await putAllInDevelopment(data.development.id, at.bids.map((b) => b.id), at.jobs.map((j) => j.id))
          showToast(putInOutcomeWords(moved, { bids: at.bids.length, jobs: at.jobs.length }, name), moved.bids + moved.jobs > 0 ? 'success' : 'info', 7000)
        })
      },
    })
  }
  const doPutBackOnBoard = (bid: MemberBid) => {
    if (!data) return
    const words = pieceWords('bid', bid.id)
    const name = data.development.name
    const value = bidMoney(bid)
    const inIt = bid.development_id === data.development.id
    const rows: ChipConfirmRow[] = [
      { label: 'Board', before: bid.working_board_archived_at ? `archived ${shortDay(bid.working_board_archived_at)}` : 'archived', after: 'Unsent/Working · its column', changes: true },
      { label: 'Sent', before: bid.bid_date_sent ? shortDay(bid.bid_date_sent) : '—', after: null, changes: false },
      { label: 'Outcome', before: bid.outcome ?? '—', after: null, changes: false },
      { label: 'Price', before: value != null ? money(value) : 'no price yet', after: null, changes: false },
      { label: 'Development', before: inIt ? name : `not in ${name}`, after: null, changes: false },
    ]
    const at = bid.working_board_archived_at
    const by = bid.working_board_archived_by ?? null
    setChipConfirm({
      title: `Put ${words} back on the board?`,
      rows,
      preview: (
        <div style={{ display: 'inline-block', border: '1px solid var(--border)', borderRadius: 6, padding: '6px 8px', background: 'var(--surface)', minWidth: 220, fontSize: '0.84rem' }}>
          <span style={{ color: 'var(--text-link)', fontWeight: 700 }}>{bidLabel(bid)}</span> · <strong>{(bid.project_name ?? '').trim()}</strong>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.76rem' }}>{(bid.address ?? '').trim()}</div>
        </div>
      ),
      previewCaption: 'As it will read on the Unsent/Working board',
      confirmLabel: 'Put it back on the board',
      onConfirm: () => {
        setChipConfirm(null)
        void run(async () => {
          await putBackOnBoard(bid.id)
          showActionToast(`${words} is back on the Unsent/Working board.`, {
            label: 'Hide it again',
            onClick: () =>
              void run(async () => {
                if (!at) return
                await hideFromBoardAgain(bid.id, at, by)
                showToast(`${words} is archived again.`, 'success')
              }),
          })
        })
      },
    })
  }
  const pairing: PairingProps = {
    on: pairMode,
    suggestions,
    unpairedBids,
    unpairedJobs,
    pairedBids,
    busy,
    onPair: doPair,
    onUnpair: doUnpair,
    onNotThese: notTheseFor,
    onNoBid: (jobId) => rememberNotThese([`nobid:${jobId}`], true),
    hiddenJobIds,
    onPairAll: doPairAll,
    onNotAll: () => rememberNotThese(suggestions.map((s) => `${s.bidId}:${s.jobId}`)),
    onMakeBid: (job) => setBackfillJob(job),
    onMakeJob: doMakeJob,
  }

  const openBid = useCallback((bidId: string) => bidPreview?.openBidPreview(bidId), [bidPreview])
  // The Job window reads jobs_ledger itself, so for the overview door a job's number says where the job opens instead.
  const openJob = useCallback(
    (jobId: string) => {
      if (door === 'office') {
        jobDetail?.openJobDetail({ jobId })
        return
      }
      const j = shown?.jobs.find((x) => x.id === jobId)
      showToast(jobDoorClosedWords(j ? jobLabel(j) : 'The job'), 'info', 6000)
    },
    [door, jobDetail, shown, jobLabel, showToast],
  )
  const openAbout = useCallback(
    (about: ChangeLine['about']) => {
      if (about.kind === 'bid' && about.id) openBid(about.id)
      else if (about.kind === 'job' && about.id) openJob(about.id)
    },
    [openBid, openJob],
  )
  const openCarrier = useCallback((c: PlanCarrier) => (c.kind === 'bid' ? openBid(c.id) : openJob(c.id)), [openBid, openJob])
  const requestAbout = useCallback(
    (r: MemberRequest): string => {
      const b = r.bid_id ? shown?.bids.find((x) => x.id === r.bid_id) : null
      const j = r.job_ledger_id ? shown?.jobs.find((x) => x.id === r.job_ledger_id) : null
      if (b) return `${bidLabel(b)} ${(b.project_name ?? '').trim()}`.trim()
      if (j) return `${jobLabel(j)} ${(j.job_name ?? '').trim()}`.trim()
      return data?.development.name ?? 'the site'
    },
    [shown, data, bidLabel, jobLabel],
  )

  const markLooked = () => {
    const iso = new Date().toISOString()
    writeLastLooked(developmentId, iso)
    setLastLooked(iso)
  }
  const toggleInclude = () => {
    const next = !includeAddress
    writeIncludeAddress(developmentId, next)
    setIncludeAddress(next)
  }
  const openAsk = (preset: AskPreset = {}) => setAsk(preset)
  const askOptions: AskAboutOption[] = [
    { key: 'site', label: `🏠 ${data?.development.name ?? ''}`, about: { kind: 'site' }, group: 'site' },
    ...(shown?.jobs ?? []).map((j) => ({ key: `job:${j.id}`, label: `${jobLabel(j)} ${(j.job_name ?? '').trim()}`.trim(), about: { kind: 'job' as const, id: j.id, label: `${jobLabel(j)} ${(j.job_name ?? '').trim()}`.trim() }, group: 'jobs' as const })),
    ...(shown?.bids ?? []).map((b) => ({ key: `bid:${b.id}`, label: `${bidLabel(b)} ${(b.project_name ?? '').trim()}`.trim(), about: { kind: 'bid' as const, id: b.id, label: `${bidLabel(b)} ${(b.project_name ?? '').trim()}`.trim() }, group: 'bids' as const })),
  ]
  // The send: the lane's own row with one reference, the lane's push, the page read again; a failure names its reason.
  const sendAskDraft = async (draft: AskDraft): Promise<boolean> => {
    if (!authUser?.id || !data) {
      showToast('Sign in first.', 'error', 5000)
      return false
    }
    setAsking(true)
    try {
      const out = await sendAsk(draft.lane, askRow(draft, developmentId, data.development.name, authUser.id))
      showToast(out.pushed ? askSentWords(draft, data.development.name) : `${askSentWords(draft, data.development.name)} The push did not go: ${out.pushError ?? 'no reason given'}.`, out.pushed ? 'success' : 'warning', 7000)
      await load()
      return true
    } catch (e) {
      showToast(`Not asked: ${formatErrorMessage(e)}`, 'error', 6000)
      return false
    } finally {
      setAsking(false)
    }
  }

  if (!developmentId) return <EmptyState main="This link names no development." next={{ label: 'Pipeline', to: '/jobs?tab=stages' }} tail="has every job with its development." />
  if (failure) {
    return (
      <div style={{ padding: '1rem 0' }}>
        <OfflineRetryPanel failure={failure} onRetry={() => void load()} idempotent surface="development-page" />
      </div>
    )
  }
  if (loading && !data) return <p style={{ color: 'var(--text-muted)', padding: '1rem 0' }}>Reading the site…</p>
  if (!data || !shown || !counted || !counts || !people || !plans) return null

  const dev = data.development
  const customerRow = data.customer as (Database['public']['Tables']['customers']['Row'] & { contact_info: unknown }) | null
  const contact = customerRow ? extractContactFromCustomer(customerRow as Database['public']['Tables']['customers']['Row']) : { phone: '', email: '' }
  const address = sharedAddressWords(shown)
  const atAddress = data.atAddress
  const atAddressTotal = atAddress.bids.length + atAddress.jobs.length
  const whoIsThis = data.gcCustomer?.name ?? data.customer?.name ?? null
  const openQuestions = data.requests.filter(requestIsOpen).length
  // The Money look: the site's band and the live jobs in stage sections, from the same rows.
  const siteMoney = buildSiteMoney({ members: counted, invoices: data.invoices, names: data.names, teamMembers: data.teamMembers, jobLabel, paySpeed: data.paySpeed, payCalendars: data.payCalendars, acceptedByInvoice: data.acceptedByInvoice, todayYmd: todayYmdInAppTz() })
  const moneyWords = moneyLookWords(siteMoney, money)
  // The scoreboard (v2.6407): the same members the Money look reads, the nine measures, the site's totals as the column heads.
  const scoreboardWhole = buildScoreboard({ jobs: counted.jobs, invoices: data.invoices, jobLabel, labor: laborRead, costs: costsByJobId, overhead: overheadRead, sort: scoreSort })
  // With a window on (v2.6558) the board is cut to its days; the print keeps the whole life, as its heading says.
  const scoreboard = scoreWindowApplied ? buildScoreboard({ jobs: counted.jobs, invoices: data.invoices, jobLabel, labor: laborRead, costs: costsByJobId, overhead: overheadRead, sort: scoreSort, window: scoreWindowApplied, chargeEvents: scoreEvents }) : scoreboardWhole
  // The cut by trip (punch list #379, PR 8) is offered only on a site with a trip; a device that remembered it elsewhere reads by job.
  const tripCutOffered = (siteTrips.records?.length ?? 0) > 0
  const scoreboardCuts = {
    cut: scoreCut === 'trip' && !tripCutOffered ? 'job' : scoreCut,
    onCut: setScoreCutMode,
    window: scoreWindow,
    onWindow: setScoreWindowMode,
    windowOffered: scoreWindowOffered,
    parts: scoreCut === 'part' ? scoreboardPartGroups(scoreboard, new Map(counted.jobs.map((j) => [j.id, j.plan_part_id ?? null])), siteRead?.parts ?? []) : null,
    people: scoreCut === 'person' ? scoreboardPeopleCut({ model: scoreboard, labor: laborRead, seesCosts: canSeeSiteCosts(role), viewer: { userId: authUser?.id ?? null, name: profileName ?? null }, sort: scoreSort }) : null,
    tripOffered: tripCutOffered,
    onOpenTrip: openTrip,
    trips: scoreCut === 'trip' && tripCutOffered ? scoreboardTripCut({ model: scoreboard, labor: laborRead, records: siteTrips.records, roster: siteTrips.roster, costs: costsByJobId, seesCosts: canSeeSiteCosts(role), todayYmd: todayYmdInAppTz(), toYmd: (raw) => ymdFromDateOnlyOrIso(raw, calendarYmdInAppTzFromIso) }) : null,
  }
  // The head's bid count leaves a robot's shadow bid out, as the tiles do (v2.6378).
  const scoreboardHead = {
    name: dev.name,
    line: `${data.customer?.name ? `${data.customer.name} · ` : ''}${counted.jobs.length} ${counted.jobs.length === 1 ? 'job' : 'jobs'}, ${scoreboard.rows.length} with ${canSeeSiteCosts(role) ? 'money' : 'work'} on ${scoreboard.rows.length === 1 ? 'it' : 'them'} · ${counted.bids.length} ${counted.bids.length === 1 ? 'bid' : 'bids'}`,
    small:
      [
        siteMoney.band.left > 0 ? `${money(siteMoney.band.left)} left to collect` : null,
        scoreboard.people > 0 ? `${scoreboard.people} ${scoreboard.people === 1 ? 'person' : 'people'} on it` : null,
        canSeeSiteCosts(role) ? 'overhead from the day the pool began' : null,
      ]
        .filter(Boolean)
        .join(' · ') || null,
  }
  // The cost summary print (v2.6534): the board's figures and the rows behind them, on paper, the way the Timeline prints.
  const printCostSummary = () => {
    if (costsByJobId?.state !== 'read' || !costsByJobId.rows) {
      setCostPrintNote(costsByJobId?.state === 'failed' ? `The costs did not read, so there is nothing to print: ${costsByJobId.reason ?? 'the site’s costs did not read'}` : 'The costs are still reading. Press again once the board is in.')
      return
    }
    const html = costSummaryPrintHtml(
      buildCostSummary({
        model: scoreboardWhole,
        costs: costsByJobId,
        labor: laborRead,
        overhead: overheadRead,
        head: {
          siteName: dev.name,
          line: scoreboardHead.line,
          small: scoreboardHead.small,
          printedAt: new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }),
          printedBy: profileName ?? null,
        },
        jobLabelOf: labelOfJobId,
        toYmd: calendarYmdInAppTzFromIso,
        overheadSince: overheadRead.state === 'read' ? overheadSinceWords(OVERHEAD_POOL_FIRST_YMD) : null,
      }),
    )
    setCostPrintNote(openHtmlPrintWindow(html) ? null : 'The print window was blocked. Allow pop-ups for this site and press again.')
  }
  // The fifth tile earns its place (the Gray Fox spike, 2026-11-02): with no bill open it says what is not yet billed.
  const unbilled = moneyShown ? unbilledTileWords(siteMoney, counts.openOnBillsUsd, money) : null

  // The strip's six looks: the plain count with its noun, and in amber what in it needs the leader.
  const parkedPieces = pieces.filter(r=>r.parked).length
  const activePieces = pieces.filter((r) => !r.done && !r.archived && !r.parked).length
  const archivedPieces = pieces.filter((r) => r.archived).length
  const looks: Record<DevelopmentJumpKey, DevelopmentLook> & { changeOrders?: DevelopmentLook; trips?: DevelopmentLook; schedule?: DevelopmentLook } = {
    changed: { n: since.newCount, count: `${since.newCount} new`, need: since.newCount > 0 ? `${since.newCount} new` : null },
    pieces: { n: activePieces, count: String(activePieces), need: suggestions.length > 0 ? `${suggestions.length} likely ${suggestions.length === 1 ? 'pair' : 'pairs'}` : null },
    money: moneyShown ? { n: siteMoney.band.jobs, count: moneyWords.count, need: moneyWords.need } : { n: 0, count: OFFICE_READS_MONEY_CHIP, need: null },
    plans: siteView ? { n: siteView.setCount, count: sitePlansCountWords(siteView), need: sitePlansNeedWords(siteView) } : { n: 0, count: '…', need: null },
    questions: {
      n: data.requests.length,
      count: openQuestions > 0 && openQuestions === data.requests.length ? `${openQuestions} waiting` : String(data.requests.length),
      need: openQuestions > 0 ? `${openQuestions} waiting` : null,
    },
    photos: photosLookWords(sitePhotos.census, door),
    // Change orders, only on a site with one (punch list #491): the strip draws it after Jobs & bids.
    ...(siteChangeOrders.counts.total > 0 || siteGcDesk.lines.length > 0 ? { changeOrders: changeOrdersLookWords(siteChangeOrders.counts, siteGcDesk.lines.length) } : {}),
    // The seventh look, only on a site with a trip or far from the shop.
    ...(siteTrips.shows ? { trips: tripsStripWords(siteTrips.records ?? [], todayYmdInAppTz(), tripOffers) } : {}),
    // Schedule, only on a site with a stage line this person is on the desk of.
    ...(siteStart.shows ? { schedule: scheduleLookWords(siteStart.stages.map((s) => s.stage), siteStart.site, todayYmdInAppTz()) } : {}),
  }

  // The newest bid: where the GC contact and the estimator live when the head has none (the owner, 2026-10-28: *do all 8*, item 4).
  const newestBid = [...shown.bids].sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))[0] ?? null
  // The counts' cards (the owner's pick A): what each tile holds, from the same rows the counts read.
  const cardInputs = { members: counted, atAddress: includeAddress ? { bids: [], jobs: [] } : atAddress, requests: data.requests, names: data.names, teamMembers: data.teamMembers, bidLabel, jobLabel, stageLabel: labelJobsLedgerStatusForDashboard, money, shortDay, nowMs: Date.now(), siteName: dev.name, reader: door }
  const cards: Record<CountKey, CountCard> = {
    waiting: buildCountCard('waiting', cardInputs),
    bids: buildCountCard('bids', cardInputs),
    jobs: buildCountCard('jobs', cardInputs),
    bidUndecided: buildCountCard('bidUndecided', cardInputs),
    openOnBills: buildCountCard('openOnBills', cardInputs),
    changeOrders: changeOrderCountCard(siteChangeOrders, changeOrderMoney ? money : null),
  }
  // The office's five; the overview door's three, with no dollar in them (`countTiles.ts`, which the Development window reads too).
  const tiles: CountTileSpec[] = buildCountTiles({ counts, unbilled, door, money, changeOrders: changeOrderTileWords(siteChangeOrders.counts) })
  // Each look folds to one line that says what its strip chip says.
  const foldFor = (key: DevelopmentJumpKey, line: string) => ({ open: !isFolded(lookFolds, key, false), onToggle: () => toggleLook(key), line })
  const lineOf = (look: DevelopmentLook) => (look.need && look.need !== look.count ? `${look.count} · ${look.need}` : look.need ?? look.count)
  const moneyLine = siteMoney.band.jobs
    ? `${siteMoney.band.pct != null ? `${siteMoney.band.pct}% done · ` : ''}${money(siteMoney.band.value)} · ${money(siteMoney.band.left)} left${siteMoney.band.pastDue ? ` · ${siteMoney.band.pastDue} past due` : ''}`
    : 'no job yet'
  const goToQuestions = () => document.getElementById(DEVELOPMENT_JUMP_ANCHOR.questions)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  // A press on one of the By date view's cards (punch list #367). Every act is one the page already has; the card only reaches it.
  const showPartRow = (partId: string) => window.setTimeout(() => document.querySelector(`[data-testid="site-part-${partId}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80)
  const scheduleBid = scheduleFor ? (shown.bids.find((b) => b.id === scheduleFor) ?? null) : null
  const saveSchedule = async (bidId: string, columns: BidScheduleColumns) => {
    setBusy(true)
    try {
      await writeBidSchedule(bidId, columns)
      setScheduleFor(null)
      showToast(columns.schedule_start ? 'The schedule is saved.' : 'The schedule is removed.', 'success')
      await load()
    } catch (e) {
      showToast(formatErrorMessage(e, 'The schedule did not save.'), 'error')
    } finally {
      setBusy(false)
    }
  }
  const actOnPlansByDate = async (a: PbdCardAction) => {
    if (a.kind === 'open-bid') openBid(a.bidId)
    else if (a.kind === 'open-job') openJob(a.jobId)
    else if (a.kind === 'ask') openAsk({ lane: 'estimators', title: a.title })
    else if (a.kind === 'show-part') {
      setPlansViewMode('part')
      showPartRow(a.partId)
    } else if (a.kind === 'new-set') {
      setPlansViewMode('part')
      setStartSetOn({ partId: a.partId, nonce: Date.now() })
      showPartRow(a.partId)
    } else if (a.kind === 'read-line') {
      const line = feed.find((l) => l.id === `history:${a.entryId}`)
      if (line) setLineOpen(line)
    } else if (a.kind === 'keep') {
      if (isFolded(lookFolds, 'changed', false)) toggleLook('changed')
      setComposing(true)
      window.setTimeout(() => document.getElementById(DEVELOPMENT_JUMP_ANCHOR.changed)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80)
    } else if (a.kind === 'set-schedule') setScheduleFor(a.bidId)
    else if (a.kind === 'open-trips') goToTrips()
    else if (a.kind === 'open-trip') openTrip(a.tripId)
    else if (a.kind === 'set-sheets') {
      // A set's sheet count, typed by a person: an empty answer clears it, Cancel leaves it.
      const typed = await promptDialog({ title: a.setName, message: 'How many sheets does this set have? Leave it empty if nobody has counted.', confirmLabel: 'Save the sheet count', defaultValue: a.count != null ? String(a.count) : '', placeholder: 'like 64' })
      if (typed === null) return
      const count = typed.trim() ? sheetCountOf(typed) : null
      if (typed.trim() && count === null) {
        showToast(SHEET_COUNT_PROBLEM, 'error')
        return
      }
      try {
        await siteIo.updateSheetCount(a.setId, count)
        setSiteGen((n) => n + 1)
        showToast(count === null ? 'The sheet count is cleared.' : 'The sheet count is saved.', 'success')
      } catch (e) {
        showToast(formatErrorMessage(e, 'The sheet count did not save.'), 'error')
      }
    }
    else if (a.kind === 'build-from') {
      if (!siteWrites) return
      if (!(await confirmDialog({ message: a.message, confirmLabel: a.confirmLabel }))) return
      if (await siteWrites.buildFrom(a.partId, a.setId)) showToast('The part builds from that set now.', 'success')
    }
  }
  // The Change orders look (punch list #491): a jump opens it when it is folded.
  const goToChangeOrders = () => {
    if (isFolded(lookFolds, 'changeOrders', false)) toggleLook('changeOrders')
    window.setTimeout(() => document.getElementById(DEVELOPMENT_JUMP_ANCHOR.changeOrders)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
  }
  const openChangeOrder = (line: ContractChangeOrderLine) => {
    if (line.row) navigate(`/estimates/${line.row.estimate_number}`)
  }
  // A row's one press goes where the Bids tab sends it: the change order's page finishes and sends it and puts it on its job.
  // Bill it and the bill's door open the job on its Bill tab, the lines on no bill ticked, and the page reads again after a save.
  const pressChangeOrder = (line: ContractChangeOrderLine, press: ChangeOrderPress) => {
    if (!line.row) return
    if (press.kind === 'remind') void changeOrderRemind.remind(line)
    else if (press.kind === 'bill_it' || press.kind === 'open_bill') {
      if (line.row.job_ledger_id) openJobOnBill(line.row.job_ledger_id, billItLineIds(line.billing), () => void load())
    } else if (press.kind === 'put_on_job') navigate(`/estimates/${line.row.estimate_number}?createJob=1`)
    else navigate(`/estimates/${line.row.estimate_number}`)
  }
  const openCountRow = (door: CountDoor) => {
    if (door.kind === 'bid') openBid(door.id)
    else if (door.kind === 'job') openJob(door.id)
    else if (door.kind === 'changeOrder') navigate(`/estimates/${door.estimateNumber}`)
    else goToQuestions()
  }
  // The presses on a card's kind rows: the two asks (PR 4's sheet), PR 3's one press.
  const pressCount = (action: CountPress) => {
    if (action === 'askEstimators') openAsk({ lane: 'estimators' })
    else if (action === 'askDispatch') openAsk({ lane: 'dispatch' })
    else doPutAllIn()
  }
  const goToPieces = () => document.getElementById(DEVELOPMENT_JUMP_ANCHOR.pieces)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const openCountFoot = (foot: CountFootDoor) => {
    if (foot === 'bids') navigate('/bids')
    // The Pipeline and GC Review are the office's pages; the overview door's reader is sent to the Pieces table here.
    else if (foot === 'jobs' || foot === 'gcReview') {
      if (!moneyShown) goToPieces()
      else navigate(foot === 'jobs' ? '/jobs?tab=stages' : '/jobs?tab=stages&gcReview=1')
    } else if (foot === 'changeOrders') goToChangeOrders()
    else if (foot === 'pieces') {
      // The chip card's foot: draw the at-address pieces in the table (the spike's toggle) and go there.
      if (!includeAddress) toggleInclude()
      window.setTimeout(() => document.getElementById(DEVELOPMENT_JUMP_ANCHOR.pieces)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
    } else goToQuestions()
  }
  // The *not in it* line's chips, each with its card: the at-address pieces by stage or status (the owner's pick A of not-in-hover-mockup.html).
  const street = address ? address.split(',')[0]?.trim() || null : null
  const chipInputs = { ...cardInputs, atAddress }
  const notInChips: NotInChip[] = [
    ...(atAddress.jobs.length ? [{ key: 'jobs' as const, label: `${atAddress.jobs.length} ${pluralNoun('job', atAddress.jobs.length)}`, card: buildAtAddressCard('jobs', chipInputs, street, includeAddress) }] : []),
    ...(atAddress.bids.length ? [{ key: 'bids' as const, label: `${atAddress.bids.length} ${pluralNoun('bid', atAddress.bids.length)}`, card: buildAtAddressCard('bids', chipInputs, street, includeAddress) }] : []),
  ]

  // The History look's one write: keep an entry; it reads at the top at once, and the failure names its reason.
  const keepHistory = async (draft: HistoryDraft): Promise<boolean> => {
    if (!authUser?.id) {
      showToast('Sign in first.', 'error', 5000)
      return false
    }
    setKeeping(true)
    try {
      const entry = await keepHistoryEntry(draft, developmentId, { userId: authUser.id, name: data.names.get(authUser.id) ?? null })
      setKept((prev) => [entry, ...prev])
      return true
    } catch (e) {
      showToast(`Not kept: ${formatErrorMessage(e)}`, 'error', 6000)
      return false
    } finally {
      setKeeping(false)
    }
  }
  // A Pieces row's *history ›* door: the stream narrowed to that piece, the card open, the page there.
  const showPieceHistory = (piece: HistoryPiece) => {
    setHistPiece(piece)
    setHistChip('all')
    setWriting(true)
    if (isFolded(lookFolds, 'changed', false)) toggleLook('changed')
    window.setTimeout(() => document.getElementById(DEVELOPMENT_JUMP_ANCHOR.changed)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30)
  }
  const narrowed = histChip !== 'all' || histPiece !== null
  const onRecordShown = histChip === 'all' || histChip === 'wrote' ? onRecord.filter((n) => aboutIsPiece(n.about, histPiece)) : []
  // The card's body shows with something new, a search, a narrowing, the older lines open or the composer asked for; otherwise the card is one line (the owner, 2026-10-28: compact).
  const historyOpen = !!feedQuery.trim() || !lastLooked || since.newCount > 0 || olderOpen || writing || narrowed

  const btn = (label: string, onClick: () => void, title?: string, primary?: boolean) => (
    <SmallButton onClick={onClick} title={title} primary={primary}>
      {label}
    </SmallButton>
  )

  return (
    <JobCardsProvider cardFor={jobCardFor}>
    <div data-testid="development-page">
      {/* The whole of a long History line (the owner, 2026-10-29: the rest in a modal). */}
      <DevelopmentLineWindow line={lineOpen} onClose={closeLineWindow} onKeptFiles={readsMail ? () => { keptFilesInWindow.current = true } : undefined} openAbout={(a) => { setLineOpen(null); openAbout(a) }} readWhole={readHistoryBody} onOpenThread={(href) => navigate(href)} />
      <DevelopmentAskSheet open={ask !== null} preset={ask} options={askOptions} siteName={dev.name} busy={asking} onSend={sendAskDraft} onClose={() => setAsk(null)} />
      <div style={{ marginBottom: '0.4rem', display: 'flex', gap: 12, fontSize: '0.8rem' }}>
        <LinkButton onClick={() => (window.history.length > 1 ? navigate(-1) : navigate(moneyShown ? '/jobs?tab=stages' : '/bids'))}>← Back</LinkButton>
        {moneyShown ? (
          <Link to={`/jobs?tab=stages&development=${encodeURIComponent(dev.id)}`} style={{ color: 'var(--text-link)', textDecoration: 'none' }} title={`Pipeline filtered to ${dev.name}`}>
            Site pipeline ›
          </Link>
        ) : null}
        {role === 'estimator' && <Link to={'/estimator-jobs?development=' + dev.id}>My jobs here</Link>}
        <Link to={`/bids?development=${encodeURIComponent(dev.id)}`} style={{ color: 'var(--text-link)', textDecoration: 'none' }} title={`Bid Board filtered to ${dev.name}`}>
          Site bids ›
        </Link>
      </div>

      {/* The head: the house, the name, who, where, the people, the two presses. */}
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
        <h1 style={{ margin: 0, fontSize: '1.45rem', color: 'var(--text-strong)', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <DevelopmentHouseIcon size={20} style={{ color: 'var(--text-muted)' }} />
          {dev.name.trim() || '—'}
        </h1>
        {dev.archived_at ? <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '1px 8px', borderRadius: 9999, background: 'var(--bg-muted)', color: 'var(--text-muted)' }}>Archived</span> : null}
        {secrecyOn ? (
          <button
            type="button"
            data-testid="development-secrecy-chip"
            title={SITE_SECRECY_WORDS.chipTitle}
            onClick={() => document.getElementById(SITE_SECRECY_ANCHOR)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            style={{ minHeight: 44, display: 'inline-flex', alignItems: 'center', border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', fontFamily: 'inherit' }}
          >
            <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '1px 8px', borderRadius: 9999, background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)' }}>🔒 {SITE_SECRECY_WORDS.chip}</span>
          </button>
        ) : null}
        <span style={{ fontSize: '0.78rem', color: 'var(--text-faint)' }}>Development since {shortDay(dev.created_at)}</span>
        <div style={{ marginLeft: 'auto', display: 'inline-flex', gap: 8, flexWrap: 'wrap' }}>
          {btn('Ask a question', () => openAsk(), 'Ask the estimators or Dispatch about the site or one of its jobs or bids; the answer comes back under Questions', true)}
          {btn('Edit', () => navigate('/settings?tab=settings-jobs#settings-jobs-developments'), 'Rename, the default GC, archive: Settings → Jobs, bills and liens → Manage developments')}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center', padding: '6px 0 4px', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
        {whoIsThis ? (
          data.customer ? (
            <Link to={`/customers/${data.customer.id}`} style={{ color: 'var(--text-link)', textDecoration: 'none', fontWeight: 600 }}>
              {whoIsThis}
            </Link>
          ) : (
            <span style={{ fontWeight: 600, color: 'var(--text-strong)' }}>{whoIsThis}</span>
          )
        ) : (
          <span style={{ color: 'var(--text-faint)' }}>none on its jobs or bids yet</span>
        )}
        {address ? (
          <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--text-link)', textDecoration: 'none' }}>
            📍 {address} · Map
          </a>
        ) : (
          <span style={{ color: 'var(--text-faint)' }}>none yet · the first bid or job in it brings one</span>
        )}
        {dev.city ? <span>{dev.city}</span> : null}
        {contact.phone ? (
          <a href={telHrefFor(contact.phone)} style={{ color: 'var(--text-link)', textDecoration: 'none' }}>
            📞 {contact.phone}
          </a>
        ) : null}
      </div>
      {/* Painted maps (punch list #345): the site's way in and what is where, as lines under its address. A map painted
          here is for every lot and shows on each of its jobs. */}
      <div style={{ padding: '0 0 10px' }}>
        <DevelopmentPaintedMapsStrip developmentId={dev.id} developmentLabel={dev.name} jobs={shown.jobs.map((j) => ({ id: j.id, label: jobLabel(j) }))} address={address || null} />
      </div>
      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', padding: '2px 0 10px', borderBottom: '1px solid var(--border)', fontSize: '0.82rem' }}>
        <span>
          <span style={capStyle}>GC contact</span>{' '}
          {people.gcContact ? (
            <>
              <strong style={{ color: 'var(--text-strong)' }}>{people.gcContact.name}</strong>
              {people.gcContact.phone ? (
                <>
                  {' · '}
                  <a href={telHrefFor(people.gcContact.phone)} style={{ color: 'var(--text-link)', textDecoration: 'none' }}>
                    {people.gcContact.phone}
                  </a>
                </>
              ) : null}
              {moneyShown && shown.bids.length > 0 ? (
                <>
                  {' '}
                  <LinkButton onClick={() => setGcSheet(true)} title="Change the GC contact here: it goes onto every bid of the site that carries this one or none" nowrap>
                    Change ›
                  </LinkButton>
                </>
              ) : null}
            </>
          ) : moneyShown && shown.bids.length > 0 ? (
            <span data-testid="gc-contact-add">
              <LinkButton onClick={() => setGcSheet(true)} title="Add the GC contact here: the name, the phone and the email go onto every bid of the site that has none">
                none yet · add one
              </LinkButton>
            </span>
          ) : (
            <LinkButton onClick={() => (newestBid ? openBid(newestBid.id) : navigate('/settings?tab=settings-jobs'))} title={newestBid ? 'The GC contact lives on a bid: this opens the newest one, its Edit tab has the contact' : 'No bid yet: the development\'s default GC is set under Settings → Jobs & dispatch → Manage developments'}>
              none yet · add one
            </LinkButton>
          )}
        </span>
        <span>
          <span style={capStyle}>Estimating</span> {people.estimating.length ? <strong style={{ color: 'var(--text-strong)' }}>{people.estimating.join(', ')}</strong> : <LinkButton onClick={() => (newestBid ? openBid(newestBid.id) : navigate('/bids'))} title={newestBid ? 'The estimator is picked on a bid: this opens the newest one' : 'No bid yet: the Bid Board makes one'}>none yet · pick one</LinkButton>}
        </span>
        <span>
          <span style={capStyle}>On site</span>{' '}
          {people.onSite ? (
            <>
              {onSiteNames(people.onSite) ? <strong style={{ color: 'var(--text-strong)' }}>{onSiteNames(people.onSite)}</strong> : <span data-testid="on-site-nobody" style={{ color: 'var(--text-faint)' }}>{NOBODY_ON_SITE_WORDS}</span>}
              <span style={{ color: 'var(--text-muted)' }}> on {people.onSite.jobWords}</span>
              {people.onSite.since ? <span style={{ color: 'var(--text-muted)' }}> · last work {shortDay(people.onSite.since)}</span> : null}
            </>
          ) : (
            <span style={{ color: 'var(--text-faint)' }}>no job working</span>
          )}
        </span>
        {/* A site with no trip and near the shop has no Trips look: this is the door to its first trip (punch list #379). It waits for the site's point and its deleted trips, so a far site, or one whose only trip was deleted, never shows the door and then the look. */}
        {moneyShown && siteTrips.records && siteTrips.sitePointKnown && siteTrips.deletedKnown && !siteTrips.shows ? (
          <span data-testid="trips-first-door">
            <span style={capStyle}>Trips</span>{' '}
            <LinkButton onClick={() => setTripAddSignal((n) => n + 1)} title="A trip is days at a site away from home, kept apart from the hours on its jobs. Adding one brings the Trips look to this page.">
              none yet · add one
            </LinkButton>
          </span>
        ) : null}
      </div>

      {/* The counts, the waiting one first; each tile holds its card. */}
      <DevelopmentCounts tiles={tiles} cards={cards} phone={phone} onRow={openCountRow} onFoot={openCountFoot} onPress={pressCount} />

      <DevelopmentJumpStrip looks={looks} />

      {/* Not in it yet: the records at the address, with the spike's toggle that shows them on the page. */}
      {atAddressTotal > 0 && !hideNotInIt ? (
        <div
          data-testid="not-in-it-line"
          style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', padding: '8px 12px', marginBottom: 12, borderRadius: 8, background: 'var(--bg-amber-tint)', border: '1px solid var(--bg-amber-200)', fontSize: '0.85rem' }}
        >
          {/* The owner's pick C (not-in-line-mockup.html): the development wears the house, the address the pin, the counts are chips. */}
          <strong style={{ color: 'var(--text-amber-800)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            {atAddressTotal} not in <DevelopmentHouseIcon size={12} aria-label="the development" /> {dev.name}
          </strong>
          {/* The chips open their details on hover, pinned on press, a sheet on a phone (the owner's pick A of not-in-hover-mockup.html). */}
          <DevelopmentNotInChips chips={notInChips} phone={phone} onRow={openCountRow} onFoot={openCountFoot} onPress={pressCount} />
          <span style={{ color: 'var(--text-strong)' }}>
            at <span aria-label="the address">📍</span> {address ?? 'this address'} {atAddressTotal === 1 ? 'is' : 'are'} not in the development.
          </span>
          <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 8, flexWrap: 'wrap' }}>
            <SmallButton onClick={toggleInclude} title="Draws them on this page as if they were in it, on this device only; writes nothing">
              {includeAddress ? `Hide the ${atAddressTotal}` : `Show the ${atAddressTotal} here`}
            </SmallButton>
            <SmallButton onClick={doPutAllIn} title="Every bid and job at this address into the development, in one transaction, after a window shows what changes" primary disabled={busy}>
              {putInLabel(atAddress, dev.name)}
            </SmallButton>
            <SmallButton onClick={() => setHideNotInIt(true)} title="Hides this line until the page is opened again">
              Not these
            </SmallButton>
          </span>
        </div>
      ) : null}
      {atAddressTotal === 0 && !hideNotInIt && shown.bids.length + shown.jobs.length > 0 && !includeAddress ? null : null}

      <div style={{ display: 'grid', gap: 14 }}>
        <Card
          id={DEVELOPMENT_JUMP_ANCHOR.changed}
          title="History" fold={foldFor('changed', `${since.newCount} new · ${feed.length} lines`)}
          meta={
            feedQuery.trim()
              ? `${filterChangeLines(feedShown, feedQuery).length} of ${feedShown.length} ${pluralNoun('line', feedShown.length)} match`
              : narrowed
                ? narrowedWords(feedShown.length, feed.length, histChip, histPiece)
                : lastLooked
                  ? since.newCount === 0
                    ? `nothing since you looked · ${shortDay(lastLooked)}`
                    : `${since.newCount} since you looked · ${shortDay(lastLooked)}`
                  : `${feed.length} ${pluralNoun('line', feed.length)} · first look`
          }
          right={
            <>
              {/* What the marks mean (the owner, 2026-11-02): the ? opens the legend of every glyph the lines wear. */}
              <HistoryLegendPress />
              {/* The search (the owner, 2026-10-28): people, jobs or bids, across every line, new and old, the kept lines too. */}
              {feed.length > 0 ? (
                <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                  {/* The spyglass in the box (the owner, 2026-10-30) says what the box is before a word is typed. */}
                  <span aria-hidden style={{ position: 'absolute', left: 9, display: 'inline-flex', color: 'var(--text-muted)', pointerEvents: 'none' }}>
                    <TakeoffPartSearchIcon />
                  </span>
                  <input
                    value={feedQuery}
                    onChange={(e) => setFeedQuery(e.target.value)}
                    placeholder="Search people, jobs, bids, words"
                    aria-label="Search the history"
                    data-testid="feed-search"
                    style={{ height: 30, width: 'min(240px, 60vw)', padding: '0 26px 0 28px', border: '1px solid var(--border-strong)', borderRadius: 5, font: 'inherit', fontSize: '0.8rem', background: 'var(--surface)', color: 'var(--text-strong)' }}
                  />
                  {feedQuery ? (
                    <button type="button" onClick={() => setFeedQuery('')} aria-label="Clear the search" title="Clear" style={{ position: 'absolute', right: 4, border: 'none', background: 'none', color: 'var(--text-muted)', cursor: 'pointer', font: 'inherit', fontSize: '0.9rem', lineHeight: 1, padding: '2px 4px' }}>
                      ×
                    </button>
                  ) : null}
                </span>
              ) : null}
              {feedQuery.trim() || narrowed ? null : lastLooked && since.newCount === 0 ? (
                // Nothing new: the card is one line (the owner, 2026-10-28), the button opens the older lines, Write opens the composer.
                <>
                  {feed.length > 0 ? <FoldButton open={olderOpen} label={olderOpen ? `Hide the ${feed.length} older` : `Show ${feed.length} older`} onClick={() => setOlderOpen((v) => !v)} testId="feed-fold" /> : null}
                  {historyOpen ? null : (
                    <LinkButton onClick={() => { setWriting(true); setComposing(true) }} title="Keep a line: what happened, when, about which job or bid">
                      Write ›
                    </LinkButton>
                  )}
                </>
              ) : (
                <LinkButton onClick={markLooked}>Mark as looked</LinkButton>
              )}
            </>
          }
        >
          {historyOpen ? (
            <>
              {composing ? (
                <DevelopmentHistoryComposer groups={historyGroups} preferKey={aboutKeyOfPiece(histPiece)} phone={phone} busy={keeping} onKeep={keepHistory} onClose={() => setComposing(false)} />
              ) : (
                <div style={{ marginBottom: 10 }}>
                  <SmallButton onClick={() => setComposing(true)} title="Keep a line: what happened, when, about which job or bid">
                    Write a line
                  </SmallButton>
                </div>
              )}
              <DevelopmentHistoryChips chip={histChip} onChip={setHistChip} piece={histPiece} onClearPiece={() => setHistPiece(null)} phone={phone} />
              {data.tiedMailError ? (
                <p role="status" data-testid="history-mail-failed" style={{ margin: '0 0 10px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  The mail tied to this site’s jobs and bids did not come: {data.tiedMailError} Every other line is here.
                </p>
              ) : null}
              {onRecordShown.length > 0 ? (
                <div data-testid="history-on-record" style={{ marginBottom: 10, padding: '6px 10px', border: '1px dashed var(--border-strong)', borderRadius: 6, fontSize: '0.8rem' }}>
                  <div style={{ ...capStyle, marginBottom: 2 }} title="Notes the records carry with no date: a bid's notes, a job's collections note, the customer's terms">
                    On record · {onRecordShown.length}
                  </div>
                  {onRecordShown.map((n) => (
                    <div key={n.key} style={{ display: 'flex', gap: 6, alignItems: 'baseline', padding: '2px 0', minWidth: 0, flexWrap: 'wrap' }} data-testid="history-on-record-line">
                      <strong style={{ color: 'var(--text-strong)', flex: 'none' }}>{n.label}</strong>
                      <span style={{ color: 'var(--text-faint)' }}>·</span>
                      {n.about.id && n.about.kind !== 'customer' ? (
                        <LinkButton onClick={() => openAbout(n.about)} nowrap={!phone}>
                          {n.about.label}
                        </LinkButton>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', whiteSpace: phone ? 'normal' : 'nowrap' }}>{n.about.label}</span>
                      )}
                      <span style={{ color: 'var(--text-muted)', minWidth: 0 }}>· {n.text}</span>
                    </div>
                  ))}
                </div>
              ) : null}
              {narrowed && feedShown.length === 0 ? (
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '0.8rem', color: 'var(--text-muted)' }} data-testid="history-narrow-empty">
                  <span className="developmentCountChip">0 lines</span>
                  <LinkButton
                    onClick={() => {
                      setHistChip('all')
                      setHistPiece(null)
                    }}
                  >
                    Show everything
                  </LinkButton>
                </div>
              ) : (
                <DevelopmentFeed lines={feedShown} sinceIndex={sinceShown.index} lastLooked={lastLooked} openAbout={openAbout} olderOpen={olderOpen} onToggleOlder={() => setOlderOpen((v) => !v)} query={feedQuery} onMore={setLineOpen} photoIo={sitePhotos.io.photos} onPerson={setFeedQuery} onOpenThread={(href) => navigate(href)} onOpenTrip={openTrip} />
              )}
            </>
          ) : null}
        </Card>

        <Card
          id={DEVELOPMENT_JUMP_ANCHOR.pieces}
          title="Jobs & bids" fold={foldFor('pieces', `${activePieces} working or waiting${parkedPieces ? ` · ${parkedPieces} parked` : ''}${archivedPieces ? ` · ${archivedPieces} archived` : ''} · ${pieces.length - activePieces - archivedPieces - parkedPieces} done${suggestions.length ? ` · ${suggestions.length} likely ${suggestions.length === 1 ? 'pair' : 'pairs'}` : ''}`)}
          meta={`each bid with the job it became${plans.newest ? ` · newest set ${plans.newest.dated ? shortDay(plans.newest.dated) : shortDay(plans.newest.filedAt)}` : ''}`}
          right={
            <>
              {/* The material location report (punch list #268): the office door's press, as the materials gate admits the same readers; the paper is read when pressed, never with the page. */}
              {moneyShown && shown.jobs.length > 0 ? (
                <SmallButton onClick={() => setReportOpen(true)} title="One Letter paper of what is in every cage and box across the site’s jobs, by job, by location or by part, read fresh when pressed; Print, then Save as PDF">
                  Print the material location report
                </SmallButton>
              ) : null}
              {/* The site's materials on one screen (punch list #330): the office door's link to the Materials page's On site tab on this site. */}
              {moneyShown && shown.jobs.length > 0 ? (
                <SmallButton onClick={() => navigate(`/materials?tab=on-site&site=${dev.id}`)} title="Everything in the cages and boxes on this site, across its jobs, on one screen: what is on hand, what is due a count and what cannot be found">
                  Open the site’s materials
                </SmallButton>
              ) : null}
              {wonCandidates.length > 0 && !pairMode ? (
                <SmallButton onClick={doMarkWon} disabled={busy} title="Sets Won on the paired bids that have no outcome yet, after a window shows what changes; the Bid Board moves them, so this press is yours">
                  {`${countedLabel('Mark the', wonCandidates.length, 'paired bid')} won`}
                </SmallButton>
              ) : null}
              {/* Pairing writes the job's bid link, which the overview door's reader cannot: the press is the office's. */}
              {shown.bids.length + shown.jobs.length > 0 && moneyShown ? (
                <SmallButton onClick={() => setPairMode((v) => !v)} disabled={busy} primary={!pairMode} title="Pair each bid with the job it became in the row; a window shows each pair before it is kept, one write per pair, nothing else moves">
                  {pairMode ? 'Done pairing' : 'Pair bids with jobs'}
                </SmallButton>
              ) : null}
              <Link to={`/bids?development=${encodeURIComponent(dev.id)}`} style={{ color: 'var(--text-link)', textDecoration: 'none' }} title={`Bid Board filtered to ${dev.name}`}>
                Site bids ›
              </Link>
              {moneyShown ? (
                <Link to={`/jobs?tab=stages&development=${encodeURIComponent(dev.id)}`} style={{ color: 'var(--text-link)', textDecoration: 'none' }} title={`Pipeline filtered to ${dev.name}`}>
                  Site pipeline ›
                </Link>
              ) : null}
            </>
          }
        >
          {shown.bids.length + shown.jobs.length === 0 ? (
            <EmptyState main={`Nothing in ${dev.name} yet.`} next={{ label: 'Bid Board', to: '/bids' }} tail={`and the Pipeline have a Development picker on Edit Bid and Edit Job, and a saved record at a shared address offers Put it in ${dev.name}.`} compact />
          ) : (
            <BidDecisions reload={load} hasReviews={parkedPieces>0}>
            <DevelopmentPieces key={searchParams.get('review')} showParked={searchParams.get('review')==='parked'} rows={pieces} shadowBidIds={shadows} costsByJobId={costsByJobId} bidLabel={bidLabel} jobLabel={jobLabel} names={data.names} teamMembers={data.teamMembers} openBid={openBid} openJob={openJob} notInIt={includeAddress ? notInIt : new Set()} developmentName={dev.name} pairing={moneyShown ? pairing : undefined} onPutIn={doPutIn} onPutBackOnBoard={doPutBackOnBoard} onHistory={showPieceHistory} busy={busy} moneyShown={moneyShown} changeOrderTags={changeOrderTags} onChangeOrders={goToChangeOrders} />
            </BidDecisions>
          )}
        </Card>

        {/* The site's change orders in one list (punch list #491): what needs a person first, each row leading with its job. Drawn on a site that has one. */}
        {looks.changeOrders ? (
          <Card
            id={DEVELOPMENT_JUMP_ANCHOR.changeOrders}
            title="Change orders"
            fold={{ open: !isFolded(lookFolds, 'changeOrders', false), onToggle: () => toggleLook('changeOrders'), line: lineOf(looks.changeOrders) }}
            meta={changeOrdersCardMeta(siteChangeOrders.counts, siteGcDesk.lines.length)}
          >
            {/* The list runs to the card's edges, as it does on Bids. */}
            <div style={{ margin: '-10px -14px' }} data-testid="development-change-orders">
              <SiteChangeOrdersList site={siteChangeOrders} onRetryBilling={load} showMoney={changeOrderMoney} onPress={pressChangeOrder} onOpen={openChangeOrder} busyKey={changeOrderRemind.busyKey} gcDesk={siteGcDesk} onOpenGcDesk={(href) => navigate(href)} />
            </div>
          </Card>
        ) : data.changeOrdersError ? (
          <p role="status" data-testid="development-change-orders-failed" style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            The change orders on this site did not come: {data.changeOrdersError} Every other look is here.
          </p>
        ) : null}
        {data.gcDeskChangeOrdersError ? (
          <p role="status" data-testid="development-gc-desk-failed" style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            The GC desk’s change orders on this site did not come: {data.gcDeskChangeOrdersError}
          </p>
        ) : null}

        {moneyShown ? (
          <Card
            id={DEVELOPMENT_JUMP_ANCHOR.money}
            title="Money"
            fold={foldFor('money', moneyLine)}
            meta={moneyViewShown === 'scoreboard' ? `what the site's jobs earned and cost · ${shown.jobs.length} ${shown.jobs.length === 1 ? 'job' : 'jobs'}` : moneyViewShown === 'timeline' ? `the site's cost and cash over time · ${shown.jobs.length} ${shown.jobs.length === 1 ? 'job' : 'jobs'}` : `where the site's money is · ${siteMoney.band.jobs} ${siteMoney.band.jobs === 1 ? 'job' : 'jobs'}`}
            right={
              <>
                {/* On a phone the three chips share one full row, each a third of it (v2.6493), so *Where the money is* never stacks four lines tall. */}
                <span role="group" aria-label="Money views" style={{ display: phone ? 'flex' : 'inline-flex', width: phone ? '100%' : undefined, gap: 2, padding: 2, border: '1px solid var(--border)', borderRadius: 9999, background: 'var(--bg-subtle)' }} data-testid="money-views">
                  {/* The third view, the Timeline, is the finance seats' alone (v2.6493, punch list #257). */}
                  {(canSeeSiteCosts(role) ? (['money', 'scoreboard', 'timeline'] as const) : (['money', 'scoreboard'] as const)).map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setMoneyViewMode(v)}
                      aria-pressed={moneyViewShown === v}
                      title={v === 'money' ? 'The band and the live jobs by stage: where the site’s money is' : v === 'scoreboard' ? 'The scoreboard: what each job earned and cost, with the site’s totals as the column heads' : 'The timeline: the site’s cost to date and cash position over time, every job’s charges on one chart'}
                      data-testid={`money-view-${v}`}
                      style={{ border: `1px solid ${moneyViewShown === v ? 'var(--border-strong)' : 'transparent'}`, borderRadius: 9999, padding: phone ? '3px 6px' : '1px 10px', font: 'inherit', fontSize: '0.76rem', lineHeight: 1.2, cursor: 'pointer', background: moneyViewShown === v ? 'var(--surface)' : 'transparent', color: moneyViewShown === v ? 'var(--text-strong)' : 'var(--text-700)', fontWeight: moneyViewShown === v ? 700 : 500, flex: phone ? 1 : undefined, textAlign: 'center' }}
                    >
                      {v === 'money' ? 'Where the money is' : v === 'scoreboard' ? 'Scoreboard' : 'Timeline'}
                    </button>
                  ))}
                </span>
                {moneyViewShown === 'money' && moneySort !== 'tightest' ? (
                  <button type="button" className="developmentSortedChip" onClick={() => setMoneySortMode('tightest')} title="Back to tightest first" data-testid="money-sorted-chip">
                    Sorted: {MONEY_SORT_LABELS[moneySort]} <span aria-hidden>×</span>
                  </button>
                ) : null}
                <Link to="/jobs?tab=stages&gcReview=1" style={{ color: 'var(--text-link)', textDecoration: 'none' }} title="GC Review's statement for this development (By development)">
                  GC Review · this development ›
                </Link>
              </>
            }
          >
            {moneyViewShown === 'scoreboard' ? (
              <DevelopmentScoreboard model={scoreboard} columns={scoreboardColumnsFor(canSeeSiteCosts(role), laborRead?.state !== 'read' || laborRead.labor.daysKnown)} phone={phone} onSort={(k) => setScoreSort((s) => nextScoreboardSort(s, k))} openJob={openJob} head={scoreboardHead}
                print={canSeeSiteCosts(role) ? { onPress: printCostSummary, note: costPrintNote } : null}
                cuts={scoreboardCuts}
                membersOf={(r) =>
                  scoreboardMembers({
                    jobId: r.jobId,
                    jobCost: r.m.cost,
                    seesCosts: canSeeSiteCosts(role),
                    labor: laborRead,
                    costs: costsByJobId,
                    overhead: overheadRead,
                    cardHolders: cardHoldersRead,
                    invoices: data.invoices,
                    payments: data.payments,
                    names: data.names,
                    viewer: { userId: authUser?.id ?? null, name: profileName ?? null },
                  })
                }
              />
            ) : moneyViewShown === 'timeline' ? (
              <DevelopmentTimeline read={timelineView} phone={phone} openJob={openJob} />
            ) : (
              <DevelopmentMoney model={siteMoney} phone={phone} sort={moneySort} onSort={setMoneySortMode} isFolded={(k, d) => isFolded(moneyFolds, k, d)} onToggleFold={toggleMoneyFold} openJob={openJob} onAskForDate={(jobId) => openJob(jobId)} onLienDesk={() => navigate(LIEN_DESK_PATH)} />
            )}
          </Card>
        ) : (
          // The overview door (PR 6): the look is one line, with nothing to open; the figures live on the office's pages.
          <Card id={DEVELOPMENT_JUMP_ANCHOR.money} title="Money" meta={<span data-testid="money-office-line">{OFFICE_READS_MONEY}</span>}>
            {null}
          </Card>
        )}

        <Card
          id={DEVELOPMENT_JUMP_ANCHOR.plans}
          title="Plans"
          fold={foldFor('plans', lineOf(looks.plans))}
          meta={plansView === 'date' ? 'every set of drawings on the site, by the date on its sheets' : 'what each part of the site builds from'}
          right={
            // The look's two views, as Money holds its own: the parts table, and the sets against time.
            <PlansViewSwitch view={plansView} onChange={setPlansViewMode} phone={phone} />
          }
        >
          {plansView === 'date' ? (
            <DevelopmentPlansByDate
              model={plansByDate}
              phone={phone}
              notes={[plansByDateCrewNote(plansByDateClock), plansByDate ? plansByDateUnsentWords(plansByDate.unsentBids) : null].filter((n): n is string => !!n)}
              print={{ siteName: dev.name, customerName: data.customer?.name ?? null, printedBy: profileName ?? null, developmentId: dev.id, customerId: data.customer?.id ?? null }}
              cards={plansByDateCards}
              onAct={(a) => void actOnPlansByDate(a)}
            />
          ) : (
          <DevelopmentPartsCard view={siteView} names={siteRead?.names ?? {}} canWrite={canWritePlans} openCarrier={openCarrier} askAbout={(n) => openAsk({ lane: 'estimators', title: askTitleForSitePlans(n) })} askOnRecord={plansAsk} openQuestions={goToQuestions} writes={siteWrites} papers={sitePapers} startSetOn={startSetOn} />
          )}
        </Card>

        <Card id={DEVELOPMENT_JUMP_ANCHOR.questions} title="Questions" fold={foldFor('questions', lineOf(looks.questions))} meta={data.requests.length ? `${data.requests.length} on this site · ${openQuestions} waiting · open first` : 'what a site waits on'}>
          <DevelopmentQuestionsLook requests={data.requests} names={data.names} aboutLabel={requestAbout} openAbout={(r) => (r.bid_id ? openBid(r.bid_id) : r.job_ledger_id ? openJob(r.job_ledger_id) : undefined)} onAsk={(lane) => openAsk({ lane })} phone={phone} />
        </Card>

        {/* The sixth look (punch list #247): the site's photos as one row, scrolled sideways, newest at the left. */}
        <Card id={DEVELOPMENT_JUMP_ANCHOR.photos} title="Photos" fold={foldFor('photos', lineOf(looks.photos))} meta={photosCardMeta(sitePhotos.census, door)}>
          <DevelopmentPhotosLook state={sitePhotos} pieces={[...shown.jobs.map((j) => ({ id: j.id, label: jobLabel(j) })), ...shown.bids.map((b) => ({ id: b.id, label: bidLabel(b) }))]} role={role} phone={phone} siteName={dev.name} openJob={openJob} goToPieces={goToPieces} door={door} />
        </Card>

        {/* Papers for this site (punch list #439): what outside companies were sent for this development or a job in it. Drawn only when there is one. */}
        <DevelopmentSitePapers key={`site-papers-${papersLook}`} developmentId={dev.id} addresses={siteAddresses} clientName={whoIsThis} clientId={data.gcCustomer?.id ?? data.customer?.id ?? null} siteName={dev.name} />

        {/* Ask every outside company on this site (punch list #439): one press for the vendor's paper. The office's four roles. */}
        <SiteAskPress
          role={role}
          site={{ kind: 'development', developmentId: dev.id, name: dev.name }}
          addresses={siteAddresses}
          reach={{
            jobs: [...shown.jobs, ...atAddress.jobs].map((j) => ({ id: j.id, number: j.hcp_number ?? (j.click_number != null ? String(j.click_number) : null), gcCustomerId: j.gc_customer_id ?? null })),
            bidIds: [...shown.bids, ...atAddress.bids].map((b) => b.id),
          }}
          onAsked={() => setPapersLook((n) => n + 1)}
        />

        {/* Show a signing code (punch list #458): one code for everyone at the table, for this development. The office's four roles. */}
        <SigningCodePress role={role} site={{ kind: 'development', developmentId: dev.id, name: dev.name }} testId="development-signing-code" onChanged={() => setPapersLook((n) => n + 1)} />

        {/* Printed signing codes (punch list #458, step 8): a code to print and hang up for this development, and the ones that still work. */}
        <PrintCodesSection role={role} site={{ kind: 'development', developmentId: dev.id, name: dev.name }} testId="development-print-codes" />

        {/* Secrecy on this site (punch list #439, piece 4): one paper our own people sign before any job here opens. The office presses, the estimator reads. */}
        <SiteSecrecy
          site={{ developmentId: dev.id }}
          role={role}
          testId="development-site-secrecy"
          onOn={setSecrecyOn}
          outside={{ jobs: atAddress.jobs.length, address: address ?? null, putInLabel: putInLabel(atAddress, dev.name), onPutIn: doPutAllIn, busy }}
        />

        {/* The seventh look (punch list #379): trips to a site away from home. Mounted for the office door; the card draws only when the look shows. */}
        {moneyShown ? (
          <DevelopmentTripsCard
            anchorId={DEVELOPMENT_JUMP_ANCHOR.trips}
            developmentId={dev.id}
            siteName={dev.name}
            trips={siteTrips}
            laborRead={laborRead}
            jobs={shown.jobs.map((j) => ({ id: j.id, label: jobLabel(j), name: (j.job_name ?? '').trim() }))}
            todayYmd={todayYmdInAppTz()}
            phone={phone}
            foldFor={(line) => ({ open: !isFolded(lookFolds, 'trips', false), onToggle: () => toggleLook('trips'), line })}
            addSignal={tripAddSignal}
            historyDays={tripHistoryDays}
            onOffers={setTripOffers}
            seesCosts={canSeeSiteCosts(role)}
            costsRead={costsByJobId}
            print={{ customerName: data.customer?.name ?? null, customerId: data.customer?.id ?? null, printedBy: profileName ?? null }}
            askedTripId={tripIdAsked(searchParams)}
            openTrip={tripOpen}
            billRole={role}
            onOpenGcChangeOrders={(projectId) => navigate(changeOrdersHref(projectId))}
            onOpenJobOnBill={(jobId, lineIds, onJobSaved) =>
              jobForm?.openEditJob(jobId, {
                initialTab: 'bill',
                pickLineIds: lineIds,
                onSaved: () => {
                  onJobSaved()
                  void load()
                },
              })
            }
          />
        ) : null}

        {/* The Schedule look (punch list #382, PR 5): what must be true before each stage ahead, and where it stands. The card draws only when the look shows, and says it is reading while its first read is out (v2.8360). */}
        <DevelopmentScheduleCard
          anchorId={DEVELOPMENT_JUMP_ANCHOR.schedule}
          developmentId={dev.id}
          read={siteStart}
          todayYmd={todayYmdInAppTz()}
          me={{ userId: authUser?.id ?? null, name: profileName ?? '' }}
          can={{ window: role != null && ['dev', 'master_technician', 'assistant', 'controller', 'estimator'].includes(role), notice: isOfficeRole(role), company: isOfficeRole(role), decide: isOfficeRole(role) }}
          foldFor={(line) => ({ open: !isFolded(lookFolds, 'schedule', false), onToggle: () => toggleLook('schedule'), line })}
          contactLine={people?.gcContact?.name ? `${people.gcContact.name} is the GC’s contact on the bids.` : null}
          askCustomerId={data.customer?.id ?? null}
          siteName={data.development.name}
          jobNameOf={(jobId) => {
            const j = shown.jobs.find((x) => x.id === jobId)
            return j ? (j.job_name ?? '').trim() || jobLabel(j) : ''
          }}
        />
      </div>
      {chipConfirm ? (
        <DevelopmentChipConfirm title={chipConfirm.title} rows={chipConfirm.rows} preview={chipConfirm.preview} previewCaption={chipConfirm.previewCaption} confirmLabel={chipConfirm.confirmLabel} busy={busy} onConfirm={chipConfirm.onConfirm} onCancel={() => setChipConfirm(null)} />
      ) : null}
      {scheduleBid ? <BidScheduleSheet bidLabel={bidLabel(scheduleBid)} current={scheduleDraftOf(scheduleBid)} today={todayYmdInAppTz()} busy={busy} onSave={(columns) => void saveSchedule(scheduleBid.id, columns)} onClose={() => setScheduleFor(null)} /> : null}
      {gcSheet ? (
        <DevelopmentGcContactSheet
          siteName={dev.name}
          current={people.gcContact}
          targetCount={gcContactTargets(shown.bids, people.gcContact).length}
          keptCount={shown.bids.length - gcContactTargets(shown.bids, people.gcContact).length}
          busy={busy}
          onSave={doPutGcContact}
          onClose={() => setGcSheet(false)}
        />
      ) : null}
      {backfillJob ? (
        <DevelopmentBackfillSheet
          job={backfillJob}
          jobLabel={jobLabel(backfillJob)}
          developmentName={dev.name}
          customerName={data.customer?.name ?? null}
          estimatorName={backfillJob.account_manager_user_id ? data.names.get(backfillJob.account_manager_user_id) ?? null : null}
          busy={busy}
          onMake={(v) => doMakeBid(backfillJob, v)}
          onClose={() => setBackfillJob(null)}
        />
      ) : null}
      {reportOpen ? (
        <SiteMaterialsReportModal
          siteId={dev.id}
          site={{ name: dev.name, customer: data.customer?.name ?? null, address: address || null }}
          jobs={shown.jobs.map((j) => ({ id: j.id, label: jobLabel(j), name: (j.job_name ?? '').trim() }))}
          printedBy={profileName}
          onClose={closeReport}
        />
      ) : null}
    </div>
    </JobCardsProvider>
  )
}
