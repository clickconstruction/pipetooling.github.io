import { useCallback, useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { CountChoice, CountSlot } from '../lib/bids/astraCounts'
import { formatErrorMessage, withSupabaseRetry } from '../utils/errorHandling'

const db = supabase as unknown as SupabaseClient

type Review = { outcome: 'ready'; lines: CountSlot[] } | { outcome: 'version' }

export function useAstraCounts(bid: string, event: string, version: string | null, reload: () => void) {
  const [snapshot, setSnapshot] = useState<Review | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const generation = useRef(0)
  const saving = useRef(false)
  const refresh = useRef(reload)
  useEffect(() => { refresh.current = reload }, [reload])
  const run = useCallback(async (choice?: CountChoice, index?: number, stamp?: string) => {
    if (saving.current) return
    const ticket = ++generation.current
    const params = { p_bid: bid, p_event: event, p_version: version }
    if (choice) {
      saving.current = true
      setBusy(true)
      setProblem('')
    }
    try {
      if (choice) {
        // Only reads retry. Never repeat an uncertain decision.
        const { data, error } = await db.rpc('astra_counts', {
          ...params, p_action: choice, p_line: index, p_stamp: stamp,
        })
        if (error) throw error
        if (ticket !== generation.current) return
        if (data?.outcome !== 'saved') {
          setProblem(data?.outcome === 'attached'
            ? 'This row has linked work. Check it manually before removing it.'
            : 'The worksheet or draft changed. Check the latest values before deciding.')
        }
        if (choice === 'apply' || choice === 'undo' || data?.outcome !== 'saved') refresh.current()
      }
      const next = await withSupabaseRetry<Review | null>(
        () => db.rpc('astra_counts', params), 'compare Astra with Counts')
      if (ticket !== generation.current) return
      setSnapshot(next)
      if (!next) setProblem('This review is unavailable. Check the latest plans and request status.')
      else if (!choice) setProblem('')
    } catch (error) {
      if (ticket !== generation.current) return
      setSnapshot(null)
      if (choice) refresh.current()
      setProblem(choice ? 'Could not confirm your choice. Refresh to check before trying again.'
        : formatErrorMessage(error, 'Could not load the comparison.'))
    } finally {
      if (choice) {
        saving.current = false
        setBusy(false)
      }
    }
  }, [bid, event, version])
  useEffect(() => () => { ++generation.current }, [])
  return { snapshot, busy, problem, run }
}
