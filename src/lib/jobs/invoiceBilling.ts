import type { Database } from '../../types/database'
import type { JobWithDetails } from '../../types/jobWithDetails'
import { buildBilledStageRows, isReviewWithoutBill, jobInCollections, stagesMergedBillingInvoiceId, type StageRow } from '../jobsStagesBoard'
import { calendarDaysSinceDateUtc, formatYmdOrIsoDateForPrintDisplay } from './jobFormatting'
import { effectiveJobLedgerNumber } from '../ledgerDisplayPrefixes'
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import { billOnOpenJob, openRemainder } from '../billing/billTruth'
import { billAppliedOnJob } from './billApplied'
import { jobIsScheduledInKind } from '../inKind/inKindLedger'
import { splitInKind } from '../inKind/inKindApart'

type JobsLedgerInvoice = Database['public']['Tables']['jobs_ledger_invoices']['Row']

/** Per-invoice est. bill date when set (the manual job-level fallback retired in v2.1154). */
export function effectiveInvoiceEstBillDate(inv: JobsLedgerInvoice): string | null {
  return inv.estimated_bill_date ?? null
}

/** What a bill has been paid: its linked payments, plus the job's unlinked money oldest bill first (v2.5006, `billAppliedOnJob`). */
export function sumInvoiceAppliedFromJobPayments(job: JobWithDetails, invoiceId: string): number {
  return billAppliedOnJob(job, invoiceId)
}

export function invoiceOpenRemainingOnJob(inv: JobsLedgerInvoice, job: JobWithDetails): number {
  return openRemainder(inv.amount, sumInvoiceAppliedFromJobPayments(job, inv.id))
}

/**
 * Dollars invoiced but not yet paid: open remainder summed across this job's
 * SENT invoices (status='billed'). Ready-to-bill drafts are excluded — they're
 * not yet a bill the customer has received (they're the "unallocated" remainder).
 * Feeds the Stages Progress & payment bar's blue "Billed" segment.
 */
export function jobBilledUnpaidDollars(job: JobWithDetails): number {
  let s = 0
  for (const inv of job.invoices ?? []) {
    if (inv.status === 'billed') s += invoiceOpenRemainingOnJob(inv, job)
  }
  return s
}

/**
 * Open remainder on one Billed row — the bill-truth kernel's clamp
 * (`openRemainder`, v2.2862): shell rows are `max(0, revenue −
 * payments_made)`, invoice rows net their linked payments. Before this the
 * shell arm here was UNCLAMPED while `jobsStagesBoard.billedStageRowRemainingAmount`
 * clamped, so an over-paid billed shell lowered the strip total but not the
 * AR card (BILLING_FLOWS "Optimization candidates" #1, journey J34-N6).
 */
export function stageRowBilledRemainingAmount(r: StageRow): number {
  if (r.kind === 'job') {
    if (isReviewWithoutBill(r)) return 0
    return openRemainder(r.job.revenue, r.job.payments_made)
  }
  return invoiceOpenRemainingOnJob(r.inv, r.job)
}

/**
 * The Billed aging clock's reference date (v2.2130). Two sources, one rule:
 * a hand-set est. bill date wins (it exists to correct the date — bills
 * entered after the fact, backdated lines), otherwise the `billed_at` the DB
 * trigger stamped when the line became billed (its Chicago calendar day).
 * Job-shell rows (billed job, no bill line) have neither and can't age —
 * EXCEPT in Collections (B6 / J4-10): a shell someone flagged difficult to
 * collect has a clock the office set on purpose, `collections_at`, so it ages
 * from the flag day (`source: 'collections'`) instead of hiding as un-ageable
 * money in the section meant for the hardest receivables.
 * Every age on the board — Who owes what, the 30+/90+ chips, the money card's
 * age bar, the "Chase the 90+ tail" move — reads this one function.
 */
/** Σ remaining over billed-style rows — the Billed Awaiting Payment and Collections header totals. */
export function billedRowsRemainingTotal(rows: readonly StageRow[]): number {
  return rows.reduce((s, r) => s + stageRowBilledRemainingAmount(r), 0)
}

export function stageRowBilledAgeReference(r: StageRow): { ymd: string; handSet: boolean; source?: 'collections' } | null {
  // A bill an in kind deal pays is on a schedule (punch list #301): it has no clock, so no reader of this one
  // function can call it 30 or 90 days late. `buildBilledInKindBucket` counts those rows for the board's chip.
  if (jobIsScheduledInKind(r.job)) return null
  if (r.kind === 'job') {
    if (!jobInCollections(r.job)) return null
    const flagged = r.job.collections_at?.trim()
    if (!flagged) return null
    const ymd = calendarYmdInAppTzFromIso(flagged)
    return ymd ? { ymd, handSet: false, source: 'collections' } : null
  }
  const est = effectiveInvoiceEstBillDate(r.inv)
  if (est) return { ymd: est, handSet: true }
  const billedAt = r.inv.billed_at?.trim()
  if (!billedAt) return null
  const ymd = calendarYmdInAppTzFromIso(billedAt)
  return ymd ? { ymd, handSet: false } : null
}

