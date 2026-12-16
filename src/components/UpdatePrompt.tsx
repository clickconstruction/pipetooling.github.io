import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useLocation } from 'react-router-dom'
import { shouldResurfaceUpdatePill } from '../lib/updatePillResurface'
import { isPhoneSheetOpen, isPhoneWindowOpen, subscribePhoneSheetOpen, updatePillPlace, updatePillStands } from '../lib/phoneSheetOpen'
import { isUpdatePillHeldForSigning, subscribeUpdatePillSigningHold } from '../lib/updatePillSigningHold'
import { isBodyScrollLockHeld, subscribeBodyScrollLock } from '../lib/bodyScrollLock'
import { useNarrowViewport640 } from '../hooks/useNarrowViewport640'
import {
  IDLE_HIDDEN_MIN_MS,
  decideAutoReload,
  decideReloadLanding,
  isDialogOpen,
  isEditableFocused,
  msSinceLastAutoReload,
  recordAutoReload,
  routeMoveKey,
  type AutoReloadMoment,
} from '../lib/autoReload'
import { inFlightWriteCount, subscribeUnsavedWork, unsavedHoldCount } from '../lib/unsavedWork'
import { pageHoldsTypedText } from '../lib/typedText'
import { pageTourDeps, startTypedTextTour, type TypedTour } from '../lib/typedTextTour'
import {
  UPDATE_PILL_WARNED_PRESS_MIN_HEIGHT,
  UPDATE_PILL_WARNED_TOP,
  updatePillIgnoresPress,
  updatePillPress,
  updatePillSide,
  updatePillStake,
  updatePillView,
  type UpdatePillStake,
  type UpdatePillSide,
  type UpdatePillWarn,
} from '../lib/updatePillWarn'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../lib/deadPress'
import {
  UPDATE_LINE_ATTR,
  isUpdateLineMounted,
  isUpdateLineUp,
  publishUpdateLine,
  setUpdateLinePresses,
  subscribeUpdateLine,
  updateSurfaces,
} from '../lib/updateLine'
import { registerSW } from 'virtual:pwa-register'

/** Long-lived tabs poll for a new deploy this often. */
const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000
/** Extra check when a hidden tab becomes visible again (phones left open), throttled. */
const VISIBILITY_CHECK_MIN_GAP_MS = 15 * 60 * 1000

const INTERACTION_EVENTS = ['pointerdown', 'keydown', 'touchstart', 'wheel'] as const
/** v2.3741: while an update waits, a visible tab is checked for the idle moment this often. */
const IDLE_CHECK_INTERVAL_MS = 60 * 1000

function sessionStorageOrNull(): Storage | null {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null
  } catch {
    return null
  }
}

/**
 * A reload that has been started and has not landed: the pill's press or a quiet moment's
 * decision. `land` reads it for the second look (`decideReloadLanding`).
 */
type PendingReload = {
  asked: boolean
  decidedAt: number
  touched: boolean
  lastWriteCount: number
  writeSettledAt: number | null
}

/**
 * One `controllerchange` listener for the page's life, added before `registerSW` adds
 * workbox-window's. The plugin's prompt mode reloads on every worker change once an update has
 * been announced (`controlling` with `isUpdate`, true for any page that loaded under a worker),
 * with no look at what the page is doing, in this tab and in every other open tab. While this
 * component knows of an update it takes the event and stops it there, so the second look owns
 * every reload. A page with no update known (a first install claiming it) is left to workbox.
 */
let workerChangeTaker: (() => boolean) | null = null
let workerChangeOwned = false
function ownWorkerChanges(): void {
  if (workerChangeOwned) return
  try {
    navigator.serviceWorker.addEventListener('controllerchange', (event) => {
      if (workerChangeTaker?.()) event.stopImmediatePropagation()
    })
    workerChangeOwned = true
  } catch {
    // serviceWorker API unavailable: nothing changes workers, the fallback timer still reloads
  }
}

