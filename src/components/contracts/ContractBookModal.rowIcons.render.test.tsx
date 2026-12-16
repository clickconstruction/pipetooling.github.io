// @vitest-environment jsdom
/**
 * A paper's row in the Contract library (v2.9294, the owner's pick *rows, way B*): **Send to…** keeps its words
 * and every other press is an icon, still found by the name it always had.
 *   - At a desk each icon is a small press with its name ready to hang under it.
 *   - On a phone **Send to…** stands first across the row, and each icon stands over its word in one row.
 *   - **Load into form** is the one filled icon and stands first, where the library was opened to pick a paper.
 * Every name here is made up.
 */
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/supabase', () => {
  const chain = (answer: { data: unknown; error: unknown }) => {
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'order', 'limit', 'is']) b[m] = () => b
    b.single = () => Promise.resolve(answer)
    b.then = (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve(answer).then(ok, bad)
    return b
  }
  return {
    supabase: {
      from: () => ({ select: () => chain({ data: [], error: null }) }),
      rpc: () => Promise.resolve({ data: null, error: null }),
    },
  }
})

import { renderWithProviders } from '../../test/renderSmokeMocks'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { ContractBookModal, type ContractBookTemplateDocument } from './ContractBookModal'

const PACKETS = [{ id: 't1', name: 'ZZ Test outside companies', sequence_order: 1 }] as never[]
const PAPER = 'ZZ Test vendor secrecy'
const doc = (over: Partial<ContractBookTemplateDocument> = {}): ContractBookTemplateDocument =>
  ({ id: 'd1', template_id: 't1', document_name: PAPER, sequence_order: 1, book_body_html: '<p>Placeholder words.</p>', book_body_format: 'html', tags: ['vendors'], canonical_document_url: null, updated_at: '2026-11-01T00:00:00Z', book_version_date: '2026-10-01', audience: 'sub', ...over }) as ContractBookTemplateDocument

function ui(docs: ContractBookTemplateDocument[], over: { onQuickSend?: (name: string) => void; onPickEntry?: (row: ContractBookTemplateDocument) => void } = {}) {
  return <ContractBookModal open embedded onClose={() => {}} templates={PACKETS} templateDocuments={docs} onSaved={() => {}} onQuickSend={over.onQuickSend} onPickEntry={over.onPickEntry} />
}

/** The window's own phone question is `(max-width: 660px)`. */
function stubLibraryWidth(narrow: boolean): void {
  const answer = (query: string) => ({ matches: narrow && query.includes('max-width: 660px'), media: query, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false })
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: answer })
}

const presses = () => screen.getByTestId('contract-book-row-presses')
const names = (within_: HTMLElement) => Array.from(within_.querySelectorAll('button')).map((b) => b.getAttribute('aria-label'))
const press = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement
const isIcon = (b: HTMLElement) => b.classList.contains('iconPress') && b.querySelector('svg') != null

afterEach(() => {
  cleanup()
  stubLibraryWidth(false)
})

