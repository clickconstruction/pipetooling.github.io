import type { BidWithBuilder } from '../../types/bidWithBuilder'
import type { AiReads } from './aiBoardReads'
import type { AstraFleet, AstraRow } from './astraFleet'
import {
  ROBOT_LINE_STEPS,
  ROBOT_LINE_STEP_WORDS,
  ROBOT_LINE_WORDS,
  robotLinePlain,
  type RobotLine,
  type RobotLinePart,
} from './robotLine'
import type { RobotOpenQuestion } from './robotOpenQuestion'
import { questionForBid } from './teamQuestions'

export type PickerReview = {
  userId?: string
  restricted: boolean
  trainingIds: readonly string[] | null
  lineFor: (bid: BidWithBuilder) => RobotLine | null
  questions: ReadonlyMap<string, readonly RobotOpenQuestion[]>
  capped: boolean
  reads: Omit<AiReads, 'progress'>
  refresh: () => void
}

export type ReviewSummary = {
  label: string
  detail: string
  bar: RobotLinePart[] | null
  tone: 'active' | 'ready' | 'private' | 'muted'
  questions: string[] | null
  mine: boolean
}

function unavailable(label: string, detail: string, locked = false): ReviewSummary {
  return { label, detail, bar: null, tone: locked ? 'private' : 'muted', questions: null, mine: false }
}

function stage(line: RobotLine | null, row: AstraRow | undefined, shared: string | null) {
  const parts = line?.bar
  const step = (part: RobotLinePart) => {
    const key = ROBOT_LINE_STEPS[parts?.indexOf(part) ?? -1]
    return key && ROBOT_LINE_STEP_WORDS[key]
  }
  if (row) {
    if (row.state === 'waiting') return step('question') ? step('question') + ' paused' : 'Awaiting answer'
    if (row.state === 'ready') return row.automatic ? 'Awaiting pickup' : 'Not started'
    if (row.state === 'review') return row.priced ? 'Ready to review' : 'Review counts'
    if (row.state === 'held' && row.step === 'plans') return 'Check plans'
    return line?.head.replace(/^Astra · /, '') || 'Status unavailable'
  }
  if (shared) return 'Awaiting answer'
  if (!line) return 'Status unavailable'
  if (line.press?.key === 'check') return 'Review counts'
  if (line.group === 'done') return line.press?.key === 'compare' ? 'Ready to compare' : 'Finished'
  if (line.group === 'working') return line.tone === 'amber' ? 'Check progress' : step('now') || 'In progress'
  if (line.group === 'waits') return 'Awaiting answer'
  if (line.press?.key === 'needs') return /plan/i.test(line.line) ? 'Needs plans' : 'Needs setup'
  if (line.group === 'left') return 'Left to you'
  return line.line === ROBOT_LINE_WORDS.plumbingOnly ? 'Plumbing only' : 'Not started'
}

// Count only questions we can actually show. Never infer a stage from a shared
// question, nor from the absence of a private fleet row on a colleague's bid.
export function reviewSummary(
  bid: BidWithBuilder,
  source: PickerReview,
  fleet?: AstraFleet,
  row?: AstraRow,
): ReviewSummary {
  const { reads, userId, trainingIds } = source
  if (!userId || source.restricted || bid.twin_source_bid_id)
    return unavailable('Private', 'This review is restricted.', true)
  if (!trainingIds || reads.astra !== 'read')
    return unavailable(
      reads.astra === 'reading' ? 'Checking…' : 'Status unavailable',
      'We could not verify the current review.',
    )
  if (
    row?.hidden ||
    trainingIds.includes(userId) ||
    (!bid.bid_date_sent &&
      (bid.astra_end_only ||
        (bid.estimator_id && trainingIds.includes(bid.estimator_id)) ||
        (!bid.robot_opt_out && bid.robot_way !== 'beside')))
  )
    return unavailable('Blind review', 'This independent review stays private.', true)
  if (bid.robot_opt_out) return unavailable('Left to you', 'Robot work is turned off for this bid.')
  const mine = bid.estimator_id === userId
  if (row && (row.mine !== mine || row.state === 'reassigned'))
    return unavailable('Owner changed', 'Check the current assignment in Robot Review.')
  const shared = questionForBid(fleet, bid)
  const legacyReadable = reads.questions === 'read' && reads.work === 'read'
  const board = row || (legacyReadable && !shared) ? source.lineFor(bid) : null
  const setup = board?.group === 'none' && board.press?.key === 'needs'
  const line = row || mine || board?.bar || setup ? board : null
  if (line?.group === 'blind')
    return unavailable('Blind review', 'This independent review stays private.', true)
  const legacy = mine && legacyReadable ? (source.questions.get(bid.id) ?? []) : []
  const questions = [
    ...new Set([shared, ...legacy.map((q) => q.question.trim())].filter((q): q is string => !!q)),
  ]
  const ready = row ? row.state === 'review' : line?.press?.key === 'check'
  const label = stage(line, row, shared)
  const known = mine && legacyReadable && !source.capped && row?.state !== 'waiting' && !!line
  const unstarted = row?.state === 'ready' || (!row && line?.group === 'none')
  return {
    mine,
    label,
    questions: questions.length || known ? questions : null,
    tone: ready ? 'ready' : line?.tone === 'blue' ? 'active' : 'muted',
    detail: row
      ? (line?.detail ?? '')
      : shared
        ? 'The assigned estimator can answer in Robot Review.'
        : line
          ? robotLinePlain(line)
          : 'Progress is unavailable for this bid.',
    bar: line?.bar ?? (unstarted ? ROBOT_LINE_STEPS.map(() => 'todo') : null),
  }
}
