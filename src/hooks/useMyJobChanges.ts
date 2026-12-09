import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { ChangeReceipt } from '../lib/jobChanges/changeReceipts'
import { withChangeSeen } from '../lib/jobChanges/changeReceiptLines'
import { markChangeSeen, readMyChangeReceipts, readMyUnseenChangeReceipts } from '../lib/jobChanges/changeReceiptsIo'
import { formatErrorMessage } from '../utils/errorHandling'

/**
 * A person's own changes on a job (punch list #494, PR 3): the receipts the sender kept for them, and the press that
 * says **I saw it**. With a job it reads that job's receipts, seen or not, for the job's window. With `'every job'`
 * it reads the unseen ones on every job, which is what the Job Mode card counts. A failed read is no change, and the
 * screen draws no line: the job's window and the card stay as they are.
 */
export interface MyJobChanges {
  receipts: ChangeReceipt[]
  /** True once the read answered. */
  loaded: boolean
  /** The receipt whose **I saw it** is being kept; null when none is. */
  savingId: string | null
  /** **I saw it** on one receipt. Answers the reason it failed, or null when it is kept. */
  sawIt: (receiptId: string) => Promise<string | null>
  /** Reads again. */
  reload: () => void
}

const NONE: ChangeReceipt[] = []

/** Said on the window when a change is seen, so the Job Mode card's count follows a press made in the job's window. */
const CHANGE_SEEN_EVENT = 'pipetooling:job-change-seen'

export function useMyJobChanges(userId: string | null | undefined, scope: string | 'every job' | null | undefined, enabled = true): MyJobChanges {
  const [read, setRead] = useState<{ key: string; receipts: ChangeReceipt[] } | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [rev, setRev] = useState(0)
  const key = enabled && userId && scope ? `${userId}:${scope}` : null

  useEffect(() => {
    if (!key || !userId || !scope) return
    let live = true
    const load = scope === 'every job' ? readMyUnseenChangeReceipts(supabase, userId) : readMyChangeReceipts(supabase, userId, scope)
    load.then(
      (receipts) => live && setRead({ key, receipts }),
      () => live && setRead({ key, receipts: [] }),
    )
    return () => {
      live = false
    }
  }, [key, userId, scope, rev])

  useEffect(() => {
    if (!key || typeof window === 'undefined') return
    const again = () => setRev((n) => n + 1)
    window.addEventListener(CHANGE_SEEN_EVENT, again)
    return () => window.removeEventListener(CHANGE_SEEN_EVENT, again)
  }, [key])

  const sawIt = useCallback(
    async (receiptId: string): Promise<string | null> => {
      setSavingId(receiptId)
      try {
        const seenAt = await markChangeSeen(supabase, receiptId)
        setRead((prev) => (prev ? { ...prev, receipts: withChangeSeen(prev.receipts, receiptId, seenAt) } : prev))
        if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHANGE_SEEN_EVENT))
        return null
      } catch (e) {
        return formatErrorMessage(e, 'That did not save. Try again.')
      } finally {
        setSavingId(null)
      }
    },
    [],
  )

  const reload = useCallback(() => setRev((n) => n + 1), [])
  const mine = key && read && read.key === key ? read : null
  return { receipts: mine?.receipts ?? NONE, loaded: mine != null, savingId, sawIt, reload }
}
