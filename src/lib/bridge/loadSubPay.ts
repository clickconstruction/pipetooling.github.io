import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../../types/database'
import type { SubLaborDueJobRow } from '../subLaborDueRows'
import type { SubLaborSheetAssignee } from '../subLaborOutstanding'
import { buildSheetStandingContext, type StandingJob } from '../subWorkOrders/sheetStanding'
import { subPayment, type SubPay } from './subPay'

/** Read the facts Jobs uses for the open sheets only. An incomplete read must never
 * turn a missing hold, person or bill into a payment. The caller keeps AP on failure. */
export async function loadSubPay(db: SupabaseClient<Database>, rows: SubLaborDueJobRow[], todayYmd: string): Promise<SubPay> {
  if (!rows.length) return {}
  const open = rows.map((row) => {
    if (!row.forPay) throw new Error('Missing pay details')
    return row.forPay
  })
  const ids = open.map(({ sheet }) => sheet.id)
  const linked = [...new Set(open.flatMap(({ sheet }) => sheet.job_ledger_id ? [sheet.job_ledger_id] : []))]
  const loose = [...new Set(open.flatMap(({ sheet }) => !sheet.job_ledger_id && sheet.job_number?.trim() ? [sheet.job_number.trim()] : []))]
  const jobCols = 'id, hcp_number, job_name, job_address, invoices:jobs_ledger_invoices!jobs_ledger_invoices_job_id_fkey(status)'
  const [setting, people, users, assignments, commitments, byId, byNumber] = await Promise.all([
    db.from('app_settings').select('value_text').eq('key', 'sub_pay_run_day').maybeSingle(),
    db.from('people').select('id, name, kind, account_user_id').order('id').limit(1000),
    db.from('users').select('id, role').order('id').limit(1000),
    db.from('people_labor_job_assignees').select('labor_job_id, person_id').in('labor_job_id', ids),
    db.from('step_commitments')
      .select('id, status, amount, display_name, job_id, labor_job_id, step_id, record_id, offered_at, offer_expires_at, signed_at, accepted_at, declined_at, decline_reason, created_at, picked_end, proposed_end')
      .neq('status', 'cancelled').order('created_at', { ascending: false }).limit(1000),
    linked.length ? db.from('jobs_ledger').select(jobCols).in('id', linked) : null,
    loose.length ? db.from('jobs_ledger').select(jobCols).in('hcp_number', loose) : null,
  ])
  for (const result of [setting, people, users, assignments, commitments, byId, byNumber]) {
    if (result?.error) throw result.error
  }
  if (!people.data?.length || !users.data?.length) throw new Error('Cannot read the roster')
  const roles = new Map(users.data.map((u) => [u.id, u.role]))
  const roster = people.data.map((p) => ({
    id: p.id, name: p.name, kind: p.kind, accountRole: p.account_user_id ? roles.get(p.account_user_id) ?? null : null,
  }))
  const names = new Map(roster.map((p) => [p.id, p.name]))
  const assigneesByJobId = new Map<string, SubLaborSheetAssignee[]>()
  for (const a of assignments.data ?? []) {
    const list = assigneesByJobId.get(a.labor_job_id) ?? []
    list.push({ personId: a.person_id, personName: names.get(a.person_id) ?? null })
    assigneesByJobId.set(a.labor_job_id, list)
  }
  const jobs: StandingJob[] = [...(byId?.data ?? []), ...(byNumber?.data ?? [])].map((j) => ({
    ...j, hcp_number: j.hcp_number ?? '', job_address: j.job_address ?? '', job_name: j.job_name ?? '',
  }))
  const context = buildSheetStandingContext({ roster, jobs, orders: commitments.data ?? [], assigneesByJobId, todayYmd })
  const payments: SubPay = {}
  for (const { sheet, amounts } of open) {
    payments['sublabor:' + sheet.id] = subPayment(sheet, amounts, context, setting.data?.value_text ?? null)
  }
  return payments
}
