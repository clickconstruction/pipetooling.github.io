// @vitest-environment jsdom
/**
 * The signed record's answers, beside what was sent (punch list #452): an answer says *they changed it*, *as we sent
 * it* or *they typed it* when the paper kept what it opened with, and says nothing when it kept none or the read of it
 * fails. Every name is made up.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'

const db = vi.hoisted(() => ({ sent: null as unknown, sentFails: false }))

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
    form_template_id: 'tpl-1',
    form_values: { legal_name: 'Harbor Line Supply Company, LLC', title: 'Branch manager', address: '410 Quarry Road, Cedar Bend, TX 70012' },
    form_hints: null,
    form_pdf_storage_path: 'pcd-7/form.pdf',
  }
  const box = (key: string, label: string, order: number) => ({ key, type: 'text', page: 1, rect: { x: 10, y: 10, w: 100, h: 14 }, order, label })
  const layout = { schema: { version: 1, pages: [{ width: 612, height: 792 }], boxes: [box('legal_name', 'Legal name of the company', 10), box('title', 'Your title', 20), box('address', 'Mailing address', 30)], groups: [], oneOfs: [] } }
  const answer = (table: string, columns: string) => {
    if (table === 'contract_form_templates') return { data: layout, error: null }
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

function mark(key: string): string | null {
  return document.querySelector(`[data-sent-mark="${key}"]`)?.textContent ?? null
}

describe('PersonContractSignedRecordModal · answers beside what was sent', () => {
  beforeEach(() => {
    db.sent = null
    db.sentFails = false
  })

  it('marks each answer against what the paper opened with', async () => {
    db.sent = { legal_name: 'Harbor Line Supply', title: 'Branch manager' }
    renderWithProviders(<PersonContractSignedRecordModal open onClose={() => {}} documentId="pcd-7" />)
    await screen.findByText('Harbor Line Supply Company, LLC')
    await waitFor(() => expect(mark('legal_name')).toBe('they changed it'))
    expect(mark('title')).toBe('as we sent it')
    expect(mark('address')).toBe('they typed it')
  })

  it('draws the answers with no marks when the paper kept nothing, or the read of it fails', async () => {
    const first = renderWithProviders(<PersonContractSignedRecordModal open onClose={() => {}} documentId="pcd-7" />)
    await screen.findByText('Harbor Line Supply Company, LLC')
    expect(document.querySelector('[data-sent-mark]')).toBeNull()
    first.unmount()
    db.sentFails = true
    renderWithProviders(<PersonContractSignedRecordModal open onClose={() => {}} documentId="pcd-7" />)
    await screen.findByText('Harbor Line Supply Company, LLC')
    expect(document.querySelector('[data-sent-mark]')).toBeNull()
  })
})
