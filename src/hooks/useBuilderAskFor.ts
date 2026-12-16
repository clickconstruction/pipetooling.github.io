import { useEffect, useState } from 'react'
import { useToastContext } from '../contexts/ToastContext'
import { foldLookups, lookupPressedWords, type BuilderLookup, type LookupStanding, type LookupVerdict } from '../lib/research/builderLookups'
import { loadBuilderLookupOf, recordLookupCheck } from '../lib/research/permitMarketIo'
import { formatErrorMessage } from '../utils/errorHandling'

/** What was looked up about one name. `unread` when it could not be read. */
export type BuilderAskFor = { lookup: BuilderLookup | null; unread: boolean }

/**
 * Who to ask for at one builder (v2.8732), for the builder's sheet and its profile: what a one-time lookup found
 * about the name, read once and folded as the call list folds it, and the press that keeps **Checked**,
 * **Wrong**, **Not right** or **Put back** on one fact. `askFor` is null until the read lands, so a screen
 * never says nobody looked before it knows. `readAgain` goes up when another screen kept a press on the same
 * name, and the facts read again.
 */
export function useBuilderAskFor(builderKey: string, name: string, onChecked?: () => void, readAgain = 0): { askFor: BuilderAskFor | null; checkingId: string | null; checkFact: (standing: LookupStanding, verdict: LookupVerdict) => Promise<void> } {
  const { showToast } = useToastContext()
  const [askFor, setAskFor] = useState<BuilderAskFor | null>(null)
  const [asked, setAsked] = useState(0)
  const [checkingId, setCheckingId] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    loadBuilderLookupOf(builderKey)
      .then((read) => live && setAskFor({ lookup: read ? (foldLookups(read.rows, read.checks).get(builderKey) ?? null) : null, unread: false }))
      // A read after a press that fails keeps what the screen already drew.
      .catch(() => live && setAskFor((held) => held ?? { lookup: null, unread: true }))
    return () => {
      live = false
    }
  }, [builderKey, asked, readAgain])

  const checkFact = async (standing: LookupStanding, verdict: LookupVerdict) => {
    setCheckingId(standing.row.id)
    try {
      await recordLookupCheck({ lookupId: standing.row.id, verdict })
      showToast(lookupPressedWords(verdict, standing.row.fact, name), 'success')
      setAsked((n) => n + 1)
      onChecked?.()
    } catch (e) {
      showToast(formatErrorMessage(e), 'error')
    } finally {
      setCheckingId(null)
    }
  }

  return { askFor, checkingId, checkFact }
}
