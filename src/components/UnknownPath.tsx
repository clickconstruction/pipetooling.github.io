import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { safeSessionStorage } from '../lib/acceptInviteState'
import { browserSaysOffline } from '../lib/chunkLoadRecovery'
import { hardReloadFromRoot } from '../lib/hardReload'
import { pageHoldsTypedText } from '../lib/typedText'
import {
  UNKNOWN_PATH_LAND_MAX_MS,
  UNKNOWN_PATH_NO_BUILD,
  UNKNOWN_PATH_WORDS,
  markUnknownPathTried,
  newerBuildIsOut,
  unknownPathAddress,
  unknownPathAfterAsk,
  unknownPathFirst,
  unknownPathTried,
  type RegistrationLike,
} from '../lib/unknownPath'

/** True when a service worker answered this page load. A browser with no worker API has none. */
function workerControls(): boolean {
  try {
    return typeof navigator !== 'undefined' && 'serviceWorker' in navigator && navigator.serviceWorker.controller != null
  } catch {
    return false
  }
}

function framed(): boolean {
  try {
    return window.self !== window.top
  } catch {
    return true
  }
}

/** The device's own store, for the one mark that outlives a tab. Null where a browser blocks it. */
function deviceStore(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null
  } catch {
    return null
  }
}

/**
 * Was this address tried? In this tab, or on this device once the newest build itself did not know it. A device
 * store that cannot be read says nothing either way: the tab's own mark still stops a loop.
 */
function tried(address: string, now: number): boolean {
  const device = deviceStore()
  return unknownPathTried(address, now, safeSessionStorage()) || (device != null && unknownPathTried(address, now, device, UNKNOWN_PATH_NO_BUILD))
}

async function registration(): Promise<RegistrationLike | undefined> {
  return navigator.serviceWorker.getRegistration()
}

/**
 * The route for an address the app does not know (finding 762, `unknownPath.ts`). It used to send every such
 * address to the app's start. An older kept copy of the app does not know a page added after it, so a phone
 * that scanned a new page's code landed on sign-in. Now the address first asks whether a newer build is out,
 * and loads the same address again from the network, once, when one is. Otherwise it explains the broken link and offers the start.
 */
export function UnknownPath() {
  const { pathname, search } = useLocation()
  const address = unknownPathAddress({ pathname, search })
  // Each address is its own ask: a move from one unknown address to another starts again.
  return <UnknownPathAt key={address} address={address} />
}

function UnknownPathAt({ address }: { address: string }) {
  const [act, setAct] = useState<'ask' | 'home'>(() => {
    const controlled = workerControls()
    const inFrame = framed()
    // This page came from the network, so it is the newest build, and it does not know the address either.
    // Kept for a day, so a dead address opened every morning does not reload the whole app every morning.
    if (!controlled && !inFrame) markUnknownPathTried(address, Date.now(), deviceStore(), UNKNOWN_PATH_NO_BUILD)
    return unknownPathFirst({
      workerControls: controlled,
      framed: inFrame,
      offline: browserSaysOffline(),
      typedText: pageHoldsTypedText(),
      tried: tried(address, Date.now()),
    })
  })
  /** One ask a mount: a second effect run (a strict-mode double, a re-render) starts no second one. */
  const asked = useRef(false)
  const here = useRef(true)

  useEffect(() => {
    here.current = true
    let landBy: ReturnType<typeof setTimeout> | undefined
    if (act === 'ask' && !asked.current) {
      asked.current = true
      void newerBuildIsOut(registration).then((newer) => {
        if (!here.current) return
        // Words typed while the ask was out hold the reload too. A try that cannot be kept is not made.
        const reload =
          unknownPathAfterAsk(newer) === 'reload' &&
          !pageHoldsTypedText() &&
          markUnknownPathTried(address, Date.now(), safeSessionStorage())
        if (!reload) {
          setAct('home')
          return
        }
        hardReloadFromRoot()
        // A reload that never lands must not leave the page on a word for good.
        landBy = setTimeout(() => {
          if (here.current) setAct('home')
        }, UNKNOWN_PATH_LAND_MAX_MS)
      })
    }
    return () => {
      here.current = false
      if (landBy !== undefined) clearTimeout(landBy)
    }
  }, [act, address])

  if (act === 'home') return (
    <main style={{ maxWidth: 390, padding: '0 1rem', margin: '4rem auto' }}>
      <h1>We couldn’t open that link</h1>
      <p>Check the address or ask the person who shared it for a new link.</p>
      <Link to="/" replace>Go to start</Link>
    </main>
  )
  return (
    <div className="appBareScreen" role="status" style={{ color: 'var(--text-muted)' }}>
      {UNKNOWN_PATH_WORDS}
    </div>
  )
}
