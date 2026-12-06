/**
 * A notched phone turned on its side (run 23, finding 966, the simulator's read of 2026-12-06): the island hid the
 * top bar's menu press turned one way and **Settings** turned the other, and the page's first letters with them.
 * `index.html` asks for the whole screen, so the shell pads its own sides. The rules are in `src/index.css`, and a
 * test page has no island, so this reads the stylesheet's words.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(join(process.cwd(), 'src/index.css'), 'utf8')

/** The declarations of the first top-level rule for `selector`. */
function rule(selector: string): Record<string, string> {
  const at = css.indexOf(`\n${selector} {`)
  expect(at, `no rule for ${selector}`).toBeGreaterThan(-1)
  const body = css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at)).replace(/\/\*[\s\S]*?\*\//g, '')
  return Object.fromEntries(
    body
      .split(';')
      .map((d) => d.trim())
      .filter(Boolean)
      .map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]),
  )
}

describe('the shell’s sides on a phone turned on its side (finding 966)', () => {
  it('reads the island’s reach on each side, and nothing where there is none', () => {
    const root = rule(':root')
    expect(root['--app-safe-left']).toBe('env(safe-area-inset-left, 0px)')
    expect(root['--app-safe-right']).toBe('env(safe-area-inset-right, 0px)')
  })

  it.each([
    ['.appNav', 'var(--app-nav-pad-x)'],
    ['.appViewAsStripExit', 'var(--app-nav-pad-x)'],
    ['.appTopBanner', 'var(--app-top-banner-pad-x, 1rem)'],
    ['.appHealthStrip', '14px'],
    ['.appMain', 'var(--app-main-pad)'],
  ])('%s pads each side by its own padding or the island’s reach, whichever is more', (selector, own) => {
    const r = rule(selector)
    expect(r['padding-left']).toBe(`max(${own}, var(--app-safe-left))`)
    expect(r['padding-right']).toBe(`max(${own}, var(--app-safe-right))`)
  })

  it('still asks for the whole screen, which is why the shell pads for itself', () => {
    const html = readFileSync(join(process.cwd(), 'index.html'), 'utf8')
    expect(html).toContain('viewport-fit=cover')
  })
})
