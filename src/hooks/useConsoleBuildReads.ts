import type { BuildInput, HoursWaiting } from '../lib/console/consoleBuild'
import type { OfflineRecoveryLastError } from '../lib/offlineRecoveryState'
import { useOnceReads, type OnceLoaders } from './useOnceReads'
import { loadPendingHoursApprovals } from './usePendingHoursApprovalsNudge'

type BuildReads = { hours: HoursWaiting | null }

// The loader takes nothing from the page, so one object serves every visit.
const LOADERS: OnceLoaders<BuildReads> = { hours: loadPendingHoursApprovals }

/**
 * The Console's reads for its Build band (punch list #463, step 3): the clock sessions that wait on approval,
 * through the read the Dashboard makes. One read on opening and none after (`useOnceReads`). A read that fails
 * says so on its line, and `retry` reads it again.
 */
export function useConsoleBuildReads(enabled: boolean): { input: BuildInput; failure: OfflineRecoveryLastError | null; retry: () => void } {
  const { reads, failure, retry } = useOnceReads(enabled, LOADERS, 'A count on the Build band could not be read.')
  return { input: reads, failure, retry }
}
