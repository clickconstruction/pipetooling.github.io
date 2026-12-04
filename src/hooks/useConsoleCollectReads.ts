import { useMemo } from 'react'
import type { CollectInput, ReleasesOwed } from '../lib/console/consoleCollect'
import type { OfflineRecoveryLastError } from '../lib/offlineRecoveryState'
import { loadLienReleasesOwed } from './useLienReleasesOwedNudge'
import { useOnceReads, type OnceLoaders } from './useOnceReads'

type CollectReads = { releases: ReleasesOwed }

/**
 * The Console's reads for its Collect band (punch list #463, step 3): the lien releases owed, through the read
 * the Dashboard makes. One read on opening and none after (`useOnceReads`). A read that fails says so on its
 * line, and `retry` reads it again.
 */
export function useConsoleCollectReads(enabled: boolean, hideZzTestJobs: boolean): { input: CollectInput; failure: OfflineRecoveryLastError | null; retry: () => void } {
  const loaders = useMemo<OnceLoaders<CollectReads>>(() => ({ releases: async () => (await loadLienReleasesOwed(hideZzTestJobs)).owed }), [hideZzTestJobs])
  const { reads, failure, retry } = useOnceReads(enabled, loaders, 'A count on the Collect band could not be read.')
  return { input: reads, failure, retry }
}
