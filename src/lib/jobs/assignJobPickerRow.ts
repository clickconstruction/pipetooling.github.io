import type { JobSearchEvidence } from '../jobSearchEvidence'

/**
 * One job as the assign-job picker lists it (`ScheduleDispatchAssignJobPickerModal`). Its home is here, under
 * `src/lib`, so a kernel that builds the picker's rows can name it without reading the window
 * (punch list #434: a lower layer reads nothing from one above it, `npm run check:layers`).
 * `src/components/schedule/ScheduleDispatchAssignJobPickerModal.tsx` exports it again.
 */
export type ScheduleDispatchAssignJobPickerRow = {
  id: string
  displayTitle: string
  /** Service type name (e.g. Plumbing) — rendered as the PLUM/ELEC/HVAC trade pill. */
  serviceTypeName?: string | null
  /** Muted second line under the title (e.g. "07/14/26 | 123 Main St" — date added | address). */
  subline?: string
  /** Pipeline state (waiting/working/ready_to_bill/billed/paid) — renders a status chip; billed/paid rows
   * are greyed under a "Finished jobs" divider (caller sorts them last via sortJobPickerRowsFinishedLast). */
  status?: string | null
  /** Schedule blocks this hub week — renders "N this wk" on active rows. */
  blocksThisWeek?: number
  /** Evidence for the money rail (line items + payments). undefined = host doesn't enrich;
   * null = enrichment pending/unavailable for this row (renders the legacy compact row). */
  evidence?: JobSearchEvidence | null
  /** When set, show a muted hint (e.g. Quickfill: clocked on this job today). */
  sessionToday?: boolean
}
