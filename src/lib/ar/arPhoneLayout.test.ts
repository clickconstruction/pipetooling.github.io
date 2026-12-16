import { describe, expect, it } from 'vitest'
import { arHeadLayout, RETAINAGE_CARD, RETAINAGE_CARD_DOORS_ROW, RETAINAGE_CARD_LIST } from './arPhoneLayout'

describe('arHeadLayout', () => {
  it('leaves the wide head as it was: one row, nothing reordered', () => {
    const wide = arHeadLayout(false)
    expect(wide.row).toEqual({ gap: '1rem' })
    expect(wide.title).toEqual({})
    expect(wide.summary).toEqual({})
    expect(wide.close).toEqual({})
  })

  it('wraps the narrow head so no press is pushed past the edge', () => {
    expect(arHeadLayout(true).row.flexWrap).toBe('wrap')
  })

  it('puts Close on the title’s line, the presses after it and the summary last on its own line', () => {
    const narrow = arHeadLayout(true)
    // A press between them carries no order of its own, which is 0.
    expect(narrow.close.order).toBe(narrow.title.order)
    expect(Number(narrow.close.order)).toBeLessThan(0)
    expect(Number(narrow.summary.order)).toBeGreaterThan(0)
    expect(narrow.summary.flex).toBe('1 1 100%')
  })
})

describe('the Retainage held cards', () => {
  it('hold a card to the band’s width', () => {
    expect(RETAINAGE_CARD_LIST.gridTemplateColumns).toBe('minmax(0, 1fr)')
    expect(RETAINAGE_CARD.gridTemplateColumns).toBe('minmax(0, 1fr)')
    expect(RETAINAGE_CARD.minWidth).toBe(0)
  })

  it('let the presses drop under the age line', () => {
    expect(RETAINAGE_CARD_DOORS_ROW.flexWrap).toBe('wrap')
  })
})
