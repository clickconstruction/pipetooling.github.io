import { useEffect, useState } from 'react'
import { loadRecordsStart } from '../lib/research/permitResearchIo'

/**
 * The day a city's permit records start (punch list #307), for the counts on Prospects → Permits.
 * Null while it reads and when the read fails: the lines then say "we can see" and claim no span,
 * which is still true, so the failure needs no words of its own. `refreshKey` reads it again
 * after a read back as history has moved the day.
 */
export function usePermitRecordsStart(city: string, refreshKey: number = 0): string | null {
  const [start, setStart] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    loadRecordsStart(city)
      .then((ymd) => {
        if (live) setStart(ymd)
      })
      .catch(() => {
        if (live) setStart(null)
      })
    return () => {
      live = false
    }
  }, [city, refreshKey])
  return start
}

/**
 * The same day for several cities at once (punch list #465: Builders over every city). A city whose read
 * fails, or is still on its way, has no day, and its counts claim no span. Keyed by the cities' names, so a
 * new array of the same cities reads nothing again.
 */
export function usePermitRecordsStarts(cities: readonly string[], refreshKey: number = 0): Record<string, string | null> {
  const [starts, setStarts] = useState<Record<string, string | null>>({})
  const key = cities.join('|')
  useEffect(() => {
    let live = true
    const names = key === '' ? [] : key.split('|')
    void Promise.all(names.map((c) => loadRecordsStart(c).then((ymd) => [c, ymd] as const, () => [c, null] as const))).then((pairs) => {
      if (live) setStarts(Object.fromEntries(pairs))
    })
    return () => {
      live = false
    }
  }, [key, refreshKey])
  return starts
}
