// @vitest-environment jsdom
/**
 * The library's Edit form reads the paper just before it saves (punch list #459, step 5, its second part). A paper
 * saved again since the form opened holds the save: nothing is written, the form keeps its words, and a panel shows
 * both sets of changes with **Save mine over that save** and **Keep mine as a copy**. A save with no signal keeps
 * the form too and offers **Retry**, and a refusal says its reason with no press.
 * Placeholder words and made-up names only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'

const db = vi.hoisted(() => ({
  /** The paper as the read before the save finds it. */
  fresh: null as unknown,
  /** What the save function answers with. */
  rpcError: null as unknown,
  rpc: [] as Array<{ name: string; args: Record<string, unknown> }>,
  updates: [] as unknown[],
}))

vi.mock('../../lib/supabase', () => {
  const builder = (table: string) => {
    let wrote = false
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'insert', 'delete', 'eq', 'in', 'is', 'or', 'not', 'order', 'limit']) b[m] = () => b
    b.update = (values: unknown) => {
      wrote = true
      db.updates.push(values)
      return b
    }
    b.single = () => Promise.resolve({ data: null, error: null })
    b.maybeSingle = () => Promise.resolve({ data: null, error: null })
    // A read of the paper's own table answers with the paper as it stands. Every other read is empty.
    b.then = (ok: (v: unknown) => unknown, no: (e: unknown) => unknown) => Promise.resolve({ data: table === 'contract_template_documents' && !wrote && db.fresh ? [db.fresh] : [], error: null, count: 0 }).then(ok, no)
    return b
  }
  return {
    supabase: {
      from: (table: string) => builder(table),
      rpc: (name: string, args: Record<string, unknown>) => {
        db.rpc.push({ name, args })
        const answer = { data: name === 'update_contract_book_entry' ? null : [], error: name === 'update_contract_book_entry' ? db.rpcError : null }
        return Object.assign(Promise.resolve(answer), { abortSignal: () => Promise.resolve(answer) })
      },
      auth: { getSession: async () => ({ data: { session: null }, error: null }) },
      functions: { invoke: async () => ({ data: null, error: null }) },
    },
  }
})
// No waits between tries: a failure is thrown as the call answered it.
vi.mock('@/utils/errorHandling', async (original) => {
  const real = await original<typeof import('@/utils/errorHandling')>()
  return {
    ...real,
    withSupabaseRetry: async (operation: () => PromiseLike<{ data: unknown; error: unknown }>) => {
      const result = await operation()
      if (result.error) throw result.error
      return result.data
    },
  }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})

import { SMOKE_AUTH_USER_ID, renderWithProviders } from '../../test/renderSmokeMocks'
import { resetModalStackForTests } from '../../lib/modalStack'
import { HELD_SAVE_WORDS, SAVE_NOT_SENT_WORDS } from '../../lib/contracts/heldSave'
import { typedWordsStorageKey, type TypedWordsStore } from '../../lib/contracts/typedWords'
import type { ContractBookTemplateDocument } from '../../lib/contracts/contractsLibraryIo'
import { ContractBookModal } from './ContractBookModal'

const TEMPLATES = [{ id: 't1', name: 'ZZ Test papers', sequence_order: 1 }]
const OPENED = '2026-11-20T15:00:00+00:00'
const THEIRS = '2026-12-04T14:16:00+00:00'
const SITE: ContractBookTemplateDocument = {
  id: 'b1',
  template_id: 't1',
  document_name: 'ZZ Test site rules',
  sequence_order: 1,
  book_body_html: 'Placeholder words.',
  book_body_format: 'plain',
  tags: [],
  canonical_document_url: null,
  updated_at: OPENED,
  book_version_date: null,
  audience: 'staff',
  form_template_id: null,
  settings_def: null,
}
const theirs = (over: Partial<ContractBookTemplateDocument> = {}): ContractBookTemplateDocument => ({ ...SITE, book_body_html: 'Placeholder words. Their line.', updated_at: THEIRS, ...over })

const stored = (): TypedWordsStore => JSON.parse(localStorage.getItem(typedWordsStorageKey(SMOKE_AUTH_USER_ID)) ?? '{}') as TypedWordsStore

