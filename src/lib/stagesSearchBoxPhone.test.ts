import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Finding 572: on a phone the Pipeline's search box was squeezed by its chips until its hint read *Search HC*. The
 * box's row wraps there and the type box asks for room first. jsdom lays nothing out, so this holds the stylesheet's
 * lines and the style they must win over; the simulator's measure on a bench proves the fit.
 */
const css = readFileSync('src/index.css', 'utf8').replace(/\s+/g, ' ')

describe('the Pipeline’s search box on a phone (finding 572)', () => {
  it('its row wraps at a phone’s width, so a chip that does not fit drops to a second line inside the box', () => {
    expect(css).toContain("@media (max-width: 640px) { .stagesSearchBox { flex-wrap: wrap; row-gap: 0.25rem; padding-bottom: 0.25rem; padding-top: 0.25rem; } .stagesSearchBox > input[type='text'] { flex-basis: 7.5rem !important; } }")
  })

  it('the type box’s own style asks for less, which is why the stylesheet’s line is marked to win', () => {
    const bar = readFileSync('src/components/jobs/JobsStagesCommandBar.tsx', 'utf8')
    expect(bar).toContain('className="stagesSearchBox"')
    expect(bar).toContain("flex: '1 1 6rem',")
  })

  it('above a phone the box is as it was: it holds its chips’ width, and the wrap is written once, for a phone alone', () => {
    expect(css).toContain('.stagesSearchBox { min-width: min-content; }')
    expect(css.split('.stagesSearchBox { flex-wrap: wrap;').length - 1).toBe(1)
  })
})
