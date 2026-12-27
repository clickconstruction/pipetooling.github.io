import { describe, expect, it } from 'vitest'
import { PAY_WINDOW_CLOSE, PAY_WINDOW_PHONE_CSS } from './payWindowPhone'

describe('the pay windows on a phone', () => {
  it('stands every window’s × a fingertip wide, and only on a phone (punch list #524)', () => {
    expect(PAY_WINDOW_CLOSE).toBe('[data-pay-window] button[aria-label="Close"]')
    const rule = `${PAY_WINDOW_CLOSE} { min-width: 44px; }`
    expect(PAY_WINDOW_PHONE_CSS).toContain(rule)
    // The rule sits inside a phone's width, so a desk takes nothing from it.
    const before = PAY_WINDOW_PHONE_CSS.slice(0, PAY_WINDOW_PHONE_CSS.indexOf(rule))
    const lastMedia = before.lastIndexOf('@media (max-width: 640px) {')
    expect(lastMedia).toBeGreaterThan(-1)
    const between = before.slice(lastMedia + '@media (max-width: 640px) {'.length)
    const opens = (between.match(/{/g) ?? []).length
    const closes = (between.match(/}/g) ?? []).length
    expect(opens).toBe(closes)
  })
})
