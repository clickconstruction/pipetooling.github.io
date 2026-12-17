/**
 * Holds the browser's Back and Forward while a save is out (punch list #517, PR 3). Labor and the Cover Letter save
 * about a second after the last key and drop that save when the tab closes, so *Back to board* waits for them. The
 * browser's Back closes the same tab, so it has to wait too.
 *
 * A pop cannot be refused, so it is undone: the listener keeps the event from the router and goes back to the entry
 * the page is on. It must be added before the router's own, so `main.tsx` installs it before the app draws. Asking to
 * go first with `capture` does not work: Chrome calls the window's popstate listeners in the order they were added,
 * though jsdom honors the flag.
 */
let holding: { idx: number; onHeld: () => void } | null = null

/** The router marks each entry with its place in the history. */
const entryIndex = (state: unknown): number | null => {
  const idx = (state as { idx?: unknown } | null)?.idx
  return typeof idx === 'number' ? idx : null
}

function pop(e: PopStateEvent) {
  const to = entryIndex(e.state)
  if (!holding || to == null || to === holding.idx) return
  e.stopImmediatePropagation()
  window.history.go(holding.idx - to)
  holding.onHeld()
}

/** Once, before the router is drawn. Adding the same listener twice adds it once. */
export function installHoldBack(): void {
  window.addEventListener('popstate', pop)
}

/** Hold the page on the entry it is on. Answers the release. */
export function holdBack(onHeld: () => void): () => void {
  const idx = entryIndex(window.history.state)
  if (idx == null) return () => {}
  const mine = { idx, onHeld }
  holding = mine
  return () => {
    if (holding === mine) holding = null
  }
}

/**
 * Add an entry whose way back the page places itself, so the browser's own scroll for the old entry never lands after
 * ours. The mode belongs to the entry, so the old one is set just before the push and the new one is set back just
 * after.
 */
export function pushKeepingScroll(push: () => void): void {
  window.history.scrollRestoration = 'manual'
  push()
  window.history.scrollRestoration = 'auto'
}
