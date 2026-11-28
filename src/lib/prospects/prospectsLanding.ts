/**
 * Where `/prospects` lands when the address names no `?tab=` (punch list #450). The page has an Overview since
 * v2.8767, the three funnels with their counts and the press that opens each step, and a bare address opens it for
 * everyone: the nav link, a bookmark, a role that holds one door of the page or all of them.
 *
 * Two bare addresses still open the calling deck, because they ask for something only the deck has:
 * 1. `?prospect_id=` names a prospect, and the deck puts that card up.
 * 2. `?newProspect=true` is the Dashboard's quick add, and the New Prospect window opens over the deck.
 *
 * Until v2.8767 a bare address opened the deck or the Hiring board, whichever the person had pressed last
 * (v2.2910, journey-map J25-F1), remembered per browser. The Overview draws only the doors a person holds, so
 * nothing is left to remember.
 */
export type ProspectsLandingTab = 'overview' | 'follow-up'

export type ProspectsLandingInput = {
  /** The address carries `?prospect_id=`. */
  namesAProspect: boolean
  /** The address carries `?newProspect=true`. */
  asksForNewProspect: boolean
}

export function resolveProspectsLanding(input: ProspectsLandingInput): ProspectsLandingTab {
  return input.namesAProspect || input.asksForNewProspect ? 'follow-up' : 'overview'
}

/** True when an address opens on Overview: it names it, or it names no tab and nothing only the deck has. */
export function opensOnOverview(params: URLSearchParams): boolean {
  const tab = params.get('tab')
  if (tab) return tab === 'overview'
  return resolveProspectsLanding({ namesAProspect: params.has('prospect_id'), asksForNewProspect: params.get('newProspect') === 'true' }) === 'overview'
}
