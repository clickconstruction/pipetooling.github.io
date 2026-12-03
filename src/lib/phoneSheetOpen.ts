/**
 * Whether a phone sheet is on the screen (punch list #410, v2.8507). A sheet rises from the bottom of a phone and
 * keeps its last press there: **Send write-up to HR**, **Read it back**. The app's *A new version is ready* pill is
 * fixed to the bottom of the screen on a higher layer, so it sat over that press until it was answered. The pill
 * reads this store and moves to the top of the screen while a sheet is open, into the band the sheet leaves free.
 *
 * `PhoneSheet` marks itself here for as long as it is drawn as a sheet. Pure module state with a subscribe, the
 * shape of `modalStack.ts`; `useSyncExternalStore` is the React glue.
 *
 * A window that fills a phone has no free band at all (finding 351, the owner's pick of 2026-11-28). The task window
 * (`TaskWindowShell`) docks to the top and keeps its sentence and Send at its foot. The On site tab's sheet (`Sheet` in
 * `OnSiteSheet.tsx`) takes the whole room with the keys up. A thread (`ThreadWindow`) is the whole screen. At the
 * bottom the pill covered each one's last press, and at the top it covered the task window's title and its ×
 * (finding 348's trade). Each marks itself here as such a window, a second count beside the sheets', and the pill
 * waits: it is not drawn while one is open and shows at the bottom the moment the last one closes. The cost is that a
 * person who keeps a thread open on a phone is not told of a new version until they close it.
 *
 * Since v2.9297 the plain notice on a page inside the Layout is a line above the app's bar (`updateLine.ts`), which
 * covers nothing and so neither moves nor waits. The stands here are the pill's alone: on a page with no Layout, and
 * for the warning over typed words and *Updating…* everywhere.
 */

let open = 0
let windows = 0
const listeners = new Set<() => void>()

function tell(): void {
  for (const cb of listeners) cb()
}

/** A sheet is on the screen from this call until the returned function is called. Calling it twice counts once. */
export function markPhoneSheetOpen(): () => void {
  open += 1
  tell()
  let closed = false
  return () => {
    if (closed) return
    closed = true
    open = Math.max(0, open - 1)
    tell()
  }
}

export function isPhoneSheetOpen(): boolean {
  return open > 0
}

/** A window that fills a phone is on the screen from this call until the returned function is called. Calling it twice counts once. */
export function markPhoneWindowOpen(): () => void {
  windows += 1
  tell()
  let closed = false
  return () => {
    if (closed) return
    closed = true
    windows = Math.max(0, windows - 1)
    tell()
  }
}

export function isPhoneWindowOpen(): boolean {
  return windows > 0
}

export function subscribePhoneSheetOpen(cb: () => void): () => void {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

/** The room a sheet leaves at the top of a phone: it is never taller than 85% of the screen. */
export const UPDATE_PILL_TOP = 'calc(var(--app-top-chrome, 0px) + 0.5rem)'
export const UPDATE_PILL_BOTTOM = '1rem'

/**
 * Pure: where the *A new version is ready* pill is pinned. At the bottom of the screen, as it always was. At the top
 * while a phone sheet is open, so the sheet's bottom press stays free.
 */
export function updatePillPlace(sheetOpen: boolean): { top: string } | { bottom: string } {
  return sheetOpen ? { top: UPDATE_PILL_TOP } : { bottom: UPDATE_PILL_BOTTOM }
}

export type UpdatePillStand = 'bottom' | 'top' | 'wait'

/**
 * Pure: where the pill stands, or that it waits. A window that fills a phone wins over a sheet opened on it, since
 * the window still holds the top. `held` is a pill the person is in the middle of answering, the warning over typed
 * words or *Updating…*: that one never goes from under their hand, and stands where it would with no such window.
 *
 * `pageHeld` is a phone whose page is held still, which is while any window is open (`bodyScrollLock.ts`). Only three
 * windows mark themselves above, and some 670 files draw one by hand: a tall one stands its last press where the pill
 * is (the Contract library's list, a signed paper's **Open the PDF**, findings 408 and 440). So on a phone the pill
 * waits for any window to close (picked on the default, run 10). A sheet keeps its own rule, since it leaves the top
 * free. The cost is the one a thread already has: with a window open on a phone, a new version is not told until it
 * closes.
 */
export function updatePillStands(input: { sheetOpen: boolean; windowOpen: boolean; pageHeld?: boolean; held?: boolean; signing?: boolean }): UpdatePillStand {
  // A paper open to be signed (finding 836, `updatePillSigningHold.ts`), or the skim's answer bar up (finding 865):
  // the pill waits on that page at every width.
  if (input.signing && !input.held) return 'wait'
  if (input.windowOpen && !input.held) return 'wait'
  if (input.sheetOpen) return 'top'
  if (input.pageHeld && !input.held) return 'wait'
  return 'bottom'
}

/** Test seam: the store is module state. */
export function resetPhoneSheetOpenForTests(): void {
  open = 0
  windows = 0
  listeners.clear()
}
