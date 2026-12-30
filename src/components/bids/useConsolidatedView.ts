import { useState, useMemo } from 'react'
import { initialView, readBoardView, type BoardViewSettings } from '../../lib/bids/consolidatedView'

export function useConsolidatedView(user: string | undefined) {
  const key = 'bid-consolidated:v1:' + user
  const loaded = useMemo(() => {
    try {
      return {
        key,
        view: readBoardView(localStorage.getItem(key), localStorage.getItem('bid-visibility:' + user)),
        failed: false,
      }
    } catch {
      return { key, view: initialView(), failed: true }
    }
  }, [key, user])
  const [session, setSession] = useState(loaded)
  const current = session.key === key ? session : loaded
  if (session.key !== key) setSession(loaded)
  function update(patch: Partial<BoardViewSettings>) {
    const view = { ...current.view, ...patch }
    let failed = false
    try {
      localStorage.setItem(key, JSON.stringify(view.remember ? view : { remember: false }))
    } catch {
      failed = true
    }
    setSession({ key, view, failed })
  }
  return { view: current.view, failed: current.failed, update }
}
