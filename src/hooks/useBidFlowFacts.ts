import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { fetchAllRowsChunkedIn } from '../lib/supabasePaging'
import { EMPTY_BID_FLOW_FACTS, type BidFlowFacts } from '../lib/bids/bidFlow'
import type { ReadState } from '../lib/bids/aiBoardReads'
import { recoveryFailureFromError } from '../lib/offlineRecoveryState'

/**
 * The facts the bid row itself does not carry, loaded once for a set
 * of bids in chunked `.in()` reads (never per row). Five existence reads:
 * price requests, count rows, takeoff lines, price assignments, bid rooms.
 * A production build would fold these into the board's own load or one
 * lean aggregate — this is the smallest thing that shows the strip on real
 * bids. A read that failed leaves every fact unknown and hands back its failure in `read`.
 */
export function useBidFlowFacts(bidIds: ReadonlyArray<string>, generation = 0): {
  factsByBid: Record<string, BidFlowFacts>
  loading: boolean
  read: ReadState
} {
  const idsKey = useMemo(() => [...new Set(bidIds)].sort().join(','), [bidIds])
  const [factsByBid, setFactsByBid] = useState<Record<string, BidFlowFacts>>({})
  const [loading, setLoading] = useState(false)
  const [read, setRead] = useState<ReadState>('reading')

  useEffect(() => {
    const ids = idsKey ? idsKey.split(',') : []
    if (ids.length === 0) {
      setFactsByBid({})
      return
    }
    let cancelled = false
    setLoading(true)
    void (async () => {
      const existing = async (table: string, what: string): Promise<Set<string>> => {
        const rows = await fetchAllRowsChunkedIn<{ bid_id: string }, string>(
          ids,
          (chunk, from, to) =>
            supabase.from(table as never).select('bid_id').in('bid_id', chunk).order('bid_id').range(from, to) as never,
          `load ${what}`,
        )
        return new Set(rows.map((r) => r.bid_id))
      }
      try {
        const [rfq, counts, takeoff, prices, rooms] = await Promise.all([
          existing('bid_rfqs', 'price request'),
          existing('bids_count_rows', 'count row'),
          existing('bids_takeoff_rough_part_lines', 'takeoff line'),
          existing('bid_pricing_assignments', 'price assignment'),
          existing('bid_proposal_rooms', 'bid room'),
        ])
        if (cancelled) return
        const next: Record<string, BidFlowFacts> = {}
        for (const id of ids) {
          next[id] = {
            hasRfq: rfq.has(id),
            hasCounts: counts.has(id),
            hasTakeoffLines: takeoff.has(id),
            hasPriceAssignments: prices.has(id),
            hasRoom: rooms.has(id),
          }
        }
        setFactsByBid(next)
        setRead('read')
      } catch (err) {
        if (cancelled) return
        console.warn('[bid-flow] facts load failed', err)
        const next: Record<string, BidFlowFacts> = {}
        for (const id of ids) next[id] = { ...EMPTY_BID_FLOW_FACTS }
        setFactsByBid(next)
        setRead(recoveryFailureFromError(err, 'The steps on file did not load.'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [idsKey, generation])

  return { factsByBid, loading, read: idsKey ? read : 'read' }
}
