import { supabase } from '../supabase'
import { readChangeOrderPages } from './changeOrderPages'
import type { JobChangeOrderReadRow, JobChangeOrdersJob } from './jobChangeOrders'

const COLUMNS =
  'id, estimate_number, title, status, total_cents, created_at, created_by, sent_at, acceptor_consented_at, acceptor_printed_name, customer_email, job_ledger_id, contract_job_id, bid_id, change_order_fields, customer_attachment_url, line_items_snapshot'

type ReadRow = Omit<JobChangeOrderReadRow, 'created_by_name'> & { created_by: string | null }

/**
 * Every change order that could be a job's (punch list #491, and #511 for the typed column). A change order
 * names its job in `estimates.contract_job_id`, so the job's own rows are one read. The rows on the bid the job
 * came from are a second: they come back whole, so each change order keeps its number on the contract, and a
 * row the column does not name still shows. The kernel `jobChangeOrders` drops the repeats and the rows that
 * are another job's.
 * The writers' names are one more read that may come back empty: a row then says when it was written and not by whom.
 */
export async function loadJobChangeOrders(job: JobChangeOrdersJob): Promise<JobChangeOrderReadRow[]> {
  const read = (label: string, filter: (q: ReturnType<typeof base>) => ReturnType<typeof base>) =>
    readChangeOrderPages(() => filter(base()), label).then((rows) => rows as unknown as ReadRow[])
  const [forJob, onBid] = await Promise.all([
    read('load the change orders on this job', (q) => q.eq('contract_job_id', job.id)),
    job.bidId ? read("load the change orders on this job's bid", (q) => q.eq('bid_id', job.bidId as string)) : Promise.resolve([] as ReadRow[]),
  ])
  const byId = new Map<string, ReadRow>()
  for (const row of [...forJob, ...onBid]) if (!byId.has(row.id)) byId.set(row.id, row)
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
  return supabase.from('estimates').select(COLUMNS, { count: 'exact' }).eq('doc_kind', 'change_order').order('created_at').order('id')
}
