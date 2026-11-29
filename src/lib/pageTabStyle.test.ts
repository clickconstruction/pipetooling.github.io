import { describe, expect, it } from 'vitest'
import { pageTabStyle } from './pageTabStyle'

describe('pageTabStyle', () => {
  it('at a desk a tab is as it was: 6 px of line and 6 px of padding above and below, and no floor', () => {
    const tab = pageTabStyle(false)
    expect(tab.padding).toBe('6px 1.5rem')
    expect(tab.borderTop).toBe('6px solid transparent')
    expect(tab.borderBottom).toBe('6px solid transparent')
    expect(tab.minHeight).toBeUndefined()
    expect(pageTabStyle(true, false)).toEqual(pageTabStyle(true))
  })

  it('on a phone a tab stands a fingertip tall (finding 463: Documents’ Agreements tab was 42 px at 375 px)', () => {
    expect(pageTabStyle(false, true)).toEqual({ ...pageTabStyle(false), minHeight: 44, boxSizing: 'border-box' })
    expect(pageTabStyle(true, true).backgroundColor).toBe('#2563eb')
  })
})
