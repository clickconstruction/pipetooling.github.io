/** What the State roll's filter presses share: the chip (`RollChip`) and Everyone's Current and Lapsed switch. */

/** The line a lit filter is drawn with. A saturated status colour, so it stays literal. */
export const LIT_LINE = '#93b4f5'

/** A filter press is a thumb tall on a phone and the height of a desk control on a desk. */
export const filterHeight = (thumb: boolean): number => (thumb ? 44 : 30)
