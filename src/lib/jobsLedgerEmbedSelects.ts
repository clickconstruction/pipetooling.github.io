/**
 * Explicit PostgREST embed column lists for `jobs_ledger` fetches.
 * `(*)` is avoided on child tables so new DB columns are not auto-pulled in list/detail
 * until we opt in, and the list query can omit full-table embeds (materials/fixtures) on first load.
 *
 * @see `fetchJobsLedgerWithDetailsForStages` and `fetchJobWithDetailsById`
 */

/**
 * `jobs_ledger_invoices` — full row (small fixed set). `stripe_mode` (v2.1114) rides along
 * because the Split Bill modal voids the Stripe bill under the row's recorded mode (v2.3056);
 * without it the modal silently fell back to the role default for every bill. `fee_lines` (v2.5033)
 * carries a bill's added fees — the returned-check fee — so the printed bill lists them as its own rows.
 */
export const JOBS_LEDGER_INVOICES_EMBED = [
  'agreed_write_down_at',
  'agreed_write_down_previous_amount',
  'amount',
  'bill_to_email',
  'bill_to_name',
  'bill_to_party',
  'bill_to_phone',
  'bill_to_stripe_customer_id',
  'billed_at',
  'copy_emails',
  'created_at',
  'estimated_bill_date',
  'external_send_channel',
  'external_send_note',
  'fee_lines',
  'hosted_invoice_url',
  'id',
  'is_primary_rtb_bundle',
  'job_id',
  'pay_code',
  'retainage_release',
  'sent_by_user_id',
  'sent_to_customer_at',
  'sequence_order',
  'shown_to_party',
  'status',
  'stripe_invoice_footer',
  'stripe_invoice_id',
  'stripe_invoice_memo',
  'stripe_invoice_status',
  'stripe_mode',
].join(', ')

/** `jobs_ledger_payments` — full row */
export const JOBS_LEDGER_PAYMENTS_EMBED = [
  'amount',
  'created_at',
  'id',
  'invoice_id',
  'job_id',
  'mercury_transaction_id',
  'note',
  'paid_on',
  'payment_type',
  'reference_number',
  'sent_on',
  'sequence_order',
  // v2.3695: the credit note behind a part payment on a Stripe bill — the Undo button keys on it.
  'stripe_credit_note_id',
].join(', ')

/** `jobs_ledger_materials` — full row */
export const JOBS_LEDGER_MATERIALS_EMBED = ['amount', 'charged_on', 'created_at', 'description', 'id', 'job_id', 'memo', 'sequence_order'].join(
  ', ',
)

/** `jobs_ledger_fixtures` — full row */
export const JOBS_LEDGER_FIXTURES_EMBED = [
  'bill_to_party',
  'budget_labor_pct',
  'budget_materials_pct',
  'budget_rate_usd',
  'budget_reviewed_at',
  'budget_reviewed_by',
  'budget_source',
  'budget_tuned_at',
  'count',
  'created_at',
  'discount_basis_positions',
  'discount_pct',
  'discount_reason',
  'id',
  'invoice_id',
  'job_id',
  'line_description',
  'line_kind',
  'line_unit_price',
  'name',
  'progress_at',
  'progress_by',
  'progress_pct',
  'progress_report_id',
  'sequence_order',
  'shared_with_gc',
  // The change order a line came from (punch list #491): what is on a bill is read from it.
  'source_estimate_id',
  'stage_kind',
  // The trip a line came from (punch list #391): the Job window draws the line's door back to its trip from it.
  'trip_id',
].join(', ')

/** `jobs_ledger_team_members` + users embed */
// v2.3373: archived_at + role so the Pipeline folds archived crew into "and N archived" and the crew modal can label rows.
// (No spaces inside the users(...) list: the embed test splits the string on ", ".)
export const JOBS_LEDGER_TEAM_MEMBERS_EMBED = ['created_at', 'id', 'job_id', 'user_id', 'users(name,archived_at,role)'].join(', ')

/**
 * Stages list: one query without materials/fixtures; those are batch-loaded and merged
 * (see `fetchJobsLedgerWithDetailsForStages`).
 */
export function buildJobsListStagesPrimarySelect(): string {
  return `
    *,
    jobs_ledger_invoices(${JOBS_LEDGER_INVOICES_EMBED}),
    jobs_ledger_payments(${JOBS_LEDGER_PAYMENTS_EMBED}),
    jobs_ledger_team_members(${JOBS_LEDGER_TEAM_MEMBERS_EMBED}),
    reports(job_ledger_id),
    projects:project_id(id, name),
    bids:bid_id(id, project_name, bid_number, service_type_id),
    gc_customer:gc_customer_id(id, name),
    development:development_id(id, name),
    account_manager:account_manager_user_id(id, name),
    service_types:service_type_id(name)
  `
}

/**
 * Single-job detail: same as historical full embed, with explicit child columns.
 * The bids embed carries the bid's GC (customer_id + name) for the Edit Job
 * "Use bid's GC" chip; gc_customer is the job's own GC link (v2.1176).
 */
export function buildJobsLedgerFullDetailSelect(): string {
  return `
    *,
    jobs_ledger_materials(${JOBS_LEDGER_MATERIALS_EMBED}),
    jobs_ledger_fixtures(${JOBS_LEDGER_FIXTURES_EMBED}),
    jobs_ledger_payments(${JOBS_LEDGER_PAYMENTS_EMBED}),
    jobs_ledger_invoices(${JOBS_LEDGER_INVOICES_EMBED}),
    jobs_ledger_team_members(${JOBS_LEDGER_TEAM_MEMBERS_EMBED}),
    reports(job_ledger_id, created_at, users:created_by_user_id(name), report_templates:template_id(name)),
    projects:project_id(id, name),
    bids:bid_id(id, project_name, bid_number, service_type_id, customer_id, customers:customer_id(id, name)),
    gc_customer:gc_customer_id(id, name),
    development:development_id(id, name),
    account_manager:account_manager_user_id(id, name),
    service_types:service_type_id(name)
  `
}
