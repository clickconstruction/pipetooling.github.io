/**
 * The one host for the Development window, mounted in the Layout. A house line on the Bid Board or in
 * the Bid window asks through `developmentWindowDoor`, and this answers. The window's code is a chunk
 * of its own (`lazyWindow`), so the Jobs & bids table and History stay out of the entry's chunk.
 *
 * The window is a look over the page it was opened on. When the address moves to another page, by the
 * window's own press or by anything else, it closes.
 */
import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import type { DevelopmentWindowAsk } from '../../lib/developments/developmentWindow'
import { onDevelopmentWindowAsk } from '../../lib/developments/developmentWindowDoor'
import { lazyWindow } from '../../lib/lazyWindow'
import { WINDOW_NAMES } from '../../lib/windowLoad'
import { WindowLoadBoundary } from '../WindowLoadBoundary'
import { WindowOpening } from '../WindowOpening'

const DevelopmentWindow = lazyWindow(() => import('./DevelopmentWindow').then((m) => ({ default: m.DevelopmentWindow })))
const DEVELOPMENT_OPENING = <WindowOpening words="Opening the development…" />
/** The host's window, for a caller that wants it loaded before anyone asks (a test's setup does). */
// eslint-disable-next-line react-refresh/only-export-components -- the window this host loads, beside the host
export const DEVELOPMENT_WINDOWS = [DevelopmentWindow] as const

export function DevelopmentWindowHost() {
  // `path` is the page the window was opened over.
  const [open, setOpen] = useState<{ ask: DevelopmentWindowAsk; key: number; path: string } | null>(null)
  const seed = useRef(0)
  const close = useCallback(() => setOpen(null), [])
  const { pathname } = useLocation()
  const pathNow = useRef(pathname)
  pathNow.current = pathname

  useEffect(
    () =>
      onDevelopmentWindowAsk((ask) => {
        // The same development asked for again (the Bid window's line, pressed from inside this window) keeps the window as it is.
        setOpen((cur) => (cur && cur.ask.id === ask.id ? cur : { ask, key: (seed.current += 1), path: pathNow.current }))
      }),
    [],
  )

  useEffect(() => {
    if (open && pathname !== open.path) setOpen(null)
  }, [pathname, open])

  if (!open) return null
  return (
    <WindowLoadBoundary what={WINDOW_NAMES.development} onGaveUp={close} resetKey={open.key}>
      <Suspense fallback={DEVELOPMENT_OPENING}>
        <DevelopmentWindow key={open.key} ask={open.ask} onClose={close} />
      </Suspense>
    </WindowLoadBoundary>
  )
}
