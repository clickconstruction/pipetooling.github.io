// @vitest-environment jsdom
/**
 * A signed paper is never deleted from a screen (the contract editor's design of 2026-11-29, the owner's pick 6).
 * People → Contracts' Delete took an unsent, a sent and a signed paper alike. This holds the wiring: a paper that
 * waits still has Delete in its row's menu, with a confirm that says its link ends, and a signed paper's menu has no
 * Delete and says the paper is kept. The rule is `personPaperDelete.ts`. Every name is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import PeopleContractsTab from './PeopleContractsTab'
import { renderWithProviders } from '../../test/renderSmokeMocks'

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})

const SENT = '11111111-1111-4111-8111-111111111111'
const SIGNED = '22222222-2222-4222-8222-222222222222'
/** A trade company a sub works at, with a paper that waits; and one no one on the roster works at. */
const MECH = { id: 'c0000000-0000-4000-8000-000000000001', name: 'ZZ Sample Mechanical LLC' }
const GC_ONLY = { id: 'c0000000-0000-4000-8000-000000000002', name: 'Juniper Mechanical LLC' }
const CO_SENT = '77777777-7777-4777-8777-777777777777'
const CO_GC_ONLY = '99999999-9999-4999-8999-999999999999'

const paper = (over: Record<string, unknown>) => ({
  url: null,
  signing_body_html: '<p>Keep the job to yourself.</p>',
  signing_body_format: 'html',
  canonical_document_url: null,
  signed_at: null,
  sent_at: null,
  signer_last_viewed_at: null,
  note: null,
  dashboard_prompt_after_clock_in: false,
  applied_contract_template_document_id: null,
  applied_version_date: null,
  lineage_version: 1,
  supersedes_person_contract_document_id: null,
  form_template_id: null,
  office_completed_at: null,
  ...over,
})

const TABLE_ROWS: Record<string, unknown[]> = {
  contract_templates: [],
  contract_template_documents: [],
  person_contract_assignments: [],
  person_contract_documents: [
    paper({ id: SENT, person_name: 'Pat Lee', document_name: 'Job Secrecy Agreement', status: 'sent', sent_at: '2026-11-17T15:00:00Z', contract_lineage_id: 'l1' }),
    paper({ id: SIGNED, person_name: 'Pat Lee', document_name: 'W-9', status: 'signed', signed_at: '2026-11-01', contract_lineage_id: 'l2' }),
    paper({ id: '33333333-3333-4333-8333-333333333333', person_name: 'Sam Ortiz', document_name: 'W-9', status: 'signed', signed_at: '2026-10-01', contract_lineage_id: 'l3' }),
    paper({ id: CO_SENT, person_name: `gc-company:${MECH.id}`, company_id: MECH.id, document_name: 'Subcontractor agreement', status: 'sent', sent_at: '2026-11-18T15:00:00Z', contract_lineage_id: 'l4', signer_name: null, signer_title: null }),
    paper({ id: CO_GC_ONLY, person_name: `gc-company:${GC_ONLY.id}`, company_id: GC_ONLY.id, document_name: 'Trade agreement', status: 'sent', sent_at: '2026-11-19T15:00:00Z', contract_lineage_id: 'l5', signer_name: null, signer_title: null }),
  ],
  person_trade_companies: [{ person_id: 'p3', company_id: MECH.id, title: 'Owner' }],
  gc_companies: [MECH, GC_ONLY],
}

vi.mock('../../lib/supabase', () => {
  function makeBuilder(rows: unknown[], single: boolean): Record<string, unknown> {
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'insert', 'update', 'upsert', 'delete', 'eq', 'neq', 'is', 'in', 'or', 'not', 'order', 'range', 'limit']) {
      builder[m] = () => builder
    }
    // The signed record window reads one paper by id; the smoke hands it the signed one.
    builder.maybeSingle = () => makeBuilder(rows.filter((r) => (r as { status?: string }).status === 'signed').slice(0, 1), true)
    builder.single = builder.maybeSingle
    builder.then = (onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
      Promise.resolve({ data: single ? (rows[0] ?? null) : rows, error: null, count: rows.length }).then(onFulfilled, onRejected)
    return builder
  }
  return {
    supabase: {
      from: (table: string) => makeBuilder(TABLE_ROWS[table] ?? [], false),
      rpc: () => makeBuilder([], false),
      functions: { invoke: () => Promise.resolve({ data: null, error: null }) },
      storage: { from: () => ({ createSignedUrl: () => Promise.resolve({ data: null, error: null }) }) },
    },
  }
})

