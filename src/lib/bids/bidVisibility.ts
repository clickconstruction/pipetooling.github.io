import { calendarYmdInAppTzFromIso, ymdAddDays, ymdDaysBetween } from '../../utils/dateUtils'
import { getSubmissionSectionKey } from './submissionSections'
import { DEVELOPMENT_FILTER_NONE } from '../developments/developmentFilterMenu'

export type ReviewBid = {
  id: string
  bid_number: string | null
  project_name: string | null
  development_id: string | null
  estimator_id: string | null
  account_manager_id: string | null
  bid_date_sent: string | null
  outcome: string | null
  working_board_archived_at: string | null
  updated_at: string | null
  created_at: string | null
  bid_review?: unknown
  lastEntry?: string
}
export type Review = {
  revisit?: string
  recipient?: string
  reason?: string
  activity?: string
  stamp?: string
}
export function reviewOf(b: Pick<ReviewBid, 'bid_review'>): Review {
  return b.bid_review && typeof b.bid_review === 'object' ? (b.bid_review as Review) : {}
}
type DecisionRow = Pick<ReviewBid, 'outcome' | 'bid_date_sent' | 'bid_review'> & { working_board_archived_at?: string | null }

export function statusOf(b: DecisionRow) {
  const section = getSubmissionSectionKey(b)
  if (section !== 'unsent' && section !== 'pending') return 'other'
  return b.working_board_archived_at ? 'archived' : reviewOf(b).revisit ? 'parked' : 'active'
}
// Keep historical outcomes and their GC packets available to reporting.
export function inActiveWork(b: DecisionRow) {
  const state = statusOf(b)
  return state === 'active' || state === 'other'
}
export function activityDay(b: ReviewBid) {
  const r = reviewOf(b)
  const stamp = r.stamp && b.updated_at && Date.parse(r.stamp) === Date.parse(b.updated_at) ? r.activity : b.updated_at
  const edit = stamp || b.created_at
  const latest = b.lastEntry && (!edit || Date.parse(b.lastEntry) > Date.parse(edit)) ? b.lastEntry : edit
  return latest ? calendarYmdInAppTzFromIso(latest) : ''
}
export function shiftMonths(day: string, delta: number) {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number)
  const last = new Date(Date.UTC(year, month + delta, 0))
  last.setUTCDate(Math.min(date, last.getUTCDate()))
  return last.toISOString().split('T')[0]!
}
export function shortcuts(today: string): [string, string][] {
  const [year = 0, month = 1] = today.split('-').map(Number)
  const end = (m: number) => ymdAddDays(shiftMonths(`${year}-01-01`, m), -1)
  return [
    ['1 month', shiftMonths(today, 1)],
    ['2 months', shiftMonths(today, 2)],
    ['3 months', shiftMonths(today, 3)],
    ['End of quarter', end(Math.ceil(month / 3) * 3)],
    ['End of year', end(12)],
  ]
}
export function reviewDue(b: ReviewBid, today: string) {
  const date = reviewOf(b).revisit
  return statusOf(b) === 'parked' && date ? (ymdDaysBetween(date, today) ?? -1) : -1
}
export function mine(b: ReviewBid, today: string, id: string, manager: boolean) {
  const late = reviewDue(b, today)
  return late >= 0 && (reviewOf(b).recipient === id || (late >= 7 && manager))
}
export const bidViews = ['active', 'parked', 'archived'] as const
export type View = (typeof bidViews)[number]

export function toggleView(current: readonly View[], view: View): readonly View[] {
  if (current.length === 1 && current[0] === view) return current
  return bidViews.filter((v) => current.includes(v) !== (v === view))
}
export type Filters = {
  views: readonly View[]
  sites: string[]
  exclude: boolean
  group: boolean
  direction: 'any' | 'more' | 'less'
  unit: 'days' | 'months'
  amount: number
  order: 'board' | 'oldest' | 'newest'
}
export const defaults: Filters = {
  views: ['active'],
  sites: [],
  exclude: false,
  group: false,
  direction: 'any',
  unit: 'days',
  amount: 30,
  order: 'board',
}
export function readFilters(raw: string | null): Filters {
  try {
    const p = JSON.parse(raw || 'null')
    if (
      p &&
      typeof p.group === 'boolean' &&
      typeof p.exclude === 'boolean' &&
      Array.isArray(p.sites) &&
      p.sites.every((s: unknown) => typeof s === 'string') &&
      ['any', 'more', 'less'].includes(p.direction) &&
      ['months', 'days'].includes(p.unit) &&
      Number.isInteger(p.amount) &&
      p.amount > 0 &&
      p.amount <= 3650 &&
      ['board', 'oldest', 'newest'].includes(p.order)
    ) {
      // Preserve the previous single selection, including the old inclusive All view.
      const saved = Array.isArray(p.views) ? p.views : p.view === 'all' ? bidViews : [p.view]
      const views = bidViews.filter((view) => saved.includes(view))
      const { sites, exclude, group, direction, unit, amount, order } = p
      return {
        sites,
        exclude,
        group,
        direction,
        unit,
        amount,
        order,
        views: views.length ? views : defaults.views,
      }
    }
  } catch {
    /* ignore invalid browser data */
  }
  return defaults
}
export function cutoff(f: Filters, today: string) {
  return f.unit === 'months' ? shiftMonths(today, -f.amount) : ymdAddDays(today, -f.amount)
}
export function matchesAge(b: ReviewBid, f: Filters, today: string) {
  if (f.direction === 'any') return true
  const date = activityDay(b)
  return !!date && (f.direction === 'more' ? date < cutoff(f, today) : date > cutoff(f, today))
}
export function matchesSite(b: ReviewBid, f: Filters) {
  return !f.sites.length || f.sites.includes(b.development_id || DEVELOPMENT_FILTER_NONE) !== f.exclude
}
export function visible(b: ReviewBid, f: Filters, today: string) {
  const state = statusOf(b)
  return state === 'other' ? f.views.includes('active') : f.views.includes(state) && matchesAge(b, f, today) && matchesSite(b, f)
}
export function compareActivity(a: ReviewBid, b: ReviewBid, order: Filters['order']) {
  if (order === 'board') return 0
  const x = activityDay(a),
    y = activityDay(b)
  return x && y ? x.localeCompare(y) * (order === 'oldest' ? 1 : -1) : Number(!x) - Number(!y)
}
export function groupSites<T extends ReviewBid>(bids: readonly T[]) {
  const groups = new Map<string, T[]>()
  for (const bid of bids) {
    const id = bid.development_id || DEVELOPMENT_FILTER_NONE
    const group = groups.get(id) ?? []
    group.push(bid)
    groups.set(id, group)
  }
  return [...groups]
}
