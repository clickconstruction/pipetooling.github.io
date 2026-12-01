import { useCallback, useEffect, useState } from 'react'
import { latestMultiplier, type SiteMultiplier } from '../lib/materials/siteLedgerValue'
import { deleteSiteMultiplier, fetchSiteMultipliers, insertSiteMultiplier } from '../lib/materials/siteLedgerValueIo'
import type { TieScope } from '../lib/materials/partTiesIo'

export type SiteMultiplierState = {
  /** The answer the site reads: the newest. Null when none is set, while reading, and when the read failed. */
  current: SiteMultiplier | null
  /** The answers were read. False while reading and when the read was refused. */
  available: boolean
  /** The read failed: the thrown value, null when it went through or has not been tried. */
  failed: unknown
  retry: () => void
  /** Keep a new answer. Throws the table's refusal. */
  set: (input: { multiplier: number; why: string }, byName: string) => Promise<void>
  /** Take the newest answer back; the one before it stands again. Throws the table's refusal. */
  undo: () => Promise<void>
}

type Io = { fetch: typeof fetchSiteMultipliers; insert: typeof insertSiteMultiplier; remove: typeof deleteSiteMultiplier }
const OWN_IO: Io = { fetch: fetchSiteMultipliers, insert: insertSiteMultiplier, remove: deleteSiteMultiplier }

/**
 * A site's ledger value multiplier (v2.9127): read once per site, then kept in step with each answer and each
 * Undo. `scope` is null for a reader the tile is not drawn for, and nothing is read.
 */
export function useSiteMultiplier(scope: TieScope | null, io: Io = OWN_IO): SiteMultiplierState {
  const [rows, setRows] = useState<SiteMultiplier[]>([])
  const [available, setAvailable] = useState(false)
  const [failed, setFailed] = useState<unknown>(null)
  const [again, setAgain] = useState(0)
  const scopeKey = scope ? ('developmentId' in scope ? `d:${scope.developmentId}` : `j:${scope.jobId}`) : ''

  useEffect(() => {
    setRows([])
    setAvailable(false)
    setFailed(null)
    if (!scope) return
    let live = true
    io.fetch(scope)
      .then((read) => {
        if (!live) return
        setRows(read)
        setAvailable(true)
      })
      .catch((e: unknown) => {
        if (live) setFailed(e ?? new Error('The multiplier did not load.'))
      })
    return () => {
      live = false
    }
    // The scope is read through its key; `io` is the module's own functions unless a test hands in others.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeKey, again])

  const current = latestMultiplier(rows)
  const currentId = current?.id ?? null

  const set = useCallback<SiteMultiplierState['set']>(
    async (input, byName) => {
      if (!scope) return
      const row = await io.insert(scope, input, byName)
      setRows((prev) => [...prev.filter((r) => r.id !== row.id), row])
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scopeKey],
  )
  const undo = useCallback<SiteMultiplierState['undo']>(
    async () => {
      if (!currentId) return
      await io.remove(currentId)
      setRows((prev) => prev.filter((r) => r.id !== currentId))
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentId],
  )
  return { current, available, failed, retry: () => setAgain((n) => n + 1), set, undo }
}
