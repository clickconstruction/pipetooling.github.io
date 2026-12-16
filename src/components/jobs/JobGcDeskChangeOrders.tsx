import { GcDeskChangeOrderRows } from '../changeOrders/GcDeskChangeOrderRows'
import { useJobGcDeskChangeOrders } from '../../hooks/useJobGcDeskChangeOrders'
import { gcDeskSeatFor } from '../../lib/changeOrders/gcDeskChangeOrders'
import type { UserRole } from '../../types/userRole'

export type JobGcDeskChangeOrdersProps = {
  /** The saved job, or null for one that is not saved yet. */
  jobId: string | null
  role: UserRole | null | undefined
  /** Leave the job window for a page of the app: the window saves and closes first. */
  onLeave: (href: string) => void
}

/**
 * The GC desk's change orders on a job (punch list #491, PR 6), under the job's own Change orders card: the owner's
 * change orders on a job we build as the GC, read only, each a door to the GC desk. Drawn for the GC office team
 * on a job a GC project bills, and for nobody on any other job. The price shows to the GC money team alone.
 */
export function JobGcDeskChangeOrders({ jobId, role, onLeave }: JobGcDeskChangeOrdersProps) {
  const { lines, error } = useJobGcDeskChangeOrders(jobId, gcDeskSeatFor(role))
  if (lines.length === 0) {
    return error ? (
      <p role="status" data-testid="job-gc-desk-failed" style={{ margin: '0.75rem 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
        The GC desk’s change orders on this job did not come: {error}
      </p>
    ) : null
  }
  return <GcDeskChangeOrderRows framed lines={lines} onOpen={onLeave} />
}
