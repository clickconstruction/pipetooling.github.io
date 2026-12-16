import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { UserRole } from '../types/userRole'
import {
  MY_NUMBERS_WORDS,
  canHaveMyNumbers,
  myNumbersSheet,
  myNumbersShown,
  picksAfterAdd,
  picksAfterTakeOff,
  picksWithWrite,
  type MyNumber,
  type MyNumberKey,
  type MyNumberPickRow,
  type MyNumberSheet,
  type MyNumbersViewer,
} from '../lib/dashboard/myNumbers'
import { MY_NUMBER_SOURCE, loadMyNumberPicks, loadPayApproved, readMyNumberSource, saveMyNumberPicks, type MyNumberSource, type MyNumberSourceRead } from '../lib/dashboard/myNumbersIo'
import { myNumbersDrawn, myNumbersSheetDrawn, type MyNumberReading } from '../lib/dashboard/myNumbersRead'
import { useZzTestJobsHidden } from '../lib/jobs/zzTestJobSwitch'
import { formatErrorMessage } from '../utils/errorHandling'

/**
 * My numbers (punch list #506): the tiles a person's Dashboard draws, each with its reading. The picks are read
 * once, then each source a tile on screen needs, and no other. A source that fails leaves its tiles saying so with
 * the reason, and the other tiles stand. The Change sheet (PR 3) is here too: one press adds a number or takes it
 * off, the press saves it, and a number just added reads its own source while the tiles already read stand.
 */
export type MyNumberTile = {
  number: MyNumber
  status: 'reading' | 'ready' | 'failed'
  reading: MyNumberReading | null
  /** Why the read failed, in the app's own words. */
  failure: string | null
}

type SourceState = { status: 'reading' } | { status: 'ready'; read: MyNumberSourceRead } | { status: 'failed'; failure: string }

export type MyNumbersState = {
  tiles: MyNumberTile[]
  /** The Change sheet, once the picks are read, for a seat that opens at least one number. Null before, and for a seat with none. */
  sheet: MyNumberSheet | null
  /** The number a press is saving now. */
  busyKey: MyNumberKey | null
  /** Why the last press was not saved, with its reason. */
  problem: string | null
  add: (key: MyNumberKey) => void
  takeOff: (key: MyNumberKey) => void
  clearProblem: () => void
}

export function useMyNumbers(input: { userId: string | null | undefined; role: UserRole | null | undefined; enabled?: boolean }): MyNumbersState {
  const { userId, role } = input
  const on = input.enabled !== false && Boolean(userId) && canHaveMyNumbers(role)
  const excludeZzTestJobs = useZzTestJobsHidden(role)
  const [picks, setPicks] = useState<{ userId: string; rows: MyNumberPickRow[]; payApproved: boolean } | null>(null)
  const [sources, setSources] = useState<Partial<Record<MyNumberSource, SourceState>>>({})
  const [busyKey, setBusyKey] = useState<MyNumberKey | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  /** The sources already asked for, each with the rule it was asked under, so a change of picks reads only what is new. */
  const asked = useRef(new Map<MyNumberSource, string>())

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

  const viewer = useMemo<MyNumbersViewer | null>(() => (on && picks && picks.userId === userId ? { role, payApproved: picks.payApproved } : null), [on, picks, userId, role])
  const rows = viewer && picks ? picks.rows : null

  const shown = useMemo<MyNumber[]>(() => (viewer && rows ? myNumbersDrawn(myNumbersShown(viewer, rows)) : []), [viewer, rows])

  const sheet = useMemo<MyNumberSheet | null>(() => {
    if (!viewer || !rows) return null
    const drawn = myNumbersSheetDrawn(myNumbersSheet(viewer, rows))
    return drawn.suggested.length + drawn.rest.length > 0 ? drawn : null
  }, [viewer, rows])

  const needed = useMemo(() => [...new Set(shown.map((n) => MY_NUMBER_SOURCE[n.key]))].sort().join(','), [shown])

  useEffect(() => {
    if (!needed || !userId) return
    // The rule a read was asked under: the viewer's ZZ switch, and whose seat it reads for.
    const rule = `${excludeZzTestJobs}|${userId}|${role ?? ''}`
    for (const source of needed.split(',') as MyNumberSource[]) {
      if (asked.current.get(source) === rule) continue
      asked.current.set(source, rule)
      setSources((prev) => ({ ...prev, [source]: { status: 'reading' } }))
      // An answer under an older rule is dropped: the read asked for since owns the tile.
      const mine = () => asked.current.get(source) === rule
      void readMyNumberSource(source, { excludeZzTestJobs, userId, role }).then(
        (read) => {
          if (mine()) setSources((prev) => ({ ...prev, [source]: { status: 'ready', read } }))
        },
        (e: unknown) => {
          if (mine()) setSources((prev) => ({ ...prev, [source]: { status: 'failed', failure: formatErrorMessage(e, 'This number could not be read.') } }))
        },
      )
    }
  }, [needed, excludeZzTestJobs, userId, role])

  const change = useCallback(
    (kind: 'add' | 'takeOff', key: MyNumberKey) => {
      if (!viewer || !rows || !userId || busyKey) return
      const next = kind === 'add' ? picksAfterAdd(viewer, rows, key) : picksAfterTakeOff(viewer, rows, key)
      if (!next.ok) {
        setProblem(next.reason)
        return
      }
      setBusyKey(key)
      setProblem(null)
      void saveMyNumberPicks(userId, next.write)
        .then(
          () => setPicks((prev) => (prev && prev.userId === userId ? { ...prev, rows: picksWithWrite(prev.rows, next.write) } : prev)),
          (e: unknown) => setProblem(formatErrorMessage(e, MY_NUMBERS_WORDS.saveFailed)),
        )
        .finally(() => setBusyKey(null))
    },
    [viewer, rows, userId, busyKey],
  )
  const add = useCallback((key: MyNumberKey) => change('add', key), [change])
  const takeOff = useCallback((key: MyNumberKey) => change('takeOff', key), [change])
  const clearProblem = useCallback(() => setProblem(null), [])

  const tiles = useMemo<MyNumberTile[]>(
    () =>
      shown.map((number) => {
        const state = sources[MY_NUMBER_SOURCE[number.key]]
        if (!state || state.status === 'reading') return { number, status: 'reading', reading: null, failure: null }
        if (state.status === 'failed') return { number, status: 'failed', reading: null, failure: state.failure }
        const reading = state.read[number.key] ?? null
        return reading ? { number, status: 'ready', reading, failure: null } : { number, status: 'failed', reading: null, failure: 'This number could not be read.' }
      }),
    [shown, sources],
  )

  return { tiles, sheet, busyKey, problem, add, takeOff, clearProblem }
}
