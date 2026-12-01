// @vitest-environment jsdom
/**
 * The office's signed record of a paper built from clauses (Messages, cut 4c, v2.5294): it draws the clauses the copy was
 * signed with, frozen on it, with the version line, and folds the paper's body under *The full agreement*. A copy that
 * kept no clauses draws its body as before.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'

const db = vi.hoisted(() => ({ kept: null as unknown }))

// The record's own press to email a copy reads the role (punch list #458, call 15). A reader sees none.
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ role: 'estimator', readOnly: false, user: { id: 'u1' } }) }))
vi.mock('../../lib/supabase', () => {
  const row = {
    id: 'pcd-1',
    document_name: 'Master services agreement',
    person_name: 'gc-company:co-hillside',
    signing_body_html: '<p>The standard terms.</p>',
    signing_body_format: 'html',
    canonical_document_url: null,
    url: null,
    status: 'signed',
    signed_at: '2026-10-12',
    signer_printed_name: 'Greg Paulk',
    signer_consented_at: '2026-10-12T16:00:00Z',
    signer_signature_storage_path: null,
    form_template_id: null,
  }
  const chain = (columns: string) => ({
    eq: () => ({ maybeSingle: () => Promise.resolve(columns === 'clause_versions' ? { data: { clause_versions: db.kept }, error: null } : { data: row, error: null }) }),
  })
  return { supabase: { auth: { getSession: () => Promise.resolve({ data: { session: { access_token: 'jwt' } } }) }, from: () => ({ select: (columns: string) => chain(columns) }), storage: { from: () => ({ createSignedUrl: () => Promise.resolve({ data: null, error: null }) }) } } }
})

import { PersonContractSignedRecordModal } from './PersonContractSignedRecordModal'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { paperSeal } from '../../lib/contracts/jobPaperSettings'

const KEPT = {
  paperId: 'doc-msa',
  revision: 3,
  lang: 'en',
  title: 'Master services agreement',
  between: 'Click Construction and Hillside Excavation',
  clauses: [{ id: 'msa-1', v: 2, n: 1, text: 'Term: one year from signing.' }],
  exhibit: [{ id: 'msa-6', v: 1, n: 2, text: 'Utilities: a locate before any dig.' }],
  exhibitFor: ['Sitework'],
}

beforeEach(() => {
  db.kept = null
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('PersonContractSignedRecordModal · clauses', () => {
  it('draws the clauses the copy was signed with, and its version line', async () => {
    db.kept = KEPT
    renderWithProviders(<PersonContractSignedRecordModal open documentId="pcd-1" onClose={() => {}} />)
    await waitFor(() => expect(screen.getByText('Utilities: a locate before any dig.')).toBeTruthy())
    expect(screen.getByText('Between Click Construction and Hillside Excavation.')).toBeTruthy()
    expect(screen.getByText('Version 3, with the Sitework exhibit.')).toBeTruthy()
    expect(screen.getByText('The full agreement')).toBeTruthy()
  })

  it('draws no settings for a paper built from clauses alone', async () => {
    db.kept = KEPT
    renderWithProviders(<PersonContractSignedRecordModal open documentId="pcd-1" onClose={() => {}} />)
    await waitFor(() => expect(screen.getByText('Utilities: a locate before any dig.')).toBeTruthy())
    expect(document.querySelector('[data-signed-settings]')).toBeNull()
  })

  it('draws the settings a job’s paper was signed with, in the plain words kept on the copy, and that its seal holds (punch list #389)', async () => {
    const paper = { ...KEPT, between: null, exhibit: [], exhibitFor: [], settings: { photos: 'standard' }, fields: {}, jobPaperId: 'row-1', settingsRevision: 2, said: [{ key: 'photos', label: 'Photos and video', choice: 'Standard', says: 'Placeholder line for the standard choice.', out: false }] }
    db.kept = { ...paper, sha256: await paperSeal(paper) }
    renderWithProviders(<PersonContractSignedRecordModal open documentId="pcd-1" onClose={() => {}} />)
    const block = await screen.findByRole('region', { name: 'The job’s settings when this was signed' })
    expect(block.textContent).toContain('Photos and video')
    expect(block.textContent).toContain('Standard')
    expect(block.textContent).toContain('Placeholder line for the standard choice.')
    expect(block.textContent).toContain('Revision 2')
    await waitFor(() => expect(document.querySelector('[data-seal]')?.getAttribute('data-seal')).toBe('holds'))
    expect(screen.getByText('Term: one year from signing.')).toBeTruthy()
  })

  it('says so when a signed copy’s words no longer match its seal', async () => {
    const paper = { ...KEPT, between: null, exhibit: [], exhibitFor: [], settings: { photos: 'standard' }, fields: {}, jobPaperId: 'row-1', settingsRevision: 1, said: [] }
    db.kept = { ...paper, sha256: '0'.repeat(64) }
    renderWithProviders(<PersonContractSignedRecordModal open documentId="pcd-1" onClose={() => {}} />)
    expect((await screen.findByRole('alert')).textContent).toBe('The seal does not match these words. Tell the developer.')
  })

  it('draws the body as before for a copy that kept no clauses', async () => {
    renderWithProviders(<PersonContractSignedRecordModal open documentId="pcd-1" onClose={() => {}} />)
    await waitFor(() => expect(screen.getByText('The standard terms.')).toBeTruthy())
    expect(screen.queryByText('The full agreement')).toBeNull()
    expect(document.querySelector('[data-signed-clauses]')).toBeNull()
  })

  // Punch list #376: a paper of plain words or clauses had no PDF. Its record now opens one through its own door.
  it('a signed paper of plain words carries Open the PDF, which asks the door for this paper and opens the link', async () => {
    const calls: Array<{ url: string; body: unknown }> = []
    vi.stubGlobal('fetch', async (url: string, init: { body: string }) => {
      calls.push({ url, body: JSON.parse(init.body) })
      return { ok: true, json: async () => ({ ok: true, url: 'https://files.example/signed-paper.pdf' }) }
    })
    const tab = { closed: false, opener: {} as unknown, location: { replace: vi.fn() }, close: vi.fn() }
    const opened = vi.spyOn(window, 'open').mockImplementation(() => tab as unknown as Window)
    renderWithProviders(<PersonContractSignedRecordModal open documentId="pcd-1" onClose={() => {}} />)
    await waitFor(() => expect(screen.getByText('The standard terms.')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Open the PDF' }))
    // The tab is opened in the press itself, empty, before the door has answered (finding 624): a browser holds back
    // one opened after. It is cut off from this page, then pointed at the link.
    expect(opened).toHaveBeenCalledTimes(1)
    expect(opened).toHaveBeenCalledWith('', '_blank')
    expect(tab.opener).toBeNull()
    await waitFor(() => expect(tab.location.replace).toHaveBeenCalledWith('https://files.example/signed-paper.pdf'))
    expect(screen.queryByTestId('signed-paper-pdf-held-back')).toBeNull()
    expect(calls).toHaveLength(1)
    expect(calls[0]?.url).toMatch(/\/functions\/v1\/person-paper-pdf$/)
    expect(calls[0]?.body).toEqual({ person_contract_document_id: 'pcd-1' })
  })

  it('says why when the door refuses, and closes the tab it held for the link', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: false, json: async () => ({ error: 'Only the office opens a signed paper’s PDF.' }) }))
    const tab = { closed: false, opener: {} as unknown, location: { replace: vi.fn() }, close: vi.fn() }
    vi.spyOn(window, 'open').mockImplementation(() => tab as unknown as Window)
    db.kept = KEPT
    renderWithProviders(<PersonContractSignedRecordModal open documentId="pcd-1" onClose={() => {}} />)
    await waitFor(() => expect(screen.getByText('Utilities: a locate before any dig.')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Open the PDF' }))
    expect(await screen.findByText('Only the office opens a signed paper’s PDF.')).toBeTruthy()
    expect(tab.location.replace).not.toHaveBeenCalled()
    expect(tab.close).toHaveBeenCalledTimes(1)
  })

  it('when the browser holds the new tab back, the record says so and draws the link as a press of its own (finding 624)', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => ({ ok: true, url: 'https://files.example/signed-paper.pdf' }) }))
    vi.spyOn(window, 'open').mockImplementation(() => null)
    renderWithProviders(<PersonContractSignedRecordModal open documentId="pcd-1" onClose={() => {}} />)
    await waitFor(() => expect(screen.getByText('The standard terms.')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Open the PDF' }))
    const said = await screen.findByTestId('signed-paper-pdf-held-back')
    expect(said.textContent).toBe('Your browser held the new tab back. Open the PDF here')
    const link = screen.getByRole('link', { name: 'Open the PDF here' })
    expect(link.getAttribute('href')).toBe('https://files.example/signed-paper.pdf')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
  })
})
