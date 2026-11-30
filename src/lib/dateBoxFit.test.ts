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

  it('the class names no fill and no words of its own: `Field` read white on an iPhone’s dark theme (finding 625)', () => {
    const rule = ruleOf(`.${DATE_BOX_FIT_CLASS}`)
    expect(rule).not.toContain('background-color')
    expect(rule).not.toMatch(/(^|[ ;])color:/)
    expect(css).not.toMatch(/color: FieldText;|background-color: Field;/)
  })

  it('on a phone the box keeps a fingertip’s height', () => {
    expect(css).toContain(`@media (max-width: 640px) { .${DATE_BOX_FIT_CLASS} { min-height: 44px; } }`)
  })

  it('the two limits stay for a column that would grow with its box', () => {
    expect(DATE_BOX_FIT).toEqual({ minWidth: 0, maxWidth: '100%' })
  })
})

/**
 * Finding 558: the same control stands in every date box of the app. `simulator` measured Add clock session 18 points
 * past its window too. One rule of no weight takes Safari's control off them all, so no window needs the class to
 * fit, and a box's own class or style still wins every line.
 */
describe('every date, time and date-and-time box fits its column on an iPhone (finding 558)', () => {
  const ALL = ":where(input[type='date'], input[type='time'], input[type='datetime-local'], input[type='month'], input[type='week'])"

  it('one rule takes Safari’s control off every such box and holds the page’s sizing', () => {
    const rule = ruleOf(ALL)
    expect(rule).toContain('-webkit-appearance: none;')
    expect(rule).toContain('appearance: none;')
    expect(rule).toContain('box-sizing: border-box;')
  })

  it('a live box is filled and worded as a type box is, and a dead box keeps the browser’s dead look', () => {
    // The page's own fill and words, which follow the theme, and only where Safari on an iPhone would paint grey
    // and blue: no other browser knows `-webkit-touch-callout`, so nothing changes at a desk.
    expect(css).toContain(`@supports (-webkit-touch-callout: none) { ${ALL}:where(:enabled) { background-color: Canvas; color: CanvasText; } }`)
    // Painted white with black words, a dead box read as live. The rule for every box names no fill and no words.
    const every = ruleOf(ALL)
    expect(every).not.toContain('background-color')
    expect(every).not.toMatch(/(^|[ ;])color:/)
  })

  it('an empty box with no width of its own keeps the width its kind of value takes, never a sliver', () => {
    // On the bench an empty date box with no width set stood 18 points wide: its padding and its border alone.
    const widths: Array<[string, string]> = [['date', '6.25em'], ['time', '4.5em'], ['datetime-local', '11em'], ['month', '7.5em']]
    for (const [type, width] of widths) {
      expect(ruleOf(`:where(input[type='${type}'])::-webkit-date-and-time-value`), type).toContain(`min-width: ${width};`)
    }
    // The width is the value's, inside the box: a box that sets its own width keeps it.
    expect(ruleOf(ALL)).not.toContain('min-width')
  })

  it('the rule has no weight, so a box’s own class or style wins every line of it', () => {
    // A bare `input[type='date']` outweighs a class, and would paint over every styled date box in the app.
    expect(css).not.toMatch(/(^|[},] ?)input\[type='date'\] ?[{,]/)
    expect(ALL.startsWith(':where(')).toBe(true)
  })

  it('an empty box keeps a line of its own, and on a phone the box keeps a fingertip’s height', () => {
    const value = ruleOf(`${ALL}::-webkit-date-and-time-value`)
    expect(value).toContain('min-height: 1.5em;')
    expect(value).toContain('text-align: inherit;')
    expect(css).toContain(`@media (max-width: 640px) { ${ALL} { min-height: 44px; } }`)
  })

  it('the class still adds what a full-width box needs: no least width of its own, and its column as its most', () => {
    const rule = ruleOf(`.${DATE_BOX_FIT_CLASS}`)
    expect(rule).toContain('min-width: 0;')
    expect(rule).toContain('max-width: 100%;')
  })
})
