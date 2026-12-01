// @vitest-environment jsdom
/**
 * The signed record says when a paper was signed in person (finding 725, punch list #458). A paper handed over on our
 * own device is kept as `in_person` on its consent row and nowhere on the paper's own row, so the record reads that
 * row and says so in one line. A paper signed on the signer's own device says nothing of it, and a read that fails
 * leaves the record as it was. Every name is made up.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'

const db = vi.hoisted(() => ({ consent: null as { method: string | null } | null, consentFails: false, asks: [] as Array<{ table: string; filters: Record<string, unknown>; order: string | null }> }))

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
  // A chain that takes any filter, as the client's own does, and answers at maybeSingle.
  const chain = (table: string, columns: string) => {
    const ask = { table, filters: {} as Record<string, unknown>, order: null as string | null }
    const self = {
      eq: (column: string, value: unknown) => {
        ask.filters[column] = value
        return self
      },
      order: (column: string) => {
        ask.order = column
        return self
      },
      limit: () => self,
      maybeSingle: () => {
        db.asks.push(ask)
        if (table === 'esign_consents') return Promise.resolve(db.consentFails ? { data: null, error: { message: 'permission denied' } } : { data: db.consent, error: null })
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

const LINE = 'Signed in person, on our own device.'
const open = () => renderWithProviders(<PersonContractSignedRecordModal open onClose={() => {}} documentId="pcd-9" />)
const consentAsk = () => db.asks.find((a) => a.table === 'esign_consents')

describe('PersonContractSignedRecordModal · signed in person', () => {
  beforeEach(() => {
    db.consent = null
    db.consentFails = false
    db.asks = []
  })

  it('says so on a paper handed over on our own device, from that paper’s newest consent row', async () => {
    db.consent = { method: 'in_person' }
    open()
    expect((await screen.findByTestId('signed-record-in-person')).textContent).toBe(LINE)
    expect(consentAsk()).toEqual({ table: 'esign_consents', filters: { record_type: 'person_contract_document', record_id: 'pcd-9' }, order: 'consented_at' })
    // The line stands with who signed and when, in the record's head.
    expect(screen.getByText('Signed as:')).toBeTruthy()
  })

  it('says nothing of it for a paper signed on the signer’s own device, typed or drawn, or one with no consent row', async () => {
    for (const consent of [{ method: 'type' }, { method: 'draw' }, { method: null }, null]) {
      db.consent = consent
      db.asks = []
      const view = open()
      await screen.findByText('Signed as:')
      await waitFor(() => expect(consentAsk()).toBeTruthy())
      expect(screen.queryByTestId('signed-record-in-person'), JSON.stringify(consent)).toBeNull()
      view.unmount()
    }
  })

  it('draws the record as it was when the consent row cannot be read', async () => {
    db.consent = { method: 'in_person' }
    db.consentFails = true
    open()
    await screen.findByText('Signed as:')
    await waitFor(() => expect(consentAsk()).toBeTruthy())
    expect(screen.queryByTestId('signed-record-in-person')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
