import type { RobotLine, RobotLinePart } from '../../src/lib/bids/robotLine'
export const people = { mara: 'Mara Chen', ben: 'Ben Ortiz', lena: 'Lena Park', ops: 'Alex Reed', view: 'Sam Lee' }
export type Person = keyof typeof people
export const viewer: { id: Person } = { id: 'mara' }
export type State =
  | 'running'
  | 'waiting'
  | 'queued'
  | 'review'
  | 'held'
  | 'stale'
  | 'approved'
  | 'sealed'
  | 'ready'
  | 'cancelled'
export type Bid = {
  id: string
  name: string
  gc: string
  address: string
  owner: Person
  due: number
  state: State
  step: number
  age: number
  order: number
  questions: string[]
  answers: string[]
  history: string[]
  revision: number
  blind: boolean
  reason?: 'answer' | 'check' | 'request' | 'retry'
  checked?: string[]
  assisted?: boolean
}
export type Fleet = { bids: Bid[]; online: boolean; stopped: boolean; quiet: boolean; sequence: number }
export const stages = ['Plans', 'Counts', 'Takeoff', 'Pricing', 'The number']
export const sink = 'Who supplies the break room sink, SK-1?'
function item(
  id: string,
  name: string,
  gc: string,
  address: string,
  owner: Person,
  due: number,
  state: State,
  step: number,
  age: number,
  event: string,
  extra: Partial<Bid> = {},
): Bid {
  return {
    id,
    name,
    gc,
    address,
    owner,
    due,
    state,
    step,
    age,
    order: 0,
    questions: [],
    answers: [],
    revision: 1,
    history: [event],
    blind: false,
    ...extra,
  }
}
export const initial = (): Bid[] => [
  item(
    '1024',
    'Northline Offices',
    'Harbor Ridge GC',
    '18 Sample Way',
    'mara',
    14,
    'running',
    1,
    2,
    'Fixture tags saved from sheet P2.1.',
    { history: ['Fixture tags saved from sheet P2.1.', 'Indexed 18 sheets.', 'Astra 01 picked up the request.'] },
  ),
  item(
    '1031',
    'Parkside Dental',
    'West Oak Builders',
    '2 Demo Loop',
    'mara',
    14,
    'waiting',
    1,
    8,
    'Astra found a conflict between A1.0 and P6.1.',
    { questions: [sink], assisted: true },
  ),
  item(
    '1018',
    'Cedar Market',
    'Hill Country GC',
    '31 Sample Way',
    'mara',
    15,
    'review',
    1,
    16,
    'Two fixture rows saved for review.',
    { assisted: true },
  ),
  item(
    '1027',
    'Elm Street Clinic',
    'Ash & Pine',
    '76 Fiction Lane',
    'ben',
    15,
    'queued',
    2,
    6,
    'Ben answered the scope question.',
    { order: 1, reason: 'answer', answers: ['Owner supplies'], assisted: true },
  ),
  item(
    '1033',
    'Lakeview Commons',
    'Hillside Group',
    '43 Sample Way',
    'lena',
    16,
    'queued',
    0,
    4,
    'Lena requested a count.',
    { order: 2, reason: 'request' },
  ),
  item(
    '1038',
    'Juniper Coffee',
    'Valley Builders',
    '17 Fiction Lane',
    'mara',
    17,
    'queued',
    0,
    1,
    'Mara requested a count.',
    { order: 3, reason: 'request' },
  ),
  item(
    '1016',
    'Stonebridge Retail',
    'Ash & Pine',
    '23 Example Road',
    'ben',
    14,
    'held',
    1,
    21,
    'Claim expired after the plan index was saved.',
  ),
  item(
    '1021',
    'Westgate Pharmacy',
    'Hillside Group',
    '54 Sample Way',
    'ben',
    15,
    'review',
    3,
    42,
    'Scope draft ready for internal review.',
    { assisted: true },
  ),
  item(
    '1022',
    'Summit Fitness',
    'Harbor Ridge GC',
    '42 Demo Loop',
    'lena',
    16,
    'waiting',
    1,
    65,
    'Astra needs two decisions.',
    { questions: [sink, 'Include the staff sink shown as an alternate?'], assisted: true },
  ),
  item(
    '1014',
    'Willow Creek Library',
    'West Oak Builders',
    '92 Fiction Lane',
    'mara',
    17,
    'sealed',
    5,
    117,
    'Blind estimate sealed.',
    { blind: true },
  ),
  item(
    '1040',
    'Oak Hill Studios',
    'Valley Builders',
    '12 Sample Way',
    'mara',
    18,
    'ready',
    -1,
    73,
    'Issued plans filed.',
  ),
  item(
    '1036',
    'Maple Street Café',
    'Ash & Pine',
    '64 Example Road',
    'ben',
    18,
    'cancelled',
    -1,
    98,
    'Estimator opted out.',
  ),
]
export const start = (): Fleet => ({ bids: initial(), online: true, stopped: false, quiet: false, sequence: 3 })
export const active = (f: Fleet) => f.bids.find((b) => b.state === 'running')
export const queue = (f: Fleet) =>
  f.bids
    .filter((b) => b.state === 'queued')
    .sort((a, b) => {
      const first = a.reason === 'answer',
        second = b.reason === 'answer'
      return first !== second ? (first ? -1 : 1) : first ? b.order - a.order : a.order - b.order
    })
