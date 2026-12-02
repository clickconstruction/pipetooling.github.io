// @vitest-environment jsdom
/**
 * The signed record says who saw the paper signed (finding 748, punch list #458). Whoever shows a signing code
 * presses **I saw them sign**, and the paper keeps who and when. The code's window showed it as *Signed, seen* and
 * shut, and no screen said it afterwards. The record reads the paper's own row for the mark and the people list for
 * the name, beside its other reads. A paper nobody marked says nothing, a name that does not read leaves the time
 * alone, and a read that fails leaves the record as it was. Every name is made up.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'

const db = vi.hoisted(() => ({
  seen: { witnessed_at: null as string | null, witnessed_by: null as string | null },
  seenFails: false,
  who: null as { name: string | null } | null,
  whoFails: false,
  asks: [] as Array<{ table: string; columns: string; filters: Record<string, unknown> }>,
}))

vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ role: 'master_technician', readOnly: false, user: { id: 'u1' } }) }))
vi.mock('../../lib/supabase', () => {
  const row = {
    id: 'pcd-9',
    document_name: 'Site secrecy agreement',
    person_name: 'party:11111111-1111-4111-8111-111111111111',
    party_name: 'Tallgrass Supply Co.',
    signer_name: 'Lena Park',
    signer_title: null,
    signing_for: 'Tallgrass Supply Co.',
    site_address: null,
    site_development_id: null,
    site_prints_address: false,
    signing_body_html: '<p>Keep what we show you secret.</p>',
    signing_body_format: 'html',
    canonical_document_url: null,
    url: null,
    status: 'signed',
    signed_at: '2026-11-30',
    signer_printed_name: 'Lena Park',
    signer_consented_at: '2026-11-30T20:16:00Z',
    signer_signature_storage_path: null,
    form_template_id: null,
    form_values: null,
    form_hints: null,
    form_pdf_storage_path: null,
  }
  const refused = { data: null, error: { message: 'permission denied' } }
  // A chain that takes any filter, as the client's own does, and answers at maybeSingle.
  const chain = (table: string, columns: string) => {
    const ask = { table, columns, filters: {} as Record<string, unknown> }
    const self = {
      eq: (column: string, value: unknown) => {
        ask.filters[column] = value
        return self
      },
      order: () => self,
      limit: () => self,
      maybeSingle: () => {
        db.asks.push(ask)
        if (table === 'esign_consents') return Promise.resolve({ data: null, error: null })
        if (table === 'users') return Promise.resolve(db.whoFails ? refused : { data: db.who, error: null })
        if (columns === 'witnessed_at, witnessed_by') return Promise.resolve(db.seenFails ? refused : { data: db.seen, error: null })
        if (columns === 'clause_versions') return Promise.resolve({ data: { clause_versions: null }, error: null })
        return Promise.resolve({ data: row, error: null })
      },
    }
    return self
  }
  return {
    supabase: {
      from: (table: string) => ({ select: (columns: string) => chain(table, columns) }),
      storage: { from: () => ({ createSignedUrl: () => Promise.resolve({ data: null, error: { message: 'none' } }) }) },
    },
  }
})

import { PersonContractSignedRecordModal } from './PersonContractSignedRecordModal'
import { renderWithProviders } from '../../test/renderSmokeMocks'

const open = () => renderWithProviders(<PersonContractSignedRecordModal open onClose={() => {}} documentId="pcd-9" />)
const seenAsk = () => db.asks.find((a) => a.columns === 'witnessed_at, witnessed_by')
const whoAsk = () => db.asks.find((a) => a.table === 'users')
const LEADER = '22222222-2222-4222-8222-222222222222'

describe('PersonContractSignedRecordModal · who saw it signed', () => {
  beforeEach(() => {
    db.seen = { witnessed_at: null, witnessed_by: null }
    db.seenFails = false
    db.who = null
    db.whoFails = false
    db.asks = []
  })

  it('names who saw it signed and when, from the paper’s own row and the people list', async () => {
    db.seen = { witnessed_at: '2026-11-30T20:18:00Z', witnessed_by: LEADER }
    db.who = { name: 'Dana Ruiz' }
    open()
    await waitFor(() => expect(screen.getByTestId('signed-record-witness').textContent).toBe('Dana Ruiz saw it signed, Nov 30, 2026 at 2:18 PM.'))
    expect(seenAsk()).toMatchObject({ table: 'person_contract_documents', filters: { id: 'pcd-9' } })
    expect(whoAsk()).toMatchObject({ columns: 'name', filters: { id: LEADER } })
    // The line stands with who signed, in the record's head.
    expect(screen.getByText('Signed as:')).toBeTruthy()
  })

  it('says when alone, when the name cannot be read or the person is gone', async () => {
    for (const setup of [() => (db.whoFails = true), () => (db.who = null), () => (db.seen = { ...db.seen, witnessed_by: null })]) {
      db.seen = { witnessed_at: '2026-11-30T20:18:00Z', witnessed_by: LEADER }
      db.who = { name: 'Dana Ruiz' }
      db.whoFails = false
      db.asks = []
      setup()
      const view = open()
      await waitFor(() => expect(screen.getByTestId('signed-record-witness').textContent).toBe('Seen signed, Nov 30, 2026 at 2:18 PM.'))
      view.unmount()
    }
  })

  it('says nothing for a paper nobody marked, and asks for no name', async () => {
    open()
    await screen.findByText('Signed as:')
    await waitFor(() => expect(seenAsk()).toBeTruthy())
    expect(screen.queryByTestId('signed-record-witness')).toBeNull()
    expect(whoAsk()).toBeUndefined()
  })

  it('draws the record as it was when the mark cannot be read', async () => {
    db.seen = { witnessed_at: '2026-11-30T20:18:00Z', witnessed_by: LEADER }
    db.seenFails = true
    open()
    await screen.findByText('Signed as:')
    await waitFor(() => expect(seenAsk()).toBeTruthy())
    expect(screen.queryByTestId('signed-record-witness')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
