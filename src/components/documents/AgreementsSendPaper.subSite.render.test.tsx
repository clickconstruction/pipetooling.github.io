// @vitest-environment jsdom
/**
 * Send a paper to a roster sub, with the site named (punch list #439). A sub is an outside company whose paper is filed
 * under the sub's own name, so the plain send window now offers **Name a site…** for a sub, and never for a teammate.
 * The site is written with the row at Send. Every name is made up, and nothing is sent.
 */
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { AgreementsSendPaper } from './AgreementsSendPaper'

const QUARRY = '118 Old Quarry Trl, Sampleton, TX'
const BARN = '118 Old Quarry Trl Barn, Sampleton, TX'
const KEY_QUARRY = '118 old quarry trail sampleton tx'
const CONTACT = '3f2b7c1e-0a4d-4e8b-9c6f-1d2e3a4b5c6d'

const io = vi.hoisted(() => ({
  personDocuments: [] as unknown[],
  found: null as string | null,
  /** What the send wrote, in order. */
  wrote: [] as string[],
  addressRows: [] as unknown[],
  failAddresses: null as unknown,
  answers: [] as unknown[],
  failAnswers: false,
  /** What the signer's page answers when asked whether it can show an address: yes, no, or no answer at all. */
  showsSite: true as boolean | 'fail',
}))
vi.mock('../../lib/contracts/sitePrintReadyIo', () => ({
  readSignerPageShowsSite: async () => {
    if (io.showsSite === 'fail') throw new Error('Failed to fetch')
    return io.showsSite
  },
}))
vi.mock('../../hooks/useAuth', () => {
  const auth = () => ({ role: 'assistant', user: { id: 'u1' } })
  return { useAuth: auth, useOptionalAuth: auth }
})
vi.mock('../../lib/documents/agreementsSendIo', () => ({
  readAgreementsSendBook: async () => ({
    book: [{ id: 'b1', document_name: 'Vendor NDA', book_body_html: '<p>Words</p>', book_body_format: 'html', canonical_document_url: null, form_template_id: null, book_version_date: null, updated_at: '2026-10-01T00:00:00Z', audience: 'sub', flow_kind: null }],
    personDocuments: io.personDocuments,
    rosterNames: ['Lee Tran', 'Our Helper'],
    roster: [
      { name: 'Lee Tran', sub: true, company: 'Sample Tile Crew' },
      { name: 'Our Helper', sub: false },
    ],
  }),
}))
vi.mock('../../lib/documents/paperPartyIo', () => ({
  readPartyPastSigners: async () => [],
  readPartyShortLists: async () => ({
    customerPeople: [],
    supplyHouses: [{ id: 'h1', name: 'Tallgrass Supply Co.' }],
    reps: [{ id: 'r1', name: 'Lena Park', label: 'Branch manager', email: 'lena@tallgrass.example', houseId: 'h1', houseName: 'Tallgrass Supply Co.' }],
  }),
  searchPartyCustomers: async () => [],
  findPartyContacts: async () => (io.found ? [io.found] : []),
  readCopiesOut: async (ids: string[]) => ids.map((docId) => ({ docId, signerName: 'Lena Park', signerTitle: 'Branch manager', signerEmail: 'lena@tallgrass.example', sentAt: '2026-11-01T18:00:00Z' })),
  readPartyContact: async () => CONTACT,
  makeContactForAddress: async () => CONTACT,
  keepSignerWithBusiness: async () => ({ table: 'supply_house_contacts', id: 'r-new' }),
}))
vi.mock('../../lib/contracts/personPaperSendIo', () => ({
  readPersonSendFactsByName: async (personName: string, documentName: string) => ({ target: { personName, documentName }, initialEmail: '', personId: null, sender: null }),
  readSenderFacts: async () => ({ name: 'Grace Hale', email: 'grace@example.com' }),
  materializeQuickSendRow: async (pending: { plan: { kind: string }; site?: Record<string, unknown> }) => {
    io.wrote.push(`wrote ${pending.plan.kind} ${pending.site ? JSON.stringify(pending.site) : 'no site'}`)
    return 'new-row'
  },
  writePaperPrintsAddress: async (documentId: string, printsAddress: boolean) => {
    io.wrote.push(`print ${documentId} ${printsAddress ? 'on' : 'off'}`)
  },
}))
vi.mock('../../hooks/useAddressesOnFile', () => ({
  readAddresses: async () => {
    if (io.failAddresses) throw io.failAddresses
    return { rows: io.addressRows, developments: new Map([['d1', 'Old Quarry Ranch']]) }
  },
}))
vi.mock('../../hooks/useAddressLookAlikes', () => ({
  readAnswers: async () => {
    if (io.failAnswers) throw new Error('refused')
    return io.answers
  },
}))
// The Send window is its own file's to test: here it draws the site's line it was handed, and its button sends.
vi.mock('../contracts/ContractSendWindow', () => ({
  ContractSendWindow: (p: {
    again?: boolean
    docId: string | null
    siteSlot?: ReactNode
    rowSite?: Record<string, unknown>
    preparePartyPaper?: (input: { signerName: string; signerEmail: string; typedCompany: string; keep: boolean }) => Promise<string>
    onRowWritten?: (docId: string) => void
  }) => (
    <div data-testid="send-window">
      {`${p.again ? 'again' : 'first'}|${p.docId}`}
      <span data-testid="row-site">{p.rowSite ? JSON.stringify(p.rowSite) : 'no site'}</span>
      {p.siteSlot}
      {p.preparePartyPaper ? (
        <button
          type="button"
          onClick={() =>
            void p.preparePartyPaper!({ signerName: 'Lena Park', signerEmail: 'lena@tallgrass.example', typedCompany: '', keep: false }).then((docId) => {
              // As the real window does: the row is pinned once it is written, and the email goes after. Here it never goes.
              p.onRowWritten?.(docId)
              io.wrote.push(`sends ${docId}`)
            })
          }
        >
          fake party send
        </button>
      ) : null}
    </div>
  ),
}))

