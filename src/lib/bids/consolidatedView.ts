import type { BidWithBuilder as Bid } from '../../types/bidWithBuilder'
import { formatBidLedgerNumberLabel, resolveBidLedgerPrefix, type LedgerPrefixMap } from '../ledgerDisplayPrefixes'
import { defaults, readFilters, statusOf, matchesSite, matchesAge, type Filters } from './bidVisibility'
import { getSubmissionSectionKey } from './submissionSections'

export const boardLists = ['Worklist', 'Sent bids', 'Waiting', 'Pipeline'] as const
export type BoardList = (typeof boardLists)[number]
export function initialView(filters: Filters = defaults) {
  return {
    remember: true,
    filters,
    tab: (filters.views.some((v) => v !== 'active') ? 'Pipeline' : 'Worklist') as BoardList,
    person: '*',
    byPerson: false,
    marked: false,
    compact: true,
    personKey: undefined as string | undefined,
    robotKey: undefined as string | undefined,
    sections: {} as Record<string, boolean>,
  }
}
export type BoardViewSettings = ReturnType<typeof initialView>
export function readBoardView(raw: string | null, legacy: string | null): BoardViewSettings {
  if (!raw) return initialView(readFilters(legacy))
  try {
    const o = JSON.parse(raw)
    if (o.remember === false) return { ...initialView(), remember: false }
    const view = initialView(readFilters(JSON.stringify(o.filters)))
    const str = (s: unknown) => (typeof s === 'string' && s.length <= 120 ? s : undefined)
    return {
      ...view,
      tab: boardLists.includes(o.tab) ? o.tab : view.tab,
      person: str(o.person) ?? '*',
      byPerson: o.byPerson === true,
      marked: o.marked === true,
      compact: o.compact !== false,
      personKey: str(o.personKey),
      robotKey: str(o.robotKey),
      sections: Object.fromEntries(
        Object.entries(o.sections ?? {})
          .filter((pair): pair is [string, boolean] => typeof pair[1] === 'boolean')
          .slice(-300),
      ),
    }
  } catch {
    return initialView()
  }
}

const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
export function matchesTerms(fields: string[], query: string) {
  const text = normalize(fields.join(' ')),
    needle = normalize(query)
  if (!needle) return false
  return (
    needle
      .split(' ')
      .every((word) =>
        ['sent', 'unsent', 'active', 'parked', 'archived', 'lost', 'won', 'pending'].includes(word)
          ? text.split(' ').includes(word)
          : text.includes(word),
      ) ||
    (/\d/.test(needle) &&
      fields.some((field) => normalize(field).replace(/ /g, '').includes(needle.replace(/ /g, ''))))
  )
}
export const stageNames = {
  unsent: 'Unsent',
  pending: 'Awaiting decision',
  won: 'Won',
  lost: 'Lost',
  startedOrComplete: 'Started or complete',
}
export function searchRecord(b: Bid, prefixes: LedgerPrefixMap) {
  const stage = getSubmissionSectionKey(b) ?? 'unsent'
  const state = statusOf(b)
  const status =
    state === 'archived' ? 'Archived' : state === 'parked' ? 'Parked' : state === 'active' ? 'Active' : ''
  const number = formatBidLedgerNumberLabel(resolveBidLedgerPrefix(b.service_type_id, prefixes), b.bid_number)
  const gc = b.customers?.name || b.bids_gc_builders?.name
  const name = (p: Bid['estimator']) => (Array.isArray(p) ? p[0] : p)?.name
  const team = [name(b.estimator), name(b.account_manager)].filter(Boolean).join(' · ')
  const fields = [
    number,
    b.bid_number,
    b.project_name,
    b.address,
    gc,
    b.bids_gc_builders?.name,
    b.development?.name,
    team,
    status,
    stageNames[stage],
    stage,
    b.bid_date_sent ? 'sent' : '',
  ].filter((v): v is string => !!v)
  return { b, number, gc, team, status, stage: stageNames[stage], fields }
}

export function outsideReason(
  b: Bid,
  v: BoardViewSettings,
  today: string,
  marked: boolean,
  inList: boolean,
  personMatches: boolean,
) {
  const state = statusOf(b)
  const why: string[] = []
  if (!v.filters.views.includes(state === 'other' ? 'active' : state))
    why.push(state === 'parked' ? 'Parked hidden' : state === 'archived' ? 'Archived hidden' : 'Active hidden')
  if (state !== 'other') {
    if (!matchesSite(b, v.filters)) why.push('Development filter')
    if (!matchesAge(b, v.filters, today)) why.push('Activity filter')
  }
  if (v.marked && !marked) why.push('Not marked')
  if (!personMatches) why.push('Person filter')
  if (!inList && !why.length) why.push('Outside ' + v.tab)
  if (!why.length) why.push('People or robot filter')
  return why.join(' · ')
}
