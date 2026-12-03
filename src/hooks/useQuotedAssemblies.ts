import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { BundlePriceOnBook } from '../lib/bids/bundlePriceNotInUse'
import { loadBundlePricesOnBook, loadQuotedAssemblies } from '../lib/bids/bundlePriceNotInUseIo'
import type { KnownAssembly } from '../lib/materials/priceSheet/sheetFixtures'

export type QuotedAssemblies = { prices: BundlePriceOnBook[]; assemblies: KnownAssembly[] }

const NONE: QuotedAssemblies = { prices: [], assemblies: [] }

/**
 * The assemblies on file that a supply house has quoted whole, with their parts and prices (punch list #474,
 * step 2). Read again when the tab's list of assemblies changes and whenever `reloadKey` moves, which the tab bumps
 * after a window that can add or remove a bundle price closes. Empty while it reads and when the read fails: the
 * list then says nothing, and nothing else on the tab waits for it.
 */
export function useQuotedAssemblies(known: ReadonlyArray<{ id: string; name: string }>, enabled: boolean, reloadKey: number): QuotedAssemblies {
  const [quoted, setQuoted] = useState<QuotedAssemblies>(NONE)
  useEffect(() => {
    if (!enabled || known.length === 0) {
      setQuoted(NONE)
      return
    }
    let cancelled = false
    void (async () => {
      try {
        const prices = await loadBundlePricesOnBook(supabase)
        const assemblies = await loadQuotedAssemblies(supabase, prices, known)
        if (!cancelled) setQuoted({ prices, assemblies })
      } catch {
        if (!cancelled) setQuoted(NONE)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [known, enabled, reloadKey])
  return quoted
}
