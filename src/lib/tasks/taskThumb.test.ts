import { describe, expect, it } from 'vitest'
import { manageToolFloor, taskWindowClosePress } from './taskThumb'

describe('Manage’s tools on a phone (finding 480: ＋ New task stood 116 by 42)', () => {
  it('at a desk each tool keeps its 42 px and its own type', () => {
    expect(manageToolFloor(false)).toEqual({ height: 42 })
    expect(manageToolFloor(false, true)).toEqual({ height: 42 })
  })

  it('on a phone each stands 44 px, and a box types at 16 px', () => {
    expect(manageToolFloor(true)).toEqual({ height: 44 })
    expect(manageToolFloor(true, true)).toEqual({ height: 44, fontSize: 16 })
  })
})

describe('a task window’s × on a phone (finding 481: it stood 23 by 32)', () => {
  it('is a thumb’s square, and its margins give back what it grew by so the head does not grow', () => {
    expect(taskWindowClosePress(true)).toEqual({ minHeight: 44, minWidth: 44, marginTop: -6, marginBottom: -6, marginLeft: -8, marginRight: -10.5 })
  })

  it('reaches no further toward a press beside it than the head’s own gap', () => {
    expect(Math.abs(Number(taskWindowClosePress(true).marginLeft))).toBeLessThanOrEqual(8)
  })

  it('adds nothing at a desk', () => {
    expect(taskWindowClosePress(false)).toEqual({})
  })
})
