import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { withSupabaseRetry } from '../utils/errorHandling'
import { useAuth } from './useAuth'
import { PAY_COUNTING_START_KEY, parsePayCountingStart } from '../lib/people/payCountingStart'

/** The setting's row is not there: the migration that makes it has not been pushed. */
export const PAY_COUNTING_START_MISSING_ROW = 'The start day has nowhere to be kept yet. The v2.9148 migration is not pushed.'

export type PayCountingStart = {
  /** The day pay is counted from, or null for "count everything". */
  start: string | null
  /** False until the first read answers. A reader counts everything until then, as the app did before. */
  loaded: boolean
  /** A dev and the controller change the day. */
  canChange: boolean
  /** Keep a new day ('' clears it). Rejects with the reason when it is refused. */
  save: (ymd: string) => Promise<void>
}

/**
 * The day pay is counted from (punch list #467): read once from `app_settings`, saved through the key-scoped
 * policy of migration 20261201231000. A failed read is the same as no day, so the screen counts everything, which
 * is the safe side: it can only show more owed, never hide it.
 */
export function usePayCountingStart(): PayCountingStart {
  const { role } = useAuth()
  const [start, setStart] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    let alive = true
    void (async () => {
      let text: string | null = null
      try {
        const { data } = await supabase.from('app_settings').select('value_text').eq('key', PAY_COUNTING_START_KEY).maybeSingle()
        text = data?.value_text ?? null
      } catch {
        // A read that fails is no day: count everything.
      }
      if (!alive) return
      setStart(parsePayCountingStart(text))
      setLoaded(true)
    })()
    return () => {
      alive = false
    }
  }, [])

  const save = useCallback(async (ymd: string) => {
    const next = parsePayCountingStart(ymd)
    const rows = await withSupabaseRetry(
      async () => await supabase.from('app_settings').update({ value_text: next }).eq('key', PAY_COUNTING_START_KEY).select('key'),
      'keep the day pay is counted from',
    )
    if (!rows || rows.length === 0) throw new Error(PAY_COUNTING_START_MISSING_ROW)
    setStart(next)
  }, [])

  return { start, loaded, canChange: role === 'dev' || role === 'controller', save }
}
