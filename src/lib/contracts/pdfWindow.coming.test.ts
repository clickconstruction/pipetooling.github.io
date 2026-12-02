// @vitest-environment jsdom
/**
 * The tab held for a PDF says a paper is coming (finding 750). It stood white with an empty address bar until the
 * link came, eight seconds or more on a slow day, and read as a press that had gone nowhere.
 */
import { describe, expect, it, vi } from 'vitest'
import { PDF_WINDOW_WORDS, holdPdfWindow } from './pdfWindow'

/** A stand-in for the tab a browser hands back, with an empty page of its own. */
function tab() {
  return { closed: false, opener: {} as unknown, document: document.implementation.createHTMLDocument(''), location: { replace: vi.fn() }, close: vi.fn() }
}

describe('the tab held for a PDF says a paper is coming (finding 750)', () => {
  it('carries a title and two lines of words from the press on', () => {
    const t = tab()
    holdPdfWindow(() => t as unknown as Window)
    expect(t.document.title).toBe('Opening the PDF…')
    const lines = [...t.document.body.querySelectorAll('p')].map((p) => p.textContent)
    expect(lines).toEqual([PDF_WINDOW_WORDS.coming, PDF_WINDOW_WORDS.comingLead])
    // A screen reader is told, and a phone lays the page out at its own width.
    expect(t.document.body.querySelector('[role="status"]')?.textContent).toBe(PDF_WINDOW_WORDS.coming)
    expect(t.document.querySelector('meta[name="viewport"]')?.getAttribute('content')).toBe('width=device-width, initial-scale=1')
    // It follows the device's light or dark, and sets no colour of its own.
    expect(t.document.documentElement.style.colorScheme).toBe('light dark')
    expect(t.document.body.style.color).toBe('')
    expect(t.document.body.style.background).toBe('')
  })

  it('is still pointed at the link when it comes, and closed when the ask is refused', () => {
    const t = tab()
    const held = holdPdfWindow(() => t as unknown as Window)
    expect(held.go('https://example.com/a.pdf')).toBe(true)
    expect(t.location.replace).toHaveBeenCalledWith('https://example.com/a.pdf')
    held.close()
    expect(t.close).toHaveBeenCalledTimes(1)
  })

  it('a tab whose page cannot be written to is held all the same, empty as before', () => {
    const refusing = {
      closed: false,
      opener: {} as unknown,
      get document(): Document {
        throw new Error('refused')
      },
      location: { replace: vi.fn() },
      close: vi.fn(),
    }
    const held = holdPdfWindow(() => refusing as unknown as Window)
    expect(held.opened).toBe(true)
    expect(held.go('https://example.com/a.pdf')).toBe(true)
  })
})
