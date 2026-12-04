// @vitest-environment jsdom
/**
 * The Contract library asks before it closes on unsaved words (finding 755). With words typed into the Add or Edit
 * form and not saved, Escape and **Close** used to shut the window and drop them with no asking. The window now opens
 * one ask. **Keep editing** leaves the form, its words and the cursor where they were. **Close without saving**
 * closes. A form with nothing changed closes at once, as it always did. The Contract Book opened by itself asks the
 * same way. Placeholder words and made-up names only.
 *
 * The form's own **Cancel** asks too (finding 793; it used to drop the words and ask nothing), and the ask lists
 * what would be lost, one changed box a line, the old words and then the new, on every road into it.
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
import { LIBRARY_CLOSE_ASK_WORDS, LIBRARY_LOST_WORDS, LOST_SIDE_MAX } from '../../lib/contracts/libraryUnsaved'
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

  it('a new choice of who signs a secrecy paper asks too, by the choice’s own words (punch list #457)', () => {
    const onClose = vi.fn()
    renderWithProviders(<ContractLibraryModal open onClose={onClose} templates={any(TEMPLATES)} templateDocuments={any([{ ...BOOK[0], tags: ['secrecy'] }])} assignments={[]} personDocuments={[]} canDeletePeopleContracts onSaved={() => {}} canUseFormStudio={false} />)
    fireEvent.click(press('Edit ZZ Test site rules'))
    // The form as it opened holds nothing unsaved.
    escape()
    expect(ask()).toBeNull()
    expect(onClose).toHaveBeenCalledTimes(1)
    fireEvent.change(screen.getByLabelText('Who signs it'), { target: { value: 'everyone' } })
    escape()
    const window = ask() as HTMLElement
    expect(window).not.toBeNull()
    expect(window.textContent).toContain('Who signs it')
    expect(window.textContent).toContain('Not said yet')
    expect(window.textContent).toContain('Everyone on the team, once')
    expect(onClose).toHaveBeenCalledTimes(1)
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

  it('a form dropped through its own Cancel leaves nothing to ask about, and the next paper’s form starts clean', () => {
    const onClose = vi.fn()
    openLibrary(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    type('Placeholder words. More of them.')
    fireEvent.click(press('Cancel'))
    fireEvent.click(press('Close without saving'))
    fireEvent.click(press('Edit ZZ Test tool rules'))
    expect(editBox().value).toBe('Other placeholder words.')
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

/** The Add form's and the Edit form's own Cancel: the one press of that name while no ask is open. */
const cancel = () => fireEvent.click(press('Cancel'))
const editForm = () => document.getElementById('contract-book-edit-library-body')
const addForm = () => document.getElementById('contract-book-add-library-body')
/** The ask's list as a person reads it: a line a changed box, its name, the old side and the new. */
const lostList = () => within(ask() as HTMLElement).queryByRole('list', { name: LIBRARY_LOST_WORDS.list })
const lostLines = () =>
  within(lostList() as HTMLElement)
    .getAllByRole('listitem')
    .map((li) => `${li.firstElementChild?.textContent}: ${li.querySelector('[data-lost-side="from"]')?.textContent} → ${li.querySelector('[data-lost-side="to"]')?.textContent}`)
/** A paper’s body of made-up words, far longer than the window may show. */
const LONG = Array.from({ length: 120 }, (_, i) => `Placeholder sentence number ${i + 1} of the made-up paper.`).join(' ')

