/**
 * Per-job outstanding sub-labor balances (Jobs → Sub Labor semantics: labor items × rate, minus payments and
 * backcharges; zero-cost jobs with payments treat paid as the cost). Single source of truth for the Sub Labor Due
 * pin total and the Dashboard AP card. The client is passed in (v2.5880), so the Bridge's weekly sheet can make the
 * read as the service role on the edge; `hooks/useSubLaborDueTotal.ts` binds the app's client.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../types/database'
import { subLaborJobBalance, type SubLaborJobBalance } from './subLaborOutstanding'
import type { LaborJob } from '../types/laborJob'
import { calendarYmdInAppTzFromIso } from '../utils/dateUtils'

/** One sub-labor job with an outstanding balance (labor total − payments − backcharges > 0). */
export type SubLaborDueJobRow = {
  id: string
  assignedToName: string | null
  address: string | null
  jobNumber: string | null
  /** created_at's day in the company calendar (YYYY-MM-DD) — sub jobs have no due date, so age anchors here. */
  createdYmd: string | null
  balance: number
  forPay?: { sheet: LaborJob; amounts: SubLaborJobBalance }
}

type LaborJobRow = {
  id: string
  assigned_to_name: string | null
  address: string | null
  job_number: string | null
  labor_rate: number | null
  distance_miles: number | null
  created_at: string | null
}

type LaborItemRow = {
  job_id: string
  fixture: string
  count: number
  hrs_per_unit: number
  is_fixed?: boolean
  labor_rate?: number | null
  direct_labor_amount?: number | null
}

type LaborPaymentRow = {
  job_id: string
  amount: number
}

export async function readSubLaborDueJobRows(db: SupabaseClient<Database>, forPay = false): Promise<SubLaborDueJobRow[]> {
  const cols = 'id, assigned_to_name, address, job_number, labor_rate, distance_miles, created_at'
  const sheets = db.from('people_labor_jobs')
  const query = forPay
    ? sheets.select('id, assigned_to_name, address, job_number, labor_rate, distance_miles, created_at, job_date, job_ledger_id, stage, stage_changed_at, stage_source, payable_after, pay_hold_reason, progress_pct, progress_at')
    : sheets.select(cols)
  const { data: jobs, error: jobsErr } = await query.order('created_at', { ascending: false })

  if (jobsErr) throw new Error(jobsErr.message)
  if (!jobs?.length) return []

  const jobIds = (jobs as LaborJobRow[]).map((j) => j.id)
  const [itemsRes, paymentsRes] = await Promise.all([
    db
      .from('people_labor_job_items')
      .select('job_id, fixture, count, hrs_per_unit, is_fixed, labor_rate, direct_labor_amount')
      .in('job_id', jobIds)
      .order('sequence_order', { ascending: true }),
    db
      .from('people_labor_job_payments')
      .select('job_id, amount')
      .in('job_id', jobIds)
      .order('sequence_order', { ascending: true }),
  ])

  if (itemsRes.error) throw new Error(itemsRes.error.message)
  if (paymentsRes.error) throw new Error(paymentsRes.error.message)
  const items = (itemsRes.data ?? []) as LaborItemRow[]
  const payments = (paymentsRes.data ?? []) as LaborPaymentRow[]

  const itemsByJob = new Map<string, LaborItemRow[]>()
  for (const it of items) {
    if (!itemsByJob.has(it.job_id)) itemsByJob.set(it.job_id, [])
    itemsByJob.get(it.job_id)!.push(it)
  }
  const paymentsByJob = new Map<string, LaborPaymentRow[]>()
  for (const p of payments) {
    if (!paymentsByJob.has(p.job_id)) paymentsByJob.set(p.job_id, [])
    paymentsByJob.get(p.job_id)!.push(p)
  }

  const rows: SubLaborDueJobRow[] = []
  for (const job of jobs as LaborJobRow[]) {
    const amounts = subLaborJobBalance({ labor_rate: job.labor_rate, items: itemsByJob.get(job.id), payments: paymentsByJob.get(job.id) })
    const { balance } = amounts
    if (balance > 0) {
      rows.push({
        id: job.id,
        assignedToName: job.assigned_to_name,
        address: job.address,
        jobNumber: job.job_number,
        createdYmd: job.created_at ? calendarYmdInAppTzFromIso(job.created_at) || null : null,
        balance,
        ...(forPay ? { forPay: { sheet: job as LaborJob, amounts } } : {}),
      })
    }
  }
  return rows
}
