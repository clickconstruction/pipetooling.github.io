/**
 * The Prospects page's top row, in the order of the work (punch list #450). Overview first, then each funnel's
 * tabs from its first step to its last under a small label: Jobs is Permits, then the two calling lanes; People is
 * the State roll, the Hiring board, then Subs. Until v2.8770 the row ran Customers, Jobs to GC, Subs, Hiring,
 * Permits, State roll, so the first pill a person met was step three of Jobs and step one was the fifth.
 *
 * Pure. A pill shows only when the viewer holds its door, and a label only when a pill follows it.
 */
import type { OverviewDoors } from './funnelOverview'

export type ProspectsPill = 'overview' | 'permits' | 'customers' | 'gc-leads' | 'roll' | 'hiring' | 'subs'

export type PillRowItem = { kind: 'label'; text: string } | { kind: 'pill'; pill: ProspectsPill }

export function prospectsPillRow(doors: Pick<OverviewDoors, 'deck' | 'permits' | 'hiring' | 'roll'>): PillRowItem[] {
  const jobs: ProspectsPill[] = [...(doors.permits ? (['permits'] as const) : []), ...(doors.deck ? (['customers', 'gc-leads'] as const) : [])]
  const people: ProspectsPill[] = [...(doors.roll ? (['roll'] as const) : []), ...(doors.hiring ? (['hiring'] as const) : []), ...(doors.deck ? (['subs'] as const) : [])]
  const group = (text: string, pills: ProspectsPill[]): PillRowItem[] => (pills.length ? [{ kind: 'label', text }, ...pills.map((pill) => ({ kind: 'pill' as const, pill }))] : [])
  return [{ kind: 'pill', pill: 'overview' }, ...group('Jobs', jobs), ...group('People', people)]
}
