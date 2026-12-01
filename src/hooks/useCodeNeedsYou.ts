/**
 * The Needs you line for a signing code the viewer showed and walked off from (punch list #458, step 7b). Reads once
 * when it is turned on, and answers the line's words or null: nothing to say, still reading, or a read that failed.
 * A failure is quiet, since the line is news and nothing waits on it.
 */
import { useEffect, useState } from 'react'
import { codeNeedsYouItem, codeNeedsYouLines } from '../lib/contracts/codeNeedsYou'
import { readCodeNeedsYou } from '../lib/contracts/codeNeedsYouIo'

export type CodeNeedsYou = { title: string; detail: string; figure: string }

export function useCodeNeedsYou(enabled: boolean, userId: string | null | undefined, read: typeof readCodeNeedsYou = readCodeNeedsYou): CodeNeedsYou | null {
  const [line, setLine] = useState<CodeNeedsYou | null>(null)
  useEffect(() => {
    if (!enabled || !userId) {
      setLine(null)
      return
    }
    let cancelled = false
    const nowMs = Date.now()
    read(userId, nowMs).then(
      ({ codes, papers }) => {
        if (!cancelled) setLine(codeNeedsYouItem(codeNeedsYouLines(codes, papers, nowMs)))
      },
      (e) => {
        console.warn('signing code needs-you read skipped', e)
        if (!cancelled) setLine(null)
      },
    )
    return () => {
      cancelled = true
    }
  }, [enabled, userId, read])
  return line
}
