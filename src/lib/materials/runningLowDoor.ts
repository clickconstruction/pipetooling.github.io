/**
 * Materials on site: the Job Mode card's part of *On this job now* (punch list #503, the Job Mode row).
 *
 * The card's one line under the job's name says *1 part running low* before the box is empty. It pushes no phone and
 * joins nothing on Needs you (the owner's decision 8). The count is the job's own, worked by the same kernel as the
 * Tally's On site tab (`runningLow.ts` over `sitePartRows`), so the card and the tab never disagree.
 *
 * The card does not load the job's ledger. It reads the job's live boxes and its Used rows of the last two weeks,
 * and only when a part could be low does it ask the database for the job's lines (`on_site_job_summary`) and the one
 * Settings number: two Used rows exist, or the office marked a part (`lowMark.ts`). Pure here: the words, the early
 * answers and the count. The reads are `runningLowDoorIo.ts`.
 */
import type { Container, Movement } from './onSite'
import { serverLines, type ServerSummary } from './onSiteServerSummary'
// `useByRow` is a kernel, not a hook: it reads the Used rows. It is named here as what it answers.
import { MIN_USED_ROWS, PACE_WINDOW_DAYS, anyPartCouldBeLow, runningLowRows, useByRow as usedByRow } from './runningLow'
import { sitePartRows } from './siteRollup'

/** *1 part running low* · *3 parts running low*. Null at none: the line then leaves the part out. */
export function runningLowPart(count: number | null | undefined): string | null {
  const n = typeof count === 'number' && Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0
  if (n === 0) return null
  return `${n.toLocaleString('en-US')} ${n === 1 ? 'part' : 'parts'} running low`
}

/** The Used rows are read from this instant on: the kernel's window. */
export function usedSince(now: Date): string {
  return new Date(now.getTime() - PACE_WINDOW_DAYS * 86_400_000).toISOString()
}

/** True when the Used rows could give any part a pace. With fewer, nothing is low and the lines are not read. */
export function usedRowsCouldPace(used: ReadonlyArray<Pick<Movement, 'reason'>>): boolean {
  return used.filter((m) => m.reason === 'used').length >= MIN_USED_ROWS
}

/**
 * True when the job's lines are worth reading: a part could have a pace, or the office marked a part. With neither,
 * nothing is low and the card answers none.
 */
export function jobCouldRunLow(used: ReadonlyArray<Pick<Movement, 'reason'>>, marks: ReadonlyMap<string, number> | null | undefined): boolean {
  return usedRowsCouldPace(used) || (marks?.size ?? 0) > 0
}

/** How many of the job's parts are running low, as the Tally's On site tab lists them. `marks` is `marksByKey`'s map. */
export function jobLowCount(input: { jobId: string; containers: ReadonlyArray<Container>; summary: ServerSummary; used: ReadonlyArray<Movement>; now: Date; lowUnderDays: number; marks?: ReadonlyMap<string, number> }): number {
  const use = usedByRow(input.used, input.now)
  if (!anyPartCouldBeLow(use, input.marks)) return 0
  const lastCounted = new Map((input.summary.last_counts ?? []).map((c) => [c.container_id, c.at] as const))
  const rows = sitePartRows([{ jobId: input.jobId, label: '', containers: input.containers, places: [], lines: serverLines(input.summary), lastCounted }], input.now)
  return runningLowRows({ rows, use, marks: input.marks, lowUnderDays: input.lowUnderDays }).length
}

/** The count is read again when the page comes back to the front with one this old. */
export const JOB_LOW_STALE_MS = 5 * 60_000

export function jobLowIsStale(at: number | null | undefined, now: number): boolean {
  return at == null || now - at >= JOB_LOW_STALE_MS
}
