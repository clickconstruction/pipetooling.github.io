import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { isZzBidName } from '../bids/bidPickerRobots'
import type { PermitComparisons } from './bidPermitComparison'

export type Clue = {
  state: 'missing' | 'suggest' | 'conflict' | 'clear' | 'reviewed'
  v: string
  e: [string, string, number, boolean][]
}
export type BidLabels = {
  bid_id: string
  category: string | null
  work: string | null
  revision: string
  reviewed: boolean
  seed: [Clue, Clue] | null
}
export type LabelMap = ReadonlyMap<string, BidLabels>
export type LabelBid = Pick<BidWithBuilder, 'id' | 'project_name' | 'bid_number' | 'estimator_id' | 'account_manager_id' |
  'adopted_into_bid_id' | 'twin_source_bid_id' | 'working_board_archived_at' | 'bid_date_sent' | 'estimator'>
export function eligibleLabelBid(b: LabelBid, comparisons?: PermitComparisons) {
  return comparisons?.has(b.id) && !b.adopted_into_bid_id && !b.twin_source_bid_id && !isZzBidName(b.project_name)
}
export function editable(b: LabelBid, userId: string, dev: boolean, readOnly: boolean) {
  return !!userId && !readOnly && (dev || !b.estimator_id || b.estimator_id === userId || b.account_manager_id === userId)
}
export const needsLabels = (r?: BidLabels) => !r?.category || !r.work
export function reviewOrder(b: LabelBid, r?: BidLabels) {
  const conflict = (!r?.category && r?.seed?.[0].state === 'conflict') || (!r?.work && r?.seed?.[1].state === 'conflict')
  return (b.working_board_archived_at ? 4 : b.bid_date_sent ? 2 : 0) + (conflict ? 0 : 1)
}
export const workName = (s: string) => s === 'New' ? 'New build' : s
