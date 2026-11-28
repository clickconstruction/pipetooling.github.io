/**
 * The Prospects page's top row (punch list #450): Overview, then the three funnels in the order of the work, Jobs,
 * Hires and Subs. Each funnel is one pill since v2.8776, with its steps in a row under it. Until v2.8770 the row ran
 * Customers, Jobs to GC, Subs, Hiring, Permits, State roll, so the first pill a person met was step three of Jobs
 * and step one was the fifth.
 *
 * Pure. A funnel's pill shows when the viewer holds one of its doors.
 */
import type { OverviewDoors } from './funnelOverview'

export type ProspectsPill = 'overview' | 'jobs' | 'hires' | 'subs'

export function prospectsPillRow(doors: Pick<OverviewDoors, 'deck' | 'permits' | 'hiring' | 'roll'>): ProspectsPill[] {
  return ['overview', ...(doors.permits || doors.deck ? (['jobs'] as const) : []), ...(doors.hiring || doors.roll ? (['hires'] as const) : []), ...(doors.deck ? (['subs'] as const) : [])]
}
