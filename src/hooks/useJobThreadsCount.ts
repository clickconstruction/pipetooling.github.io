import { useCallback, useEffect, useRef, useState } from 'react'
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
 * Messages → Job threads (#498) counts jobs in My jobs with something new. The badge stays blank
 * until the background read succeeds or the open tab reports a count through `onCount`.
 * The tab handles its own errors and retries.
 */
export function useJobThreadsCount(ask: { enabled: boolean; userId: string | null | undefined; userName?: string | null; io?: JobThreadsIo; storage?: StorageLike | null; todayYmd?: string }): [number | null, (count: number) => void] {
  const { enabled, userId, userName = null, io = defaultJobThreadsIo, storage, todayYmd } = ask
  const [count, setCount] = useState<number | null>(null)
  const tabRevision = useRef(0)

  // Even a repeat count or zero supersedes a read started before the tab reported it.
  const onCount = useCallback((next: number) => {
    tabRevision.current += 1
    setCount(next)
  }, [])

  useEffect(() => {
    if (!enabled || !userId) return
    let live = true
    const revision = tabRevision.current
    const store = storage === undefined ? deviceStorage() : storage
    const today = todayYmd ?? todayYmdInAppTz()
    io.loadMine({ userId, todayYmd: today })
      .then((read) => {
        if (!live || revision !== tabRevision.current) return
        const looks: Record<string, string | null> = {}
        for (const id of new Set([...read.blockJobIds, ...read.notes.map((n) => n.jobId)])) looks[id] = readJobUpdatesLook(store, userId, id)
        const rows = myJobThreads({ notes: read.notes, blockJobIds: read.blockJobIds, labels: read.labels, viewer: { userId, name: userName }, looks, quiet: readJobThreadsQuiet(store, userId), todayYmd: today })
        setCount(jobThreadsTabCount(rows))
      })
      .catch(() => {
        // Keep any count the tab reported. With no count yet, leave the badge blank.
      })
    return () => {
      live = false
    }
  }, [enabled, userId, userName, io, storage, todayYmd])

  return [count, onCount]
}
