/**
 * A GC's margin report (punch list #485, step 2): the jobs as the read hands them over, turned into the rows the
 * kernel adds up (`buildGcMarginReport`). Every figure comes from a kernel a screen already reads:
 *
 *   - the price is `jobs_ledger.revenue`, the bill the Job window's profit band starts from;
 *   - sub labor and parts are the Job window's own (`jobCostsFromRows`, over `buildJobProfitSummary`), and what a
 *     partner gave in kind on the job counts with its parts, as the Job window counts it (`inKindCostByJob`);
 *   - paid is every payment row on the job (`lifetimeCollected`), as the customer's page counts it;
 *   - the open bill's day is the customer page's (`profileJobRowMoney`), and in collections and uncollectible are
 *     the bill-truth kernel's.
 *
 * A job is in the report when the company is its customer, or when it names the company as its GC and bills
 * someone else. The two groups stay apart. Pure: the read is `fetchGcMarginJobs.ts`.
 */
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import { jobIsInCollections, jobIsUncollectible, lifetimeCollected } from '../../../supabase/functions/_shared/billTruth'
import { profileJobRowMoney, type ProfileInvoice, type ProfilePayment } from '../customers/customerProfileStats'
import type { InKindCostLine } from '../inKind/inKindCost'
import { money2 } from '../inKind/inKindLedger'
import { jobNumberLabel } from '../jobs/jobContractCovers'
import { isZzTestJob, isZzTestName } from '../jobs/zzTestJobSweep'
import type { MarginJobCrew } from './gcMarginCrew'
import type { MarginJobRow } from './gcMarginReport'

/** One `jobs_ledger` row with its bills and payments, as `fetchGcMarginJobs` selects it. */
export type MarginLedgerJob = {
  id: string
  hcp_number: string | null
  click_number: string | null
  job_name: string | null
  customer_name: string | null
  customer_id: string | null
  gc_customer_id: string | null
  status: string | null
  revenue: number | null
  payments_made: number | null
  created_at: string | null
  first_work_date: string | null
  pct_complete: number | null
  collections_at: string | null
  uncollectible_at: string | null
  in_kind_arrangement_id?: string | null
  invoices: ProfileInvoice[] | null
  payments: ProfilePayment[] | null
}

/** A job's cost as the Job window counts it: the sub sheets, and everything with them. */
export type MarginJobCost = { subLabor: number; total: number }

/**
 * What partners gave in kind, by the job it counts on. A line with no job is overhead and is on no job's cost.
 * The Job window adds the same lines to a job's other charges.
 */
export function inKindCostByJob(lines: ReadonlyArray<Pick<InKindCostLine, 'costJobId' | 'amount'>>): Map<string, number> {
  const out = new Map<string, number>()
  for (const l of lines) {
    if (!l.costJobId) continue
    out.set(l.costJobId, money2((out.get(l.costJobId) ?? 0) + (Number(l.amount) || 0)))
  }
  return out
}

/** A bill that has gone out: sent and open, or paid. A draft waiting to be sent has not. */
function wentOut(status: string | null | undefined): boolean {
  return status === 'billed' || status === 'paid'
}

function firstBillYmd(invoices: ReadonlyArray<ProfileInvoice>): string | null {
  let first: string | null = null
  for (const inv of invoices) {
    if (!wentOut(inv.status) || !inv.billed_at) continue
    const ymd = calendarYmdInAppTzFromIso(inv.billed_at)
    if (ymd && (first == null || ymd < first)) first = ymd
  }
  return first
}

/**
 * The company's jobs as the kernel's rows. `costs` is the costs read by job; a job it has no row for counts no
 * cost, and the page says the costs did not read before it draws a figure. `todayYmd` only ages the open bill.
 * `inKind` is what partners gave on each job (`inKindCostByJob`), counted with the job's parts.
 * `crew` is our own crew's hours and wages by job (`crewWagesByJob`). Null: pay was not read, and no job carries a wage.
 */
