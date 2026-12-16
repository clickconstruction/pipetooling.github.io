/**
 * GC mode, punch list #507, PR 3b: what an unsigned change order holds on our own crew's job, for the Job Mode card.
 * The crew reads no `gc_*` table, so the fact comes from `gc_crew_job_holds` (migration 20261210131700), which answers
 * whose move it is and the added work for a job the caller may read, and nothing else. Pure; `crewJobHoldsIo.ts` reads.
 * Since call 5 the same function answers the job's own unsigned change orders too, the ones written from the field or
 * by the office that name the job (`estimates.contract_job_id`), in the same three columns. Nothing here changed for it.
 */
import type { LookAheadHold } from './holdCrewWords'

/** A hold on the job, as the card says it: the shape a trade's look-ahead is told too. */
export type CrewJobHold = LookAheadHold

/** The function's rows for one job, with anything that is not a whole row left out. */
export function crewJobHoldsFromRows(rows: unknown, jobId: string): CrewJobHold[] {
  if (!Array.isArray(rows)) return []
  return rows.flatMap((r): CrewJobHold[] => {
    if (!r || typeof r !== 'object') return []
    const o = r as Record<string, unknown>
    if (o.job_id !== jobId || (o.status !== 'draft' && o.status !== 'sent')) return []
    return [{ status: o.status, description: typeof o.description === 'string' ? o.description : '' }]
  })
}

/** The card's part of *On this job now*: said once, however many change orders hold work. Null with none. */
export function crewHoldPart(holds: readonly CrewJobHold[]): string | null {
  return holds.length > 0 ? CREW_HOLD_PART : null
}

export const CREW_HOLD_PART = 'added work on hold'

/** The holds are read again when the page comes back to the front with a read this old. */
export const CREW_HOLDS_STALE_MS = 5 * 60_000

export function crewHoldsAreStale(at: number | null | undefined, now: number): boolean {
  return at == null || now - at >= CREW_HOLDS_STALE_MS
}
