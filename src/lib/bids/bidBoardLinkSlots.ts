/**
 * The Bid Board's Links column, each link in its own place (punch list #306). The column drew an icon only for a
 * link the bid has and centred what it drew, so the folder on one row sat where the plans icon sat on the next, and
 * the photos icon moved with them. Every link kind now has a fixed slot, in one order, so an icon is always found in
 * the same spot down the column: Photos first (the tab draws it), then these four. A kind the bid has none of leaves
 * its slot empty here, and the tab draws a grey icon there that opens the bid's Files window (`bidFilesWindow.ts`);
 * a second link of a kind (a second CountTooling project) follows the slots.
 */
import type { CSSProperties } from 'react'

export type BoardLinkKind = 'folder' | 'plans' | 'count' | 'submission'

/** The slots after Photos, left to right. */
export const BOARD_LINK_ORDER: readonly BoardLinkKind[] = ['folder', 'plans', 'count', 'submission']

/** How many slots the row holds, the photos slot counted when it is drawn. */
export function boardLinkSlotCount(withPhotos: boolean): number {
  return BOARD_LINK_ORDER.length + (withPhotos ? 1 : 0)
}

/**
 * The bid's links laid into the fixed slots: the first link of each kind in its slot (null where the bid has none),
 * and every further link of a kind after them, in the order given.
 */
export function boardLinkSlots<L extends { kind: BoardLinkKind }>(links: readonly L[]): { slots: Array<L | null>; extra: L[] } {
  const slots: Array<L | null> = BOARD_LINK_ORDER.map(() => null)
  const extra: L[] = []
  for (const link of links) {
    const at = BOARD_LINK_ORDER.indexOf(link.kind)
    if (at >= 0 && slots[at] == null) slots[at] = link
    else extra.push(link)
  }
  return { slots, extra }
}

/** A slot's width: a full touch target on a phone card, the icon's own room in the desk's table. */
export const BOARD_SLOT_PX = { touch: 44, desk: 28 } as const

/**
 * The row of slots. In the desk's table it is as wide as its slots, so the column lines up down the page. On a phone
 * card the row is a grid of that many columns, each 44 px at most, and never wider than the card: seven slots are
 * 308 px, and a 320 px phone leaves a card 293 (finding 506: the job's pair of v2.8882 pushed the page 15 px
 * sideways there). On such a phone every slot gives up about 2 px and keeps its place. A link past the slots takes
 * the next line of the same grid.
 */
export function boardSlotRowStyle(slotCount: number, touch: boolean): CSSProperties {
  if (!touch) return { display: 'inline-flex', alignItems: 'center', flexWrap: 'wrap', width: slotCount * BOARD_SLOT_PX.desk }
  return { display: 'grid', gridTemplateColumns: `repeat(${slotCount}, minmax(0, ${BOARD_SLOT_PX.touch}px))`, alignItems: 'center', width: slotCount * BOARD_SLOT_PX.touch, maxWidth: '100%' }
}

/** One slot. On a phone card it fills its column of the row's grid, so it narrows with the card. */
export function boardSlotBoxStyle(touch: boolean): CSSProperties {
  if (!touch) return { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: 'none', width: BOARD_SLOT_PX.desk, minHeight: 24 }
  return { display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: 0, minHeight: 40 }
}

/**
 * The box round the chips and the row. On a phone card it takes the card's width, so the row's *never wider than the
 * card* has a width to measure against: inside a box that shrinks to its content the row would measure against itself.
 */
export function boardLinksClusterStyle(touch: boolean): CSSProperties {
  return { display: touch ? 'flex' : 'inline-flex', flexDirection: 'column', alignItems: touch ? 'flex-start' : 'center', gap: '0.25rem' }
}
