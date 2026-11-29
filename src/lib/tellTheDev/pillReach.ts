/**
 * Tell the dev (punch list #380): how far up the floating pill reaches, and the page's foot pad that clears it.
 *
 * At a desk the pill is pinned bottom left over the page. A page whose last line starts at the left
 * edge ended under it, and no scroll cleared it (finding 411). So while the pill floats the root
 * carries `--tell-the-dev-reach`, and the page's foot pad is at least that tall: the last line
 * scrolls to stand above the pill. The pill itself does not move.
 *
 * Pure: the numbers the pill draws with and the pad reads are the same ones.
 */

/** The pill's gap from the left edge and from the bottom chrome. */
export const PILL_INSET_PX = 14

/** The pill's height, a full press. */
export const PILL_HEIGHT_PX = 44

/** The ground left between the page's last line and the pill's top. */
export const PILL_AIR_PX = 6

/** From the bottom chrome to clear of the pill's top. */
export const PILL_REACH_PX = PILL_INSET_PX + PILL_HEIGHT_PX + PILL_AIR_PX

/** The CSS variable the root carries while the pill floats. Unset, the pad reads it as 0px. */
export const PILL_REACH_VAR = '--tell-the-dev-reach'

/** The pill floats at a desk, with the gear menu's switch on and someone signed in. */
export function pillFloats(input: { fixMode: boolean; signedIn: boolean; isMobile: boolean }): boolean {
  return input.fixMode && input.signedIn && !input.isMobile
}

/** The variable's value while the pill floats, or null when the root should not carry it. */
export function pillReachCss(floats: boolean): string | null {
  return floats ? `${PILL_REACH_PX}px` : null
}

/**
 * A foot pad that already stands on the bottom chrome (a mode's foot bar is up, and the pill sits
 * above it), with the pill's reach added. 0px more with no pill.
 */
export function footPadWithPillReach(padCss: string): string {
  return `calc(${padCss} + var(${PILL_REACH_VAR}, 0px))`
}
