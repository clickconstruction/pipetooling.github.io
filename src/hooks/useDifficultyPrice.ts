import { useEffect, useState } from 'react'
import { difficultyPriceOfPin } from '../lib/bids/difficultyPrice'
import { DIFFICULTY_PRICE_CHANGED_EVENT, dropDifficultyPrice, loadDifficultyPriceVersion, loadPublishedDifficultyPrice, type DifficultyPriceVersion } from '../lib/bids/difficultyPriceIo'

/**
 * The published price list (punch list #357, PR 4), for who may rate, the Paying rule and the lines. Null until read,
 * and null when none is published or the read fails: every surface then falls back to version 1's numbers for its
 * words and prices nothing. It reads again when a version is published.
 */
export function useDifficultyPrice(enabled = true): DifficultyPriceVersion | null {
  const [price, setPrice] = useState<DifficultyPriceVersion | null>(null)
  useEffect(() => {
    if (!enabled) {
      setPrice(null)
      return
    }
    let live = true
    const read = () => {
      loadPublishedDifficultyPrice()
        .then((p) => {
          if (live) setPrice(p)
        })
        .catch(() => {
          if (live) setPrice(null)
        })
    }
    const onChanged = () => {
      dropDifficultyPrice()
      read()
    }
    read()
    window.addEventListener(DIFFICULTY_PRICE_CHANGED_EVENT, onChanged)
    return () => {
      live = false
      window.removeEventListener(DIFFICULTY_PRICE_CHANGED_EVENT, onChanged)
    }
  }, [enabled])
  return price
}

type PinnedVersion = Pick<DifficultyPriceVersion, 'id' | 'version' | 'publishedAt' | 'publishedByName'>

/**
 * The price list a bid's lines were priced under (v2.8775): the published one while the pin names it, and one read by
 * id once a later version is out. No read is made while the two agree, which is every bid until the next version.
 * Null while the read is out, when it fails, or when the pin names no version.
 */
export function usePinnedDifficultyPrice(pinVersionId: string | null, published: PinnedVersion | null, read: (id: string) => Promise<PinnedVersion | null> = loadDifficultyPriceVersion): PinnedVersion | null {
  const [fetched, setFetched] = useState<PinnedVersion | null>(null)
  const publishedId = published?.id ?? null
  useEffect(() => {
    if (!pinVersionId || publishedId == null || publishedId === pinVersionId) return
    let live = true
    read(pinVersionId)
      .then((v) => {
        if (live) setFetched(v)
      })
      .catch(() => {
        if (live) setFetched(null)
      })
    return () => {
      live = false
    }
  }, [pinVersionId, publishedId, read])
  return difficultyPriceOfPin(pinVersionId, published, fetched)
}
