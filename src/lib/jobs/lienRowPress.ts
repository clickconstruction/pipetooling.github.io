/**
 * The one press size on the Lien desk's To do list, on a computer (punch list #460, step A; the owner's words of
 * 2026-11-30: *I don't like how the sizes of everything looks different*).
 *
 * Until then a row's press was as wide as its words, 66 to 185 px on one page, a group head's press and a folded
 * row's were a smaller type with their own padding, and a row's second way out was a third size of button. Twelve
 * sizes were counted on the mock-up's drawing of the page.
 *
 * Here: every press on the list is one width and at least one height, a row's and a head's alike, and its words wrap
 * inside it. A row's second way out (*Take back…*, a row's other doors) is words in the link colour, never a second
 * button. A phone keeps its own column (`lienPhonePress.ts`). Pure.
 */

/** The width of every press on a computer's To do list, and of the column a row keeps for it. */
export const LIEN_ROW_PRESS_WIDTH_PX = 172

/** The height of every press on a computer's To do list: room for two lines of words, so a press with long words is no taller than one with short. */
export const LIEN_ROW_PRESS_MIN_HEIGHT_PX = 42

/** What a press of the list measures, whether it fills (a row's act) or is outlined (a head's, a row with no act of the viewer's). */
export function lienRowPressBox(): { width: number; minHeight: number; fontSize: string; padding: string; whiteSpace: 'normal'; textAlign: 'center'; lineHeight: number } {
  return { width: LIEN_ROW_PRESS_WIDTH_PX, minHeight: LIEN_ROW_PRESS_MIN_HEIGHT_PX, fontSize: '0.8125rem', padding: '5px 10px', whiteSpace: 'normal', textAlign: 'center', lineHeight: 1.2 }
}

/** A row's second way out on a computer: words in the link colour, the size of the fold's own link. */
export function lienRowQuietBox(): { fontSize: string; fontWeight: number; padding: string } {
  return { fontSize: '0.78rem', fontWeight: 600, padding: '2px 0' }
}
