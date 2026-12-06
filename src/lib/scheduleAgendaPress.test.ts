/**
 * The Schedule's Day list on a phone (finding 956): the + and ⇅ at the end of a person's row take a thumb, and
 * the grey box each draws stays the size it was.
 */
import { describe, expect, it } from 'vitest'
import { phoneGiveBack, phoneTall } from './phonePressFloor'
import { AGENDA_NAME, AGENDA_PRESS, AGENDA_PRESS_BOX, AGENDA_PRESS_BOX_PX, AGENDA_STATUS } from './scheduleAgendaPress'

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

describe('the name and the status on a Day row (finding 964)', () => {
  it('draws the status whole: one line, never shrinking, nothing cut', () => {
    expect(AGENDA_STATUS.flex).toBe('none')
    expect(AGENDA_STATUS.whiteSpace).toBe('nowrap')
    expect(AGENDA_STATUS.overflow).toBeUndefined()
    expect(AGENDA_STATUS.textOverflow).toBeUndefined()
  })

  it('keeps the status and the presses at the row’s right edge', () => {
    expect(AGENDA_STATUS.marginLeft).toBe('auto')
  })

  it('lets the name give way, onto a second line and whole', () => {
    expect(AGENDA_NAME.flex).toBe('0 1 auto')
    expect(AGENDA_NAME.minWidth).toBe(0)
    expect(AGENDA_NAME.whiteSpace).toBe('normal')
    expect(AGENDA_NAME.overflowWrap).toBe('anywhere')
    expect(AGENDA_NAME.overflow).toBeUndefined()
  })
})

