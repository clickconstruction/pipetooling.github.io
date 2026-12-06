import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { HEADER_SEARCH_LAYER_PADDING } from './headerSearchLayerPad'

describe('the header search layer’s padding (finding 967)', () => {
  it('keeps the top bar’s own top and bottom, the status-bar clamp included', () => {
    expect(HEADER_SEARCH_LAYER_PADDING.startsWith('max(var(--app-nav-pad-y), var(--app-nav-safe-top, env(safe-area-inset-top, 0px))) ')).toBe(true)
    expect(HEADER_SEARCH_LAYER_PADDING).toContain(' var(--app-nav-pad-y) ')
  })

  it('pads each side by its own 0.25rem or the island’s reach, right before left as the shorthand reads', () => {
    expect(HEADER_SEARCH_LAYER_PADDING).toBe(
      'max(var(--app-nav-pad-y), var(--app-nav-safe-top, env(safe-area-inset-top, 0px))) max(0.25rem, var(--app-safe-right)) var(--app-nav-pad-y) max(0.25rem, var(--app-safe-left))',
    )
  })

  it('reads reaches the stylesheet defines', () => {
    const css = readFileSync(join(process.cwd(), 'src/index.css'), 'utf8')
    expect(css).toContain('--app-safe-left: env(safe-area-inset-left, 0px);')
    expect(css).toContain('--app-safe-right: env(safe-area-inset-right, 0px);')
  })
})
