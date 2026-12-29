/**
 * A bid's robot line with its presses wired (punch list #468, step 3): the one thing every place a person's
 * bid is drawn mounts, so the Bid Board, the Working board and the head of the bid's tabs read the same words
 * and open the same sheets. `robotLineFor` writes the line; `robotLineOpens` says what a press on the words
 * opens; the press in the line does its own act.
 */
import { useContext } from 'react'
import { AstraSurfaceContext } from './AstraSurface'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { robotLineOpens, robotLinePlain, type RobotLine, type RobotLinePressKey } from '../../lib/bids/robotLine'
import { robotRowState, type RobotRowInput } from '../../lib/bids/robotRowState'
import { RobotLineView } from './RobotLineView'

export type BidRobotLineDoors = {
  /** source bid id → its digital-twin copy. */
  twinBidBySourceId: ReadonlyMap<string, BidWithBuilder>
  inputFor: (bid: BidWithBuilder) => RobotRowInput
  /** The line of words and the bar of five for this bid; null for a decided bid and a bid with nothing to say. */
  lineFor: (bid: BidWithBuilder) => RobotLine | null
  onOpenStatus: (bid: BidWithBuilder) => void
  onOpenNeeds: (bid: BidWithBuilder) => void
  onOpenTwinBid: (twin: BidWithBuilder, source: BidWithBuilder) => void
  /** The sheet of a bid left to her, with Let the robot back in, whose button writes. */
  onOpenLeft?: (bid: BidWithBuilder) => void
}

export function BidRobotLine({
  bid,
  doors,
  onOpenCounts,
  thumb = false,
  separateBar = false,
  inlineBackIn = false,
}: {
  bid: BidWithBuilder
  doors: BidRobotLineDoors
  /** *Check them to see them*: the bid on Counts, where the check is. Left out, the line shows no such press. */
  onOpenCounts?: (bid: BidWithBuilder) => void
  thumb?: boolean
  separateBar?: boolean
  inlineBackIn?: boolean
}) {
  const astra = useContext(AstraSurfaceContext)
  const assist = astra?.line(bid.id)
  if (astra && assist) {
    return <RobotLineView line={assist} separateBar={separateBar} onOpen={() => astra.open(bid.id)} thumb={thumb} />
  }
  const line = doors.lineFor(bid)
  if (!line) return null
  const state = robotRowState(doors.inputFor(bid))
  const twin = doors.twinBidBySourceId.get(bid.id)
  const opens = robotLineOpens(state, { sent: !!bid.bid_date_sent, hasTwin: !!twin })
  const onOpen =
    opens === 'status'
      ? () => doors.onOpenStatus(bid)
      : opens === 'needs'
        ? () => doors.onOpenNeeds(bid)
        : opens === 'compare' && twin
          ? () => doors.onOpenTwinBid(twin, bid)
          : opens === 'left' && doors.onOpenLeft
            ? () => doors.onOpenLeft!(bid)
            : undefined
  const onPress = (key: RobotLinePressKey) => {
    if (key === 'needs') doors.onOpenNeeds(bid)
    else if (key === 'check') onOpenCounts?.(bid)
    else if (key === 'compare' && twin) doors.onOpenTwinBid(twin, bid)
    else if (key === 'back-in') doors.onOpenLeft?.(bid)
  }
  const key = line.press?.key
  const pressDoes = key === 'compare' ? !!twin : key === 'back-in' ? !!doors.onOpenLeft : key === 'check' ? !!onOpenCounts : !!key
  return (
    <div title={robotLinePlain(line)} style={{ alignSelf: 'stretch', minWidth: 0 }}>
      <RobotLineView
        separateBar={separateBar}
        line={line}
        onOpen={onOpen}
        onPress={pressDoes ? onPress : undefined}
        thumb={thumb}
        inlineBackIn={inlineBackIn && opens === 'left'}
      />
    </div>
  )
}
