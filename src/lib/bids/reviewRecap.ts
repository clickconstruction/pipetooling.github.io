import type { BidWithBuilder } from '../../types/bidWithBuilder'
import type { AstraRow } from './astraFleet'
import type { PickerReview } from './reviewPicker'
import {
  changesSince,
  countDecision,
  decisionNames,
  type Change,
  type CountRecord,
  type Decision,
  type Snapshot,
} from './reviewJournal'

export type RecapRow = {
  id: string
  seen: string | null
  revision?: string
  previous?: Snapshot | null
  current?: Snapshot | null
  notes?: Decision[]
  answers?: { question: string; answer: string; at: string; earlier: boolean }[]
  counts?: CountRecord[]
}

export function canPreview(bid: BidWithBuilder, row: AstraRow | undefined, review: PickerReview) {
  const { userId, restricted, trainingIds, reads } = review
  return !!(
    userId &&
    !restricted &&
    trainingIds &&
    !trainingIds.includes(userId) &&
    reads.astra === 'read' &&
    bid.estimator_id === userId &&
    bid.robot_way === 'beside' &&
    !bid.astra_end_only &&
    !bid.robot_opt_out &&
    !bid.twin_source_bid_id &&
    !bid.bid_date_sent &&
    !bid.outcome &&
    !bid.working_board_archived_at &&
    !bid.adopted_into_bid_id &&
    row?.id === bid.id &&
    row.mine &&
    !row.hidden &&
    row.step !== 'changed' &&
    ['review', 'approved', 'waiting', 'queued', 'running', 'held'].includes(row.state)
  )
}

export function recapOf(row: RecapRow) {
  const { current, previous } = row
  const changes: Change[] = []
  if (row.seen && current && previous) {
    const busy = (snap: Snapshot) => snap.state === 'queued' || snap.state === 'running'
    for (const change of changesSince(previous, current)) {
      if (change.label === 'Worker step' || (change.label === 'Progress' && busy(previous) && busy(current)))
        continue
      changes.push(change)
    }
  }
  const revisionChanged = !!(current && previous && previous.revision !== current.revision)
  const decisions = [
    ...(row.notes ?? []).map((n) => ({
      at: n.at,
      label: decisionNames[n.choice],
      subject: n.subject.startsWith('Bid note · ') ? 'Bid note' : n.subject,
      detail: n.detail,
      earlier: n.revision !== row.revision,
    })),
    ...(row.answers ?? []).map((a) => ({
      at: a.at,
      label: 'Your answer',
      question: a.question,
      subject: a.question,
      detail: a.answer,
      earlier: a.earlier,
    })),
    ...(row.counts ?? []).map((c) => ({
      at: c.at,
      label: 'Count',
      subject: c.item || 'Fixture',
      detail: countDecision(c),
      earlier: false,
    })),
  ]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, 5)
  return {
    seen: row.seen,
    changes,
    decisions,
    revisionChanged,
    label: changes.length
      ? changes.length + (changes.length === 1 ? ' change' : ' changes')
      : !row.seen
        ? 'First review'
        : decisions.length
          ? 'See my last decision'
          : 'Last visit',
  }
}
export type ReviewRecap = ReturnType<typeof recapOf>
