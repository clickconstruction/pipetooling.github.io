/**
 * The levels road is a dev's alone (punch list #457, step 9; the owner's answer to call 1 on 2026-11-30: "Replace it").
 *
 * The company's secrecy papers are three fixed papers in the Contract library. A paper built from settings, with its
 * levels and its sliders, is no longer the way a job or a site gets its paper, so the presses that start one are not
 * drawn for the office. The road stays in the code and a dev still reaches it, until a GC asks for levels.
 *
 * This holds only the presses that START a built paper: **Build one from settings** under a job's list of papers and
 * on a site's Turn on panel. A paper already built keeps its row, its settings press and its place in a job's list,
 * for whoever could use them before. A settings list in Settings → Contracts and clauses is not this road's alone
 * and is untouched.
 *
 * Pure.
 */

/** True for the one role that still starts a paper built from settings. */
export function canStartBuiltPaper(role: string | null | undefined): boolean {
  return role === 'dev'
}
