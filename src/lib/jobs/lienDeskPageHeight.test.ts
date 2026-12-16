import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { APP_MAIN_FOOT_PAD_CSS, lienDeskPageHeightCss } from './lienDeskPageHeight'

const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8')

describe('lienDeskPageHeightCss (punch list #462, step 2)', () => {
  it('takes off the main area’s foot pad in the very words index.css pads with, so the document is the window', () => {
    const rule = css.match(/\.appMain \{[^}]*\}/)?.[0] ?? ''
    expect(rule).toContain(`padding-bottom: ${APP_MAIN_FOOT_PAD_CSS};`)
    expect(lienDeskPageHeightCss(161)).toBe(`calc(100dvh - 161px - var(--app-bottom-chrome, 0px) - ${APP_MAIN_FOOT_PAD_CSS})`)
  })

  it('reads the pill’s reach, so a login with the pill up loses 64 px and one without loses the page’s own pad', () => {
    expect(APP_MAIN_FOOT_PAD_CSS).toBe('max(var(--app-main-pad), var(--tell-the-dev-reach, 0px))')
  })

  it('on a phone the pad is the 8 px the root took off before, so a phone is not changed', () => {
    const phone = [...css.matchAll(/@media \(max-width: 640px\) \{\s*:root \{[^}]*\}/g)].map((m) => m[0])
    expect(phone.some((block) => block.includes('--app-main-pad: 0.5rem;'))).toBe(true)
  })

  it('keeps a whole, never negative, top edge', () => {
    expect(lienDeskPageHeightCss(160.6)).toContain('100dvh - 161px')
    expect(lienDeskPageHeightCss(-4)).toContain('100dvh - 0px')
  })
})
