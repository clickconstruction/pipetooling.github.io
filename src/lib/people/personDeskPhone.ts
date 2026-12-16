/**
 * A person's sheet on a phone (finding 583, the simulator's sittings of 2026-11-29 at 375 points).
 *
 * Two faults. One long chip on the Paperwork card's *On file* row stood on one line and ran 72 points past the
 * screen, so the whole sheet slid sideways. And the sheet's small presses stood 23 to 26.5 points tall: they share
 * one inline style (`BTN` in `personDeskShared.tsx`), which a phone's width cannot reach.
 *
 * The presses take the app's one rule for a shell (`phoneThumbPressesCss`): every button, tick's line and pick box
 * inside the mark stands 44 px on a phone. That rule grows a button and only pads a plain link. Eleven of the sheet's
 * presses are links drawn as buttons, whose own padding outweighs the rule's, so a link that carries the press mark
 * takes the height by a line of its own, and gives up the margins the shared rule lends a link drawn as words.
 * Nothing changes at a desk. Pure.
 */
import { PHONE_PRESS_MIN_HEIGHT, PHONE_SCREEN_MAX_WIDTH, phoneThumbPressesCss } from '../phonePress'

/** The attribute the sheet's content wears. */
export const PERSON_DESK_MARK = 'data-person-desk'
/** The attribute a link drawn as a button wears inside the sheet. */
export const PERSON_DESK_LINK_PRESS_MARK = 'data-desk-press'

const SHELL = `[${PERSON_DESK_MARK}]`

/** The sheet's phone rules, for one `<style>` inside the mark. */
export function personDeskThumbCss(): string {
  return (
    phoneThumbPressesCss(SHELL) +
    ` @media (max-width: ${PHONE_SCREEN_MAX_WIDTH}px) { ${SHELL} a[href][${PERSON_DESK_LINK_PRESS_MARK}] { box-sizing: border-box; min-height: ${PHONE_PRESS_MIN_HEIGHT}px; margin-top: 0; margin-bottom: 0; } }`
  )
}
