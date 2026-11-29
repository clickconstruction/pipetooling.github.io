/**
 * Tell the dev (punch list #380): what the page itself says at the press.
 *
 * The app keeps no list of open windows. A window declares itself (`role="dialog"`,
 * `aria-modal`), so the page is asked: the last one drawn is the one on top, and its title is its
 * label. The box's own window is marked `data-tell-the-dev` and never counts.
 */

export const TELL_THE_DEV_MARK = 'data-tell-the-dev'

function text(el: Element | null | undefined): string {
  return (el?.textContent ?? '').replace(/\s+/g, ' ').trim()
}

function isShownByDefault(el: Element): boolean {
  return el.getClientRects().length > 0
}

const WINDOWS = '[aria-modal="true"], [role="dialog"], [role="alertdialog"]'

function windowName(doc: Document, top: Element): string {
  const labelledBy = top.getAttribute('aria-labelledby')
  if (labelledBy) {
    for (const id of labelledBy.split(/\s+/)) {
      const label = text(doc.getElementById(id))
      if (label) return label
    }
  }
  const label = (top.getAttribute('aria-label') ?? '').trim()
  if (label) return label
  const heading = text(top.querySelector('h1, h2, h3'))
  return heading || 'A window with no title'
}

/**
 * The tab the window stands on, by its name, or '' for a window with no tabs (finding 512). A tab declares itself
 * (`role="tab"`, `aria-selected`), as a window does. The first one lit is the window's own row: a row of tabs
 * inside a pane comes after it. A tab of a window drawn inside this one is that window's, never this one's.
 */
function windowTab(top: Element, isShown: (el: Element) => boolean): string {
  for (const tab of top.querySelectorAll('[role="tab"][aria-selected="true"]')) {
    if (tab.closest(WINDOWS) !== top || !isShown(tab)) continue
    const name = (tab.getAttribute('aria-label') ?? '').trim() || text(tab)
    if (name) return name
  }
  return ''
}

/**
 * The title of the window on top, or null with none open. A window that has tabs says the one it stands on too:
 * *Edit Job, Documents tab*. A note written over a job's window named the page behind it and the window, and not
 * which of the window's seven tabs the person was looking at.
 */
export function openWindowTitle(doc: Document, isShown: (el: Element) => boolean = isShownByDefault): string | null {
  const windows = [...doc.querySelectorAll(WINDOWS)].filter((el) => !el.closest(`[${TELL_THE_DEV_MARK}]`) && isShown(el))
  const top = windows[windows.length - 1]
  if (!top) return null
  const name = windowName(doc, top)
  const tab = windowTab(top, isShown)
  return tab ? `${name}, ${tab} tab` : name
}
