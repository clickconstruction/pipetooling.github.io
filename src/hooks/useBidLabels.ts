import { useCallback, useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { withSupabaseRetry } from '../utils/errorHandling'
import type { BidLabels, LabelMap } from '../lib/research/bidLabels'

const db = supabase as unknown as SupabaseClient
const columns = 'bid_id, category, work, revision, reviewed, seed'
export function useBidLabels(reader: string | null) {
  const [result, setResult] = useState<{ reader: string; rows: LabelMap | null }>()
  const sequence = useRef(0)
  const invalidate = useCallback(() => { sequence.current++ }, [])
  const refresh = useCallback(async () => {
    if (!reader) return
    const request = ++sequence.current
    try {
      const rows = new Map<string, BidLabels>()
      for (let start = 0; ; start += 500) {
        const page = await withSupabaseRetry<BidLabels[]>(() => db.from('bid_plumbing_labels').select(columns)
          .order('bid_id').range(start, start + 499).returns<BidLabels[]>(), 'load plumbing bid labels')
        if (request !== sequence.current) return
        for (const row of page) rows.set(row.bid_id, row)
        if (page.length < 500) break
      }
      setResult({ reader, rows })
    } catch {
      if (request === sequence.current) setResult({ reader, rows: null })
    }
  }, [reader])
  useEffect(() => {
    void refresh()
    const onFocus = () => { void refresh() }
    if (reader) window.addEventListener('focus', onFocus)
    return () => { invalidate(); window.removeEventListener('focus', onFocus) }
  }, [refresh, reader, invalidate])

  async function save(id: string, before: BidLabels | undefined, category: string, work: string) {
    if (!reader || result?.reader !== reader || !result.rows) throw Error('Reload labels')
    const values = { category: category || null, work: work || null }
    const saved = await withSupabaseRetry<BidLabels>(() => {
      const table = db.from('bid_plumbing_labels')
      const write = before ? table.update(values).eq('bid_id', id).eq('revision', before.revision)
        : table.insert({ bid_id: id, ...values })
      return write.select(columns).single<BidLabels>()
    }, 'save plumbing bid labels', { maxRetries: 0 })
    invalidate()
    setResult(previous => previous?.reader === reader && previous.rows
      ? { reader, rows: new Map(previous.rows).set(id, saved) } : previous)
  }
  return { rows: reader && result?.reader === reader ? result.rows : undefined, refresh, save }
}
