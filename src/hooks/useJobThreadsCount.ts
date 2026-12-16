import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { readJobUpdatesLook } from '../lib/phoneLayout/jobUpdatesNewest'
import { jobThreadsTabCount, myJobThreads, readJobThreadsQuiet } from '../lib/messages/jobThreads'
import { defaultJobThreadsIo, type JobThreadsIo } from '../lib/messages/jobThreadsIo'
import { endOfYmdInAppTzMs, todayYmdInAppTz } from '../utils/dateUtils'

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
export function useJobThreadsCount(ask: { enabled: boolean; userId: string | null | undefined; userName?: string | null; io?: JobThreadsIo; storage?: StorageLike | null; todayYmd?: string }): [number | null, (count: number | null) => void] {
  const { enabled, userId, userName = null, io = defaultJobThreadsIo, storage, todayYmd } = ask
  // A tab may be opened for the first time after midnight. Scope the badge to the
  // day that supplied it without starting another background read.
  const calendarDay = todayYmd ?? todayYmdInAppTz()
  const lastVisibleDay = useRef(calendarDay)
  const day = todayYmd === undefined && typeof document !== 'undefined' && document.visibilityState === 'hidden' ? lastVisibleDay.current : calendarDay
  const [count, setCount] = useState<{ day: string; value: number } | null>(null)
  const tabRevision = useRef(0)

  // Wake the mounted Messages page once at company midnight. A suspended page
  // may miss the timeout, so check the day on return too. Only the open tab
  // needs its usual day-change read. The background badge never polls.
  const [, recheckDay] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    if (!enabled || !userId || todayYmd !== undefined) return
    lastVisibleDay.current = day
    let timer: number | undefined
    const check = () => {
      window.clearTimeout(timer)
      if (document.visibilityState !== 'visible') return
      if (todayYmdInAppTz() !== day) {
        recheckDay()
        return
      }
      timer = window.setTimeout(check, endOfYmdInAppTzMs(day) + 1 - Date.now())
    }
    const restore = (event: PageTransitionEvent) => { if (event.persisted) check() }
    check()
    document.addEventListener('visibilitychange', check)
    window.addEventListener('pageshow', restore)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('pageshow', restore)
    }
  }, [day, enabled, userId, todayYmd])

  // Even a repeat count or zero supersedes a read started before the tab reported it.
  const onCount = useCallback((next: number | null) => {
    tabRevision.current += 1
    setCount(next === null ? null : { day, value: next })
  }, [day])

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
        setCount({ day: today, value: jobThreadsTabCount(rows) })
      })
      .catch(() => {
        // Keep any count the tab reported. With no count yet, leave the badge blank.
      })
    return () => {
      live = false
    }
  }, [enabled, userId, userName, io, storage, todayYmd])

  return [count?.day === day ? count.value : null, onCount]
}
