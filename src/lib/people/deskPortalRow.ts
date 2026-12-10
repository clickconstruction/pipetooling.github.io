/**
 * The Person Desk's Portal row, as words (finding 1100). The row used to read *On · Copy the link* for a sub who had
 * never been given a page, while the globe's window said *No portal link yet*. It now reads the same state the globe
 * reads and says each one: no link yet, on, off, or still loading. Pure.
 */
import type { PortalGlobeInitialState } from '../portal/portalLinkState'

export type DeskPortalRow = {
  /** The chip, or null while the state loads. */
  chip: { tone: 'blue' | 'red' | 'gray'; words: string } | null
  words: string
  /** Whether the row offers **Create their link**: only where no link was ever made. */
  offersCreate: boolean
}

/** The press that makes the first link, named as the globe's window names it. */
export const DESK_PORTAL_CREATE = 'Create their link'

export function deskPortalRow(state: PortalGlobeInitialState | null): DeskPortalRow {
  if (state == null) return { chip: null, words: 'Loading…', offersCreate: false }
  if (state === 'unminted') return { chip: { tone: 'gray', words: 'No link yet' }, words: 'Nobody has been given their page.', offersCreate: true }
  if (state === 'off') return { chip: { tone: 'red', words: 'Off' }, words: 'Nobody can open their page — the globe turns it back on', offersCreate: false }
  return { chip: { tone: 'blue', words: 'On' }, words: 'Copy the link or manage it from the globe', offersCreate: false }
}
