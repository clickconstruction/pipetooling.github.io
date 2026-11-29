/**
 * Try-out loop, PR 2: the feed both doors read — `trial_helpers_i_led_today()` as cards.
 * Only roles that can run a job ever get rows (the RPC is empty for everyone else), so the
 * hook does not call it for them at all.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { todayYmdInAppTz } from '../utils/dateUtils'
import { useLedgerPrefixMap } from '../contexts/LedgerDisplayPrefixContext'
import { buildTrialVerdictCards, type TrialVerdictCard, type TrialVerdictFeedRow } from '../lib/hiring/trialVerdicts'
import { canEverLeadTrialHelper, fetchTrialVerdictFeed } from '../lib/hiring/trialVerdictFeedIo'

/** The read and the role gate live in `src/lib/hiring/trialVerdictFeedIo.ts`; this hook reads a context, so it lives here (punch list #434). */
export { canEverLeadTrialHelper, fetchTrialVerdictFeed }

export function useTrialVerdictFeed(opts: { enabled: boolean; includeOpen: boolean }): { cards: TrialVerdictCard[]; loaded: boolean; reload: () => Promise<void> } {
  const { enabled, includeOpen } = opts
  const prefixMap = useLedgerPrefixMap()
  const today = useMemo(() => todayYmdInAppTz(), [])
  const [rows, setRows] = useState<TrialVerdictFeedRow[]>([])
  const [loaded, setLoaded] = useState(false)

  const reload = useCallback(async () => {
    if (!enabled) return
    try {
      setRows(await fetchTrialVerdictFeed(includeOpen))
    } catch {
      // The card is a prompt, not a page: a failed read shows nothing rather than an error.
      setRows([])
    } finally {
      setLoaded(true)
    }
  }, [enabled, includeOpen])

  useEffect(() => {
    void reload()
  }, [reload])

  const cards = useMemo(() => buildTrialVerdictCards(rows, { todayYmd: today, prefixMap }), [rows, today, prefixMap])
  return { cards, loaded, reload }
}
