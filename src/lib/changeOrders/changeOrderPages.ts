import { withSupabaseRetry, type SupabaseClientResult } from '../../utils/errorHandling'
import { SUPABASE_PAGE_SIZE } from '../supabasePaging'

type PageQuery<T> = {
  range(from: number, to: number): PromiseLike<SupabaseClientResult<T[]> & { count: number | null }>
}

/**
 * Read a whole change-order list or its lines. The caller requests an exact count and orders by a
 * unique key (id last). A short page can mean a lower server cap, so advance by the rows received.
 * Refuse a changed total, repeated row or stalled read instead of publishing a partial bill or sum.
 */
export async function readChangeOrderPages<T extends { id: string }>(build: () => PageQuery<T>, label: string): Promise<T[]> {
  const rows: T[] = []
  const seen = new Set<string>()
  let total: number | null = null
  do {
    const from = rows.length
    const { page, count } = await withSupabaseRetry(async () => {
      const { data, count, error, status } = await build().range(from, from + SUPABASE_PAGE_SIZE - 1)
      return { data: { page: data, count }, error, status }
    }, label)
    if (!page || count == null || !Number.isSafeInteger(count) || (total !== null && count !== total)) {
      throw new Error('The change order count could not be confirmed. Try again.')
    }
    if (from + page.length > count || (!page.length && from < count)) {
      throw new Error('The change order list could not be read in full. Try again.')
    }
    total = count
    for (const row of page) {
      if (!row.id || seen.has(row.id)) throw new Error('The change order list changed while loading. Try again.')
      seen.add(row.id)
      rows.push(row)
    }
  } while (rows.length < total)
  return rows
}
