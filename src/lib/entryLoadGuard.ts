/**
 * The page whose own script did not come (finding 767, punch list #471).
 *
 * A client deploy takes the old build's hashed files away. A page handed the old build's `index.html` in that
 * minute asks for `assets/index-<hash>.js`, is answered 404, and stays white: no words, and none of the app's
 * code running to mend it. `RouteChunkBoundary` and `main.tsx` mend a page chunk lost later, but they are in
 * the script that did not come.
 *
 * So the mend is a small script written into `index.html` itself, between the two `entry-load-guard` marks. It
 * hears the failed file, draws words, and loads the page again from the network by the same road as
 * `hardReloadFromRoot`: the worker and the caches ended, the page kept for `index.html` to put back, and the
 * site's root asked for with a mark no kept copy can answer. It tries at once, then after a wait that grows,
 * `ENTRY_LOAD_WAITS_MS.length` times inside `ENTRY_LOAD_TRIES_HELD_MS`, and then stops on words and a press.
 * It never reloads by itself while the browser says it is offline, inside a frame, or with nowhere to count.
 *
 * This file holds what that script and the app must agree on. The script cannot import it, since it runs when
 * no module did, so `entryLoadGuard.test.ts` reads the script out of `index.html`, holds its values equal to
 * these and runs it against a made-up page.
 */
import { PUBLIC_PAGE_LOADING_WORDS, PUBLIC_PAGE_LOST_WORDS, PUBLIC_PAGE_OFFLINE_WORDS, PUBLIC_PAGE_TRY_AGAIN } from './publicPageLoad'

/** sessionStorage key: how many times this tab has loaded the page again for a lost script, and when it last did. */
export const ENTRY_LOAD_TRIES_KEY = 'pipetooling-entry-load-tries'

/** How long each try waits before it leaves. The first goes at once. One try for each wait. */
export const ENTRY_LOAD_WAITS_MS: readonly number[] = [0, 3_000, 8_000, 20_000]

/** A count older than this is forgotten, so a second bad deploy an hour on gets its own tries. */
export const ENTRY_LOAD_TRIES_HELD_MS = 180_000

/** The words the script draws. A public page's own, so a signer reads one set of words either way. */
export const ENTRY_LOAD_WORDS = {
  loading: PUBLIC_PAGE_LOADING_WORDS,
  lost: PUBLIC_PAGE_LOST_WORDS,
  offline: PUBLIC_PAGE_OFFLINE_WORDS,
  tryAgain: PUBLIC_PAGE_TRY_AGAIN,
} as const

/** The two marks in `index.html` the script sits between. */
export const ENTRY_LOAD_GUARD_START = '// entry-load-guard:start'
export const ENTRY_LOAD_GUARD_END = '// entry-load-guard:end'

declare global {
  interface Window {
    /** True once the app's own code has run. From then on a lost file is the app's to mend, not `index.html`'s. */
    __entryLoaded?: boolean
  }
}

/**
 * The app's own code has run: every file the page needed to start came. Tells the script in `index.html` to
 * stand down and forgets its count, so the next lost script starts from the first try. Called once, by `main.tsx`.
 */
export function entryLoaded(
  win: { __entryLoaded?: boolean } | undefined = typeof window !== 'undefined' ? window : undefined,
  storage: Pick<Storage, 'removeItem'> | null | undefined = safeSessionStorage(),
): void {
  if (win) win.__entryLoaded = true
  try {
    storage?.removeItem(ENTRY_LOAD_TRIES_KEY)
  } catch {
    // storage unavailable: the count runs out by itself
  }
}

function safeSessionStorage(): Storage | null {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null
  } catch {
    return null
  }
}
