import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Finding 630: signed in on the dark theme, the submittal room's no-key page showed a dark band under the light page
 * behind Safari's bar. The document's own ground was the dark theme's. jsdom lays nothing out and paints nothing, so
 * this holds the stylesheet's line and the wrappers it reads; the phone's look is the proof.
 */
const css = readFileSync('src/index.css', 'utf8').replace(/\s+/g, ' ')

describe('the document behind a customer’s page (finding 630)', () => {
  it('takes the light scheme and the browser’s light ground while a light page is the app’s whole screen', () => {
    expect(css).toContain(":root[data-theme='dark']:has(#root > [data-theme='light']) { color-scheme: light; background-color: Canvas; }")
  })

  it('the rule outweighs the dark theme’s own ground, which it stands after', () => {
    const dark = css.indexOf(":root[data-theme='dark'] {")
    const rule = css.indexOf(":root[data-theme='dark']:has(#root > [data-theme='light'])")
    expect(dark).toBeGreaterThanOrEqual(0)
    expect(rule).toBeGreaterThan(dark)
  })

  it('the public frame and the submittal room wrap themselves in the light theme, which the rule reads', () => {
    expect(readFileSync('src/components/PublicPage.tsx', 'utf8')).toMatch(/<div\s+data-theme="light"\s+data-public-page-frame=\{tone\}/)
    expect(readFileSync('src/pages/SubmittalRoom.tsx', 'utf8')).toContain('<div data-theme="light" style={paper}>')
  })
})
