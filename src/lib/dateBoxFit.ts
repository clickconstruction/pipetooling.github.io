/**
 * A date box that stays inside its column on a phone (finding 498).
 *
 * Safari on an iPhone draws a date, time or date-and-time box as a control of its own, and it sizes that control by
 * its content whatever `box-sizing` the page set. A box of `width: 100%` then stands wider than its column by its own
 * padding and border: on Edit Bid at 375 points the boxes were 361 points wide in a 343-point column. A least width
 * of zero and a most width of the column do not hold it, since both are measured the same way. The class takes
 * Safari's control off the box (`.dateBoxFit` in `src/index.css`), and then the page's sizing holds. A box wears
 * both: the class for an iPhone, the two limits for a column that would grow with its box.
 */
export const DATE_BOX_FIT = { minWidth: 0, maxWidth: '100%' } as const

/** The class of a date, time or date-and-time box that fits its column on an iPhone: `.dateBoxFit` in `src/index.css`. */
export const DATE_BOX_FIT_CLASS = 'dateBoxFit'

/** The one-column track a form's grid takes on a phone: it never grows past the window for a box inside it. */
export const PHONE_ONE_COLUMN = 'minmax(0, 1fr)'
