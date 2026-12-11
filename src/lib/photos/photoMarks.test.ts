import { describe, expect, it } from 'vitest'
import {
  MARK_EDGE,
  MARK_INK,
  MARK_WORD_MAX,
  NO_MARKS,
  hasMarks,
  isMarkedCopy,
  markPointAt,
  markPointOnWord,
  markSizes,
  markUndone,
  markWordPlace,
  markWordTrimmed,
  markedCopiesByOriginal,
  paintMarks,
  withMarkLine,
  withMarkPoint,
  withMarkWord,
  withMarkWordAt,
  type MarkCanvas,
  type MarkDrawing,
} from './photoMarks'

/** A canvas that writes down what it was asked to draw, with the pen as it stood. */
function recorder(): { ctx: MarkCanvas; calls: string[] } {
  const calls: string[] = []
  const ctx: MarkCanvas = {
    lineCap: '',
    lineJoin: '',
    lineWidth: 0,
    strokeStyle: '',
    fillStyle: '',
    font: '',
    textAlign: '',
    textBaseline: '',
    beginPath: () => calls.push('begin'),
    moveTo: (x, y) => calls.push(`move ${x},${y}`),
    lineTo: (x, y) => calls.push(`line ${x},${y}`),
    quadraticCurveTo: (cx, cy, x, y) => calls.push(`curve ${cx},${cy} ${x},${y}`),
    arc: (x, y, r) => calls.push(`dot ${x},${y} r${r}`),
    stroke: () => calls.push(`stroke ${String(ctx.strokeStyle)} w${ctx.lineWidth}`),
    fill: () => calls.push(`fill ${String(ctx.fillStyle)}`),
    strokeText: (t, x, y) => calls.push(`edge-text ${t} ${x},${y} ${String(ctx.strokeStyle)}`),
    fillText: (t, x, y) => calls.push(`text ${t} ${x},${y} ${String(ctx.fillStyle)}`),
  }
  return { ctx, calls }
}

const CIRCLE = [
  { x: 0.4, y: 0.4 },
  { x: 0.5, y: 0.3 },
  { x: 0.6, y: 0.4 },
  { x: 0.5, y: 0.5 },
]

describe('markPointAt', () => {
  it('reads a touch as a fraction of the photo', () => {
    expect(markPointAt(150, 260, { left: 100, top: 200, width: 200, height: 120 })).toEqual({ x: 0.25, y: 0.5 })
  })
  it('holds a touch past the edge to the edge', () => {
    expect(markPointAt(90, 900, { left: 100, top: 200, width: 200, height: 120 })).toEqual({ x: 0, y: 1 })
  })
  it('answers the middle for a photo with no size yet', () => {
    expect(markPointAt(5, 5, { left: 0, top: 0, width: 0, height: 0 })).toEqual({ x: 0.5, y: 0.5 })
  })
})

describe('a stroke', () => {
  it('takes a point the finger moved to and skips one at rest', () => {
    const one = withMarkPoint([], { x: 0.2, y: 0.2 })
    const still = withMarkPoint(one, { x: 0.2005, y: 0.2005 })
    const moved = withMarkPoint(one, { x: 0.25, y: 0.2 })
    expect(still).toBe(one)
    expect(moved).toHaveLength(2)
  })
  it('joins the drawing when the finger lifts, and an empty one adds nothing', () => {
    const drawn = withMarkLine(NO_MARKS, CIRCLE)
    expect(drawn.lines).toHaveLength(1)
    expect(drawn.order).toEqual(['line'])
    expect(withMarkLine(drawn, [])).toBe(drawn)
    expect(hasMarks(NO_MARKS)).toBe(false)
    expect(hasMarks(drawn)).toBe(true)
  })
})

describe('the word', () => {
  it('is one line, trimmed and cut at the cap', () => {
    expect(markWordTrimmed('  this \n tee  ')).toBe('this tee')
    expect(markWordTrimmed('x'.repeat(40))).toHaveLength(MARK_WORD_MAX)
  })
  it('lands mid-photo with nothing drawn', () => {
    expect(markWordPlace([])).toEqual({ x: 0.5, y: 0.5 })
  })
  it('lands just under the end of the last stroke', () => {
    const at = markWordPlace([{ points: CIRCLE }])
    expect(at.x).toBeCloseTo(0.5)
    expect(at.y).toBeCloseTo(0.58)
  })
  it('goes over the stroke near the bottom, and stays in from the sides', () => {
    const low = markWordPlace([{ points: [{ x: 0.99, y: 0.95 }] }])
    expect(low.y).toBeCloseTo(0.87)
    expect(low.x).toBe(0.8)
    expect(markWordPlace([{ points: [{ x: 0.01, y: 0.02 }] }])).toEqual({ x: 0.2, y: 0.1 })
  })
  it('is one a photo: a second word changes the first and keeps its place', () => {
    const first = withMarkWord(withMarkLine(NO_MARKS, CIRCLE), 'leak')
    const moved = withMarkWordAt(first, { x: 0.3, y: 0.7 })
    const changed = withMarkWord(moved, 'this tee')
    expect(changed.word).toEqual({ text: 'this tee', at: { x: 0.3, y: 0.7 } })
    expect(changed.order).toEqual(['line', 'word'])
  })
  it('comes off when the box is emptied', () => {
    const gone = withMarkWord(withMarkWord(NO_MARKS, 'leak'), '   ')
    expect(gone.word).toBeNull()
    expect(gone.order).toEqual([])
    expect(withMarkWord(NO_MARKS, '')).toBe(NO_MARKS)
  })
  it('cannot be dragged before it is there', () => {
    expect(withMarkWordAt(NO_MARKS, { x: 0.1, y: 0.1 })).toBe(NO_MARKS)
  })
  it('takes a touch on it, with a finger’s reach around a short word', () => {
    const word = { text: 'tee', at: { x: 0.5, y: 0.5 } }
    expect(markPointOnWord({ x: 0.52, y: 0.51 }, word, 350, 260)).toBe(true)
    expect(markPointOnWord({ x: 0.9, y: 0.5 }, word, 350, 260)).toBe(false)
    expect(markPointOnWord({ x: 0.5, y: 0.5 }, null, 350, 260)).toBe(false)
  })
})

