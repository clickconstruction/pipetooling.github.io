import { astraMessage, type AstraBid } from './astraBid'
import { astraTiming } from './astraTiming'
import type { RobotLine } from './robotLine'

export type AstraRow = {
  id: string
  automatic?: boolean
  hidden?: boolean
  priced?: boolean
  mine: boolean
  state: AstraBid['state']
  step: string | null
  updated: string | null
  position: number | null
  queuedAt: string | null
  answered: boolean
  requestedAt?: string | null
  legacyDraftAt?: string | null
  pickupAt?: string|null
  completedAt?: string|null
  queueEvent?: string|null
  promoted?: boolean
}
export type AstraFleet = {
  teamQuestions?: import('./teamQuestions').TeamQuestion[]
  pickup?: {enabled: boolean; version: string; ready: number}
  checker: 'missing' | 'stopped' | 'unavailable' | 'enabled'
  checkedAt: string | null
  asOf: string
  busy: boolean
  queued: number
  blocked: number
  review: number
  recovery: number
  rows: AstraRow[]
}

export function astraAge(f: AstraFleet, when: string | null) {
  if (!when) return 'Never'
  const seconds = Math.max(0, Math.floor((Date.parse(f.asOf) - Date.parse(when)) / 1000))
  if (seconds < 60) return 'Just now'
  if (seconds < 3600) return Math.floor(seconds / 60) + 'm ago'
  if (seconds < 86400) return Math.floor(seconds / 3600) + 'h ago'
  return Math.floor(seconds / 86400) + 'd ago'
}

// A claim check normally runs once a minute while idle. A valid running lease
// is stronger evidence than the timestamp of the last idle check.
export function astraAvailability(f: AstraFleet) {
  if (f.checker === 'stopped') return 'Stopped'
  if (f.checker === 'missing') return 'No worker'
  if (f.checker === 'unavailable') return 'Unavailable'
  if (f.checker !== 'enabled') return 'Unknown'
  if (f.busy) return 'Working'
  if (!f.checkedAt) return 'Unknown'
  const age = Date.parse(f.asOf) - Date.parse(f.checkedAt)
  if (!Number.isFinite(age) || age < 0) return 'Unknown'
  if (age > 180_000) return 'Overdue'
  return f.queued > 0 ? 'Queued' : 'Available'
}

export function checkerWords(f: AstraFleet) {
  if (f.checker === 'missing') return 'No dedicated seat'
  if (f.checker === 'unavailable') return 'Seat unavailable'
  if (f.checker === 'stopped') return 'Rounds stopped'
  if (!f.checkedAt) return 'Awaiting first check'
  const age = Date.parse(f.asOf) - Date.parse(f.checkedAt)
  if (!Number.isFinite(age) || age < 0) return 'Last check unknown'
  const last = 'Last check · ' + astraAge(f, f.checkedAt)
  return astraAvailability(f) === 'Overdue' ? 'Check overdue · ' + last : last
}

export function needsAstra(row: AstraRow) {
  return ['waiting', 'review', 'stale', 'held', 'reassigned'].includes(row.state)
}

/** What Astra waits on a person for: the words of the button that opens its sheet, and why. */
export function astraAsks(row: AstraRow): { label: string; why: string } | null {
  if (!row.mine) return null
  const draft = row.priced ? 'bid' : 'count'
  switch (row.state) {
    case 'waiting':
      return row.hidden
        ? { label: 'Open Astra', why: 'Astra stopped on a question you chose to hide' }
        : { label: 'Answer Astra', why: 'Astra has a question for you' }
    case 'review':
      return row.hidden
        ? { label: 'Open Astra', why: `Astra’s ${draft} is ready and hidden, as you chose` }
        : { label: `Check the ${draft}`, why: `Astra’s ${draft} is ready for you to check` }
    case 'stale':
      return { label: 'Check the change', why: 'The bid or its plans changed after Astra started' }
    case 'held':
      return { label: 'See what stopped it', why: 'Astra stopped before it finished' }
    case 'reassigned':
      return { label: 'Open Astra', why: 'The estimator changed, so Astra’s work needs a new start' }
    default:
      return null
  }
}

