/**
 * The six windows the Bids page's robot layer opens: the envelope at send, the status and
 * needs sheets behind the robot icon, the left-to-you sheet behind the mark (v2.5751), the
 * reference grade, and the robot-vs-ours comparison. Moved out of `src/pages/Bids.tsx`
 * verbatim (the Bids map's step 5); `useBidRobotLayer` holds their state, the page hands in
 * the doors that lead back into it.
 */
import { useMemo } from 'react'
import type { User } from '@supabase/supabase-js'
import { useBidFlowFacts } from '../../hooks/useBidFlowFacts'
import type { BidRobotLayer } from '../../hooks/useBidRobotLayer'
import type { BidFormFocus } from '../../lib/bids/bidFormFocus'
import type { BidsTabKey } from '../../lib/bids/bidsTabAccess'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { ringProgressFor } from '../../lib/bids/robotProgress'
import { buildRobotStage } from '../../lib/bids/robotStage'
import { RobotBidComparisonModal } from './RobotBidComparisonModal'
import { RobotEnvelopeModal } from './RobotEnvelopeModal'
import { RobotLeftToYouSheet } from './RobotLeftToYouSheet'
import { RobotNeedsSheet } from './RobotNeedsSheet'
import { RobotReferenceGradeModal } from './RobotReferenceGradeModal'
import { RobotStatusSheet } from './RobotStatusSheet'

