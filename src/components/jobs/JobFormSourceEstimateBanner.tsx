import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import type { Database } from '../../types/database'
import CustomerAcceptanceRecordModal from '../estimates/CustomerAcceptanceRecordModal'
import { pickJobMadeFromEstimate } from '../../lib/jobs/jobSourceEstimate'

type EstimatesRow = Database['public']['Tables']['estimates']['Row']

/**
 * Edit Job "Source estimate" banner: when the job was created from an estimate
 * (estimates.job_ledger_id points at it), show a green banner with a link to
 * the estimate and a "View contract & acceptance" button opening the
 * acceptance-record modal. A job with a change order on it has two rows or
 * more that point at it: the banner shows the estimate the job was made from
 * (`pickJobMadeFromEstimate`), never a change order. Owns its own loader keyed
 * on jobId; renders nothing in new mode (jobId null), when no estimate is
 * linked, or when change orders alone point at the job (finding 1079: a job
 * made from no estimate read *Source estimate: … Change order No. 1*).
 */
export function JobFormSourceEstimateBanner({
  jobId,
  onOverlayOpenChange,
}: {
  jobId: string | null
  /** Fires when the acceptance-record modal opens/closes, so the host (Edit Job) can pause its own Escape-to-close. */
  onOverlayOpenChange?: (open: boolean) => void
}) {
  const [sourceEstimateForJob, setSourceEstimateForJob] = useState<EstimatesRow | null>(null)
  const [sourceEstimateLoading, setSourceEstimateLoading] = useState(false)
  const [contractModalEstimateId, setContractModalEstimateId] = useState<string | null>(null)
  const contractModalOpen = contractModalEstimateId != null
  useEffect(() => {
    onOverlayOpenChange?.(contractModalOpen)
    // The host must not stay blocked if this banner unmounts with the modal open.
    return () => onOverlayOpenChange?.(false)
  }, [contractModalOpen, onOverlayOpenChange])

  useEffect(() => {
    if (!jobId) {
      setSourceEstimateForJob(null)
      setSourceEstimateLoading(false)
      return
    }
    let cancelled = false
    setSourceEstimateLoading(true)
    void (async () => {
      try {
        // Every estimate that points at the job: the one it was made from, and each change order put on it since.
        // One row was asked for until punch list #491 PR 7, and a second row made the read fail and the banner vanish.
        const rows = await withSupabaseRetry(
          async () =>
            await supabase.from('estimates').select('*').eq('job_ledger_id', jobId).order('created_at', { ascending: true }),
          'load source estimate for job',
        )
        if (cancelled) return
        setSourceEstimateForJob(pickJobMadeFromEstimate((rows ?? []) as EstimatesRow[]))
      } catch {
        if (!cancelled) setSourceEstimateForJob(null)
      } finally {
        if (!cancelled) setSourceEstimateLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [jobId])

  return (
    <>
      {jobId && sourceEstimateLoading ? (
        <p style={{ margin: '0 0 0.75rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>Checking for linked estimate…</p>
      ) : null}
      {jobId && !sourceEstimateLoading && sourceEstimateForJob ? (
        <div
          style={{
            marginBottom: '0.75rem',
            padding: '0.6rem 0.75rem',
            background: 'var(--bg-green-tint)',
            border: '1px solid var(--border-green)',
            borderRadius: 6,
            fontSize: '0.875rem',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '0.5rem',
            alignItems: 'center',
          }}
        >
          <span>
            <strong>Source estimate:</strong>{' '}
            <Link
              to={`/estimates/${sourceEstimateForJob.estimate_number}`}
              style={{ color: 'var(--text-green-700)', fontWeight: 600 }}
            >
              #{sourceEstimateForJob.estimate_number}
            </Link>
            {sourceEstimateForJob.title?.trim() ? ` · ${sourceEstimateForJob.title.trim()}` : null}
          </span>
          <button
            type="button"
            onClick={() => setContractModalEstimateId(sourceEstimateForJob.id)}
            style={{
              padding: '0.35rem 0.65rem',
              fontSize: '0.8rem',
              background: 'var(--surface)',
              border: '1px solid var(--border-green)',
              borderRadius: 4,
              cursor: 'pointer',
            }}
          >
            View contract &amp; acceptance
          </button>
        </div>
      ) : null}
      {/* Rendered inside the Edit-Job overlay's stacking context so its z-index
          (80) resolves locally and the record stacks ABOVE the form. As a
          sibling of the overlay (pre-extraction) it painted behind the form's
          z-1010 backdrop and was unreachable from Edit Job. */}
      <CustomerAcceptanceRecordModal
        open={contractModalEstimateId != null}
        estimateId={contractModalEstimateId}
        onClose={() => setContractModalEstimateId(null)}
      />
    </>
  )
}