export function astraLine(f: AstraFleet, row: AstraRow): RobotLine {
  const timing = astraTiming(row, f.asOf)
  const onPlans = row.step === 'fetching' || row.step === 'reading' || !row.step
  const { state, mine, answered, position } = row
  const waiting = needsAstra(row)
  const complete = row.priced && (state === 'review' || state === 'approved')
  const name = complete ? row.hidden ? 'Bid ready · hidden' : state === 'approved' ? 'Bid approved' : 'Review bid'
    : row.automatic && state==='ready' ? 'Ready for automatic pickup' : row.hidden && state==='review' ? 'Count ready · hidden' : {
    ready: 'Ask for a bid',
    queued: row.step === 'takeoff' ? 'Takeoff queued' : answered ? 'Answer saved' : 'Queued',
    running: row.step === 'takeoff' ? 'Building takeoff' : row.step === 'pricing' ? 'Pricing' : onPlans ? 'Reading plans' : row.step === 'validating' ? 'Checking counts' : 'Counting',
    waiting: mine ? 'Needs answer' : 'Awaiting answer',
    review: mine ? 'Review draft' : 'In review',
    approved: 'Draft approved',
    cancelled: 'Cancelled',
    held: 'On hold',
    stale: 'Check plans',
    reassigned: 'Owner changed',
  }[state]
  const info = astraMessage({ enabled: f.checker === 'enabled', event: null, state, step: row.step ?? undefined })
  let line = info
  if (state === 'queued') {
    const next =
      f.checker !== 'enabled'
        ? 'On pause'
        : position === 1
          ? f.busy
            ? 'Next after the current bid'
            : 'Next for pickup'
          : 'Awaiting pickup'
    line = 'Queue ' + position + ' of ' + f.queued + ' · ' + next
  } else if (row.automatic && state==='ready') line = 'The worker picks up ready bids between requests.'
  else if (row.hidden && (state==='review'||state==='waiting')) line = 'Your visibility setting keeps the work hidden.'
  else if (state === 'ready') line = 'Full plumbing bid · Beside me'
  else if (!mine && state !== 'running') line = 'Assigned estimator only'
  else if (state === 'approved') line = 'Internal draft only'
  return {
    head: 'Astra · ' + name,
    line: state === 'queued'
      ? f.checker !== 'enabled' ? 'Paused' : position ? '#' + position + ' of ' + f.queued : 'Awaiting pickup'
      : timing?.elapsed ?? '',
    detail: line,
    timeHint: timing?.hint,
    group: waiting
      ? mine
        ? 'waits'
        : 'left'
      : state === 'running'
        ? 'working'
        : state === 'approved'
          ? 'done'
          : 'none',
    tone: waiting
      ? 'amber'
      : state === 'approved'
        ? 'green'
        : state === 'running' || state === 'queued'
          ? 'blue'
          : 'gray',
    press: null,
    asks: astraAsks(row) ?? undefined,
    bar: state === 'waiting' && row.step === 'takeoff' ? ['done', 'done', 'question', 'todo', 'todo']
      : state === 'queued' && row.step === 'takeoff' ? ['done', 'done', 'todo', 'todo', 'todo']
      : complete ? ['done', 'done', 'done', 'done', 'done']
      : state === 'running' && row.step === 'takeoff' ? ['done', 'done', 'now', 'todo', 'todo']
      : state === 'running' && row.step === 'pricing' ? ['done', 'done', 'done', 'now', 'todo']
      : state === 'queued' ? ['todo', 'todo', 'todo', 'todo', 'todo']
      : state === 'running' ? onPlans
        ? ['now', 'todo', 'todo', 'todo', 'todo']
        : ['done', 'now', 'todo', 'todo', 'todo']
      : state === 'waiting' ? ['done', 'question', 'todo', 'todo', 'todo']
      : state === 'review' ? ['done', 'waiting', 'todo', 'todo', 'todo']
      : state === 'approved' ? ['done', 'done', 'todo', 'todo', 'todo']
      : null,
  }
}
