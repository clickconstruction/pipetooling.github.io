import { bidDayKeptWords, bidDayPressLabel, worksOnBids } from './bidDay'

/**
 * Done for the day, for a person whose clock out keeps the day's bids (punch list #473, step 4). The list of the
 * day's bids is kept at the clock out's review. A day that ends on a break has no review, since the clock already
 * stopped at **Break**, so that day kept no list and People → Hours drew no bid labels for it.
 *
 * *Done for the day* ends the break first, at once and whatever happens next. Then it reads the person's day, and
 * where the day holds a bid it draws the clock out's list in a window with one press that keeps it.
 * The list never stands between a person and the end of their day: a read that fails, a day with no bid and a
 * window closed unkept all leave the day ended.
 *
 * The window's rule is its own, and narrower than the clock out's (finding 866). The clock out draws an estimator
 * the list on an empty day too, because its review is open anyway and asks for a typed note under the list. This
 * window has no note, so an empty list here is one dead press. A day with no bid opens nothing, for every role.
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
  /** The day's list has no row: no bid worked on and none opened (`BidDayList.empty`). */
  empty: boolean
}): DoneListStep {
  if (!input.asked) return 'idle'
  if (input.failed) return 'none'
  if (!input.read) return 'reading'
  return input.empty ? 'none' : 'list'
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
  // The words of the My Time card's keep, so a list kept with every bid taken off says *no bid is on it* here too (finding 1027).
  return bidDayKeptWords(kept)
}

export const DONE_LIST_NOT_KEPT_LEAD = 'Your list was not kept'