const people = [
  { id: 'p1', master_user_id: 'm1', kind: 'employee', name: 'Pat Lee', email: 'pat@example.com', phone: null, notes: null },
  { id: 'p2', master_user_id: 'm1', kind: 'employee', name: 'Sam Ortiz', email: null, phone: null, notes: null },
  { id: 'p3', master_user_id: 'm1', kind: 'sub', name: 'Lee Sample', email: null, phone: null, notes: null },
]

function openAt(search: string, canDelete = true) {
  window.history.pushState({}, '', `/people${search}`)
  return renderWithProviders(<PeopleContractsTab people={people} users={[]} canDeletePeopleContracts={canDelete} />)
}

beforeEach(() => {
  window.localStorage.clear()
  if (!(globalThis as { CSS?: { escape?: unknown } }).CSS?.escape) {
    ;(globalThis as unknown as { CSS: { escape: (s: string) => string } }).CSS = { escape: (s: string) => s }
  }
})
afterEach(() => {
  cleanup()
  window.history.pushState({}, '', '/')
})

describe('People → Contracts: a signed paper is kept', () => {
  it('a paper that waits still has Delete, and its confirm says the link ends', async () => {
    openAt(`?tab=contracts&doc=${SENT}`)
    await screen.findByText('Job Secrecy Agreement')
    fireEvent.click(screen.getByRole('button', { name: 'More actions for Job Secrecy Agreement, Pat Lee' }))
    const menu = screen.getByRole('menu')
    expect(menu.querySelector('[data-kept-paper-menu]')).toBeNull()
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Delete' }))
    expect(screen.getByRole('heading', { name: 'Delete document?' })).toBeTruthy()
    expect(screen.getByTestId('contract-delete-out-note').textContent).toBe('This paper is out for signature. Deleting it ends its signing link, and it can no longer be signed.')
  })

  it('a signed paper has no Delete: its menu says it is kept, and no confirm opens', async () => {
    const { container } = openAt(`?tab=contracts&doc=${SENT}`)
    await screen.findByText('Job Secrecy Agreement')
    // Pat's signed W-9 stands under the same person as the paper the link opened.
    const pat = (container.querySelector(`[data-contract-doc-row="${SENT}"]`) as HTMLElement).closest('table, [data-contracts-person], section, div[role="region"]') ?? container
    // Two people hold a W-9, and a copy's press names its own person (finding 641): Pat's is found by name, with no
    // need to take the first of two that read alike.
    const more = screen.getByRole('button', { name: 'More actions for W-9, Pat Lee' })
    expect(pat.contains(more)).toBe(true)
    fireEvent.click(more)
    const menu = screen.getByRole('menu')
    expect(within(menu).queryByRole('menuitem', { name: 'Delete' })).toBeNull()
    expect(menu.querySelector('[data-kept-paper-menu]')?.textContent).toBe('A signed paper is kept')
    expect(within(menu).getByRole('menuitem', { name: 'Edit' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Delete document?' })).toBeNull()
  })

  it('someone who cannot delete sees neither Delete nor the kept line', async () => {
    openAt(`?tab=contracts&doc=${SENT}`, false)
    await screen.findByText('Job Secrecy Agreement')
    fireEvent.click(screen.getByRole('button', { name: 'More actions for Job Secrecy Agreement, Pat Lee' }))
    const menu = screen.getByRole('menu')
    expect(within(menu).queryByRole('menuitem', { name: 'Delete' })).toBeNull()
    expect(menu.querySelector('[data-kept-paper-menu]')).toBeNull()
  })
})
