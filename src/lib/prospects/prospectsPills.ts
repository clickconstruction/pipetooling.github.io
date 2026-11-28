/**
 * The Prospects page's top row, in the order of the work (punch list #450). Overview first, then **Jobs**, one pill
 * since v2.8772 with its steps in a row under it (Permits, then the calling deck, then Convert), then under a small
 * People label the State roll, the Hiring board and Subs, each funnel from its first step to its last. Until
 * v2.8770 the row ran Customers, Jobs to GC, Subs, Hiring, Permits, State roll, so the first pill a person met was
 * step three of Jobs and step one was the fifth.
 *
 * Pure. A pill shows only when the viewer holds its door, and a label only when a pill follows it.
 */
import type { OverviewDoors } from './funnelOverview'

export type ProspectsPill = 'overview' | 'jobs' | 'roll' | 'hiring' | 'subs'

export type PillRowItem = { kind: 'label'; text: string } | { kind: 'pill'; pill: ProspectsPill }

export function prospectsPillRow(doors: Pick<OverviewDoors, 'deck' | 'permits' | 'hiring' | 'roll'>): PillRowItem[] {
  const people: ProspectsPill[] = [...(doors.roll ? (['roll'] as const) : []), ...(doors.hiring ? (['hiring'] as const) : []), ...(doors.deck ? (['subs'] as const) : [])]
  const group = (text: string, pills: ProspectsPill[]): PillRowItem[] => (pills.length ? [{ kind: 'label', text }, ...pills.map((pill) => ({ kind: 'pill' as const, pill }))] : [])
  const jobs: PillRowItem[] = doors.permits || doors.deck ? [{ kind: 'pill', pill: 'jobs' }] : []
  return [{ kind: 'pill', pill: 'overview' }, ...jobs, ...group('People', people)]
}
