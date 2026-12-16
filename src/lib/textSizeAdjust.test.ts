import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * Finding 968: on an iPhone turned on its side Safari inflates the words of some blocks and not others, unless the
 * page says `text-size-adjust: 100%`. One rule on `html` holds every page, so it is pinned here.
 */
const css = readFileSync(fileURLToPath(new URL('../index.css', import.meta.url)), 'utf8')

describe('a turned phone keeps every word at its written size (finding 968)', () => {
  it('html sets text-size-adjust to 100%, with Safari’s own name for it', () => {
    const at = css.indexOf('\nhtml {')
    expect(at).toBeGreaterThan(-1)
    const body = css.slice(at, css.indexOf('}', at))
    expect(body).toContain('-webkit-text-size-adjust: 100%;')
    expect(body).toContain('text-size-adjust: 100%;')
  })

  it('never turns the adjustment off with none, which once stopped a pinch from zooming', () => {
    expect(css).not.toMatch(/text-size-adjust:\s*none/)
  })
})
