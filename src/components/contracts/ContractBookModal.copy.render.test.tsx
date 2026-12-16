// @vitest-environment jsdom
/**
 * The Contract library's **Make a copy**, **Save and send…** and its find box (the contract editor's design of
 * 2026-11-29, changes 1 and 2).
 *   - A copy opens the new-paper form on the first paper's words, writes one new paper and never touches the first.
 *   - A copy leaves the kept tags and the Secrecy agreement tick behind, and says so.
 *   - A form and a paper built from settings have no **Make a copy**.
 *   - **Save and send…** is the same save, then the paper's name goes to Send a paper once the list holds the paper.
 *   - The find box shows past six papers and keeps the papers whose name, tags or packet hold every word.
 * Every name here is made up.
 */
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const calls = vi.hoisted(() => ({
  writes: [] as Array<{ table: string; act: string; row?: Record<string, unknown> }>,
  rpcs: [] as string[],
  rpcArgs: [] as Array<Record<string, unknown>>,
}))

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
      from: (table: string) => ({
        insert: (row: Record<string, unknown>) => {
          calls.writes.push({ table, act: 'insert', row })
          return chain({ data: { id: 'paper-new', updated_at: '2026-11-29T00:00:00Z', ...row }, error: null })
        },
        update: (row: Record<string, unknown>) => {
          calls.writes.push({ table, act: 'update', row })
          return chain({ data: null, error: null })
        },
        delete: () => {
          calls.writes.push({ table, act: 'delete' })
          return chain({ data: null, error: null })
        },
        select: () => chain({ data: [], error: null }),
      }),
      rpc: (name: string, args: Record<string, unknown>) => {
        calls.rpcs.push(name)
        calls.rpcArgs.push(args ?? {})
        return Promise.resolve({ data: null, error: null })
      },
    },
  }
})

import { renderWithProviders } from '../../test/renderSmokeMocks'
import { ContractBookModal, type ContractBookTemplateDocument } from './ContractBookModal'

const PACKETS = [
  { id: 't1', name: 'ZZ Test outside companies', sequence_order: 1 },
  { id: 't2', name: 'ZZ Test onboarding', sequence_order: 2 },
] as never[]
const doc = (over: Partial<ContractBookTemplateDocument> = {}): ContractBookTemplateDocument =>
  ({ id: 'd1', template_id: 't1', document_name: 'ZZ Test vendor secrecy', sequence_order: 1, book_body_html: '<p>Placeholder words.</p>', book_body_format: 'html', tags: ['vendors'], canonical_document_url: null, updated_at: '2026-11-01T00:00:00Z', book_version_date: '2026-10-01', audience: 'sub', ...over }) as ContractBookTemplateDocument

function ui(docs: ContractBookTemplateDocument[], over: { onQuickSend?: (name: string) => void; onPickEntry?: () => void; onSaved?: () => void } = {}) {
  return <ContractBookModal open embedded onClose={() => {}} templates={PACKETS} templateDocuments={docs} onSaved={over.onSaved ?? (() => {})} onQuickSend={over.onQuickSend} onPickEntry={over.onPickEntry} />
}
const paperWrites = () => calls.writes.filter((w) => w.table === 'contract_template_documents')
const box = (label: string) => screen.getByLabelText(label) as HTMLInputElement

beforeEach(() => {
  calls.writes.length = 0
  calls.rpcs.length = 0
  calls.rpcArgs.length = 0
})
afterEach(() => cleanup())

