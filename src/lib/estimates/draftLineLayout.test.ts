import { describe, expect, it } from 'vitest'
import { CO_PROMPT_CHIP_PHONE_HEIGHT, coPromptChipBox, draftLineRowGap } from './draftLineLayout'

describe('coPromptChipBox', () => {
  it('is a thumb tall on a phone', () => {
    expect(coPromptChipBox(true).minHeight).toBe(44)
    expect(CO_PROMPT_CHIP_PHONE_HEIGHT).toBe(44)
  })
  it('sets its height itself, with no padding above or below the words to differ by', () => {
    for (const narrow of [true, false]) {
      const box = coPromptChipBox(narrow)
      expect(box.padding.startsWith('0 ')).toBe(true)
      expect(box.alignItems).toBe('center')
      expect(box.boxSizing).toBe('border-box')
    }
  })
  it('is one box for both chips: the same call answers the same box', () => {
    expect(coPromptChipBox(true)).toEqual(coPromptChipBox(true))
    expect(coPromptChipBox(false).minHeight).toBeLessThan(coPromptChipBox(true).minHeight)
  })
})

describe('draftLineRowGap', () => {
  it('draws a rule under a line item, with room on both sides of it', () => {
    const gap = draftLineRowGap()
    expect(gap.borderBottom).toContain('var(--border-rule)')
    expect(gap.paddingBottom).toBe(gap.marginBottom)
  })
})
