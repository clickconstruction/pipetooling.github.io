/**
 * GC mode, punch list #507: the **Let it start** window's words that the kernel does not hold. They live here, and
 * not in `changeOrderHolds.ts`, because that kernel is copied to the edge functions: a word added there would make
 * two portals owe a redeploy for a label only the office's window draws.
 */

/** The reason box's own label (the walker, 2026-12-10: the box had no name of its own). */
export const LET_IT_START_REASON_LABEL = 'The reason'
