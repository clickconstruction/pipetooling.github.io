// @vitest-environment jsdom
/**
 * The Contract library asks before it closes on unsaved words (finding 755). With words typed into the Add or Edit
 * form and not saved, Escape and **Close** used to shut the window and drop them with no asking. The window now opens
 * one ask. **Keep editing** leaves the form, its words and the cursor where they were. **Close without saving**
 * closes. A form with nothing changed closes at once, as it always did. The Contract Book opened by itself asks the
 * same way. Placeholder words and made-up names only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'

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

function openLibrary(onClose: () => void) {
  renderWithProviders(<ContractLibraryModal open onClose={onClose} templates={any(TEMPLATES)} templateDocuments={any(BOOK)} assignments={[]} personDocuments={[]} canDeletePeopleContracts onSaved={() => {}} canUseFormStudio={false} />)
}
function openBook(onClose: () => void) {
  renderWithProviders(<ContractBookModal open onClose={onClose} templates={any(TEMPLATES)} templateDocuments={any(BOOK)} onSaved={() => {}} />)
}
const press = (name: string | RegExp) => screen.getByRole('button', { name })
/** The words box of whichever form is open: the Add form says its words are optional. */
const editBox = () => (document.getElementById('contract-book-edit-library-body') ?? document.getElementById('contract-book-add-library-body')) as HTMLTextAreaElement
const ask = () => screen.queryByRole('alertdialog')
const type = (words: string) => fireEvent.change(editBox(), { target: { value: words } })
/** Escape as a person presses it: on whatever holds the cursor. */
const escape = () => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })

beforeEach(() => resetModalStackForTests())
afterEach(cleanup)

