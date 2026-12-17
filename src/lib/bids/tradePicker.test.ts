import { describe, expect, it } from 'vitest'
import { tradeMenuStart, tradeMenuStep, tradePickerView } from './tradePicker'

const P = { id: 'p', name: 'Plumbing' }
const E = { id: 'e', name: 'Electrical' }
const H = { id: 'h', name: 'HVAC' }

describe('tradePickerView', () => {
  it('draws nothing for no trades, a label for one, and a menu for two or more', () => {
    expect(tradePickerView([], 'p')).toEqual({ kind: 'none' })
    expect(tradePickerView([P], 'p')).toEqual({ kind: 'label', trade: P })
    expect(tradePickerView([P, E], 'e')).toEqual({ kind: 'menu', current: E })
    expect(tradePickerView([P, E, H, { id: 'x', name: 'Fire sprinkler' }], 'h')).toEqual({ kind: 'menu', current: H })
  })

  it('stays a menu when the trade on screen is not one of theirs, so there is a way back', () => {
    expect(tradePickerView([P], 'h')).toEqual({ kind: 'menu', current: null })
    expect(tradePickerView([P, E], '')).toEqual({ kind: 'menu', current: null })
  })
})

describe('the keys in the menu', () => {
  it('opens on the trade that is on, or the first', () => {
    expect(tradeMenuStart([P, E, H], 'h')).toBe(2)
    expect(tradeMenuStart([P, E, H], '')).toBe(0)
  })

  it('the arrows go round, Home and End jump, and any other key moves nothing', () => {
    expect([0, 1, 2].map((i) => tradeMenuStep(i, 'ArrowDown', 3))).toEqual([1, 2, 0])
    expect([0, 1, 2].map((i) => tradeMenuStep(i, 'ArrowUp', 3))).toEqual([2, 0, 1])
    expect(tradeMenuStep(1, 'Home', 3)).toBe(0)
    expect(tradeMenuStep(1, 'End', 3)).toBe(2)
    expect(tradeMenuStep(1, 'a', 3)).toBeNull()
    expect(tradeMenuStep(0, 'ArrowDown', 0)).toBeNull()
  })
})
