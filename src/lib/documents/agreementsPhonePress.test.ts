import { describe, expect, it } from 'vitest'
import { PHONE_PRESS_MIN_HEIGHT } from '../phonePress'
import { FIND_AGREEMENT_HINT, PARTY_PICKER_CLOSE_DRAWN, findAgreementHint, paperChipFloor, paperNamePress, paperPressFloor, partyPickerClosePress, PHONE_BOX_TYPE_SIZE, paperBoxFloor, partyFindTakesCursor } from './agreementsPhonePress'

describe('the Agreements presses on a phone', () => {
  it('stands every press a fingertip tall at a phone width, by the app\'s one height', () => {
    expect(PHONE_PRESS_MIN_HEIGHT).toBe(44)
    expect(paperPressFloor(true)).toEqual({ minHeight: 44, boxSizing: 'border-box' })
    expect(paperChipFloor(true).minHeight).toBe(44)
    expect(paperNamePress(true).minHeight).toBe(44)
    expect(partyPickerClosePress(true).minHeight).toBe(44)
  })

  it('adds nothing at a desk, so the look there is the caller\'s own', () => {
    for (const style of [paperPressFloor(false), paperChipFloor(false), paperNamePress(false), partyPickerClosePress(false)]) {
      expect(style).toEqual({})
    }
    // Spread over a caller's style, a desk's answer changes no key.
    const drawn = { padding: '0.3rem 0.7rem', fontSize: '0.8125rem' }
    expect({ ...drawn, ...paperPressFloor(false) }).toEqual(drawn)
  })

  it('keeps a short chip a pill: as wide as it is tall', () => {
    expect(paperChipFloor(true).minWidth).toBe(paperChipFloor(true).minHeight)
  })

  it('centres a name\'s words in the press, level with the tag beside them', () => {
    expect(paperNamePress(true)).toEqual({ display: 'inline-flex', alignItems: 'center', minHeight: 44 })
  })

  it('makes the picker\'s × a thumb\'s square and gives back what it grew by, so the title row does not move', () => {
    const press = partyPickerClosePress(true)
    expect(press.minWidth).toBe(44)
    // Up and down: the row stays as tall as the × was drawn.
    expect(Number(press.minHeight) + Number(press.marginTop) + Number(press.marginBottom)).toBe(PARTY_PICKER_CLOSE_DRAWN.height)
    // Side to side: the × keeps its place, and the title beside it its width.
    expect(Number(press.minWidth) + Number(press.marginLeft) + Number(press.marginRight)).toBe(PARTY_PICKER_CLOSE_DRAWN.width)
    expect(press.marginLeft).toBe(press.marginRight)
  })

  it('lifts the × over the line under it, so the foot of its square takes the tap (finding 496)', () => {
    // The square reaches under its row, and the window's next line is drawn after it: unlifted, that line took the tap.
    const press = partyPickerClosePress(true)
    expect(Number(press.marginBottom)).toBeLessThan(0)
    expect(press.position).toBe('relative')
    expect(press.zIndex).toBe(1)
  })

  it('a box to type in stands a fingertip tall on a phone and types at 16 px, and is the caller’s own at a desk (finding 439)', () => {
    expect(PHONE_BOX_TYPE_SIZE).toBe(16)
    expect(paperBoxFloor(true)).toEqual({ minHeight: 44, boxSizing: 'border-box', fontSize: 16 })
    expect(paperBoxFloor(false)).toEqual({})
  })

  it('the find box’s hint fits a phone: the long one at a desk, a short one at a phone’s width (finding 435)', () => {
    expect(findAgreementHint(false)).toBe(FIND_AGREEMENT_HINT.desk)
    expect(FIND_AGREEMENT_HINT.desk).toBe('Find an agreement: a customer, a job number, a person, a paper')
    expect(findAgreementHint(true)).toBe('Customer, job, person or paper')
    // Measured at the page's 16 px: the long hint is 461 px and the short one 225, in a box that holds 293 at 375 px.
    expect(findAgreementHint(true).length).toBeLessThan(FIND_AGREEMENT_HINT.desk.length / 2)
  })
})

describe('the find box in Who is it with? (finding 637)', () => {
  it('takes the cursor at a desk and leaves it on a phone, where it would raise the keyboard over the list', () => {
    expect(partyFindTakesCursor(false)).toBe(true)
    expect(partyFindTakesCursor(true)).toBe(false)
  })
})
