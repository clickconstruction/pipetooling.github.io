import { PHONE_PRESS_MIN_HEIGHT, PHONE_SCREEN_MAX_WIDTH } from './phonePress'
import { PHONE_STACK_TABLE_CSS } from './phoneStackTable'

/** The clocked-in strip's own element (`DashboardTeamActiveClockStrip`). */
const S = '[data-clock-strip]'
/** A person's session lines under *Clocked in today*: a table of one column, which a phone lets wrap. */
const LINES = `${S} table[data-strip-sessions]`
/** *Jobs worked today*: a job's name, its hours and its address, and the sessions under it. */
const JOBS = `${S} table[data-strip-jobs]`
/** The *Currently in* table, which reads as rows on a phone. */
const ROWS = `${S} table[data-phone-stack] > tbody > tr > td`

/**
 * The clocked-in strip on a phone (the phone walk of 2026-12-25). The strip draws on the Dashboard and on
 * People → Hours, so it brings its own rule and reads no page's.
 *
 *   - *Currently in* reads as rows (`PHONE_STACK_TABLE_CSS`): the name and today's hours on the first line, the
 *     session under them, the job on a line of its own. It was a desk table, 569 px wide in a 328 px frame.
 *   - Every press stands a fingertip tall. A press marked `data-reach` keeps its drawn box, because a count is
 *     placed on it by its size, and takes a 44 px reach around it.
 *   - A job's name and a session's note wrap. A phone cannot rest a pointer on a cut line to read the rest.
 *   - *Jobs worked today* holds its width, and a job's name and address wrap. A long name set the table's width
 *     (409 px in the 328 px frame) and cut its hours off.
 *   - A person's session lines under *Clocked in today* wrap. Each was one unbroken line, and the longest set the
 *     table's width: 426 px in the 328 px frame, the rest cut off with no way to slide to it.
 *   - The words of a row read at a phone's sizes: 16 px for the name and the hours, 14 px for the job.
 *
 * A desk takes nothing from this.
 */
export const CLOCK_STRIP_PHONE_CSS =
  `${PHONE_STACK_TABLE_CSS} ` +
  `@media (max-width: ${PHONE_SCREEN_MAX_WIDTH}px) { ` +
  `${S} button:not([data-reach]) { min-height: ${PHONE_PRESS_MIN_HEIGHT}px !important; min-width: ${PHONE_PRESS_MIN_HEIGHT}px !important; } ` +
  `${S} button[data-reach] { position: relative; margin-right: 16px !important; margin-left: 10px; } ` +
  `${S} button[data-reach]::after { content: ''; position: absolute; left: 50%; top: 50%; width: ${PHONE_PRESS_MIN_HEIGHT}px; height: ${PHONE_PRESS_MIN_HEIGHT}px; transform: translate(-50%, -50%); } ` +
  `${S} a[href] { display: inline-flex; align-items: center; min-height: ${PHONE_PRESS_MIN_HEIGHT}px; } ` +
  `${LINES}, ${LINES} > tbody, ${LINES} > tbody > tr, ${LINES} > tbody > tr > td { display: block; width: auto !important; } ` +
  `${LINES} div { flex-wrap: wrap !important; min-width: 0 !important; } ` +
  `${LINES} div > button[title], ${LINES} div > a[title], ${LINES} div > span[title] { white-space: normal !important; overflow: visible !important; text-overflow: clip !important; overflow-wrap: anywhere; text-align: left; } ` +
  `${JOBS} { table-layout: fixed !important; } ` +
  `${JOBS} > colgroup > col:first-child, ${JOBS} > * > tr > :first-child:not([colspan]) { width: 52px !important; } ` +
  `${JOBS} > tbody > tr > td[colspan] div { flex-wrap: wrap !important; min-width: 0 !important; } ` +
  `${JOBS} > tbody > tr > td [title] { white-space: normal !important; overflow: visible !important; text-overflow: clip !important; overflow-wrap: anywhere; text-align: left; } ` +
  `${S} [data-strip-wrap] { white-space: normal !important; overflow: visible !important; text-overflow: clip !important; overflow-wrap: anywhere; text-align: left; } ` +
  `${S} [data-strip-job-group] { flex-wrap: wrap !important; } ` +
  `${S} [data-strip-memo] { flex: 1 1 100% !important; } ` +
  `${S} [data-strip-memo][data-memo-blank] { display: none; } ` +
  `${ROWS}[data-cell='title'] button, ${ROWS}[data-cell='title'] span, ${ROWS}[data-cell='end'] button, ${ROWS}[data-cell='end'] span { font-size: 1rem !important; } ` +
  `${ROWS}[data-cell='title'] { font-size: 1rem !important; } ` +
  `${ROWS}[data-cell='end'] { font-size: 1rem !important; } ` +
  `${ROWS}[data-label], ${ROWS}[data-label] span, ${ROWS}[data-label] button { font-size: 0.8125rem !important; } ` +
  `${ROWS}[data-cell='whole'], ${ROWS}[data-cell='whole'] button, ${ROWS}[data-cell='whole'] a, ${ROWS}[data-cell='whole'] span { font-size: 0.875rem !important; } }`
