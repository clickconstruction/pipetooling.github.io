import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DATE_BOX_FIT, DATE_BOX_FIT_CLASS } from './dateBoxFit'

/**
 * Finding 498, the second mend. Safari on an iPhone sizes its own date control by its content whatever `box-sizing`
 * the page set, so Edit Bid's date boxes stood 361 points wide in a 343-point column: the column, plus the box's own
 * padding and border. The first mend's two limits (a least width of zero, a most width of the column) are measured
 * the same way and did not hold. The class takes Safari's control off the box. jsdom lays nothing out and a desk's
 * browser fits either way, so this holds the lines of the stylesheet; the simulator's measure proves the fit.
 */
const flat = (s: string) => s.replace(/\s+/g, ' ')
const css = flat(readFileSync('src/index.css', 'utf8'))

/** The body of the first rule whose selector is exactly this one. */
function ruleOf(selector: string): string {
  const at = css.indexOf(`${selector} {`)
  expect(at, selector).toBeGreaterThanOrEqual(0)
  return css.slice(at + selector.length + 2, css.indexOf('}', at))
}

describe('a date box that fits its column on an iPhone (finding 498)', () => {
  it('the class takes Safari’s control off the box, so the page’s sizing holds', () => {
    expect(DATE_BOX_FIT_CLASS).toBe('dateBoxFit')
    const rule = ruleOf(`.${DATE_BOX_FIT_CLASS}`)
    expect(rule).toContain('-webkit-appearance: none;')
    expect(rule).toContain('appearance: none;')
    expect(rule).toContain('box-sizing: border-box;')
    expect(rule).toContain('min-width: 0;')
    expect(rule).toContain('max-width: 100%;')
  })

  it('an empty box keeps a line of its own and its value reads from the start', () => {
    const rule = ruleOf(`.${DATE_BOX_FIT_CLASS}::-webkit-date-and-time-value`)
    expect(rule).toContain('min-height: 1.5em;')
    expect(rule).toContain('text-align: inherit;')
  })

  it('the box is filled and worded as a type box is, not in Safari’s grey and blue', () => {
    const rule = ruleOf(`.${DATE_BOX_FIT_CLASS}`)
    expect(rule).toContain('background-color: Field;')
    expect(rule).toContain('color: FieldText;')
  })

  it('on a phone the box keeps a fingertip’s height', () => {
    expect(css).toContain(`@media (max-width: 640px) { .${DATE_BOX_FIT_CLASS} { min-height: 44px; } }`)
  })

  it('the two limits stay for a column that would grow with its box', () => {
    expect(DATE_BOX_FIT).toEqual({ minWidth: 0, maxWidth: '100%' })
  })
})
