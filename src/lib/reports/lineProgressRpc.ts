import { supabase } from '../supabase'
import type { MovedLine } from './lineProgressReport'

/**
 * Report by line's two calls to the database: the untyped client the reads go through, and the stamp of each moved line.
 * Their home is here, under `src/lib`, so a report that lands from the outbox can stamp its lines without reading the hook
 * (punch list #434: a lower layer reads nothing from one above it, `npm run check:layers`).
 * `src/hooks/useJobLineProgress.ts` reads both and exports the stamp again.
 */

export type UntypedRpc = (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>

// Bound: a detached `supabase.rpc` loses `this` and throws before the request leaves. Cast the
// client, not `rpc.bind` (binding the typed overloads trips TS2589 as database.ts grows).
export function untypedRpc(): UntypedRpc {
  const client = supabase as unknown as { rpc: UntypedRpc }
  return (fn, args) => client.rpc(fn, args)
}

/**
 * Stamp each moved line on its row through `record_stage_progress`, one call a
 * line, best-effort: the report already carries the numbers, and a client
 * ahead of a push (or a refused call) must never strand the tech.
 */
export async function stampMovedLines(jobId: string, moved: ReadonlyArray<MovedLine>, reportId: string | null): Promise<void> {
  const rpc = untypedRpc()
  for (const m of moved) {
    try {
      await rpc('record_stage_progress', { p_job_id: jobId, p_fixture_id: m.fixtureId, p_pct: m.to, p_report_id: reportId })
    } catch {
      /* best-effort */
    }
  }
}
