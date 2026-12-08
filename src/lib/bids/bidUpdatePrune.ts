import { sameSchedule, scheduleDraftProblem } from './bidSchedule'
import type { BidEditFormValues } from './useBidEditForm'
import { normalizeBidDateInput } from '../bidDateSentDisplay'
import { isUnfinishedDate } from '../autosaveDateHold'

/**
 * Edit-Bid saves used to write EVERY payload column back, so a field the user
 * never touched clobbered any write that landed after the board row was
 * fetched — e.g. drive-intake stamped `plans_link` server-side, the modal was
 * seeded from the stale cached row, and an untouched Save nulled the stamp
 * (bid b403, 2026-08-30). Pruning to dirty-only fields closes the whole
 * open→save window for every column at once, including cross-user edits and
 * the legacy `gc_builder_id` self-clobber.
 *
 * Groups couple payload keys whose saved values are derived from each other
 * (e.g. `loss_reason` is nulled unless `outcome === 'lost'`): if any driver
 * field changed, the whole group is written so the derivation stays intact.
 */
type FieldGroup = {
  keys: readonly string[]
  dirty: (current: BidEditFormValues, initial: BidEditFormValues) => boolean
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i])
}

const FIELD_GROUPS: readonly FieldGroup[] = [
  { keys: ['drive_link'], dirty: (c, i) => c.driveLink !== i.driveLink },
  { keys: ['plans_link'], dirty: (c, i) => c.plansLink !== i.plansLink },
  { keys: ['count_tooling_plans_link'], dirty: (c, i) => c.countToolingPlansLink !== i.countToolingPlansLink },
  { keys: ['bid_submission_link'], dirty: (c, i) => c.bidSubmissionLink !== i.bidSubmissionLink },
  { keys: ['itb_links'], dirty: (c, i) => !sameList(c.itbLinks, i.itbLinks) },
  { keys: ['design_drawing_plan_date'], dirty: (c, i) => c.designDrawingPlanDate !== i.designDrawingPlanDate },
  // The schedule's three columns are one fact: any of its boxes changed writes all three, so the database's checks see them together.
  { keys: ['schedule_start', 'schedule_end', 'schedule_open_ended'], dirty: (c, i) => !sameSchedule(c.schedule, i.schedule) },
  // The save payload always sets gc_builder_id: null alongside customer_id; on an
  // untouched GC picker both are pruned so a legacy builder link survives Save.
  { keys: ['customer_id', 'gc_builder_id'], dirty: (c, i) => c.gcCustomerId !== i.gcCustomerId },
  { keys: ['bid_number'], dirty: (c, i) => c.bidNumber !== i.bidNumber },
  { keys: ['project_name'], dirty: (c, i) => c.projectName !== i.projectName },
  { keys: ['project_id'], dirty: (c, i) => c.projectId !== i.projectId },
  { keys: ['development_id'], dirty: (c, i) => c.developmentId !== i.developmentId },
  { keys: ['address'], dirty: (c, i) => c.address !== i.address },
  { keys: ['gc_contact_name'], dirty: (c, i) => c.gcContactName !== i.gcContactName },
  { keys: ['gc_contact_phone'], dirty: (c, i) => c.gcContactPhone !== i.gcContactPhone },
  { keys: ['gc_contact_email'], dirty: (c, i) => c.gcContactEmail !== i.gcContactEmail },
  { keys: ['estimator_id'], dirty: (c, i) => c.estimatorId !== i.estimatorId },
  { keys: ['account_manager_id'], dirty: (c, i) => c.accountManagerId !== i.accountManagerId },
  { keys: ['bid_due_date', 'bid_due_time'], dirty: (c, i) => c.bidDueDate !== i.bidDueDate || c.bidDueTime !== i.bidDueTime },
  { keys: ['estimated_job_start_date'], dirty: (c, i) => c.estimatedJobStartDate !== i.estimatedJobStartDate },
  { keys: ['submitted_to'], dirty: (c, i) => c.submittedTo !== i.submittedTo },
  // v2.4211: accepted_alternate_tags is cleared unless the outcome is won, so it rides with the outcome.
  {
    keys: ['outcome', 'loss_reason', 'loss_category', 'accepted_alternate_tags', 'declined_alternate_tags'],
    dirty: (c, i) => c.outcome !== i.outcome || c.lossReason !== i.lossReason || c.lossCategory !== i.lossCategory || !sameList(c.acceptedAlternateTags ?? [], i.acceptedAlternateTags ?? []) || !sameList(c.declinedAlternateTags ?? [], i.declinedAlternateTags ?? []),
  },
  { keys: ['bid_value'], dirty: (c, i) => c.bidValue !== i.bidValue },
  { keys: ['agreed_value'], dirty: (c, i) => c.agreedValue !== i.agreedValue },
  { keys: ['profit'], dirty: (c, i) => c.profit !== i.profit },
  { keys: ['distance_from_office'], dirty: (c, i) => c.distanceFromOffice !== i.distanceFromOffice },
  { keys: ['robot_opt_out'], dirty: (c, i) => c.robotOptOut !== i.robotOptOut },
  // Punch list #468: written only when a press changed it, so a save by a person it is not offered to leaves a Beside me bid as it is.
  { keys: ['robot_way'], dirty: (c, i) => c.robotWay !== i.robotWay },
  { keys: ['notes'], dirty: (c, i) => c.notes !== i.notes },
  { keys: ['service_type_id'], dirty: (c, i) => c.formServiceTypeId !== i.formServiceTypeId },
]

