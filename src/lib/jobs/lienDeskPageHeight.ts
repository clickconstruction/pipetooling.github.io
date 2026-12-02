/**
 * How tall the Lien desk's page is (v2.9155, punch list #462 step 2).
 *
 * The desk's page is built so the document never scrolls: its lists and panes scroll inside the screen. Its root took
 * the window's height less its own top edge less 8 px. But the main area (`.appMain` in `index.css`) has a foot pad
 * of its own under the root, 24 px at a desk and 64 px while the *Tell the dev* pill floats (`pillReach.ts`). So the
 * document stood 16 px or 56 px taller than the window, and the wheel over the title bar or the Payoffs line moved
 * the whole window on every view of the desk. Measured on 2026-12-01: 1,646 px of document in a 1,590 px window.
 * That is two things that scroll, one inside the other, the trap `lienDoNowFrame.ts` warns of.
 *
 * The root now takes off exactly the main area's foot pad, so the document is the window and only the desk's own
 * frames move. On a phone that pad is the 8 px the root took off before, so nothing changes there.
 *
 * Pure: the CSS the root draws with. A test holds the pad's words to the rule in `index.css`.
 */
import { PILL_REACH_VAR } from '../tellTheDev/pillReach'

/** The main area's foot pad, in the words `.appMain` writes it with in `index.css`. */
export const APP_MAIN_FOOT_PAD_CSS = `max(var(--app-main-pad), var(${PILL_REACH_VAR}, 0px))`

/** The page root's height: the window, less the root's own top edge, the bottom chrome and the main area's foot pad. */
export function lienDeskPageHeightCss(topPx: number): string {
  return `calc(100dvh - ${Math.max(0, Math.round(topPx))}px - var(--app-bottom-chrome, 0px) - ${APP_MAIN_FOOT_PAD_CSS})`
}
