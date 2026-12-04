import type { BuildInput, HoursWaiting, SubmittalsUnopened } from '../lib/console/consoleBuild'
import type { OfflineRecoveryLastError } from '../lib/offlineRecoveryState'
import { useOnceReads, type OnceLoaders } from './useOnceReads'
import { loadPendingHoursApprovals } from './usePendingHoursApprovalsNudge'
import { loadSubmittalNudgeOrThrow } from './useSubmittalsNudge'

type BuildReads = { hours: HoursWaiting | null; submittals: SubmittalsUnopened }

// The loaders take nothing from the page, so one object serves every visit.
const LOADERS: OnceLoaders<BuildReads> = { hours: loadPendingHoursApprovals, submittals: loadSubmittalNudgeOrThrow }

/**
 * The Console's reads for its Build band (punch list #463, step 3): the clock sessions that wait on approval and
 * the shared submittals nobody has opened, each through the read the Dashboard makes. One read of each on opening
 * and none after (`useOnceReads`). A read that fails says so on its line, and `retry` reads the failed ones again.
 */
export function useConsoleBuildReads(enabled: boolean): { input: BuildInput; failure: OfflineRecoveryLastError | null; retry: () => void } {
  const { reads, failure, retry } = useOnceReads(enabled, LOADERS, 'A count on the Build band could not be read.')
  return { input: reads, failure, retry }
}
