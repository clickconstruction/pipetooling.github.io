import { useJobsNeedingMe } from './useJobsClosedToMe'
import { jobPapersNeedsYou } from '../lib/jobs/jobPapers'
import { useCodeNeedsYou } from './useCodeNeedsYou'
import { useMemo } from 'react'
import { buildLienBoard, lienBoardLeaderUserId } from '../lib/jobs/lienBoard'
import { lienDeskCard, type LienDeskCard } from '../lib/dashboard/lienDeskCard'
import { useLienDeskLeaderName } from './useLienDeskLeaderName'
import { isLienOffice } from '../lib/jobs/lienDesk'
import { buildLienLeaderSignCard } from '../lib/jobs/lienLeaderSignCard'
import { effectiveJobLedgerNumber } from '../lib/ledgerDisplayPrefixes'
import type { UserRole } from './useAuth'
import { TALLY_STALE_MIN_AGE_DAYS } from '../lib/tallyStaleMinAgeDays'
import { useTallyUnlinkedCounts } from './useTallyUnlinkedCounts'
import { useArBankUnallocatedCount } from './useArBankUnallocatedCount'
import { useStaleTallyStaffFollowUp } from './useStaleTallyStaffFollowUp'
import { useJobFollowupNudge } from './useJobFollowupNudge'
import { JOB_FOLLOWUP_IDLE_DAYS } from '../lib/jobs/jobFollowupQueue'
import { useTeamReviewsDue } from './useTeamReviewsDue'
import { useAwayBackDay } from './useAwayBackDay'
import { useRoadmapNeedsNameNudges } from './useRoadmapNeedsNameNudges'
import { buildNeedsYouItems, CUSTOMER_MESSAGES_LINE_ON, type NeedsYouInputs, type NeedsYouItem } from '../lib/dashboardNeedsYou'
import { useCustomerWaitingOptional } from '../contexts/CustomerWaitingContext'
import { summarizeCustomerWaiting } from '../lib/customerWaiting'
import { useGcReviewWeekNudge } from './useGcReviewWeekNudge'
import { gcReviewNudgeState, gcReviewWeekdayIndex } from '../lib/jobs/gcReviewCertification'
import { useLostBidNudge } from './useLostBidNudge'
import { useBidFollowupsDue } from './useBidFollowupsDue'
import { useMyStaleClaims } from './useMyStaleClaims'
import { useMyMoney } from './useMyMoney'
import { staleClaimLine } from '../lib/jobs/paidClaims'
import { useBulkDeleteNudge } from './useBulkDeleteNudge'
import { useBulkHoursNudge } from './useBulkHoursNudge'
import { useBidAuditsPendingCount } from './useBidAuditsPendingCount'
import { useRobotLockedShadows } from './useRobotLockedShadows'
import { useSpecSectionUncodedCount } from './useSpecSectionUncodedCount'
import { useLienReleasesOwedNudge } from './useLienReleasesOwedNudge'
import { useStatementRoundNudge } from './useStatementRoundNudge'
import { useDemandDeadlinesNudge } from './useDemandDeadlinesNudge'
import { useJobContractsNudge } from './useJobContractsNudge'
import { useUnpricedWorkOrders } from './useUnpricedWorkOrders'
import { useMyNoteTags } from './useMyNoteTags'
import { myTagsView, tagsNeed } from '../lib/jobs/noteTags'
import { useJobKindGaps } from './useJobKindGaps'
import { useInKindCreditsDue } from './useInKindCreditsDue'
import { useBaselineGaps } from './useBaselineGaps'
import { useStagesDone } from './useStagesDone'
import { useLoadsToCall } from './useLoadsToCall'
import { usePaperProposalsWaiting } from './usePaperProposalsWaiting'
import { useGcPicksUnread } from './useGcPicksUnread'
import { useStartAnswersOwed } from './useStartAnswersOwed'
import { useReceiptChases } from './useReceiptChases'
import { receiptChaseDetail } from '../lib/needsYou/fillInReceipts'
import { useLineBudgetsReview } from './useLineBudgetsReview'
import { useMaterialsOnSiteNeeds } from './useMaterialsOnSiteNeeds'
import { useCapacityUnderNudge } from './useCapacityUnderNudge'
import { useJobAccountEvidenceGapsNudge } from './useJobAccountEvidenceGapsNudge'
import { useSupplyMoveWindowNudge } from './useSupplyMoveWindowNudge'
import { useSupplyPaymentsToFinishNudge } from './useSupplyPaymentsToFinishNudge'
import { useVehicleRecordGapsNudge } from './useVehicleRecordGapsNudge'
import { usePriceMatrixReadyNudge } from './usePriceMatrixReadyNudge'
import { usePriceRequestsLateNudge } from './usePriceRequestsLateNudge'
import { useGcFollowUpNeeds } from './useGcFollowUpNeeds'
import { useGcHoldsStopCrew } from './useGcHoldsStopCrew'
import { usePermitSkimNudge } from './usePermitSkimNudge'
import { useLookAlikeNudge } from './useLookAlikeNudge'
import { useCustomerMessagesCounts } from './useCustomerMessagesCounts'
import { useLowRatings } from './useLowRatings'
import { useTodaysSends } from './useTodaysSends'
import { useWhileOff } from './useWhileOff'
import { useClauseNeeds } from './useClauseNeeds'
import { useRobotBacklogNudge } from './useRobotBacklogNudge'
import { useRobotSilenceNudge } from './useRobotSilenceNudge'
import { useAstraFleet } from './useAstraFleet'
import { needsAstra } from '../lib/bids/astraFleet'
import { useRobotFixturesWaiting } from './useRobotFixturesWaiting'
import { useRobotAnsweredNudge } from './usePlanQuestions'
import { answeredLine } from '../lib/bids/planQuestions'
import { useLegalReviewNudge } from './useLegalReviewNudge'
import { useLegalActions } from './useLegalActions'
import { useLegalFirmActivityNudge } from './useLegalFirmActivityNudge'
import { useOwnerRecordsSignedNudge } from './useOwnerRecordsSignedNudge'
import { useTestReportsReadyNudge } from './useTestReportsReadyNudge'
import { useBankReturnedPaymentsNudge } from './useBankReturnedPaymentsNudge'
import { useSubmittalsNudge } from './useSubmittalsNudge'
import { useLienWatchNudge } from './useLienWatchNudge'
import { useDocsmitSettings } from './useDocsmitSettings'
import { todayYmdInAppTz } from '../utils/dateUtils'
import { heldChecksNeedsYou, heldChecksView } from '../lib/jobs/heldCheck'
import { useHeldCheckFacts } from './useHeldCheckFacts'
import { useLienDeskData } from './useLienDeskData'
import { CLAIM_DEV_LOOKBACK_DAYS, useClaimDevAttemptsNudge } from './useClaimDevAttemptsNudge'
import { HOURS_APPROVALS_MIN_AGE_DAYS, usePendingHoursApprovalsNudge } from './usePendingHoursApprovalsNudge'
import { useTypedHoursWaitingNudge } from './useTypedHoursWaitingNudge'
import { LABEL_APPROVALS_MIN_AGE_DAYS, usePendingLabelApprovalsNudge } from './usePendingLabelApprovalsNudge'
import { usePendingHrReportsNudge } from './usePendingHrReportsNudge'
import { DISPATCH_REQUEST_AGE, DISPATCH_REQUESTS_MIN_AGE_DAYS, HR_PENDING_REPORT_AGE, HR_REPORTS_MIN_AGE_DAYS } from '../lib/ageState'
import type { DispatchAgingSummary } from '../lib/dispatchInboxAging'
import { useLienSignatureLanes } from './useLienSignatureLanes'
import { useZzTestJobsHidden } from '../lib/jobs/zzTestJobSwitch'
import { isNeedsYouOfficeRole, needsYouSourceGates, type NeedsYouHost } from '../lib/needsYouSources'
import type { NeedsYouDoorData } from '../lib/needsYouDoors'

