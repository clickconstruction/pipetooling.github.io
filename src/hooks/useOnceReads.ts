import { useCallback, useEffect, useRef, useState } from 'react'
import type { OnceRead } from '../lib/console/onceRead'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../lib/offlineRecoveryState'

/** The loaders of a set of reads, by name. Keep the object's identity steady (`useMemo`): a new one reads again. */
export type OnceLoaders<M> = { [K in keyof M]: () => Promise<M[K]> }
export type OnceReads<M> = { [K in keyof M]: OnceRead<M[K]> }

function allReading<M>(loaders: OnceLoaders<M>): OnceReads<M> {
  const out = {} as OnceReads<M>
  for (const key of Object.keys(loaders) as Array<keyof M>) out[key] = { status: 'reading' }
  return out
}

/**
 * A few reads, made once each when `enabled` turns true and never again by themselves: no timer, and no read again
 * when the window comes back. Each read answers or fails by itself, so one failure leaves the others standing.
 * `failure` is the last failure, for the page's retry line, and `retry` reads only the failed ones again.
 * Written for the Console (punch list #463), whose every line is one such read.
 */
export function useOnceReads<M>(enabled: boolean, loaders: OnceLoaders<M>, failedWords: string): { reads: OnceReads<M>; failure: OfflineRecoveryLastError | null; retry: () => void } {
  const [reads, setReads] = useState<OnceReads<M>>(() => allReading(loaders))
  const [failure, setFailure] = useState<OfflineRecoveryLastError | null>(null)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const read = useCallback(
    (keys: ReadonlyArray<keyof M>) => {
      setFailure(null)
      for (const key of keys) {
        setReads((was) => ({ ...was, [key]: { status: 'reading' } }))
        loaders[key]().then(
          (value) => {
            if (alive.current) setReads((was) => ({ ...was, [key]: { status: 'ok', value } }))
          },
          (e: unknown) => {
            if (!alive.current) return
            setReads((was) => ({ ...was, [key]: { status: 'failed' } }))
            setFailure(recoveryFailureFromError(e, failedWords))
          },
        )
      }
    },
    [loaders, failedWords],
  )

  useEffect(() => {
    if (enabled) read(Object.keys(loaders) as Array<keyof M>)
  }, [enabled, read, loaders])

  const retry = useCallback(() => {
    const failed = (Object.keys(reads) as Array<keyof M>).filter((key) => reads[key].status === 'failed')
    if (failed.length > 0) read(failed)
  }, [reads, read])

  return { reads, failure, retry }
}