const paper = (over: Record<string, unknown>) => ({ id: 'd1', person_name: `party:${CONTACT}`, document_name: 'Vendor NDA', status: 'sent', lineage_version: 1, sent_at: '2026-11-01T00:00:00Z', signer_last_viewed_at: null, signed_at: null, url: null, signing_body_html: '<p>Words</p>', signing_body_format: 'html', canonical_document_url: null, ...over })

beforeEach(() => {
  io.personDocuments = []
  io.found = null
  io.wrote = []
  io.failAddresses = null
  io.answers = []
  io.failAnswers = false
  io.showsSite = true
  io.addressRows = [
    { kind: 'job', id: 'j1', address: QUARRY, developmentId: 'd1', label: 'J1340' },
    { kind: 'job', id: 'j2', address: QUARRY, developmentId: 'd1', label: 'J1352' },
    { kind: 'bid', id: 'b9', address: BARN, developmentId: null, label: 'B214' },
  ]
})
afterEach(() => cleanup())

/** Send a paper, the paper, then a person of the roster: the plain send window is open. */
async function openOn(chip: 'Subs' | 'Team', pick: RegExp) {
  renderWithProviders(<AgreementsSendPaper onSent={() => {}} onOpenLibrary={() => {}} startOn={{ documentName: 'Vendor NDA' }} />)
  await screen.findByRole('dialog', { name: 'Send Vendor NDA: who is it with?' })
  fireEvent.click(screen.getByRole('button', { name: chip }))
  fireEvent.click(await screen.findByRole('button', { name: pick }))
  return screen.findByTestId('send-window')
}
const siteLine = () => screen.getByTestId('contract-send-site')
async function pickSite(typed: string, row: RegExp) {
  fireEvent.click(screen.getByRole('button', { name: /^(Name a site…|Change the site…)$/ }))
  await screen.findByRole('dialog', { name: 'Which site is it for?' })
  fireEvent.change(screen.getByLabelText('Find an address on file'), { target: { value: typed } })
  fireEvent.click(await screen.findByRole('button', { name: row }))
}


const subPaper = (over: Record<string, unknown>) => ({ ...paper({}), id: 'sub-1', person_name: 'Lee Tran', ...over })

describe('Send a paper · a roster sub’s paper names a site', () => {
  it('a sub’s send window offers Name a site, and the site is written with the row and not before', async () => {
    const win = await openOn('Subs', /^Lee Tran/)
    expect(win.textContent).toContain('first|null')
    expect(screen.getByTestId('row-site').textContent).toBe('no site')
    await pickSite('118 old', /^118 Old Quarry Trl, Sampleton, TX/)
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Which site is it for?' })).toBeNull())
    expect(siteLine().textContent).toContain(`For the site at ${QUARRY}.`)
    expect(screen.getByTestId('row-site').textContent).toBe(JSON.stringify({ site_development_id: null, site_address_key: KEY_QUARRY, site_address: QUARRY, site_prints_address: false }))
    expect(io.wrote).toEqual([])
  })

  it('a teammate’s send window names no site', async () => {
    await openOn('Team', /^Our Helper/)
    expect(screen.queryByTestId('contract-send-site')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Name a site…' })).toBeNull()
    expect(screen.getByTestId('row-site').textContent).toBe('no site')
  })

  it('a copy the sub has out for no site is not taken for the site’s paper', async () => {
    io.personDocuments = [subPaper({ status: 'sent', site_address_key: null, site_development_id: null })]
    const win = await openOn('Subs', /^Lee Tran/)
    // With no site named the copy that is out goes again.
    expect(win.textContent).toContain('again|sub-1')
    cleanup()
    // Named for the site, it is a new paper: the copy for no site is left as it is.
    io.personDocuments = [subPaper({ status: 'unsent', sent_at: null, site_address_key: null, site_development_id: null, signing_body_html: null })]
    await openOn('Subs', /^Lee Tran/)
    await pickSite('118 old', /^118 Old Quarry Trl, Sampleton, TX/)
    await waitFor(() => expect(screen.getByTestId('send-window').textContent).toContain('first|null'))
  })

  it('a copy that is out for the picked site goes again, and its site stands as sent', async () => {
    io.personDocuments = [subPaper({ id: 'sub-site', status: 'sent', site_address_key: KEY_QUARRY, site_address: QUARRY })]
    await openOn('Subs', /^Lee Tran/)
    await pickSite('118 old', /^118 Old Quarry Trl, Sampleton, TX/)
    await waitFor(() => expect(screen.getByTestId('send-window').textContent).toContain('again|sub-site'))
    // The copy keeps the site it went for: nothing new is written for it.
    expect(screen.getByTestId('row-site').textContent).toBe('no site')
    expect(siteLine().textContent).toContain(`For the site at ${QUARRY}.`)
  })

  it('the sub’s signature for the site stops the send with the reason', async () => {
    io.personDocuments = [subPaper({ id: 'sub-signed', status: 'signed', signed_at: '2026-11-21', site_address_key: KEY_QUARRY, site_address: QUARRY })]
    await openOn('Subs', /^Lee Tran/)
    await pickSite('118 old', /^118 Old Quarry Trl, Sampleton, TX/)
    // The day is the one the row keeps (finding 548), and the reason stands in the site's window (finding 549).
    expect((await screen.findByTestId('paper-site-hold')).textContent).toBe('Lee Tran signed Vendor NDA for this site on Nov 21. One signature covers a site.')
    expect(screen.getByTestId('row-site').textContent).toBe('no site')
  })
})
