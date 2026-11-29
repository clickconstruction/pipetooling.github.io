/**
 * A type `components/MercuryTransactionAllocationsModal.tsx` draws from, at home under `src/lib` so a hook can name it without
 * reading a component (punch list #434). The component exports it again.
 */
import type { MercuryJobSplit } from './tallyJobSplits'

/** Snapshot of person/job splits after a successful save (for optimistic parent updates). */
export type MercuryAllocSavedDetail = {
  mercuryTransactionId: string
  userId: string | null
  personId: string | null
  allocations: MercuryJobSplit[]
}