/**
 * Owns the service-worker registration (prompt mode). When a new build's SW reaches
 * the waiting state, the app reloads itself at a quiet moment (v2.3740: first paint
 * before any interaction; a route change — a new page or a new `?tab=` (v2.4214) — with no
 * modal open and no field focused; idle —
 * hidden five minutes or untouched half an hour (v2.3741) — with nothing unsaved and no write
 * in flight; the decision lives in src/lib/autoReload.ts) and otherwise shows the persistent "new
 * version" notice: a line above the app's bar where a Layout is mounted (v2.9297, `updateLine.ts`, drawn by the
 * Layout's `UpdateLine`), and the pill drawn here everywhere else; Reload posts SKIP_WAITING (listener in src/sw.ts) and this component reloads
 * the page once the new SW takes control. An automatic reload looks a second time at that
 * moment (`decideReloadLanding`): a write in flight is waited out, and a touch, a dialog, a
 * focused field or an unsaved hold hands it back to the pill. Words someone typed and has not
 * sent hold it at both looks (v2.8499, `pageHoldsTypedText`). The pill's own Reload is the
 * person's press, and over typed words it warns first: the page walks through each place they
 * typed (`typedTextTour.ts`) and the press becomes **Reload anyway** (`updatePillWarn.ts`). Also polls registration.update()
 * so tabs left open discover deploys.
 */
