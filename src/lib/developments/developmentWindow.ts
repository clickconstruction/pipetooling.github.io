/**
 * The Development window (the owner, 2026-11-28, over the Bid Board: *click to open that development
 * in a nearly full screen modal, and click further to bring me to the developments page*).
 *
 * A read-first look, not the page in a window. The page keeps marks in the address, opens a dozen
 * windows of its own and reads the clock, the costs and the trips. The window makes the page's one
 * read (`fetchDevelopmentPage`) and hands its rows to the page's own kernels, so the two cannot read
 * a site differently: the head, the count tiles, Jobs & bids and History. Nothing in it writes. What
 * the page adds with reads of its own (the money, the plans, the photos, the trips) is one press
 * away, on the page.
 *
 * This file is the window's rules: who may ask for it, the words on its presses, the address of its
 * door and which of its four faces to draw. It reads nothing heavy, since the Bid Board's press and
 * the Bid window import it. `developmentLook.ts` builds what the window draws from the rows.
 */
import { bidDevelopmentName, type BidWithDevelopment } from '../bids/bidBoardDevelopment'
import { DEVELOPMENT_NOT_HERE_WORDS } from './readDoor'

/** What a press hands the door: the development, and its name for the head while the read is out. */
export type DevelopmentWindowAsk = { id: string; name: string }

/** The ask for a bid's development, or null for a bid with none: such a bid draws no press. */
export function developmentWindowAskFor(bid: BidWithDevelopment): DevelopmentWindowAsk | null {
  const id = bid.development?.id
  const name = bidDevelopmentName(bid)
  return id && name ? { id, name } : null
}

/** The page's name, as the Glossary and the app's own links write it. */
export const DEVELOPMENT_PAGE_NAME = 'Development page'

/** The window's one press that leaves it. */
export const DEVELOPMENT_PAGE_PRESS = `Open the ${DEVELOPMENT_PAGE_NAME}`

/** Where that press goes. */
export function developmentPageHref(developmentId: string): string {
  return `/developments/${developmentId}`
}

/** What the house line says when a pointer rests on it, on the Bid Board and in the Bid window. */
export function developmentLineTitle(name: string): string {
  return `Open ${name}: its bids and jobs, the counts and what changed last`
}

/** The name a house line gives the click log and a screen reader: it never names the site. */
export const DEVELOPMENT_LINE_LABEL = 'Open the development in a window'

/** The click log's key for a house line that opens the window (`data-nav`). */
export const DEVELOPMENT_LINE_NAV = 'development-window'

/**
 * A house line that is a link (the Pipeline's) keeps its address: a plain press opens the window, and
 * a press that asks for a new tab or a new window (a modifier key, the middle button) goes to the page.
 */
export function isPlainPress(e: { button?: number; metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean; altKey?: boolean }): boolean {
  return (e.button ?? 0) === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey
}

/**
 * The Bid window opens from the Development page too. There its house line names the page already
 * under it, so the press closes the Bid window and opens nothing.
 */
export function isOnDevelopmentPage(pathname: string, developmentId: string): boolean {
  return pathname.replace(/\/+$/, '') === developmentPageHref(developmentId)
}

/**
 * Above the dock (700). Under the job chip's hover card (770), which the Jobs & bids table draws, and
 * far under the Job form, the Job window and the Bid window (1000 to 1010), so a bid or a job pressed
 * inside it opens on top and closing that lands back here.
 */
export const DEVELOPMENT_WINDOW_Z = 750

// ---- the four faces ---------------------------------------------------------------------------

/** While the read is out. The page's own words. */
export const DEVELOPMENT_WINDOW_READING_WORDS = 'Reading the site…'

/** A development this reader may not read. One idea a sentence, and it names the next step. */
export function developmentClosedWords(name: string): string {
  return `${name} does not open for you. It may have been deleted, or your role may not read it. Ask the office to check.`
}

/** A development with no bid and no job in it. `EmptyState` draws the page's press after it. */
export function developmentEmptyWords(name: string): { main: string; tail: string } {
  return { main: `Nothing in ${name} yet.`, tail: 'shows how a bid or a job is put in it.' }
}

const errorCode = (e: unknown): string => (typeof e === 'object' && e !== null && typeof (e as { code?: unknown }).code === 'string' ? (e as { code: string }).code : '')
// Read to sort the failure, never to show it: the window's words for a failure come from `formatErrorMessage`.
const errorMessage = (e: unknown): string => (typeof e === 'object' && e !== null && typeof (e as { message?: unknown }).message === 'string' ? (e as { message: string }).message : '')

/**
 * True when the read failed because this reader may not read the development: the row did not come
 * (row policies hide it, or it is gone), or the database refused. Any other failure is a read that
 * failed, and the window draws its reason with a way to try again.
 */
export function isDevelopmentClosedError(e: unknown): boolean {
  const message = errorMessage(e)
  if (message.includes(DEVELOPMENT_NOT_HERE_WORDS)) return true
  const code = errorCode(e)
  return code === '42501' || code === 'PGRST301' || /permission denied|not allowed|forbidden/i.test(message)
}

export type DevelopmentWindowFace = 'reading' | 'closed' | 'failed' | 'empty' | 'look'

/** Which face the window draws. A failure wins over rows already read; an empty site is its own face. */
export function developmentWindowFace(state: { failed: boolean; closed: boolean; look: { empty: boolean } | null }): DevelopmentWindowFace {
  if (state.closed) return 'closed'
  if (state.failed) return 'failed'
  if (!state.look) return 'reading'
  return state.look.empty ? 'empty' : 'look'
}

/**
 * Whether the head draws the chip **Secrecy is on** (punch list #439, finding 22): the development's page has drawn it
 * since v2.8847, and the window said nothing of a site's secrecy. For whoever reads the block on the page, the office
 * and an estimator, while the site's secrecy is on. Never on the closed face, which says only that the development
 * does not open. The chip is no press: the block it names is on the page, behind the window's one press.
 */
export function developmentWindowSecrecyChip(state: { canRead: boolean; on: boolean; face: DevelopmentWindowFace }): boolean {
  return state.canRead && state.on && state.face !== 'closed'
}
