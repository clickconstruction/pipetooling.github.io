import { useCallback, useEffect, useMemo, useState } from 'react'
import { jobChangeOrders, type JobChangeOrderReadRow, type JobChangeOrders } from '../lib/changeOrders/jobChangeOrders'
import { loadJobChangeOrders } from '../lib/changeOrders/jobChangeOrdersIo'
import { changeOrderIdsOnJob, loadChangeOrderBilling } from '../lib/changeOrders/changeOrderBillingIo'
import type { ChangeOrderBilling } from '../lib/changeOrders/changeOrderBilling'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../lib/offlineRecoveryState'

export type JobChangeOrdersRead = {
  /** Null while the first read is out, and for a job that is not saved yet. */
  result: JobChangeOrders | null
  reading: boolean
  billingUnavailable?: boolean
  /** Why the read did not finish, or null. */
  failure: OfflineRecoveryLastError | null
  /** Read again: after a press that changed a row, and from the failure's Retry. */
  reload: () => void
}

/**
 * A job's change orders, read once for the two places the job window draws them (punch list #491, PR 4):
 * the money line above Specific Work and the Change orders card under it. `jobTotalCents` is the form's
 * live total, so the money line follows a line as it is typed without a second read.
 *
 * Since punch list #511 the read also asks where each change order on this job stands with its bills
 * (`loadChangeOrderBilling`). A failed read leaves the rows in place with a separate billing retry.
 */
export function useJobChangeOrders(input: { jobId: string | null; bidId: string | null; jobTotalCents: number | null }): JobChangeOrdersRead {
  const { jobId, bidId, jobTotalCents } = input
  const [read, setRead] = useState<{
    jobId: string
    bidId: string | null
    rows: JobChangeOrderReadRow[]
    billing: Record<string, ChangeOrderBilling> | null
    failure: OfflineRecoveryLastError | null
  } | null>(null)
  const [tick, setTick] = useState(0)
  const [reading, setReading] = useState(false)

  useEffect(() => {
    if (!jobId) {
      setRead(null)
      setReading(false)
      return
    }
    let live = true
    setReading(true)
    loadJobChangeOrders({ id: jobId, bidId })
      .then(async (rows) => {
        // Only this job's own rows have lines here. The rows and their bills land in one draw, so no row jumps groups.
        const billing = await loadChangeOrderBilling(changeOrderIdsOnJob(rows, jobId))
        if (live) setRead({ jobId, bidId, rows, billing, failure: null })
      })
      .catch((e: unknown) => {
        // A read that failed after one that worked keeps the rows it had.
        if (live) {
          setRead((prev) => {
            const kept = prev && prev.jobId === jobId ? prev : null
            return { jobId, bidId, rows: kept?.rows ?? [], billing: kept?.billing ?? null, failure: recoveryFailureFromError(e, 'The change orders on this job did not load.') }
          })
        }
      })
      .finally(() => {
        if (live) setReading(false)
      })
    return () => {
      live = false
    }
  }, [jobId, bidId, tick])

  const reload = useCallback(() => setTick((t) => t + 1), [])
  const mine = read && read.jobId === jobId ? read : null
  const result = useMemo(
    () => (mine && jobId ? jobChangeOrders({ job: { id: jobId, bidId: mine.bidId }, rows: mine.rows, jobTotalCents, billing: mine.billing }) : null),
    [mine, jobId, jobTotalCents],
  )
  const billingUnavailable = mine?.billing === null && result?.list.lines.some((line) => line.state === 'on_job')
  return { billingUnavailable, result: mine && mine.failure && mine.rows.length === 0 ? null : result, reading, failure: mine?.failure ?? null, reload }
}
