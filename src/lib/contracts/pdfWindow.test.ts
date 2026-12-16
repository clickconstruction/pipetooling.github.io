import { describe, expect, it, vi } from 'vitest'
import { PDF_WINDOW_WORDS, holdPdfWindow } from './pdfWindow'
import { plainWordsFailures } from '../plainWords'

/** A stand-in for the tab a browser hands back. */
function tab() {
  return { closed: false, opener: {} as unknown, location: { replace: vi.fn() }, close: vi.fn() }
}

describe('a tab held open for a PDF, from the press itself (finding 624)', () => {
  it('opens an empty tab at once, cuts it off from the page, and points it at the link when the link comes', () => {
    const t = tab()
    const opener = vi.fn(() => t as unknown as Window)
    const held = holdPdfWindow(opener)
    expect(opener).toHaveBeenCalledWith('', '_blank')
    expect(held.opened).toBe(true)
    expect(t.opener).toBeNull()
    expect(t.location.replace).not.toHaveBeenCalled()
    expect(held.go('https://example.com/a.pdf')).toBe(true)
    expect(t.location.replace).toHaveBeenCalledWith('https://example.com/a.pdf')
  })

  it('says so when the browser holds the tab back, by handing none or by refusing the press', () => {
    const none = holdPdfWindow(() => null)
    expect(none.opened).toBe(false)
    expect(none.go('https://example.com/a.pdf')).toBe(false)
    const refused = holdPdfWindow(() => {
      throw new Error('blocked')
    })
    expect(refused.opened).toBe(false)
    expect(refused.go('https://example.com/a.pdf')).toBe(false)
    // Closing nothing is no error.
    refused.close()
  })

  it('a tab the reader closed while the link was asked for is no tab', () => {
    const t = tab()
    const held = holdPdfWindow(() => t as unknown as Window)
    t.closed = true
    expect(held.go('https://example.com/a.pdf')).toBe(false)
    expect(t.location.replace).not.toHaveBeenCalled()
  })

  it('closes the tab when the ask was refused or answered a file', () => {
    const t = tab()
    const held = holdPdfWindow(() => t as unknown as Window)
    held.close()
    expect(t.close).toHaveBeenCalledTimes(1)
  })

  it('its words are plain', () => {
    for (const words of [PDF_WINDOW_WORDS.opened, PDF_WINDOW_WORDS.heldBack, PDF_WINDOW_WORDS.coming, PDF_WINDOW_WORDS.comingLead]) expect(plainWordsFailures(words), words).toEqual([])
  })
})