describe('the form’s own Cancel asks before it drops changed words (finding 793)', () => {
  it('Cancel on a changed Edit form asks, through the window Escape and Close open, and drops nothing', () => {
    const onClose = vi.fn()
    openLibrary(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    type('Placeholder words. More of them.')
    cancel()
    const window = ask() as HTMLElement
    expect(window.textContent).toContain(LIBRARY_CLOSE_ASK_WORDS.title)
    expect(window.textContent).toContain(LIBRARY_CLOSE_ASK_WORDS.body)
    expect(within(window).getAllByRole('button').map((b) => b.textContent)).toEqual(['Keep editing', 'Close without saving'])
    expect(document.activeElement?.textContent).toBe('Keep editing')
    expect(editBox().value).toBe('Placeholder words. More of them.')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('Keep editing leaves the form and its words', () => {
    const onClose = vi.fn()
    openLibrary(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    type('Placeholder words. More of them.')
    cancel()
    fireEvent.click(press('Keep editing'))
    expect(ask()).toBeNull()
    expect(editForm()).not.toBeNull()
    expect(editBox().value).toBe('Placeholder words. More of them.')
    // Escape on the ask keeps editing too.
    cancel()
    escape()
    expect(ask()).toBeNull()
    expect(editBox().value).toBe('Placeholder words. More of them.')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('Close without saving drops the words and shuts the form, the library stays, and the cursor goes to the row’s Edit', async () => {
    const onClose = vi.fn()
    openLibrary(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    type('Placeholder words. More of them.')
    cancel()
    fireEvent.click(press('Close without saving'))
    expect(ask()).toBeNull()
    expect(editForm()).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    await waitFor(() => expect(document.activeElement).toBe(press('Edit ZZ Test site rules')))
    // The paper opens again on its own words: nothing typed was kept.
    fireEvent.click(press('Edit ZZ Test site rules'))
    expect(editBox().value).toBe('Placeholder words.')
  })

  it('Cancel on an Edit form with nothing changed shuts it at once, and so does a change put back by hand', () => {
    const onClose = vi.fn()
    openLibrary(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    cancel()
    expect(ask()).toBeNull()
    expect(editForm()).toBeNull()
    fireEvent.click(press('Edit ZZ Test site rules'))
    type('Placeholder words. More of them.')
    type('Placeholder words.')
    cancel()
    expect(ask()).toBeNull()
    expect(editForm()).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('the Add form’s Cancel asks once something is typed, and not while the form is empty', () => {
    const onClose = vi.fn()
    openLibrary(onClose)
    fireEvent.click(press('Add Contract'))
    cancel()
    expect(ask()).toBeNull()
    expect(addForm()).toBeNull()
    fireEvent.click(press('Add Contract'))
    type('Placeholder words for a new paper.')
    cancel()
    expect(ask()).not.toBeNull()
    expect(lostLines()).toEqual(['Library body: empty → Placeholder words for a new paper.'])
    fireEvent.click(press('Keep editing'))
    expect(editBox().value).toBe('Placeholder words for a new paper.')
    cancel()
    fireEvent.click(press('Close without saving'))
    expect(addForm()).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('a copy’s form cancels at once until one of its words is changed', () => {
    openLibrary(vi.fn())
    fireEvent.click(press('Make a copy of ZZ Test site rules'))
    cancel()
    expect(ask()).toBeNull()
    expect(addForm()).toBeNull()
    fireEvent.click(press('Make a copy of ZZ Test site rules'))
    type('Placeholder words, changed for the copy.')
    cancel()
    expect(lostLines()).toEqual(['Library body: Placeholder words. → Placeholder words, changed for the copy.'])
  })

  it('the Contract Book opened by itself asks on Cancel the same way', () => {
    const onClose = vi.fn()
    openBook(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    cancel()
    expect(ask()).toBeNull()
    expect(editForm()).toBeNull()
    fireEvent.click(press('Edit ZZ Test site rules'))
    fireEvent.change(screen.getByLabelText('Document name'), { target: { value: 'ZZ Test site rules, second' } })
    cancel()
    expect(lostLines()).toEqual(['Document name: ZZ Test site rules → ZZ Test site rules, second'])
    fireEvent.click(press('Keep editing'))
    expect((screen.getByLabelText('Document name') as HTMLInputElement).value).toBe('ZZ Test site rules, second')
    cancel()
    fireEvent.click(press('Close without saving'))
    expect(editForm()).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
  })
})

describe('the ask lists what would be lost, old then new (finding 793)', () => {
  it('a name, the tick and the words each get a line, in the form’s order, the old side then the new', () => {
    openLibrary(vi.fn())
    fireEvent.click(press('Edit ZZ Test site rules'))
    type('Placeholder words. More of them.')
    fireEvent.click(screen.getByLabelText('Secrecy agreement'))
    fireEvent.change(screen.getByLabelText('Document name'), { target: { value: 'ZZ Test site rules, second' } })
    cancel()
    expect(lostLines()).toEqual([
      'Document name: ZZ Test site rules → ZZ Test site rules, second',
      'Library body: Placeholder words. → Placeholder words. More of them.',
      'Secrecy agreement: Not ticked → Ticked',
    ])
    // A screen reader hears words where the eye has the arrow, and the arrow is kept from it.
    const first = within(lostList() as HTMLElement).getAllByRole('listitem')[0]!
    expect(first.textContent).toBe('Document namewas ZZ Test site rules → , now ZZ Test site rules, second')
    expect(first.querySelector('[aria-hidden="true"]')?.textContent).toBe(' → ')
    // The new side is the bold one, and the old one is not.
    expect(first.querySelector('[data-lost-side="to"]')?.closest('b')).not.toBeNull()
    expect(first.querySelector('[data-lost-side="from"]')?.closest('b')).toBeNull()
  })

  it('the list stands under the ask’s words and over its presses, in a box that scrolls', () => {
    openLibrary(vi.fn())
    fireEvent.click(press('Edit ZZ Test site rules'))
    type('Placeholder words. More of them.')
    cancel()
    const window = (ask() as HTMLElement).firstElementChild as HTMLElement
    expect([...window.children].map((el) => el.tagName)).toEqual(['H3', 'P', 'DIV', 'DIV'])
    const list = lostList() as HTMLElement
    expect(window.children[2]!.contains(list)).toBe(true)
    expect(list.style.overflowY).toBe('auto')
    expect(list.style.maxHeight).not.toBe('')
  })

  it('the list shows on every road into the ask: Escape, Close, a tab, Edit on another row, Make a copy and Add Contract', () => {
    openLibrary(vi.fn())
    fireEvent.click(press('Edit ZZ Test site rules'))
    type('Placeholder words. More of them.')
    const line = ['Library body: Placeholder words. → Placeholder words. More of them.']
    const roads: Array<() => void> = [
      escape,
      () => fireEvent.click(press('Close')),
      () => fireEvent.click(screen.getByRole('tab', { name: /Packets/ })),
      () => fireEvent.click(press('Edit ZZ Test tool rules')),
      () => fireEvent.click(press('Make a copy of ZZ Test tool rules')),
      () => fireEvent.click(press('Add Contract')),
      cancel,
    ]
    for (const road of roads) {
      road()
      expect(lostLines()).toEqual(line)
      fireEvent.click(press('Keep editing'))
      expect(ask()).toBeNull()
    }
  })

  it('the list is read as the ask opens: words typed after Keep editing are in the next one', () => {
    openLibrary(vi.fn())
    fireEvent.click(press('Edit ZZ Test site rules'))
    type('Placeholder words. More of them.')
    cancel()
    fireEvent.click(press('Keep editing'))
    type('Placeholder words. More of them, and more again.')
    fireEvent.change(screen.getByLabelText('Tags (comma-separated)'), { target: { value: 'made-up' } })
    cancel()
    expect(lostLines()).toEqual(['Library body: Placeholder words. → Placeholder words. More of them, and more again.', 'Tags: empty → made-up'])
    // *empty* is a word about the box: it is not drawn as a value.
    expect(lostList()!.querySelector('[data-lost-field="tags"] [data-lost-side="from"]')?.closest('b')).toBeNull()
  })

  it('a long paper is never shown whole: each side is the words around the change', () => {
    const book = [{ ...BOOK[0]!, book_body_html: LONG }, BOOK[1]!]
    renderWithProviders(<ContractLibraryModal open onClose={() => {}} templates={any(TEMPLATES)} templateDocuments={any(book)} assignments={[]} personDocuments={[]} canDeletePeopleContracts onSaved={() => {}} canUseFormStudio={false} />)
    fireEvent.click(press('Edit ZZ Test site rules'))
    type(LONG.replace('number 60 of', 'number sixty of'))
    cancel()
    expect(lostLines()).toEqual(['Library body: …Placeholder sentence number 60 of the made-up paper.… → …Placeholder sentence number sixty of the made-up paper.…'])
    expect((ask() as HTMLElement).textContent!.length).toBeLessThan(2 * LOST_SIDE_MAX + 400)
  })

  it('a change in spacing alone says so on its line', () => {
    openLibrary(vi.fn())
    fireEvent.click(press('Edit ZZ Test site rules'))
    type('Placeholder  words.\n')
    cancel()
    const [line] = within(lostList() as HTMLElement).getAllByRole('listitem')
    expect(line!.textContent).toBe(`Library body${LIBRARY_LOST_WORDS.spacing}`)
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
