// @vitest-environment jsdom
/**
 * People → Contracts (punch list #459, step 6): a packet does not hand out a template it holds. A person who has
 * the packet is shown its papers in use and no row for the template, the Assign packets window lists what the packet
 * hands out and says the template stays, and the assignment writes a copy of the paper in use alone.
 * Every name is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import PeopleContractsTab from './PeopleContractsTab'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import { TEMPLATE_TAG } from '../../lib/contracts/templateShelf'

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})

const io = vi.hoisted(() => ({ inserts: [] as Array<{ table: string; row: Record<string, unknown> }> }))

const bookRow = (over: Record<string, unknown>) => ({
  sequence_order: 0,
  book_body_html: '<p>Words.</p>',
  book_body_format: 'html',
  tags: [],
  canonical_document_url: null,
  updated_at: '2026-11-01T15:00:00Z',
  book_version_date: null,
  audience: null,
  form_template_id: null,
  settings_def: null,
  ...over,
})

const TABLE_ROWS: Record<string, unknown[]> = {
  contract_templates: [
    { id: 'k1', name: 'New hire', sequence_order: 0, created_at: null },
    { id: 'k2', name: 'Yard', sequence_order: 1, created_at: null },
  ],
  contract_template_documents: [
    bookRow({ id: 'b1', template_id: 'k1', document_name: 'Safety rules' }),
    bookRow({ id: 'b2', template_id: 'k1', document_name: 'Agreement starting words', tags: [TEMPLATE_TAG] }),
    bookRow({ id: 'b3', template_id: 'k2', document_name: 'Yard rules' }),
    bookRow({ id: 'b4', template_id: 'k2', document_name: 'Yard starting words', tags: ['yard', TEMPLATE_TAG] }),
  ],
  person_contract_assignments: [{ id: 'a1', person_name: 'Pat Lee', template_id: 'k1' }],
  person_contract_documents: [],
  person_trade_companies: [],
  gc_companies: [],
}

vi.mock('../../lib/supabase', () => {
  function makeBuilder(table: string, rows: unknown[]): Record<string, unknown> {
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'update', 'upsert', 'delete', 'eq', 'neq', 'is', 'in', 'or', 'not', 'order', 'range', 'limit']) {
      builder[m] = () => builder
    }
    builder.insert = (row: Record<string, unknown>) => {
      io.inserts.push({ table, row })
      return builder
    }
    builder.maybeSingle = () => Promise.resolve({ data: null, error: null })
    builder.single = builder.maybeSingle
    builder.then = (onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
      Promise.resolve({ data: rows, error: null, count: rows.length }).then(onFulfilled, onRejected)
    return builder
  }
  return {
    supabase: {
      from: (table: string) => makeBuilder(table, TABLE_ROWS[table] ?? []),
      rpc: () => makeBuilder('rpc', []),
      functions: { invoke: () => Promise.resolve({ data: null, error: null }) },
      storage: { from: () => ({ createSignedUrl: () => Promise.resolve({ data: null, error: null }) }) },
    },
  }
})

const people = [{ id: 'p1', master_user_id: 'm1', kind: 'employee', name: 'Pat Lee', email: 'pat@example.com', phone: null, notes: null }]

beforeEach(() => {
  window.localStorage.clear()
  io.inserts = []
})
afterEach(cleanup)

describe('People → Contracts: a packet keeps its templates (punch list #459)', () => {
  it('shows the person the packet’s paper in use and no row for its template', async () => {
    renderWithProviders(<PeopleContractsTab people={people} users={[]} canDeletePeopleContracts />)
    // One paper is owed, not two: the template is not counted against the person.
    expect(await screen.findByText('1 unsent')).toBeTruthy()
    await settle()
    fireEvent.click(screen.getByText('Pat Lee'))
    await screen.findByText('Safety rules')
    expect(screen.queryByText('Agreement starting words')).toBeNull()
  })

  it('lists what each packet hands out, says the template stays, and assigns the paper in use alone', async () => {
    renderWithProviders(<PeopleContractsTab people={people} users={[]} canDeletePeopleContracts />)
    // The tab reads six tables and draws again as each lands, so a node held across an await can be a stale one
    // and a press on it does nothing (the merge queue's build of #10978, 2026-12-07). Wait for the reads to
    // settle, then find and press in one tick.
    await screen.findByText('1 unsent')
    await settle()
    fireEvent.click(screen.getByText('Pat Lee'))
    await screen.findByRole('button', { name: /Assign packets/ })
    await settle()
    fireEvent.click(screen.getByRole('button', { name: /Assign packets/ }))
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText('Yard rules')).toBeTruthy()
    expect(within(dialog).queryByText(/Yard starting words/)).toBeNull()
    expect(dialog.querySelector('[data-packet-kept="k2"]')?.textContent).toBe('1 template stays in the library.')
    expect(dialog.querySelector('[data-packet-kept="k1"]')?.textContent).toBe('1 template stays in the library.')

    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Assign Yard' }))
    // What the tick will add names the paper in use, never the template.
    expect(dialog.textContent).toContain('Yard rules')
    expect(dialog.textContent).not.toContain('Yard starting words')
    fireEvent.click(within(dialog).getByRole('button', { name: /^Assign/ }))
    await waitFor(() => expect(io.inserts.some((w) => w.table === 'person_contract_documents')).toBe(true))
    expect(io.inserts.filter((w) => w.table === 'person_contract_assignments').map((w) => w.row)).toEqual([{ person_name: 'Pat Lee', template_id: 'k2' }])
    const made = io.inserts.filter((w) => w.table === 'person_contract_documents').map((w) => w.row)
    expect(made.map((r) => r.document_name)).toEqual(['Yard rules'])
    expect(made[0]).toMatchObject({ person_name: 'Pat Lee', status: 'unsent', applied_contract_template_document_id: 'b3' })
  })
})
