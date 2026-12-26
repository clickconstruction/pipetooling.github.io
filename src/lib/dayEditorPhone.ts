import { PHONE_PRESS_MIN_HEIGHT, PHONE_SCREEN_MAX_WIDTH } from './phonePress'

/** The day editor's panel, and the panel of each small window it opens. */
const P = '[data-day-editor]'
const TYPED = `${P} input:not([type='checkbox']):not([type='radio']):not([type='range']), ${P} select, ${P} textarea`

/**
 * The My Time day editor on a phone (the phone walk of 2026-12-25). It opens from the Dashboard's My Time and from
 * People → Hours, so it brings its own rule. At 375 px it fit, but **Visual**, **Form**, **Change**, **+ Add session**,
 * **NCNS** and **Close** stood 16 to 36 px tall and the note box typed at 13 px, which makes an iPhone zoom the page.
 *
 *   - Every press stands a fingertip tall and wide. A press marked `data-reach` keeps its drawn box and takes a
 *     44 px reach around it: the door beside a clock-out time sits on the timeline's own line.
 *   - Every box a person types in or picks from reads 16 px and stands 44 px.
 *   - A session's times wrap. The Form view cut them short (*7:05 AM – Open · 2:06 A…*) with the rest on hover.
 *
 * The Visual view's band is placed by its times and is no button, so the rule leaves its height alone.
 * A desk takes nothing from this.
 */
export const DAY_EDITOR_PHONE_CSS =
  `@media (max-width: ${PHONE_SCREEN_MAX_WIDTH}px) { ` +
  `${P} button:not([data-reach]) { min-height: ${PHONE_PRESS_MIN_HEIGHT}px !important; min-width: ${PHONE_PRESS_MIN_HEIGHT}px !important; } ` +
  `${P} button[data-reach] { position: relative; } ` +
  `${P} button[data-reach]::after { content: ''; position: absolute; left: 50%; top: 50%; width: ${PHONE_PRESS_MIN_HEIGHT}px; height: ${PHONE_PRESS_MIN_HEIGHT}px; transform: translate(-50%, -50%); } ` +
  `${P} .myTimeDaySpanAdjustLink { white-space: normal !important; overflow: visible !important; text-overflow: clip !important; } ` +
  `${TYPED} { font-size: 16px !important; } ` +
  `${P} input:not([type='checkbox']):not([type='radio']):not([type='range']), ${P} select { min-height: ${PHONE_PRESS_MIN_HEIGHT}px; box-sizing: border-box; } ` +
  `${P} label:has(input[type='checkbox']), ${P} label:has(input[type='radio']) { min-height: ${PHONE_PRESS_MIN_HEIGHT}px; } }`
