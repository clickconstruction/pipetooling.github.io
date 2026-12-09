import { useCallback, useEffect, useState } from 'react'
import { formatErrorMessage } from '../utils/errorHandling'
import { loadChangeOrderContract, type ChangeOrderContractRead } from '../lib/changeOrders/changeOrderContractStripIo'

export type ChangeOrderContractState = {
  /** The contract as read, or null while it is being read or after a read that failed. */
  read: ChangeOrderContractRead | null
  loading: boolean
  failure: string | null
  retry: () => void
}

/**
 * The contract a change order's page draws in its *This contract* strip (punch list #491, PR 2).
 * It reads again when the change order's own standing changes (`stamp`), so the sum is the one of this moment
 * and not a sentence kept on the day of the draft. `off` leaves it unread: an estimate that is no change order.
 */
export function useChangeOrderContract(input: { off: boolean; estimateId: string | null; bidId: string | null; jobLedgerId: string | null; stamp: string }): ChangeOrderContractState {
  const { off, estimateId, bidId, jobLedgerId, stamp } = input
  const [state, setState] = useState<{ key: string; read: ChangeOrderContractRead | null; failure: string | null } | null>(null)
  const [tick, setTick] = useState(0)
  const key = `${estimateId ?? ''}|${bidId ?? ''}|${jobLedgerId ?? ''}`

  useEffect(() => {
    if (off || !estimateId) return
    let live = true
    loadChangeOrderContract({ estimateId, bidId, jobLedgerId })
      .then((read) => {
        if (live) setState({ key, read, failure: null })
      })
      .catch((e: unknown) => {
        if (live) setState({ key, read: null, failure: formatErrorMessage(e, 'The read did not finish.') })
      })
    return () => {
      live = false
    }
    // `stamp` and `tick` are the reasons to read again.
  }, [off, estimateId, bidId, jobLedgerId, key, stamp, tick])

  const retry = useCallback(() => {
    setState(null)
    setTick((t) => t + 1)
  }, [])

  const mine = state && state.key === key ? state : null
  return { read: mine?.read ?? null, loading: !off && mine === null, failure: mine?.failure ?? null, retry }
}