export const mine = (b: Bid) => b.owner === viewer.id
export const needs = (b: Bid) => mine(b) && ['waiting', 'review', 'stale'].includes(b.state)
export const age = (b: Bid) => (b.age ? b.age + 'm ago' : 'Just now')
export const labels: Record<State, string> = {
  running: 'Working',
  waiting: 'Question',
  queued: 'Queued',
  review: 'Review',
  held: 'On hold',
  stale: 'Plans changed',
  approved: 'Approved',
  sealed: 'Sealed',
  ready: 'Available',
  cancelled: 'Opted out',
}
export function status(f: Fleet, b: Bid) {
  if (b.state === 'queued') return (b.reason === 'answer' ? 'Answered' : 'Queued') + ' · #' + (queue(f).indexOf(b) + 1)
  if (b.state === 'running' && f.quiet) return 'Signal overdue'
  if (b.state === 'waiting' && mine(b)) return 'Needs you'
  return labels[b.state]
}
export function detail(f: Fleet, b: Bid) {
  switch (b.state) {
    case 'running':
      return f.quiet
        ? 'No worker signal for 11 minutes'
        : b.blind
          ? 'Independent run in progress'
          : b.step === 0
            ? 'Reading plans'
            : b.step === 1
              ? 'Matching fixture tags on P2.1'
              : 'Tracing cold water on P2.1'
    case 'waiting':
      return b.questions.length > 1
        ? 'Two scope questions'
        : b.questions[0] === sink
          ? 'Who supplies SK-1?'
          : 'Check the staff sink alternate'
    case 'queued':
      return f.stopped
        ? 'Rounds stopped'
        : !f.online
          ? 'Checker overdue'
          : queue(f)[0] === b
            ? 'Next in line'
            : 'Awaiting pickup'
    case 'held':
      return 'Operator verification needed'
    case 'stale':
      return 'Review the new plan set'
    case 'review':
      return b.step === 1 ? 'Check two fixture rows' : 'Review internal draft'
    case 'approved':
      return 'Internal scope approved'
    case 'sealed':
      return 'Blind estimate sealed'
    case 'ready':
      return 'Request fixture counts'
    case 'cancelled':
      return 'No robot on this bid'
  }
}
export function line(f: Fleet, b: Bid): RobotLine {
  const wait = ['review', 'waiting', 'held', 'stale'].includes(b.state)
  const bar: RobotLinePart[] = stages.map((_, i) =>
    i < b.step ? 'done' : i !== b.step ? 'todo' : wait ? 'waiting' : b.state === 'running' ? 'now' : 'todo',
  )
  return {
    group: b.blind
      ? 'blind'
      : b.state === 'cancelled'
        ? 'left'
        : wait
          ? 'waits'
          : b.state === 'running'
            ? 'working'
            : b.state === 'approved'
              ? 'done'
              : 'none',
    tone: wait ? 'amber' : b.state === 'running' ? 'blue' : b.state === 'approved' ? 'green' : 'gray',
    head: 'Astra · ' + status(f, b),
    line: detail(f, b),
    bar: b.step < 0 ? null : bar,
    press: null,
  }
}
export type Action =
  | 'answer'
  | 'check'
  | 'approve'
  | 'beside'
  | 'blind'
  | 'cancel'
  | 'recover'
  | 'stop'
  | 'checker'
  | 'advance'
  | 'signal'
  | 'revision'
