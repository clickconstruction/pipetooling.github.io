import type { MarketInput } from '../lib/console/consoleMarket'
import type { OfflineRecoveryLastError } from '../lib/offlineRecoveryState'
import { loadBidAuditsPending, type BidAuditsPending } from './useBidAuditsPendingCount'
import { useOnceReads, type OnceLoaders } from './useOnceReads'
import { loadPriceRequestsLate, type PriceRequestsLate } from './usePriceRequestsLateNudge'

type MarketReads = { prices: PriceRequestsLate | null; audits: BidAuditsPending }

// The loaders take nothing from the page, so one object serves every visit.
const LOADERS: OnceLoaders<MarketReads> = { prices: loadPriceRequestsLate, audits: loadBidAuditsPending }

/**
 * The Console's reads for its Market band (punch list #463, step 3): the late price requests and the robot bids
 * to audit, each through the read its own page makes. One read of each on opening and none after (`useOnceReads`).
 * A read that fails says so on its line, and `retry` reads the failed ones again.
 */
export function useConsoleMarketReads(enabled: boolean): { input: MarketInput; failure: OfflineRecoveryLastError | null; retry: () => void } {
  const { reads, failure, retry } = useOnceReads(enabled, LOADERS, 'A count on the Market band could not be read.')
  return { input: reads, failure, retry }
}
