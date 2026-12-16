import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { MONEYFILL_WEEK_ARROW } from './moneyfillWeekArrows'
import { PHONE_PRESS_FLOOR_VAR } from './phonePressFloor'

describe('Moneyfill’s week arrows (finding 961)', () => {
  it('take a fingertip both ways on a phone, from the screen’s own floor', () => {
    for (const side of [MONEYFILL_WEEK_ARROW.minWidth, MONEYFILL_WEEK_ARROW.minHeight]) {
      expect(side).toBe(`max(0px, var(${PHONE_PRESS_FLOOR_VAR}, 0px))`)
    }
  })

  it('set no floor at a desk, where the floor is unset and the padding sizes the box', () => {
    expect(String(MONEYFILL_WEEK_ARROW.minWidth)).toContain('max(0px')
    expect(Object.keys(MONEYFILL_WEEK_ARROW).sort()).toEqual(['minHeight', 'minWidth'])
  })

  it('are worn by both arrows on the page, and by nothing else that shares their style', () => {
    const page = readFileSync(resolve(__dirname, '../pages/Moneyfill.tsx'), 'utf8')
    const worn = page.split('\n').filter((line) => line.includes('style={weekArrowStyle}'))
    expect(worn).toHaveLength(2)
    expect(worn[0]).toContain('aria-label="Previous week"')
    expect(worn[1]).toContain('aria-label="Next week"')
  })
})
