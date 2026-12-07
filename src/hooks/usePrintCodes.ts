import { useCallback, useEffect, useRef, useState } from 'react'
import { PRINT_CODES_READ_MS } from '../lib/contracts/printCode'
import { readPrintCodes, type PrintCodesRead } from '../lib/contracts/printCodeIo'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../lib/offlineRecoveryState'
import { useDocumentVisibility } from './useDocumentVisibility'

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
 * The printed signing codes that still work (punch list #458, step 8), read when the list first shows and again on
 * `retry`. `enabled` is false for a reader the list is not drawn for, and nothing is read then. A read that fails
 * keeps the last good list and says why, with its kind, so a lost signal offers Retry.
 *
 * The list also reads again by itself (finding 1015): when the page comes back to the front, and every
 * `PRINT_CODES_READ_MS` while it is in front, never while it is hidden. A walk-up takes a paper on their own phone, so
 * a line's count moves with nobody pressing here. Such a read is quiet: one that fails over a list already drawn says
 * nothing and leaves the list as it stands, and the next one tries again.
 */
export function usePrintCodes(enabled: boolean, read: (nowMs: number) => Promise<PrintCodesRead> = readPrintCodes): PrintCodesState {
  const [state, setState] = useState<Omit<PrintCodesState, 'retry'>>({ read: null, atMs: 0, failure: null, reading: false })
  /** Each change is one read. `quiet` marks a read nobody pressed for. */
  const [ask, setAsk] = useState({ key: 0, quiet: false })
  const visible = useDocumentVisibility()
  const wasVisible = useRef(visible)
  useEffect(() => {
    if (!enabled) return
    let live = true
    const atMs = Date.now()
    const quiet = ask.quiet
    if (!quiet) setState((s) => ({ ...s, reading: true }))
    read(atMs).then(
      (got) => live && setState({ read: got, atMs, failure: null, reading: false }),
      (e: unknown) => live && setState((s) => (quiet && s.read ? s : { ...s, failure: recoveryFailureFromError(e, 'The app could not read the printed codes.'), reading: false })),
    )
    return () => {
      live = false
    }
  }, [enabled, ask, read])
  useEffect(() => {
    const cameBack = visible && !wasVisible.current
    wasVisible.current = visible
    if (!enabled || !visible) return
    if (cameBack) setAsk((a) => ({ key: a.key + 1, quiet: true }))
    const timer = window.setInterval(() => setAsk((a) => ({ key: a.key + 1, quiet: true })), PRINT_CODES_READ_MS)
    return () => window.clearInterval(timer)
  }, [enabled, visible])
  const retry = useCallback(() => setAsk((a) => ({ key: a.key + 1, quiet: false })), [])
  return { ...state, retry }
}
