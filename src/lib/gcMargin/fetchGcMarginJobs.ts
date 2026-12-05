/**
 * A GC's margin report (punch list #485, step 2): the read. One paged read of the company's jobs with their
 * bills and payments, both groups at once: the jobs it is the customer of and the jobs that name it as the GC.
 * Everything is read from tables the Job window and the customer's page already read, under their own row
 * policies, so the report shows a person nothing those screens do not. The jobs' costs are the Job window's
 * (`useSiteCosts`), read by the page, with what partners gave in kind on those jobs (`fetchInKindCostByJob`),
 * which the Job window counts and the batched costs read does not carry. No new call on the database.
 */
import { supabase } from '../supabase'
import { fetchAllRows, fetchAllRowsChunkedIn } from '../supabasePaging'
import { IN_KIND_COST_SELECT, inKindCostLines } from '../inKind/inKindCost'
import { inKindCostByJob, type MarginLedgerJob } from './gcMarginRows'

const JOB_SELECT =
  'id, hcp_number, click_number, job_name, customer_name, customer_id, gc_customer_id, status, revenue, payments_made, created_at, first_work_date, pct_complete, collections_at, uncollectible_at, in_kind_arrangement_id, invoices:jobs_ledger_invoices(id, status, amount, billed_at, estimated_bill_date, sequence_order), payments:jobs_ledger_payments(invoice_id, amount, paid_on, payment_type)'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type GcMarginRead = {
  company: { id: string; name: string | null }
  jobs: MarginLedgerJob[]
}

/** The company and every job that is its own or names it as the GC. Throws on a failed read, never an empty one. */
export async function fetchGcMarginJobs(companyId: string): Promise<GcMarginRead> {
  // The id goes into a filter string, so only an id is let through.
  if (!UUID.test(companyId)) throw new Error('That address does not name a company.')
  const [companyRes, jobs] = await Promise.all([
    supabase.from('customers').select('id, name').eq('id', companyId).maybeSingle(),
    fetchAllRows<MarginLedgerJob>(
      (from, to) =>
        supabase
          .from('jobs_ledger')
          .select(JOB_SELECT)
          .or(`customer_id.eq.${companyId},gc_customer_id.eq.${companyId}`)
          .order('created_at', { ascending: false })
          .order('id')
          .range(from, to) as unknown as PromiseLike<{ data: MarginLedgerJob[] | null; error: null }>,
      'margin report: jobs',
    ),
  ])
  if (companyRes.error) throw companyRes.error
  if (!companyRes.data) throw new Error('That company is not in the app, or you cannot open it.')
  return { company: companyRes.data as GcMarginRead['company'], jobs }
}

export type GcChoice = { id: string; name: string }

/**
 * The companies the page's bar offers: every company a job names as its GC, by name. Read once for the picker.
 * A company with no such job is still reached from its own page.
 */
export async function fetchGcChoices(): Promise<GcChoice[]> {
  const rows = await fetchAllRows<{ id: string; gc_customer_id: string | null }>(
    (from, to) => supabase.from('jobs_ledger').select('id, gc_customer_id').not('gc_customer_id', 'is', null).order('id').range(from, to),
    'margin report: GCs',
  )
  const ids = [...new Set(rows.map((r) => r.gc_customer_id).filter((id): id is string => !!id))]
  if (ids.length === 0) return []
  const companies = await fetchAllRowsChunkedIn<{ id: string; name: string | null }, string>(
    ids,
    (chunk, from, to) => supabase.from('customers').select('id, name').in('id', chunk).order('id').range(from, to),
    'margin report: GC names',
  )
  return companies
    .map((c) => ({ id: c.id, name: (c.name ?? '').trim() }))
    .filter((c) => c.name)
    .sort((a, b) => a.name.localeCompare(b.name))
}

/**
 * What partners gave in kind on these jobs, by job: the lines the Job window adds to a job's other charges
 * (`readInKindCostLinesForJob`), read for many jobs at once. The office's read under its own row policy.
 * Throws on a failed read, so the page draws no margin from a cost it did not read.
 */
type InKindRow = NonNullable<Parameters<typeof inKindCostLines>[0]>[number]

export async function fetchInKindCostByJob(jobIds: string[]): Promise<Map<string, number>> {
  if (jobIds.length === 0) return new Map()
  const rows = await fetchAllRowsChunkedIn<InKindRow, string>(
    jobIds,
    (chunk, from, to) =>
      supabase.from('in_kind_lines').select(IN_KIND_COST_SELECT).in('cost_job_id', chunk).is('removed_at', null).gt('amount', 0).order('id').range(from, to) as unknown as PromiseLike<{ data: InKindRow[] | null; error: null }>,
    'margin report: given in kind',
  )
  return inKindCostByJob(inKindCostLines(rows))
}