function openBook(onSaved: () => void = () => {}) {
  return renderWithProviders(<ContractBookModal open onClose={() => {}} templates={TEMPLATES} templateDocuments={[SITE]} onSaved={onSaved} />)
}
const press = (name: string | RegExp) => screen.getByRole('button', { name })
const editBox = () => document.getElementById('contract-book-edit-library-body') as HTMLTextAreaElement
const addBox = () => document.getElementById('contract-book-add-library-body') as HTMLTextAreaElement | null
const type = (words: string) => fireEvent.change(editBox(), { target: { value: words } })
const held = () => document.querySelector<HTMLElement>('[data-held-save]')
const saves = () => db.rpc.filter((c) => c.name === 'update_contract_book_entry')
const editAndSave = (words: string) => {
  fireEvent.click(press('Edit ZZ Test site rules'))
  type(words)
  fireEvent.click(press('Save'))
}

beforeEach(() => {
  resetModalStackForTests()
  localStorage.clear()
  db.fresh = null
  db.rpcError = null
  db.rpc.length = 0
  db.updates.length = 0
})
afterEach(cleanup)

describe('a save reads the paper first', () => {
  it('writes when the paper is as the form opened on it', async () => {
    const onSaved = vi.fn()
    db.fresh = { ...SITE }
    openBook(onSaved)
    editAndSave('Placeholder words. My line.')
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(saves()).toHaveLength(1)
    expect(saves()[0]?.args.p_book_body_html).toBe('Placeholder words. My line.')
    expect(held()).toBeNull()
  })

  it('holds the save when the paper was saved again since: nothing is written and the words stay', async () => {
    const onSaved = vi.fn()
    db.fresh = theirs()
    openBook(onSaved)
    editAndSave('Placeholder words. My line.')
    await waitFor(() => expect(held()).not.toBeNull())
    expect(saves()).toHaveLength(0)
    expect(db.updates).toHaveLength(0)
    expect(onSaved).not.toHaveBeenCalled()
    expect(editBox().value).toBe('Placeholder words. My line.')
    const panel = held() as HTMLElement
    expect(panel.textContent).toContain(HELD_SAVE_WORDS.lead)
    expect(panel.textContent).toContain(HELD_SAVE_WORDS.leadTail)
    expect(panel.textContent).toContain(HELD_SAVE_WORDS.safe)
    expect(within(panel).getAllByRole('button').map((b) => b.textContent)).toEqual([HELD_SAVE_WORDS.seeBoth, HELD_SAVE_WORDS.saveOver, HELD_SAVE_WORDS.keepCopy])
  })

  it('See both sets of changes lists what that save changed and what the form’s words change', async () => {
    db.fresh = theirs({ document_name: 'ZZ Test yard rules' })
    openBook()
    editAndSave('Placeholder words. My line.')
    await waitFor(() => expect(held()).not.toBeNull())
    fireEvent.click(press(HELD_SAVE_WORDS.seeBoth))
    const theirList = screen.getByRole('list', { name: HELD_SAVE_WORDS.theirs })
    expect(Array.from(theirList.querySelectorAll('[data-lost-field]')).map((li) => li.getAttribute('data-lost-field'))).toEqual(['name', 'body'])
    expect(theirList.querySelector('[data-lost-field="body"] [data-lost-side="to"]')?.textContent).toBe('Placeholder words. Their line.')
    const myList = screen.getByRole('list', { name: HELD_SAVE_WORDS.mine })
    expect(Array.from(myList.querySelectorAll('[data-lost-field]')).map((li) => li.getAttribute('data-lost-field'))).toEqual(['body'])
    expect(myList.querySelector('[data-lost-side="to"]')?.textContent).toBe('Placeholder words. My line.')
    fireEvent.click(press(HELD_SAVE_WORDS.hideBoth))
    expect(screen.queryByRole('list', { name: HELD_SAVE_WORDS.theirs })).toBeNull()
  })

  it('Save mine over that save writes the form’s words over the save that was shown', async () => {
    const onSaved = vi.fn()
    db.fresh = theirs({ tags: ['kept-by-them'] })
    openBook(onSaved)
    editAndSave('Placeholder words. My line.')
    await waitFor(() => expect(held()).not.toBeNull())
    fireEvent.click(press(HELD_SAVE_WORDS.saveOver))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(saves()).toHaveLength(1)
    expect(saves()[0]?.args.p_book_body_html).toBe('Placeholder words. My line.')
    await waitFor(() => expect(document.querySelector('[data-testid="contract-book-edit-form"]')).toBeNull())
  })

  it('holds again when the paper was saved once more after the save that was shown', async () => {
    db.fresh = theirs()
    openBook()
    editAndSave('Placeholder words. My line.')
    await waitFor(() => expect(held()).not.toBeNull())
    db.fresh = theirs({ updated_at: '2026-12-04T14:20:00+00:00', book_body_html: 'Placeholder words. A newer line.' })
    fireEvent.click(press(HELD_SAVE_WORDS.saveOver))
    // Still held, now against the newer save, and still nothing written.
    fireEvent.click(await screen.findByRole('button', { name: HELD_SAVE_WORDS.seeBoth }))
    await waitFor(() => expect(screen.getByRole('list', { name: HELD_SAVE_WORDS.theirs }).textContent).toContain('A newer line.'))
    expect(saves()).toHaveLength(0)
  })

  it('the form’s own Save, pressed again, is held again', async () => {
    db.fresh = theirs()
    openBook()
    editAndSave('Placeholder words. My line.')
    await waitFor(() => expect(held()).not.toBeNull())
    fireEvent.click(press('Save'))
    await waitFor(() => expect((press('Save') as HTMLButtonElement).disabled).toBe(false))
    expect(held()).not.toBeNull()
    expect(saves()).toHaveLength(0)
  })

  it('goes on when the paper already holds the form’s words: its own save landed', async () => {
    const onSaved = vi.fn()
    db.fresh = theirs({ book_body_html: 'Placeholder words. My line.' })
    openBook(onSaved)
    editAndSave('Placeholder words. My line.')
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(held()).toBeNull()
    expect(saves()).toHaveLength(1)
  })

  it('Keep mine as a copy opens a new paper on the form’s words, writes nothing, and puts the words aside', async () => {
    db.fresh = theirs()
    openBook()
    editAndSave('Placeholder words. My line.')
    await waitFor(() => expect(held()).not.toBeNull())
    fireEvent.click(press(HELD_SAVE_WORDS.keepCopy))
    expect(document.querySelector('[data-testid="contract-book-edit-form"]')).toBeNull()
    expect(addBox()?.value).toBe('Placeholder words. My line.')
    expect((document.getElementById('contract-book-add-document-name') as HTMLInputElement).value).toContain('ZZ Test site rules')
    expect(saves()).toHaveLength(0)
    expect(stored().b1?.aside?.fields.body).toBe('Placeholder words. My line.')
    expect(stored().b1?.live).toBeUndefined()
  })
})

