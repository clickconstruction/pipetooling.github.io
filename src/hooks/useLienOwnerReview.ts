import { useRef, useState } from 'react'
import { useConfirmDialog } from '../contexts/ConfirmDialogContext'
import { useToastContext } from '../contexts/ToastContext'
import { reviewLienOwner } from '../lib/jobs/lienOwnerReviewIo'
import { formatErrorMessage } from '../utils/errorHandling'

/** Both the timeline and gate 1 must read the current snapshot and ask before confirming. */
export function useLienOwnerReview(onChanged: () => void) {
  const ask = useConfirmDialog()
  const { showToast } = useToastContext()
  const inFlight = useRef(false)
  const [reviewing, setReviewing] = useState(false)
  async function reviewOwner(jobId: string) {
    if (inFlight.current) return
    inFlight.current = true
    setReviewing(true)
    try {
      if (!await reviewLienOwner(jobId, ask)) return
      showToast('Owner and parcel confirmed for this job.', 'success')
      onChanged()
    } catch (error) {
      showToast(formatErrorMessage(error, 'Could not confirm the owner and parcel.'), 'error')
    } finally {
      inFlight.current = false
      setReviewing(false)
    }
  }
  return { reviewOwner, reviewing }
}
