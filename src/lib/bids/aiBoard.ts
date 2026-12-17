import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { bidEligibleForWorkingBoardArchive } from '../workingBoardArchiveEligibility'
import {
  BID_WORKFLOW_TABS,
  bidsTabOpenFor,
  canOpenBids,
  type BidWorkflowTabKey,
} from './bidsTabAccess'
import { deriveBidFlow, type BidFlowFacts } from './bidFlow'
import type { RobotLine } from './robotLine'

export type AiView = 'plans' | BidWorkflowTabKey
export const aiTabs: readonly AiView[] = ['plans', ...BID_WORKFLOW_TABS]
export const viewNames: Record<AiView, string> = {
  plans: 'Plans',
  counts: 'Counts',
  takeoffs: 'Takeoffs',
  labor: 'Labor',
  pricing: 'Pricing',
  'cover-letter': 'Cover Letter',
  submittals: 'Submittals',
  rfi: 'RFI',
  'change-order': 'Change Order',
  'lien-release': 'Lien Release',
}
export function canUseAiBoard(role: string | null | undefined) {
  return (
    canOpenBids(role) &&
    bidsTabOpenFor('counts', role) &&
    bidsTabOpenFor('pricing', role)
  )
}

type Scope = Pick<
  BidWithBuilder,
  | 'service_type_id'
  | 'bid_date_sent'
  | 'working_board_archived_at'
  | 'outcome'
  | 'adopted_into_bid_id'
  | 'twin_source_bid_id'
  | 'project_name'
>
// Only pass the People partition. A previous trade can still be in memory during a reload.
export function onAiBoard(bid: Scope, trade: string) {
  return (
    !!trade &&
    bid.service_type_id === trade &&
    !bid.adopted_into_bid_id &&
    !bid.twin_source_bid_id &&
    !/^zz[\s_-]*test/i.test(bid.project_name ?? '') &&
    !bid.working_board_archived_at &&
    bidEligibleForWorkingBoardArchive(bid)
  )
}

export const groups = [
  'Needs your attention',
  'Due today',
  'Upcoming',
  'Past due · Confirm status',
  'No due date',
] as const
export function priority(
  due: string | null,
  today: string,
  questions: number,
  robot?: RobotLine['group'],
) {
  if (questions > 0 || robot === 'waits' || robot === 'blind') return 0
  if (!due) return 4
  return due === today ? 1 : due > today ? 2 : 3
}

export function describeBid(
  bid: BidWithBuilder,
  facts: BidFlowFacts | undefined,
  extraPlans: boolean,
  questions: number,
  line: RobotLine | null,
  today: string,
) {
  const flow = deriveBidFlow(bid, facts)
  const builder = bid.bids_gc_builders?.name || bid.customers?.name || ''
  const owner =
    (Array.isArray(bid.estimator) ? bid.estimator[0] : bid.estimator)?.name ||
    'Unassigned'
  const number = bid.bid_number
    ? 'b' + bid.bid_number.replace(/^b/i, '')
    : 'No number'
  const name = bid.project_name || 'Unnamed bid'
  const group = priority(bid.bid_due_date, today, questions, line?.group)
  const signals = {
    plans: !!(
      bid.plans_link?.trim() ||
      bid.count_tooling_plans_link?.trim() ||
      bid.count_tooling_link?.trim() ||
      extraPlans
    ),
    counts: facts?.hasCounts,
    takeoffs: facts?.hasTakeoffLines,
    pricing: (bid.bid_value ?? 0) > 0 || facts?.hasPriceAssignments,
    'cover-letter': facts?.hasRoom,
    labor: undefined,
  }
  const next = questions
    ? questions === 1
      ? '1 question'
      : questions + ' questions'
    : line?.group === 'waits' || line?.group === 'blind'
      ? line.press?.label || 'Review status'
      : !bid.bid_due_date || bid.bid_due_date < today
        ? 'Confirm deadline'
        : flow.loading
          ? 'Check progress'
          : (flow.next?.label ?? 'Review bid')
  return {
    bid,
    name,
    owner,
    builder,
    number,
    signals,
    group,
    next,
    line,
    questions,
    flow,
    sortKey: (bid.bid_due_date || '9999') + ' ' + (bid.bid_due_time || '99'),
    search: [name, number, builder, owner].join(' ').toLowerCase(),
  }
}
export type AiRow = ReturnType<typeof describeBid>
export function orderRows(
  a: Pick<AiRow, 'group' | 'sortKey' | 'name'>,
  b: Pick<AiRow, 'group' | 'sortKey' | 'name'>,
) {
  return (
    a.group - b.group ||
    (a.group === 3 ? -1 : 1) * a.sortKey.localeCompare(b.sortKey) ||
    a.name.localeCompare(b.name)
  )
}
