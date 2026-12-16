// @vitest-environment jsdom
/**
 * **Add a blank** in the Contract library's forms (punch list #459). One press opens the list of blanks that fill, a
 * pick puts the key where the cursor stood, the form names the blanks the paper holds, and the signer's view draws a
 * blank as its plain name in a pill. Placeholder words and made-up names only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('./ContractScopeLibraryTab', () => ({ ContractScopeLibraryTab: () => <div data-testid="the-scope-list" /> }))
vi.mock('./formStudio/FormStudio', () => ({ FormStudio: () => <div data-testid="the-forms-list" /> }))

import { renderWithProviders } from '../../test/renderSmokeMocks'
import { resetModalStackForTests } from '../../lib/modalStack'
import { ContractLibraryModal } from './ContractLibraryModal'
import { ContractBookModal } from './ContractBookModal'

const TEMPLATES = [{ id: 't1', name: 'ZZ Test papers', sequence_order: 1 }]
const BOOK = [{ id: 'b1', template_id: 't1', document_name: 'ZZ Test site rules', sequence_order: 1, book_body_html: 'Placeholder words for .', book_body_format: 'plain', tags: [], canonical_document_url: null, updated_at: '2026-11-20T15:00:00Z', book_version_date: null, audience: 'staff', form_template_id: null, settings_def: null }]
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const any = (x: unknown) => x as any

function openLibrary(onClose = () => {}) {
  renderWithProviders(<ContractLibraryModal open onClose={onClose} templates={any(TEMPLATES)} templateDocuments={any(BOOK)} assignments={[]} personDocuments={[]} canDeletePeopleContracts onSaved={() => {}} canUseFormStudio={false} />)
}
const press = (name: string | RegExp) => screen.getByRole('button', { name })
const editBox = () => screen.getByLabelText('Library body') as HTMLTextAreaElement

beforeEach(() => resetModalStackForTests())
afterEach(cleanup)

describe('Add a blank, in Edit', () => {
  it('opens a list of the eight blanks that fill, each with where its value comes from', () => {
    openLibrary()
    fireEvent.click(press('Edit ZZ Test site rules'))
    expect(screen.queryByRole('group', { name: 'Blanks to add' })).toBeNull()
    fireEvent.click(press('Add a blank'))
    const list = screen.getByRole('group', { name: 'Blanks to add' })
    expect(within(list).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Our company’s name', 'Who an outside paper goes to', 'The signer’s name', 'The signer’s title', 'The code name', 'The site’s address', 'The site contact’s name', 'The site contact’s phone'])
    expect(list.textContent).toContain('The site’s code name, from the site.')
    expect(list.textContent).toContain('Print the site’s address on the paper')
    expect(press('Add a blank').getAttribute('aria-expanded')).toBe('true')
  })

  it('puts the blank where the cursor stood, shuts the list and hands the cursor back just past it', () => {
    openLibrary()
    fireEvent.click(press('Edit ZZ Test site rules'))
    const box = editBox()
    // The cursor stands between "for " and the full stop.
    box.setSelectionRange(22, 22)
    fireEvent.click(press('Add a blank'))
    fireEvent.click(press('The code name'))
    expect(editBox().value).toBe('Placeholder words for {code_name}.')
    expect(screen.queryByRole('group', { name: 'Blanks to add' })).toBeNull()
    expect(document.activeElement).toBe(editBox())
    expect(editBox().selectionStart).toBe(33)
    expect(editBox().selectionEnd).toBe(33)
  })

  it('names the blanks the paper holds as chips, and the signer’s view draws each as a pill with no braces', () => {
    openLibrary()
    fireEvent.click(press('Edit ZZ Test site rules'))
    expect(screen.queryByTestId('contract-book-blanks-count')).toBeNull()
    expect(screen.getByTestId('contract-book-blanks-none').textContent).toContain('Type a name in square brackets')
    editBox().setSelectionRange(22, 22)
    fireEvent.click(press('Add a blank'))
    fireEvent.click(press('The code name'))
    expect(screen.getByTestId('contract-book-blanks-count').textContent).toBe('Blanks in this paper · 1')
    expect(screen.queryByTestId('contract-book-blanks-none')).toBeNull()
    const chip = press('The code name, from the site. Show it in the words.')
    expect(chip.getAttribute('data-blank-kind')).toBe('app')
    expect(chip.getAttribute('title')).toBe('The site’s code name, from the site.')
    const read = screen.getByTestId('contract-book-edit-read')
    expect(read.querySelector('[data-paper-blank="code_name"]')?.textContent).toBe('The code name')
    expect(read.textContent).not.toContain('{code_name}')
    expect(screen.getByTestId('contract-book-edit-read-blanks').textContent).toBe('A pill is a blank the app fills. The signer reads its value in its place.')
  })

  it('says so of a blank typed by hand that nothing fills, and of braces that name no blank', () => {
    openLibrary()
    fireEvent.click(press('Edit ZZ Test site rules'))
    fireEvent.change(editBox(), { target: { value: 'Placeholder signed {base_signed_on} for {party}.' } })
    expect(screen.getByTestId('contract-book-blanks-no-source').textContent).toBe('Nothing fills The day the base was signed yet. A paper that holds it cannot be signed.')
    expect(screen.getByTestId('contract-book-blanks-other').textContent).toBe('The app fills no blank named {party}. It prints as typed.')
    expect(screen.getByTestId('contract-book-edit-read').querySelector('[data-paper-blank="base_signed_on"]')?.textContent).toBe('The day the base was signed, not set')
  })

  it('Escape shuts the list alone: the library stays open and the cursor goes back to the press', () => {
    const onClose = vi.fn()
    openLibrary(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    fireEvent.click(press('Add a blank'))
    fireEvent.keyDown(press('The code name'), { key: 'Escape' })
    expect(screen.queryByRole('group', { name: 'Blanks to add' })).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(press('Add a blank'))
  })

  // Finding 730: the press keeps the cursor after it opens the list, so that is where a person's Escape lands.
  it('Escape with the cursor on the press shuts the list alone, and the words typed stay', () => {
    const onClose = vi.fn()
    openLibrary(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    fireEvent.change(editBox(), { target: { value: 'Placeholder words not yet saved.' } })
    press('Add a blank').focus()
    fireEvent.click(press('Add a blank'))
    expect(document.activeElement).toBe(press('Add a blank'))
    fireEvent.keyDown(press('Add a blank'), { key: 'Escape' })
    expect(screen.queryByRole('group', { name: 'Blanks to add' })).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    expect(editBox().value).toBe('Placeholder words not yet saved.')
    expect(document.activeElement).toBe(press('Add a blank'))
  })

  it('the same from the box of words, and from a page with the cursor on nothing', () => {
    const onClose = vi.fn()
    openLibrary(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    fireEvent.click(press('Add a blank'))
    fireEvent.keyDown(editBox(), { key: 'Escape' })
    expect(screen.queryByRole('group', { name: 'Blanks to add' })).toBeNull()
    fireEvent.click(press('Add a blank'))
    // A browser that gives a pressed button no cursor leaves it on the page itself.
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(screen.queryByRole('group', { name: 'Blanks to add' })).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    expect(editBox()).toBeTruthy()
  })

  it('a second Escape, with the list shut, closes the library as before', () => {
    const onClose = vi.fn()
    openLibrary(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    fireEvent.click(press('Add a blank'))
    fireEvent.keyDown(press('Add a blank'), { key: 'Escape' })
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.keyDown(press('Add a blank'), { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('Add a blank, in the Contract Book opened by itself', () => {
  // The window People → Contracts opens hears Escape on its own, on the key's way down. It leaves the key to an open list.
  it('Escape with the list open shuts the list alone, and the next one closes the window', () => {
    const onClose = vi.fn()
    renderWithProviders(<ContractBookModal open onClose={onClose} templates={any(TEMPLATES)} templateDocuments={any(BOOK)} onSaved={() => {}} />)
    fireEvent.click(press('Edit ZZ Test site rules'))
    fireEvent.click(press('Add a blank'))
    fireEvent.keyDown(press('Add a blank'), { key: 'Escape' })
    expect(screen.queryByRole('group', { name: 'Blanks to add' })).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    expect(editBox()).toBeTruthy()
    fireEvent.keyDown(press('Add a blank'), { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('Add a blank, in Add Contract', () => {
  it('puts a blank into an empty box, at its end', () => {
    openLibrary()
    fireEvent.click(press('Add Contract'))
    fireEvent.click(press('Add a blank'))
    fireEvent.click(press('The signer’s name'))
    expect((screen.getByLabelText('Library body (optional)') as HTMLTextAreaElement).value).toBe('{signer_name}')
    expect(screen.getByTestId('contract-book-add-read').querySelector('[data-paper-blank="signer_name"]')?.textContent).toBe('The signer’s name')
  })
})

/** A name in square brackets is a blank nobody fills: a chip the moment its bracket closes, and a ruled line to the signer. */
describe('a paper’s blanks as chips, in Edit', () => {
  const PAPER = 'Company: [Company legal name]\nProject: {code_name}\nAgain: [company legal name] and [Vendor legal name]'
  const chips = () => Array.from(screen.getByTestId('contract-book-blanks').querySelectorAll('[data-blank-chip]'))

  it('a chip appears the moment the closing bracket is typed', () => {
    openLibrary()
    fireEvent.click(press('Edit ZZ Test site rules'))
    fireEvent.change(editBox(), { target: { value: 'Site: [address' } })
    expect(chips()).toHaveLength(0)
    fireEvent.change(editBox(), { target: { value: 'Site: [address]' } })
    expect(chips().map((c) => [c.getAttribute('data-blank-kind'), c.textContent])).toEqual([['ruled', 'addressfilled by pen']])
    expect(screen.getByTestId('contract-book-blanks-count').textContent).toBe('Blanks in this paper · 1')
  })

  it('draws both kinds, each blank once with its places, and Add a blank stands at the strip’s end', () => {
    openLibrary()
    fireEvent.click(press('Edit ZZ Test site rules'))
    fireEvent.change(editBox(), { target: { value: PAPER } })
    expect(chips().map((c) => [c.getAttribute('data-blank-kind'), c.textContent])).toEqual([
      ['ruled', 'Company legal namefilled by pen×2'],
      ['app', 'The code namefrom the site'],
      ['ruled', 'Vendor legal namefilled by pen'],
    ])
    expect(screen.getByTestId('contract-book-blanks-count').textContent).toBe('Blanks in this paper · 3')
    const strip = screen.getByTestId('contract-book-blanks')
    expect(strip.lastElementChild).toBe(press('Add a blank'))
  })

  it('a chip’s press shows that blank in the words, and the next press its next place', () => {
    openLibrary()
    fireEvent.click(press('Edit ZZ Test site rules'))
    fireEvent.change(editBox(), { target: { value: PAPER } })
    const chip = press('Company legal name, filled by pen. In 2 places. Show the next one in the words.')
    // A press with a pointer carries its click count. One with the keyboard carries none, and goes to the chip's menu.
    fireEvent.click(chip, { detail: 1 })
    expect(document.activeElement).toBe(editBox())
    expect(PAPER.slice(editBox().selectionStart, editBox().selectionEnd)).toBe('[Company legal name]')
    expect(editBox().selectionStart).toBe(9)
    fireEvent.click(chip)
    expect(PAPER.slice(editBox().selectionStart, editBox().selectionEnd)).toBe('[company legal name]')
    fireEvent.click(chip)
    expect(editBox().selectionStart).toBe(9)
    fireEvent.click(press('The code name, from the site. Show it in the words.'))
    expect(PAPER.slice(editBox().selectionStart, editBox().selectionEnd)).toBe('{code_name}')
  })

  it('the signer’s view draws a blank nobody fills as a ruled line with its name, and says what each is', () => {
    openLibrary()
    fireEvent.click(press('Edit ZZ Test site rules'))
    fireEvent.change(editBox(), { target: { value: PAPER } })
    const read = screen.getByTestId('contract-book-edit-read')
    expect(Array.from(read.querySelectorAll('[data-ruled-blank]')).map((l) => l.textContent)).toEqual(['Company legal name', 'company legal name', 'Vendor legal name'])
    expect(read.textContent).not.toContain('[Vendor legal name]')
    expect(screen.getByTestId('contract-book-edit-read-blanks').textContent).toBe('A pill is a blank the app fills. A ruled line is a blank nobody fills. The signer reads the line alone, and its name shows here only.')
  })

  it('a bracket that is the paper’s own words makes no chip', () => {
    openLibrary()
    fireEvent.click(press('Edit ZZ Test site rules'))
    fireEvent.change(editBox(), { target: { value: 'Section 4. [Reserved] [x] Agreed [sic]' } })
    expect(chips()).toHaveLength(0)
    expect(screen.getByTestId('contract-book-blanks-none')).toBeTruthy()
  })
})
