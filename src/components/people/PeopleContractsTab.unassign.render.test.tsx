// @vitest-environment jsdom
/**
 * People → Contracts, Assign packets, a packet's ⋯, **Unassign** (finding 1000 of run 26's walk): the press clears
 * the copies nobody used and leaves a form that is out for signature, and it says the paper stayed. Before, a form
 * that was out was deleted with nothing said, since a form holds no words, file or note until it is signed.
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
    // A paper of words always carries its words: it stays, as it did.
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
  io.deletes = []
})
afterEach(cleanup)

describe('People → Contracts: Unassign keeps a paper that is out (finding 1000)', () => {
  it('clears the copy nobody used, leaves the form that is out and the paper of words, and says what stayed', async () => {
    renderWithProviders(<PeopleContractsTab people={people} users={[]} canDeletePeopleContracts />)
    await screen.findByText('Pat Lee')
    await settle()
    fireEvent.click(screen.getByText('Pat Lee'))
    await screen.findByRole('button', { name: /Assign packets/ })
    await settle()
    fireEvent.click(screen.getByRole('button', { name: /Assign packets/ }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(await within(dialog).findByRole('button', { name: 'More actions for New hire' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Unassign' }))
    expect(await screen.findByText('Packet unassigned. 1 paper that is out for signature stays with them.')).toBeTruthy()
    await waitFor(() => expect(io.deletes.some((d) => d.table === 'person_contract_assignments')).toBe(true))
    const papersGone = io.deletes.filter((d) => d.table === 'person_contract_documents')
    // One delete, of the empty copy alone, and it asks the database again that the paper never went out.
    expect(papersGone).toHaveLength(1)
    expect(papersGone[0]!.filters).toEqual([
      ['eq', 'id', 'd-empty'],
      ['eq', 'status', 'unsent'],
      ['is', 'sent_at', null],
      ['is', 'signer_last_viewed_at', null],
      ['is', 'form_values', null],
    ])
  })
})
