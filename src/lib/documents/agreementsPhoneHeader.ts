/**
 * Documents → Signatures → Agreements, the header on a phone (the owner's go of 2026-12-01: "Build it now"). About
 * fourteen rows of presses stood above the first agreement on a phone. The header is five rows there: the page's tabs
 * as one row, the pills as one row, the find box with one filters press, **Send a paper** with *Code* and **More**,
 * and one line that says in words what the list shows. The chips for kind, state and sort stand in one sheet. Nothing
 * is removed and every value is the one the page already kept. A computer's header is as it was.
 *
 * Pure: the words and the count. The rows are `DocumentsAgreementsTab.tsx`.
 */
import type { CSSProperties } from 'react'
import type { KindPick, StatePick } from './agreementsLedger'

export const AGREEMENTS_PHONE_WORDS = {
  filters: 'Filters',
  /** The sheet the filters press and **Change** open. */
  sheetTitle: 'What the list shows',
  kind: 'Kind',
  state: 'State',
  done: 'Done',
  more: 'More',
  moreTitle: 'More for agreements',
  change: 'Change',
  /** The signing code's press, shortened beside **Send a paper**. Its full name is what a screen reader says. */
  code: 'Code',
} as const

/**
 * A sheet's body (finding 773): the chips and presses ran to the screen's edge while the title stood 1rem in. The
 * body keeps the title's gutter on both sides, and scrolls inside the sheet when its presses are taller than the room.
 */
export const AGREEMENTS_SHEET_BODY: CSSProperties = { display: 'grid', padding: '0.75rem 1rem', overflowY: 'auto', minHeight: 0 }

/** The picks the list opens on: every kind, sent and signed, newest first. */
export const AGREEMENTS_OPENING_PICKS: { kind: KindPick; state: StatePick; byAddress: boolean } = { kind: 'all', state: 'live', byAddress: false }

/** How many of the three picks are away from what the list opens on: the number the filters press shows. */
export function agreementsFiltersOn(picks: { kind: KindPick; state: StatePick; byAddress: boolean }): number {
  return (picks.kind !== AGREEMENTS_OPENING_PICKS.kind ? 1 : 0) + (picks.state !== AGREEMENTS_OPENING_PICKS.state ? 1 : 0) + (picks.byAddress !== AGREEMENTS_OPENING_PICKS.byAddress ? 1 : 0)
}

/** The filters press: *Filters*, or *Filters · 2* when two are on. */
export function agreementsFiltersLabel(on: number): string {
  return on > 0 ? `${AGREEMENTS_PHONE_WORDS.filters} · ${on}` : AGREEMENTS_PHONE_WORDS.filters
}

/** The same press as a screen reader says it: *Filters, 2 on*, or *Filters, none on*. */
export function agreementsFiltersName(on: number): string {
  return `${AGREEMENTS_PHONE_WORDS.filters}, ${on > 0 ? on : 'none'} on`
}

/**
 * The one line over the list: *70 agreements · Sent and signed · Newest first*. A kind other than every kind is
 * named too, *12 agreements · Warranties · Signed · By address*. `count` is the list's own count words, or '' while
 * the list has not read, when the line says the picks alone.
 */
export function agreementsListLine(input: { count: string; kindLabel: string | null; stateLabel: string; sortLabel: string }): string {
  return [input.count, input.kindLabel, input.stateLabel, input.sortLabel].filter((part): part is string => !!part && part.trim() !== '').join(' · ')
}
