// @vitest-environment jsdom
/**
 * The Contract library's packet editor (punch list #459, step 6): a template can be ticked into a packet, and it is
 * handed to nobody. Its row says Template, the line of what Save will do says so, and Save adds the template to the
 * packet with no copy for the people who have it, while a paper in use still gets its copies. Every name is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { TEMPLATE_TAG } from '../../lib/contracts/templateShelf'

const io = vi.hoisted(() => ({ inserts: [] as Array<{ table: string; row: Record<string, unknown> }> }))

vi.mock('../../lib/supabase', () => {
  function makeBuilder(table: string): Record<string, unknown> {
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'update', 'delete', 'eq', 'in', 'order']) builder[m] = () => builder
    builder.insert = (row: Record<string, unknown>) => {
      io.inserts.push({ table, row })
      return builder
    }
    builder.single = () => Promise.resolve({ data: { id: `new-${io.inserts.length}` }, error: null })
    builder.maybeSingle = builder.single
    builder.then = (onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(onFulfilled, onRejected)
    return builder
  }
  return { supabase: { from: (table: string) => makeBuilder(table) } }
})
vi.mock('./ContractBookModal', () => ({ ContractBookModal: () => <div data-testid="the-documents-list" /> }))
vi.mock('./ContractScopeLibraryTab', () => ({ ContractScopeLibraryTab: () => <div data-testid="the-scope-list" /> }))
vi.mock('./formStudio/FormStudio', () => ({ FormStudio: () => <div data-testid="the-forms-list" /> }))

import { renderWithProviders } from '../../test/renderSmokeMocks'
import { ContractLibraryModal } from './ContractLibraryModal'

const TEMPLATES = [
  { id: 't1', name: 'New hire', sequence_order: 1 },
  { id: 't2', name: 'Shelf', sequence_order: 2 },
]
const row = (over: Record<string, unknown>) => ({ sequence_order: 1, book_body_html: '<p>Words.</p>', book_body_format: 'html', tags: [], canonical_document_url: null, updated_at: '2026-11-01T15:00:00Z', book_version_date: null, form_template_id: null, ...over })
const BOOK = [
  row({ id: 'b1', template_id: 't1', document_name: 'Safety rules' }),
  row({ id: 'b2', template_id: 't2', document_name: 'Handbook' }),
  row({ id: 'b3', template_id: 't2', document_name: 'Starting words', tags: [TEMPLATE_TAG] }),
]

function library() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const any = (x: unknown) => x as any
  renderWithProviders(
    <ContractLibraryModal open onClose={() => {}} templates={any(TEMPLATES)} templateDocuments={any(BOOK)} assignments={any([{ id: 'a1', person_name: 'Pat Lee', template_id: 't1' }])} personDocuments={[]} canDeletePeopleContracts onSaved={() => {}} canUseFormStudio={false} />,
  )
  fireEvent.click(within(screen.getByRole('tablist', { name: 'Contract library sections' })).getByRole('tab', { name: /Packets/ }))
}

beforeEach(() => {
  io.inserts = []
})
afterEach(cleanup)

describe('the packet editor and a template (punch list #459)', () => {
  it('marks the template in the list, says Save hands it to nobody, and makes a copy of the paper in use alone', async () => {
    library()
    // The first packet, New hire, is open. Pat Lee has it.
    expect(document.querySelector('[data-packet-template="Starting words"]')?.textContent).toBe('Template')
    expect(document.querySelector('[data-packet-template="Handbook"]')).toBeNull()

    fireEvent.click(screen.getByRole('checkbox', { name: /Starting words/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Handbook/ }))
    expect(document.querySelector('[data-packet-add="kept"]')?.textContent).toBe('On Save: Starting words is added. It is a template, so nobody is handed a copy.')
    expect(document.querySelector('[data-packet-add="handed"]')?.textContent).toBe('On Save: Handbook is added for the 1 assigned person without it (created as unsent).')

    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(io.inserts.filter((w) => w.table === 'contract_template_documents')).toHaveLength(2))
    // Both join the packet, the template with its tag.
    const joined = io.inserts.filter((w) => w.table === 'contract_template_documents').map((w) => w.row)
    expect(joined.map((r) => [r.template_id, r.document_name])).toEqual([
      ['t1', 'Starting words'],
      ['t1', 'Handbook'],
    ])
    expect(joined[0]!.tags).toEqual([TEMPLATE_TAG])
    // Pat Lee is handed the paper in use and never the template.
    await waitFor(() => expect(io.inserts.some((w) => w.table === 'person_contract_documents')).toBe(true))
    expect(io.inserts.filter((w) => w.table === 'person_contract_documents').map((w) => [w.row.person_name, w.row.document_name, w.row.status])).toEqual([['Pat Lee', 'Handbook', 'unsent']])
  })
})
