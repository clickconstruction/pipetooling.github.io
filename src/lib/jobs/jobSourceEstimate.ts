/**
 * The estimate a job was made from, out of every estimate that points at the job (punch list #491, PR 7).
 *
 * `estimates.job_ledger_id` is set on the estimate a job was created from, and on every change order put on
 * the job afterwards. So a job can have two rows or more, and the Edit Job banner must pick one: the oldest
 * row that is not a change order. A job whose only rows are change orders (a job made from a change order)
 * takes the oldest of them. Pure.
 */
export type JobSourceEstimateRow = { doc_kind?: string | null; created_at?: string | null; estimate_number?: number | null }

function oldestFirst(a: JobSourceEstimateRow, b: JobSourceEstimateRow): number {
  const at = a.created_at ?? ''
  const bt = b.created_at ?? ''
  if (at !== bt) return at < bt ? -1 : 1
  return (a.estimate_number ?? 0) - (b.estimate_number ?? 0)
}

/** The row the banner shows, or null when no estimate points at the job. */
export function pickJobSourceEstimate<T extends JobSourceEstimateRow>(rows: ReadonlyArray<T> | null | undefined): T | null {
  const ordered = [...(rows ?? [])].sort(oldestFirst)
  return ordered.find((r) => r.doc_kind !== 'change_order') ?? ordered[0] ?? null
}
