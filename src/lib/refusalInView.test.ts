import { describe, expect, it, vi } from 'vitest'
import { REFUSAL_IN_VIEW, REFUSAL_SCROLL_MARGIN, bringRefusalIntoView, bringRefusalIntoViewOncePageIsFree, type PageHold } from './refusalInView'

describe('bringRefusalIntoView (finding 1106)', () => {
  it('asks for the least scroll that shows the line: the nearest edge, and none when it already shows', () => {
    const scrollIntoView = vi.fn()
    expect(bringRefusalIntoView({ scrollIntoView })).toBe(true)
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' })
    // `nearest` is what leaves a line in view where it is. No `start` or `center`, which would jump the page.
    expect(REFUSAL_IN_VIEW.block).toBe('nearest')
    expect(REFUSAL_IN_VIEW.behavior).toBeUndefined()
  })

  it('leaves a line that is not drawn alone', () => {
    expect(bringRefusalIntoView(null)).toBe(false)
    expect(bringRefusalIntoView(undefined)).toBe(false)
  })

  it('leaves a browser with no scrollIntoView alone', () => {
    expect(bringRefusalIntoView({} as unknown as Element)).toBe(false)
  })

  it('keeps the line clear of the app’s top bar and bottom bar', () => {
    expect(REFUSAL_SCROLL_MARGIN).toContain('--app-top-chrome')
    expect(REFUSAL_SCROLL_MARGIN).toContain('--app-bottom-chrome')
  })
})

/** A stand-in for the page's scroll lock: held or not, and its listeners told by hand. */
function fakeHold(held: boolean): PageHold & { set: (next: boolean) => void; listeners: Set<() => void> } {
  const listeners = new Set<() => void>()
  let now = held
  return {
    listeners,
    isHeld: () => now,
    subscribe: (cb) => {
      listeners.add(cb)
      return () => {
        listeners.delete(cb)
      }
    },
    set: (next) => {
      now = next
      for (const cb of [...listeners]) cb()
    },
  }
}

describe('bringRefusalIntoViewOncePageIsFree (finding 1107)', () => {
  it('asks at once when no window holds the page', () => {
    const scrollIntoView = vi.fn()
    const hold = fakeHold(false)
    bringRefusalIntoViewOncePageIsFree({ scrollIntoView }, hold)
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(hold.listeners.size).toBe(0)
  })

  it('waits while a window holds the page, and asks once when it lets go', () => {
    const scrollIntoView = vi.fn()
    const hold = fakeHold(true)
    bringRefusalIntoViewOncePageIsFree({ scrollIntoView }, hold)
    // The page is pinned: a scroll asked now would move nothing and be undone as the window lets go.
    expect(scrollIntoView).not.toHaveBeenCalled()
    // Told while still held (a second window opened over the first): still waiting.
    hold.set(true)
    expect(scrollIntoView).not.toHaveBeenCalled()
    hold.set(false)
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' })
    // It stops listening: the next window that opens and closes does not move the page again.
    expect(hold.listeners.size).toBe(0)
    hold.set(true)
    hold.set(false)
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
  })

  it('is called off when the line leaves first', () => {
    const scrollIntoView = vi.fn()
    const hold = fakeHold(true)
    const callOff = bringRefusalIntoViewOncePageIsFree({ scrollIntoView }, hold)
    callOff()
    hold.set(false)
    expect(scrollIntoView).not.toHaveBeenCalled()
    expect(hold.listeners.size).toBe(0)
  })
})
