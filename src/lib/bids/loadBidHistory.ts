import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import type { Database } from '../../types/database'
import { BID_ACTIONS, withBidAction } from './bidActionHeader'
import { BID_HISTORY_PAGE, bidHistoryRowFromRpc, type BidHistoryRow, type BidHistoryRpcRow } from './bidHistory'
import { bidRemovedRowFromRpc, type BidPutBackResult, type BidRemovedRow, type BidRemovedRpcRow, type BidRestoreResult } from './bidHistoryPutBack'
import { BID_UNDO_UNSEEN_NONE, BID_UNDO_UNSEEN_TABLES, type BidUndoUnseen } from './bidHistoryUndo'
import type { BidOnTheClockRow } from './bidOnTheClock'
import { readBidHours, type BidHoursRow } from './bidHours'
import { fetchUserDisplayNames } from '../userDisplayNames'

/**
 * One page of a bid's history (punch list #73, PR 2; paged since the row-cap fix):
 * `list_bid_history`, newest first in a total order, rows `from` to `from + BID_HISTORY_PAGE - 1`.
 * It runs under the caller's own policies: the ledger for whoever can read the bid, the delete
 * archive's removed rows for a dev. A page shorter than `BID_HISTORY_PAGE` is the last. Throws the
 * read's error so the window can say it.
 */
export async function loadBidHistory(bidId: string, from = 0, client: SupabaseClient<Database> = supabase): Promise<BidHistoryRow[]> {
  const { data, error } = await client.rpc('list_bid_history', { p_bid_id: bidId }).range(from, from + BID_HISTORY_PAGE - 1)
  if (error) throw new Error(error.message)
  return ((data ?? []) as BidHistoryRpcRow[]).map(bidHistoryRowFromRpc)
}

/**
 * Put back one value (punch list #73, PR 4): `put_back_bid_change` writes the change's old value
 * for that column under the caller's own policies; with no column (Undo, PR 6), every column the
 * change touched. Throws the function's refusal so the window can say it.
 */
export async function putBackBidChange(changeId: number, column: string | null): Promise<BidPutBackResult> {
  const { data, error } = await supabase.rpc('put_back_bid_change', { p_change_id: changeId, p_column: column ?? undefined })
  if (error) throw new Error(error.message)
  return data as unknown as BidPutBackResult
}

/**
 * The bid's own removed rows still out (punch list #73, PR 5): `list_bid_removed_rows`, which reads
 * the delete archive for whoever can edit the bid, a page at a time (PostgREST's 1,000-row cap).
 * Someone who cannot edit the bid gets none, and so does a database the function has not reached
 * yet: the window works without them. Any other failure throws.
 */
export async function loadBidRemovedRows(bidId: string, client: SupabaseClient<Database> = supabase): Promise<BidRemovedRow[]> {
  const out: BidRemovedRow[] = []
  for (let from = 0; ; from += BID_HISTORY_PAGE) {
    // Not in the generated types until the push regenerates them.
    const { data, error } = await client.rpc('list_bid_removed_rows' as never, { p_bid_id: bidId } as never).range(from, from + BID_HISTORY_PAGE - 1)
    if (error) {
      if (error.code === '42501' || error.code === 'PGRST202' || /could not find the function/i.test(error.message)) return []
      throw new Error(error.message)
    }
    const page = (data ?? []) as unknown as BidRemovedRpcRow[]
    out.push(...page.map(bidRemovedRowFromRpc))
    if (page.length < BID_HISTORY_PAGE) return out
  }
}

/**
 * Put back one removed row (punch list #73, PR 5): `restore_bid_removed_row` brings it back with
 * what was removed with it, for whoever can edit the bid. Throws the function's refusal so the
 * window can say it.
 */
export async function restoreBidRemovedRow(archiveId: string): Promise<BidRestoreResult> {
  const { data, error } = await supabase.rpc('restore_bid_removed_row' as never, { p_archive_id: archiveId } as never)
  if (error) throw new Error(error.message)
  return data as unknown as BidRestoreResult
}

/**
 * Whether the signed-in person can edit the bid (`can_edit_bid`, PR 5): the window offers Undo
 * only then. A failed read is a no.
 */
export async function loadCanEditBid(bidId: string, client: SupabaseClient<Database> = supabase): Promise<boolean> {
  const { data, error } = await client.rpc('can_edit_bid', { p_bid_id: bidId })
  return !error && data === true
}

/** Ids per request, so a long `in` list stays well inside a URL. */
const REMOVE_CHUNK = 100

