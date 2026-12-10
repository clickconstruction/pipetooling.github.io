/**
 * The Hours line of each session on screen (punch list #504, PR 3): *on the lot*, or the amber line of a clock in
 * away from the job, with the person's number for its **Call** press. The words and the rules are
 * `src/lib/clock/pressPlaceLine.ts`.
 *
 * Hand it every session the page shows. It reads the Settings number, the office job and the office's point once,
 * then the saved point of each job address a row is measured against, and last the phone of each person with an
 * amber line. A read that fails draws no word, and the row reads as it did before. Nothing is read for a row
 * that keeps no place of the phone's own, and nothing is read about the viewer's own rows.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { LatLng } from '../lib/jobTravelEstimate'
import { pressHasOwnPlace, pressLineAddressKeys, pressLineIsFor, pressLines, type PressLine, type PressLineSession, type PressLineSetup } from '../lib/clock/pressPlaceLine'
import { supabasePressLineIo, type PressLineIo } from '../lib/clock/pressPlaceLineIo'

/** What a row draws: its line, and the person's number when the line is amber and a number is on file. */
export type PressLineView = { line: PressLine; phone: string | null }

const NO_POINTS: ReadonlyMap<string, LatLng> = new Map()

export function usePressLines(
  sessions: readonly PressLineSession[],
  viewerId: string | null | undefined,
  enabled = true,
  io: PressLineIo = supabasePressLineIo,
): (sessionId: string) => PressLineView | undefined {
  const [setup, setSetup] = useState<PressLineSetup | null>(null)
  const [points, setPoints] = useState<ReadonlyMap<string, LatLng>>(NO_POINTS)
  const [phones, setPhones] = useState<ReadonlyMap<string, string>>(() => new Map())
  const askedKeys = useRef<Set<string>>(new Set())
  const askedPeople = useRef<Set<string>>(new Set())

  // The rows worth a read: another person's, with a place of the phone's own.
  const measured = useMemo(() => sessions.filter((s) => pressLineIsFor(viewerId, s) && pressHasOwnPlace(s)), [sessions, viewerId])
  const wanted = enabled && measured.length > 0

  useEffect(() => {
    if (!wanted || setup) return
    let live = true
    void io
      .readSetup()
      .then((s) => {
        if (live) setSetup(s)
      })
      .catch(() => {
        /* no setup: no word is drawn */
      })
    return () => {
      live = false
    }
  }, [wanted, setup, io])

  const keysSignature = useMemo(() => (setup ? pressLineAddressKeys(measured, setup.officeJobId).join('\n') : ''), [measured, setup])

  useEffect(() => {
    if (!keysSignature) return
    const fresh = keysSignature.split('\n').filter((k) => !askedKeys.current.has(k))
    if (fresh.length === 0) return
    for (const k of fresh) askedKeys.current.add(k)
    let live = true
    void io
      .readJobPoints(fresh)
      .then((got) => {
        if (!live || got.size === 0) return
        setPoints((prev) => {
          const next = new Map(prev)
          for (const [k, v] of got) next.set(k, v)
          return next
        })
      })
      .catch(() => {
        /* no point: nothing is measured */
      })
    return () => {
      live = false
    }
  }, [keysSignature, io])

  const lines = useMemo(() => (setup ? pressLines(measured, viewerId, setup, points) : new Map<string, PressLine>()), [measured, viewerId, setup, points])

  const personOf = useMemo(() => new Map<string, string>(measured.map((s) => [s.id, s.user_id])), [measured])
  const awayPeopleSignature = useMemo(() => {
    const ids = new Set<string>()
    for (const [sessionId, line] of lines) {
      const who = personOf.get(sessionId)
      if (line.tone === 'away' && who) ids.add(who)
    }
    return [...ids].sort().join('\n')
  }, [lines, personOf])

  useEffect(() => {
    if (!awayPeopleSignature) return
    const fresh = awayPeopleSignature.split('\n').filter((id) => !askedPeople.current.has(id))
    if (fresh.length === 0) return
    for (const id of fresh) askedPeople.current.add(id)
    let live = true
    void io
      .readPhones(fresh)
      .then((got) => {
        if (!live || got.size === 0) return
        setPhones((prev) => {
          const next = new Map(prev)
          for (const [k, v] of got) next.set(k, v)
          return next
        })
      })
      .catch(() => {
        /* no number: the line draws without Call */
      })
    return () => {
      live = false
    }
  }, [awayPeopleSignature, io])

  return useCallback(
    (sessionId: string) => {
      const line = lines.get(sessionId)
      if (!line) return undefined
      const who = personOf.get(sessionId)
      return { line, phone: line.tone === 'away' && who ? (phones.get(who) ?? null) : null }
    },
    [lines, personOf, phones],
  )
}