/**
 * Every Needs You source, read once for either host (v2.5771, punch list #146).
 *
 * The Dashboard card and Quickfill's Needs you station call this hook with their `host`, and
 * `needsYouSourceGates` says which sources each host reads for the role — so the two cannot
 * drift apart by one host forgetting a hook. The hook returns the items the builder made,
 * the inputs it was given (the render smokes read them), the data the doors need
 * (`needsYouDoor`) and the handles the hosts' windows use (queues, refetches, snoozes).
 * `enabled: false` (the Dashboard's `hideBanners`) reads nothing.
 */
export type NeedsYouInputsOptions = {
  authUserId: string | undefined
  role: UserRole | null
  host: NeedsYouHost
  /** False reads nothing: the Dashboard's `hideBanners`. */
  enabled?: boolean
  /** Open dispatch requests past the min age, summarised by the page from its inbox rows. */
  dispatchAged?: DispatchAgingSummary | null
  /** Quickfill passes false when the page has no Dispatch inbox station to open. */
  dispatchAgedEnabled?: boolean
}

export function useNeedsYouInputs(opts: NeedsYouInputsOptions) {
  const { authUserId, role, host, dispatchAged = null } = opts
  const enabled = (opts.enabled ?? true) && Boolean(authUserId)
  const gates = needsYouSourceGates(role, host)
  const on = (source: keyof typeof gates): boolean => enabled && gates[source]
  const officeEligible = isNeedsYouOfficeRole(role)

  // Customer Waiting (v2.3248): the Layout-level subscription; null outside the provider.
  const customerWaitingCtx = useCustomerWaitingOptional()
  const customerWaiting = customerWaitingCtx && customerWaitingCtx.eligible ? summarizeCustomerWaiting(customerWaitingCtx.rows) : null
  /** ZZ test jobs off the nudges and the Lien desk's count for every role but a dev who shows them (punch list #61). */
  const hideZzTestJobs = useZzTestJobsHidden(role)

  // One hook feeds the tally badge, the Needs You card and the /tally header (v2.2896).
  const { unlinked: tallyUnlinkedCount, staleUnlinked: tallyStaleUnlinkedCount, refetch: refetchTallyUnlinkedCounts } = useTallyUnlinkedCounts(on('tally'))
  const lostBids = useLostBidNudge(on('lostBids'))
  const { due: bidFollowupsDue } = useBidFollowupsDue(on('bidFollowups'))
  const staleClaimsEnabled = on('staleClaims')
  const { stale: staleClaims } = useMyStaleClaims(staleClaimsEnabled, authUserId)
  const myMoneyEnabled = on('myMoney')
  const { lens: myMoneyLens, rollup: myMoneyRollup } = useMyMoney(myMoneyEnabled)
  const myMoneyInput = useMemo(() => (myMoneyLens && myMoneyRollup ? { open: myMoneyLens.open, rollup: myMoneyRollup, pastWord: myMoneyLens.pastWord, stale: myMoneyLens.stale } : null), [myMoneyLens, myMoneyRollup])
  const staleClaimsInput = useMemo(() => (staleClaims.length ? { count: staleClaims.length, firstLine: staleClaimLine(staleClaims[0]!, todayYmdInAppTz()) } : null), [staleClaims])
  const tallyStaff = useStaleTallyStaffFollowUp(TALLY_STALE_MIN_AGE_DAYS)
  const arBankEnabled = on('arBank')
  const arBank = useArBankUnallocatedCount({ enabled: arBankEnabled, authUserId, authRole: role })
  const { overdue: teamReviewsOverdue, cadenceDays: teamReviewCadenceDays } = useTeamReviewsDue(on('teamReviews') ? authUserId : undefined)
  const { nudges: roadmapNudges } = useRoadmapNeedsNameNudges(on('roadmap') ? authUserId : undefined, role)
  const gcReviewEnabled = on('gcReview')
  const { status: gcReviewStatus } = useGcReviewWeekNudge(gcReviewEnabled)
  const gcReviewNudge = gcReviewStatus != null ? gcReviewNudgeState(gcReviewStatus) : null
  const statementRoundEnabled = on('statementRound')
  const { nudge: statementRound, reload: reloadStatementRound } = useStatementRoundNudge(statementRoundEnabled)
  const bulkDelete = useBulkDeleteNudge(on('bulkDelete') ? authUserId : undefined)
  const bulkHours = useBulkHoursNudge(on('bulkHours') ? authUserId : undefined)
  const claimDev = useClaimDevAttemptsNudge(on('claimDev') ? authUserId : undefined)

  // Robot audits (v2.2573): the auditing roles. The blocked line (punch list #146) rides the same read but its own gate.
  const robotAuditsEnabled = on('robotAudits')
  const robotBlockedEnabled = on('robotBlocked')
  const { pending: robotAuditsPending, questions: robotQuestionsWaiting, plansAsks: robotBlocked } = useBidAuditsPendingCount(robotAuditsEnabled || robotBlockedEnabled)
  const { locked: robotLockedShadows } = useRobotLockedShadows(robotAuditsEnabled)
  const robotAnsweredNudge = useRobotAnsweredNudge(robotAuditsEnabled, robotAuditsEnabled ? authUserId : undefined)
  const robotAnswered = answeredLine(robotAnsweredNudge.rows, robotAnsweredNudge.bidNumberOf)
  const d22UncodedEnabled = on('d22')
  const { uncoded: d22UncodedCount } = useSpecSectionUncodedCount(d22UncodedEnabled)

  const hoursApprovalsEnabled = on('hoursApprovals')
  const { approvals: hoursApprovals } = usePendingHoursApprovalsNudge(hoursApprovalsEnabled)
  const { typedHours } = useTypedHoursWaitingNudge(hoursApprovalsEnabled)
  const hrReportsEnabled = on('hrReports')
  const { aged: hrReportsAged } = usePendingHrReportsNudge(hrReportsEnabled)
  const labelApprovalsEnabled = on('labelApprovals')
  const { approvals: labelApprovals } = usePendingLabelApprovalsNudge(labelApprovalsEnabled)

  // The lien set (v2.2582 …): the office works the desk; the leader signs and approves.
  const lienEnabled = on('lien')
  const lienReleases = useLienReleasesOwedNudge(lienEnabled, hideZzTestJobs)
  const lienWaiversToSignEnabled = on('lienWaiversToSign')
  const lienSignature = useLienSignatureLanes(lienWaiversToSignEnabled)
  const lienWaiversToSign = lienWaiversToSignEnabled ? { count: lienSignature.lanes.toSign.length, total: lienSignature.lanes.toSign.reduce((sum, r) => sum + Number(r.amount ?? 0), 0) } : null
  const { overdue: demandDeadlineOverdue } = useDemandDeadlinesNudge(lienEnabled, hideZzTestJobs, authUserId)
  const { watch: lienWatch } = useLienWatchNudge(lienEnabled, hideZzTestJobs)
  const docsmit = useDocsmitSettings()
  const { data: lienDeskData, loading: lienDeskLoading } = useLienDeskData(lienEnabled, todayYmdInAppTz(), { light: true, hideZzTestJobs })
  // The person the leader's count waits on reads *wait on you*: the leader, and a dev, who signs as one (v2.7435).
  const lienDeskLeader = role === 'dev' || role === 'master_technician'
  // Everyone else reads the leader by the name the desk's Board gives him (v2.8372): the master most of the desk's papers
  // wait on, one small read of his row. Until then the office read *waiting on the leader* where the Board names him.
  const lienLeaderUserId = useMemo(
    () => (lienEnabled && lienDeskData && isLienOffice(role) && !lienDeskLeader ? lienBoardLeaderUserId([...lienDeskData.queue.entries, ...lienDeskData.affidavits.entries], (jobId) => lienDeskData.jobsById[jobId]?.master_user_id) : null),
    [lienEnabled, lienDeskData, role, lienDeskLeader],
  )
  const lienLeaderName = useLienDeskLeaderName(lienLeaderUserId)
  // The Lien desk's card (punch list #423): three of the Board's tiles and its red line, for the office, a door to the desk at the Board.
  // It stands beside the Needs you list and is no line of it. Until this card the same counts were a strip of four dots inside the list's card (v2.7334).
  const lienDeskCardModel = useMemo<LienDeskCard | null>(() => {
    if (!lienEnabled || !lienDeskData || !isLienOffice(role)) return null
    const board = buildLienBoard({
      todayYmd: todayYmdInAppTz(),
      notices: lienDeskData.queue.entries,
      affidavits: lienDeskData.affidavits.entries,
      retainage: lienDeskData.retainage.entries,
      jobNumber: (jobId) => { const j = lienDeskData.jobsById[jobId]; return j ? effectiveJobLedgerNumber(j.hcp_number, j.click_number) || '—' : jobId.slice(0, 8) },
      jobName: (jobId) => (lienDeskData.jobsById[jobId]?.job_name ?? '').trim(),
      gcName: (gcId) => lienDeskData.gcsById[gcId]?.name ?? '',
      leaderName: lienLeaderName,
    })
    return board.empty ? null : lienDeskCard(board, { viewerIsLeader: lienDeskLeader })
  }, [lienEnabled, lienDeskData, role, lienDeskLeader, lienLeaderName])
  // The leader's card (v2.7435): the notices that wait on his signature, read off the same desk data as the row it replaces.
  const lienLeaderSign = useMemo(() => {
    if (!lienEnabled || !lienDeskData || !lienDeskLeader) return null
    return buildLienLeaderSignCard({
      todayYmd: todayYmdInAppTz(),
      awaiting: lienDeskData.queue.piles.awaiting,
      jobNumber: (jobId) => { const j = lienDeskData.jobsById[jobId]; return j ? effectiveJobLedgerNumber(j.hcp_number, j.click_number) || '—' : jobId.slice(0, 8) },
      jobName: (jobId) => (lienDeskData.jobsById[jobId]?.job_name ?? '').trim(),
      gcName: (gcId) => lienDeskData.gcsById[gcId]?.name ?? '',
      claimCorrection: (jobId) => lienDeskData.claimCorrectionsByJob[jobId] ?? null,
    })
  }, [lienEnabled, lienDeskData, lienDeskLeader])
  const ownerRecordsSignedEnabled = lienEnabled
  const { signed: ownerRecordsSigned } = useOwnerRecordsSignedNudge(ownerRecordsSignedEnabled, hideZzTestJobs, authUserId)

  const contractNudgeEnabled = on('contracts')
  const { nudge: contractNudge } = useJobContractsNudge(contractNudgeEnabled, hideZzTestJobs)
  const unpricedWorkOrdersEnabled = on('unpricedWorkOrders')
  const { unpriced: unpricedWorkOrders } = useUnpricedWorkOrders(unpricedWorkOrdersEnabled)
  const jobKindGapsEnabled = on('jobKindGaps')
  const { gaps: jobKindGaps } = useJobKindGaps(jobKindGapsEnabled)
  const inKindCreditsEnabled = on('inKindCredits')
  const { credits: inKindCredits } = useInKindCreditsDue(inKindCreditsEnabled)
  const baselineGapsEnabled = on('baselineGaps')
  const { gaps: baselineGaps } = useBaselineGaps(baselineGapsEnabled)
  // A stage the crew put at 100% that sits on no bill (punch list #397, PR 7).
  const stagesDoneEnabled = on('stagesDone')
  const { done: stagesDone } = useStagesDone(stagesDoneEnabled)
  // A load whose day passed, or one due today that holds work about to start (punch list #502, decision 10).
  const loadsToCallEnabled = on('loadsToCall')
  const { toCall: loadsToCall } = useLoadsToCall(loadsToCallEnabled)
  // What customers owe us before a stage starts (punch list #382, PR 6).
  const startAnswersOwedEnabled = on('startAnswersOwed')
  const { owed: startAnswersOwed } = useStartAnswersOwed(startAnswersOwedEnabled, undefined, hideZzTestJobs)
  // The card charges waiting on a receipt the text cannot get (punch list #299, the step after PR 2).
  const receiptChasesEnabled = on('receiptChases')
  const { chases: receiptChaseCountsNow } = useReceiptChases(receiptChasesEnabled)
  const receiptChases = useMemo(() => (receiptChaseCountsNow ? { count: receiptChaseCountsNow.count, detail: receiptChaseDetail(receiptChaseCountsNow) } : null), [receiptChaseCountsNow])
  const lineBudgetsReviewEnabled = on('lineBudgetsReview')
  const { review: lineBudgetsReviewRows, reload: reloadLineBudgetsReview } = useLineBudgetsReview(lineBudgetsReviewEnabled)
  const materialsOnSiteEnabled = on('materialsOnSite')
  const { needs: materialsOnSite } = useMaterialsOnSiteNeeds(materialsOnSiteEnabled, { hideZzTestJobs, userId: authUserId })
  // The quiet jobs (v2.2487) and the idle ones (v2.5512): one fetch, the deck's kernel. Quickfill's own
  // station carries the quiet jobs; the idle line is the deck's and rides the same read.
  const jobFollowupsEnabled = on('jobFollowups')
  const staleOpenEnabled = on('staleOpen')
  const jobFollowup = useJobFollowupNudge(jobFollowupsEnabled || staleOpenEnabled, { userId: authUserId, hideZzTestJobs })
  const staleOpen = jobFollowup.idle ? { ...jobFollowup.idle, minIdleDays: JOB_FOLLOWUP_IDLE_DAYS } : null
  const capacityUnderEnabled = on('capacityUnder')
  const { streak: capacityUnder } = useCapacityUnderNudge(capacityUnderEnabled, authUserId)
  const jobAccountGapsEnabled = on('jobAccountGaps')
  const { gaps: jobAccountGaps, reload: reloadJobAccountGaps } = useJobAccountEvidenceGapsNudge(jobAccountGapsEnabled)
  const supplyMoveWindowEnabled = on('supplyMoveWindow')
  const { moveWindow: supplyMoveWindow, reload: reloadSupplyMoveWindow } = useSupplyMoveWindowNudge(supplyMoveWindowEnabled)
  const supplyPaymentsToFinishEnabled = on('supplyPaymentsToFinish')
  const { toFinish: supplyPaymentsToFinish } = useSupplyPaymentsToFinishNudge(supplyPaymentsToFinishEnabled)
  const vehicleRecordGapsEnabled = on('vehicleRecordGaps')
  const { gaps: vehicleRecordGaps, reload: reloadVehicleRecords } = useVehicleRecordGapsNudge(vehicleRecordGapsEnabled)
  const priceMatrixEnabled = on('priceMatrix')
  const { ready: priceMatrixReady } = usePriceMatrixReadyNudge(priceMatrixEnabled)
  const { late: priceRequestsLate } = usePriceRequestsLateNudge(priceMatrixEnabled)
  const gcFollowUpEnabled = on('gcFollowUp')
  const gcFollowUp = useGcFollowUpNeeds(gcFollowUpEnabled)
  const gcHoldsStopCrewEnabled = on('gcHoldsStopCrew')
  const gcHoldsStopCrew = useGcHoldsStopCrew(gcHoldsStopCrewEnabled)
  const permitSkimEnabled = on('permitSkim')
  const permitSkim = usePermitSkimNudge(permitSkimEnabled, role)
  // Looks like a customer (punch list #307): the chips' numbers on Builders, added up; remembered half an hour.
  const lookAlikesEnabled = on('lookAlikes')
  const lookAlikes = useLookAlikeNudge(lookAlikesEnabled)
  // Since v2.6098 (punch list #178) the two lines are sources of their own, carried by Quickfill's Messages station.
  const customerMessagesEnabled = CUSTOMER_MESSAGES_LINE_ON && on('customerMessages')
  // On Quickfill the Texts station holds the texts (v2.5823), so the Customers line there leaves them out.
  const customerMessages = useCustomerMessagesCounts(customerMessagesEnabled, false)
  const todaysSendsEnabled = on('todaysSends')
  const todaysSends = useTodaysSends(todaysSendsEnabled)
  // While you were off (v2.6060, punch list #141 PR 4): the pushes the viewer's own hours held, whoever they are.
  const whileOffEnabled = on('whileOff')
  const whileOff = useWhileOff(whileOffEnabled, authUserId)
  // Tagged job notes (punch list #363): the tab's one read of the viewer's tags, shared with the count above Jobs.
  const taggedNotesEnabled = on('taggedNotes')
  const taggedNotesRead = useMyNoteTags(taggedNotesEnabled)
  const taggedNotes = useMemo(() => (taggedNotesRead.tags ? tagsNeed(myTagsView(taggedNotesRead.tags)) : null), [taggedNotesRead.tags])
  // Papers before a job opens: the jobs that wait on the viewer's own signature. Reads nothing while no job is closed to them.
  const jobPapersEnabled = on('jobPapers')
  const jobsNeedingMe = useJobsNeedingMe(jobPapersEnabled)
  const jobPapers = useMemo(() => jobPapersNeedsYou(jobsNeedingMe), [jobsNeedingMe])
  // A signing code the viewer showed and walked off from (punch list #458, step 7b): who signed after it ended, who has not.
  const signingCodeAfterEnabled = on('signingCodeAfter')
  const signingCodeAfter = useCodeNeedsYou(signingCodeAfterEnabled, authUserId)
  // A GC's proposal of stricter settings for a job's paper that waits on the office (punch list #389, step 6).
  const jobPaperProposalsEnabled = on('jobPaperProposals')
  const { waiting: jobPaperProposals } = usePaperProposalsWaiting(jobPaperProposalsEnabled)
  // The picks a GC sent from a walked builder that nobody has read (punch list #404, step 10).
  const gcPicksUnreadEnabled = on('gcPicksUnread')
  const { unread: gcPicksUnread } = useGcPicksUnread(gcPicksUnreadEnabled)
  // The day back (punch list #256 PR 9): an Away note's countdown has ended and the office asked to be told.
  const awayBackDayEnabled = on('awayBackDay')
  const awayBackDay = useAwayBackDay(awayBackDayEnabled)
  // The review ask (v2.5946, punch list #185): a low answer nobody has called, for the same office team.
  const lowRatingsEnabled = gcFollowUpEnabled
  const lowRatings = useLowRatings(lowRatingsEnabled)
  const contractClausesEnabled = on('contractClauses')
  const { rows: contractClauses } = useClauseNeeds(contractClausesEnabled)
  const robotBacklogEnabled = on('robotBacklog')
  const robotBacklogNudge = useRobotBacklogNudge(robotBacklogEnabled, robotBacklogEnabled ? authUserId : undefined)
  // Punch list #468, step 3: the robot's fixtures on a bid of hers set Beside me, found and not yet checked.
  const robotFixturesWaitEnabled = on('robotFixturesWait')
  const { fleet: astra } = useAstraFleet(authUserId, role, robotFixturesWaitEnabled)
  const astraTasks = astra?.rows.filter(row => row.mine && needsAstra(row)) ?? []
  const robotFixturesWait = useRobotFixturesWaiting(robotFixturesWaitEnabled, robotFixturesWaitEnabled ? authUserId : undefined)
  const robotSilenceEnabled = on('robotSilence')
  const robotSilenceNudge = useRobotSilenceNudge(robotSilenceEnabled, robotSilenceEnabled ? authUserId : undefined)
  const legalReviewEnabled = on('legalReview')
  const { review: legalReview } = useLegalReviewNudge(legalReviewEnabled)
  const legalFirmActivityEnabled = on('legalFirmActivity')
  const actions = useLegalActions(legalFirmActivityEnabled ? authUserId : undefined, true)
  const { activity: legalFirmActivity } = useLegalFirmActivityNudge(legalFirmActivityEnabled)
  const testReportsEnabled = on('testReports')
  const testReportsNudge = useTestReportsReadyNudge(testReportsEnabled, hideZzTestJobs, authUserId)
  const bankReturnedEnabled = on('bankReturned')
  const bankReturnedNudge = useBankReturnedPaymentsNudge(bankReturnedEnabled, hideZzTestJobs, authUserId)
  // Held checks (punch list #437, piece 3): the same read the Checks card inside Money in makes, shared, so the two doors agree.
  const heldCheckDay = todayYmdInAppTz()
  const heldCheckRead = useHeldCheckFacts(heldCheckDay, on('heldChecks'))
  const heldChecksShown = useMemo(() => (heldCheckRead.facts ? heldChecksView(heldCheckRead.facts) : null), [heldCheckRead.facts])
  const heldChecksLine = useMemo(() => (heldChecksShown ? heldChecksNeedsYou(heldChecksShown, heldCheckDay) : null), [heldChecksShown, heldCheckDay])
  const submittalsEnabled = on('submittals')
  const submittalsNudge = useSubmittalsNudge(submittalsEnabled)

  const inputs: NeedsYouInputs = {
    role,
    arBankUnallocatedCount: arBank.count,
    arBankEnabled,
    tallyStaleUnlinkedCount,
    tallyUnlinkedCount,
    tallyStaffStalePeopleCount: tallyStaff.peopleCount,
    tallyStaffStaleTxCount: tallyStaff.transactionCount,
    tallyStaffEligible: on('tallyStaff'),
    tallyMinAgeDays: TALLY_STALE_MIN_AGE_DAYS,
    lostBidNudge: lostBids.nudge,
    lostBidNudgeLoading: lostBids.loading,
    bidFollowupsDue,
    teamReviewsOverdue,
    teamReviewCadenceDays,
    roadmapNudges,
    jobFollowupsEnabled,
    jobFollowupCount: jobFollowup.count,
    jobFollowupStageCounts: jobFollowup.stageCounts,
    gcReviewEnabled,
    statementRoundEnabled,
    statementRound,
    gcReviewStatus,
    gcReviewNudge,
    gcReviewIsWednesday: gcReviewWeekdayIndex() === 3,
    bulkDeleteAlerts: bulkDelete.visibleAlerts,
    bulkHoursAlerts: bulkHours.visibleAlerts,
    claimDevRefusedCount: claimDev.visibleCount,
    claimDevLookbackDays: CLAIM_DEV_LOOKBACK_DAYS,
    robotAuditsEnabled,
    robotAuditsPending,
    robotQuestionsWaiting,
    robotLockedShadows,
    d22UncodedEnabled,
    d22UncodedCount,
    lienUnconditionalEnabled: lienEnabled,
    lienUnconditionalOwed: lienReleases.owed,
    lienWaiversToSignEnabled,
    lienWaiversToSign,
    contractNudgeEnabled,
    contractNudge,
    unpricedWorkOrdersEnabled,
    unpricedWorkOrders,
    jobKindGapsEnabled,
    jobKindGaps,
    inKindCreditsEnabled,
    inKindCredits,
    baselineGapsEnabled,
    baselineGaps,
    stagesDoneEnabled,
    stagesDone,
    loadsToCallEnabled,
    loadsToCall,
    startAnswersOwedEnabled,
    startAnswersOwed,
    receiptChasesEnabled,
    receiptChases,
    lineBudgetsReviewEnabled,
    lineBudgetsReview: lineBudgetsReviewRows ? { lines: lineBudgetsReviewRows.lines.length, projects: lineBudgetsReviewRows.jobIds.length, assumedUsd: lineBudgetsReviewRows.assumedUsd, totalUsd: lineBudgetsReviewRows.totalUsd } : null,
    materialsOnSiteEnabled,
    materialsOnSite,
    staleOpenEnabled,
    staleOpen,
    capacityUnderEnabled,
    capacityUnder,
    jobAccountGapsEnabled,
    jobAccountGaps,
    supplyMoveWindowEnabled,
    supplyMoveWindow,
    supplyPaymentsToFinishEnabled,
    supplyPaymentsToFinish,
    vehicleRecordGapsEnabled,
    vehicleRecordGaps,
    priceMatrixEnabled,
    priceMatrixReady,
    priceRequestsLateEnabled: priceMatrixEnabled,
    priceRequestsLate,
    staleClaimsEnabled,
    staleClaims: staleClaimsInput,
    myMoneyEnabled,
    myMoney: myMoneyInput,
    gcFollowUpEnabled,
    gcFollowUp,
    gcHoldsStopCrewEnabled,
    gcHoldsStopCrew,
    permitSkimEnabled,
    permitSkim,
    lookAlikesEnabled,
    lookAlikes,
    customerMessagesEnabled,
    customerMessages,
    todaysSendsEnabled,
    todaysSends: todaysSends.need,
    whileOffEnabled,
    whileOff: whileOff.need,
    taggedNotesEnabled,
    taggedNotes,
    jobPapersEnabled,
    jobPapers,
    signingCodeAfterEnabled,
    signingCodeAfter,
    jobPaperProposalsEnabled,
    jobPaperProposals,
    gcPicksUnreadEnabled,
    gcPicksUnread,
    awayBackDayEnabled,
    awayBackDay: awayBackDay.need,
    lowRatingsEnabled,
    lowRatings,
    contractClausesEnabled,
    contractClauses,
    robotBacklogEnabled,
    robotBacklog: robotBacklogNudge.backlog,
    robotSilenceEnabled,
    robotSilence: robotSilenceNudge.silence,
    robotBlockedEnabled,
    robotBlocked,
    astraCount: astraTasks.length,
    robotFixturesWaitEnabled,
    robotFixturesWait,
    robotAnswered,
    legalReviewEnabled,
    legalReview,
    legalActions: actions.error ? 'unavailable' : actions.data,
    legalFirmActivityEnabled,
    legalFirmActivity,
    testReportsEnabled,
    testReportsReady: testReportsNudge.drafts,
    bankReturnedEnabled,
    bankReturned: bankReturnedNudge.returned,
    bankReturnCases: bankReturnedNudge.cases,
    heldChecks: heldChecksLine,
    todayYmd: todayYmdInAppTz(),
    submittalsEnabled,
    submittalNudge: submittalsNudge.nudge,
    demandDeadlineEnabled: lienEnabled,
    demandDeadlineOverdue,
    lienWatchEnabled: lienEnabled,
    lienWatch,
    docsmitCreditEnabled: lienEnabled && docsmit.setUp,
    docsmitCredit: docsmit.loaded ? { ...docsmit.credit, warn: docsmit.settings.creditWarn, nowIso: new Date().toISOString() } : null,
    lienDeskEnabled: lienEnabled,
    lienDesk: lienDeskData?.summary ?? null,
    lienDeskLeader,
    lienLeaderSign,
    ownerRecordsSignedEnabled,
    ownerRecordsSigned,
    hoursApprovalsEnabled,
    hoursApprovals,
    hoursApprovalsMinAgeDays: HOURS_APPROVALS_MIN_AGE_DAYS,
    typedHoursEnabled: hoursApprovalsEnabled,
    typedHours,
    labelApprovalsEnabled,
    labelApprovals,
    labelApprovalsMinAgeDays: LABEL_APPROVALS_MIN_AGE_DAYS,
    customerWaitingEnabled: on('customerWaiting') && customerWaitingCtx != null,
    customerWaiting,
    dispatchAgedEnabled: on('dispatchAged') && (opts.dispatchAgedEnabled ?? true),
    dispatchAged,
    dispatchMinAgeDays: DISPATCH_REQUESTS_MIN_AGE_DAYS,
    dispatchRedDays: DISPATCH_REQUEST_AGE.redDays,
    hrReportsEnabled,
    hrReportsAged,
    hrReportsMinAgeDays: HR_REPORTS_MIN_AGE_DAYS,
    hrReportsRedDays: HR_PENDING_REPORT_AGE.redDays,
  }

  const items: NeedsYouItem[] = buildNeedsYouItems(inputs)

  const submittal = submittalsNudge.nudge
  const doorData: NeedsYouDoorData = {
    role,
    staleClaimsFirstBidId: staleClaims[0]?.bidId ?? null,
    submittalFirstBidId: {
      'submittal-lead-time': submittal?.leadTime.first?.bidId ?? null,
      'submittal-sent-back': submittal?.sentBack.first?.bidId ?? null,
      'submittal-unopened': submittal?.unopened.first?.bidId ?? null,
      'submittal-not-started': submittal?.notStarted.first?.bidId ?? null,
    },
    returnedCheckIds: bankReturnedNudge.cases?.map((c) => c.mercury_transaction_id) ?? null,
    returnedCheckFirstJobId: bankReturnedNudge.returned?.first?.jobId ?? null,
    heldCheckAct: heldChecksLine?.press.act ?? null,
    testReportFirst: testReportsNudge.drafts?.first ? { jobId: testReportsNudge.drafts.first.jobId, reportId: testReportsNudge.drafts.first.reportId } : null,
    priceRequestsLateBidId: priceRequestsLate?.first.bidId ?? null,
    priceMatrixReadyBidId: priceMatrixReady?.first.bidId ?? null,
    contractClausePaperId: contractClauses[0]?.proposal.paperId ?? null,
    teamReviewFirstId: teamReviewsOverdue[0]?.id ?? null,
    roadmapFirstId: roadmapNudges[0]?.roadmapId ?? null,
    robotAnsweredBidId: robotAnswered?.firstBidId ?? null,
    robotBlockedBidId: robotBlocked.first?.bidId ?? null,
    astraBidId: astraTasks[0]?.id,
    robotFixturesWaitBidId: robotFixturesWait?.first?.bidId ?? null,
    legalReviewKey: legalReview?.firstKey ?? null,
    legalFirmActivityKey: legalFirmActivity?.firstKey ?? null,
    demandDeadlineJobId: demandDeadlineOverdue?.jobIds[0] ?? null,
    lienBatchGcId: lienDeskData?.summary.leader.batches?.[0]?.gcId ?? null,
    ownerRecordsJobId: ownerRecordsSigned?.first.jobId ?? null,
    lienServeFirstJobId: [...(lienWatch?.serveDue ?? [])].sort((a, b) => a.serveDue.localeCompare(b.serveDue))[0]?.jobId ?? null,
    bulkHoursTypist: bulkHours.visibleAlerts?.[0] ? { actorId: bulkHours.visibleAlerts[0].actorId, actorName: bulkHours.visibleAlerts[0].actorName } : null,
    customerWaitingInboxHref: customerWaitingCtx?.inboxHref ?? null,
    lowRatingContactId: lowRatings?.need.first?.contactId ?? null,
    whileOffFirst: whileOff.need?.first ?? null,
    lookAlikeCity: lookAlikes?.city ?? null,
    awayBackFirstUserId: awayBackDay.need?.first.userId ?? null,
    stagesDoneFirstJobId: stagesDone?.rows[0]?.jobId ?? null,
    paperProposalFirstJobId: jobPaperProposals?.rows[0]?.jobId ?? null,
    gcPicksFirstBuilderId: gcPicksUnread?.rows[0]?.builderId || null,
    gcHoldsStopCrewProjectIds: gcHoldsStopCrew?.rows.map((r) => r.projectId) ?? [],
    startOwedFirst: startAnswersOwed?.sites[0] ? { developmentId: startAnswersOwed.sites[0].developmentId, jobId: startAnswersOwed.sites[0].jobId } : null,
    materialsStaleJobId: materialsOnSite?.staleJobId ?? null,
    materialsMissingJobId: materialsOnSite?.missingJobId ?? null,
    inKindCreditFirst: inKindCredits?.due[0] ? { customerId: inKindCredits.due[0].customerId, arrangementId: inKindCredits.due[0].arrangementId, month: inKindCredits.due[0].month } : null,
  }

  return {
    items,
    inputs,
    doorData,
    officeEligible,
    /** The Board's four dots for the Needs you card's strip (v2.7334); null off the office, with no desk, or with nothing on it. */
    lienDeskCard: lienDeskCardModel,
    /** Whether the leader's lien sources are still being read: the short Dashboard holds its list back until they are in, so it never says nothing waits too early. */
    reading: { lienDesk: lienDeskLoading, lienWaivers: lienSignature.loading },
    /** The Lien desk's own read, for the office's Waiting on card (punch list #365, PR 2), so the desk is read once a page. */
    lienDeskData,
    /** The hosts' windows and nudges: what a press opens, what a close refetches, what a secondary link snoozes. */
    handles: {
      tallyUnlinkedCount,
      /** The purchases line's re-read after a save on the deck (v2.6071, punch list #178). */
      refetchTallyUnlinkedCounts,
      /** The move window's re-read after a save on the deck (v2.6086, punch list #178). */
      reloadSupplyMoveWindow,
      /** The two windows of v2.6096 (punch list #178): the round's and the returned check's lines re-read on close. */
      reloadStatementRound,
      /** The owner's weekly review window (punch list #234, PR 1c): its rows, and the re-read after a stamp. */
      lineBudgetsReviewRows,
      reloadLineBudgetsReview,
      reloadBankReturned: bankReturnedNudge.reload,
      /** Held checks (punch list #437, piece 3): what was read, what the card draws and the line itself, for the line's presses. */
      heldChecks: { facts: heldCheckRead.facts, view: heldChecksShown, line: heldChecksLine, todayYmd: heldCheckDay },
      arBankUnallocatedCount: arBank.count,
      refetchArBankUnallocatedCount: arBank.refetch,
      refetchStaleTallyStaffFollowUp: tallyStaff.refetch,
      lienReleaseQueue: lienReleases.queue,
      refetchLienReleasesOwed: lienReleases.refetch,
      lienWaiversToSignRows: lienSignature.lanes.toSign,
      refetchLienSignatureLanes: lienSignature.refetch,
      reloadTodaysSends: todaysSends.reload,
      reloadLostBids: lostBids.reload,
      reloadVehicleRecords,
      reloadJobAccountGaps,
      reloadTestReports: testReportsNudge.reload,
      contractNudge,
      gcReviewStatus,
      gcReviewNudge,
      bulkDelete,
      bulkHours,
      claimDev,
      robotBacklogNudge,
      robotSilenceNudge,
    },
  }
}

export type NeedsYouHandles = ReturnType<typeof useNeedsYouInputs>['handles']
