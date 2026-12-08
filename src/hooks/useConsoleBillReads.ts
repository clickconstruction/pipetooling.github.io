import type { BillInput, GcReviewWeek } from '../lib/console/consoleBill'
import { fetchGcReviewWeekStatus } from '../lib/gcReviewCertifications'
import { gcReviewWeekStartYmd } from '../lib/jobs/gcReviewCertification'
import type { OfflineRecoveryLastError } from '../lib/offlineRecoveryState'
import { useOnceReads, type OnceLoaders } from './useOnceReads'

type BillReads = { gcReview: GcReviewWeek }

/** This week's GC review. The read throws when it is refused or fails, and an answer with no counts is a failed read here, never *none*. */
async function loadGcReviewWeek(): Promise<GcReviewWeek> {
  const status = await fetchGcReviewWeekStatus(gcReviewWeekStartYmd())
  if (!status) throw new Error('The week’s GC review came back with no counts.')
  return status
}

// The loaders take nothing from the page, so one object serves every visit.
const LOADERS: OnceLoaders<BillReads> = { gcReview: loadGcReviewWeek }

/**
 * The Console's reads for its Bill band (punch list #463, step 3): this week's GC review, through the read the
 * Dashboard's banner and GC Review make. One read on opening and none after (`useOnceReads`). A read that fails
 * says so on its line, and `retry` reads it again.
 */
export function useConsoleBillReads(enabled: boolean): { input: BillInput; failure: OfflineRecoveryLastError | null; retry: () => void } {
  const { reads, failure, retry } = useOnceReads(enabled, LOADERS, 'A count on the Bill band could not be read.')
  return { input: reads, failure, retry }
}
