// @vitest-environment jsdom
/**
 * Words typed into a library paper's Edit form are kept on this computer until they are saved (punch list #459,
 * step 5). The window asks before it closes on unsaved words, and a tab closed or a page read again never reach
 * that ask. So the form writes its words here as they are typed, and the next **Edit** on the paper opens on them,
 * with a panel that says so. **Put my words aside** opens the saved paper and keeps the words one press away.
 * A save drops them, and so does **Close without saving**. A secrecy paper's words are never kept.
 * Placeholder words and made-up names only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})
vi.mock('./ContractScopeLibraryTab', () => ({ ContractScopeLibraryTab: () => <div data-testid="the-scope-list" /> }))
vi.mock('./formStudio/FormStudio', () => ({ FormStudio: () => <div data-testid="the-forms-list" /> }))

import { SMOKE_AUTH_USER_ID, renderWithProviders } from '../../test/renderSmokeMocks'
import { resetModalStackForTests } from '../../lib/modalStack'
import { TYPED_WORDS, paperFormFields, typedWordsStorageKey, type TypedWordsStore } from '../../lib/contracts/typedWords'
import type { ContractBookTemplateDocument } from '../../lib/contracts/contractsLibraryIo'
import { ContractLibraryModal } from './ContractLibraryModal'
import { ContractBookModal } from './ContractBookModal'

const TEMPLATES = [{ id: 't1', name: 'ZZ Test papers', sequence_order: 1 }]
const paper = (over: Partial<ContractBookTemplateDocument>): ContractBookTemplateDocument => ({
  id: 'b1',
  template_id: 't1',
  document_name: 'ZZ Test site rules',
  sequence_order: 1,
  book_body_html: 'Placeholder words.',
  book_body_format: 'plain',
  tags: [],
  canonical_document_url: null,
  updated_at: '2026-11-20T15:00:00Z',
  book_version_date: null,
  audience: 'staff',
  form_template_id: null,
  settings_def: null,
  ...over,
})
const SITE = paper({})
const TOOL = paper({ id: 'b2', document_name: 'ZZ Test tool rules', sequence_order: 2, book_body_html: 'Other placeholder words.', updated_at: '2026-11-21T15:00:00Z' })
const SECRET = paper({ id: 'b3', document_name: 'ZZ Test quiet rules', sequence_order: 3, book_body_html: 'Quiet placeholder words.', tags: ['secrecy'] })
const BOOK = [SITE, TOOL, SECRET]

const KEY = typedWordsStorageKey(SMOKE_AUTH_USER_ID)
/** What this computer keeps, read straight from its store. */
const stored = (): TypedWordsStore => JSON.parse(localStorage.getItem(KEY) ?? '{}') as TypedWordsStore
const seed = (store: TypedWordsStore) => localStorage.setItem(KEY, JSON.stringify(store))
const kept = (body: string, over: { keptAt?: string; paperStamp?: string | null } = {}) => ({
  fields: { ...paperFormFields(SITE), body },
  keptAt: over.keptAt ?? '2026-12-04T14:14:00.000Z',
  paperStamp: over.paperStamp === undefined ? (SITE.updated_at ?? null) : over.paperStamp,
})

function openBook(onClose: () => void = () => {}, onSaved: () => void = () => {}, book: ContractBookTemplateDocument[] = BOOK) {
  return renderWithProviders(<ContractBookModal open onClose={onClose} templates={TEMPLATES} templateDocuments={book} onSaved={onSaved} />)
}
function openLibrary(onClose: () => void = () => {}) {
  return renderWithProviders(<ContractLibraryModal open onClose={onClose} templates={TEMPLATES} templateDocuments={BOOK} assignments={[]} personDocuments={[]} canDeletePeopleContracts onSaved={() => {}} canUseFormStudio={false} />)
}
const press = (name: string | RegExp) => screen.getByRole('button', { name })
const editBox = () => document.getElementById('contract-book-edit-library-body') as HTMLTextAreaElement
const type = (words: string) => fireEvent.change(editBox(), { target: { value: words } })
const escape = () => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
const back = () => document.querySelector<HTMLElement>('[data-typed-words-back]')
const asideLine = () => document.querySelector<HTMLElement>('[data-typed-words-aside]')
const quiet = () => document.querySelector<HTMLElement>('[data-typed-words-quiet]')
const rowNote = (kind: 'live' | 'aside') => document.querySelector<HTMLElement>(`[data-typed-words-row="${kind}"]`)

beforeEach(() => {
  resetModalStackForTests()
  localStorage.clear()
})
afterEach(cleanup)

