import { useProjectReferences } from './useProjectReferences'
import { useBidLabels } from './useBidLabels'
import { createContext, useEffect, useMemo, useState } from 'react'
import { withSupabaseRetry } from '../utils/errorHandling'
import { supabase } from '../lib/supabase'
import type { NewsBid } from '../lib/research/bidPermitNews'
import type { PermitComparisons } from '../lib/research/bidPermitComparison'
import type { PermitAnswers } from '../lib/research/bidPermitAnswers'
import { buildHistory, readReferences, type BidHistory, type ReviewedValue } from '../lib/research/plumbingHistory'

type State = { references?:ReturnType<typeof useProjectReferences>; labels?: ReturnType<typeof useBidLabels>; history: BidHistory | null; failed: boolean; retry: () => void }
export const PlumbingHistoryContext = createContext<State | null>(null)

export function usePlumbingHistory(reader: string | null, bids: readonly NewsBid[], comparisons: PermitComparisons, standing: PermitAnswers | null) {
  const [result, setResult] = useState<{ key: string; rows: ReviewedValue[] | null }>()
  const [attempt, setAttempt] = useState(0)
  const key = reader && comparisons.size ? reader + '|' + attempt : null
  const labels = useBidLabels(key)
  const references = useProjectReferences(key)
  useEffect(() => {
    if (!key) {
      setResult(undefined)
      return
    }
    let live = true
    withSupabaseRetry<unknown>(() => supabase.functions.invoke('bid-permit-history', { body: {} }), 'read plumbing bid history')
      .then(readReferences)
      .then(rows => { if (live) setResult({ key, rows }) })
      .catch(() => { if (live) setResult({ key, rows: null }) })
    return () => { live = false }
  }, [key])
  const snapshot = useMemo<State | null>(() => {
    if (!key) return null
    const rows = result?.key === key ? result.rows : undefined
    return {
      history: rows && standing ? buildHistory(bids, comparisons, standing, rows, labels.rows ?? new Map(), references.rows ?? undefined) : null,
      failed: rows === null,
      retry: () => setAttempt(n => n + 1),
    }
  }, [bids, comparisons, key, result, standing, labels.rows,references.rows])
  return snapshot && { ...snapshot, labels, references }
}
