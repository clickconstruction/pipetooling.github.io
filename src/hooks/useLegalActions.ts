import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { withSupabaseRetry } from '../utils/errorHandling'
import type { ActionFeed } from '../lib/legal/legalActions'

const changed = 'legal-actions-changed'
export function notifyLegalActions() {
  window.dispatchEvent(new Event(changed))
}

/** The dashboard only asks for counts. Never reuse a previous user's or view's snapshot. */
export function useLegalActions(userId: string | undefined, summary: boolean) {
  const key = userId ? userId + String(summary) : ''
  const [snapshot, setSnapshot] = useState<{ key: string; data: ActionFeed | null; error: boolean }>()
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion(n => n + 1), [])
  useEffect(() => {
    if (!key) return
    let live = true
    let inFlight = false
    async function read() {
      if (inFlight) return
      inFlight = true
      try {
        const data = await withSupabaseRetry<ActionFeed>(
          () => (supabase as unknown as SupabaseClient).rpc('legal_action_feed', { p_summary: summary }),
          'Legal action reminders',
        )
        if (typeof data?.count !== 'number' || (!summary && !Array.isArray(data.items))) throw new Error('Action feed unavailable')
        if (live) setSnapshot({ key, data, error: false })
      } catch {
        if (live) setSnapshot({ key, data: null, error: true })
      } finally {
        inFlight = false
      }
    }
    const refresh = () => { if (!document.hidden) void read() }
    void read()
    const timer = window.setInterval(refresh, 60_000)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener(changed, reload)
    return () => {
      live = false
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener(changed, reload)
    }
  }, [key, summary, reload, version])
  const current = key && snapshot?.key === key ? snapshot : null
  return { data: current?.data ?? null, error: Boolean(current?.error), reload }
}
