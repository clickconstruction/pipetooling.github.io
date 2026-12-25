// @vitest-environment jsdom
/**
 * People → Contracts, Assign packets, a packet's ⋯, **Unassign** (finding 1000 of run 26's walk): the press clears
 * the copies nobody used and leaves a form that is out for signature, and it says the paper stayed. Before, a form
 * that was out was deleted with nothing said, since a form holds no words, file or note until it is signed.
 * Mend M3: a never-sent copy of words the packet made goes too, behind a window that names it.
 * Every name is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import PeopleContractsTab from './PeopleContractsTab'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})

const io = vi.hoisted(() => ({ deletes: [] as Array<{ table: string; filters: Array<[string, string, unknown]> }> }))

const bookRow = (over: Record<string, unknown>) => ({
  sequence_order: 0,
  book_body_html: null,
  book_body_format: 'html',
  tags: [],
  canonical_document_url: null,
  updated_at: '2026-11-01T15:00:00Z',
  book_version_date: null,
  audience: 'staff',
  form_template_id: null,
  settings_def: null,
  ...over,
})

const paper = (over: Record<string, unknown>) => ({
  person_name: 'Pat Lee',
  url: null,
  signing_body_html: null,
  signing_body_format: 'html',
  canonical_document_url: null,
  status: 'unsent',
  signed_at: null,
  sent_at: null,
  link_made_at: null,
  signer_last_viewed_at: null,
  note: null,
  applied_contract_template_document_id: null,
  applied_version_date: null,
  contract_lineage_id: 'l',
  lineage_version: 1,
  supersedes_person_contract_document_id: null,
  form_template_id: null,
  office_completed_at: null,
  ...over,
})

const TABLE_ROWS: Record<string, unknown[]> = {
  contract_templates: [{ id: 'k1', name: 'New hire', sequence_order: 0, created_at: null }],
  contract_template_documents: [
    bookRow({ id: 'b1', template_id: 'k1', document_name: 'Direct deposit form', form_template_id: 'f1' }),
    bookRow({ id: 'b2', template_id: 'k1', document_name: 'Tool list', form_template_id: 'f2' }),
    bookRow({ id: 'b3', template_id: 'k1', document_name: 'Safety rules', book_body_html: '<p>Words.</p>' }),
  ],
  person_contract_assignments: [{ id: 'a1', person_name: 'Pat Lee', template_id: 'k1' }],
  person_contract_documents: [
    // A form that is out: a link was made and the signer opened it. Nothing on it but its status and its days.
    paper({ id: 'd-out', document_name: 'Direct deposit form', status: 'sent', sent_at: '2026-12-07T09:00:00Z', signer_last_viewed_at: '2026-12-07T09:05:00Z', form_template_id: 'f1', applied_contract_template_document_id: 'b1', contract_lineage_id: 'l1' }),
    // A form's copy nobody used.
    paper({ id: 'd-empty', document_name: 'Tool list', form_template_id: 'f2', applied_contract_template_document_id: 'b2', contract_lineage_id: 'l2' }),
    // A paper of words always carries its words. It stayed until mend M3. Now it goes, once the window is answered.
    paper({ id: 'd-words', document_name: 'Safety rules', signing_body_html: '<p>Words.</p>', applied_contract_template_document_id: 'b3', contract_lineage_id: 'l3' }),
  ],
  person_trade_companies: [],
  gc_companies: [],
}

vi.mock('../../lib/supabase', () => {
  function makeBuilder(table: string, rows: unknown[]): Record<string, unknown> {
    const builder: Record<string, unknown> = {}
    let deleting: { table: string; filters: Array<[string, string, unknown]> } | null = null
    for (const m of ['select', 'update', 'upsert', 'insert', 'neq', 'in', 'or', 'not', 'order', 'range', 'limit']) {
      builder[m] = () => builder
    }
    builder.delete = () => {
      deleting = { table, filters: [] }
      io.deletes.push(deleting)
      return builder
    }
    for (const m of ['eq', 'is']) {
      builder[m] = (column: string, value: unknown) => {
        deleting?.filters.push([m, column, value])
        return builder
      }
    }
    builder.maybeSingle = () => Promise.resolve({ data: null, error: null })
    builder.single = builder.maybeSingle
    builder.then = (onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) => {
      // A delete answers with the rows it took: the one its id names.
      const id = deleting?.filters.find(([m, column]) => m === 'eq' && column === 'id')?.[2]
      const data = deleting ? rows.filter((r) => (r as { id?: unknown }).id === id) : rows
      return Promise.resolve({ data, error: null, count: data.length }).then(onFulfilled, onRejected)
    }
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
  io.deletes = []
})
afterEach(cleanup)

const NEVER_OUT = [
  ['eq', 'status', 'unsent'],
  ['is', 'sent_at', null],
  ['is', 'signer_last_viewed_at', null],
  ['is', 'form_values', null],
]

async function openUnassign() {
  const dialog = await screen.findByRole('dialog')
  fireEvent.click(await within(dialog).findByRole('button', { name: 'More actions for New hire' }))
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Unassign' }))
}

describe('People → Contracts: Unassign keeps a paper that is out (finding 1000) and asks before a paper of words goes (mend M3)', () => {
  it('names every copy that goes in a window, does nothing on Cancel, and on the press clears and counts both (finding 1033)', async () => {
    renderWithProviders(<PeopleContractsTab people={people} users={[]} canDeletePeopleContracts />)
    await screen.findByText('Pat Lee')
    await settle()
    fireEvent.click(screen.getByText('Pat Lee'))
    await screen.findByRole('button', { name: /Assign packets/ })
    await settle()
    fireEvent.click(screen.getByRole('button', { name: /Assign packets/ }))
    // The window asks for 360 px or the room it has, whichever is less: a phone's screen never scrolls sideways under it (punch list #519).
    expect((await screen.findByRole('dialog')).style.minWidth).toBe('min(360px, 100%)')

    await openUnassign()
    const ask = await screen.findByRole('alertdialog', { name: 'Unassign New hire from Pat Lee?' })
    expect(within(ask).getByText(/2 papers that were never sent go: Safety rules and Tool list\. Safety rules goes with its words\./)).toBeTruthy()
    expect(within(ask).getByText(/1 paper that is out for signature stays with them\./)).toBeTruthy()
    fireEvent.click(within(ask).getByRole('button', { name: 'Cancel' }))
    await settle()
    // Cancel unassigns nothing.
    expect(io.deletes).toHaveLength(0)

    await openUnassign()
    fireEvent.click(await screen.findByRole('button', { name: 'Unassign and clear 2 papers' }))
    expect(await screen.findByText('Packet unassigned. 2 papers that were never sent were cleared. 1 paper that is out for signature stays with them.')).toBeTruthy()
    await waitFor(() => expect(io.deletes.some((d) => d.table === 'person_contract_assignments')).toBe(true))
    const papersGone = io.deletes.filter((d) => d.table === 'person_contract_documents')
    // Two deletes: the empty copy and the paper of words. The form that is out is never asked for. Each asks the database again that the paper never went out.
    expect(papersGone.map((d) => d.filters)).toEqual([
      [['eq', 'id', 'd-empty'], ...NEVER_OUT],
      [['eq', 'id', 'd-words'], ...NEVER_OUT],
    ])
  })
})
