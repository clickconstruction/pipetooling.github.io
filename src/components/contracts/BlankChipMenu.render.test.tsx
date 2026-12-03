// @vitest-environment jsdom
/**
 * A chip's menu in the Contract library's forms: fill a blank from the app's list, rename it, take it out. Every
 * place the blank stands follows, the cursor goes back to the box, and Escape steps back one thing at a time with
 * the library still open. Placeholder words and made-up names only.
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

const PAPER = 'Company: [Company legal name]\nProject: {code_name}\nAgain: [company legal name] and [Vendor legal name].'
const COMPANY = 'Company legal name, filled by pen. In 2 places. Show the next one in the words.'
const VENDOR = 'Vendor legal name, filled by pen. Show it in the words.'
const CODE = 'The code name, from the site. Show it in the words.'
const chips = () => Array.from(screen.getByTestId('contract-book-blanks').querySelectorAll('[data-blank-chip]')).map((c) => c.textContent)
const menu = () => screen.getByTestId('contract-book-blank-menu')
const acts = () => Array.from(menu().querySelectorAll('[data-blank-act]')).map((b) => b.textContent)

function openPaper(words = PAPER) {
  openLibrary()
  fireEvent.click(press('Edit ZZ Test site rules'))
  fireEvent.change(editBox(), { target: { value: words } })
}

describe('a chip’s menu', () => {
  it('a press opens the menu of a blank nobody fills, and the blank is still shown in the words', () => {
    openPaper()
    expect(screen.queryByTestId('contract-book-blank-menu')).toBeNull()
    fireEvent.click(press(VENDOR), { detail: 1 })
    expect(document.activeElement).toBe(editBox())
    expect(menu().getAttribute('aria-label')).toBe('Vendor legal name: change this blank')
    expect(acts()).toEqual(['Fill it from…', 'Rename', 'Take it out', 'Close'])
    expect(press(VENDOR).getAttribute('aria-expanded')).toBe('true')
    expect(PAPER.slice(editBox().selectionStart, editBox().selectionEnd)).toBe('[Vendor legal name]')
  })

  it('a blank the app fills offers Change what fills it… and Take it out, and no Rename', () => {
    openPaper()
    fireEvent.click(press(CODE))
    expect(acts()).toEqual(['Change what fills it…', 'Take it out', 'Close'])
  })

  it('a second press of the same chip walks its places and keeps the menu, and another chip takes the menu', () => {
    openPaper()
    fireEvent.click(press(COMPANY))
    fireEvent.click(press(COMPANY))
    expect(PAPER.slice(editBox().selectionStart, editBox().selectionEnd)).toBe('[company legal name]')
    expect(menu().getAttribute('data-blank-menu')).toBe('ruled:company legal name')
    fireEvent.click(press(VENDOR))
    expect(menu().getAttribute('data-blank-menu')).toBe('ruled:vendor legal name')
    expect(press(COMPANY).getAttribute('aria-expanded')).toBe('false')
  })

  it('a press made with the keyboard puts the cursor on the menu’s first press', () => {
    openPaper()
    // A click with no count is a press of Enter or Space.
    fireEvent.click(press(VENDOR), { detail: 0 })
    expect(document.activeElement).toBe(within(menu()).getByRole('button', { name: 'Fill it from…' }))
  })

  it('Close shuts the menu and hands the cursor back to the chip', () => {
    openPaper()
    fireEvent.click(press(VENDOR))
    fireEvent.click(within(menu()).getByRole('button', { name: 'Close' }))
    expect(screen.queryByTestId('contract-book-blank-menu')).toBeNull()
    expect(document.activeElement).toBe(press(VENDOR))
  })

  it('Add a blank and a chip’s menu are never open together', () => {
    openPaper()
    fireEvent.click(press(VENDOR))
    fireEvent.click(press('Add a blank'))
    expect(screen.queryByTestId('contract-book-blank-menu')).toBeNull()
    expect(screen.getByRole('group', { name: 'Blanks to add' })).toBeTruthy()
    fireEvent.click(press(VENDOR))
    expect(menu()).toBeTruthy()
    expect(screen.queryAllByRole('group', { name: 'Blanks to add' })).toHaveLength(0)
  })
})

describe('Fill it from…', () => {
  it('every place of the blank takes the pick, the chip turns blue, and the act is said', () => {
    openPaper()
    fireEvent.click(press(COMPANY))
    fireEvent.click(within(menu()).getByRole('button', { name: 'Fill it from…' }))
    const list = within(menu()).getByRole('group', { name: 'Blanks to add' })
    expect(list.textContent).toContain('Pick what fills Company legal name. All 2 of its places in the paper take the pick.')
    fireEvent.click(list.querySelector('[data-blank-key="company_name"]') as HTMLElement)
    expect(editBox().value).toBe('Company: {company_name}\nProject: {code_name}\nAgain: {company_name} and [Vendor legal name].')
    expect(screen.queryByTestId('contract-book-blank-menu')).toBeNull()
    expect(screen.getByTestId('contract-book-blanks').querySelector('[data-blank-chip="app:company_name"]')?.getAttribute('data-blank-kind')).toBe('app')
    expect(screen.getByTestId('contract-book-blank-said').textContent).toMatch(/^Company legal name is now .+, in 2 places\.$/)
    // The cursor is back in the box, just past the first place.
    expect(document.activeElement).toBe(editBox())
    expect(editBox().selectionStart).toBe('Company: {company_name}'.length)
  })

  it('Change what fills it… leaves out the blank the chip already is', () => {
    openPaper()
    fireEvent.click(press(CODE))
    fireEvent.click(within(menu()).getByRole('button', { name: 'Change what fills it…' }))
    const list = within(menu()).getByRole('group', { name: 'Blanks to add' })
    expect(list.querySelector('[data-blank-key="code_name"]')).toBeNull()
    fireEvent.click(list.querySelector('[data-blank-key="signer_name"]') as HTMLElement)
    expect(editBox().value).toContain('Project: {signer_name}')
  })
})

describe('Rename', () => {
  it('the chip turns into its own field with Keep and Cancel, and every place follows', () => {
    openPaper()
    fireEvent.click(press(COMPANY))
    fireEvent.click(within(menu()).getByRole('button', { name: 'Rename' }))
    expect(screen.queryByTestId('contract-book-blank-menu')).toBeNull()
    const field = screen.getByLabelText('New name for Company legal name') as HTMLInputElement
    expect(document.activeElement).toBe(field)
    expect(field.value).toBe('Company legal name')
    expect(chips()).toHaveLength(2)
    fireEvent.change(field, { target: { value: 'Buyer legal name' } })
    fireEvent.click(press('Keep'))
    expect(editBox().value).toBe('Company: [Buyer legal name]\nProject: {code_name}\nAgain: [Buyer legal name] and [Vendor legal name].')
    expect(chips()).toEqual(['Buyer legal namefilled by pen×2', 'The code namefrom the site', 'Vendor legal namefilled by pen'])
    expect(screen.getByTestId('contract-book-blank-said').textContent).toBe('Company legal name is now Buyer legal name, in 2 places.')
  })

  it('Enter keeps, and never saves the form', () => {
    openPaper()
    fireEvent.click(press(VENDOR))
    fireEvent.click(within(menu()).getByRole('button', { name: 'Rename' }))
    const field = screen.getByLabelText('New name for Vendor legal name')
    fireEvent.change(field, { target: { value: 'Supplier' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    expect(editBox().value).toContain('and [Supplier].')
    expect(editBox()).toBeTruthy()
  })

  it('a name that cannot be kept says why, with what was typed still in the field', () => {
    openPaper()
    fireEvent.click(press(VENDOR))
    fireEvent.click(within(menu()).getByRole('button', { name: 'Rename' }))
    const field = screen.getByLabelText('New name for Vendor legal name') as HTMLInputElement
    fireEvent.change(field, { target: { value: 'company legal name' } })
    fireEvent.click(press('Keep'))
    expect(screen.getByRole('alert').textContent).toBe('The paper already has a blank named company legal name.')
    expect(field.value).toBe('company legal name')
    expect(editBox().value).toBe(PAPER)
    fireEvent.change(field, { target: { value: 'Reserved' } })
    fireEvent.click(press('Keep'))
    expect(screen.getByRole('alert').textContent).toContain('cannot name a blank')
  })

  it('Cancel puts the chip back, with the cursor on it and the words untouched', () => {
    openPaper()
    fireEvent.click(press(VENDOR))
    fireEvent.click(within(menu()).getByRole('button', { name: 'Rename' }))
    fireEvent.change(screen.getByLabelText('New name for Vendor legal name'), { target: { value: 'Supplier' } })
    fireEvent.click(within(document.querySelector('[data-blank-rename]') as HTMLElement).getByRole('button', { name: 'Cancel' }))
    expect(editBox().value).toBe(PAPER)
    expect(document.activeElement).toBe(press(VENDOR))
  })
})

describe('Take it out', () => {
  it('asks first and says how many places, and Cancel changes nothing', () => {
    openPaper()
    fireEvent.click(press(COMPANY))
    fireEvent.click(within(menu()).getByRole('button', { name: 'Take it out' }))
    const ask = screen.getByRole('alertdialog', { name: 'Take Company legal name out of the paper?' })
    expect(ask.textContent).toContain('It stands in 2 places. The words around them stay.')
    fireEvent.click(within(ask).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(editBox().value).toBe(PAPER)
    expect(menu()).toBeTruthy()
  })

  it('takes the blank from every place, and its chip goes', () => {
    openPaper()
    fireEvent.click(press(COMPANY))
    fireEvent.click(within(menu()).getByRole('button', { name: 'Take it out' }))
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Take it out' }))
    expect(editBox().value).toBe('Company:\nProject: {code_name}\nAgain: and [Vendor legal name].')
    expect(chips()).toEqual(['The code namefrom the site', 'Vendor legal namefilled by pen'])
    expect(screen.getByTestId('contract-book-blank-said').textContent).toBe('Company legal name is out of the paper, from 2 places.')
    expect(screen.queryByTestId('contract-book-blank-menu')).toBeNull()
  })
})

describe('Escape steps back one thing at a time, and the library stays open', () => {
  it('the ask, then the menu, and only then the library', () => {
    const onClose = vi.fn()
    openLibrary(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    fireEvent.change(editBox(), { target: { value: PAPER } })
    fireEvent.click(press(VENDOR))
    fireEvent.click(within(menu()).getByRole('button', { name: 'Take it out' }))
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(menu()).toBeTruthy()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(screen.queryByTestId('contract-book-blank-menu')).toBeNull()
    expect(document.activeElement).toBe(press(VENDOR))
    expect(editBox().value).toBe(PAPER)
    expect(onClose).not.toHaveBeenCalled()
  })

  it('the list a fill is picked from shuts back to the menu, and the name field back to the chip', () => {
    const onClose = vi.fn()
    openLibrary(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    fireEvent.change(editBox(), { target: { value: PAPER } })
    fireEvent.click(press(VENDOR))
    fireEvent.click(within(menu()).getByRole('button', { name: 'Fill it from…' }))
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(within(menu()).queryByRole('group', { name: 'Blanks to add' })).toBeNull()
    fireEvent.click(within(menu()).getByRole('button', { name: 'Rename' }))
    fireEvent.keyDown(screen.getByLabelText('New name for Vendor legal name'), { key: 'Escape' })
    expect(screen.queryByLabelText('New name for Vendor legal name')).toBeNull()
    expect(document.activeElement).toBe(press(VENDOR))
    expect(editBox().value).toBe(PAPER)
    expect(onClose).not.toHaveBeenCalled()
  })
})
