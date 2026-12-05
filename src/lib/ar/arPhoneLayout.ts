import type { CSSProperties } from 'react'

/**
 * The Accounts Receivable window on a phone (finding 960 of run 23's walk, punch list #165's ground).
 *
 * At 375 points the window's head was one row that could not wrap: the title, the summary, **Bank transfer
 * details**, the more menu, the legend and **Close**. The row ran past the window's edge, so **Close** and
 * the menu were out of sight. Under it each Retainage held card was a grid item with no floor on its width,
 * so the age line and the two presses pushed the card past the edge and cut the amount.
 *
 * Narrow, the head wraps: the title and **Close** on the first line, the presses on the second, the summary
 * on a line of its own. A card keeps to the band's width and its presses drop under the age line.
 * Wide, nothing changes.
 */

export type ArHeadLayout = {
  row: CSSProperties
  title: CSSProperties
  summary: CSSProperties
  close: CSSProperties
}

const NONE: CSSProperties = {}

export function arHeadLayout(narrow: boolean): ArHeadLayout {
  if (!narrow) return { row: { gap: '1rem' }, title: NONE, summary: NONE, close: NONE }
  return {
    row: { gap: '0.5rem', flexWrap: 'wrap' },
    // The title takes what is left of the first line, so Close sits at its end. The presses between
    // them in the page keep their own order, 0, and so fall on the line after.
    title: { flex: '1 1 auto', order: -1 },
    close: { order: -1 },
    // A line of its own, last: the count to match reads whole or ends in dots, never pushes a press off.
    summary: { order: 1, flex: '1 1 100%' },
  }
}

/** The list of Retainage held cards: one column that never grows past the band. */
export const RETAINAGE_CARD_LIST: CSSProperties = { gridTemplateColumns: 'minmax(0, 1fr)' }

/** One card: its rows keep to the card's width. */
export const RETAINAGE_CARD: CSSProperties = { gridTemplateColumns: 'minmax(0, 1fr)', minWidth: 0 }

/** A card's last row: the age line, and the presses under it when the two do not fit side by side. */
export const RETAINAGE_CARD_DOORS_ROW: CSSProperties = { flexWrap: 'wrap', rowGap: '0.35rem' }
