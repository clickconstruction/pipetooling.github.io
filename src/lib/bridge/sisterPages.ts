/**
 * The Bridge's sister pages (punch list #463, step 1): the pages that share one row of tabs, in the row's order.
 *
 * Each page keeps its own address and its own door. The row draws a tab for every page the login may open, lights the
 * one the address names, and on a phone drops *The* so the row stays one line. The app's bar reads the same list to
 * keep the Bridge's mark lit on every one of them.
 *
 * A later step adds a page by adding its row here, in its place: *The Console* with its first screen (this card's
 * step 3). *The Scoreboard* is second (punch list #466, step 3), by the owner's answer to that card's call 2.
 * Nothing else in the row names a page.
 *
 * Pure: no React, no supabase.
 */
import type { UserRole } from '../../types/userRole'
import { BRIDGE_PATH } from '../devBridgeLanding'
import { isOwnerOrDev } from '../doorRoles'
import { canOpenScoreboard, SCOREBOARD_PATH } from '../scoreboard/scoreboardAccess'
import type { ScoreboardPill } from '../scoreboard/scoreboardMonths'
import { canOpenPunchList, PUNCH_LIST_PATH } from '../todos/punchListAccess'

export type SisterPageKey = 'bridge' | 'scoreboard' | 'punch-list'

export interface SisterPage {
  key: SisterPageKey
  /** The tab's words at a desk, and the page's name for a screen reader at every width. */
  label: string
  /** The page's own address. A tab is a link to it. */
  path: string
  /** The page's own door, the same line that gates the page. A tab the login cannot open is not drawn. */
  canOpen: (role: UserRole | null | undefined) => boolean
}

/** The row, in order. */
export const SISTER_PAGES: readonly SisterPage[] = [
  { key: 'bridge', label: 'The Bridge', path: BRIDGE_PATH, canOpen: isOwnerOrDev },
  { key: 'scoreboard', label: 'The Scoreboard', path: SCOREBOARD_PATH, canOpen: canOpenScoreboard },
  { key: 'punch-list', label: 'The Punch list', path: PUNCH_LIST_PATH, canOpen: canOpenPunchList },
]

/** What a screen reader calls the row. */
export const SISTER_TABS_NAME = 'The Bridge and its sister pages'

/** A phone's shorter words for a tab: the label without its leading *The*. */
export function sisterPhoneLabel(label: string): string {
  return label.replace(/^The\s+/, '')
}

/** The page an address is on, or null: the page's own path, or anything under it. A pathname holds no query and no hash. */
export function sisterPageAt(pathname: string): SisterPage | null {
  const at = pathname.toLowerCase()
  return SISTER_PAGES.find((p) => at === p.path || at.startsWith(`${p.path}/`)) ?? null
}

/** Whether the app's bar lights the Bridge's mark: on every sister page. */
export function isSisterPath(pathname: string): boolean {
  return sisterPageAt(pathname) != null
}

export interface SisterTab {
  key: SisterPageKey
  /** The words drawn on the tab. */
  label: string
  /** The page's whole name, read by a screen reader whatever the tab draws. */
  name: string
  path: string
  /** The open page's tab. */
  lit: boolean
  /** A small value the tab carries beside its words: our place on *The Scoreboard* (punch list #466, step 4). Null on a tab with none. */
  pill: ScoreboardPill | null
}

/**
 * The row for one login at one address: the pages they may open, in order, with the open one lit. `scoreboardPill` is
 * our place, dated when it is last month's, and rides The Scoreboard's tab on every sister page.
 */
export function sisterTabsFor(input: { role: UserRole | null | undefined; pathname: string; phone: boolean; scoreboardPill?: ScoreboardPill | null }): SisterTab[] {
  const open = sisterPageAt(input.pathname)
  return SISTER_PAGES.filter((p) => p.canOpen(input.role)).map((p) => ({
    key: p.key,
    label: input.phone ? sisterPhoneLabel(p.label) : p.label,
    name: p.label,
    path: p.path,
    lit: p.key === open?.key,
    pill: p.key === 'scoreboard' ? (input.scoreboardPill ?? null) : null,
  }))
}