export function stageRowBilledAgeDays(r: StageRow, now = new Date()): number | null {
  const ref = stageRowBilledAgeReference(r)
  if (!ref) return null
  const days = calendarDaysSinceDateUtc(ref.ymd, now)
  if (days < 0) return null
  return days
}

export function stageRowBilledLineLabel(r: StageRow): string {
  const hcp = effectiveJobLedgerNumber(r.job.hcp_number, r.job.click_number) || '—'
  if (r.kind === 'job') return `${hcp} · Job balance`
  if (r.kind === 'job_with_merged_billed') return `${hcp} · Billed line`
  return `${hcp} · Invoice #${r.inv.sequence_order}`
}

export type BilledTotalByNameEntry = { name: string; rows: StageRow[]; total: number }

/**
 * Total by Name (Stage A, v2.3530): group billed rows by the job's name (a nameless job reads
 * "—"), total each group's remaining balance, largest first. Rows keep their incoming order
 * inside a group; `sortStageRowsForTotalByNameDetail` orders them for the detail panel.
 */
export function buildBilledTotalByNameEntries(rows: readonly StageRow[]): BilledTotalByNameEntry[] {
  const byName = new Map<string, StageRow[]>()
  for (const r of rows) {
    const name = r.job.job_name || '—'
    const list = byName.get(name) ?? []
    list.push(r)
    byName.set(name, list)
  }
  return [...byName.entries()]
    .map(([name, group]) => ({ name, rows: group, total: group.reduce((sum, row) => sum + stageRowBilledRemainingAmount(row), 0) }))
    .sort((a, b) => b.total - a.total)
}

export function sortStageRowsForTotalByNameDetail(rows: StageRow[]): StageRow[] {
  return [...rows].sort((a, b) => {
    const da = stageRowBilledAgeDays(a)
    const db = stageRowBilledAgeDays(b)
    if (da != null && db != null && da !== db) return db - da
    if (da != null && db == null) return -1
    if (da == null && db != null) return 1
    return stageRowBilledRemainingAmount(b) - stageRowBilledRemainingAmount(a)
  })
}

/**
 * The day a Billed row's bill went out: the billed date (`billed_at` in
 * `APP_CALENDAR_TZ`, as the age above reads it), else the estimated bill date
 * (`isEstimate`); null for a job balance with no bill behind it.
 */
export function billedRowReferenceYmd(r: StageRow): { ymd: string; isEstimate: boolean } | null {
  if (r.kind === 'job') return null
  const billedYmd = calendarYmdInAppTzFromIso(r.inv.billed_at?.trim() ?? '')
  if (billedYmd) return { ymd: billedYmd, isEstimate: false }
  const est = effectiveInvoiceEstBillDate(r.inv)
  return est ? { ymd: est, isEstimate: true } : null
}

/** Reference date and whole calendar days since, for Billed Awaiting Payment printout. */
export function printBilledRowReferenceDate(
  r: StageRow,
  now = new Date(),
): { display: string; ageDays: number | null } {
  const ref = billedRowReferenceYmd(r)
  if (!ref) return { display: '—', ageDays: null }
  const days = calendarDaysSinceDateUtc(ref.ymd, now)
  const display = `${formatYmdOrIsoDateForPrintDisplay(ref.ymd)}${ref.isEstimate ? ' (est.)' : ''}`
  if (days < 0) return { display, ageDays: null }
  return { display, ageDays: days }
}

/** Stages jump chips: open RTB / billed billing lines only, same rows as the board. */
export function jobStagesActiveBillingInvoices(job: JobWithDetails): JobsLedgerInvoice[] {
  return (job.invoices ?? [])
    .filter((i) => i.status === 'ready_to_bill' || i.status === 'billed')
    .slice()
    .sort((a, b) => a.sequence_order - b.sequence_order)
}

/** Jump targets: standalone invoice rows only (omit line merged into the job shell on Stages). */
export function jobStagesInvoiceJumpChipTargets(job: JobWithDetails): JobsLedgerInvoice[] {
  const all = jobStagesActiveBillingInvoices(job)
  const merged = stagesMergedBillingInvoiceId(job)
  if (merged == null) return all
  return all.filter((i) => i.id !== merged)
}

/** Stages Last activity: one billed Stripe line with recorded customer email only (skip when ambiguous). */
export function stagesJobLevelStripeEmailedHintInvoice(job: JobWithDetails): JobsLedgerInvoice | undefined {
  const matches = (job.invoices ?? []).filter(
    (i) =>
      i.status === 'billed' &&
      i.external_send_channel === 'stripe' &&
      String(i.stripe_invoice_id ?? '').trim() !== '' &&
      i.sent_to_customer_at != null &&
      String(i.sent_to_customer_at).trim() !== '',
  )
  if (matches.length !== 1) return undefined
  return matches[0]
}

export type BilledAgingBuckets = { count30_90: number; sum30_90: number; count90: number; sum90: number }

export type BilledAgingBucketKey = '30_90' | '90'

