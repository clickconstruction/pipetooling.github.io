import { useMemo } from 'react'
import { bidFollowupsDue, type BidFollowupsDue } from '../lib/bids/bidFollowupsDue'
import type { SalesInput } from '../lib/console/consoleSales'
import type { ContractNudgeSummary } from '../lib/jobs/jobContractNudge'
import type { OfflineRecoveryLastError } from '../lib/offlineRecoveryState'
import { todayYmdInAppTz } from '../utils/dateUtils'
import { loadBidFollowupRows } from './useBidFollowupsDue'
import { loadContractNudgeSummary } from './useJobContractsNudge'
import { useOnceReads, type OnceLoaders } from './useOnceReads'

type SalesReads = { calls: BidFollowupsDue | null; papers: ContractNudgeSummary }

/**
 * The Console's reads for its Sales band (punch list #463, step 3): the promised calls that are due and the
 * contract watch's summary, each through the read its own page makes. One read of each on opening and none after
 * (`useOnceReads`). A read that fails says so on its line, and `retry` reads the failed ones again.
 */
export function useConsoleSalesReads(enabled: boolean, hideZzTestJobs: boolean): { input: SalesInput; failure: OfflineRecoveryLastError | null; retry: () => void } {
  const loaders = useMemo<OnceLoaders<SalesReads>>(
    () => ({
      calls: async () => bidFollowupsDue(await loadBidFollowupRows(), todayYmdInAppTz()),
      papers: () => loadContractNudgeSummary(hideZzTestJobs),
    }),
    [hideZzTestJobs],
  )
  const { reads, failure, retry } = useOnceReads(enabled, loaders, 'A count on the Sales band could not be read.')
  return { input: reads, failure, retry }
}
