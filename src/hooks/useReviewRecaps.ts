import { useCallback, useEffect, useState } from 'react'
import type { BidWithBuilder } from '../types/bidWithBuilder'
import { supabase } from '../lib/supabase'
import { withSupabaseRetry } from '../utils/errorHandling'
import { canPreview, recapOf, type RecapRow, type ReviewRecap } from '../lib/bids/reviewRecap'
import type { PickerReview } from '../lib/bids/reviewPicker'
import type { AstraRow } from '../lib/bids/astraFleet'

type Read = { key: string; recaps: Map<string, ReviewRecap>; failed: boolean }
export function useReviewRecaps(
  bids: BidWithBuilder[],
  review: PickerReview,
  rowFor?: (id: string) => AstraRow | undefined,
) {
  const eligible = bids.flatMap((b) => {
    const row = rowFor?.(b.id)
    return row && canPreview(b, row, review)
      ? [
          [
            b.id,
            row.state,
            row.step,
            row.updated,
            b.bid_due_date,
            b.design_drawing_plan_date,
            b.distance_from_office,
          ],
        ]
      : []
  })
  // A changed account, eligibility, bid or run invalidates every prior response
  // synchronously. Only ids go to the server. Search and filters stay local.
  const key = eligible.length ? JSON.stringify([review.userId, eligible]) : ''
  const ids = eligible.map(([id]) => id).join(',')
  const [result, setResult] = useState<Read>()
  const [version, bump] = useState(0)
  const refresh = useCallback(() => bump((v) => v + 1), [])
  useEffect(() => {
    if (!key) {
      setResult(undefined)
      return
    }
    let cancelled = false
    let reading = false
    const read = async () => {
      if (reading || cancelled || document.visibilityState === 'hidden') return
      reading = true
      const recaps = new Map<string, ReviewRecap>()
      let failed = false
      const all = ids.split(',')
      for (let i = 0; i < all.length; i += 12) {
        const batch = all.slice(i, i + 12)
        const first = batch[0]
        if (!first || cancelled) return
        try {
          const reply = await withSupabaseRetry(
            () =>
              supabase.rpc('astra_bid', {
                p_bid: first,
                p_action: 'review_recap',
                p_answer: JSON.stringify(batch.slice(1)),
              }),
            'read your Robot Review changes',
            { maxRetries: 0 },
          )
          if (!Array.isArray(reply)) throw new Error('Review history unavailable')
          for (const row of reply as unknown as RecapRow[]) {
            if (batch.includes(row.id) && (row.seen === null || typeof row.seen === 'string'))
              recaps.set(row.id, recapOf(row))
          }
        } catch {
          failed = true
        }
      }
      if (!cancelled) setResult({ key, recaps, failed })
      reading = false
    }
    void read()
    const timer = window.setInterval(read, 60000)
    document.addEventListener('visibilitychange', read)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', read)
    }
  }, [ids, key, version])
  const current = key && key === result?.key ? result : undefined
  return { recaps: current?.recaps, failed: current?.failed, pending: !!key && !current, refresh }
}