/**
 * Remove rows an action added (punch list #73, PR 6, History's Undo): a delete by id under the
 * presser's own policies, tagged `put-back` so the ledger reads it as their Undo. Only for the
 * tables the delete archive keeps (`BID_UNDO_REMOVABLE_TABLES`), so each row lands there and its
 * own Put back brings it back. Resolves how many rows went; throws the first refusal.
 */
export async function removeBidAddedRows(table: string, ids: ReadonlyArray<string>, client: SupabaseClient<Database> = supabase): Promise<number> {
  // The table is one of several, named at run time.
  const untyped = client as unknown as SupabaseClient
  let removed = 0
  for (let i = 0; i < ids.length; i += REMOVE_CHUNK) {
    const { data, error } = await withBidAction(untyped.from(table).delete().in('id', ids.slice(i, i + REMOVE_CHUNK)).select('id'), BID_ACTIONS.putBack)
    if (error) throw new Error(error.message)
    removed += (data ?? []).length
  }
  return removed
}

/**
 * What hangs on each count row outside the ledger (punch list #73, PR 6): the submittal ticks (ticked
 * ones only) and items, the rows hidden from the pricing page, the old By Stage picks and the robot fixtures the window
 * landed (v2.6180), read for the count rows
 * an Undo would remove, before it is offered and again on the press. A row with none is left out.
 * Throws a failed read, so Undo stays off rather than guess.
 */
export async function loadBidUndoUnseen(countRowIds: ReadonlyArray<string>, client: SupabaseClient<Database> = supabase): Promise<Map<string, BidUndoUnseen>> {
  const out = new Map<string, BidUndoUnseen>()
  // The tables are named at run time.
  const untyped = client as unknown as SupabaseClient
  for (const { table, column, key, ticked } of BID_UNDO_UNSEEN_TABLES) {
    for (let i = 0; i < countRowIds.length; i += REMOVE_CHUNK) {
      const read = untyped.from(table).select(column).in(column, countRowIds.slice(i, i + REMOVE_CHUNK))
      const { data, error } = await (ticked ? read.eq('ticked', true) : read)
      if (error) throw new Error(error.message)
      for (const r of (data ?? []) as unknown as Array<Record<string, string | null>>) {
        const id = r[column]
        if (!id) continue
        const cur = out.get(id) ?? { ...BID_UNDO_UNSEEN_NONE }
        cur[key] += 1
        out.set(id, cur)
      }
    }
  }
  return out
}

/** The most kept days of one bid the window reads: the newest, which is every one for years at a row a person a day. */
const BID_ON_THE_CLOCK_MOST = 1000

/**
 * The kept days of one bid (punch list #469, step 5): the rows of `bid_day_entries` for this bid that a person let
 * stand at clock out, the newest day first, with each person's name. A bid taken off a list is not read. The row
 * policies decide whose rows come back: the person's own, the office's read of everyone, and whoever can read the bid
 * once `bid_day_entries_select_by_bid` is on the database. Names come from `get_user_display_names`, which answers
 * for a person who has left. Throws the read's error.
 */
export async function loadBidOnTheClock(
  bidId: string,
  client: SupabaseClient<Database> = supabase,
  loadNames: (ids: string[]) => Promise<ReadonlyArray<{ id: string; name: string }>> = fetchUserDisplayNames,
): Promise<{ rows: BidOnTheClockRow[]; names: Record<string, string>; hours: BidHoursRow[] }> {
  // The hours are read beside the kept days, and a failed read of them leaves the days as they were.
  const hoursRead = client.rpc('list_bid_hours', { p_bid_ids: [bidId] }).then(
    (res) => (res.error ? [] : readBidHours(res.data)),
    () => [] as BidHoursRow[],
  )
  const { data, error } = await client
    .from('bid_day_entries')
    .select('user_id, work_date, source, seen_seconds, tabs, changes')
    .eq('bid_id', bidId)
    .eq('state', 'kept')
    .order('work_date', { ascending: false })
    .order('user_id', { ascending: true })
    .range(0, BID_ON_THE_CLOCK_MOST - 1)
  if (error) throw new Error(error.message)
  const rows: BidOnTheClockRow[] = (data ?? []).map((r) => ({
    userId: r.user_id,
    workDate: r.work_date,
    source: r.source,
    seenSeconds: r.seen_seconds,
    tabs: r.tabs,
    changes: r.changes,
  }))
  const hours = await hoursRead
  const ids = [...new Set([...rows.map((r) => r.userId), ...hours.map((h) => h.userId ?? '')].filter(Boolean))]
  const names: Record<string, string> = {}
  if (ids.length > 0) for (const n of await loadNames(ids)) names[n.id] = n.name
  return { rows, names, hours }
}
