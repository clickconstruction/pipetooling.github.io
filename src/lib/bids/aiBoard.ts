import type { BidWithBuilder } from '../../types/bidWithBuilder'
import {
  formatWorkDateYmdFriendly,
  formatWorkDateYmdWeekdayShortFriendly,
  ymdDaysBetween,
} from '../../utils/dateUtils'
import { plainSentence } from '../valuesInPlace'
import { formatBidDueTime } from './formatBidDueTime'
import {
  BID_WORKFLOW_TABS,
  bidsTabOpenFor,
  canOpenBids,
  type BidWorkflowTabKey,
} from './bidsTabAccess'
import {
  bidFlowNeedsPrice,
  deriveBidFlow,
  type BidFlow,
  type BidFlowFacts,
  type BidFlowStepKey,
} from './bidFlow'
import { needsDoorFor, type BidFormFocus } from './bidFormFocus'
import { gcLettersOwed, type GcPacket } from './gcPackets'
import type { RobotLine } from './robotLine'
import { robotGaps } from './robotRowState'
import { formatAddressWithoutZip } from './bidContactInfo'
import { getSubmissionSectionKey } from './submissionSections'

export type AiView = 'plans' | BidWorkflowTabKey
export const aiTabs: readonly AiView[] = ['plans', ...BID_WORKFLOW_TABS]
export const viewNames: Record<AiView, string> = {
  plans: 'Search drawings',
  robot: 'Robot Review',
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
type Packets = ReadonlyArray<GcPacket>
// Only pass the People partition. A previous trade can still be in memory during a reload.
export function onAiBoard(bid: Scope, trade: string, packets?: Packets) {
  if (
    !trade ||
    bid.service_type_id !== trade ||
    bid.adopted_into_bid_id ||
    bid.twin_source_bid_id ||
    /^zz[\s_-]*test/i.test(bid.project_name ?? '')
  )
    return false
  // Human's rule (`teamTask`): an unsent bid, or a sent one that still owes another GC its letter. The archive
  // only takes an unsent bid off the board.
  const stage = getSubmissionSectionKey(bid)
  if (stage === 'unsent') return !bid.working_board_archived_at
  return stage === 'pending' && gcLettersOwed(packets).partlySent
}

export const groups = [
  'Needs your attention',
  'Due today',
  'Upcoming',
  'Past due · Confirm status',
  'No due date',
] as const
/** The robot cannot start and a person can mend it. A line with no press waits on nobody: a bid in line, or a trade no robot bids. */
export function robotIsStopped(line: RobotLine | null | undefined) {
  return line?.group === 'none' && line.press?.key === 'needs'
}
/** A sealed price is never counted: nobody can act on it until the bid goes out. */
export function priority(
  due: string | null,
  today: string,
  questions: number,
  line?: RobotLine | null,
) {
  if (questions > 0 || line?.group === 'waits' || robotIsStopped(line)) return 0
  if (!due) return 4
  return due === today ? 1 : due > today ? 2 : 3
}

/** When a bid is due, in plain words, and the day itself for the line under them. */
export type AiDue = {
  tone: 'late' | 'soon' | 'later' | 'none'
  words: string
  day: string | null
}
export function aiDue(
  bid: Pick<BidWithBuilder, 'bid_due_date' | 'bid_due_time'>,
  today: string,
): AiDue {
  const ymd = bid.bid_due_date
  const days = ymd ? ymdDaysBetween(today, ymd) : null
  if (!ymd || days == null)
    return { tone: 'none', words: 'No due date', day: null }
  // A bid from another year says which.
  const day =
    ymd.slice(0, 4) === today.slice(0, 4)
      ? formatWorkDateYmdWeekdayShortFriendly(ymd)
      : formatWorkDateYmdFriendly(ymd)
  if (days < 0)
    return {
      tone: 'late',
      words: days === -1 ? '1 day past due' : `${-days} days past due`,
      day,
    }
  const time = formatBidDueTime(bid.bid_due_time)
  if (days < 2)
    return {
      tone: 'soon',
      words: [days ? 'Due tomorrow' : 'Due today', time].filter(Boolean).join(', '),
      day,
    }
  return {
    tone: 'later',
    words: `Due in ${days} days`,
    day: [day, time].filter(Boolean).join(', '),
  }
}

/** What a press on the next step opens. */
export type AiDoor =
  | { kind: 'robot-needs' }
  | { kind: 'robot-status' }
  | { kind: 'edit'; focus: BidFormFocus }
  | { kind: 'tab'; tab: BidWorkflowTabKey; target: ReadonlyArray<string> }
  | { kind: 'details' }
export type AiStep = { label: string; door: AiDoor; why: string | null }

const tab = (
  key: BidWorkflowTabKey,
  target: ReadonlyArray<string> = [],
): AiDoor => ({ kind: 'tab', tab: key, target })
const addPlans: Omit<AiStep, 'why'> = {
  label: 'Add plans',
  door: { kind: 'edit', focus: 'plansLink' },
}
/** The button for each step of the flow. A step that opens a tab names the tab or the act that is on it. */
const flowSteps: Partial<
  Record<
    BidFlowStepKey,
    { label: string } & ({ focus: BidFormFocus } | { tab: BidWorkflowTabKey })
  >
> = {
  drive: { label: 'Add plans', focus: 'plansLink' },
  rfq: { label: 'Send RFQ', tab: 'pricing' },
  tooling: { label: 'Link CountTooling', focus: 'countLink' },
  count: { label: 'Open Counts', tab: 'counts' },
  takeoffs: { label: 'Open Takeoffs', tab: 'takeoffs' },
  price: { label: 'Open Pricing', tab: 'pricing' },
  review: { label: 'Review the price', tab: 'pricing' },
  letter: { label: 'Open Cover Letter', tab: 'cover-letter' },
  filed: { label: 'File the PDF', tab: 'cover-letter' },
  sent: { label: 'Send bid', tab: 'cover-letter' },
}

/** The one thing a bid needs next: a question, what stops the robot, what Astra waits for, then the bid's own step. */
export function nextStep({
  bid,
  flow,
  hasPlans,
  questions,
  line,
  today,
  packets,
  unread = false,
}: {
  bid: BidWithBuilder
  flow: BidFlow
  hasPlans: boolean
  questions: number
  line: RobotLine | null
  today: string
  packets?: Packets
  /** The bid's steps could not be read, so its next step is not known. */
  unread?: boolean
}): AiStep {
  if (questions > 0) {
    const count = questions === 1 ? '1 question' : questions + ' questions'
    return {
      label: 'Answer ' + count,
      door: { kind: 'robot-needs' },
      why: 'The robot asked ' + count,
    }
  }
  if (robotIsStopped(line)) {
    const gap = robotGaps(bid).find((g) => g.required) ?? null
    const door = needsDoorFor({ gap, questions: 0 })
    if (door.kind === 'edit-bid')
      return {
        ...addPlans,
        why: hasPlans
          ? 'Job Plans is empty, so the robot cannot start'
          : 'No plans linked, so the robot cannot start',
      }
    return {
      label: gap?.key === 'plans-unreadable' ? 'Fix access' : 'See what it needs',
      door: { kind: 'robot-needs' },
      why: gap ? gap.label + ', so the robot cannot start' : 'The robot cannot start',
    }
  }
  if (line?.group === 'waits') {
    if (line.press?.key === 'check')
      return {
        label: 'Check the fixtures',
        door: tab('counts'),
        why: plainSentence(line.line),
      }
    return {
      label: line.asks?.label ?? line.press?.label ?? 'See what it needs',
      door: { kind: line.press?.key === 'needs' ? 'robot-needs' : 'robot-status' },
      why: line.asks?.why ?? plainSentence(line.head),
    }
  }
  const owed = gcLettersOwed(packets)
  if (bid.bid_date_sent && owed.partlySent)
    return {
      label: 'Submit letter',
      door: tab('cover-letter'),
      why: `Sent to ${owed.sent} of ${owed.total} GCs`,
    }
  if (flow.loading) return { label: 'Check progress', door: { kind: 'details' }, why: unread ? 'Its steps could not be read' : null }
  if (bidFlowNeedsPrice(bid, flow))
    return { label: 'Check price', door: tab('pricing', ['pricing-header']), why: null }
  // The flow takes a Drive folder for the plans. Before any work has started, a folder with no plans is not enough.
  const step = flow.next
  if (step && !hasPlans && ['drive', 'rfq', 'tooling'].includes(step.key))
    return { ...addPlans, why: null }
  const known = step && flowSteps[step.key]
  if (known)
    return {
      label: known.label,
      door:
        'focus' in known
          ? { kind: 'edit', focus: known.focus }
          : tab(known.tab, step.target),
      why: null,
    }
  if (!bid.bid_due_date || bid.bid_due_date < today)
    return {
      label: 'Confirm deadline',
      door: { kind: 'edit', focus: 'dueDate' },
      why: null,
    }
  return { label: 'Review bid', door: { kind: 'details' }, why: null }
}

/** A comma or a period is not worth a missed bid: *12 Elm St Austin* finds *12 Elm St., Austin*. */
const searchable = (text: string) =>
  text
    .toLowerCase()
    .replace(/[.,#]+/g, ' ')
    .trim()

export function describeBid(
  bid: BidWithBuilder,
  facts: BidFlowFacts | undefined,
  extraPlans: boolean,
  questions: number,
  line: RobotLine | null,
  today: string,
  packets?: Packets,
  unread = false,
) {
  const flow = deriveBidFlow(bid, facts)
  // The robot estimates before a bid goes out, so nothing that stops it matters once one has.
  const stoppedLate = !!bid.bid_date_sent && robotIsStopped(line)
  const live = stoppedLate ? null : line
  const builder = bid.bids_gc_builders?.name || bid.customers?.name || ''
  const owner =
    (Array.isArray(bid.estimator) ? bid.estimator[0] : bid.estimator)?.name ||
    'Unassigned'
  const number = bid.bid_number
    ? 'b' + bid.bid_number.replace(/^b/i, '')
    : 'No number'
  const name = bid.project_name || 'Unnamed bid'
  const address = formatAddressWithoutZip(bid.address ?? null)
  const group = priority(bid.bid_due_date, today, questions, live)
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
  const next = nextStep({
    bid,
    flow,
    hasPlans: signals.plans,
    questions,
    line: live,
    today,
    packets,
    unread,
  })
  return {
    bid,
    name,
    owner,
    builder,
    number,
    address,
    /** Null until someone puts an amount on the bid. A zero is the form's empty box. */
    amount: Number(bid.bid_value) > 0 ? Number(bid.bid_value) : null,
    due: aiDue(bid, today),
    signals,
    group,
    next,
    line: live,
    questions,
    flow,
    sortKey: (bid.bid_due_date || '9999') + ' ' + (bid.bid_due_time || '99'),
    search: searchable(
      [name, number, builder, owner, bid.address ?? ''].join(' '),
    ),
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

/** Every word typed is somewhere in the bid's number, project, GC, estimator or address. */
export function matchesSearch(row: Pick<AiRow, 'search'>, query: string) {
  return searchable(query)
    .split(/\s+/)
    .every((word) => row.search.includes(word))
}

/** The filters over the list, in the order of their buttons. One is on at a time. */
export const aiFilters = ['all', 'needs', 'working', 'late', 'mine'] as const
export type AiFilter = (typeof aiFilters)[number]
export const filterNames: Record<AiFilter, string> = {
  all: 'All',
  needs: 'Needs you',
  working: 'Robot working',
  late: 'Past due',
  mine: 'My bids',
}
export const isAiFilter = (value: unknown): value is AiFilter =>
  aiFilters.some((f) => f === value)

type Filterable = Pick<AiRow, 'bid' | 'group' | 'line' | 'due'>
type IsMine = (bid: BidWithBuilder) => boolean
/** Needs you is the first group's own rule, so the button and the heading never disagree. */
export function inFilter(row: Filterable, filter: AiFilter, isMine: IsMine) {
  switch (filter) {
    case 'all':
      return true
    case 'needs':
      return row.group === 0
    case 'working':
      return row.line?.group === 'working'
    case 'late':
      return row.due.tone === 'late'
    case 'mine':
      return isMine(row.bid)
  }
}
export function countFilters(rows: readonly Filterable[], isMine: IsMine) {
  return Object.fromEntries(
    aiFilters.map((f) => [
      f,
      rows.filter((row) => inFilter(row, f, isMine)).length,
    ]),
  ) as Record<AiFilter, number>
}

/**
 * The filter that is on before a person presses one: an estimator starts on their own bids, everyone else on all of
 * them (pick 2 of punch list #517, settled 2026-12-17).
 */
export function startingFilter(role: string | null): AiFilter {
  return role === 'estimator' ? 'mine' : 'all'
}
