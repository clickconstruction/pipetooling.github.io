/**
 * What a tab sets up by itself the first time a bid is opened on it (finding 1031, punch lists #468 and #469).
 *
 * Two writes are made with no press: the Takeoffs tab saves the takeoff book named Default onto a bid that has
 * none picked, and the Labor and Takeoffs tabs mint the `cost_estimates` row the hours hang on once the bid has
 * count rows. Both ran under the signed-in person with no tag, so the ledger read them as her own change and
 * *Your bids today* said she worked on a bid she only opened.
 *
 * Two rules mend it. Each write carries the tag `open-setup`, one of the app's own
 * (`bid_changes_app_actions()`), so the day list and History read it as the app's. And neither is made on a
 * robot's copy that someone else opens: a look must leave the robot's bid as the robot left it, since an audit
 * compares that copy with hers. The page still shows the Default book and the labor it can read. It saves
 * nothing.
 */
import { isZzBidName } from './bidPickerRobots'

export type OpenSetupBid = {
  twin_source_bid_id?: string | null
  project_name?: string | null
  created_by?: string | null
  estimator_id?: string | null
}

/**
 * A robot's copy: a bid that names the bid it was made from, or a ZZ bid a robot made or holds (a copy made
 * before the stamp was kept, or a backtest). A person's own `ZZ Test` bid is not one, and neither is a real bid
 * a robot is assigned to.
 */
export function isRobotCopy(bid: OpenSetupBid | null | undefined, twinUserIds: ReadonlySet<string>): boolean {
  if (!bid) return false
  if (bid.twin_source_bid_id) return true
  if (!isZzBidName(bid.project_name)) return false
  return (bid.created_by != null && twinUserIds.has(bid.created_by)) || (bid.estimator_id != null && twinUserIds.has(bid.estimator_id))
}

/**
 * Whether the tab holds its own setup back on this bid: it is a robot's copy, and the caller is neither who made
 * it nor its estimator. Those are the two columns the copy's write fence and its seal read, so the robot whose
 * copy it is still gets its setup, and nobody else's look writes to it.
 */
export function openSetupHeld(bid: OpenSetupBid | null | undefined, twinUserIds: ReadonlySet<string>, callerId: string | null | undefined): boolean {
  if (!isRobotCopy(bid, twinUserIds)) return false
  if (!callerId) return true
  return bid!.created_by !== callerId && bid!.estimator_id !== callerId
}
