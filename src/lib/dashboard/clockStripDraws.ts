/**
 * When the Dashboard draws the Currently In bar (finding 1092). The bar drew only with someone on it: an open
 * session, or a person who clocked in today. A person with the scope switch who pressed **My Team** with nobody on
 * their team lost the whole bar, the switch included, and the choice is kept in the browser, so it stayed gone. The
 * Dashboard had no press to bring it back.
 *
 * So the bar also draws whenever the viewer has the switch and the scope is My Team: the switch stays in reach, and
 * the bar says nobody on the team is clocked in. On Company with nobody in, the bar still rests: Company is the widest
 * scope, so nothing is hidden behind it.
 */
export type ClockStripScope = 'team' | 'everyone'

export function clockStripDraws(input: {
  /** Open sessions the bar would list under the scope. */
  openSessions: number
  /** People who clocked in today under the scope. */
  clockedInToday: number
  /** The viewer has the My Team and Company switch. */
  hasScopeSwitch: boolean
  scope: ClockStripScope
}): boolean {
  if (input.openSessions > 0 || input.clockedInToday > 0) return true
  return input.hasScopeSwitch && input.scope === 'team'
}

/**
 * The bar draws its own head and an empty state in place of the Currently In table: the viewer has the switch, the
 * scope is My Team, and nobody under it is clocked in. A person with no team and a team with nobody in read the same.
 */
export function clockStripTeamIsEmpty(input: { openSessions: number; hasScopeSwitch: boolean; scope: ClockStripScope }): boolean {
  return input.hasScopeSwitch && input.scope === 'team' && input.openSessions === 0
}
