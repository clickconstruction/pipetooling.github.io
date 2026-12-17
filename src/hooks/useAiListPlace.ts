import { useCallback, useEffect, useMemo, useState } from 'react'
import { emptyAiListPlace, readAiListPlace, writeAiListPlace, type AiListPlace } from '../lib/bids/aiModePlace'

/**
 * What AI mode's list is narrowed to. It lives above the board, so it outlives an open bid and a switch to Human, and
 * the browser tab keeps it through a reload and a visit to another page.
 */
export function useAiListPlace(userId: string | undefined) {
  const kept = useMemo(() => readAiListPlace(userId) ?? emptyAiListPlace(''), [userId])
  const [changed, setChanged] = useState<{ userId: string | undefined; place: AiListPlace } | null>(null)
  const place = changed && changed.userId === userId ? changed.place : kept
  const setPlace = useCallback(
    (next: (was: AiListPlace) => AiListPlace) =>
      setChanged((was) => ({ userId, place: next(was && was.userId === userId ? was.place : kept) })),
    [userId, kept],
  )
  useEffect(() => {
    if (changed) writeAiListPlace(changed.userId, changed.place)
  }, [changed])
  return [place, setPlace] as const
}
