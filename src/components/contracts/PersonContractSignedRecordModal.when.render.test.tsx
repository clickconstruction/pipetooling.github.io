// @vitest-environment jsdom
/**
 * The signed record says when a paper was signed in the app's own day words (finding 788, punch list #482). *Signed:*
 * was the device's own format, a date with slashes and the seconds. *Recorded:* read the paper's calendar day as a
 * moment, so it showed the evening of the day before with a time nobody recorded. Now *Signed:* is the day in words
 * and the time to the minute, and *Recorded:* is the day alone. Every name is made up.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'

const db = vi.hoisted(() => ({ consentedAt: null as string | null, signedAt: null as string | null }))

vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ role: 'master_technician', readOnly: false, user: { id: 'u1' } }) }))
vi.mock('../../lib/supabase', () => {
  const row = () => ({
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
    signed_at: db.signedAt,
    signer_printed_name: 'Lena Park',
    signer_consented_at: db.consentedAt,
    signer_signature_storage_path: null,
    form_template_id: null,
    form_values: null,
    form_hints: null,
    form_pdf_storage_path: null,
  })
  // A chain that takes any filter, as the client's own does, and answers at maybeSingle.
  const chain = (table: string, columns: string) => {
    const self = {
      eq: () => self,
      order: () => self,
      limit: () => self,
      maybeSingle: () => {
        if (table === 'esign_consents') return Promise.resolve({ data: null, error: null })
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

describe('PersonContractSignedRecordModal · when it was signed', () => {
  beforeEach(() => {
    db.consentedAt = null
    db.signedAt = null
  })

  it('writes Signed as the day in words and the time to the minute, with no slashes and no seconds', async () => {
    db.consentedAt = '2026-11-30T20:16:42Z'
    db.signedAt = '2026-11-30'
    open()
    const line = await screen.findByTestId('signed-record-signed-when')
    expect(line.textContent).toBe('Signed: Nov 30, 2026 at 2:16 PM')
    expect(line.textContent).not.toContain('/')
    expect(line.textContent).not.toContain(':42')
    // One of the two is drawn, never both.
    expect(screen.queryByTestId('signed-record-recorded-day')).toBeNull()
  })

  it('writes Recorded as the paper’s own day, with no time and never the day before', async () => {
    db.signedAt = '2026-11-30'
    open()
    const line = await screen.findByTestId('signed-record-recorded-day')
    expect(line.textContent).toBe('Recorded: Nov 30, 2026')
    expect(screen.queryByTestId('signed-record-signed-when')).toBeNull()
  })

  it('draws neither for a signed paper that keeps no time, and still says who signed', async () => {
    open()
    expect(await screen.findByText('Signed as:')).toBeTruthy()
    expect(screen.queryByTestId('signed-record-signed-when')).toBeNull()
    expect(screen.queryByTestId('signed-record-recorded-day')).toBeNull()
  })
})
