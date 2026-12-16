/**
 * A new tab for a PDF, opened in the press itself (finding 624, a walk of 2026-11-30). A signed copy's **Open the
 * PDF** asks a function for a short-lived link and then opens it. A browser lets a press open a tab, and holds back
 * one opened later, after the answer came: Safari's pop-up blocker does, and so did the walk's browser. Nothing drew,
 * no file was saved and the page said nothing.
 *
 * So the tab is opened empty at the press, before anything is awaited, and pointed at the link when it comes. When
 * the browser holds even that back, the caller says so and draws the link as a press of its own, which a browser
 * never holds back. The tab is cut off from the page that opened it before it goes anywhere.
 *
 * The empty tab says a paper is coming (finding 750, a look of 2026-12-01). On a phone it stood white with an empty
 * address bar until the link came, which took eight seconds or more on a slow day, and read as a press that had
 * gone nowhere. So it carries a title and two lines of words until it is pointed at the link.
 */

/** A tab held open for a link that is still being asked for. */
export type HeldPdfWindow = {
  /** False when the browser held the tab back. */
  opened: boolean
  /** Point the tab at the link. False when there is no tab to point, so the caller offers the link itself. */
  go: (url: string) => boolean
  /** Close the tab: the ask was refused, or its answer was a file and no tab is needed. */
  close: () => void
}

export const PDF_WINDOW_WORDS = {
  opened: 'The PDF opened in a new tab.',
  heldBack: 'Your browser held the new tab back.',
  /** The link's own press, drawn beside `heldBack`. */
  openHere: 'Open the PDF here',
  /** What the held tab says while the link is asked for: its title and its first line. */
  coming: 'Opening the PDF…',
  /** The line under it. */
  comingLead: 'It can take a few seconds. This page changes by itself when the PDF is ready.',
} as const

/**
 * Say in the held tab that a paper is coming. The tab is an empty page of our own until it is pointed at the link,
 * so its words are written straight onto it: a title for the tab's strip, and two lines in the middle of the page.
 * It follows the device's light or dark by itself and sets no colour. Never throws: a browser that refuses the write
 * leaves the tab empty, as it was.
 */
function sayComing(tab: Window): void {
  try {
    const doc = tab.document
    doc.title = PDF_WINDOW_WORDS.coming
    doc.documentElement.lang = 'en'
    doc.documentElement.style.colorScheme = 'light dark'
    // Without this a phone lays the page out a desktop wide, and the words are too small to read.
    const viewport = doc.createElement('meta')
    viewport.name = 'viewport'
    viewport.content = 'width=device-width, initial-scale=1'
    doc.head?.appendChild(viewport)
    const body = doc.body ?? doc.documentElement.appendChild(doc.createElement('body'))
    body.style.cssText = 'margin:0;min-height:100vh;display:grid;place-content:center;gap:0.5rem;padding:1.5rem;box-sizing:border-box;font-family:system-ui,sans-serif;text-align:center'
    const first = doc.createElement('p')
    first.setAttribute('role', 'status')
    first.style.cssText = 'margin:0;font-size:1.25rem;font-weight:700'
    first.textContent = PDF_WINDOW_WORDS.coming
    const lead = doc.createElement('p')
    lead.style.cssText = 'margin:0;font-size:1rem;max-width:26rem'
    lead.textContent = PDF_WINDOW_WORDS.comingLead
    body.replaceChildren(first, lead)
  } catch {
    // The tab stays empty.
  }
}

/** Open an empty tab now, in the press. `opener` is the browser's own `window.open`, a parameter for the tests. */
export function holdPdfWindow(opener: (url: string, target: string) => Window | null = (url, target) => window.open(url, target)): HeldPdfWindow {
  let tab: Window | null = null
  try {
    tab = opener('', '_blank')
  } catch {
    tab = null
  }
  if (tab) {
    try {
      // The tab never reaches back to the page that opened it.
      tab.opener = null
    } catch {
      // A browser that refuses the write leaves it as it was.
    }
    sayComing(tab)
  }
  return {
    opened: tab != null,
    go(url) {
      if (!tab || tab.closed) return false
      try {
        tab.location.replace(url)
        return true
      } catch {
        return false
      }
    },
    close() {
      try {
        tab?.close()
      } catch {
        // Nothing to close.
      }
    },
  }
}