export function transition(before: Fleet, id: string, action: Action, input: string[] = []): Fleet {
  const f = structuredClone(before),
    current = active(f)
  const b = f.bids.find((x) => x.id === id)
  function move(row: Bid, state: State, event: string, step = row.step) {
    row.state = state
    row.history.unshift(event)
    row.age = 0
    row.step = step
  }
  function enqueue(row: Bid, reason: Bid['reason'], event: string, step: number) {
    row.reason = reason
    row.order = ++f.sequence
    move(row, 'queued', event, step)
  }
  if (action === 'checker') f.online = !f.online
  if (action === 'signal' && current) {
    if (f.quiet) {
      move(current, 'held', 'Worker claim expired. Operator verification required.')
      f.quiet = false
    } else f.quiet = true
  }
  if (action === 'stop' && viewer.id === 'ops') {
    f.stopped = !f.stopped
    if (f.stopped && current) {
      move(current, 'held', 'Operator stopped rounds. Old claim revoked.')
      f.quiet = false
    }
  }
  if (action === 'advance' && !f.stopped && !f.quiet) {
    const next = queue(f)[0]
    if (current) {
      if (current.step === 0) move(current, 'running', 'Plan index saved.', 1)
      else if (current.blind) move(current, 'sealed', 'Blind estimate sealed.', 5)
      else {
        current.assisted = true
        move(
          current,
          'review',
          current.step === 1 ? 'Two rows ready to check.' : 'Scope draft ready.',
          current.step === 1 ? 1 : 3,
        )
      }
    } else if (next && f.online)
      move(
        next,
        'running',
        next.reason === 'request' ? 'Astra 01 picked up the request.' : 'Astra 01 resumed the saved step.',
      )
  }
  if (!b) return f
  if (action === 'revision' && b.revision === 1 && b.state !== 'cancelled' && b.state !== 'sealed') {
    if (current === b) f.quiet = false
    b.revision++
    b.assisted = true
    b.checked = undefined
    b.answers = []
    b.questions = []
    move(b, 'stale', 'P2.1 replaced. Previous work frozen.', -1)
  }
  if (action === 'recover' && viewer.id === 'ops' && b.state === 'held' && input[0] === 'verified')
    enqueue(b, 'retry', 'Operator verified the old receipt and requeued the request.', b.step)
  if (!mine(b)) return f
  const name = people[viewer.id]
  if (action === 'answer' && b.state === 'waiting' && b.questions.length && input[0]?.trim()) {
    b.answers.push(input[0])
    b.questions.shift()
    if (!b.questions.length) enqueue(b, 'answer', name + ' answered. Moved to the front of the queue.', 2)
    else move(b, 'waiting', name + ' answered one question.')
  } else if (action === 'check' && b.state === 'review' && b.step === 1 && input.length >= 2 && input.every(Boolean)) {
    b.checked = input
    enqueue(b, 'check', name + ' checked fixtures.', 2)
  } else if (action === 'approve' && b.state === 'review' && b.step === 3 && input[0] === 'verified')
    move(b, 'approved', name + ' approved the internal scope.', 4)
  else if (action === 'cancel' && !['held', 'sealed', 'approved', 'cancelled'].includes(b.state)) {
    if (current === b) f.quiet = false
    move(b, 'cancelled', name + ' chose to work alone.', -1)
  } else if ((action === 'beside' || action === 'blind') && ['ready', 'cancelled', 'stale'].includes(b.state)) {
    if (action === 'blind' && b.assisted) return f
    b.blind = action === 'blind'
    b.answers = []
    b.questions = []
    b.checked = undefined
    enqueue(b, 'request', name + ' requested ' + (b.blind ? 'a blind run.' : 'fixture counts.'), 0)
  }
  return f
}
