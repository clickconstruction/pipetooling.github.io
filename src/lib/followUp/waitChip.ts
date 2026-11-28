/**
 * The wait a row counts, said once, in a chip by the name (v2.8773): *Our move · 3 h*.
 *
 * Needs a reply drew this chip from the person's last message. New said the same wait in grey words under the name
 * (*yesterday*, *last Saturday*, *three weeks ago*), which were easy to pass over and did not line up with the lane
 * below it. Both lanes, and the Answer all desk's card, now read these words, so they cannot drift: the same line
 * counts the same way wherever its row sits.
 *
 * The number is marked with `val`, so a row draws it apart from its words (`ValueSentence`) and a place that cannot
 * reads `plainSentence` of it. It is counted against the clock handed in, never kept: a row unpacked from the phone's
 * store counts from now, not from when it was kept.
 *
 * Pure. The count's own words are `agoWords` (`lib/messages/thread.ts`), which the thread's own strip reads too.
 */
import { agoWords } from '../messages/thread'
import { val } from '../valuesInPlace'

/** The chip's hover: why the move is ours, and what the number counts from. */
export const OUR_MOVE_WHY = 'Their word was last, so the next move is ours. It counts from their last message.'

/** The kind `ourMoveWait` marks its number with. */
export type WaitChipValue = 'wait'

/**
 * *Our move · 3 h*, the number marked as a value: `sinceIso` is the person's last word, a New row's own line
 * (`NewLaneRow.at`) or a Needs a reply row's `waitingSince`. Null when there is no such line or its time cannot be
 * read, and the row then draws no chip.
 */
export function ourMoveWait(sinceIso: string | null | undefined, nowIso: string): string | null {
  if (!sinceIso || Number.isNaN(Date.parse(sinceIso)) || Number.isNaN(Date.parse(nowIso))) return null
  return `Our move · ${val('wait' satisfies WaitChipValue, agoWords(sinceIso, nowIso))}`
}
