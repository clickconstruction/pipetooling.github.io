import { useMemo } from 'react'
import type { CollectInput, ReleasesOwed } from '../lib/console/consoleCollect'
import type { OfflineRecoveryLastError } from '../lib/offlineRecoveryState'
import { loadArBankUnallocatedCount } from './useArBankUnallocatedCount'
import { loadLienReleasesOwed } from './useLienReleasesOwedNudge'
import { useOnceReads, type OnceLoaders } from './useOnceReads'

type CollectReads = { bank: number; releases: ReleasesOwed }

/**
 * The Console's reads for its Collect band (punch list #463, step 3): the bank payments with no job and the lien
 * releases owed, each through the read its own page makes. One read of each on opening and none after
 * (`useOnceReads`). A read that fails says so on its line, and `retry` reads the failed ones again. The bank's
 * count is the reader's own, so it waits for `userId`. The Console's two roles both pass `canRoleUseArBankCount`.
 */
export function useConsoleCollectReads(enabled: boolean, hideZzTestJobs: boolean, userId: string | null): { input: CollectInput; failure: OfflineRecoveryLastError | null; retry: () => void } {
  const loaders = useMemo<OnceLoaders<CollectReads>>(
    () => ({
      bank: () => loadArBankUnallocatedCount(userId ?? ''),
      releases: async () => (await loadLienReleasesOwed(hideZzTestJobs)).owed,
    }),
    [hideZzTestJobs, userId],
  )
  const { reads, failure, retry } = useOnceReads(enabled && !!userId, loaders, 'A count on the Collect band could not be read.')
  return { input: reads, failure, retry }
}
