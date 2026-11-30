// @vitest-environment jsdom
/**
 * **Change the words for this send only** on People → Contracts' quick send (the contract editor's change 6; the
 * person's go of 2026-11-30). Send a paper on Documents → Agreements had the press since v2.8986 and the quick send
 * here had none. This holds the wiring: a pick for a paper of words draws the press, the words kept go onto the row
 * the send writes, the library's paper is never written, and a copy that is already out has no press. The rules are
 * `wordsForThisSend.ts`. Every name is made up and every word is a placeholder.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import PeopleContractsTab from './PeopleContractsTab'
import { renderWithProviders } from '../../test/renderSmokeMocks'

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})

const io = vi.hoisted(() => ({ order: [] as string[], rows: {} as Record<string, unknown[]> }))
vi.mock('../../lib/documents/paperPartyIo', () => ({ readContactForAddress: async () => null }))
vi.mock('../../lib/contracts/personPaperSendIo', async (original) => ({
  ...(await original<typeof import('../../lib/contracts/personPaperSendIo')>()),
  sendPersonPaperForSignature: async (input: { documentId: string }) => {
    io.order.push(`send ${input.documentId}`)
    return { acceptUrl: 'https://x/contract/accept?t=1', emailed: true, emailNote: null }
  },
  materializeQuickSendRow: async (pending: { personName: string; plan: { kind: string; docId?: string; source: { signingBodyHtml: string | null; appliedTemplateDocumentId?: string } } }) => {
    io.order.push(`write ${pending.plan.kind} ${pending.plan.docId ?? 'new'} for ${pending.personName}: ${pending.plan.source.signingBodyHtml} (${pending.plan.source.appliedTemplateDocumentId ?? ''})`)
    return pending.plan.docId ?? 'new-row'
  },
  readPortalSlugIfLive: async () => null,
  readKeptSigner: async () => ({ name: '', title: '', email: '' }),
}))

const NDA = 'ZZ Test vendor NDA'
const LIBRARY_WORDS = 'The library’s placeholder words.'
const book = { id: 'b0000000-0000-4000-8000-000000000001', template_id: 't0000000-0000-4000-8000-000000000001', document_name: NDA, sequence_order: 1, book_body_html: LIBRARY_WORDS, book_body_format: 'plain', tags: [], canonical_document_url: null, updated_at: '2026-11-20T15:00:00Z', book_version_date: null, audience: 'staff', form_template_id: null, settings_def: null }
const copy = (over: Record<string, unknown>) => ({
  url: null,
  signing_body_html: LIBRARY_WORDS,
  signing_body_format: 'plain',
  canonical_document_url: null,
  signed_at: null,
  sent_at: null,
  signer_last_viewed_at: null,
  note: null,
  dashboard_prompt_after_clock_in: false,
  applied_contract_template_document_id: book.id,
  applied_text_version_id: null,
  applied_version_date: null,
  lineage_version: 1,
  supersedes_person_contract_document_id: null,
  form_template_id: null,
  office_completed_at: null,
  ...over,
})

vi.mock('../../lib/supabase', () => {
  function makeBuilder(rows: unknown[], single: boolean): Record<string, unknown> {
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'insert', 'update', 'upsert', 'delete', 'eq', 'neq', 'is', 'in', 'or', 'not', 'order', 'range', 'limit']) {
      builder[m] = () => builder
    }
    builder.maybeSingle = () => makeBuilder(rows.slice(0, 1), true)
    builder.single = builder.maybeSingle
    builder.then = (onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
      Promise.resolve({ data: single ? (rows[0] ?? null) : rows, error: null, count: rows.length }).then(onFulfilled, onRejected)
    return builder
  }
  return {
    supabase: {
      from: (table: string) => makeBuilder(io.rows[table] ?? [], false),
      rpc: () => makeBuilder([], false),
      functions: { invoke: () => Promise.resolve({ data: null, error: null }) },
      storage: { from: () => ({ createSignedUrl: () => Promise.resolve({ data: null, error: null }) }) },
    },
  }
})

const people = [
  { id: 'p1', master_user_id: 'm1', kind: 'employee', name: 'Pat Lee', email: 'pat@example.com', phone: null, notes: null },
  { id: 'p2', master_user_id: 'm1', kind: 'employee', name: 'Sam Ortiz', email: 'sam@example.com', phone: null, notes: null },
]

async function pick(personName: string) {
  window.history.pushState({}, '', '/people?tab=contracts')
  renderWithProviders(<PeopleContractsTab people={people} users={[]} canDeletePeopleContracts />)
  fireEvent.click(await screen.findByRole('button', { name: `Send to… ${NDA}` }))
  const picker = await screen.findByRole('dialog', { name: `Send ${NDA} to a person` })
  fireEvent.click(within(picker).getByRole('button', { name: new RegExp(personName) }))
  return screen.findByRole('dialog', { name: /Send for signature|Send again/ })
}

const realMatchMedia = window.matchMedia
beforeEach(() => {
  window.localStorage.clear()
  // A desk's width: the Agreements panel, which holds Send to…, draws beside the roster from 1100 px.
  window.matchMedia = ((query: string) => ({ matches: query.includes('min-width: 1100px'), media: query, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia
  io.order = []
  io.rows = {
    contract_templates: [{ id: book.template_id, name: 'ZZ Test papers', sequence_order: 1, created_at: '2026-11-01T15:00:00Z' }],
    contract_template_documents: [book],
    // Pat is assigned the packet and holds no copy yet, so the panel lists the paper and a pick writes a new row.
    person_contract_assignments: [{ id: 'a0000000-0000-4000-8000-000000000001', person_name: 'Pat Lee', template_id: book.template_id }],
    person_contract_documents: [],
  }
  if (!(globalThis as { CSS?: { escape?: unknown } }).CSS?.escape) {
    ;(globalThis as unknown as { CSS: { escape: (s: string) => string } }).CSS = { escape: (s: string) => s }
  }
})
afterEach(() => {
  cleanup()
  window.matchMedia = realMatchMedia
  window.history.pushState({}, '', '/')
})

describe('People → Contracts: change the words for this send only, on the quick send', () => {
  it('a pick for a paper of words has the press, and the words kept go onto the row the send writes', async () => {
    const win = await pick('Pat Lee')
    fireEvent.click(within(win).getByRole('button', { name: 'Change the words for this send only' }))
    const box = within(win).getByRole('textbox', { name: 'The words for this send' })
    expect((box as HTMLTextAreaElement).value).toBe(LIBRARY_WORDS)
    fireEvent.change(box, { target: { value: 'Changed for Pat Lee alone.' } })
    fireEvent.click(within(win).getByRole('button', { name: 'Keep these words' }))
    expect(within(win).getByText('This copy goes with words changed for this send.')).toBeTruthy()
    // Read the paper shows the changed words before anything is written.
    fireEvent.click(within(win).getByRole('button', { name: 'Read the paper' }))
    expect(within(win).getByTestId('contract-send-paper-words').textContent).toContain('Changed for Pat Lee alone.')
    expect(io.order).toEqual([])
    fireEvent.click(within(win).getByRole('button', { name: 'Send email' }))
    await waitFor(() => expect(io.order).toEqual([`write insert new for Pat Lee: Changed for Pat Lee alone. (${book.id})`, 'send new-row']))
  })

  it('with nothing changed the send goes with the library’s words, as before', async () => {
    const win = await pick('Pat Lee')
    expect(within(win).getByRole('button', { name: 'Change the words for this send only' })).toBeTruthy()
    fireEvent.click(within(win).getByRole('button', { name: 'Send email' }))
    await waitFor(() => expect(io.order).toEqual([`write insert new for Pat Lee: ${LIBRARY_WORDS} (${book.id})`, 'send new-row']))
  })

  it('Put the library’s words back undoes the change before the send', async () => {
    const win = await pick('Pat Lee')
    fireEvent.click(within(win).getByRole('button', { name: 'Change the words for this send only' }))
    fireEvent.change(within(win).getByRole('textbox', { name: 'The words for this send' }), { target: { value: 'Changed for Pat Lee alone.' } })
    fireEvent.click(within(win).getByRole('button', { name: 'Keep these words' }))
    fireEvent.click(within(win).getByRole('button', { name: 'Put the library’s words back' }))
    fireEvent.click(within(win).getByRole('button', { name: 'Send email' }))
    await waitFor(() => expect(io.order).toEqual([`write insert new for Pat Lee: ${LIBRARY_WORDS} (${book.id})`, 'send new-row']))
  })

  it('an unsent copy the person holds is filled with the words kept, and no second row is made', async () => {
    io.rows.person_contract_documents = [copy({ id: 'c0000000-0000-4000-8000-000000000001', person_name: 'Sam Ortiz', document_name: NDA, status: 'unsent', contract_lineage_id: 'l1' })]
    const win = await pick('Sam Ortiz')
    fireEvent.click(within(win).getByRole('button', { name: 'Change the words for this send only' }))
    fireEvent.change(within(win).getByRole('textbox', { name: 'The words for this send' }), { target: { value: 'Changed for Sam Ortiz alone.' } })
    fireEvent.click(within(win).getByRole('button', { name: 'Keep these words' }))
    fireEvent.click(within(win).getByRole('button', { name: 'Send email' }))
    await waitFor(() => expect(io.order).toEqual([`write fill c0000000-0000-4000-8000-000000000001 for Sam Ortiz: Changed for Sam Ortiz alone. (${book.id})`, 'send c0000000-0000-4000-8000-000000000001']))
  })

  it('a copy that is already out has no press: its words are not rewritten here', async () => {
    io.rows.person_contract_documents = [copy({ id: 'c0000000-0000-4000-8000-000000000002', person_name: 'Sam Ortiz', document_name: NDA, status: 'sent', sent_at: '2026-11-21T15:00:00Z', contract_lineage_id: 'l2' })]
    const win = await pick('Sam Ortiz')
    expect(within(win).queryByRole('button', { name: 'Change the words for this send only' })).toBeNull()
    expect(within(win).getByRole('button', { name: 'Read the paper' })).toBeTruthy()
  })
})