export function BidsRobotOverlays({
  robot,
  authUser,
  selectBidsTab,
  selectBidAndSyncUrl,
  openEditBid,
  serviceTypes,
  openRobotFixtures,
  onReloadBids,
}: {
  onReloadBids?: () => void
  robot: BidRobotLayer
  authUser: User | null
  selectBidsTab: (tab: BidsTabKey) => void
  selectBidAndSyncUrl: (bid: BidWithBuilder, tab: BidsTabKey) => void
  openEditBid: (bid: BidWithBuilder, opts?: { focus?: BidFormFocus; tab?: 'bid' | 'edit' }) => void
  /** v2.4165: the plans card on the needs sheet opens the bid's division folder. */
  serviceTypes?: ReadonlyArray<{ id: string; name: string }>
  /** Robot fixtures (punch list #221, PR 3b): the status sheet's door to the fixtures window on the Counts tab. */
  openRobotFixtures?: (bid: BidWithBuilder) => void
}) {
  const {
    robotEnvelope,
    setRobotEnvelope,
    setFocusAuditId,
    robotStatusBid,
    setRobotStatusBid,
    robotRowInputFor,
    twinBidBySourceId,
    setRobotComparePair,
    toggleRobotRequest,
    bumpShadowRuns,
    robotNeedsBid,
    setRobotNeedsBid,
    openQuestionsByBidId,
    answerRobotQuestion,
    robotGradeBid,
    setRobotGradeBid,
    referencePresence,
    robotComparePair,
    robotProgressFor,
    robotProgressRowFor,
    leaveToMe,
    robotWayChoiceFor,
    setRobotWay,
    robotLeftBid,
    setRobotLeftBid,
    letRobotBackIn,
    robotStatusReadRun,
    openRobotStatusRun,
    robotStepsFor,
  } = robot
  // Her standing a step, for the six boxes at the top of the robot's sheet: read once, when the sheet opens.
  const statusBidIds = useMemo(() => (robotStatusBid ? [robotStatusBid.id] : []), [robotStatusBid])
  const { factsByBid: statusFacts } = useBidFlowFacts(statusBidIds)
  return (
    <>
      {/* v2.3222: the robot's envelope, opened at send — after the row saved with value + date. */}
      <RobotEnvelopeModal
        bid={robotEnvelope?.bid ?? null}
        run={robotEnvelope?.run ?? null}
        authUser={authUser}
        onClose={() => setRobotEnvelope(null)}
        onOpenAudits={(auditId) => { setRobotEnvelope(null); setFocusAuditId(auditId); selectBidsTab('audits') }}
      />

      <RobotStatusSheet
        input={robotStatusBid ? { ...robotRowInputFor(robotStatusBid), bid: robotStatusBid } : null}
        twin={robotStatusBid ? (twinBidBySourceId.get(robotStatusBid.id) ?? null) : null}
        onClose={() => setRobotStatusBid(null)}
        // v2.3222: shells no longer list on any board — the robot's bid opens on its Counts tab.
        onOpenRobotBoard={(twin) => { setRobotStatusBid(null); selectBidAndSyncUrl(twin as BidWithBuilder, 'counts') }}
        onCompare={(twin, source) => { setRobotStatusBid(null); setRobotComparePair({ source: source as BidWithBuilder, twin: twin as BidWithBuilder }) }}
        onToggleRequest={(bid) => { void toggleRobotRequest(bid as BidWithBuilder); bumpShadowRuns() }}
        onOpenQuestions={() => { setRobotStatusBid(null); selectBidsTab('audits') }}
        // v2.5732: the bar on the sheet and Leave this one to me. v2.5751: a sent bid's row only while live.
        progress={robotStatusBid ? ringProgressFor(robotProgressFor(robotStatusBid.id), robotStatusBid) : null}
        onLeaveToMe={(bid) => { void leaveToMe(bid as BidWithBuilder); setRobotStatusBid(null) }}
        // Punch list #468, step 2: the choice of three, where Leave this one to me is. The sheet stays open on Beside me and Blind.
        way={robotStatusBid ? robotWayChoiceFor(robotStatusBid) : null}
        onPickWay={(bid, way) => { void setRobotWay(bid as BidWithBuilder, way) }}
        runOpenAtStart={robotStatusReadRun}
        stage={robotStatusBid ? (() => { const row = robotProgressRowFor(robotStatusBid.id); return row ? buildRobotStage(row, robotStatusBid, Date.now()) : null })() : null}
        onOpenFixtures={openRobotFixtures ? (bid) => { setRobotStatusBid(null); openRobotFixtures(bid as BidWithBuilder) } : undefined}
        robotSteps={robotStatusBid ? robotStepsFor(robotStatusBid, statusFacts[robotStatusBid.id]) : null}
        onReloadBids={onReloadBids}
        onOpenCheck={(bid) => { setRobotStatusBid(null); selectBidAndSyncUrl(bid as BidWithBuilder, 'counts') }}
      />

      {/* v2.5751: the mark's sheet — what left to you means, and Let the robot back in. */}
      <RobotLeftToYouSheet
        bid={robotLeftBid}
        onClose={() => setRobotLeftBid(null)}
        onLetBackIn={(bid) => { void letRobotBackIn(bid as BidWithBuilder); setRobotLeftBid(null) }}
      />

      <RobotNeedsSheet
        bid={robotNeedsBid}
        questions={robotNeedsBid ? (openQuestionsByBidId.get(robotNeedsBid.id) ?? []) : []}
        onClose={() => setRobotNeedsBid(null)}
        onEditBid={(bid, opts) => openEditBid(bid as BidWithBuilder, opts)}
        onAnswer={answerRobotQuestion}
        serviceTypeName={robotNeedsBid ? (serviceTypes?.find((st) => st.id === robotNeedsBid.service_type_id)?.name ?? '') : ''}
      />

      <RobotReferenceGradeModal
        bid={robotGradeBid}
        presence={robotGradeBid ? (referencePresence.get(robotGradeBid.id) ?? null) : null}
        onClose={() => setRobotGradeBid(null)}
        onEditBid={(bid) => openEditBid(bid as BidWithBuilder)}
      />

      <RobotBidComparisonModal
        pair={robotComparePair}
        onClose={() => setRobotComparePair(null)}
        onOpenBidTab={(bid, tab) => selectBidAndSyncUrl(bid as BidWithBuilder, tab)}
        // v2.3222: the robot's bid opens on its Counts tab — shells no longer list on a board.
        onOpenRobotBoard={(twin) => selectBidAndSyncUrl(twin as BidWithBuilder, 'counts')}
        // v2.5751: a sent bid's live run — its sentence here, and the door to the status sheet's Read the run.
        liveLine={robotComparePair ? (ringProgressFor(robotProgressFor(robotComparePair.source.id), robotComparePair.source)?.sentence ?? null) : null}
        onReadRun={(source) => openRobotStatusRun(source as BidWithBuilder)}
      />
    </>
  )
}
