// @vitest-environment jsdom
/**
 * The Contract library asks before a press replaces a form that holds unsaved words (finding 757). Since finding 755
 * Escape and **Close** ask. Another tab of the library, **Edit** or **Make a copy** on another row, and **Add
 * Contract** over an Edit form still took the form away with no asking. Each now opens the same ask. **Keep
 * editing** leaves the form and its words. **Close without saving** does what the press was for. A form with nothing
 * changed is replaced at once, as it always was. Placeholder words and made-up names only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('./ContractScopeLibraryTab', () => ({ ContractScopeLibraryTab: () => <div data-testid="the-scope-list" /> }))
vi.mock('./formStudio/FormStudio', () => ({ FormStudio: () => <div data-testid="the-forms-list" /> }))

import { renderWithProviders } from '../../test/renderSmokeMocks'
import { resetModalStackForTests } from '../../lib/modalStack'
import { LIBRARY_CLOSE_ASK_WORDS } from '../../lib/contracts/libraryUnsaved'
import { ContractLibraryModal } from './ContractLibraryModal'
import { ContractBookModal } from './ContractBookModal'

const TEMPLATES = [{ id: 't1', name: 'ZZ Test papers', sequence_order: 1 }]
const BOOK = [
  { id: 'b1', template_id: 't1', document_name: 'ZZ Test site rules', sequence_order: 1, book_body_html: 'Placeholder words.', book_body_format: 'plain', tags: [], canonical_document_url: null, updated_at: '2026-11-20T15:00:00Z', book_version_date: null, audience: 'staff', form_template_id: null, settings_def: null },
  { id: 'b2', template_id: 't1', document_name: 'ZZ Test tool rules', sequence_order: 2, book_body_html: 'Other placeholder words.', book_body_format: 'plain', tags: [], canonical_document_url: null, updated_at: '2026-11-21T15:00:00Z', book_version_date: null, audience: 'staff', form_template_id: null, settings_def: null },
]
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const any = (x: unknown) => x as any

function openLibrary(onClose: () => void = () => {}) {
  renderWithProviders(<ContractLibraryModal open onClose={onClose} templates={any(TEMPLATES)} templateDocuments={any(BOOK)} assignments={[]} personDocuments={[]} canDeletePeopleContracts onSaved={() => {}} canUseFormStudio={false} />)
}
function openBook(onClose: () => void = () => {}) {
  renderWithProviders(<ContractBookModal open onClose={onClose} templates={any(TEMPLATES)} templateDocuments={any(BOOK)} onSaved={() => {}} />)
}
const press = (name: string | RegExp) => screen.getByRole('button', { name })
const tab = (name: RegExp) => screen.getByRole('tab', { name })
const editBox = () => document.getElementById('contract-book-edit-library-body') as HTMLTextAreaElement | null
const addBox = () => document.getElementById('contract-book-add-library-body') as HTMLTextAreaElement | null
const ask = () => screen.queryByRole('alertdialog')
const typeInEdit = (words: string) => fireEvent.change(editBox() as HTMLTextAreaElement, { target: { value: words } })
const nameBox = () => screen.getByLabelText('Document name') as HTMLInputElement

beforeEach(() => resetModalStackForTests())
afterEach(cleanup)

describe('the Contract library, a press that replaces a changed form (finding 757)', () => {
  it('another tab asks first, and Keep editing leaves the tab, the form and its words', () => {
    openLibrary()
    fireEvent.click(press('Edit ZZ Test site rules'))
    typeInEdit('Placeholder words. More of them.')
    fireEvent.click(tab(/^Packets/))
    const window = ask() as HTMLElement
    expect(window.textContent).toContain(LIBRARY_CLOSE_ASK_WORDS.title)
    expect(tab(/^Documents/).getAttribute('aria-selected')).toBe('true')
    fireEvent.click(press('Keep editing'))
    expect(ask()).toBeNull()
    expect(tab(/^Documents/).getAttribute('aria-selected')).toBe('true')
    expect(editBox()?.value).toBe('Placeholder words. More of them.')
  })

  it('Close without saving on that ask opens the tab that was pressed, and closes no window', () => {
    const onClose = vi.fn()
    openLibrary(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    typeInEdit('Placeholder words. More of them.')
    fireEvent.click(tab(/^Scope/))
    fireEvent.click(press('Close without saving'))
    expect(ask()).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    expect(tab(/^Scope/).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByTestId('the-scope-list')).toBeTruthy()
    // Back on Documents no form is open, and the next tab press asks nothing.
    fireEvent.click(tab(/^Documents/))
    expect(editBox()).toBeNull()
    fireEvent.click(tab(/^Packets/))
    expect(ask()).toBeNull()
    expect(tab(/^Packets/).getAttribute('aria-selected')).toBe('true')
  })

  it('a press on the tab already open asks nothing', () => {
    openLibrary()
    fireEvent.click(press('Edit ZZ Test site rules'))
    typeInEdit('Placeholder words. More of them.')
    fireEvent.click(tab(/^Documents/))
    expect(ask()).toBeNull()
    expect(editBox()?.value).toBe('Placeholder words. More of them.')
  })

  it('Edit on another row asks first, and Keep editing leaves the first paper’s form', () => {
    openLibrary()
    fireEvent.click(press('Edit ZZ Test site rules'))
    typeInEdit('Placeholder words. More of them.')
    fireEvent.click(press('Edit ZZ Test tool rules'))
    expect(ask()).not.toBeNull()
    expect(nameBox().value).toBe('ZZ Test site rules')
    fireEvent.click(press('Keep editing'))
    expect(nameBox().value).toBe('ZZ Test site rules')
    expect(editBox()?.value).toBe('Placeholder words. More of them.')
  })

  it('Close without saving on that ask opens the other paper’s form, which starts clean', () => {
    const onClose = vi.fn()
    openLibrary(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    typeInEdit('Placeholder words. More of them.')
    fireEvent.click(press('Edit ZZ Test tool rules'))
    fireEvent.click(press('Close without saving'))
    expect(ask()).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    expect(nameBox().value).toBe('ZZ Test tool rules')
    expect(editBox()?.value).toBe('Other placeholder words.')
    // Nothing is changed in the new form, so the next press replaces it at once.
    fireEvent.click(press('Edit ZZ Test site rules'))
    expect(ask()).toBeNull()
    expect(editBox()?.value).toBe('Placeholder words.')
  })

  it('Make a copy on another row asks first, then opens the copy’s form', () => {
    openLibrary()
    fireEvent.click(press('Edit ZZ Test site rules'))
    typeInEdit('Placeholder words. More of them.')
    fireEvent.click(press('Make a copy of ZZ Test tool rules'))
    expect(ask()).not.toBeNull()
    expect(addBox()).toBeNull()
    fireEvent.click(press('Close without saving'))
    expect(ask()).toBeNull()
    expect(editBox()).toBeNull()
    expect(addBox()?.value).toBe('Other placeholder words.')
  })

  it('Add Contract over a changed Edit form asks first', () => {
    openLibrary()
    fireEvent.click(press('Edit ZZ Test site rules'))
    typeInEdit('Placeholder words. More of them.')
    fireEvent.click(press('Add Contract'))
    expect(ask()).not.toBeNull()
    fireEvent.click(press('Keep editing'))
    expect(editBox()?.value).toBe('Placeholder words. More of them.')
    expect(addBox()).toBeNull()
  })

  it('a changed Add form is asked about before Edit on a row replaces it', () => {
    openLibrary()
    fireEvent.click(press('Add Contract'))
    fireEvent.change(addBox() as HTMLTextAreaElement, { target: { value: 'Placeholder words for a new paper.' } })
    fireEvent.click(press('Edit ZZ Test tool rules'))
    expect(ask()).not.toBeNull()
    fireEvent.click(press('Keep editing'))
    expect(addBox()?.value).toBe('Placeholder words for a new paper.')
  })

  it('a form with nothing changed is replaced at once, by a tab and by a row', () => {
    openLibrary()
    fireEvent.click(press('Edit ZZ Test site rules'))
    fireEvent.click(press('Edit ZZ Test tool rules'))
    expect(ask()).toBeNull()
    expect(nameBox().value).toBe('ZZ Test tool rules')
    fireEvent.click(tab(/^Packets/))
    expect(ask()).toBeNull()
    expect(tab(/^Packets/).getAttribute('aria-selected')).toBe('true')
  })

  it('Escape on the ask keeps editing and replaces nothing', () => {
    const onClose = vi.fn()
    openLibrary(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    typeInEdit('Placeholder words. More of them.')
    fireEvent.click(press('Edit ZZ Test tool rules'))
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    expect(ask()).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    expect(nameBox().value).toBe('ZZ Test site rules')
    expect(editBox()?.value).toBe('Placeholder words. More of them.')
  })
})

describe('the Contract Book opened by itself, a press that replaces a changed form', () => {
  it('Edit and Make a copy on another row ask with the window’s own ask', () => {
    const onClose = vi.fn()
    openBook(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    typeInEdit('Placeholder words. More of them.')
    fireEvent.click(press('Edit ZZ Test tool rules'))
    expect(ask()).not.toBeNull()
    fireEvent.click(press('Keep editing'))
    expect(editBox()?.value).toBe('Placeholder words. More of them.')
    fireEvent.click(press('Make a copy of ZZ Test tool rules'))
    expect(ask()).not.toBeNull()
    fireEvent.click(press('Close without saving'))
    expect(onClose).not.toHaveBeenCalled()
    expect(addBox()?.value).toBe('Other placeholder words.')
  })
})