describe('Make a copy', () => {
  it('opens the new-paper form on the first paper’s words, in its packet, under a name of its own', () => {
    renderWithProviders(ui([doc()]))
    fireEvent.click(screen.getByRole('button', { name: 'Make a copy of ZZ Test vendor secrecy' }))
    const lead = screen.getByTestId('contract-book-copy-lead')
    expect(lead.textContent).toContain('A copy of ZZ Test vendor secrecy')
    expect(lead.textContent).toContain('It starts with the same words. Change them and save. ZZ Test vendor secrecy stays as it is.')
    expect(box('Packet').value).toBe('t1')
    expect(box('Document name').value).toBe('ZZ Test vendor secrecy (copy)')
    expect(box('Library body (optional)').value).toBe('<p>Placeholder words.</p>')
    expect(box('Audience').value).toBe('sub')
    expect(box('Tags (comma-separated)').value).toBe('vendors')
    // The first paper's version date is its own: the copy's is the day it is saved.
    expect(box('Version date (optional — otherwise follows the last edit)').value).toBe('')
    // Nothing is written by the press.
    expect(calls.writes).toEqual([])
    expect(calls.rpcs).toEqual([])
  })

  it('Save writes one new paper and never touches the first', async () => {
    const onSaved = vi.fn()
    renderWithProviders(ui([doc()], { onSaved }))
    fireEvent.click(screen.getByRole('button', { name: 'Make a copy of ZZ Test vendor secrecy' }))
    fireEvent.change(box('Document name'), { target: { value: 'ZZ Test vendor secrecy, short' } })
    fireEvent.change(box('Library body (optional)'), { target: { value: '<p>Shorter words.</p>' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(paperWrites()).toHaveLength(1))
    expect(paperWrites()[0]).toMatchObject({ act: 'insert', row: { template_id: 't1', document_name: 'ZZ Test vendor secrecy, short', book_body_html: '<p>Shorter words.</p>', book_body_format: 'html', audience: 'sub', tags: ['vendors', 'copy-of:d1'], book_version_date: null, sequence_order: 2 } })
    // No update, no delete and no rpc: the first paper is as it was.
    expect(calls.writes).toHaveLength(1)
    expect(calls.rpcs).toEqual([])
    expect(await screen.findByText('ZZ Test vendor secrecy, short is in the library, in ZZ Test outside companies.')).toBeTruthy()
    await waitFor(() => expect(screen.queryByTestId('contract-book-copy-lead')).toBeNull())
    expect(onSaved).toHaveBeenCalled()
  })

  it('a copy remembers the paper it came from: its row says so, its Tags box never shows the tag, and an edit keeps it', async () => {
    renderWithProviders(ui([doc()]))
    fireEvent.click(screen.getByRole('button', { name: 'Make a copy of ZZ Test vendor secrecy' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(paperWrites()).toHaveLength(1))
    expect(paperWrites()[0]!.row!.tags).toEqual(['vendors', 'copy-of:d1'])
    cleanup()
    calls.rpcs.length = 0
    // The saved copy, back from the library's read, beside its first paper.
    const copy = doc({ id: 'd2', document_name: 'ZZ Test vendor secrecy (copy)', sequence_order: 2, tags: ['vendors', 'copy-of:d1'] })
    renderWithProviders(ui([doc(), copy, doc({ id: 'd3', document_name: 'ZZ Test orphan copy', sequence_order: 3, tags: ['copy-of:gone'] })]))
    expect(Array.from(document.querySelectorAll('[data-copy-of]')).map((n) => n.textContent)).toEqual(['Copy of ZZ Test vendor secrecy', 'Copy of a paper no longer in the library'])
    // The tag is not a chip.
    expect(screen.queryByText('copy-of:d1')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Edit ZZ Test vendor secrecy (copy)' }))
    expect(box('Tags (comma-separated)').value).toBe('vendors')
    fireEvent.change(box('Tags (comma-separated)'), { target: { value: 'vendors, renewals, copy-of:typed-by-hand' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls.rpcs).toEqual(['update_contract_book_entry']))
    expect(calls.rpcArgs[calls.rpcArgs.length - 1]!.p_tags).toEqual(['vendors', 'renewals', 'copy-of:d1'])
  })

  it('a paper added by hand carries no such tag, even when one is typed', async () => {
    renderWithProviders(ui([doc()]))
    fireEvent.click(screen.getByRole('button', { name: 'Add Contract' }))
    fireEvent.change(box('Packet'), { target: { value: 't1' } })
    fireEvent.change(box('Document name'), { target: { value: 'ZZ Test new paper' } })
    fireEvent.change(box('Tags (comma-separated)'), { target: { value: 'vendors, copy-of:d1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(paperWrites()).toHaveLength(1))
    expect(paperWrites()[0]!.row!.tags).toEqual(['vendors'])
  })

  it('leaves the kept tags and the Secrecy agreement tick behind, and says so', async () => {
    renderWithProviders(ui([doc({ tags: ['secrecy', 'kept-from:paper-9', 'vendors'] })]))
    fireEvent.click(screen.getByRole('button', { name: 'Make a copy of ZZ Test vendor secrecy' }))
    const lead = screen.getByTestId('contract-book-copy-lead').textContent ?? ''
    expect(lead).toContain('The copy does not carry the Secrecy agreement tick. Tick it if this copy is one too.')
    expect(lead).toContain('The copy is not marked as read by an attorney. Its words are yours to change.')
    expect(box('Tags (comma-separated)').value).toBe('vendors')
    expect((screen.getByRole('checkbox', { name: 'Secrecy agreement' }) as HTMLInputElement).checked).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(paperWrites()).toHaveLength(1))
    // Neither the secrecy tag nor a kept tag is saved. The one tag the app adds says which paper it was copied from.
    expect(paperWrites()[0]!.row!.tags).toEqual(['vendors', 'copy-of:d1'])
  })

  it('a name the packet already holds gets a number', () => {
    renderWithProviders(ui([doc(), doc({ id: 'd2', document_name: 'ZZ Test vendor secrecy (copy)', sequence_order: 2 })]))
    fireEvent.click(screen.getByRole('button', { name: 'Make a copy of ZZ Test vendor secrecy' }))
    expect(box('Document name').value).toBe('ZZ Test vendor secrecy (copy 2)')
  })

  it('is not offered on a form, on a paper built from settings, or in the window that loads a paper into a form', () => {
    renderWithProviders(ui([doc(), doc({ id: 'd2', document_name: 'ZZ Test tax form', form_template_id: 'f1' }), doc({ id: 'd3', document_name: 'ZZ Test built paper', book_body_html: null, settings_def: { clauses: [] } })]))
    expect(screen.getAllByRole('button', { name: /^Make a copy/ }).map((b) => b.getAttribute('aria-label'))).toEqual(['Make a copy of ZZ Test vendor secrecy'])
    cleanup()
    renderWithProviders(ui([doc()], { onPickEntry: () => {} }))
    expect(screen.queryByRole('button', { name: /^Make a copy/ })).toBeNull()
  })

  it('Cancel hands the cursor back to the Make a copy it came from (finding 608)', () => {
    renderWithProviders(ui([doc()]))
    fireEvent.click(screen.getByRole('button', { name: 'Make a copy of ZZ Test vendor secrecy' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Make a copy of ZZ Test vendor secrecy' }))
  })

  it('Cancel leaves the form, and Add Contract then opens it empty', () => {
    renderWithProviders(ui([doc()]))
    fireEvent.click(screen.getByRole('button', { name: 'Make a copy of ZZ Test vendor secrecy' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add Contract' }))
    expect(screen.queryByTestId('contract-book-copy-lead')).toBeNull()
    expect(screen.getByText('New library entry')).toBeTruthy()
    expect(box('Document name').value).toBe('')
    expect(box('Library body (optional)').value).toBe('')
  })
})

describe('Save and send…', () => {
  it('is not there without a send road', () => {
    renderWithProviders(ui([doc()]))
    fireEvent.click(screen.getByRole('button', { name: 'Add Contract' }))
    expect(screen.queryByRole('button', { name: 'Save and send…' })).toBeNull()
  })

  it('saves the paper, then hands its name on once the list holds it', async () => {
    const onQuickSend = vi.fn()
    const view = renderWithProviders(ui([doc()], { onQuickSend }))
    fireEvent.click(screen.getByRole('button', { name: 'Make a copy of ZZ Test vendor secrecy' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save and send…' }))
    await waitFor(() => expect(paperWrites()).toHaveLength(1))
    expect(await screen.findByText('ZZ Test vendor secrecy (copy) is in the library, in ZZ Test outside companies.')).toBeTruthy()
    // The list does not hold the new paper yet: nothing is handed on.
    expect(onQuickSend).not.toHaveBeenCalled()
    // The save's own read lands, and the name goes to Send a paper. Once.
    view.rerender(ui([doc(), doc({ id: 'paper-new', document_name: 'ZZ Test vendor secrecy (copy)', sequence_order: 2 })], { onQuickSend }))
    await waitFor(() => expect(onQuickSend).toHaveBeenCalledTimes(1))
    expect(onQuickSend).toHaveBeenCalledWith('ZZ Test vendor secrecy (copy)')
    view.rerender(ui([doc(), doc({ id: 'paper-new', document_name: 'ZZ Test vendor secrecy (copy)', sequence_order: 2 })], { onQuickSend }))
    expect(onQuickSend).toHaveBeenCalledTimes(1)
  })

  it('holds a paper with no words and no link, and writes nothing', async () => {
    const onQuickSend = vi.fn()
    renderWithProviders(ui([doc()], { onQuickSend }))
    fireEvent.click(screen.getByRole('button', { name: 'Add Contract' }))
    fireEvent.change(box('Packet'), { target: { value: 't1' } })
    fireEvent.change(box('Document name'), { target: { value: 'ZZ Test empty paper' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save and send…' }))
    expect(await screen.findByText('Write the paper’s words or give its link first. A paper with neither cannot be sent.')).toBeTruthy()
    expect(calls.writes).toEqual([])
    expect(onQuickSend).not.toHaveBeenCalled()
  })

  it('plain Save hands nothing on', async () => {
    const onQuickSend = vi.fn()
    const view = renderWithProviders(ui([doc()], { onQuickSend }))
    fireEvent.click(screen.getByRole('button', { name: 'Make a copy of ZZ Test vendor secrecy' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(paperWrites()).toHaveLength(1))
    view.rerender(ui([doc(), doc({ id: 'paper-new', document_name: 'ZZ Test vendor secrecy (copy)', sequence_order: 2 })], { onQuickSend }))
    expect(onQuickSend).not.toHaveBeenCalled()
  })
})

describe('the find box', () => {
  const many = (n: number): ContractBookTemplateDocument[] =>
    Array.from({ length: n }, (_, i) => doc({ id: `d${i + 1}`, document_name: `ZZ Test paper ${i + 1}`, sequence_order: i + 1, tags: i === 2 ? ['handbook'] : [], template_id: i >= 5 ? 't2' : 't1' }))
  /** Each row's paper, by its name: the first bold words of the row. */
  const names = () => Array.from(document.querySelectorAll('li')).map((li) => li.querySelector('strong')?.textContent)

  it('is not drawn for a list read at a glance', () => {
    renderWithProviders(ui(many(6)))
    expect(screen.queryByLabelText('Find a paper')).toBeNull()
  })

  it('keeps the papers whose name, tags or packet hold every word, and counts them', () => {
    renderWithProviders(ui(many(8)))
    const find = box('Find a paper')
    expect(screen.queryByTestId('contract-book-find-count')).toBeNull()
    expect(names()).toHaveLength(8)
    fireEvent.change(find, { target: { value: 'handbook' } })
    expect(names()).toEqual(['ZZ Test paper 3'])
    expect(screen.getByTestId('contract-book-find-count').textContent).toBe('1 of 8 papers')
    fireEvent.change(find, { target: { value: 'onboarding PAPER' } })
    expect(names()).toEqual(['ZZ Test paper 6', 'ZZ Test paper 7', 'ZZ Test paper 8'])
    expect(screen.getByTestId('contract-book-find-count').textContent).toBe('3 of 8 papers')
  })

  it('says when nothing matches, and its press clears the box', () => {
    renderWithProviders(ui(many(8)))
    fireEvent.change(box('Find a paper'), { target: { value: 'lien waiver' } })
    expect(names()).toEqual([])
    const empty = screen.getByTestId('contract-book-find-empty')
    expect(empty.textContent).toContain('No papers match ‘lien waiver’.')
    fireEvent.click(screen.getByRole('button', { name: 'Clear the search' }))
    expect(box('Find a paper').value).toBe('')
    expect(names()).toHaveLength(8)
  })

  it('keeps the paper being edited whatever is typed', () => {
    renderWithProviders(ui(many(8)))
    fireEvent.click(screen.getByRole('button', { name: 'Edit ZZ Test paper 1' }))
    fireEvent.change(box('Find a paper'), { target: { value: 'handbook' } })
    expect(names()).toEqual(['ZZ Test paper 1', 'ZZ Test paper 3'])
  })
})

describe('Preview says so when the browser holds its tab back (finding 667)', () => {
  it('a held tab is said under the row, with the preview as a link of its own; a tab that opens says nothing', () => {
    const opener = vi.spyOn(window, 'open').mockReturnValue(null)
    renderWithProviders(ui([doc()]))
    fireEvent.click(screen.getByRole('button', { name: 'Preview ZZ Test vendor secrecy' }))
    const said = screen.getByTestId('contract-book-preview-said')
    expect(said.textContent).toBe('Your browser held the new tab back. Open the preview here')
    const link = said.querySelector('a')!
    expect(link.textContent).toBe('Open the preview here')
    expect(link.getAttribute('href')).toMatch(/contract\/book-preview\?k=/)
    expect(link.getAttribute('target')).toBe('_blank')
    opener.mockReturnValue({ focus: () => {} } as unknown as Window)
    fireEvent.click(screen.getByRole('button', { name: 'Preview ZZ Test vendor secrecy' }))
    expect(screen.queryByTestId('contract-book-preview-said')).toBeNull()
    opener.mockRestore()
  })
})
