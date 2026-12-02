// @vitest-environment jsdom
/**
 * People → Contracts, a paper whose working link was made by hand (finding 692, the last screen of it). A paper only
 * shown as a code, or handed over as a link, read *sent* on its chip and **Resend** on its press. Nothing was sent to
 * anyone. The words are `personPaperChip.ts`'s; this holds the wiring: the read asks for `link_made_at`, the chip and
 * the press follow it, and a paper that was emailed is as it was. Every name is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import PeopleContractsTab from './PeopleContractsTab'
import { renderWithProviders } from '../../test/renderSmokeMocks'

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})

const MADE = '11111111-1111-4111-8111-111111111111'
const EMAILED = '22222222-2222-4222-8222-222222222222'

const paper = (over: Record<string, unknown>) => ({
  url: null,
  signing_body_html: '<p>Keep the job to yourself.</p>',
  signing_body_format: 'html',
  canonical_document_url: null,
  signed_at: null,
  sent_at: '2026-11-30T15:00:00Z',
  link_made_at: null,
  signer_last_viewed_at: null,
  note: null,
  dashboard_prompt_after_clock_in: false,
  applied_contract_template_document_id: null,
  applied_version_date: null,
  lineage_version: 1,
  supersedes_person_contract_document_id: null,
  form_template_id: null,
  office_completed_at: null,
  person_name: 'Pat Lee',
  status: 'sent',
  ...over,
})

/** What the tab's own read of the papers asked for. */
const asked = vi.hoisted(() => ({ columns: [] as string[] }))

const TABLE_ROWS: Record<string, unknown[]> = {
  contract_templates: [],
  contract_template_documents: [],
  person_contract_assignments: [],
  person_contract_documents: [
    paper({ id: MADE, document_name: 'Job Secrecy Agreement', link_made_at: '2026-11-30T15:00:00Z', contract_lineage_id: 'l1' }),
    paper({ id: EMAILED, document_name: 'Tool Agreement', contract_lineage_id: 'l2' }),
  ],
}

vi.mock('../../lib/supabase', () => {
  function makeBuilder(table: string, rows: unknown[]): Record<string, unknown> {
    const builder: Record<string, unknown> = {}
    for (const m of ['insert', 'update', 'upsert', 'delete', 'eq', 'neq', 'is', 'in', 'or', 'not', 'order', 'range', 'limit']) {
      builder[m] = () => builder
    }
    builder.select = (columns?: string) => {
      if (table === 'person_contract_documents' && typeof columns === 'string') asked.columns.push(columns)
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
      rpc: () => makeBuilder('', []),
      functions: { invoke: () => Promise.resolve({ data: null, error: null }) },
      storage: { from: () => ({ createSignedUrl: () => Promise.resolve({ data: null, error: null }) }) },
    },
  }
})

const people = [{ id: 'p1', master_user_id: 'm1', kind: 'employee', name: 'Pat Lee', email: 'pat@example.com', phone: null, notes: null }]

beforeEach(() => {
  asked.columns.length = 0
  window.localStorage.clear()
  if (!(globalThis as { CSS?: { escape?: unknown } }).CSS?.escape) {
    ;(globalThis as unknown as { CSS: { escape: (s: string) => string } }).CSS = { escape: (s: string) => s }
  }
})
afterEach(() => {
  cleanup()
  window.history.pushState({}, '', '/')
})

describe('People → Contracts: a paper whose link was made by hand (finding 692)', () => {
  it('reads link made with Send, and a paper that was emailed keeps sent with Resend', async () => {
    window.history.pushState({}, '', `/people?tab=contracts&doc=${MADE}`)
    const { container } = renderWithProviders(<PeopleContractsTab people={people} users={[]} canDeletePeopleContracts={false} />)

    await screen.findByText('Job Secrecy Agreement')
    expect(asked.columns.some((c) => c.split(',').map((x) => x.trim()).includes('link_made_at'))).toBe(true)

    const made = container.querySelector(`[data-contract-doc-row="${MADE}"]`) as HTMLElement
    const chip = within(made).getByText('link made')
    expect(chip.getAttribute('title')).toBe('A signing link was made by hand. Nothing was emailed.')
    expect(within(made).queryByText('sent')).toBeNull()
    expect(within(made).getByRole('button', { name: 'Send' })).toBeTruthy()
    expect(within(made).queryByRole('button', { name: 'Resend' })).toBeNull()

    const emailed = container.querySelector(`[data-contract-doc-row="${EMAILED}"]`) as HTMLElement
    expect(within(emailed).getByText('sent')).toBeTruthy()
    expect(within(emailed).queryByText('link made')).toBeNull()
    expect(within(emailed).getByRole('button', { name: 'Resend' })).toBeTruthy()
  })
})
