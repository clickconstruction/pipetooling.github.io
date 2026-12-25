import { PHONE_SCREEN_MAX_WIDTH } from '../phonePress'

/** A box a person types in or picks from. A tick, a file press, a slider and a colour well take no type. */
const TYPED_BOXES = "input:not([type='checkbox']):not([type='radio']):not([type='file']):not([type='range']):not([type='color']), select, textarea"

/**
 * Every typed box under People at 16 px on a phone. An iPhone zooms the whole page when a box under 16 px takes
 * focus, and the page stays zoomed after. The pay tabs had the size from `PAY_WINDOW_PHONE_CSS`; the phone walk of
 * 2026-12-25 read eight boxes under it on the other tabs (Users, Person, Contracts, HR, Vehicles and Feedback's
 * search, Day book's person, Review's range).
 *
 * The rule names no panel, so a window drawn outside the page's own element takes it too. People draws it once,
 * for every tab, and it leaves the page with People. A desk takes nothing from it.
 */
export const PEOPLE_TYPED_BOX_PHONE_CSS = `@media (max-width: ${PHONE_SCREEN_MAX_WIDTH}px) { ${TYPED_BOXES} { font-size: 16px !important; } }`