describe('a save that does not land', () => {
  it('a lost signal keeps the form and its words, says so, and offers Retry', async () => {
    db.fresh = { ...SITE }
    db.rpcError = new TypeError('Failed to fetch')
    const { unmount } = openBook()
    editAndSave('Placeholder words. My line.')
    expect(await screen.findByText(SAVE_NOT_SENT_WORDS.offline)).toBeTruthy()
    expect(editBox().value).toBe('Placeholder words. My line.')
    const retry = press('Retry')
    // The signal is back: the press saves.
    db.rpcError = null
    fireEvent.click(retry)
    await waitFor(() => expect(document.querySelector('[data-testid="contract-book-edit-form"]')).toBeNull())
    expect(saves()).toHaveLength(2)
    unmount()
    expect(stored().b1).toBeUndefined()
  })

  it('the words of a save that did not land are kept on this computer', async () => {
    db.fresh = { ...SITE }
    db.rpcError = new TypeError('Failed to fetch')
    const { unmount } = openBook()
    editAndSave('Placeholder words. My line.')
    await screen.findByText(SAVE_NOT_SENT_WORDS.offline)
    unmount()
    expect(stored().b1?.live?.fields.body).toBe('Placeholder words. My line.')
  })

  it('a refusal says its reason and offers no Retry', async () => {
    db.fresh = { ...SITE }
    db.rpcError = { message: 'Not allowed', code: 'P0001', details: null, hint: null }
    openBook()
    editAndSave('Placeholder words. My line.')
    await waitFor(() => expect(document.body.textContent).toContain('Not allowed'))
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
    expect(editBox().value).toBe('Placeholder words. My line.')
  })
})
