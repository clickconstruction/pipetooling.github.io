// @vitest-environment jsdom
/**
 * The signed record shows both names of a paper off a signing code (finding 792, punch list #482). The person types a
 * name on the code's page, which the Leader is told at the table, and types a name as the signature. The record drew
 * the signature's alone. The code's window shows both when they differ (finding 743), and the record now does, with
 * the paper's own row as its one source. Two names that are the same draw one, and a paper that did not come off a
 * code draws no typed name, since its signer's name is one the office wrote. Every name is made up.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'

const CODE = '33333333-3333-4333-8333-333333333333'

const db = vi.hoisted(() => ({
  paper: { signing_code_id: null as string | null, signer_name: null as string | null, signer_printed_name: 'Lena M. Park' as string | null },
  asks: [] as Array<{ table: string; columns: string }>,
}))

vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ role: 'master_technician', readOnly: false, user: { id: 'u1' } }) }))
vi.mock('../../lib/supabase', () => {
  const row = () => ({
    id: 'pcd-9',
    document_name: 'Site secrecy agreement',
    person_name: 'party:11111111-1111-4111-8111-111111111111',
    party_name: 'Tallgrass Supply Co.',
    signer_title: null,
    signing_for: null,
    site_address: null,
    site_development_id: null,
    site_prints_address: false,
    signing_body_html: '<p>Keep what we show you secret.</p>',
    signing_body_format: 'html',
    canonical_document_url: null,
    url: null,
    status: 'signed',
    signed_at: '2026-11-30',
    signer_consented_at: '2026-11-30T20:16:00Z',
    signer_signature_storage_path: null,
    form_template_id: null,
    form_values: null,
    form_hints: null,
    form_pdf_storage_path: null,
    ...db.paper,
  })
  // A chain that takes any filter, as the client's own does, and answers at maybeSingle.
  const chain = (table: string, columns: string) => {
    const self = {
      eq: () => self,
      order: () => self,
      limit: () => self,
      maybeSingle: () => {
        db.asks.push({ table, columns })
        if (table !== 'person_contract_documents') return Promise.resolve({ data: null, error: null })
        if (columns === 'witnessed_at, witnessed_by') return Promise.resolve({ data: { witnessed_at: null, witnessed_by: null }, error: null })
        if (columns === 'clause_versions') return Promise.resolve({ data: { clause_versions: null }, error: null })
        return Promise.resolve({ data: row(), error: null })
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
/** The record's head line, as a reader reads it. */
const headLine = () => screen.getByText('Signed as:').closest('p')!.textContent
const typed = () => screen.queryByTestId('signed-record-typed-on-code')

describe('PersonContractSignedRecordModal · the name typed on the signing code’s page', () => {
  beforeEach(() => {
    db.paper = { signing_code_id: null, signer_name: null, signer_printed_name: 'Lena M. Park' }
    db.asks = []
  })

  it('shows both names when the paper came off a code and they differ', async () => {
    db.paper = { signing_code_id: CODE, signer_name: 'Lena Park', signer_printed_name: 'Lena M. Park' }
    open()
    await waitFor(() => expect(typed()?.textContent).toBe('Typed on the signing code’s page: Lena Park'))
    // The signature's name stays first, the typed name is beside it, and the day follows.
    expect(headLine()).toBe('Signed as: Lena M. ParkTyped on the signing code’s page: Lena ParkSigned: Nov 30, 2026 at 2:16 PM')
    // The record reads which code the paper came off with the paper's own row, in one ask.
    const ask = db.asks.find((a) => a.table === 'person_contract_documents' && a.columns.includes('signer_printed_name'))!
    expect(ask.columns.split(', ')).toEqual(expect.arrayContaining(['signing_code_id', 'signer_name', 'signer_printed_name']))
  })

  it('shows one name when the two are the same, whatever the case or the spacing', async () => {
    for (const signer_name of ['Lena M. Park', ' lena  m. PARK ']) {
      db.paper = { signing_code_id: CODE, signer_name, signer_printed_name: 'Lena M. Park' }
      const view = open()
      await screen.findByText('Signed as:')
      expect(typed()).toBeNull()
      expect(headLine()).toBe('Signed as: Lena M. ParkSigned: Nov 30, 2026 at 2:16 PM')
      view.unmount()
    }
  })

  it('shows no typed name for a paper that did not come off a code, though its two names differ', async () => {
    // A paper the office sent: the signer's name on its row is the one the office wrote, not one the signer typed.
    db.paper = { signing_code_id: null, signer_name: 'Lena Park', signer_printed_name: 'Lena M. Park' }
    open()
    await screen.findByText('Signed as:')
    expect(typed()).toBeNull()
    expect(headLine()).toBe('Signed as: Lena M. ParkSigned: Nov 30, 2026 at 2:16 PM')
  })

  it('shows no typed name when a code’s paper kept none', async () => {
    db.paper = { signing_code_id: CODE, signer_name: null, signer_printed_name: 'Lena M. Park' }
    open()
    await screen.findByText('Signed as:')
    expect(typed()).toBeNull()
  })
})
