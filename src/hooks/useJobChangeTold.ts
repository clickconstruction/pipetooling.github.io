import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { JobChangeKind } from '../lib/jobChanges/changePushWords'
import { toldLinesByChange, type ToldLine, type ToldPerson } from '../lib/jobChanges/changeReceiptLines'
import type { ChangeReceipt } from '../lib/jobChanges/changeReceipts'
import { readJobChangeReceipts, readToldPeople } from '../lib/jobChanges/changeReceiptsIo'

/**
 * The office's line for the changes on one job (punch list #494, PR 3): every receipt the sender kept on the job, with
 * the name and the number of each person on them. It answers the line of one change by its kind and its id, or null
 * for a change nobody was told of. `again` is any value that changes when the screen reads its changes again, so the
 * line follows that read. A failed read is no line: the screen stays as it is.
 */
export interface JobChangeTold {
  /** The office's line for one change; null with no receipt of it. */
  toldFor: (changeKind: JobChangeKind, changeId: string | null | undefined) => ToldLine | null
  /** True once the read answered. */
  loaded: boolean
}

interface Read {
  key: string
  receipts: ChangeReceipt[]
  people: Map<string, ToldPerson>
  /** The instant of the read, which the line's day is counted from. */
  at: string
}

const NO_PEOPLE = new Map<string, ToldPerson>()

export function useJobChangeTold(jobId: string | null | undefined, enabled: boolean, again?: unknown): JobChangeTold {
  const [read, setRead] = useState<Read | null>(null)
  const key = enabled && jobId ? jobId : null

  useEffect(() => {
    if (!key) return
    let live = true
    void (async () => {
      const at = new Date().toISOString()
      try {
        const receipts = await readJobChangeReceipts(supabase, key)
        // The names are a second read. Without them the line still counts, and names each person *Someone*.
        const people = receipts.length > 0 ? await readToldPeople(supabase, receipts.map((r) => r.userId)).catch(() => NO_PEOPLE) : NO_PEOPLE
        if (live) setRead({ key, receipts, people, at })
      } catch {
        if (live) setRead({ key, receipts: [], people: NO_PEOPLE, at })
      }
    })()
    return () => {
      live = false
    }
  }, [key, again])

  const mine = key && read && read.key === key ? read : null
  return useMemo(() => {
    const lines = new Map<JobChangeKind, Map<string, ToldLine>>()
    const toldFor = (changeKind: JobChangeKind, changeId: string | null | undefined): ToldLine | null => {
      if (!mine || !changeId) return null
      let ofKind = lines.get(changeKind)
      if (!ofKind) {
        ofKind = toldLinesByChange(mine.receipts, changeKind, mine.people, mine.at)
        lines.set(changeKind, ofKind)
      }
      return ofKind.get(changeId) ?? null
    }
    return { toldFor, loaded: mine != null }
  }, [mine])
}
