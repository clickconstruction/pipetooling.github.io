import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import type { JobChangeOrderReadRow, JobChangeOrdersJob } from './jobChangeOrders'

const COLUMNS =
  'id, estimate_number, title, status, total_cents, created_at, created_by, sent_at, acceptor_consented_at, acceptor_printed_name, customer_email, job_ledger_id, bid_id, field_write_up, change_order_fields, customer_attachment_url, line_items_snapshot'

type ReadRow = Omit<JobChangeOrderReadRow, 'created_by_name'> & { created_by: string | null }

/**
 * Every change order that could be a job's (punch list #491, PR 4). Until the typed job column lands a row
 * names its job three ways, so this is three reads: the rows on the job (`job_ledger_id`), the rows on the
 * bid the job came from, and the rows the field wizard wrote for the job (its marker in `field_write_up`).
 * The bid's rows come back whole, so each change order keeps its number on the contract. The kernel
 * `jobChangeOrders` drops the repeats and the rows that are another job's.
 * The writers' names are one more read that may come back empty: a row then says when it was written and not by whom.
 */
export async function loadJobChangeOrders(job: JobChangeOrdersJob): Promise<JobChangeOrderReadRow[]> {
  const read = (label: string, filter: (q: ReturnType<typeof base>) => ReturnType<typeof base>) =>
    withSupabaseRetry(() => filter(base()), label).then((rows) => (rows ?? []) as unknown as ReadRow[])
  const [onJob, onBid, written] = await Promise.all([
    read('load the change orders on this job', (q) => q.eq('job_ledger_id', job.id)),
    job.bidId ? read("load the change orders on this job's bid", (q) => q.eq('bid_id', job.bidId as string)) : Promise.resolve([] as ReadRow[]),
    read('load the change orders written for this job', (q) => q.eq('field_write_up->job->>id', job.id)),
  ])
  const byId = new Map<string, ReadRow>()
  for (const row of [...onJob, ...onBid, ...written]) if (!byId.has(row.id)) byId.set(row.id, row)
  const rows = [...byId.values()]

  const writerIds = [...new Set(rows.map((r) => r.created_by).filter((id): id is string => Boolean(id)))]
  const names = new Map<string, string>()
  if (writerIds.length > 0) {
    // A name is a nicety: a refused or failed read leaves the list whole.
    const { data } = await supabase.from('users').select('id, name').in('id', writerIds)
    for (const u of (data ?? []) as Array<{ id: string; name: string | null }>) {
      if (u.name) names.set(u.id, u.name)
    }
  }
  return rows.map(({ created_by, ...row }) => ({ ...row, created_by_name: created_by ? (names.get(created_by) ?? null) : null }))
}

function base() {
  return supabase.from('estimates').select(COLUMNS).eq('doc_kind', 'change_order').order('created_at', { ascending: true })
}
