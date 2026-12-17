import { PHONE_SCREEN_MAX_WIDTH } from './phonePress'

const T = 'table[data-phone-stack]'

/**
 * A wide table as rows on a phone (punch list #516), with the table's own markup: no sideways scroll and no second
 * copy of a screen to keep in step. Put `data-phone-stack` on the table and say what each cell is.
 *
 *   - `data-cell="title"`: who or what the row is. First on the first line.
 *   - `data-cell="end"`: the one figure a person looks for. It ends the first line, wherever its column stands.
 *   - `data-label="Hours"`: a fact, drawn under the title after its column's name.
 *   - `data-cell="whole"`: a cell that takes a line of its own, such as the presses. A `data-label` may name it.
 *   - `data-blank`: a fact with nothing to say in this row, drawn *—* at a desk and not at all on a phone.
 *   - A cell with none of these flows with the facts and draws no name. An empty cell draws nothing.
 *
 * One line parts each row from the next. A cell draws no line, ground or stripe of its own, so a tint belongs to the row.
 *
 * The header row is left out, so a header a person can press needs its press somewhere else on the screen too.
 * A desk takes nothing from this.
 */
export const PHONE_STACK_TABLE_CSS =
  `@media (max-width: ${PHONE_SCREEN_MAX_WIDTH}px) { ` +
  `${T}, ${T} > tbody, ${T} > tfoot { display: block; width: auto !important; min-width: 0 !important; } ` +
  `${T} > thead { display: none; } ` +
  `${T} > tbody > tr, ${T} > tfoot > tr { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 12px; padding: 10px 4px; border-bottom: 1px solid var(--border); } ` +
  `${T} > * > tr > td { display: block; order: 2; min-width: 0; max-width: 100% !important; padding: 0 !important; border: 0 !important; position: static !important; background: transparent !important; box-shadow: none !important; text-align: left !important; overflow-wrap: anywhere; } ` +
  `${T} > * > tr > td:empty, ${T} > * > tr > td[data-blank] { display: none; } ` +
  `${T} > * > tr > td[data-cell='title'] { order: 0; flex: 1 1 62%; font-size: 1rem; font-weight: 600; white-space: normal !important; } ` +
  `${T} > * > tr > td[data-cell='end'] { order: 1; flex: 0 0 auto; min-width: 30%; margin-left: auto; text-align: right !important; font-size: 1rem; font-weight: 700; } ` +
  `${T} > * > tr > td[data-cell='whole'] { order: 3; flex: 1 1 100%; white-space: normal !important; } ` +
  `${T} > * > tr > td[data-cell='whole'] button { min-width: 64px; } ` +
  `${T} > * > tr > td[data-label]::before { content: attr(data-label) ' '; font-size: 0.75rem; font-weight: 400; color: var(--text-muted); } }`