describe('words typed into an Edit form are kept on this computer', () => {
  it('writes them within a moment of the typing, by person and by paper', async () => {
    openBook()
    fireEvent.click(press('Edit ZZ Test site rules'))
    type('Placeholder words. More of them.')
    await waitFor(() => expect(stored().b1?.live?.fields.body).toBe('Placeholder words. More of them.'), { timeout: 4000 })
    expect(stored().b1?.live?.paperStamp).toBe(SITE.updated_at)
    // The form says so, with the time.
    await waitFor(() => expect(quiet()?.getAttribute('data-typed-words-quiet')).toBe('kept'))
    expect(quiet()?.textContent).toContain(TYPED_WORDS.quiet)
  })

  it('writes them at once when the window is gone with no ask', () => {
    const { unmount } = openBook()
    fireEvent.click(press('Edit ZZ Test site rules'))
    type('Placeholder words. More of them.')
    expect(stored().b1).toBeUndefined()
    unmount()
    expect(stored().b1?.live?.fields.body).toBe('Placeholder words. More of them.')
  })

  it('writes them at once when the page is hidden', () => {
    openBook()
    fireEvent.click(press('Edit ZZ Test site rules'))
    type('Placeholder words. More of them.')
    fireEvent(window, new Event('pagehide'))
    expect(stored().b1?.live?.fields.body).toBe('Placeholder words. More of them.')
  })

  it('keeps nothing for a form that was opened and not changed', () => {
    const { unmount } = openBook()
    fireEvent.click(press('Edit ZZ Test site rules'))
    unmount()
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('lets them go when the words are typed back to the saved paper’s', async () => {
    openBook()
    fireEvent.click(press('Edit ZZ Test site rules'))
    type('Placeholder words. More of them.')
    fireEvent(window, new Event('pagehide'))
    expect(stored().b1?.live).toBeDefined()
    type('Placeholder words.')
    await waitFor(() => expect(localStorage.getItem(KEY)).toBeNull())
    expect(quiet()).toBeNull()
  })

  it('never keeps a secrecy paper’s words, and says so', () => {
    const { unmount } = openBook()
    fireEvent.click(press('Edit ZZ Test quiet rules'))
    type('Quiet placeholder words. More of them.')
    expect(quiet()?.textContent).toBe(TYPED_WORDS.quietSecrecy)
    fireEvent(window, new Event('pagehide'))
    unmount()
    expect(localStorage.getItem(KEY)).toBeNull()
  })
})

describe('the next Edit opens on the kept words', () => {
  it('marks the paper’s row, and no other', () => {
    seed({ b1: { live: kept('Placeholder words. Kept ones.') } })
    openBook()
    expect(rowNote('live')?.textContent).toBe(TYPED_WORDS.rowLive)
    expect(document.querySelectorAll('[data-typed-words-row]')).toHaveLength(1)
  })

  it('opens the form on them, with the panel on top', () => {
    seed({ b1: { live: kept('Placeholder words. Kept ones.') } })
    openBook()
    fireEvent.click(press('Edit ZZ Test site rules'))
    expect(editBox().value).toBe('Placeholder words. Kept ones.')
    const panel = back() as HTMLElement
    expect(panel.textContent).toContain(TYPED_WORDS.backLead)
    expect(panel.textContent).toContain(TYPED_WORDS.backTail)
    expect(panel.textContent).toContain(TYPED_WORDS.backWhy)
    expect(panel.textContent).not.toContain(TYPED_WORDS.backSavedSince)
    expect(within(panel).getAllByRole('button').map((b) => b.textContent)).toEqual([TYPED_WORDS.carryOn, TYPED_WORDS.seeDiffer, TYPED_WORDS.putAside])
  })

  it('reads them as the form’s change: Escape asks, and lists them against the saved paper', () => {
    const onClose = vi.fn()
    seed({ b1: { live: kept('Placeholder words. Kept ones.') } })
    openBook(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    escape()
    expect(onClose).not.toHaveBeenCalled()
    const ask = screen.getByRole('alertdialog')
    expect(ask.querySelector('[data-lost-side="from"]')?.textContent).toBe('Placeholder words.')
    expect(ask.querySelector('[data-lost-side="to"]')?.textContent).toBe('Placeholder words. Kept ones.')
  })

  it('keeps the time they were typed when the form is opened and left alone', () => {
    seed({ b1: { live: kept('Placeholder words. Kept ones.', { keptAt: '2026-12-01T09:00:00.000Z' }) } })
    const { unmount } = openBook()
    fireEvent.click(press('Edit ZZ Test site rules'))
    fireEvent(window, new Event('pagehide'))
    unmount()
    expect(stored().b1?.live?.keptAt).toBe('2026-12-01T09:00:00.000Z')
  })

  it('Carry on writing puts the panel away and leaves the words', () => {
    seed({ b1: { live: kept('Placeholder words. Kept ones.') } })
    openBook()
    fireEvent.click(press('Edit ZZ Test site rules'))
    fireEvent.click(press(TYPED_WORDS.carryOn))
    expect(back()).toBeNull()
    expect(editBox().value).toBe('Placeholder words. Kept ones.')
    expect(stored().b1?.live?.fields.body).toBe('Placeholder words. Kept ones.')
  })

  it('See how they differ lists each changed box against the saved paper, and hides it again', () => {
    seed({ b1: { live: { ...kept('Placeholder words. Kept ones.'), fields: { ...paperFormFields(SITE), body: 'Placeholder words. Kept ones.', name: 'ZZ Test yard rules' } } } })
    openBook()
    fireEvent.click(press('Edit ZZ Test site rules'))
    fireEvent.click(press(TYPED_WORDS.seeDiffer))
    const list = screen.getByRole('list', { name: TYPED_WORDS.differList })
    expect(Array.from(list.querySelectorAll('[data-lost-field]')).map((li) => li.getAttribute('data-lost-field'))).toEqual(['name', 'body'])
    expect(list.querySelector('[data-lost-field="body"] [data-lost-side="to"]')?.textContent).toBe('Placeholder words. Kept ones.')
    fireEvent.click(press(TYPED_WORDS.hideDiffer))
    expect(screen.queryByRole('list', { name: TYPED_WORDS.differList })).toBeNull()
  })

  it('says when the paper was saved again after the words were kept', () => {
    seed({ b1: { live: kept('Placeholder words. Kept ones.', { paperStamp: '2026-11-01T08:00:00Z' }) } })
    openBook()
    fireEvent.click(press('Edit ZZ Test site rules'))
    expect(document.querySelector('[data-typed-words-saved-since]')?.textContent).toBe(TYPED_WORDS.backSavedSince)
  })

  it('drops kept words that read as the paper does now, and opens with no panel', () => {
    seed({ b1: { live: kept('Placeholder words.') } })
    openBook()
    fireEvent.click(press('Edit ZZ Test site rules'))
    expect(back()).toBeNull()
    expect(editBox().value).toBe('Placeholder words.')
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('ticking the Secrecy box on a form of kept words drops them and takes the panel away', async () => {
    seed({ b1: { live: kept('Placeholder words. Kept ones.') } })
    openBook()
    fireEvent.click(press('Edit ZZ Test site rules'))
    expect(back()).not.toBeNull()
    const tick = document.querySelector<HTMLInputElement>('[data-testid="contract-book-edit-form"] input[type="checkbox"]') as HTMLInputElement
    fireEvent.click(tick)
    expect(tick.checked).toBe(true)
    expect(back()).toBeNull()
    expect(quiet()?.textContent).toBe(TYPED_WORDS.quietSecrecy)
    await waitFor(() => expect(localStorage.getItem(KEY)).toBeNull())
    // The words are still in the form: only this computer's copy is gone.
    expect(editBox().value).toBe('Placeholder words. Kept ones.')
  })

  it('brings nothing back to a paper that is a secrecy paper now', () => {
    seed({ b3: { live: { ...kept('Quiet placeholder words. Kept ones.'), fields: { ...paperFormFields(SECRET), secrecy: false, body: 'Quiet placeholder words. Kept ones.' } } } })
    openBook()
    fireEvent.click(press('Edit ZZ Test quiet rules'))
    expect(back()).toBeNull()
    expect(editBox().value).toBe('Quiet placeholder words.')
    expect(localStorage.getItem(KEY)).toBeNull()
  })
})

describe('Put my words aside and Bring my words back', () => {
  it('opens the saved paper, keeps the words aside, and says where they are', () => {
    seed({ b1: { live: kept('Placeholder words. Kept ones.') } })
    openBook()
    fireEvent.click(press('Edit ZZ Test site rules'))
    fireEvent.click(press(TYPED_WORDS.putAside))
    expect(editBox().value).toBe('Placeholder words.')
    expect(back()).toBeNull()
    expect(stored().b1?.live).toBeUndefined()
    expect(stored().b1?.aside?.fields.body).toBe('Placeholder words. Kept ones.')
    expect(stored().b1?.aside?.keptAt).toBe('2026-12-04T14:14:00.000Z')
    const line = asideLine() as HTMLElement
    expect(line.textContent).toContain(TYPED_WORDS.asideLead)
    expect(line.textContent).toContain(TYPED_WORDS.asideMid)
    expect(line.textContent).not.toContain(TYPED_WORDS.bringBackSwap)
  })

  it('leaves a form that reads as the saved paper: Escape closes with no ask', () => {
    const onClose = vi.fn()
    seed({ b1: { live: kept('Placeholder words. Kept ones.') } })
    openBook(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    fireEvent.click(press(TYPED_WORDS.putAside))
    escape()
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(onClose).toHaveBeenCalledTimes(1)
    // The words put aside are still one press away.
    expect(stored().b1?.aside?.fields.body).toBe('Placeholder words. Kept ones.')
  })

  it('marks the row of a paper with words put aside', () => {
    seed({ b1: { aside: { ...kept('Placeholder words. Kept ones.'), asideAt: new Date().toISOString() } } })
    openBook()
    expect(rowNote('aside')?.textContent).toBe(TYPED_WORDS.rowAside)
  })

  it('brings them back into the form, as unsaved words again', () => {
    seed({ b1: { aside: { ...kept('Placeholder words. Kept ones.'), asideAt: new Date().toISOString() } } })
    openBook()
    fireEvent.click(press('Edit ZZ Test site rules'))
    expect(editBox().value).toBe('Placeholder words.')
    fireEvent.click(press(TYPED_WORDS.bringBack))
    expect(editBox().value).toBe('Placeholder words. Kept ones.')
    expect(asideLine()).toBeNull()
    expect(stored().b1?.aside).toBeUndefined()
    expect(stored().b1?.live?.fields.body).toBe('Placeholder words. Kept ones.')
    // They are the form's change against the saved paper.
    escape()
    expect(screen.getByRole('alertdialog').querySelector('[data-lost-side="from"]')?.textContent).toBe('Placeholder words.')
  })

  it('swaps with unsaved words the form holds, so neither set is lost', () => {
    seed({ b1: { aside: { ...kept('Placeholder words. First try.'), asideAt: new Date().toISOString() } } })
    openBook()
    fireEvent.click(press('Edit ZZ Test site rules'))
    type('Placeholder words. Second try.')
    expect(asideLine()?.textContent).toContain(TYPED_WORDS.bringBackSwap)
    fireEvent.click(press(TYPED_WORDS.bringBack))
    expect(editBox().value).toBe('Placeholder words. First try.')
    expect(stored().b1?.aside?.fields.body).toBe('Placeholder words. Second try.')
    expect(stored().b1?.live?.fields.body).toBe('Placeholder words. First try.')
    // The other set is now the one put aside, one press away.
    fireEvent.click(press(TYPED_WORDS.bringBack))
    expect(editBox().value).toBe('Placeholder words. Second try.')
    expect(stored().b1?.aside?.fields.body).toBe('Placeholder words. First try.')
  })
})

describe('what drops the kept words', () => {
  it('Close without saving drops them, in the Contract Book opened by itself', () => {
    const onClose = vi.fn()
    openBook(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    type('Placeholder words. More of them.')
    fireEvent(window, new Event('pagehide'))
    expect(stored().b1?.live).toBeDefined()
    escape()
    fireEvent.click(press('Close without saving'))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('Close without saving drops them, in the Contract library, and nothing is written after', async () => {
    const onClose = vi.fn()
    const { unmount } = openLibrary(onClose)
    fireEvent.click(press('Edit ZZ Test site rules'))
    type('Placeholder words. More of them.')
    escape()
    fireEvent.click(press('Close without saving'))
    expect(onClose).toHaveBeenCalledTimes(1)
    unmount()
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('Close without saving on the way to another paper drops the first paper’s, and the second opens clean', () => {
    openLibrary()
    fireEvent.click(press('Edit ZZ Test site rules'))
    type('Placeholder words. More of them.')
    fireEvent(window, new Event('pagehide'))
    fireEvent.click(press('Edit ZZ Test tool rules'))
    fireEvent.click(press('Close without saving'))
    expect(editBox().value).toBe('Other placeholder words.')
    expect(localStorage.getItem(KEY)).toBeNull()
    expect(back()).toBeNull()
  })

  it('Keep editing keeps them', () => {
    const { unmount } = openLibrary()
    fireEvent.click(press('Edit ZZ Test site rules'))
    type('Placeholder words. More of them.')
    escape()
    fireEvent.click(press('Keep editing'))
    unmount()
    expect(stored().b1?.live?.fields.body).toBe('Placeholder words. More of them.')
  })

  it('a save drops them', async () => {
    const onSaved = vi.fn()
    seed({ b1: { live: kept('Placeholder words. Kept ones.') } })
    const { unmount } = openBook(() => {}, onSaved)
    fireEvent.click(press('Edit ZZ Test site rules'))
    fireEvent.click(press('Save'))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    await waitFor(() => expect(document.querySelector('[data-testid="contract-book-edit-form"]')).toBeNull())
    unmount()
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('a save leaves a set put aside where it is', async () => {
    const onSaved = vi.fn()
    seed({ b1: { aside: { ...kept('Placeholder words. First try.'), asideAt: new Date().toISOString() } } })
    openBook(() => {}, onSaved)
    fireEvent.click(press('Edit ZZ Test site rules'))
    type('Placeholder words. Second try.')
    fireEvent.click(press('Save'))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(stored().b1?.live).toBeUndefined()
    expect(stored().b1?.aside?.fields.body).toBe('Placeholder words. First try.')
  })
})
