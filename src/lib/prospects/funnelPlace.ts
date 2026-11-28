/**
 * Which funnel and which step an address of Prospects is (punch list #450). The page's addresses are older than
 * its funnels and none was renamed: `?tab=` is still the one key the page reads, with `?kind=` for the lane,
 * `?view=` for a Permits view and `?stage=` for a Hiring stage. This says where each of them sits, so an old link
 * lights the right pill and the right step, and it gives each step the address a press on it opens.
 *
 * Pure. Null means the address is in no funnel: Overview, the calling report's own tab, Team review.
 */
import type { FunnelKey, StepKey } from './funnelOverview'

export type FunnelPlace = { funnel: FunnelKey; step: StepKey }

/** The Permits views where an answered permit sits. Every other Permits view is finding one. */
export const PERMIT_PLACE_VIEWS = ['investigating', 'pursuing', 'closed'] as const
export type PermitPlaceView = (typeof PERMIT_PLACE_VIEWS)[number]
export const isPermitPlaceView = (view: string | null | undefined): view is PermitPlaceView => (PERMIT_PLACE_VIEWS as readonly string[]).includes(view ?? '')

export type PlaceAddress = {
  /** `?tab=`, as the page reads it. */
  tab: string | null
  /** `?kind=`, the lane: `subs`, `gc-leads`, or nothing for Customers. */
  kind: string | null
  /** `?view=`, a Permits view. */
  view: string | null
  /** `?stage=`, a Hiring stage. */
  stage: string | null
}

export function funnelPlaceOf(a: PlaceAddress): FunnelPlace | null {
  const tab = a.tab === 'research' ? 'permits' : a.tab
  if (tab === 'permits') return { funnel: 'jobs', step: isPermitPlaceView(a.view) ? 'decide' : 'identify' }
  if (tab === 'roll') return { funnel: 'hires', step: 'identify' }
  if (tab === 'team') {
    if (a.stage === 'interview' || a.stage === 'tryout') return { funnel: 'hires', step: 'contact' }
    if (a.stage === 'hire') return { funnel: 'hires', step: 'ours' }
    if (a.stage === 'review') return null
    return { funnel: 'hires', step: 'decide' }
  }
  // The doors from elsewhere name the lane as the tab.
  if (tab === 'subs') return { funnel: 'subs', step: 'contact' }
  if (tab === 'gc-leads') return { funnel: 'jobs', step: 'contact' }
  const subs = a.kind === 'subs'
  if (tab === 'follow-up' || tab === 'activity') return { funnel: subs ? 'subs' : 'jobs', step: 'contact' }
  if (tab === 'prospect-list') return subs ? { funnel: 'subs', step: 'identify' } : { funnel: 'jobs', step: 'contact' }
  if (tab === 'board') return subs ? { funnel: 'subs', step: 'decide' } : null
  if (tab === 'convert') return subs ? null : { funnel: 'jobs', step: 'ours' }
  return null
}

/** The same, read off an address's search string. */
export function funnelPlaceOfSearch(params: URLSearchParams): FunnelPlace | null {
  return funnelPlaceOf({ tab: params.get('tab'), kind: params.get('kind'), view: params.get('view'), stage: params.get('stage') })
}

/** The address a press on a step opens. Each is an address the page has always served, or a Permits view by name. */
export const STEP_HOMES: Record<FunnelKey, Record<StepKey, string>> = {
  jobs: {
    identify: '/prospects?tab=permits',
    decide: '/prospects?tab=permits&view=investigating',
    contact: '/prospects?tab=follow-up',
    ours: '/prospects?tab=convert',
  },
  hires: {
    identify: '/prospects?tab=roll&roll=everyone',
    decide: '/prospects?tab=team&stage=screen',
    contact: '/prospects?tab=team&stage=interview',
    ours: '/prospects?tab=team&stage=hire',
  },
  subs: {
    identify: '/prospects?tab=prospect-list&kind=subs',
    decide: '/prospects?tab=board&kind=subs',
    contact: '/prospects?tab=follow-up&kind=subs',
    ours: '/gc?view=partners',
  },
}
