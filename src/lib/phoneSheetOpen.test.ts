import { afterEach, describe, expect, it, vi } from 'vitest'
import { isPhoneSheetOpen, isPhoneWindowOpen, markPhoneSheetOpen, markPhoneWindowOpen, resetPhoneSheetOpenForTests, subscribePhoneSheetOpen, updatePillPlace, updatePillStands, UPDATE_PILL_BOTTOM, UPDATE_PILL_TOP } from './phoneSheetOpen'

afterEach(() => resetPhoneSheetOpenForTests())

describe('phoneSheetOpen', () => {
  it('no sheet is open until one says so, and it is closed again when that one goes', () => {
    expect(isPhoneSheetOpen()).toBe(false)
    const close = markPhoneSheetOpen()
    expect(isPhoneSheetOpen()).toBe(true)
    close()
    expect(isPhoneSheetOpen()).toBe(false)
  })

  it('a sheet opened inside a sheet keeps it open until both have gone, in either order', () => {
    const outer = markPhoneSheetOpen()
    const inner = markPhoneSheetOpen()
    outer()
    expect(isPhoneSheetOpen()).toBe(true)
    inner()
    expect(isPhoneSheetOpen()).toBe(false)
  })

  it('a close called twice counts once, so a second sheet is not closed by the first one’s cleanup', () => {
    const first = markPhoneSheetOpen()
    const second = markPhoneSheetOpen()
    first()
    first()
    expect(isPhoneSheetOpen()).toBe(true)
    second()
    expect(isPhoneSheetOpen()).toBe(false)
  })

  it('tells a reader on every open and close, and stops once the reader leaves', () => {
    const heard = vi.fn()
    const leave = subscribePhoneSheetOpen(heard)
    const close = markPhoneSheetOpen()
    close()
    expect(heard).toHaveBeenCalledTimes(2)
    leave()
    markPhoneSheetOpen()
    expect(heard).toHaveBeenCalledTimes(2)
  })
})

describe('updatePillPlace', () => {
  it('pins the pill to the bottom of the screen, as it always was', () => {
    expect(updatePillPlace(false)).toEqual({ bottom: UPDATE_PILL_BOTTOM })
  })

  it('pins it to the top while a phone sheet is open, and never to both', () => {
    const place = updatePillPlace(true)
    expect(place).toEqual({ top: UPDATE_PILL_TOP })
    expect('bottom' in place).toBe(false)
  })
})

describe('a window that fills a phone (finding 351)', () => {
  it('is its own mark: it is open until every one has gone, and it never reads as a sheet', () => {
    expect(isPhoneWindowOpen()).toBe(false)
    const thread = markPhoneWindowOpen()
    const task = markPhoneWindowOpen()
    expect(isPhoneWindowOpen()).toBe(true)
    expect(isPhoneSheetOpen()).toBe(false)
    thread()
    thread()
    expect(isPhoneWindowOpen()).toBe(true)
    task()
    expect(isPhoneWindowOpen()).toBe(false)
  })

  it('a sheet does not read as a window', () => {
    const close = markPhoneSheetOpen()
    expect(isPhoneWindowOpen()).toBe(false)
    close()
  })

  it('tells the same readers as a sheet does, on every open and close', () => {
    const heard = vi.fn()
    const leave = subscribePhoneSheetOpen(heard)
    const close = markPhoneWindowOpen()
    close()
    expect(heard).toHaveBeenCalledTimes(2)
    leave()
  })

  it('the test seam clears it too', () => {
    markPhoneWindowOpen()
    resetPhoneSheetOpenForTests()
    expect(isPhoneWindowOpen()).toBe(false)
  })
})

describe('updatePillStands', () => {
  it('at the bottom with nothing open, as it always was', () => {
    expect(updatePillStands({ sheetOpen: false, windowOpen: false })).toBe('bottom')
  })

  it('at the top over a sheet, which leaves that band free', () => {
    expect(updatePillStands({ sheetOpen: true, windowOpen: false })).toBe('top')
  })

  it('waits over a window that fills the phone: it has no free band, top or foot', () => {
    expect(updatePillStands({ sheetOpen: false, windowOpen: true })).toBe('wait')
  })

  it('waits when a sheet opens over such a window, since the window still holds the top', () => {
    expect(updatePillStands({ sheetOpen: true, windowOpen: true })).toBe('wait')
  })

  it('a pill the person is in the middle of answering never goes: it stands where it would with no such window', () => {
    expect(updatePillStands({ sheetOpen: false, windowOpen: true, held: true })).toBe('bottom')
    expect(updatePillStands({ sheetOpen: true, windowOpen: true, held: true })).toBe('top')
  })

  it('on a phone it waits while the page is held, which is while any window is open (findings 408 and 440)', () => {
    expect(updatePillStands({ sheetOpen: false, windowOpen: false, pageHeld: true })).toBe('wait')
  })

  it('a sheet keeps its own rule while the page is held: the pill goes to the top, the band the sheet leaves free', () => {
    expect(updatePillStands({ sheetOpen: true, windowOpen: false, pageHeld: true })).toBe('top')
  })

  it('a pill the person is answering stays over a held page too', () => {
    expect(updatePillStands({ sheetOpen: false, windowOpen: false, pageHeld: true, held: true })).toBe('bottom')
  })
})
