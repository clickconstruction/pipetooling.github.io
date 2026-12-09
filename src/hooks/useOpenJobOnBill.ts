import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useJobFormModal } from '../contexts/JobFormModalContext'

/**
 * Open a job on its Bill tab with lines already ticked (punch list #491, PR 8: **Bill it** on a change order).
 * The Job window ticks the lines it can and skips one that is already on a bill. Where no Job window is mounted
 * the job opens by its link, with nothing ticked.
 */
export function useOpenJobOnBill(): (jobId: string, lineIds: ReadonlyArray<string>, onSaved?: () => void) => void {
  const jobForm = useJobFormModal()
  const navigate = useNavigate()
  return useCallback(
    (jobId, lineIds, onSaved) => {
      if (!jobForm) {
        navigate(`/jobs?edit=${encodeURIComponent(jobId)}`)
        return
      }
      jobForm.openEditJob(jobId, { initialTab: 'bill', ...(lineIds.length > 0 ? { pickLineIds: lineIds } : {}), ...(onSaved ? { onSaved } : {}) })
    },
    [jobForm, navigate],
  )
}