describe('a paper’s row at a desk', () => {
  it('draws Send to… in words and the other five as icons, in their order, under the names they always had', () => {
    stubLibraryWidth(false)
    renderWithProviders(ui([doc()], { onQuickSend: () => {} }))
    expect(names(presses())).toEqual([`Send to… ${PAPER}`, `Preview ${PAPER}`, `View ${PAPER}`, `Edit ${PAPER}`, `Make a copy of ${PAPER}`, `History ${PAPER}`])
    const send = press(`Send to… ${PAPER}`)
    expect(send.textContent).toBe('Send to…')
    expect(isIcon(send)).toBe(false)
    expect(send.getAttribute('title')).toBe(`Send ${PAPER} to a person`)
    for (const [name, label] of [['Preview', 'Preview'], ['View', 'View'], ['Edit', 'Edit'], ['Make a copy of', 'Make a copy'], ['History', 'History']] as const) {
      const b = press(`${name} ${PAPER}`)
      expect(isIcon(b)).toBe(true)
      expect(b.hasAttribute('data-stacked')).toBe(false)
      // No word stands in the press. Its name waits in the label that hangs under it.
      expect(b.querySelector('.iconPressWord')).toBeNull()
      expect(b.querySelector('.iconPressTip')!.firstChild!.textContent).toBe(label)
      expect(b.hasAttribute('title')).toBe(false)
      expect(b.getAttribute('data-tip-side')).toBe('end')
    }
  })

  it('keeps what each press carried: the hooks, the sentences and the region View opens', () => {
    renderWithProviders(ui([doc()]))
    const said = (name: string) => document.getElementById(press(name).getAttribute('aria-describedby')!)!.textContent
    expect(said(`Preview ${PAPER}`)).toBe('Open a full-page preview in a new tab')
    expect(said(`Make a copy of ${PAPER}`)).toBe('Start a new paper with these words. This paper stays as it is.')
    expect(said(`History ${PAPER}`)).toBe('Every version of this paper and every copy sent')
    expect(press(`Edit ${PAPER}`).getAttribute('data-edit-press')).toBe('d1')
    expect(press(`Make a copy of ${PAPER}`).getAttribute('data-make-a-copy-press')).toBe('d1')
    expect(press(`History ${PAPER}`).getAttribute('data-paper-history-press')).toBe('d1')
    const view = press(`View ${PAPER}`)
    expect(view.id).toBe('contract-book-view-trigger-d1')
    expect(view.getAttribute('aria-controls')).toBe('contract-book-view-d1')
    expect(view.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(view)
    expect(view.getAttribute('aria-expanded')).toBe('true')
    expect(within(screen.getByRole('region', { name: `View ${PAPER}` })).getByText('Placeholder words.')).toBeTruthy()
  })

  it('a paper with no words has a dead Preview that says why', () => {
    renderWithProviders(ui([doc({ book_body_html: null })]))
    const preview = press(`Preview ${PAPER}`)
    expect(preview.disabled).toBe(true)
    expect(document.getElementById(preview.getAttribute('aria-describedby')!)!.textContent).toBe('Add a library body to enable preview')
  })

  it('opened to pick a paper, Load into form is the one filled icon and stands first, with no copy and no history', () => {
    const picked: string[] = []
    renderWithProviders(ui([doc(), doc({ id: 'd2', document_name: 'ZZ Test empty paper', book_body_html: null })], { onPickEntry: (row) => picked.push(row.id) }))
    const [full, empty] = screen.getAllByTestId('contract-book-row-presses')
    expect(names(full!)).toEqual(['Load into form', `Preview ${PAPER}`, `View ${PAPER}`, `Edit ${PAPER}`])
    const load = within(full!).getByRole('button', { name: 'Load into form' })
    expect(isIcon(load)).toBe(true)
    expect(load.style.background).toBe('rgb(124, 58, 237)')
    expect(load.style.color).toBe('rgb(255, 255, 255)')
    fireEvent.click(load)
    expect(picked).toEqual(['d1'])
    // Dead, it wears the theme's own dead pair and says what is missing.
    const dead = within(empty!).getByRole('button', { name: 'Load into form' }) as HTMLButtonElement
    expect(dead.disabled).toBe(true)
    expect(dead.style.background).toBe(DEAD_PRESS_FILL)
    expect(dead.style.color).toBe(DEAD_PRESS_TEXT)
    expect(document.getElementById(dead.getAttribute('aria-describedby')!)!.textContent).toBe('Add library body or canonical document URL to load into the form')
  })
})

describe('a paper’s row on a phone', () => {
  it('stands Send to… across the row, then each icon over its word in one row of equal columns', () => {
    stubLibraryWidth(true)
    renderWithProviders(ui([doc()], { onQuickSend: () => {} }))
    expect(names(presses())).toEqual([`Send to… ${PAPER}`, `Preview ${PAPER}`, `View ${PAPER}`, `Edit ${PAPER}`, `Make a copy of ${PAPER}`, `History ${PAPER}`])
    const send = press(`Send to… ${PAPER}`)
    expect(send.textContent).toBe('Send to…')
    expect(send.style.width).toBe('100%')
    expect(send.style.minHeight).toBe('44px')
    expect(send.parentElement).toBe(presses())
    const icons = screen.getByTestId('contract-book-row-icons')
    expect(icons.style.display).toBe('grid')
    expect(icons.style.gridAutoColumns).toBe('minmax(0, 1fr)')
    expect(icons.contains(send)).toBe(false)
    const words = Array.from(icons.querySelectorAll('button')).map((b) => {
      expect(isIcon(b)).toBe(true)
      expect(b.hasAttribute('data-stacked')).toBe(true)
      return b.querySelector('.iconPressWord')!.textContent
    })
    // Make a copy reads Copy under its icon. A screen reader still hears the whole name.
    expect(words).toEqual(['Preview', 'View', 'Edit', 'Copy', 'History'])
    expect(press(`Make a copy of ${PAPER}`).querySelector('.iconPressTip')!.firstChild!.textContent).toBe('Make a copy')
  })

  it('Load into form stands first over its own words', () => {
    stubLibraryWidth(true)
    renderWithProviders(ui([doc()], { onPickEntry: () => {} }))
    const icons = screen.getByTestId('contract-book-row-icons')
    expect(Array.from(icons.querySelectorAll('.iconPressWord')).map((w) => w.textContent)).toEqual(['Load into form', 'Preview', 'View', 'Edit'])
  })
})
