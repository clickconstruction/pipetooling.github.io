import { useEffect, useMemo, useState } from 'react'
import type { UserRole } from '../types/userRole'
import { canHaveMyNumbers, myNumbersShown, type MyNumber, type MyNumberPickRow, type MyNumbersViewer } from '../lib/dashboard/myNumbers'
import { MY_NUMBER_SOURCE, loadMyNumberPicks, loadPayApproved, readMyNumberSource, type MyNumberSource, type MyNumberSourceRead } from '../lib/dashboard/myNumbersIo'
import { myNumbersDrawn, type MyNumberReading } from '../lib/dashboard/myNumbersRead'
import { useZzTestJobsHidden } from '../lib/jobs/zzTestJobSwitch'
import { formatErrorMessage } from '../utils/errorHandling'

/**
 * My numbers (punch list #506): the tiles a person's Dashboard draws, each with its reading. The picks are read
 * once, then each source a tile on screen needs, and no other. A source that fails leaves its tiles saying so with
 * the reason, and the other tiles stand.
 */
export type MyNumberTile = {
  number: MyNumber
  status: 'reading' | 'ready' | 'failed'
  reading: MyNumberReading | null
  /** Why the read failed, in the app's own words. */
  failure: string | null
}

type SourceState = { status: 'reading' } | { status: 'ready'; read: MyNumberSourceRead } | { status: 'failed'; failure: string }

export function useMyNumbers(input: { userId: string | null | undefined; role: UserRole | null | undefined; enabled?: boolean }): { tiles: MyNumberTile[] } {
  const { userId, role } = input
  const on = input.enabled !== false && Boolean(userId) && canHaveMyNumbers(role)
  const excludeZzTestJobs = useZzTestJobsHidden(role)
  const [picks, setPicks] = useState<{ userId: string; rows: MyNumberPickRow[]; payApproved: boolean } | null>(null)
  const [sources, setSources] = useState<Partial<Record<MyNumberSource, SourceState>>>({})

  useEffect(() => {
    if (!on || !userId) {
      setPicks(null)
      return
    }
    let cancelled = false
    void (async () => {
      try {
        // Only the owner's door reads the pay approval list. Every other role's doors are its role alone.
        const [rows, payApproved] = await Promise.all([loadMyNumberPicks(userId), role === 'master_technician' ? loadPayApproved(userId) : Promise.resolve(false)])
        if (!cancelled) setPicks({ userId, rows, payApproved })
      } catch {
        // With no picks read there is nothing true to draw: the suggested three could be tiles the person took off.
        if (!cancelled) setPicks(null)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [on, userId, role])

  const shown = useMemo<MyNumber[]>(() => {
    if (!on || !picks || picks.userId !== userId) return []
    const viewer: MyNumbersViewer = { role, payApproved: picks.payApproved }
    return myNumbersDrawn(myNumbersShown(viewer, picks.rows))
  }, [on, picks, userId, role])

  const needed = useMemo(() => [...new Set(shown.map((n) => MY_NUMBER_SOURCE[n.key]).filter((s): s is MyNumberSource => s != null))].sort().join(','), [shown])

  useEffect(() => {
    if (!needed) return
    let cancelled = false
    for (const source of needed.split(',') as MyNumberSource[]) {
      setSources((prev) => (prev[source] ? prev : { ...prev, [source]: { status: 'reading' } }))
      void readMyNumberSource(source, { excludeZzTestJobs }).then(
        (read) => {
          if (!cancelled) setSources((prev) => ({ ...prev, [source]: { status: 'ready', read } }))
        },
        (e: unknown) => {
          if (!cancelled) setSources((prev) => ({ ...prev, [source]: { status: 'failed', failure: formatErrorMessage(e, 'This number could not be read.') } }))
        },
      )
    }
    return () => {
      cancelled = true
    }
  }, [needed, excludeZzTestJobs])

  const tiles = useMemo<MyNumberTile[]>(
    () =>
      shown.map((number) => {
        const source = MY_NUMBER_SOURCE[number.key]
        const state = source ? sources[source] : undefined
        if (!state || state.status === 'reading') return { number, status: 'reading', reading: null, failure: null }
        if (state.status === 'failed') return { number, status: 'failed', reading: null, failure: state.failure }
        const reading = state.read[number.key] ?? null
        return reading ? { number, status: 'ready', reading, failure: null } : { number, status: 'failed', reading: null, failure: 'This number could not be read.' }
      }),
    [shown, sources],
  )

  return { tiles }
}
