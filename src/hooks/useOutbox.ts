import { useEffect, useState } from 'react'
import { outbox, type OutboxStateStore } from '../lib/offline/outboxState'
import type { OutboxPress } from '../lib/offline/outbox'
import { newestPressOfKind, pendingClockIn } from '../lib/offline/pendingSession'

/**
 * The outbox as a screen reads it (punch list #163 PR 2): the presses, re-read on every change.
 * The bar, the list, the clock and the Job Mode card read it; the replay hook writes it.
 */
export function useOutbox(store: OutboxStateStore = outbox): readonly OutboxPress[] {
  const [presses, setPresses] = useState<readonly OutboxPress[]>(() => store.presses())
  useEffect(() => {
    const refresh = () => setPresses(store.presses())
    refresh()
    return store.subscribe(refresh)
  }, [store])
  return presses
}

/** The newest press of a kind, and the clock-in still waiting. Both live in `src/lib/offline/pendingSession.ts`, beside the session a waiting clock-in draws (punch list #434). */
export { newestPressOfKind, pendingClockIn }
