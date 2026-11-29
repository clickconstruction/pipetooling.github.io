import { describe, expect, it } from 'vitest'
import { CONFIRM_PRESS_PHONE_MIN_PX, confirmOpensOn, confirmPressLook, confirmPressSize } from './confirmDialogPress'

describe('confirmPressSize', () => {
  it('stands 44 px tall at a phone width', () => {
    expect(CONFIRM_PRESS_PHONE_MIN_PX).toBe(44)
    expect(confirmPressSize(true).minHeight).toBe(44)
    expect(confirmPressSize(true).boxSizing).toBe('border-box')
  })
  it('keeps the desk look: the same padding and no floor', () => {
    expect(confirmPressSize(false)).toEqual({ padding: '0.5rem 1rem' })
    expect(confirmPressSize(true).padding).toBe(confirmPressSize(false).padding)
  })
})

describe('confirmOpensOn (finding 339)', () => {
  it('a plain confirm opens on the press that acts, as it always did', () => {
    expect(confirmOpensOn({})).toBe('confirm')
    expect(confirmOpensOn({ danger: false })).toBe('confirm')
    expect(confirmOpensOn({ danger: false, cancelIsSafe: false })).toBe('confirm')
  })
  it('a red confirm opens on Cancel, so Enter does not act', () => {
    expect(confirmOpensOn({ danger: true })).toBe('cancel')
  })
  it('a confirm that asks for Cancel gets it, red or not', () => {
    expect(confirmOpensOn({ cancelIsSafe: true })).toBe('cancel')
    expect(confirmOpensOn({ cancelIsSafe: true, danger: true })).toBe('cancel')
  })
})

describe('confirmPressLook: which press is filled (punch list #416)', () => {
  it('fills the act on a plain confirm and leaves Cancel quiet, as it always was', () => {
    expect(confirmPressLook({})).toEqual({ cancel: 'quiet', act: 'filled' })
    expect(confirmPressLook({ danger: false, cancelIsSafe: false })).toEqual({ cancel: 'quiet', act: 'filled' })
  })

  it('fills the safe press and outlines the act when Cancel is the safe answer, so the two are not drawn alike', () => {
    // Before, both were filled blue: Not yet and Publish revision 2 read as one kind of press.
    expect(confirmPressLook({ cancelIsSafe: true })).toEqual({ cancel: 'filled', act: 'outlined' })
  })

  it('keeps a red confirm\'s own rule: the act stays red, with or without a safe Cancel', () => {
    expect(confirmPressLook({ danger: true })).toEqual({ cancel: 'quiet', act: 'red' })
    expect(confirmPressLook({ danger: true, cancelIsSafe: true })).toEqual({ cancel: 'filled', act: 'red' })
  })

  it('never fills both presses the same way', () => {
    for (const danger of [true, false]) for (const cancelIsSafe of [true, false]) {
      const look = confirmPressLook({ danger, cancelIsSafe })
      expect(look.cancel === 'filled' && look.act === 'filled').toBe(false)
    }
  })
})

