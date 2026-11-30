/**
 * Generic "system event" item for the Job activity / notes ledger.
 *
 * Rather than adding a new `JobThreadActivityItem` kind per action type, every
 * lifecycle/system action (status change, payment, billing milestone, crew
 * change, field edit, combine/separate, …) is represented by ONE `event` kind
 * carrying a `type` discriminator. The render registry below maps each type to
 * its display chrome, so the panel needs only a single render branch.
 */

export type JobActivityEventType =
  | 'status_change'
  | 'payment_added'
  | 'payment_removed'
  | 'invoice_created'
  | 'invoice_billed'
  | 'invoice_sent'
  | 'invoice_write_down'
  | 'invoice_stripe_email_sent'
  | 'crew_added'
  | 'crew_removed'
  | 'material_added'
  | 'fixture_added'
  | 'field_edited'
  | 'job_combined'
  | 'job_separated'
  | 'collections_change'
  | 'completeness_marked'
  | 'progress_updated'
  | 'sub_stage_change'
  | 'sub_progress'
  | 'lien_release_issued'
  | 'lien_release_signature_requested'
  | 'lien_release_signed'
  | 'lien_release_sent'
  | 'lien_release_voided'
  | 'contract_sent'
  | 'contract_viewed'
  | 'contract_signed'
  | 'contract_voided'
  | 'contract_shared'
  | 'contract_reminded'
  | 'demand_letter_sent'
  | 'lien_notice_sent'
  | 'lien_courtesy_sent'
  | 'lien_notice_closed_paid'
  | 'lien_path_change'
  | 'invoice_resent'
  | 'job_auto_created_from_estimate'
  | 'job_renamed_from_work'
  | 'job_created'
  | 'discount_added'
  | 'discount_changed'
  | 'discount_removed'
  | 'trip_line_added'
  | 'payment_promise'
  | 'running_late'
  | 'hazmat_fee_edited'
  | 'hazmat_fee_voided'
  | 'hazmat_fee_deleted'
  | 'hazmat_notice_emailed'
  | 'build_wait_marked'
  | 'build_wait_lifted'
  | 'gc_levels_kept'
  | 'gc_levels_kept_on_word'
  | 'gc_levels_declined'
  | 'gc_levels_word_right'
  | 'gc_levels_word_denied'

export type JobActivityEvent = {
  /** Stable React key + dedupe key: `ev:status:<id>` (Phase 1) / `ev:<rowid>` (Phase 2). */
  dedupeKey: string
  type: JobActivityEventType
  /** ISO timestamp for timeline sort. */
  occurredAt: string
  /** Resolved display name of the actor; null = system/automated. */
  actorName: string | null
  /** Pre-humanized headline, e.g. "Working → Ready to Bill" or "Payment $1,200.00 (check)". */
  summary: string
  /** Optional structured extras for the render branch / future use. */
  detail?: Record<string, unknown>
  /** Drives role-gating awareness and the client filter bucket. */
  financial: boolean
}

export type JobThreadEventActivityItem = { kind: 'event'; event: JobActivityEvent }

/** Filter/grouping bucket for the panel's segmented filter control. */
export type JobActivityBucket = 'status' | 'billing' | 'crew' | 'other'

export type EventRenderMeta = {
  /** Short uppercase tag shown on the row (e.g. "STATUS", "PAYMENT"). */
  tag: string
  /** Tag text color. */
  tagColor: string
  /** Row left-border accent color. */
  borderColor: string
  bucket: JobActivityBucket
}

