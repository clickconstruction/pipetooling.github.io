import { supabase } from '../supabase'
import { readChangeOrderPages } from '../changeOrders/changeOrderPages'
import type { ContractChangeOrderRow } from '../changeOrders/contractChangeOrders'

const COLUMNS =
  'id, estimate_number, title, status, total_cents, created_at, created_by, sent_at, acceptor_consented_at, acceptor_printed_name, customer_email, job_ledger_id, change_order_fields, customer_attachment_url, line_items_snapshot'

type ReadRow = Omit<ContractChangeOrderRow, 'created_by_name'> & { created_by: string | null }

/**
 * Every change order written on a bid, whole: the list on Bids → Change Order draws them (punch list #491), the
 * contract summary adds the signed ones up, and their count gives the next one its number.
 * The writers' names are a second read that may come back empty: a row then says when it was written and not by whom.
 */
export async function loadBidChangeOrders(bidId: string): Promise<ContractChangeOrderRow[]> {
  const rows = (await readChangeOrderPages(
    () => supabase.from('estimates').select(COLUMNS, { count: 'exact' }).eq('bid_id', bidId).eq('doc_kind', 'change_order').order('created_at').order('id'),
    'load the change orders on this bid',
  )) as unknown as ReadRow[]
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