export function marginJobRows(
  jobs: ReadonlyArray<MarginLedgerJob>,
  companyId: string,
  costs: ReadonlyMap<string, MarginJobCost>,
  todayYmd: string,
  inKind: ReadonlyMap<string, number> = new Map(),
  crew: ReadonlyMap<string, MarginJobCrew> | null = null,
): MarginJobRow[] {
  return jobs.map((job) => {
    const invoices = job.invoices ?? []
    const payments = job.payments ?? []
    const cost = costs.get(job.id)
    const subLabor = cost?.subLabor ?? 0
    const ours = crew ? (crew.get(job.id) ?? { hours: 0, wages: 0, hoursAtTodaysWage: 0, hoursNoPay: 0 }) : null
    const money = profileJobRowMoney({ id: job.id, status: job.status, revenue: job.revenue, payments_made: job.payments_made, in_kind_arrangement_id: job.in_kind_arrangement_id, invoices, payments }, todayYmd)
    return {
      id: job.id,
      number: jobNumberLabel(job),
      name: job.job_name,
      group: job.customer_id === companyId ? 'customer' : 'gc_only',
      price: job.revenue,
      subLabor,
      parts: money2(Math.max(0, (cost?.total ?? 0) - subLabor) + (inKind.get(job.id) ?? 0)),
      paid: lifetimeCollected(payments),
      invoiced: invoices.filter((i) => wentOut(i.status)).reduce((s, i) => s + (Number(i.amount) || 0), 0),
      openBillOn: money.oldestOpenBillYmd,
      firstWorkOn: job.first_work_date,
      firstBillOn: firstBillYmd(invoices),
      createdOn: job.created_at ? calendarYmdInAppTzFromIso(job.created_at) : null,
      pctComplete: job.pct_complete,
      inCollections: jobIsInCollections(job),
      uncollectible: jobIsUncollectible(job),
      crewHours: ours ? money2(ours.hours) : null,
      crewWages: ours ? money2(ours.wages) : null,
      crewHoursAtTodaysWage: ours ? money2(ours.hoursAtTodaysWage) : null,
      crewHoursNoPay: ours ? money2(ours.hoursNoPay) : null,
    }
  })
}

/**
 * The report without ZZ test jobs, for every reader but a dev who shows them (punch list #61's rule, as the
 * customer's page keeps it): a job is a test job by its own name or its stored customer name, and every job is one
 * when the company itself is a ZZ company.
 */
export function marginJobsWithoutZz<T extends Pick<MarginLedgerJob, 'job_name' | 'customer_name'>>(jobs: ReadonlyArray<T>, companyName: string | null | undefined, hideZz: boolean): T[] {
  if (!hideZz) return [...jobs]
  if (isZzTestName(companyName)) return []
  return jobs.filter((j) => !isZzTestJob(j))
}

/** The page's address for a company, with the day and the aim only when they are not the ones it opens at. */
export function marginReportPath(companyId: string, opts?: { fromYmd?: string | null; aimPct?: number | null }): string {
  const q = new URLSearchParams()
  if (opts?.fromYmd) q.set('from', opts.fromYmd)
  if (opts?.aimPct != null) q.set('aim', String(opts.aimPct))
  const tail = q.toString()
  return `/customers/${companyId}/margin-report${tail ? `?${tail}` : ''}`
}

/**
 * What the address says about the day and the aim. `from=all` counts every job. A value that is not a day or a
 * number is read as absent, so a mistyped link opens the page at its own start and never at an empty one.
 */
export function marginReportParams(search: URLSearchParams, defaults: { fromYmd: string; aimPct: number }): { fromYmd: string | null; aimPct: number } {
  const from = search.get('from')
  const aim = Number(search.get('aim'))
  return {
    fromYmd: from === 'all' ? null : from && /^\d{4}-\d{2}-\d{2}$/.test(from) ? from : defaults.fromYmd,
    aimPct: search.get('aim') != null && Number.isFinite(aim) && aim >= 0 && aim <= 100 ? aim : defaults.aimPct,
  }
}
