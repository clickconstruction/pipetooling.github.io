import type { CSSProperties } from 'react'

/**
 * The count a header link wears on the top-right corner of its word: Messages (v2.5762) and, since
 * punch list #363, Jobs. The link's text is wrapped in a relative span for it.
 */
export const NAV_BADGE_STYLE: CSSProperties = {
  position: 'absolute',
  top: '-0.55rem',
  right: '-0.9rem',
  display: 'inline-block',
  minWidth: '1.25rem',
  padding: '0 0.35rem',
  borderRadius: 999,
  border: '2px solid var(--surface)',
  // v2.6151: a red that stays deep in both themes, as the stage bar's badge keeps its amber. The text token
  // `--text-red-700` turns `#f87171` in dark, where the white count read 2.77:1.
  background: '#b91c1c',
  color: 'white',
  fontSize: '0.72rem',
  fontWeight: 700,
  lineHeight: '1.25rem',
  textAlign: 'center',
  pointerEvents: 'none',
}

/** A count as a pill says it: the number, or 99+ past ninety-nine. */
export function navBadgeWords(count: number): string {
  return count > 99 ? '99+' : String(count)
}

/** The pill's side with its ring, in px: 1.25rem of count and 2 px of ring each side. */
export const NAV_BADGE_PX = 24

/**
 * Where the pill sits on an icon press, from the press's own top-right corner (finding 472, punch list #375). On a
 * phone the Checklist count rides the gear and the Jobs count the menu button. In the corner itself (`top: 0`,
 * `right: 0`) the pill covered 64% of a 20 px mark in a 36 px press and 36% in the phone bar's 44 px press. Out past
 * the corner it covers 16% and 36%. No higher than 3 px: that is the room the phone's bar keeps above its presses.
 */
export const ICON_BADGE_PLACE = { top: -3, right: -5 } as const

/**
 * Pure: the share of a square mark, drawn in the middle of a square press, that a pill placed from the press's
 * top-right corner lies over. What `ICON_BADGE_PLACE` was picked by, and what its test holds.
 */
export function iconBadgeCovers(box: { press: number; mark: number }, place: { top: number; right: number }, pill = NAV_BADGE_PX): number {
  const markFrom = (box.press - box.mark) / 2
  const markTo = markFrom + box.mark
  const pillLeft = box.press - place.right - pill
  const pillRight = box.press - place.right
  const pillTop = place.top
  const pillBottom = place.top + pill
  const wide = Math.max(0, Math.min(markTo, pillRight) - Math.max(markFrom, pillLeft))
  const tall = Math.max(0, Math.min(markTo, pillBottom) - Math.max(markFrom, pillTop))
  return (wide * tall) / (box.mark * box.mark)
}
