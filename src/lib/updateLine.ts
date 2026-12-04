/**
 * The update line (v2.9297): on a page inside the Layout *A new version is ready* is a line above the app's bar,
 * in the page's flow. `UpdatePrompt` owns every rule and is mounted outside the Layout, so the two meet in this
 * store. With no line mounted the pill is drawn as before. The whole account: `docs/APP_SHELL_ARCHITECTURE.md`.
 */

/** The attribute the line carries. A touch inside it is a touch on the update notice, as one on the pill is. */
export const UPDATE_LINE_ATTR = 'data-update-line'

export type UpdateLineShow =
  /** No line. */
  | 'none'
  /** The line with its words and its two presses. */
  | 'ready'
  /** The pill has the answer (the warning over typed words, or *Updating…*): the line keeps its room, its presses dead. */
  | 'kept'

export type UpdateSurfaces = {
  line: UpdateLineShow
  /** The floating pill is owed. Where it stands, or that it waits, is still `updatePillStands`. */
  pill: boolean
}

/**
 * Pure: which of the two draws the notice. The warning over typed words and *Updating…* are the pill's, and the
 * line then keeps what it had: its room if it was up, nothing if it was not. So the line comes only when a new
 * version is found or comes back, and goes only at **Not now** or the reload.
 */
export function updateSurfaces(input: {
  shown: boolean
  framed: boolean
  lineMounted: boolean
  warned: boolean
  autoUpdating: boolean
  /** The line is drawn now, before this decision. */
  lineUp: boolean
}): UpdateSurfaces {
  if (!input.shown || input.framed) return { line: 'none', pill: false }
  if (!input.lineMounted) return { line: 'none', pill: true }
  if (input.warned || input.autoUpdating) return { line: input.lineUp ? 'kept' : 'none', pill: true }
  return { line: 'ready', pill: false }
}

export type UpdateLineState = {
  show: UpdateLineShow
  /** The person pressed **Reload** and the reload has not landed: the press reads *Updating…*. */
  updating: boolean
}

export type UpdateLinePresses = { reload: () => void; notNow: () => void }

const NO_LINE: UpdateLineState = { show: 'none', updating: false }

let state: UpdateLineState = NO_LINE
let mounts = 0
let presses: UpdateLinePresses | null = null
const listeners = new Set<() => void>()

function tell(): void {
  for (const cb of listeners) cb()
}

export function subscribeUpdateLine(cb: () => void): () => void {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

/** A line's slot is on the screen from this call until the returned function is called. Calling it twice counts once. */
export function markUpdateLineMounted(): () => void {
  mounts += 1
  tell()
  let gone = false
  return () => {
    if (gone) return
    gone = true
    mounts = Math.max(0, mounts - 1)
    tell()
  }
}

export function isUpdateLineMounted(): boolean {
  return mounts > 0
}

/** What the line shows. The same object until it changes, as `useSyncExternalStore` asks. */
export function getUpdateLineState(): UpdateLineState {
  return state
}

export function isUpdateLineUp(): boolean {
  return state.show !== 'none'
}

/** `UpdatePrompt` says what the line shows. Tells its readers only when something changed. */
export function publishUpdateLine(next: UpdateLineState): void {
  if (next.show === state.show && next.updating === state.updating) return
  state = next.show === 'none' && !next.updating ? NO_LINE : { show: next.show, updating: next.updating }
  tell()
}

/** `UpdatePrompt` hands the line its two presses. Call what comes back when they are no longer good. */
export function setUpdateLinePresses(next: UpdateLinePresses): () => void {
  presses = next
  return () => {
    if (presses === next) presses = null
  }
}

/** A press on the line. With nobody behind it (no `UpdatePrompt` mounted) it does nothing. */
export function pressUpdateLine(which: keyof UpdateLinePresses): void {
  presses?.[which]()
}

/** Test seam: the store is module state. */
export function resetUpdateLineForTests(): void {
  state = NO_LINE
  mounts = 0
  presses = null
  listeners.clear()
}
