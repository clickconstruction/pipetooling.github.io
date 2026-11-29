/**
 * The answer of the draw bill pick (`useDrawBillPick`), at home under `src/lib` so a hook can name it without
 * reading a component (punch list #434). The component exports it again.
 */

/**
 * What the office answered before a sheet moves to Waiting on customer. `go: false` is Cancel: the sheet
 * does not move. `pick` is there only when the office picked in the window, a bill's id or `null` for No
 * bill; without it the database decides, tying the job's one open bill when it has exactly one.
 */
export type DrawBillAnswer = { go: false } | { go: true; pick?: string | null }
