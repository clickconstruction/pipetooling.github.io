import { bidDayPressLabel, worksOnBids } from './bidDay'

/**
 * Done for the day, for a person whose clock out keeps the day's bids (punch list #473, step 4). The list of the
 * day's bids is kept at the clock out's review. A day that ends on a break has no review, since the clock already
 * stopped at **Break**, so that day kept no list and People → Hours drew no bid labels for it.
 *
 * *Done for the day* ends the break first, at once and whatever happens next. Then it reads the person's day, and
 * where the clock out would have drawn the list it draws the same list in a window with one press that keeps it.
 * The list never stands between a person and the end of their day: a read that fails, a day with no bid and a
 * window closed unkept all leave the day ended.
 */

/** Where the ask stands: nothing asked, the day being read, the list to draw, or nothing to draw. */
export type DoneListStep = 'idle' | 'reading' | 'list' | 'none'

export function doneListStep(input: {
  /** *Done for the day* was pressed and the ask is still open. */
  asked: boolean
  /** The day could not be read. */
  failed: boolean
  /** The day is read. */
  read: boolean
  /** The clock out's own rule: the day holds a bid, or the person is an estimator. */
  show: boolean
}): DoneListStep {
  if (!input.asked) return 'idle'
  if (input.failed) return 'none'
  if (!input.read) return 'reading'
  return input.show ? 'list' : 'none'
}

export const DONE_LIST_TITLE = 'Your bids today'
export const DONE_LIST_LEAD = 'Your day is done and your time is stopped. Keep the list of the bids you worked on today.'
export const DONE_LIST_OFFICE_WORDS = 'The office reads the list you keep beside your hours.'
export const DONE_LIST_CLOSE_LABEL = 'Close without keeping'
export const DONE_LIST_KEEPING_LABEL = 'Keeping…'

/** The press says what it keeps: *Keep my list · 2 bids*. */
export function doneListKeepLabel(kept: number): string {
  return bidDayPressLabel('Keep my list', kept)
}

/** Where the list can still be kept after the window closes. My time draws it for the roles that work on bids. */
export function doneListLaterWords(role: string | null | undefined): string {
  return worksOnBids(role) ? 'You can keep it later on My time, under Your bids today.' : ''
}

export function doneListKeptToast(kept: number): string {
  return kept === 1 ? 'Your list for today is kept: 1 bid.' : `Your list for today is kept: ${kept} bids.`
}

export const DONE_LIST_NOT_KEPT_LEAD = 'Your list was not kept'
