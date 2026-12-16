/**
 * The estimate a job was made from, out of every estimate that points at the job (punch list #491, PR 7).
 *
 * `estimates.job_ledger_id` is set on the estimate a job was created from, and on every change order put on
 * the job afterwards. So a job can have two rows or more, and a reader must pick one: the oldest row that is
 * not a change order.
 *
 * A job whose only rows are change orders was made from no estimate (from a bid, or by hand) and had change
 * orders put on it since: a change order is always put on a job that exists, and makes none. The Edit Job
 * banner names the estimate the job was made from, so it takes `pickJobMadeFromEstimate`, which answers null
 * there (finding 1079: the banner read *Source estimate: … Change order No. 1*). `pickJobSourceEstimate`
 * keeps the older rule for the agreement's readers, the oldest change order when there is nothing else. Pure.
 */
export type JobSourceEstimateRow = { doc_kind?: string | null; created_at?: string | null; estimate_number?: number | null }

function oldestFirst(a: JobSourceEstimateRow, b: JobSourceEstimateRow): number {
  const at = a.created_at ?? ''
  const bt = b.created_at ?? ''
  if (at !== bt) return at < bt ? -1 : 1
  return (a.estimate_number ?? 0) - (b.estimate_number ?? 0)
}

/** The estimate the job was made from, or null: a change order never stands in for it (finding 1079). */
export function pickJobMadeFromEstimate<T extends JobSourceEstimateRow>(rows: ReadonlyArray<T> | null | undefined): T | null {
  return [...(rows ?? [])].sort(oldestFirst).find((r) => r.doc_kind !== 'change_order') ?? null
}

/** The row an agreement starts from: the estimate the job was made from, else the oldest change order, else null. */
export function pickJobSourceEstimate<T extends JobSourceEstimateRow>(rows: ReadonlyArray<T> | null | undefined): T | null {
  return pickJobMadeFromEstimate(rows) ?? [...(rows ?? [])].sort(oldestFirst)[0] ?? null
}