/**
 * Which aging bucket a billed stage row belongs to, or null when it doesn't
 * age (job-shell rows without an invoice date, rows under 30 days, or rows
 * with nothing left to pay). Single source of truth for BOTH the header
 * chips' totals and the chip-click section filter (v2.1311) — the exact rule
 * the buildBilledAgingBuckets loop has always applied.
 */
export function billedStageRowAgingBucket(row: StageRow, now = new Date()): BilledAgingBucketKey | null {
  const days = stageRowBilledAgeDays(row, now)
  if (days == null || days < 30) return null
  if (stageRowBilledRemainingAmount(row) <= 0) return null
  return days < 90 ? '30_90' : '90'
}

/**
 * Billed Awaiting Payment aging chips: 30/90-day buckets over positive
 * remainders (Collections jobs excluded — the chips describe the Billed
 * section only). Extracted verbatim from the Jobs.tsx `billedAgingBuckets`
 * memo (Stage A, step 8 of the decomposition).
 */
/**
 * Billed rows that can never age or be chased: positive remainder but no
 * billed_at and no est. bill date (job-shell rows included). Feeds the
 * Pipeline money card's "fix dates" money move; Collections excluded to match
 * the aging chips' cohort.
 */
/**
 * Row-level "can never age or be chased" rule: open money on a job-shell row
 * (a billed job with NO billed invoice line — in practice all of them: the
 * billed_at trigger keeps invoice rows dated) or on an invoice row missing
 * both billed_at and an est. bill date. Callers filter out zero-open rows
 * themselves where that matters.
 */
export function billedStageRowHasNoBillLine(r: StageRow): boolean {
  if (r.kind === 'job') return true
  return !r.inv.billed_at?.trim() && effectiveInvoiceEstBillDate(r.inv) == null
}

/**
 * The pill a billed job-shell row wears on the Pipeline (`StagesBilledRowExtras`). It is a status of the row, not an
 * empty list, and its title names the press (Bill Customer or Edit Job creates the line). A named constant since
 * v2.7764: the pill moved out of the tab word for word, and `check:empty-words` reads a moved line as a written one.
 */
export const BILLED_SHELL_NO_BILL_LINE = 'No bill line'

/** Count + open dollars of the no-bill-line cohort among the board's billed rows (the "No line" chip). */
export function buildBilledNoLineBucket(rows: StageRow[]): { count: number; sum: number } {
  let count = 0
  let sum = 0
  for (const r of rows) {
    const open = stageRowBilledRemainingAmount(r)
    if (open <= 0) continue
    if (!billedStageRowHasNoBillLine(r)) continue
    count++
    sum += open
  }
  return { count, sum }
}

/** A billed row with money open that an in kind deal pays (punch list #301): scheduled, never aged. */
export function billedStageRowIsInKind(r: StageRow): boolean {
  return jobIsScheduledInKind(r.job) && stageRowBilledRemainingAmount(r) > 0
}

/** Count + open dollars of the board's billed rows an in kind deal pays (the "In kind" chip beside 30+ and 90+). */
export function buildBilledInKindBucket(rows: readonly StageRow[]): { count: number; sum: number } {
  const { inKind } = splitInKind(rows, (r) => jobIsScheduledInKind(r.job), stageRowBilledRemainingAmount)
  return { count: inKind.count, sum: inKind.dollars }
}

export function countBilledRowsMissingDates(stagesFilteredJobs: JobWithDetails[]): number {
  const st = (j: JobWithDetails) => (j.status ?? 'working') as string
  // bill-truth membership: a billed line on a paid job is not an open bill
  const filtered = stagesFilteredJobs.filter((j) => !jobInCollections(j) && billOnOpenJob(j.status))
  const billedJobsList = filtered.filter((j) => st(j) === 'billed')
  const billedInvoicesList = filtered.flatMap((j) =>
    (j.invoices ?? []).filter((i) => i.status === 'billed').map((inv) => ({ ...inv, job: j })),
  )
  return buildBilledNoLineBucket(buildBilledStageRows(billedJobsList, billedInvoicesList)).count
}

export function buildBilledAgingBuckets(stagesFilteredJobs: JobWithDetails[], now = new Date()): BilledAgingBuckets {
  const st = (j: JobWithDetails) => (j.status ?? 'working') as string
  // bill-truth membership: a billed line on a paid job is not an open bill
  const filtered = stagesFilteredJobs.filter((j) => !jobInCollections(j) && billOnOpenJob(j.status))
  const billedJobsList = filtered.filter((j) => st(j) === 'billed')
  const billedInvoicesList = filtered.flatMap((j) =>
    (j.invoices ?? []).filter((i) => i.status === 'billed').map((inv) => ({ ...inv, job: j })),
  )
  const billedRowsAging = buildBilledStageRows(billedJobsList, billedInvoicesList)
  let count30_90 = 0
  let sum30_90 = 0
  let count90 = 0
  let sum90 = 0
  for (const r of billedRowsAging) {
    const bucket = billedStageRowAgingBucket(r, now)
    if (bucket == null) continue
    const amount = stageRowBilledRemainingAmount(r)
    if (bucket === '30_90') {
      count30_90++
      sum30_90 += amount
    } else {
      count90++
      sum90 += amount
    }
  }
  return { count30_90, sum30_90, count90, sum90 }
}