describe('markUndone', () => {
  it('takes back the last thing put down, a stroke or the word, one a press', () => {
    let d: MarkDrawing = withMarkLine(NO_MARKS, CIRCLE)
    d = withMarkWord(d, 'leak')
    d = withMarkLine(d, [{ x: 0.1, y: 0.1 }])
    d = markUndone(d)
    expect(d.lines).toHaveLength(1)
    expect(d.word?.text).toBe('leak')
    d = markUndone(d)
    expect(d.word).toBeNull()
    expect(d.lines).toHaveLength(1)
    d = markUndone(d)
    expect(hasMarks(d)).toBe(false)
    expect(markUndone(d)).toBe(d)
  })
  it('still takes back the word after a drag, not the drag', () => {
    const d = markUndone(withMarkWordAt(withMarkWord(NO_MARKS, 'leak'), { x: 0.2, y: 0.2 }))
    expect(d).toEqual(NO_MARKS)
  })
})

describe('markSizes', () => {
  it('scales the pen and the word with the photo’s long edge', () => {
    const phone = markSizes(350, 262)
    const copy = markSizes(1600, 1200)
    expect(copy.ink / phone.ink).toBeCloseTo(1600 / 350)
    expect(copy.wordPx).toBe(80)
    expect(phone.edge).toBeGreaterThan(phone.ink)
  })
  it('never draws a pen too thin to see', () => {
    expect(markSizes(96, 72).ink).toBe(2)
  })
})

describe('paintMarks', () => {
  it('paints nothing for nothing', () => {
    const { ctx, calls } = recorder()
    paintMarks(ctx, NO_MARKS, 400, 300)
    expect(calls).toEqual([])
  })
  it('paints every white edge before any red, then the word over the lines', () => {
    const { ctx, calls } = recorder()
    const drawing = withMarkLine(withMarkWord(withMarkLine(NO_MARKS, CIRCLE), 'leak'), [{ x: 0.1, y: 0.1 }])
    paintMarks(ctx, drawing, 1000, 500)
    const strokesAndFills = calls.filter((c) => /^(stroke|fill) /.test(c))
    expect(strokesAndFills.map((c) => (c.includes(MARK_EDGE) ? 'edge' : c.includes(MARK_INK) ? 'ink' : '?'))).toEqual(['edge', 'edge', 'ink', 'ink'])
    expect(calls[calls.length - 2]).toBe(`edge-text leak 500,${0.58 * 500} ${MARK_EDGE}`)
    expect(calls[calls.length - 1]).toBe(`text leak 500,${0.58 * 500} ${MARK_INK}`)
    expect(ctx.textAlign).toBe('center')
  })
  it('draws a stroke at the size it is asked for', () => {
    const { ctx, calls } = recorder()
    paintMarks(ctx, withMarkLine(NO_MARKS, CIRCLE), 1000, 500)
    expect(calls[1]).toBe('move 400,200')
    // The last curve ends on the stroke's last point.
    expect(calls.filter((c) => c.startsWith('curve')).pop()).toMatch(/ 500,250$/)
  })
  it('draws two points as a straight line and one as a dot', () => {
    const { ctx, calls } = recorder()
    paintMarks(ctx, withMarkLine(withMarkLine(NO_MARKS, [{ x: 0, y: 0 }, { x: 1, y: 1 }]), [{ x: 0.5, y: 0.5 }]), 100, 100)
    expect(calls).toContain('line 100,100')
    expect(calls.some((c) => c.startsWith('dot 50,50'))).toBe(true)
  })
  it('draws the stroke under the finger with the rest', () => {
    const { ctx, calls } = recorder()
    paintMarks(ctx, NO_MARKS, 100, 100, [{ x: 0.2, y: 0.2 }, { x: 0.4, y: 0.4 }])
    expect(calls).toContain('move 20,20')
  })
})

describe('the tie to the photo as taken', () => {
  it('reads a marked copy by its tie', () => {
    expect(isMarkedCopy({ marked_of: 'a' })).toBe(true)
    expect(isMarkedCopy({ marked_of: null })).toBe(false)
    expect(isMarkedCopy(null)).toBe(false)
  })
  it('finds each photo’s copy, the last one handed in when it was marked twice', () => {
    const by = markedCopiesByOriginal([
      { id: 'a', marked_of: null },
      { id: 'b', marked_of: 'a' },
      { id: 'c', marked_of: 'a' },
    ])
    expect(by.get('a')?.id).toBe('c')
    expect(by.size).toBe(1)
  })
})
