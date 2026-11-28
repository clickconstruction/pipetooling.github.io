/**
 * The door to the Development window: any screen asks, and the one host in the Layout answers. A
 * list of listeners and nothing else, as `paintedMapDoor.ts` is, so the Bid window can ask from above
 * the providers the window itself needs under it (the Bid window and the Job window open from it).
 */
import { developmentPageHref, isOnDevelopmentPage, isPlainPress, type DevelopmentWindowAsk } from './developmentWindow'

type AskListener = (ask: DevelopmentWindowAsk) => void

const listeners = new Set<AskListener>()

/** The host listens here. The function it gets back stops the listening. */
export function onDevelopmentWindowAsk(listener: AskListener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Open a development's window. `false` when no host is listening, so a caller can go to the page instead. */
export function openDevelopmentWindow(ask: DevelopmentWindowAsk): boolean {
  if (listeners.size === 0) return false
  for (const l of listeners) l(ask)
  return true
}

type LinkPress = { button?: number; metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean; altKey?: boolean; stopPropagation: () => void; preventDefault: () => void }

/**
 * The click of a house line that is a link to the page (a Pipeline row's). The row under it never
 * hears the click. A plain press opens the window and the link does not go; a press for a new tab,
 * or a press with no host listening, is left to the link, which goes to the page.
 */
export function developmentLinkPress(ask: DevelopmentWindowAsk): (e: LinkPress) => void {
  return (e) => {
    e.stopPropagation()
    if (isPlainPress(e) && openDevelopmentWindow(ask)) e.preventDefault()
  }
}

/**
 * The house line inside a window that stands above the Development window: the Bid window's and the
 * Job window's. The caller closes its own window first, then calls this. On the development's own
 * page the line names the page already under that window, so closing was the whole press. Otherwise
 * the Development window opens, or with no host listening the press goes to the page.
 */
export function openDevelopmentFromWindow(ask: DevelopmentWindowAsk, pathname: string, goToPage: (href: string) => void): void {
  if (isOnDevelopmentPage(pathname, ask.id)) return
  if (!openDevelopmentWindow(ask)) goToPage(developmentPageHref(ask.id))
}
