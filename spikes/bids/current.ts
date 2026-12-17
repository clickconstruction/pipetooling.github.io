// This projection deliberately contains no source URLs, contact details, totals,
// question text, or database IDs. It never enters the editable simulation.
import type { Sheet } from './worksheet'
export interface CurrentBid {
  planKey?: string
  sheets?: Sheet[]
  number: string | null
  name: string
  builder: string | null
  estimator: string | null
  due: string | null
  time: string | null
  plans: boolean
  counts: number
  lines: number
  prices: number
  value: boolean
  reviewed: boolean
  proposal: boolean
  submission: boolean
  questions: number
}
export type Snapshot = { at: string; bids: CurrentBid[] }
export function dayOf(at: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(at))
  return ['year', 'month', 'day']
    .map((k) => parts.find((p) => p.type === k)?.value)
    .join('-')
}
export function dueText(b: CurrentBid, day: string) {
  if (!b.due) return 'No date set'
  const d = new Date(b.due + 'T12:00:00Z')
  const label =
    b.due === day
      ? 'Today'
      : d.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          timeZone: 'UTC',
          year: b.due.slice(0, 4) === day.slice(0, 4) ? undefined : 'numeric',
        })
  const match = b.time?.match(/^(\d\d?):(\d\d)(?::\d\d)?$/)
  if (!match) return label + (b.time ? ' · ' + b.time : '')
  const hour = Number(match[1])
  return (
    label +
    ' · ' +
    (hour % 12 || 12) +
    (match[2] === '00' ? '' : ':' + match[2]) +
    (hour >= 12 ? ' PM' : ' AM')
  )
}
export function signals(b: CurrentBid) {
  return [
    b.plans,
    b.counts > 0,
    b.lines > 0,
    b.prices > 0 || b.value,
    b.proposal,
  ]
}
export function suggestion(b: CurrentBid) {
  if (b.questions)
    return b.questions === 1
      ? '1 Astra question'
      : b.questions + ' Astra questions'
  if (b.proposal) return 'Check proposal'
  if (b.reviewed) return 'Check cover letter'
  if (b.prices || b.value) return 'Review pricing'
  if (b.lines) return 'Check pricing'
  if (b.counts) return 'Check takeoffs'
  if (b.plans) return 'Check counts'
  return 'Check plan links'
}
export function groupFor(b: CurrentBid, day: string) {
  if (b.questions) return 0
  if (b.due === day) return 1
  if (b.due && b.due > day) return 2
  if (!b.due) return 4
  return 3
}
export function arrange(list: CurrentBid[], day: string) {
  const key = (b: CurrentBid) => (b.due || '9999') + ' ' + (b.time || '99')
  return [...list].sort(
    (a, b) =>
      groupFor(a, day) - groupFor(b, day) ||
      (groupFor(a, day) === 3 ? -1 : 1) * key(a).localeCompare(key(b)) ||
      a.name.localeCompare(b.name),
  )
}
export function numberText(b: CurrentBid) {
  return b.number
    ? /^b/i.test(b.number)
      ? b.number
      : 'b' + b.number
    : 'No number'
}
export function reason(b: CurrentBid, day: string) {
  if (b.questions)
    return b.questions === 1
      ? 'One estimator question is open on this bid or its linked robot copy.'
      : 'There are ' +
          b.questions +
          ' open estimator questions on this bid or its linked robot copy.'
  if (!b.due)
    return 'The bid has no due date. Confirm the deadline before prioritizing the remaining work.'
  if (b.due < day)
    return 'The due date has passed and there is no sent date on the bid. Confirm whether this project is still in play.'
  if (b.proposal)
    return 'A proposal room is on file. Check the letter and delivery status with the estimator.'
  if (b.reviewed)
    return 'A review is recorded. Check whether a cover letter has been prepared.'
  if (b.prices || b.value)
    return 'Pricing is recorded. Check the scope and amount before preparing a proposal.'
  if (b.lines)
    return 'Takeoff lines are recorded. Check material and labor pricing next.'
  if (b.counts)
    return 'Counts are recorded. Check the takeoff against the fixture list.'
  if (b.plans)
    return 'Plans are linked. Check whether counts are ready to import.'
  return 'The board found no plan links, counts, takeoff lines or pricing. Confirm the invitation and plan set.'
}
