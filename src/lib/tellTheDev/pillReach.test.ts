import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PILL_AIR_PX, PILL_HEIGHT_PX, PILL_INSET_PX, PILL_REACH_PX, PILL_REACH_VAR, footPadWithPillReach, pillFloats, pillReachCss } from './pillReach'

const css = readFileSync('src/index.css', 'utf8')

describe('the Tell the dev pill’s reach (finding 411)', () => {
  it('floats at a desk with the switch on and someone signed in, and nowhere else', () => {
    expect(pillFloats({ fixMode: true, signedIn: true, isMobile: false })).toBe(true)
    expect(pillFloats({ fixMode: true, signedIn: true, isMobile: true })).toBe(false)
    expect(pillFloats({ fixMode: false, signedIn: true, isMobile: false })).toBe(false)
    expect(pillFloats({ fixMode: true, signedIn: false, isMobile: false })).toBe(false)
  })

  it('reaches past the pill’s own top, with a little air', () => {
    expect(PILL_REACH_PX).toBe(PILL_INSET_PX + PILL_HEIGHT_PX + PILL_AIR_PX)
    expect(PILL_REACH_PX).toBeGreaterThan(PILL_INSET_PX + PILL_HEIGHT_PX)
    expect(pillReachCss(true)).toBe(`${PILL_REACH_PX}px`)
    expect(pillReachCss(false)).toBeNull()
  })

  it('adds the reach to a pad that stands on a mode’s foot bar, and nothing with no pill', () => {
    expect(footPadWithPillReach('calc(60px + 1px)')).toBe(`calc(calc(60px + 1px) + var(${PILL_REACH_VAR}, 0px))`)
  })

  it('the page’s foot pad is at least the reach, and its own pad with no pill', () => {
    const rule = css.match(/\n\.appMain \{[^}]*\}/)?.[0] ?? ''
    expect(rule).toContain(`padding-bottom: max(var(--app-main-pad), var(${PILL_REACH_VAR}, 0px));`)
  })

  it('the pad does not print', () => {
    const print = css.match(/@media print \{\s*:root \{\s*--tell-the-dev-reach: 0px !important;\s*\}\s*\}/)
    expect(print).not.toBeNull()
  })
})
