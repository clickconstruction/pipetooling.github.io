export const stages = [
  'Intake',
  'Counts',
  'Takeoffs',
  'Pricing',
  'Proposal',
] as const
export const questions = [
  'Confirm intake',
  'Verify mop sink',
  'Check assemblies',
  'Check fixture price',
  'Review proposal',
]
export const work = [
  'Reading invitation',
  'Counting fixtures',
  'Building takeoffs',
  'Applying prices',
  'Drafting proposal',
]
export const options = [
  ['Confirm intake'],
  ['Keep existing sink', 'Count 1 new sink'],
  ['Approve takeoff'],
  ['Use quote · $348', 'Use book · $395'],
  ['Mark ready'],
]
export type Bid = {
  id: number
  name: string
  builder: string
  due: number // Unix timestamp in minutes
  fixtures: number
  base: number
  decisions: number[]
  remaining: number
  duration: number
}
export type Board = {
  bids: Bid[]
  selected: number
  paused: boolean
  human: boolean
}
export const phase = (bid: Bid) => bid.decisions.length
export const status = (bid: Bid) =>
  phase(bid) === stages.length
    ? 'ready'
    : bid.remaining > 0
      ? 'working'
      : 'review'
export const action = (b: Bid) =>
  status(b) === 'ready'
    ? 'Ready to submit'
    : (b.remaining ? work : questions)[phase(b)]
export const dollars = (value: number) =>
  value.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  })
export function today() {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}
export function deadline(value: number) {
  const date = new Date(value * 60000)
  const tomorrow = new Date(today())
  tomorrow.setDate(tomorrow.getDate() + 1)
  const day = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getTime()
  const label =
    day === today()
      ? 'Today'
      : day === tomorrow.getTime()
        ? 'Tomorrow'
        : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  return (
    label +
    ', ' +
    date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: date.getMinutes() ? '2-digit' : undefined,
    })
  )
}
export function offset(days: number, hour: number) {
  const d = new Date(today())
  d.setDate(d.getDate() + days)
  d.setHours(hour)
  return d.getTime() / 60000
}
export function newBid(
  id: number,
  name: string,
  builder: string,
  due: number,
  fixtures = 24,
  base = 41000,
): Bid {
  return {
    id,
    name,
    builder,
    due,
    fixtures,
    base,
    decisions: [],
    remaining: 0,
    duration: 0,
  }
}
export function seed(): Board {
  function sample(b: Bid, n: number, remaining = 0, duration = 0) {
    return { ...b, decisions: Array<number>(n).fill(0), remaining, duration }
  }
  return {
    selected: 214,
    paused: false,
    human: false,
    bids: [
      sample(
        newBid(
          214,
          'Mill Creek Clinic',
          'Northline Builders',
          offset(0, 15),
          27,
          64200,
        ),
        1,
      ),
      sample(
        newBid(
          208,
          'Westgate Library',
          'Harbor Builders',
          offset(0, 16),
          56,
          126552,
        ),
        4,
      ),
      sample(
        newBid(
          219,
          'Cedar Hall',
          'Juniper Construction',
          offset(1, 10),
          39,
          86500,
        ),
        3,
      ),
      sample(
        newBid(
          221,
          'Parkside Offices',
          'Bridgeway Group',
          offset(1, 14),
          32,
          72100,
        ),
        2,
        36,
        144,
      ),
      sample(
        newBid(
          223,
          'Union Market',
          'Fieldstone Group',
          offset(2, 12),
          41,
          99750,
        ),
        1,
        60,
        150,
      ),
    ],
  }
}
export const sorted = (bids: Bid[]) =>
  [...bids].sort((a, b) => a.due - b.due || a.id - b.id)
export function nextReview(board: Board) {
  const reviews = sorted(board.bids.filter((b) => status(b) === 'review'))
  const current = reviews.findIndex((b) => b.id === board.selected)
  return reviews[(current + 1) % reviews.length]?.id
}
export function replace(board: Board, bid: Bid) {
  return { ...board, bids: board.bids.map((b) => (b.id === bid.id ? bid : b)) }
}
export function decide(board: Board, choice: number): Board {
  const bid = board.bids.find((b) => b.id === board.selected)
  if (!bid || status(bid) !== 'review' || !options[phase(bid)]?.[choice])
    return board
  const decisions = [...bid.decisions, choice]
  const seconds = decisions.length === stages.length ? 0 : 8
  const updated = replace(board, {
    ...bid,
    decisions,
    remaining: seconds,
    duration: seconds,
  })
  return { ...updated, selected: nextReview(updated) ?? bid.id }
}
export function tick(board: Board) {
  if (board.paused || board.human || !board.bids.some((b) => b.remaining))
    return board
  return {
    ...board,
    bids: board.bids.map((b) =>
      b.remaining ? { ...b, remaining: b.remaining - 1 } : b,
    ),
  }
}
export function revise(bid: Bid, index: number) {
  if (index < 0 || index >= phase(bid)) return bid
  return {
    ...bid,
    decisions: bid.decisions.slice(0, index),
    remaining: 0,
    duration: 0,
  }
}
export function estimate(b: Bid) {
  const sink = b.decisions[1] === 1
  const rate = b.decisions[3] === 1 ? 395 : 348
  return {
    count: b.fixtures + Number(sink),
    sink,
    rate,
    total: b.base + 6 * rate + (sink ? 860 : 0),
  }
}
export const storageKey = 'clicktooling.spike.priorityBoard.1'
function validBid(b: Bid) {
  return (
    b &&
    Number.isInteger(b.id) &&
    typeof b.name === 'string' &&
    typeof b.builder === 'string' &&
    Number.isFinite(b.due) &&
    Number.isInteger(b.fixtures) &&
    Number.isFinite(b.base) &&
    Number.isInteger(b.remaining) &&
    b.remaining >= 0 &&
    b.remaining <= b.duration &&
    Array.isArray(b.decisions) &&
    b.decisions.every((c, i) => Number.isInteger(c) && options[i]?.[c]) &&
    (!b.remaining || phase(b) < stages.length)
  )
}
export function load(): Board {
  try {
    const saved: Board = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    if (
      Array.isArray(saved?.bids) &&
      saved.bids.every(validBid) &&
      saved.bids.some((b) => b.id === saved.selected) &&
      typeof saved.paused === 'boolean' &&
      typeof saved.human === 'boolean'
    )
      return saved
  } catch {
    /* Browser storage can be disabled. */
  }
  return { ...seed(), human: true }
}
