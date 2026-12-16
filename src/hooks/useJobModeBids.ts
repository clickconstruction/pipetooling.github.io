import { useCallback, useEffect, useState } from 'react'
import { fetchMyBidDay } from '../lib/clock/bidDayIo'
import { bidsSoFar, jobModeBidsAsked, jobModeBidsHeader, jobModeBidsNeedsOffice, type JobModeBidsHeader } from '../lib/jobMode/jobModeBids'
import { fetchOverheadOfficeJobLedgerIdFromAppSettings } from '../lib/overheadOfficeJobSettings'

/**
 * The bids of the day so far, for the Job Mode card's header (punch list #469). It reads the office job's id once,
 * and the person's own day when the clock is on the office job or on no job. The rule is `lib/jobMode/jobModeBids.ts`.
 * A read that fails leaves the header as the job's own words: the count never stands in the way of the card.
 */
export function useJobModeBids(opts: {
  /** False for anyone's card but the person's own, and while a kept day stands in for the live read. */
  enabled: boolean
  role: string | null | undefined
  sessionId: string | null
  onBid: boolean
  jobId: string | null
  /** The session's job as the card names it, 'JP000 · Office', or null on no job. */
  jobLabel: string | null
}): { header: JobModeBidsHeader | null; reread: () => void } {
  const { enabled, role, sessionId, onBid, jobId, jobLabel } = opts
  /** undefined until read; null when the company has no office job set. */
  const [officeJobId, setOfficeJobId] = useState<string | null | undefined>(undefined)
  const [count, setCount] = useState<{ sessionId: string; bids: number } | null>(null)
  const [turn, setTurn] = useState(0)

  const needsOffice = enabled && officeJobId === undefined && jobModeBidsNeedsOffice({ role, sessionId, onBid, jobId })
  useEffect(() => {
    if (!needsOffice) return
    let stale = false
    void fetchOverheadOfficeJobLedgerIdFromAppSettings()
      .then((id) => {
        if (!stale) setOfficeJobId(id ?? null)
      })
      .catch(() => {
        if (!stale) setOfficeJobId(null)
      })
    return () => {
      stale = true
    }
  }, [needsOffice])

  const asked = enabled && jobModeBidsAsked({ role, sessionId, onBid, jobId, officeJobId })
  useEffect(() => {
    if (!asked || !sessionId) return
    let stale = false
    void fetchMyBidDay()
      .then((day) => {
        if (!stale) setCount(day ? { sessionId, bids: bidsSoFar(day) } : null)
      })
      .catch(() => {
        /* no count: the header keeps the job's own words */
      })
    return () => {
      stale = true
    }
  }, [asked, sessionId, turn])

  const reread = useCallback(() => setTurn((n) => n + 1), [])
  const bids = count && count.sessionId === sessionId ? count.bids : null
  return { header: jobModeBidsHeader({ asked, bids, jobLabel }), reread }
}
