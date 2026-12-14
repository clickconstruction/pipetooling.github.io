import { useContext, useCallback, useEffect, useRef, useState } from 'react'
import { AstraSurfaceContext } from '../components/bids/AstraSurface'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { AstraAction, AstraBid } from '../lib/bids/astraBid'

// New RPC, until the usual database type refresh.
const db = supabase as unknown as SupabaseClient

export function useAstraBid(id: string | null) {
  const refresh = useContext(AstraSurfaceContext)?.refresh
  const [view, setView] = useState<AstraBid | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const generation = useRef({ value: 0 })
  const sending = useRef(false)

  const read = useCallback(async (action?: AstraAction, event?: string | null, answer?: string) => {
    if (!id || sending.current) return
    const version = ++generation.current.value
    if (action) {
      sending.current = true
      setBusy(true)
    }
    try {
      const { data, error } = await db.rpc('astra_bid', {
        p_bid: id, p_action: action ?? 'status', p_event: event ?? null, p_answer: answer ?? null,
      })
      if (action) void refresh?.()
      if (generation.current.value !== version) return
      if (error) throw error
      setView(data as AstraBid | null)
      setProblem(action && !data ? 'This bid is no longer available.' : '')
    } catch {
      if (generation.current.value === version) setProblem('Could not confirm the latest status. Check again before you retry.')
    } finally {
      if (generation.current.value === version && action) {
        sending.current = false
        setBusy(false)
      }
    }
  }, [id, refresh])

  useEffect(() => {
    const pending = generation.current
    void read()
    return () => { ++pending.value }
  }, [read])

  const polling = view && !['ready', 'approved', 'cancelled', 'reassigned'].includes(view.state)
  useEffect(() => {
    if (!polling) return
    const timer = window.setInterval(() => void read(), 15000)
    return () => window.clearInterval(timer)
  }, [polling, read])

  return { view, busy, problem, read }
}
