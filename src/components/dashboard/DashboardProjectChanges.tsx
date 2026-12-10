/**
 * Dashboard → Changed on your projects (punch list #494, the person's pick of 2026-12-10).
 *
 * A change on a GC project is told to the project's own people: its superintendents, its project manager and the
 * person who asked an RFI. They are on no job, so no job's window holds the change for them. It is held here, at the
 * top of the Dashboard, until they press **I saw it**. The words are the ones their own push said, opened with the
 * project's name. Draws nothing for a person with no such change, which is nearly everyone.
 */
import { useMemo } from 'react'
import { useToastContext } from '../../contexts/ToastContext'
import { useMyJobChanges } from '../../hooks/useMyJobChanges'
import { CHANGES_ON_YOUR_PROJECTS, projectChangeLines } from '../../lib/jobChanges/changeReceiptLines'
import JobChangeHeldRows from '../jobs/JobChangeHeldRows'
import { DashboardCardHead, DashboardCardTitle } from './DashboardCardTitle'

export const PROJECT_CHANGES_SECTION_ID = 'project-changes'

export default function DashboardProjectChanges({ userId }: { userId: string | null | undefined }) {
  const { showToast } = useToastContext()
  const mine = useMyJobChanges(userId, 'every job')
  const lines = useMemo(() => projectChangeLines(mine.receipts, userId, new Date().toISOString()), [mine.receipts, userId])
  if (!userId || lines.length === 0) return null
  const sawIt = (receiptId: string) => {
    void mine.sawIt(receiptId).then((why) => {
      if (why) showToast(why, 'error')
    })
  }
  return (
    <section id={PROJECT_CHANGES_SECTION_ID} aria-label={CHANGES_ON_YOUR_PROJECTS} style={{ marginBottom: '1rem' }}>
      <DashboardCardHead card={null} below="0.25rem">
        <DashboardCardTitle>{CHANGES_ON_YOUR_PROJECTS}</DashboardCardTitle>
      </DashboardCardHead>
      <div style={{ maxWidth: 560 }}>
        <JobChangeHeldRows lines={lines} savingId={mine.savingId} onSawIt={sawIt} />
      </div>
    </section>
  )
}