// Each tag's words take the text token of its hue (punch list #194, v2.6078): as light-mode literals they
// read 2.2:1 to 3.0:1 on the dark surface. The light values are the same as before, or the nearest token's.
const BILLING_BLUE = { tagColor: 'var(--text-blue-700)', borderColor: '#93c5fd' } as const
const MONEY_GREEN = { tagColor: 'var(--text-emerald-800)', borderColor: '#6ee7b7' } as const
const DANGER_RED = { tagColor: 'var(--text-red-700)', borderColor: 'var(--border-red)' } as const
const STATUS_AMBER = { tagColor: 'var(--text-amber-700)', borderColor: 'var(--border-amber)' } as const
const CREW_INDIGO = { tagColor: 'var(--text-indigo-800)', borderColor: 'var(--border-indigo)' } as const
const WORK_TEAL = { tagColor: 'var(--text-teal-700)', borderColor: '#5eead4' } as const
const EDIT_GRAY = { tagColor: 'var(--text-muted)', borderColor: 'var(--border-strong)' } as const
const COMBINE_PURPLE = { tagColor: 'var(--bid-mark)', borderColor: 'var(--border-violet)' } as const

export const JOB_ACTIVITY_EVENT_RENDER: Record<JobActivityEventType, EventRenderMeta> = {
  status_change: { tag: 'Status', ...STATUS_AMBER, bucket: 'status' },
  payment_added: { tag: 'Payment', ...MONEY_GREEN, bucket: 'billing' },
  payment_removed: { tag: 'Payment', ...DANGER_RED, bucket: 'billing' },
  invoice_created: { tag: 'Invoice', ...BILLING_BLUE, bucket: 'billing' },
  invoice_billed: { tag: 'Billed', ...BILLING_BLUE, bucket: 'billing' },
  invoice_sent: { tag: 'Sent', ...BILLING_BLUE, bucket: 'billing' },
  invoice_write_down: { tag: 'Write-down', ...STATUS_AMBER, bucket: 'billing' },
  invoice_stripe_email_sent: { tag: 'Emailed', ...BILLING_BLUE, bucket: 'billing' },
  crew_added: { tag: 'Crew', ...CREW_INDIGO, bucket: 'crew' },
  crew_removed: { tag: 'Crew', ...DANGER_RED, bucket: 'crew' },
  material_added: { tag: 'Material', ...WORK_TEAL, bucket: 'other' },
  fixture_added: { tag: 'Work', ...WORK_TEAL, bucket: 'other' },
  field_edited: { tag: 'Edit', ...EDIT_GRAY, bucket: 'other' },
  job_combined: { tag: 'Combined', ...COMBINE_PURPLE, bucket: 'other' },
  job_separated: { tag: 'Separated', ...COMBINE_PURPLE, bucket: 'other' },
  collections_change: { tag: 'Collections', ...DANGER_RED, bucket: 'billing' },
  completeness_marked: { tag: 'Progress', ...WORK_TEAL, bucket: 'status' },
  progress_updated: { tag: 'Progress', ...WORK_TEAL, bucket: 'status' },
  // Sub sheet stage moves (v2.2767) — written by people_labor_jobs_stage_to_activity.
  sub_stage_change: { tag: 'Sub labor', ...WORK_TEAL, bucket: 'status' },
  // A sub's own percent from the portal (v2.2931) — written by submit-sub-portal.
  sub_progress: { tag: 'Sub progress', ...WORK_TEAL, bucket: 'status' },
  // Lien-release lifecycle (v2.2620) — written by the job_lien_releases
  // bridge trigger since 20260902001517; all financial.
  lien_release_issued: { tag: 'Release', ...BILLING_BLUE, bucket: 'billing' },
  lien_release_signature_requested: { tag: 'Release', ...STATUS_AMBER, bucket: 'billing' },
  lien_release_signed: { tag: 'Release', ...MONEY_GREEN, bucket: 'billing' },
  lien_release_sent: { tag: 'Release', ...MONEY_GREEN, bucket: 'billing' },
  lien_release_voided: { tag: 'Release', ...DANGER_RED, bucket: 'billing' },
  // Job-contract lifecycle (Contract Desk) — written by the job_contracts
  // bridge trigger since 20260903141146; all financial.
  contract_sent: { tag: 'Contract', ...BILLING_BLUE, bucket: 'billing' },
  contract_viewed: { tag: 'Contract', ...STATUS_AMBER, bucket: 'billing' },
  contract_signed: { tag: 'Contract', ...MONEY_GREEN, bucket: 'billing' },
  contract_voided: { tag: 'Contract', ...DANGER_RED, bucket: 'billing' },
  contract_shared: { tag: 'Contract', ...BILLING_BLUE, bucket: 'billing' },
  // Customer sends that left no line before v2.5636 (20261019030000), each written by a trigger on its own
  // record and backfilled; all financial. A contract reminder from the reminder cron (job_contract_events),
  // a final demand recorded in the Lien window (job_demand_letters), a lien or retainage notice
  // (job_lien_filings), and a paper bill emailed again (its sent copy, kind bill_resent).
  contract_reminded: { tag: 'Contract', ...STATUS_AMBER, bucket: 'billing' },
  demand_letter_sent: { tag: 'Demand', ...DANGER_RED, bucket: 'billing' },
  lien_notice_sent: { tag: 'Lien notice', ...DANGER_RED, bucket: 'billing' },
  // The courtesy notice before a lien (punch list #231, v2.6261) — written by the Lien desk's press (`lienCourtesyIo.ts`); financial.
  lien_courtesy_sent: { tag: 'Courtesy', ...STATUS_AMBER, bucket: 'billing' },
  // A lien notice closed because the job was paid (v2.7359): the run's Close paid notices press sets the desk item aside,
  // and the trigger of 20261115233000 writes the line. Ours, so not a customer event; grey, since nothing went out.
  lien_notice_closed_paid: { tag: 'Lien notice', ...EDIT_GRAY, bucket: 'billing' },
  // A job taken off the lien path, or put back (v2.7504, migration 20261117080000): written by set_job_lien_path_answer
  // with the reason in its words. Ours, so not a customer event; amber, since it changes how the money is collected.
  lien_path_change: { tag: 'Lien path', ...STATUS_AMBER, bucket: 'billing' },
  invoice_resent: { tag: 'Resent', ...BILLING_BLUE, bucket: 'billing' },
  // Auto-create-job guard (v2.2838) — written by auto_create_job_from_signed_estimate on a real create.
  job_auto_created_from_estimate: { tag: 'Opened', ...MONEY_GREEN, bucket: 'status' },
  // v2.3766: the plan_job_names_from_work backfill — customer name → customer — work.
  job_renamed_from_work: { tag: 'Renamed', ...STATUS_AMBER, bucket: 'status' },
  // A job's birth (v2.2904, B20) — written by jobs_ledger_birth_to_activity (AFTER INSERT) for
  // every human-session create; "Job opened from bid B398" when bid_id is set. Backfilled.
  job_created: { tag: 'Opened', ...MONEY_GREEN, bucket: 'status' },
  // Discount line items (v2.3256) — the office's client logs these through
  // log_job_discount_event after a save that changed a discount row; financial.
  discount_added: { tag: 'Discount', ...MONEY_GREEN, bucket: 'billing' },
  discount_changed: { tag: 'Discount', ...STATUS_AMBER, bucket: 'billing' },
  discount_removed: { tag: 'Discount', ...DANGER_RED, bucket: 'billing' },
  // Put a trip on a bill (punch list #391): trip_put_on_job_line logs one row when an Extra trip becomes a
  // line on the job; financial. The line table's own trigger logs the line itself as Work, as for any line.
  trip_line_added: { tag: 'Trip', ...MONEY_GREEN, bucket: 'billing' },
  // A payment promise (v2.4103) — read-side: the thread hook maps the live rows of
  // job_payment_promises ("They said…", the GC's word on a statement round) into the feed; financial.
  payment_promise: { tag: 'They said', ...MONEY_GREEN, bucket: 'billing' },
  // A tech's Running late move (v2.5431, residential R8 · 3) — written by running_late_move on the late
  // block's job: the new window and the reason ("said to Dana, 9:02 AM"); not financial.
  running_late: { tag: 'Running late', ...CREW_INDIGO, bucket: 'crew' },
  // A hazmat fee's edit, void and delete (v2.1038) — written by update_/void_/delete_hazmat_fee_incident; an edit is
  // financial only when the amount moved, a delete only when the fee was not voided first. Shown since v2.5635.
  hazmat_fee_edited: { tag: 'Hazmat', ...STATUS_AMBER, bucket: 'billing' },
  hazmat_fee_voided: { tag: 'Hazmat', ...DANGER_RED, bucket: 'billing' },
  hazmat_fee_deleted: { tag: 'Hazmat', ...DANGER_RED, bucket: 'billing' },
  // The fee's notice emailed to the customer (v2.1039) — written by send-hazmat-notice-email after Resend takes it;
  // not financial, so the job's crew sees it too. Shown since v2.5635, as the Stripe bill email is.
  hazmat_notice_emailed: { tag: 'Emailed', ...BILLING_BLUE, bucket: 'billing' },
  // A Build job marked as waiting, and the wait lifted (v2.8723, punch list #192 write A): written by set_job_build_wait, read like a status change.
  build_wait_marked: { tag: 'Waits', ...STATUS_AMBER, bucket: 'status' },
  build_wait_lifted: { tag: 'Waits', ...STATUS_AMBER, bucket: 'status' },
  // The office's answer to the levels a GC picked for a job's paper (punch list #456, step 5): written by
  // job_paper_levels_write and job_paper_levels_word_answer. Not money, so the job's crew reads them too.
  gc_levels_kept: { tag: 'Papers', ...EDIT_GRAY, bucket: 'other' },
  gc_levels_kept_on_word: { tag: 'Papers', ...STATUS_AMBER, bucket: 'other' },
  gc_levels_declined: { tag: 'Papers', ...EDIT_GRAY, bucket: 'other' },
  gc_levels_word_right: { tag: 'Papers', ...EDIT_GRAY, bucket: 'other' },
  gc_levels_word_denied: { tag: 'Papers', ...DANGER_RED, bucket: 'other' },
}

