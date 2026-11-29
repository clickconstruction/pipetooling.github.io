import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * The Pay calendar window on a phone (punch list #341, findings 427 and 430): the stylesheet's rule for a thumb.
 * The window's parts wear class names (held by `PayCalendarModal.render.test.tsx`), and this holds what the rule
 * gives them under the app's own pair for a thumb.
 */
const css = readFileSync('src/index.css', 'utf8')
const flat = (s: string) => s.replace(/\s+/g, ' ')

/** The thumb block that holds the Pay calendar's rules: from its media line to the brace that closes it. */
function thumbBlock(): string {
  const start = css.indexOf('/* The Pay calendar window for a thumb')
  expect(start).toBeGreaterThan(-1)
  const media = css.indexOf('@media (pointer: coarse), (max-width: 640px) {', start)
  expect(media).toBeGreaterThan(-1)
  const end = css.indexOf('\n}\n', media)
  return flat(css.slice(media, end))
}

describe('the Pay calendar window for a thumb (punch list #341)', () => {
  it('at a desk a field keeps its 36 px and its 0.9rem, now from the stylesheet', () => {
    expect(flat(css)).toContain('.payCalField { min-height: 36px; font-size: 0.9rem; }')
  })

  it('under the thumb pair every press and field is 44 px tall, and a field types at 16 px', () => {
    const block = thumbBlock()
    expect(block).toContain('.payCalPress, .payCalField, .payCalTick { min-height: 44px; }')
    expect(block).toContain('.payCalField { font-size: 16px; }')
  })

  it('under the thumb pair a pick box takes a height, since a phone’s Safari gives it no min-height of ours (finding 454)', () => {
    // iOS Safari writes its own min-height on a native pick box whose height is auto, over the rule above, so the
    // three pick boxes stood 36 px on a phone while the type boxes stood 44. A height it keeps.
    expect(thumbBlock()).toContain('select.payCalField { height: 44px; }')
  })

  it('under the thumb pair the two pairs stack, of stays beside its month, and the clause’s words take a line', () => {
    const block = thumbBlock()
    expect(block).toContain('.payCalPair { flex-direction: column; flex-wrap: nowrap; align-items: stretch; }')
    expect(block).toContain('.payCalOf { display: flex; align-items: center; gap: 6px; }')
    expect(block).toContain('.payCalClauseWords { flex: none; }')
  })

  it('under the thumb pair the door on a job’s row reaches 44 px without moving its words, and no other word press does (finding 430)', () => {
    const block = thumbBlock()
    expect(block).toContain('.payCalendarDoor { position: relative; }')
    expect(block).toContain(".payCalendarDoor::after { content: ''; position: absolute; left: -4px; right: -4px; top: 50%; height: 44px; transform: translateY(-50%); }")
    // The shared word press has homes where two stand one under the other: it is given no reach.
    expect(css).not.toContain('.payCalendarPress::after')
  })
})
