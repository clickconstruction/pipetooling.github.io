/**
 * The Schedule's Day list on a phone (finding 956): the + and ⇅ at the end of a person's row take a thumb, and
 * the grey box each draws stays the size it was.
 */
import { describe, expect, it } from 'vitest'
import { phoneGiveBack, phoneTall } from './phonePressFloor'
import { AGENDA_PRESS, AGENDA_PRESS_BOX, AGENDA_PRESS_BOX_PX } from './scheduleAgendaPress'

describe('the small presses on a Day row (finding 956)', () => {
  it('is a fingertip each way on a phone and the box’s own size at a desk', () => {
    expect(AGENDA_PRESS.minWidth).toBe(phoneTall(28))
    expect(AGENDA_PRESS.minHeight).toBe(phoneTall(28))
    expect(phoneTall(AGENDA_PRESS_BOX_PX)).toBe('max(28px, var(--phone-press-min, 0px))')
  })

  it('gives the height it grew by back to the row, so no row is taller than it was', () => {
    expect(AGENDA_PRESS.margin).toBe(`${phoneGiveBack(28)} 0`)
  })

  it('draws no fill of its own: the grey box inside keeps the old 28 px', () => {
    expect(AGENDA_PRESS.background).toBe('none')
    expect(AGENDA_PRESS_BOX.width).toBe(28)
    expect(AGENDA_PRESS_BOX.height).toBe(28)
    expect(AGENDA_PRESS_BOX.background).toBe('var(--bg-muted)')
  })

  it('never shrinks in its row', () => {
    expect(AGENDA_PRESS.flex).toBe('none')
  })
})
