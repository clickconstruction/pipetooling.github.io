/**
 * A box's own address, opened by someone who may not read the box (finding 991, v2.9450).
 *
 * The phone reads a job's boxes under its row policies. They answer no row for a box on a job the reader is not on,
 * the same as for a box that is gone, so the screen used to say *That container is not on this job any more* to a
 * Helper whose box sat on a job they were never put on. The database now answers one word about a box by its id
 * (`box_reach`, migration `20261207080600_box_reach`), and these are the words the screen says for each. The answer
 * never carries the job, so nothing of the job can be drawn: no name, no number, no address.
 */

/** What `box_reach` answers. `open`: the reader can read the box. `none`: no box has the id. */
export type BoxReach = 'open' | 'out_of_reach' | 'shut' | 'none'

const KINDS: ReadonlyArray<string> = ['open', 'out_of_reach', 'shut', 'none']

/** The word `box_reach` answered, or null for anything else (an older database, a word this build does not know). */
export function boxReachOf(data: unknown): BoxReach | null {
  return typeof data === 'string' && KINDS.includes(data) ? (data as BoxReach) : null
}

/** The box is not among this job's boxes, and nothing more is known: gone, retired, or on another job of the reader's. */
export const BOX_GONE_WORDS = 'That container is not on this job any more.'
/** While the database is asked which it is. */
export const BOX_LOOKING_WORDS = 'Looking for that box…'
/** A box of a job the reader is not on. The sticker page says the same of a sticker (`OUT_OF_REACH_STICKER_TITLE`). */
export const BOX_OUT_OF_REACH_WORDS = 'This box is on a job you are not on.'
export const BOX_OUT_OF_REACH_NEXT = 'Ask the office to add you to that job.'
/** A box of a job the reader is on, closed to them until they sign its papers. */
export const BOX_SHUT_WORDS = 'This box is on a job with papers to sign first.'
export const BOX_SHUT_NEXT = 'Read and sign, then the job opens.'

export type MissingBoxWords = {
  kind: 'looking' | 'gone' | 'out_of_reach' | 'shut'
  words: string
  /** What the reader does about it; null when the words say all there is. */
  next: string | null
}

/**
 * What the screen says of a box that is not among the chosen job's boxes. `asking` is the question still out;
 * `reach` is its answer, null when the ask failed (no signal, an older database), which reads as it always did.
 */
export function missingBoxWords(ask: { asking: boolean; reach: BoxReach | null }): MissingBoxWords {
  if (ask.asking) return { kind: 'looking', words: BOX_LOOKING_WORDS, next: null }
  if (ask.reach === 'out_of_reach') return { kind: 'out_of_reach', words: BOX_OUT_OF_REACH_WORDS, next: BOX_OUT_OF_REACH_NEXT }
  if (ask.reach === 'shut') return { kind: 'shut', words: BOX_SHUT_WORDS, next: BOX_SHUT_NEXT }
  return { kind: 'gone', words: BOX_GONE_WORDS, next: null }
}
