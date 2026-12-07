import { describe, expect, it } from 'vitest'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from './deadPress'
import { REMIND_DRAWN, YOUR_PEOPLE_ACTS, YOUR_PEOPLE_NAME, YOUR_PEOPLE_NAME_ROOM, YOUR_PEOPLE_ROW, remindPressBox, remindPressLook } from './dashboardYourPeopleRow'

describe('dashboardYourPeopleRow', () => {
  it('lets the row wrap, so the chip and Remind drop to their own line when they do not fit beside the name', () => {
    expect(YOUR_PEOPLE_ROW.display).toBe('flex')
    expect(YOUR_PEOPLE_ROW.flexWrap).toBe('wrap')
  })

  it('keeps the name its room before it gives any up, and lets it shrink so a long card title is cut with dots', () => {
    expect(YOUR_PEOPLE_NAME_ROOM).toBe('9rem')
    expect(YOUR_PEOPLE_NAME.flex).toBe('1 1 9rem')
    expect(YOUR_PEOPLE_NAME.minWidth).toBe(0)
  })

  it('never lets the chip and Remind stand wider than the row: the group shrinks and its press goes under the chip', () => {
    // It was `flexShrink: 0`, which is what pushed Remind out of the card on a phone.
    expect(YOUR_PEOPLE_ACTS.flex).toBe('0 1 auto')
    expect(YOUR_PEOPLE_ACTS.flexShrink).toBeUndefined()
    expect([YOUR_PEOPLE_ACTS.minWidth, YOUR_PEOPLE_ACTS.maxWidth, YOUR_PEOPLE_ACTS.flexWrap]).toEqual([0, '100%', 'wrap'])
    // On its own line it keeps to the right, under the name's right edge.
    expect([YOUR_PEOPLE_ACTS.marginLeft, YOUR_PEOPLE_ACTS.justifyContent]).toEqual(['auto', 'flex-end'])
  })

  it('draws nothing of the press itself, so on a phone its thumb of height shows no box over the row (the owner, 2026-12-07)', () => {
    // The 44 px press drew its own border and fill: a tall box over the task's line and the row's bottom edge.
    const onPhone = remindPressBox({ phone: true, dead: false })
    expect([onPhone.border, onPhone.background, onPhone.padding]).toEqual(['none', 'none', 0])
    expect(onPhone.minHeight).toBe(44)
    // 44 less the 28 the pill is drawn at, half above and half below: the line is as tall as the pill.
    expect([onPhone.marginTop, onPhone.marginBottom]).toEqual([-8, -8])
    expect(onPhone.fontFamily).toBe('inherit')
    const atDesk = remindPressBox({ phone: false, dead: false })
    expect([atDesk.minHeight, atDesk.marginTop]).toEqual([undefined, undefined])
    expect([atDesk.cursor, remindPressBox({ phone: false, dead: true }).cursor]).toEqual(['pointer', 'not-allowed'])
  })

  it('draws the pill the eye sees at one height on a phone and at a desk, round like the chip, and dead while a reminder is on its way', () => {
    const look = remindPressLook({ dead: false })
    expect([look.height, look.boxSizing, look.borderRadius]).toEqual([REMIND_DRAWN, 'border-box', 999])
    expect(REMIND_DRAWN).toBe(28)
    expect([look.background, look.color, look.border]).toEqual(['var(--surface)', 'var(--text-700)', '1px solid var(--border-strong)'])
    const dead = remindPressLook({ dead: true })
    expect([dead.background, dead.color]).toEqual([DEAD_PRESS_FILL, DEAD_PRESS_TEXT])
    expect(dead.height).toBe(REMIND_DRAWN)
  })
})
