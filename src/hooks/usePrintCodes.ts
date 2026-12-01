import { useCallback, useEffect, useState } from 'react'
import { readPrintCodes, type PrintCodesRead } from '../lib/contracts/printCodeIo'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../lib/offlineRecoveryState'

/** What a list of printed codes draws from: the read, when it was made, and a failure with its kind. */
export interface PrintCodesState {
  read: PrintCodesRead | null
  /** This device's clock at the read: the list judges which codes still work by it. */
  atMs: number
  failure: OfflineRecoveryLastError | null
  reading: boolean
  /** Read again: after a code is made or ended, and from the retry panel. */
  retry: () => void
}

/**
 * The printed signing codes that still work (punch list #458, step 8), read once when the list first shows and again
 * on `retry`. `enabled` is false for a reader the list is not drawn for, and nothing is read then. A read that fails
 * keeps the last good list and says why, with its kind, so a lost signal offers Retry.
 */
export function usePrintCodes(enabled: boolean, read: (nowMs: number) => Promise<PrintCodesRead> = readPrintCodes): PrintCodesState {
  const [state, setState] = useState<Omit<PrintCodesState, 'retry'>>({ read: null, atMs: 0, failure: null, reading: false })
  const [key, setKey] = useState(0)
  useEffect(() => {
    if (!enabled) return
    let live = true
    const atMs = Date.now()
    setState((s) => ({ ...s, reading: true }))
    read(atMs).then(
      (got) => live && setState({ read: got, atMs, failure: null, reading: false }),
      (e: unknown) => live && setState((s) => ({ ...s, failure: recoveryFailureFromError(e, 'The app could not read the printed codes.'), reading: false })),
    )
    return () => {
      live = false
    }
  }, [enabled, key, read])
  const retry = useCallback(() => setKey((n) => n + 1), [])
  return { ...state, retry }
}
