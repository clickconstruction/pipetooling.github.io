import type { JobThreadEventActivityItem } from './jobActivityEvent'
import type { JobThreadClockActivityItem } from './jobThreadClockActivity'
import type { JobThreadScheduleActivityItem } from './jobThreadScheduleActivity'
import type { ReportForView } from './reportForViewFromJobLedgerRow'

/**
 * A job's note as its row is read, and one item of a job's Activity as `JobThreadNotesPanel` draws it: a note, a
 * report, a schedule block, a clock session or an event. Their home is here, under `src/lib`, so the kernels that
 * sort, filter and count the Activity can name them without reading the panel
 * (punch list #434: a lower layer reads nothing from one above it, `npm run check:layers`).
 * `src/components/JobThreadNotesPanel.tsx` exports them again.
 */

export type JobThreadNoteRow = {
  id: string
  body: string
  created_at: string
  author: { name: string | null } | null
  /** Who wrote it, by account: the Job Mode card's Job updates row tells the viewer's own note from another person's by it. Absent on a row a read does not ask it of. */
  author_user_id?: string | null
}

export type JobThreadActivityItem =
  | { kind: 'note'; note: JobThreadNoteRow }
  | { kind: 'report'; report: ReportForView }
  | JobThreadScheduleActivityItem
  | JobThreadClockActivityItem
  | JobThreadEventActivityItem
