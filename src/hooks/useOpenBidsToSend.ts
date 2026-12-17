/**
 * Bids → Estimators: every bid still to send, across the trades, and the press that gives one an estimator. The rules
 * are in `src/lib/bids/estimatorDue.ts`.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { openBidsToSend, type OpenBid } from '../lib/bids/estimatorDue'
import { fetchAllRows, fetchAllRowsChunkedIn } from '../lib/supabasePaging'
import { formatErrorMessage, withSupabaseRetry } from '../utils/errorHandling'

async function readOpenBids(): Promise<OpenBid[]> {
  const [rows, twins] = await Promise.all([
    fetchAllRows<Omit<OpenBid, 'hasCounts'>>(
      (from, to) =>
        supabase
          .from('bids')
          .select('id, bid_number, service_type_id, project_name, bid_due_date, bid_value, outcome, bid_date_sent, estimator_id, created_by')
          .is('bid_date_sent', null)
          .is('working_board_archived_at', null)
          .is('adopted_into_bid_id', null)
          .order('id')
          .range(from, to),
      'estimators tab: load the bids to send',
    ),
    // Retired robots too: their bids still belong to the Robot Board.
    withSupabaseRetry(async () => supabase.from('users').select('id').eq('is_digital_twin', true), 'estimators tab: load robot logins'),
  ])
  const open = openBidsToSend(rows.map((b) => ({ ...b, hasCounts: null })), new Set((twins ?? []).map((t) => t.id)))
  const counted = new Set(
    (
      await fetchAllRowsChunkedIn<{ bid_id: string }, string>(
        open.map((b) => b.id),
        (chunk, from, to) => supabase.from('bids_count_rows').select('bid_id').in('bid_id', chunk).order('bid_id').order('id').range(from, to),
        'estimators tab: load which bids are counted',
      )
    ).map((r) => r.bid_id),
  )
  // A role that may not read counts gets no row and no error, so none at all says nothing about any bid.
  return open.map((b) => ({ ...b, hasCounts: counted.size === 0 ? null : counted.has(b.id) }))
}

export function useOpenBidsToSend(active: boolean) {
  const [bids, setBids] = useState<OpenBid[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reads, setReads] = useState(0)
  const latest = useRef(0)

  useEffect(() => {
    if (!active) return
    const mine = ++latest.current
    readOpenBids().then(
      (rows) => {
        if (latest.current !== mine) return
        setBids(rows)
        setError(null)
      },
      (e: unknown) => {
        if (latest.current === mine) setError(formatErrorMessage(e, 'the bids could not be read'))
      },
    )
    return () => {
      latest.current += 1
    }
  }, [active, reads])

  const reload = useCallback(() => setReads((n) => n + 1), [])

  /** Gives a bid an estimator. It writes only over the estimator the page shows, so a pick made elsewhere stands. */
  const assign = useCallback(
    async (bid: OpenBid, estimatorId: string) => {
      const write = supabase.from('bids').update({ estimator_id: estimatorId }).eq('id', bid.id)
      const { data, error: failed } = await (bid.estimator_id ? write.eq('estimator_id', bid.estimator_id) : write.is('estimator_id', null)).select('id')
      if (failed) throw failed
      if (!data || data.length === 0) {
        reload()
        throw new Error('This bid was not changed. Someone else may have just given it an estimator.')
      }
      setBids((prev) => prev?.map((b) => (b.id === bid.id ? { ...b, estimator_id: estimatorId } : b)) ?? null)
    },
    [reload],
  )

  return { bids, error, reload, assign }
}
