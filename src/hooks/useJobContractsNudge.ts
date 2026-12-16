/**
 * Jobs without a contract + sent contracts gone quiet (Contract Desk PR 4) —
 * the Needs You watch. Three small scans (live jobs, live contracts,
 * e-signed estimates) plus the floor setting, folded by the nudge kernel;
 * null while loading, zero on error so the card stays quiet. Refreshes on
 * `job-contract-changed` (a send, a filing, a Not needed answer, a new floor).
 *
 * `hideZzTestJobs` (v2.6805): ZZ test jobs leave every count, by the names on the job rows, for every
 * role but a dev who shows them. The stage counts open the board, and the board hides those jobs.
 */
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { JOB_CONTRACT_COVERAGE_COLUMNS, type JobContractRowLike, type SignedEstimateLike } from '../lib/jobs/jobContractCoverage'
import { withTheirPaperColumns } from '../lib/jobs/theirPaperIo'
import { fetchJobContractFloorCents } from '../lib/jobs/jobContractFloor'
import { CONTRACT_NUDGE_STATUSES, summarizeContractNudge, type ContractNudgeJob, type ContractNudgeSummary } from '../lib/jobs/jobContractNudge'

export type ContractNudge = Pick<ContractNudgeSummary, 'missing' | 'stale' | 'byStage' | 'liveTotal' | 'underFloor' | 'notNeeded' | 'floorCents'>

/**
 * The read behind the watch: three small scans and the floor setting, folded by the nudge kernel. It throws when the
 * jobs cannot be read, so a caller that draws a count can say the read failed. The Console reads through it too.
 */
export async function loadContractNudgeSummary(hideZzTestJobs = false): Promise<ContractNudgeSummary> {
  const [jobsRes, contractsRes, estimatesRes, floorCents] = await Promise.all([
    supabase
      .from('jobs_ledger')
      .select('id, bid_id, status, revenue, collections_at, uncollectible_at, contract_not_needed_at, contract_not_needed_reason, job_name, customer_name')
      .in('status', [...CONTRACT_NUDGE_STATUSES]),
    supabase
      .from('job_contracts')
      .select(JOB_CONTRACT_COVERAGE_COLUMNS)
      .is('voided_at', null),
    supabase
      .from('estimates')
      .select('id, job_ledger_id, bid_id, doc_kind, status, acceptor_consented_at, acceptor_printed_name, estimate_number, total_cents')
      .eq('status', 'customer_accepted')
      .not('acceptor_consented_at', 'is', null),
    fetchJobContractFloorCents(),
  ])
  if (jobsRes.error) throw jobsRes.error
  return summarizeContractNudge(
    (jobsRes.data ?? []) as ContractNudgeJob[],
    // v2.6698 (punch list #173): their paper's own columns ride along for the rows whose kind says so.
    await withTheirPaperColumns((contractsRes.error ? [] : (contractsRes.data ?? [])) as JobContractRowLike[]),
    (estimatesRes.error ? [] : (estimatesRes.data ?? [])) as SignedEstimateLike[],
    new Date(),
    { floorCents, hideZzTestJobs },
  )
}

export function useJobContractsNudge(enabled: boolean, hideZzTestJobs = false): { nudge: ContractNudge | null } {
  const [nudge, setNudge] = useState<ContractNudge | null>(null)

  const load = useCallback(async () => {
    if (!enabled) {
      setNudge(null)
      return
    }
    try {
      const summary = await loadContractNudgeSummary(hideZzTestJobs)
      setNudge({
        missing: summary.missing,
        stale: summary.stale,
        byStage: summary.byStage,
        liveTotal: summary.liveTotal,
        underFloor: summary.underFloor,
        notNeeded: summary.notNeeded,
        floorCents: summary.floorCents,
      })
    } catch {
      setNudge(null)
    }
  }, [enabled, hideZzTestJobs])

  useEffect(() => {
    void load()
  }, [load])
  useEffect(() => {
    const onChanged = () => void load()
    window.addEventListener('job-contract-changed', onChanged)
    return () => window.removeEventListener('job-contract-changed', onChanged)
  }, [load])

  return { nudge }
}
