import { useRef, type MouseEvent } from 'react'
import { bidPress, newBidVisit, type BidClickScope } from '../lib/bids/bidClicks'
import { isImpersonationSessionActive } from '../lib/impersonationSession'
import { withSupabaseRetry } from '../utils/errorHandling'
import { supabase } from '../lib/supabase'

/** React capture includes Bids portals and sees the old tab before a shortcut changes it. */
export function useBidClicks(userId: string | undefined, role: string | null, scope: BidClickScope) {
  const visit = useRef<{ user: string; next: ReturnType<typeof newBidVisit> } | null>(null)
  return (event: MouseEvent) => {
    if (!userId || !role || !event.isTrusted) return
    try {
      if (isImpersonationSessionActive()) return
      const press = bidPress(event.target, scope)
      if (!press) return
      if (visit.current?.user !== userId) {
        visit.current = { user: userId, next: newBidVisit(crypto.randomUUID()) }
      }
      const row = { user_id: userId, role, ...visit.current.next(press, Date.now()) }
      // One attempt only, outside the path of the action. No outbox, retry or toast.
      void withSupabaseRetry(() => supabase.from('ui_nav_clicks').insert(row),
        'record bid press', { maxRetries: 0, logRetries: false }).catch(() => {})
    } catch {
      // Measurement must never interrupt the click, including in restricted browsers.
    }
  }
}
