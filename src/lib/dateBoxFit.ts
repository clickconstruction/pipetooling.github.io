/**
 * A date box that stays inside its column on a phone (finding 498).
 *
 * iOS Safari gives a date, time or date-and-time box a least width of its own. With `width: 100%` alone the box can
 * stand wider than the column it is in, and on Edit Bid at 375 points two of them ran past the right edge of the
 * screen. A least width of zero and a most width of the column hold the box to its column whatever the browser's own
 * least width is. The column must not grow with the box either: a one-column grid is `minmax(0, 1fr)`, since a bare
 * `1fr` is as wide as its widest box at the least.
 */
export const DATE_BOX_FIT = { minWidth: 0, maxWidth: '100%' } as const

/** The one-column track a form's grid takes on a phone: it never grows past the window for a box inside it. */
export const PHONE_ONE_COLUMN = 'minmax(0, 1fr)'
