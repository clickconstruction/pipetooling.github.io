import { useMemo } from 'react'
import type { JobAccountsMissing } from '../lib/bids/bidBoardJobAccounts'
import { bidFollowupsDue, type BidFollowupsDue } from '../lib/bids/bidFollowupsDue'
import { loadJobAccountsMissing } from '../lib/bids/bidJobAccountsIo'
import { PAPERS_WAITING_PICK } from '../lib/console/consoleChain'
import { papersQuietAtIso, type PapersWaiting, type SalesInput } from '../lib/console/consoleSales'
import { countAgreementsWaitingOrThrow, readAgreementsWaitingAge } from '../lib/documents/agreementsLedgerIo'
import type { OfflineRecoveryLastError } from '../lib/offlineRecoveryState'
import { todayYmdInAppTz } from '../utils/dateUtils'
import { loadBidFollowupRows } from './useBidFollowupsDue'
import { useOnceReads, type OnceLoaders } from './useOnceReads'

type SalesReads = { calls: BidFollowupsDue | null; papers: PapersWaiting; accounts: JobAccountsMissing }

/** The chip's own count, then how old the oldest is. A count that cannot be read fails the line; an age that cannot leaves the count standing. */
async function loadPapersWaiting(): Promise<PapersWaiting> {
  const count = await countAgreementsWaitingOrThrow(PAPERS_WAITING_PICK.kind)
  if (count === 0) return { count: 0, oldestDay: null, quiet: 0 }
  return { count, ...(await readAgreementsWaitingAge(PAPERS_WAITING_PICK.kind, papersQuietAtIso(Date.now()))) }
}

/**
 * The Console's reads for its Sales band (punch list #463, step 3): the promised calls that are due, the job
 * contracts waiting on a signature as Documents → Agreements counts them, and the won jobs that still owe a supply
 * house an account as the Bid Board counts them in every trade, each through the read its own page makes.
 * One read of each on opening and none after (`useOnceReads`). A read that fails says so on its line, and `retry`
 * reads the failed ones again.
 */
export function useConsoleSalesReads(enabled: boolean): { input: SalesInput; failure: OfflineRecoveryLastError | null; retry: () => void } {
  const loaders = useMemo<OnceLoaders<SalesReads>>(
    () => ({
      calls: async () => bidFollowupsDue(await loadBidFollowupRows(), todayYmdInAppTz()),
      papers: loadPapersWaiting,
      accounts: loadJobAccountsMissing,
    }),
    [],
  )
  const { reads, failure, retry } = useOnceReads(enabled, loaders, 'A count on the Sales band could not be read.')
  return { input: reads, failure, retry }
}
