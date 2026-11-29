import { describe, expect, it, vi } from 'vitest'
import { LIBRARY_PARTS_STACK_AT, libraryPartsStacked, showStackedPart } from './contractLibraryParts'

const win = (narrow: boolean) => ({ matchMedia: (q: string) => ({ matches: narrow && q === LIBRARY_PARTS_STACK_AT }) }) as unknown as Pick<Window, 'matchMedia'>

describe('the Contract library’s two parts (punch list #376, findings 436, 437, 456, 457)', () => {
  it('stack under 640 px, the width the stylesheet’s rule reads', () => {
    expect(LIBRARY_PARTS_STACK_AT).toBe('(max-width: 640px)')
    expect(libraryPartsStacked(win(true))).toBe(true)
    expect(libraryPartsStacked(win(false))).toBe(false)
  })

  it('are not stacked where the width cannot be asked', () => {
    expect(libraryPartsStacked({} as Pick<Window, 'matchMedia'>)).toBe(false)
  })

  it('stacked, a pick brings its part into view from its top', () => {
    const part = { scrollIntoView: vi.fn() }
    expect(showStackedPart(part, win(true))).toBe(true)
    expect(part.scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: 'smooth' })
  })

  it('at a desk the part is beside the list and nothing moves', () => {
    const part = { scrollIntoView: vi.fn() }
    expect(showStackedPart(part, win(false))).toBe(false)
    expect(part.scrollIntoView).not.toHaveBeenCalled()
  })

  it('does nothing with no part, or on a page that cannot scroll one into view', () => {
    expect(showStackedPart(null, win(true))).toBe(false)
    expect(showStackedPart({} as Pick<HTMLElement, 'scrollIntoView'>, win(true))).toBe(false)
  })
})