export function UpdatePrompt() {
  const [needRefresh, setNeedRefresh] = useState(false)
  const [updating, setUpdating] = useState(false)
  /** v2.3740: an automatic reload is in flight — the pill reads "Updating…" with no buttons. */
  const [autoUpdating, setAutoUpdating] = useState(false)
  /** v2.8499: the pill over typed words: showing what was typed, then offering **Reload anyway**. */
  const [warn, setWarn] = useState<UpdatePillWarn>('ready')
  /** What the warning names, set at the press that raised it: typed words, or a form's answers (finding 557). */
  const [stake, setStake] = useState<UpdatePillStake>('typed')
  const tourRef = useRef<TypedTour | null>(null)
  /** When the warning took the pill's place. A press right behind it is a double press's second half. */
  const warnedAtRef = useRef<number | null>(null)
  /** The warned pill goes to the top of the screen while a place being shown is under its foot. */
  const [pillSide, setPillSide] = useState<UpdatePillSide>('bottom')
  const pillRef = useRef<HTMLDivElement | null>(null)
  const updateSWRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null)
  /** v2.1007: a dismissed pill re-surfaces on route navigation (throttled) while an update waits. */
  const updateWaitingRef = useRef(false)
  const dismissedAtRef = useRef<number | null>(null)
  const loadedAtRef = useRef(Date.now())
  const interactedRef = useRef(false)
  const lastInteractionAtRef = useRef(Date.now())
  const hiddenAtRef = useRef<number | null>(null)
  const reloadingRef = useRef(false)
  const pendingRef = useRef<PendingReload | null>(null)
  const landTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  /** The new worker controls this page: a reload from here on needs no wait. */
  const workerTookOverRef = useRef(false)
  const { pathname, search } = useLocation()
  // A phone sheet keeps its last press at the bottom of the screen, so the pill moves to the top while one is open (v2.8507).
  const sheetOpen = useSyncExternalStore(subscribePhoneSheetOpen, isPhoneSheetOpen, () => false)
  // A window that fills a phone leaves no band free, top or foot, so the pill waits until it closes (finding 351).
  const windowOpen = useSyncExternalStore(subscribePhoneSheetOpen, isPhoneWindowOpen, () => false)
  // Finding 836: a paper open to be signed on a public signing page. The pill waits until it is signed or the page is left.
  const signing = useSyncExternalStore(subscribeUpdatePillSigningHold, isUpdatePillHeldForSigning, () => false)
  // Any other window on a phone holds the page still while it is open, and may stand its last press where the pill is:
  // there the pill waits too (findings 408 and 440). At a desk a window leaves the foot of the screen free.
  const phone = useNarrowViewport640()
  const pageHeld = useSyncExternalStore(subscribeBodyScrollLock, isBodyScrollLockHeld, () => false) && phone
  /** v2.4214: a move is a new page or a new `?tab=` — a tab switch is a quiet moment too. */
  const moveKey = routeMoveKey(pathname, search)

  /**
   * The second look, asked whenever the pending reload could fire or something it reads
   * changed: the worker took over, the fallback ran out, a write began or came back, a touch.
   */
  const land = useCallback(() => {
    const pending = pendingRef.current
    if (!pending) return
    if (landTimerRef.current !== undefined) clearTimeout(landTimerRef.current)
    landTimerRef.current = undefined
    const now = Date.now()
    const landing = decideReloadLanding({
      asked: pending.asked,
      workerTookOver: workerTookOverRef.current,
      msSinceDecision: now - pending.decidedAt,
      touchedSinceDecision: pending.touched,
      typedText: pageHoldsTypedText(),
      editableFocused: isEditableFocused(document),
      dialogOpen: isDialogOpen(document),
      unsavedHolds: unsavedHoldCount(),
      inFlightWrites: inFlightWriteCount(),
      msSinceWriteSettled: pending.writeSettledAt == null ? null : now - pending.writeSettledAt,
    })
    if (landing.act === 'reload') {
      pendingRef.current = null
      // The loop guard's stamp lands with the reload, so a stood-down decision leaves none.
      if (!pending.asked) recordAutoReload(now, sessionStorageOrNull())
      window.location.reload()
      return
    }
    if (landing.act === 'stand-down') {
      pendingRef.current = null
      reloadingRef.current = false
      setAutoUpdating(false)
      setNeedRefresh(true)
      return
    }
    landTimerRef.current = setTimeout(land, landing.lookAgainInMs)
  }, [])

  /** Start a reload: post SKIP_WAITING and let `land` fire it. `asked` is the pill's own press. */
  const applyUpdate = useCallback(
    (asked: boolean) => {
      if (reloadingRef.current) return
      reloadingRef.current = true
      pendingRef.current = {
        asked,
        decidedAt: Date.now(),
        touched: false,
        lastWriteCount: inFlightWriteCount(),
        writeSettledAt: null,
      }
      void updateSWRef.current?.()
      land()
    },
    [land],
  )

  // What the second look reads can change under it: a write begins or comes back, a hold is
  // taken or released. Each change asks again.
  useEffect(() => {
    const unsubscribe = subscribeUnsavedWork(() => {
      const pending = pendingRef.current
      if (!pending) return
      const writes = inFlightWriteCount()
      if (writes === 0 && pending.lastWriteCount > 0) pending.writeSettledAt = Date.now()
      pending.lastWriteCount = writes
      land()
    })
    return () => {
      unsubscribe()
      if (landTimerRef.current !== undefined) clearTimeout(landTimerRef.current)
    }
  }, [land])

  /** Reload now if this moment is quiet; true when a reload was started. */
  const tryAutoReload = useCallback(
    (moment: AutoReloadMoment, idle?: { hiddenForMs?: number; idleForMs?: number }): boolean => {
      if (reloadingRef.current) return true
      const now = Date.now()
      const storage = sessionStorageOrNull()
      const decision = decideAutoReload({
        moment,
        updateWaiting: updateWaitingRef.current,
        framed: typeof window !== 'undefined' && window.self !== window.top,
        interacted: interactedRef.current,
        msSinceLoad: now - loadedAtRef.current,
        typedText: pageHoldsTypedText(),
        editableFocused: isEditableFocused(document),
        dialogOpen: isDialogOpen(document),
        unsavedHolds: unsavedHoldCount(),
        inFlightWrites: inFlightWriteCount(),
        msSinceLastAutoReload: msSinceLastAutoReload(now, storage),
        msSinceDismissed: dismissedAtRef.current == null ? null : now - dismissedAtRef.current,
        hiddenForMs: idle?.hiddenForMs,
        idleForMs: idle?.idleForMs,
      })
      if (!decision.reload) return false
      setAutoUpdating(true)
      setNeedRefresh(true)
      applyUpdate(false)
      return true
    },
    [applyUpdate],
  )

  /** Ends the walk through what was typed and puts the pill back as it was. */
  const endWarning = useCallback(() => {
    tourRef.current?.stop()
    tourRef.current = null
    setWarn('ready')
    setPillSide('bottom')
  }, [])
  useEffect(() => () => tourRef.current?.stop(), [])

  /** The pill's first button: **Reload**, or **Reload anyway** once the walk has shown what goes. */
  const pressReload = useCallback(() => {
    const typed = pageHoldsTypedText()
    const press = updatePillPress(warn, typed, unsavedHoldCount() > 0)
    if (press === 'nothing') return
    if (press === 'show') {
      setStake(updatePillStake(typed))
      // Each stop's places, once the page has landed on them, say where the pill may sit: never over
      // the words it warns about.
      const tour = startTypedTextTour({
        ...pageTourDeps(),
        onStop: (places) =>
          setPillSide(
            updatePillSide(
              places.map((place) => place.getBoundingClientRect()),
              window.innerHeight,
            ),
          ),
      })
      tourRef.current = tour
      warnedAtRef.current = Date.now()
      setWarn('showing')
      void tour.done.then((end) => {
        if (tourRef.current !== tour) return
        tourRef.current = null
        if (end !== 'stopped') setWarn('shown')
      })
      return
    }
    tourRef.current = null
    setUpdating(true)
    applyUpdate(true)
  }, [warn, applyUpdate])

  /** **Not now**: the notice goes, the warning with it, and nothing reloads. */
  const pressNotNow = useCallback(() => {
    if (updatePillIgnoresPress(warn, warnedAtRef.current == null ? null : Date.now() - warnedAtRef.current)) return
    endWarning()
    dismissedAtRef.current = Date.now()
    setNeedRefresh(false)
  }, [warn, endWarning])

  // Any touch on the page ends the first-paint window, and stands down an automatic reload
  // that was decided and has not landed (capture phase: before the press's own handler runs).
  // A touch off the pill also ends its warning: the person went back to their words.
  useEffect(() => {
    const mark = (event: Event) => {
      const target = event.target
      // The line above the bar is the notice too: a double press's second half lands on it, where the first did.
      const onNotice =
        (target instanceof Node && pillRef.current?.contains(target)) ||
        (target instanceof Element && target.closest(`[${UPDATE_LINE_ATTR}]`) != null)
      if (!onNotice) endWarning()
      interactedRef.current = true
      lastInteractionAtRef.current = Date.now()
      const pending = pendingRef.current
      if (pending && !pending.asked && !pending.touched) {
        pending.touched = true
        land()
      }
    }
    for (const ev of INTERACTION_EVENTS) window.addEventListener(ev, mark, { capture: true, passive: true })
    return () => {
      for (const ev of INTERACTION_EVENTS) window.removeEventListener(ev, mark, { capture: true })
    }
  }, [land, endWarning])

  // v2.3741, the idle moment: a tab hidden five minutes reloads while hidden (timers are
  // throttled there, so the check is generous) or the instant it comes back; a visible tab
  // untouched half an hour reloads on the minute check. Both only while an update waits.
  useEffect(() => {
    let hiddenTimer: ReturnType<typeof setTimeout> | undefined
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = Date.now()
        if (hiddenTimer !== undefined) clearTimeout(hiddenTimer)
        hiddenTimer = setTimeout(() => {
          const at = hiddenAtRef.current
          if (at != null && updateWaitingRef.current) tryAutoReload('idle', { hiddenForMs: Date.now() - at })
        }, IDLE_HIDDEN_MIN_MS + 1000)
        return
      }
      if (hiddenTimer !== undefined) clearTimeout(hiddenTimer)
      hiddenTimer = undefined
      const at = hiddenAtRef.current
      hiddenAtRef.current = null
      if (at != null && updateWaitingRef.current) tryAutoReload('idle', { hiddenForMs: Date.now() - at })
    }
    document.addEventListener('visibilitychange', onVisibility)
    const minute = setInterval(() => {
      if (!updateWaitingRef.current || document.visibilityState !== 'visible') return
      tryAutoReload('idle', { idleForMs: Date.now() - lastInteractionAtRef.current })
    }, IDLE_CHECK_INTERVAL_MS)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      if (hiddenTimer !== undefined) clearTimeout(hiddenTimer)
      clearInterval(minute)
    }
  }, [tryAutoReload])

  // Route change (a page or a tab): a quiet moment between tasks — reload if nothing is
  // open, else the dismissed pill re-surfaces (throttled).
  const firstRouteRef = useRef(true)
  useEffect(() => {
    if (firstRouteRef.current) {
      firstRouteRef.current = false
      return
    }
    if (!updateWaitingRef.current) return
    if (tryAutoReload('route-change')) return
    if (
      shouldResurfaceUpdatePill({
        updateWaiting: updateWaitingRef.current,
        dismissedAtMs: dismissedAtRef.current,
        nowMs: Date.now(),
      })
    ) {
      dismissedAtRef.current = null
      setNeedRefresh(true)
    }
  }, [moveKey, tryAutoReload])

  useEffect(() => {
    let intervalId: ReturnType<typeof setInterval> | undefined
    let onVisible: (() => void) | undefined
    let lastCheck = Date.now()

    // A worker change while an update is known here is this component's to act on. With a
    // reload pending it is the moment to look again. With none (another tab took the update,
    // or this one stood down) nothing reloads: the pill and the next quiet moment have it.
    ownWorkerChanges()
    const takeWorkerChange = () => {
      if (!updateWaitingRef.current && !pendingRef.current) return false
      workerTookOverRef.current = true
      land()
      return true
    }
    workerChangeTaker = takeWorkerChange

    updateSWRef.current = registerSW({
      immediate: true,
      onNeedRefresh() {
        updateWaitingRef.current = true
        // A newer worker is waiting: the one that took over before is not the build to land on.
        workerTookOverRef.current = false
        if (tryAutoReload('first-paint')) return
        setNeedRefresh(true)
      },
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return
        const check = () => {
          lastCheck = Date.now()
          registration.update().catch(() => {
            // Offline or transient network failure — next tick retries
          })
        }
        intervalId = setInterval(check, UPDATE_CHECK_INTERVAL_MS)
        onVisible = () => {
          if (document.visibilityState === 'visible' && Date.now() - lastCheck > VISIBILITY_CHECK_MIN_GAP_MS) {
            check()
          }
        }
        document.addEventListener('visibilitychange', onVisible)
      },
    })

    return () => {
      if (workerChangeTaker === takeWorkerChange) workerChangeTaker = null
      if (intervalId !== undefined) clearInterval(intervalId)
      if (onVisible) document.removeEventListener('visibilitychange', onVisible)
    }
    // registerSW runs once per mount; tryAutoReload and land are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const view = updatePillView(warn, stake)
  // The line above the app's bar (v2.9297): where a Layout is mounted the plain notice is its line, in the page's
  // flow, and the pill here is drawn only for the warning and *Updating…* (`updateSurfaces`).
  const lineMounted = useSyncExternalStore(subscribeUpdateLine, isUpdateLineMounted, () => false)
  const lineUp = useSyncExternalStore(subscribeUpdateLine, isUpdateLineUp, () => false)
  const surfaces = updateSurfaces({
    shown: needRefresh,
    // v2.2772: a framed page (Settings → What customers see renders the public pages in iframes)
    // never shows the notice — the top window owns the reload.
    framed: typeof window !== 'undefined' && window.self !== window.top,
    lineMounted,
    warned: view.warned,
    autoUpdating,
    lineUp,
  })
  // A layout effect, so the line and the pill change places in one paint.
  useLayoutEffect(() => {
    publishUpdateLine({ show: surfaces.line, updating: surfaces.line !== 'none' && updating })
  }, [surfaces.line, updating])
  useEffect(() => () => publishUpdateLine({ show: 'none', updating: false }), [])
  useEffect(() => setUpdateLinePresses({ reload: pressReload, notNow: pressNotNow }), [pressReload, pressNotNow])

  if (!surfaces.pill) return null
  // The warning over typed words and *Updating…* are a pill the person is in the middle of: those never wait.
  const stands = updatePillStands({ sheetOpen, windowOpen, pageHeld, signing, held: view.warned || autoUpdating })
  if (stands === 'wait') return null

  return (
    <div
      role="status"
      data-update-pill={stands}
      style={{
        position: 'fixed',
        ...updatePillPlace(stands === 'top'),
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 9998,
        display: 'flex',
        alignItems: 'center',
        gap: '0.75rem',
        maxWidth: '92vw',
        padding: '0.5rem 0.625rem 0.5rem 1rem',
        borderRadius: '9999px',
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        boxShadow: '0 4px 12px rgba(0,0,0,0.18)',
        // The warning is a longer line: it takes a row of its own and the presses sit under it.
        ...(view.warned && !autoUpdating
          ? // `max-content`: a box fixed at `left: 50%` is otherwise fitted to half the screen, and a phone stacks it three deep.
            { flexWrap: 'wrap', justifyContent: 'flex-end', rowGap: '0.375rem', borderRadius: '1rem', padding: '0.625rem 0.75rem 0.625rem 1rem', width: 'max-content' }
          : null),
        // While a place being shown is under the pill's foot, the warned pill sits at the top instead. Last, so it
        // wins over wherever the pill is otherwise pinned.
        ...(view.warned && !autoUpdating && pillSide === 'top' ? { top: UPDATE_PILL_WARNED_TOP, bottom: 'auto' } : null),
      }}
      ref={pillRef}
    >
      <span
        style={{
          fontSize: '0.875rem',
          color: 'var(--text-base)',
          whiteSpace: 'nowrap',
          ...(view.warned && !autoUpdating ? { flex: '1 1 100%', whiteSpace: 'normal' } : null),
        }}
      >
        {autoUpdating ? 'Updating to the newest version…' : view.words}
      </span>
      {autoUpdating ? null : (
        <>
          <button
            type="button"
            disabled={updating}
            // Dead while the walk shows what was typed. Not `disabled`: the press keeps its focus, so a
            // keyboard's next key still lands on the pill.
            aria-disabled={view.pressDead || undefined}
            onClick={pressReload}
            style={{
              padding: '0.375rem 1rem',
              borderRadius: '9999px',
              border: 'none',
              background: view.pressDead ? DEAD_PRESS_FILL : '#f97316',
              color: view.pressDead ? DEAD_PRESS_TEXT : '#ffffff',
              fontSize: '0.875rem',
              fontWeight: 600,
              cursor: updating || view.pressDead ? 'default' : 'pointer',
              opacity: updating ? 0.7 : 1,
              whiteSpace: 'nowrap',
              ...(view.warned ? { minHeight: UPDATE_PILL_WARNED_PRESS_MIN_HEIGHT } : null),
            }}
          >
            {updating ? 'Updating…' : view.press}
          </button>
          <button
            type="button"
            onClick={pressNotNow}
            aria-label="Dismiss update notice until the next deploy"
            style={{
              padding: '0.375rem 0.5rem',
              border: 'none',
              background: 'none',
              color: 'var(--text-muted)',
              fontSize: '0.8125rem',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              ...(view.warned ? { minHeight: UPDATE_PILL_WARNED_PRESS_MIN_HEIGHT } : null),
            }}
          >
            Not now
          </button>
        </>
      )}
    </div>
  )
}
