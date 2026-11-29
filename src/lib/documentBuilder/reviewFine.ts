/**
 * The fine print at the foot of the builder's review (punch list #451, row 15 of the sheet of 2026-11-29).
 *
 * The review ended on *Placeholder words, for an attorney to set.* whatever the paper was. In the window that keeps a
 * built paper, the line right under it can read *Read by an attorney.*, and the two said opposite things. A host that
 * knows an attorney has read the very revision the words are built from says so (`FlowHost.read`), and the review then
 * leaves the placeholder line out. A walk with no host, a builder's link and the sample walks say it as before.
 */

/** The line the review leaves out once an attorney has read the revision. */
export const REVIEW_PLACEHOLDER_WORDS = 'Placeholder words, for an attorney to set.'

/** True when the read mark is on the revision the paper stands at. A paper with no clause yet has no revision to read. */
export function revisionRead(paper: { revision: number; readRevision: number | null }): boolean {
  return paper.revision >= 1 && paper.readRevision === paper.revision
}

/**
 * The review's fine print, or null when there is none to draw. `tickedAt` is when the walker ticked the disclaimer, as
 * the screen writes a time, or null when the list has no disclaimer to tick.
 */
export function reviewFine(input: { read: boolean; tickedAt: string | null }): string | null {
  const parts = [input.read ? null : REVIEW_PLACEHOLDER_WORDS, input.tickedAt ? `You ticked the disclaimer on ${input.tickedAt}.` : null].filter((p): p is string => p != null)
  return parts.length > 0 ? parts.join(' ') : null
}