/**
 * The events the customer got, or did (punch list #125, v2.6690): a bill sent to them (Stripe's email, the app's, a paper
 * bill emailed again), the contract sent or its link shared, the contract opened and signed by them, a release they were
 * asked to sign and one sent to them, the demand letter, the lien or retainage notice, the courtesy notice before a
 * lien, the hazmat notice, and their word on when they would pay. One set, read by Job activity's **Customer** filter
 * (`jobActivityLineMatches`, a lens across the buckets: these stay under Billing too) and by the Pipeline row's box
 * (`jobActivityBoxFeed.ts`, each an unnumbered line), so the box, the filter and the customer sheet agree on what
 * reached the customer. Left out on purpose: a bill made or billed (ours until it is sent), a contract or a release
 * voided (ours unless the void was sent), a release issued or signed by us, the payment itself, and the contract
 * reminder the cron sends up to three of on its own.
 */
export const CUSTOMER_EVENT_TYPES: ReadonlySet<JobActivityEventType> = new Set<JobActivityEventType>([
  'invoice_sent',
  'invoice_stripe_email_sent',
  'invoice_resent',
  'contract_sent',
  'contract_shared',
  'contract_viewed',
  'contract_signed',
  'lien_release_signature_requested',
  'lien_release_sent',
  'demand_letter_sent',
  'lien_notice_sent',
  'lien_courtesy_sent',
  'hazmat_notice_emailed',
  'payment_promise',
])

/** The customer got this, or did it. */
export function isCustomerEvent(type: JobActivityEventType): boolean {
  return CUSTOMER_EVENT_TYPES.has(type)
}

export function eventRenderMeta(type: JobActivityEventType): EventRenderMeta {
  return JOB_ACTIVITY_EVENT_RENDER[type]
}

export function bucketForEvent(type: JobActivityEventType): JobActivityBucket {
  return JOB_ACTIVITY_EVENT_RENDER[type].bucket
}
