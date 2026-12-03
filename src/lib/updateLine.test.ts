import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  UPDATE_LINE_ATTR,
  getUpdateLineState,
  isUpdateLineMounted,
  isUpdateLineUp,
  markUpdateLineMounted,
  pressUpdateLine,
  publishUpdateLine,
  resetUpdateLineForTests,
  setUpdateLinePresses,
  subscribeUpdateLine,
  updateSurfaces,
} from './updateLine'

afterEach(() => resetUpdateLineForTests())

/** A signed-in page with the plain notice owed and nothing else going on. */
const plain = { shown: true, framed: false, lineMounted: true, warned: false, autoUpdating: false, lineUp: false }

describe('updateSurfaces: the line or the pill', () => {
  it('nothing to say draws neither, whatever else is true', () => {
    expect(updateSurfaces({ ...plain, shown: false })).toEqual({ line: 'none', pill: false })
    expect(updateSurfaces({ ...plain, shown: false, warned: true, autoUpdating: true, lineUp: true })).toEqual({ line: 'none', pill: false })
  })

  it('a framed page draws neither: the top window owns the reload', () => {
    expect(updateSurfaces({ ...plain, framed: true })).toEqual({ line: 'none', pill: false })
    expect(updateSurfaces({ ...plain, framed: true, lineMounted: false })).toEqual({ line: 'none', pill: false })
  })

  it('with no line mounted the pill has every state, as before', () => {
    expect(updateSurfaces({ ...plain, lineMounted: false })).toEqual({ line: 'none', pill: true })
    expect(updateSurfaces({ ...plain, lineMounted: false, warned: true })).toEqual({ line: 'none', pill: true })
    expect(updateSurfaces({ ...plain, lineMounted: false, autoUpdating: true })).toEqual({ line: 'none', pill: true })
  })

  it('with a line mounted the plain notice is the line, and no pill is drawn', () => {
    expect(updateSurfaces(plain)).toEqual({ line: 'ready', pill: false })
    expect(updateSurfaces({ ...plain, lineUp: true })).toEqual({ line: 'ready', pill: false })
  })

  it('the warning over typed words is the pill, and the line that was up keeps its room', () => {
    expect(updateSurfaces({ ...plain, warned: true, lineUp: true })).toEqual({ line: 'kept', pill: true })
  })

  it('a reload the app started is the pill: a line that was up keeps its room, and none is added a moment before the reload', () => {
    expect(updateSurfaces({ ...plain, autoUpdating: true, lineUp: true })).toEqual({ line: 'kept', pill: true })
    expect(updateSurfaces({ ...plain, autoUpdating: true, lineUp: false })).toEqual({ line: 'none', pill: true })
  })

  it('the warning never brings a line that was not there', () => {
    expect(updateSurfaces({ ...plain, warned: true, lineUp: false })).toEqual({ line: 'none', pill: true })
  })

  it('the decision is settled: asked again with its own answer, it gives the same answer', () => {
    for (const warned of [false, true]) {
      for (const autoUpdating of [false, true]) {
        for (const lineUp of [false, true]) {
          const first = updateSurfaces({ ...plain, warned, autoUpdating, lineUp })
          const again = updateSurfaces({ ...plain, warned, autoUpdating, lineUp: first.line !== 'none' })
          expect(again).toEqual(first)
        }
      }
    }
  })
})

describe('the update line’s store', () => {
  it('no line is mounted until one says so, and each close counts once', () => {
    expect(isUpdateLineMounted()).toBe(false)
    const first = markUpdateLineMounted()
    const second = markUpdateLineMounted()
    expect(isUpdateLineMounted()).toBe(true)
    first()
    first()
    expect(isUpdateLineMounted()).toBe(true)
    second()
    expect(isUpdateLineMounted()).toBe(false)
  })

  it('shows nothing until it is told, and hands back the same object until something changes', () => {
    expect(getUpdateLineState()).toEqual({ show: 'none', updating: false })
    expect(isUpdateLineUp()).toBe(false)
    publishUpdateLine({ show: 'ready', updating: false })
    const ready = getUpdateLineState()
    expect(ready).toEqual({ show: 'ready', updating: false })
    expect(isUpdateLineUp()).toBe(true)
    publishUpdateLine({ show: 'ready', updating: false })
    expect(getUpdateLineState()).toBe(ready)
    publishUpdateLine({ show: 'kept', updating: false })
    expect(getUpdateLineState()).toEqual({ show: 'kept', updating: false })
    expect(isUpdateLineUp()).toBe(true)
    publishUpdateLine({ show: 'none', updating: false })
    expect(isUpdateLineUp()).toBe(false)
  })

  it('tells a reader on a mount, on a change and on nothing else, and stops once the reader leaves', () => {
    const heard = vi.fn()
    const leave = subscribeUpdateLine(heard)
    const gone = markUpdateLineMounted()
    expect(heard).toHaveBeenCalledTimes(1)
    publishUpdateLine({ show: 'ready', updating: false })
    expect(heard).toHaveBeenCalledTimes(2)
    publishUpdateLine({ show: 'ready', updating: false })
    expect(heard).toHaveBeenCalledTimes(2)
    publishUpdateLine({ show: 'ready', updating: true })
    expect(heard).toHaveBeenCalledTimes(3)
    gone()
    expect(heard).toHaveBeenCalledTimes(4)
    leave()
    publishUpdateLine({ show: 'none', updating: false })
    expect(heard).toHaveBeenCalledTimes(4)
  })

  it('a press on the line goes to whoever holds the presses now, and to nobody once they let go', () => {
    const reload = vi.fn()
    const notNow = vi.fn()
    // Nobody behind the line: a press does nothing, and does not throw.
    pressUpdateLine('reload')
    const letGo = setUpdateLinePresses({ reload, notNow })
    pressUpdateLine('reload')
    pressUpdateLine('notNow')
    expect(reload).toHaveBeenCalledTimes(1)
    expect(notNow).toHaveBeenCalledTimes(1)
    // Newer presses take the place of the old, and the old one's letting go does not drop the new.
    const newer = vi.fn()
    setUpdateLinePresses({ reload: newer, notNow })
    letGo()
    pressUpdateLine('reload')
    expect(reload).toHaveBeenCalledTimes(1)
    expect(newer).toHaveBeenCalledTimes(1)
  })

  it('the line is found by one attribute', () => {
    expect(UPDATE_LINE_ATTR).toBe('data-update-line')
  })
})