describe('the Contract library, closing on unsaved words (finding 755)', () => {
  it('Escape on an Edit form with words typed asks, and closes nothing', () => {
    const onClose = vi.fn()
    openLibrary(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    type('Placeholder words. More of them.')
    editBox().focus()
    escape()
    expect(onClose).not.toHaveBeenCalled()
    const window = ask() as HTMLElement
    expect(window.textContent).toContain(LIBRARY_CLOSE_ASK_WORDS.title)
    expect(window.textContent).toContain(LIBRARY_CLOSE_ASK_WORDS.body)
    expect(within(window).getAllByRole('button').map((b) => b.textContent)).toEqual(['Keep editing', 'Close without saving'])
    // The safe press holds the cursor.
    expect(document.activeElement?.textContent).toBe('Keep editing')
  })

  it('Keep editing leaves the form and its words, and hands the cursor back to the box', () => {
    const onClose = vi.fn()
    openLibrary(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    type('Placeholder words. More of them.')
    editBox().focus()
    escape()
    fireEvent.click(press('Keep editing'))
    expect(ask()).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    expect(editBox().value).toBe('Placeholder words. More of them.')
    expect(document.activeElement).toBe(editBox())
  })

  it('Escape on the ask keeps editing, and a third Escape asks again', () => {
    const onClose = vi.fn()
    openLibrary(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    type('Placeholder words. More of them.')
    editBox().focus()
    escape()
    expect(ask()).not.toBeNull()
    escape()
    expect(ask()).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    expect(editBox().value).toBe('Placeholder words. More of them.')
    escape()
    expect(ask()).not.toBeNull()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('Close without saving closes the window', () => {
    const onClose = vi.fn()
    openLibrary(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    type('Placeholder words. More of them.')
    escape()
    fireEvent.click(press('Close without saving'))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(ask()).toBeNull()
  })

  it('the Close press asks the same way', () => {
    const onClose = vi.fn()
    openLibrary(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    type('Placeholder words. More of them.')
    fireEvent.click(press('Close'))
    expect(onClose).not.toHaveBeenCalled()
    expect(ask()).not.toBeNull()
    fireEvent.click(press('Close without saving'))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('an Edit form with nothing changed closes at once, and so does a change put back by hand', () => {
    const onClose = vi.fn()
    openLibrary(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    escape()
    expect(ask()).toBeNull()
    expect(onClose).toHaveBeenCalledTimes(1)
    type('Placeholder words. More of them.')
    type('Placeholder words.')
    fireEvent.click(press('Close'))
    expect(ask()).toBeNull()
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('a change in a box other than the words asks too', () => {
    const onClose = vi.fn()
    openLibrary(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    fireEvent.change(screen.getByLabelText('Document name'), { target: { value: 'ZZ Test site rules, second' } })
    escape()
    expect(ask()).not.toBeNull()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('the Add form asks once something is typed, and not while it is empty', () => {
    const onClose = vi.fn()
    openLibrary(onClose)
    fireEvent.click(press('Add Contract'))
    escape()
    expect(ask()).toBeNull()
    expect(onClose).toHaveBeenCalledTimes(1)
    type('Placeholder words for a new paper.')
    escape()
    expect(ask()).not.toBeNull()
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('a copy’s form opens on the first paper’s words and asks nothing until one is changed', () => {
    const onClose = vi.fn()
    openLibrary(onClose)
    fireEvent.click(press('Make a copy of ZZ Test site rules'))
    expect(editBox().value).toBe('Placeholder words.')
    escape()
    expect(ask()).toBeNull()
    expect(onClose).toHaveBeenCalledTimes(1)
    type('Placeholder words, changed for the copy.')
    escape()
    expect(ask()).not.toBeNull()
  })

  it('a form left by its own Cancel leaves nothing to ask about, and the next paper’s form starts clean', () => {
    const onClose = vi.fn()
    openLibrary(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    type('Placeholder words. More of them.')
    fireEvent.click(press('Cancel'))
    fireEvent.click(press('Edit ZZ Test tool rules'))
    escape()
    expect(ask()).toBeNull()
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('Escape pressed with no draw since the last letter still asks (finding 771)', async () => {
    const onClose = vi.fn()
    openLibrary(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    const box = editBox()
    box.focus()
    // The letter and the key go straight to the page, as a browser sends them. `fireEvent` would wrap each in `act`,
    // which lets every draw the letter set off finish before the key: the gap this finding is about.
    const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    const before = env.IS_REACT_ACT_ENVIRONMENT
    env.IS_REACT_ACT_ENVIRONMENT = false
    try {
      const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
      setValue?.call(box, 'Placeholder words. More of them.')
      box.dispatchEvent(new Event('input', { bubbles: true }))
      box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      expect(onClose).not.toHaveBeenCalled()
    } finally {
      env.IS_REACT_ACT_ENVIRONMENT = before
    }
    await waitFor(() => expect(ask()).not.toBeNull())
    expect(onClose).not.toHaveBeenCalled()
    expect(editBox().value).toBe('Placeholder words. More of them.')
  })

  it('with no form open the window closes at once, as it always did', () => {
    const onClose = vi.fn()
    openLibrary(onClose)
    escape()
    expect(onClose).toHaveBeenCalledTimes(1)
    fireEvent.click(press('Close'))
    expect(onClose).toHaveBeenCalledTimes(2)
    expect(ask()).toBeNull()
  })
})

describe('the Contract Book opened by itself, closing on unsaved words', () => {
  it('Escape and Close both ask, Keep editing keeps the words, and Close without saving closes', () => {
    const onClose = vi.fn()
    openBook(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    type('Placeholder words. More of them.')
    editBox().focus()
    escape()
    expect(onClose).not.toHaveBeenCalled()
    expect(ask()).not.toBeNull()
    // Escape on the ask keeps editing: the window under it stays.
    escape()
    expect(ask()).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    expect(editBox().value).toBe('Placeholder words. More of them.')
    expect(document.activeElement).toBe(editBox())
    fireEvent.click(press('Close'))
    expect(ask()).not.toBeNull()
    fireEvent.click(press('Close without saving'))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('with nothing changed it closes at once', () => {
    const onClose = vi.fn()
    openBook(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    escape()
    expect(ask()).toBeNull()
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