export type BidUpdatePruneOptions = {
  current: BidEditFormValues
  /** Snapshot captured by loadFromBid when the modal opened; null disables pruning (full payload). */
  initial: BidEditFormValues | null
  /** Parent-owned sent date: the form input value and the value at modal open. */
  bidDateSent: { current: string; initial: string }
}

/**
 * Drop payload keys whose driving form fields are untouched since the modal
 * loaded. Keys with no mapped group (attestation columns, future additions)
 * are always kept — unmapped means "written as before", never silently lost.
 * Returns {} when nothing changed; callers skip the DB write entirely then.
 */
export function pruneUnchangedBidUpdateFields<T extends Record<string, unknown>>(
  payload: T,
  opts: BidUpdatePruneOptions,
): Partial<T> {
  if (!opts.initial) return { ...payload }
  const drop = new Set<string>()
  for (const group of FIELD_GROUPS) {
    if (!group.dirty(opts.current, opts.initial)) for (const k of group.keys) drop.add(k)
  }
  if (normalizeBidDateInput(opts.bidDateSent.current) === normalizeBidDateInput(opts.bidDateSent.initial)) {
    drop.add('bid_date_sent')
  }
  const pruned: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(payload)) {
    if (!drop.has(k)) pruned[k] = v
  }
  return pruned as Partial<T>
}

/** The date boxes the Edit tab's autosave can catch half typed: the column, the columns that ride with it, the form fields behind them. */
const DATE_HOLDS: ReadonlyArray<{ key: string; rides: readonly string[]; fields: ReadonlyArray<keyof BidEditFormValues> }> = [
  { key: 'bid_due_date', rides: ['bid_due_time'], fields: ['bidDueDate', 'bidDueTime'] },
  { key: 'estimated_job_start_date', rides: [], fields: ['estimatedJobStartDate'] },
  { key: 'design_drawing_plan_date', rides: [], fields: ['designDrawingPlanDate'] },
]

export type BidDateHold<T> = {
  /** The update without the held dates — never with one as null, which would clear the saved date. */
  payload: Partial<T>
  /** What this save leaves persisted: the values written, with each held box still at its last saved value. */
  saved: BidEditFormValues
  /** The date columns held back. */
  held: string[]
}

/**
 * Hold a half-typed date out of an autosave (the year "2026" arrives as `0002-…`, `0020-…`,
 * `0202-…`). The column leaves the pruned update with whatever rides with it (the due time),
 * and every other changed field still saves. `saved` keeps the held box at `initial`, so the
 * next prune still reads the box as changed and writes it once the year is finished. Edit
 * autosave only: Create builds its row from the same payload and must not be held here.
 */
export function holdUnfinishedBidDates<T extends Record<string, unknown>>(
  payload: Partial<T>,
  written: BidEditFormValues,
  initial: BidEditFormValues | null,
): BidDateHold<T> {
  const next: Record<string, unknown> = { ...payload }
  const saved: Record<string, unknown> = { ...written }
  const held: string[] = []
  for (const hold of DATE_HOLDS) {
    const value = next[hold.key]
    if (typeof value !== 'string' || !isUnfinishedDate(value)) continue
    held.push(hold.key)
    delete next[hold.key]
    for (const k of hold.rides) delete next[k]
    if (initial) for (const f of hold.fields) saved[f] = initial[f]
  }
  // A schedule half said (a start with no end and no tick, an end before its start) is not in the update
  // (`buildBidSavePayload` leaves its columns out), so it is not recorded as saved either: the next prune
  // still reads the row as changed and writes it once it is whole. The row says what is missing; no toast.
  if (initial && scheduleDraftProblem(written.schedule)) saved.schedule = initial.schedule
  return { payload: next as Partial<T>, saved: saved as BidEditFormValues, held }
}
