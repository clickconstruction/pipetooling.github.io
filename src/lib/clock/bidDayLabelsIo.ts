/**
 * The bids of a day as labels (punch list #469): the reads behind People → Hours. One read of the kept rows for the
 * people and the days on screen, never one a session, then the names of the bids those rows hold. The kernel is
 * `bidDayLabels.ts`. Row policies decide who gets rows back: the person, a dev, payroll access and the office. A
 * lead reads none, so a lead sees the hours and no labels.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'

/** A kept row as the table holds it. */
export type BidDayKeptDbRow = {
  user_id: string
  work_date: string
  bid_id: string
  state: string
  source: string
  seen_seconds: number | null
  tabs: string[] | null
  changes: number | null
  /** Pairs of [start of a five-minute stretch in seconds since 1970, seconds seen]. Null on a row kept before the column. */
  seen: unknown
}

export type BidDayBidNameRow = { id: string; bid_number: string | null; project_name: string | null; service_type_id: string | null }

const PAGE = 1000
const IDS_A_READ = 100

function chunks<T>(list: readonly T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}

/**
 * The kept rows of these people between two company days, both ends in. A bid taken off the list is not read: the
 * labels are the list the person let stand.
 */
export async function fetchKeptBidDays(userIds: readonly string[], fromYmd: string, toYmd: string): Promise<BidDayKeptDbRow[]> {
  const ids = [...new Set(userIds.filter(Boolean))]
  if (ids.length === 0 || !fromYmd || !toYmd) return []
  const out: BidDayKeptDbRow[] = []
  for (const part of chunks(ids, IDS_A_READ)) {
    for (let from = 0; ; from += PAGE) {
      const data = await withSupabaseRetry(
        async () =>
          supabase
            .from('bid_day_entries')
            .select('user_id, work_date, bid_id, state, source, seen_seconds, tabs, changes, seen')
            .in('user_id', part)
            .eq('state', 'kept')
            .gte('work_date', fromYmd)
            .lte('work_date', toYmd)
            .order('work_date', { ascending: true })
            .order('user_id', { ascending: true })
            .order('bid_id', { ascending: true })
            .range(from, from + PAGE - 1),
        'read the bids of the days on screen',
      )
      // Through `unknown` until the generated types name `seen` (the column of 20261202123544; the types PR of finding
      // 791 carries it). The cast comes out then.
      const rows = (data ?? []) as unknown as BidDayKeptDbRow[]
      out.push(...rows)
      if (rows.length < PAGE) break
    }
  }
  return out
}

/** The number and the name of each bid, for the labels. A bid the reader cannot open is left out, and its label says so. */
export async function fetchBidLabelNames(bidIds: readonly string[]): Promise<BidDayBidNameRow[]> {
  const ids = [...new Set(bidIds.filter(Boolean))]
  if (ids.length === 0) return []
  const out: BidDayBidNameRow[] = []
  for (const part of chunks(ids, IDS_A_READ)) {
    const data = await withSupabaseRetry(
      async () => supabase.from('bids').select('id, bid_number, project_name, service_type_id').in('id', part),
      'read the names of the bids of the day',
    )
    out.push(...((data ?? []) as BidDayBidNameRow[]))
  }
  return out
}
