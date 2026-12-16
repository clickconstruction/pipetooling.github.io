// @vitest-environment jsdom
/**
 * A signed paper whose form was deleted since (finding 982, punch list #452): deleting a form clears the form's id on
 * every paper made from it, and the record then read *No document content was stored* with the signed PDF still on the
 * row. The record now reads the paper's own row. Every name is made up.
 */
import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'

const db = vi.hoisted(() => ({ sent: null as unknown, sentFails: false, layoutAsked: false }))

vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ role: 'estimator', readOnly: false, user: { id: 'u1' } }) }))
vi.mock('../../lib/supabase', () => {
  const row = {
    id: 'pcd-7',
    document_name: 'Vendor secrecy form',
    person_name: 'party:11111111-1111-4111-8111-111111111111',
    party_name: 'Harbor Line Supply',
    signer_name: 'Dana Whitlow',
    signer_title: 'Branch manager',
    signing_for: 'Harbor Line Supply',
    signing_body_html: null,
    signing_body_format: 'html',
    canonical_document_url: null,
    url: null,
    status: 'signed',
    signed_at: '2026-11-30',
    signer_printed_name: 'Dana Whitlow',
    signer_consented_at: '2026-11-30T16:00:00Z',
    signer_signature_storage_path: null,
    form_template_id: null,
    form_values: { legal_name: 'Harbor Line Supply Company, LLC', title: 'Branch manager', address: '410 Quarry Road, Cedar Bend, TX 70012' },
    form_hints: null,
    form_pdf_storage_path: 'pcd-7/form.pdf',
  }
  const box = (key: string, label: string, order: number) => ({ key, type: 'text', page: 1, rect: { x: 10, y: 10, w: 100, h: 14 }, order, label })
  const layout = { schema: { version: 1, pages: [{ width: 612, height: 792 }], boxes: [box('legal_name', 'Legal name of the company', 10), box('title', 'Your title', 20), box('address', 'Mailing address', 30)], groups: [], oneOfs: [] } }
  const answer = (table: string, columns: string) => {
    if (table === 'contract_form_templates') { db.layoutAsked = true; return { data: layout, error: null } }
    if (columns === 'clause_versions') return { data: { clause_versions: null }, error: null }
    if (columns === 'form_sent_values') return db.sentFails ? { data: null, error: { message: 'column does not exist' } } : { data: { form_sent_values: db.sent }, error: null }
    return { data: row, error: null }
  }
  return {
    supabase: {
      from: (table: string) => ({ select: (columns: string) => ({ eq: () => ({ maybeSingle: () => Promise.resolve(answer(table, columns)) }) }) }),
      storage: { from: () => ({ createSignedUrl: () => Promise.resolve({ data: null, error: { message: 'none' } }) }) },
    },
  }
})

import { PersonContractSignedRecordModal } from './PersonContractSignedRecordModal'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { SIGNED_RECORD_FORM_DELETED } from '../../lib/contracts/signedRecordWords'

describe('PersonContractSignedRecordModal · a paper whose form was deleted', () => {
  it('keeps the signed PDF press and says why the answers are not listed', async () => {
    renderWithProviders(<PersonContractSignedRecordModal open onClose={() => {}} documentId="pcd-7" />)
    expect(await screen.findByText(SIGNED_RECORD_FORM_DELETED)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Open signed PDF' })).toBeTruthy()
    expect(screen.queryByText('No document content was stored for this contract.')).toBeNull()
    // No answer is listed without the layout: the layout is what says which answers print in the PDF alone.
    expect(screen.queryByText('Harbor Line Supply Company, LLC')).toBeNull()
    expect(db.layoutAsked).toBe(false)
  })
})
