/**
 * A type `components/people/OverheadLensModal.tsx` draws from, at home under `src/lib` so a hook can name it without
 * reading a component (punch list #434). The component exports it again.
 */
import type { OverheadLensKey, OverheadLensSeries } from './overheadLensSeries'

export type OverheadLensDetail = {
  series: Record<OverheadLensKey, OverheadLensSeries>
  denominators: { fieldHours: number; invoicedRevenueUsd: number; fieldLaborUsd: number }
  /** Closed field-session hours in the window still awaiting approval — counted as recorded time since v2.3261; shown so someone reviews them. */
  pendingFieldHours: number
  /** Recorded sessions on a non-office job that ALSO carry a bid — counted in the pool and the field denominators. */
  overlapSessions: number
}
