import { useEffect, useState } from 'react'
import { readJobUpdatesLook } from '../lib/phoneLayout/jobUpdatesNewest'
import { jobThreadsTabCount, myJobThreads, readJobThreadsQuiet } from '../lib/messages/jobThreads'
import { defaultJobThreadsIo, type JobThreadsIo } from '../lib/messages/jobThreadsIo'
import { todayYmdInAppTz } from '../utils/dateUtils'

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

const deviceStorage = (): StorageLike | null => {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

/**
 * The count Messages' **Job threads** tab wears while another tab is open (punch list #498, PR 3): the jobs of My
 * jobs with something new, read once a load. Null until the read lands, and when it fails: the tab then wears no
 * count, and says its failure only once it is opened. The open tab tells its own count through `set`.
 */
export function useJobThreadsCount(ask: { enabled: boolean; userId: string | null | undefined; userName?: string | null; io?: JobThreadsIo; storage?: StorageLike | null; todayYmd?: string }): [number | null, (count: number) => void] {
  const { enabled, userId, userName = null, io = defaultJobThreadsIo, storage, todayYmd } = ask
  const [count, setCount] = useState<number | null>(null)

  useEffect(() => {
    if (!enabled || !userId) return
    let live = true
    const store = storage === undefined ? deviceStorage() : storage
    const today = todayYmd ?? todayYmdInAppTz()
    io.loadMine({ userId, todayYmd: today })
      .then((read) => {
        if (!live) return
        const looks: Record<string, string | null> = {}
        for (const id of new Set([...read.blockJobIds, ...read.notes.map((n) => n.jobId)])) looks[id] = readJobUpdatesLook(store, userId, id)
        const rows = myJobThreads({ notes: read.notes, blockJobIds: read.blockJobIds, labels: read.labels, viewer: { userId, name: userName }, looks, quiet: readJobThreadsQuiet(store, userId), todayYmd: today })
        setCount(jobThreadsTabCount(rows))
      })
      .catch(() => {
        // The tab wears no count. Opening it reads again and draws the failure with Retry.
      })
    return () => {
      live = false
    }
  }, [enabled, userId, userName, io, storage, todayYmd])

  return [count, setCount]
}
