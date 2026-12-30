import type { BidWithBuilder } from '../../types/bidWithBuilder'
import type { AstraFleet } from './astraFleet'

export type TeamQuestion = { id: string; owner: string; question: string }

// Use only the server's question-only projection. Fail closed if the bid or
// assignment changed between the fleet and board reads.
export function questionForBid(
  fleet: AstraFleet | null | undefined,
  bid: BidWithBuilder,
) {
  if (
    !bid.estimator_id ||
    bid.robot_way !== 'beside' ||
    bid.robot_opt_out ||
    bid.astra_end_only ||
    bid.bid_date_sent ||
    bid.outcome ||
    bid.working_board_archived_at ||
    bid.adopted_into_bid_id ||
    bid.twin_source_bid_id
  )
    return null
  const q = fleet?.teamQuestions?.find(
    (item) => item.id === bid.id && item.owner === bid.estimator_id,
  )
  if (!q?.question?.trim()) return null
  const row = fleet?.rows.find((item) => item.id === bid.id)
  if (row && (row.hidden || row.state !== 'waiting')) return null
  return q.question.trim()
}

export function estimatorLabel(bid: BidWithBuilder) {
  const user = Array.isArray(bid.estimator) ? bid.estimator[0] : bid.estimator
  return (
    (user?.id === bid.estimator_id && user?.name?.trim()) ||
    'Assigned estimator'
  )
}
