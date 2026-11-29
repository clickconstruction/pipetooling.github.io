import { useEffect, useState } from 'react'
import { gcPicksUnread, type GcPicksUnread } from '../lib/needsYou/gcPicksUnread'
import { gcPicksUnreadIo, type GcPicksUnreadIo } from '../lib/needsYou/gcPicksUnreadIo'

/**
 * The picks GCs sent that nobody has read (punch list #404, step 10), for a dev's Needs you line. Null while it
 * reads and on a refused read, so the card stays quiet.
 *
 * It reads again when the window comes back into focus. The picks are marked read on the builder's own page, so the
 * card reads anew when the person comes back to it.
 */
export function useGcPicksUnread(enabled: boolean, io: GcPicksUnreadIo = gcPicksUnreadIo): { unread: GcPicksUnread | null } {
  const [unread, setUnread] = useState<GcPicksUnread | null>(null)
  useEffect(() => {
    if (!enabled) {
      setUnread(null)
      return
    }
    let cancelled = false
    const read = async () => {
      try {
        const { picks, sends, customers } = await io.fetchSources()
        if (!cancelled) setUnread(gcPicksUnread(picks, sends, customers))
      } catch {
        if (!cancelled) setUnread(null)
      }
    }
    const again = () => void read()
    window.addEventListener('focus', again)
    void read()
    return () => {
      cancelled = true
      window.removeEventListener('focus', again)
    }
  }, [enabled, io])
  return { unread }
}
