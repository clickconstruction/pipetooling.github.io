/**
 * The layout a draft estimate's line items share (Impact on cost on a change order).
 *
 * Two facts live here so a screen cannot drift from them: the two chips that add a line are one box, and one
 * line item is told from the next by a rule.
 */

/** A thumb's height on a phone, and the chip's own height past it. */
export const CO_PROMPT_CHIP_PHONE_HEIGHT = 44
export const CO_PROMPT_CHIP_HEIGHT = 34

export type CoPromptChipBox = {
  display: 'inline-flex'
  alignItems: 'center'
  justifyContent: 'center'
  boxSizing: 'border-box'
  minHeight: number
  padding: string
  lineHeight: number
  whiteSpace: 'nowrap'
}

/**
 * The box of *+ Added work* and *− Credit / removed work*. The height is set, not left to the words: a plus
 * and a minus sign are drawn from different fonts on some phones, and the padding around each gave two chips
 * of two heights side by side.
 */
export function coPromptChipBox(narrow: boolean): CoPromptChipBox {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxSizing: 'border-box',
    minHeight: narrow ? CO_PROMPT_CHIP_PHONE_HEIGHT : CO_PROMPT_CHIP_HEIGHT,
    padding: '0 1rem',
    lineHeight: 1.2,
    whiteSpace: 'nowrap',
  }
}

export type DraftLineRowGap = { marginBottom: string; paddingBottom: string; borderBottom: string }

/**
 * The room and the rule under one line item. A line item is three rows of boxes on a phone (its name, its
 * count and price, its description), and with the same gap between items as inside one, nothing said where
 * an item ended.
 */
export function draftLineRowGap(): DraftLineRowGap {
  return { marginBottom: '0.85rem', paddingBottom: '0.85rem', borderBottom: '1px solid var(--border-rule)' }
}
