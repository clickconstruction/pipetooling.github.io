/**
 * An address this copy of the app does not know (finding 762, punch list #471).
 *
 * The service worker answers every page load with its own kept copy of the app. A copy kept from before a page
 * existed does not know that page's address. Until now it sent every unknown address to the app's start, which
 * for a signed-out phone is the sign-in page, and the address was lost: someone who scanned a signing code was
 * asked to sign in. A second scan worked, because the first one had started the update.
 *
 * So an unknown address first asks whether a newer build is out. If one is, the page loads the same address
 * again from the network, once, and the newer build draws it. If none is, the address is unknown to every
 * build and the page goes to the app's start as before. `UnknownPath` draws what this decides.
 *
 * A copy kept from before this file existed is not reached by it: that copy runs first. Such a phone is mended
 * by its next update, or by an address its copy already hands to the network.
 */

/** sessionStorage key: the last unknown address this tab loaded again, and when. */
export const UNKNOWN_PATH_TRIED_KEY = 'pipetooling-unknown-path-tried'

/** One reload for an address inside this long. After the reload the newest build has it or no build does. */
export const UNKNOWN_PATH_TRIED_HELD_MS = 10 * 60_000

/**
 * localStorage key: the last address the newest build itself did not know, and when. A page that came from the
 * network with no worker in charge is the newest build, so an address unknown there is unknown to every build.
 */
export const UNKNOWN_PATH_NO_BUILD_KEY = 'pipetooling-unknown-path-no-build'

/**
 * How long that holds. A build lands many times a day, so without it a dead address someone opens every morning,
 * such as an old bookmark, would find a newer build out and reload the whole app every time.
 */
export const UNKNOWN_PATH_NO_BUILD_HELD_MS = 24 * 60 * 60_000

/** How long the ask for a newer build may take. It is one small request, so a longer wait is a signal too weak to reload on. */
export const UNKNOWN_PATH_ASK_MAX_MS = 8_000

/** How long a started reload may take to leave the page before the page gives up and goes to the app's start. */
export const UNKNOWN_PATH_LAND_MAX_MS = 10_000

/** What the page says while it asks and while it reloads. A public page's own loading word. */
export const UNKNOWN_PATH_WORDS = 'Loading…'

export type UnknownPathFacts = {
  /** A service worker answered this page load, so the app on screen may be an older kept copy. */
  workerControls: boolean
  /** The page is inside a frame (a sealed lens frame, a preview). */
  framed: boolean
  /** The browser says there is no network. */
  offline: boolean
  /** The page holds words someone typed and has not sent. */
  typedText: boolean
  /** This address was already loaded again inside `UNKNOWN_PATH_TRIED_HELD_MS`, or the newest build did not know it inside `UNKNOWN_PATH_NO_BUILD_HELD_MS`. */
  tried: boolean
}

/**
 * What an unknown address does first. `ask` only when a newer build could know it and a reload is safe:
 *
 *   - with no worker in charge the page came from the network, so this is the newest build already;
 *   - a frame never reloads itself onto the site's root;
 *   - offline there is nothing to ask and nothing to reload from;
 *   - the app never reloads itself over words someone typed;
 *   - and an address tried once is not tried again, so an address no build knows cannot loop, in this tab for ten
 *     minutes and on this device for a day once the newest build itself did not know it.
 */
export function unknownPathFirst(facts: UnknownPathFacts): 'ask' | 'home' {
  if (!facts.workerControls || facts.framed || facts.offline || facts.typedText || facts.tried) return 'home'
  return 'ask'
}

/** What the answer decides. Only a plain yes reloads: no newer build, or no answer in time, goes to the app's start. */
export function unknownPathAfterAsk(newerBuild: boolean | null): 'reload' | 'home' {
  return newerBuild === true ? 'reload' : 'home'
}

/** The address a try is kept under. The hash is the page's own business. */
export function unknownPathAddress(place: { pathname: string; search: string }): string {
  return `${place.pathname}${place.search}`
}

type TriedStore = Pick<Storage, 'getItem' | 'setItem'>

/** A mark's key and how long it holds. */
export type UnknownPathMark = { key: string; heldMs: number }

/** This tab loaded the address again. */
export const UNKNOWN_PATH_TRIED: UnknownPathMark = { key: UNKNOWN_PATH_TRIED_KEY, heldMs: UNKNOWN_PATH_TRIED_HELD_MS }
/** The newest build itself did not know the address. */
export const UNKNOWN_PATH_NO_BUILD: UnknownPathMark = { key: UNKNOWN_PATH_NO_BUILD_KEY, heldMs: UNKNOWN_PATH_NO_BUILD_HELD_MS }

/** True when this address carries the mark inside its hold. A store that cannot be read counts as marked: with nowhere to count, nothing reloads. */
export function unknownPathTried(
  address: string,
  now: number,
  storage: Pick<Storage, 'getItem'> | null | undefined,
  mark: UnknownPathMark = UNKNOWN_PATH_TRIED,
): boolean {
  if (!storage) return true
  try {
    const kept = JSON.parse(storage.getItem(mark.key) ?? 'null') as { address?: unknown; at?: unknown } | null
    if (!kept || typeof kept.address !== 'string' || typeof kept.at !== 'number') return false
    return kept.address === address && now >= kept.at && now - kept.at < mark.heldMs
  } catch {
    return true
  }
}

/** Keeps the mark. False when it could not be kept, and then nothing reloads. */
export function markUnknownPathTried(
  address: string,
  now: number,
  storage: TriedStore | null | undefined,
  mark: UnknownPathMark = UNKNOWN_PATH_TRIED,
): boolean {
  if (!storage) return false
  try {
    storage.setItem(mark.key, JSON.stringify({ address, at: now }))
    return true
  } catch {
    return false
  }
}

/** A service worker's registration, as far as the ask reads it. */
export type RegistrationLike = {
  waiting?: unknown
  installing?: unknown
  update: () => Promise<unknown>
}

/**
 * Is a newer build out? True, false, or null when nothing answered in time.
 *
 * A worker already waiting or installing is a newer build the browser found by itself. Otherwise the browser is
 * asked to look (`update()`), which fetches the worker's own file past every cache and starts an install when
 * its bytes differ. No registration at all is a plain no. Never rejects.
 */
export async function newerBuildIsOut(
  getRegistration: () => Promise<RegistrationLike | undefined>,
  timeoutMs: number = UNKNOWN_PATH_ASK_MAX_MS,
): Promise<boolean | null> {
  const found = (registration: RegistrationLike): boolean => Boolean(registration.waiting || registration.installing)
  const ask = async (): Promise<boolean | null> => {
    const registration = await getRegistration()
    if (!registration) return false
    if (found(registration)) return true
    await registration.update()
    return found(registration)
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), timeoutMs)
  })
  try {
    return await Promise.race([ask().catch(() => null), late])
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}
