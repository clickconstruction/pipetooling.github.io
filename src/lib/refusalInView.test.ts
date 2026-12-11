import { describe, expect, it, vi } from 'vitest'
import { REFUSAL_IN_VIEW, REFUSAL_SCROLL_MARGIN, bringRefusalIntoView } from './refusalInView'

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
