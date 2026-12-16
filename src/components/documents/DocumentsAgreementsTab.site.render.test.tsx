// @vitest-environment jsdom
/**
 * Documents → Agreements, the site (punch list #439, piece 3): **Find by site…** opens the window that finds an
 * address on file, and the list is then asked for the papers that name it, with every spelling answered Same place.
 * A line whose paper names a site says so. **Clear the site** and **Every site** put the list back. The Search tab
 * carries no site. Every name and address here is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { AGREEMENTS_SITE_KEPT_KEY, type AgreementRow, type AgreementsQuery } from '../../lib/documents/agreementsLedger'
import { readDraft, writeDraft } from '../../lib/reloadDraft'
import { DocumentsAgreementsTab } from './DocumentsAgreementsTab'

const QUARRY = '118 Old Quarry Trl, Sampleton, TX'
const KEY_QUARRY = '118 old quarry trail sampleton tx'
const KEY_BARN = '118 old quarry trail barn sampleton tx'
const DEV_RANCH = '3f0c2a44-1111-4222-8333-444455556666'

const io = vi.hoisted(() => ({
  role: 'assistant' as string,
  rows: [] as unknown[],
  /** The site each read of the list asked for: its keys, or `every`. */
  asks: [] as string[],
  /** The development each read asked for beside its keys, or '' for none. */
  developmentAsks: [] as string[],
  /** The development one of the jobs at the address is in, or null. */
  developmentId: null as string | null,
  answers: [] as unknown[],
  failAnswers: false,
  /** A site's read waits on this before it answers (finding 972), so the time between the pick and its rows can be looked at. */
  siteGate: null as Promise<void> | null,
  answersGate: null as Promise<void> | null,
}))
// Punch list #453: the office's list of uploaded documents reads through its own io, held here so this smoke reads no network.
vi.mock('../../lib/documents/uploadedDocumentIo', () => ({
  readUploadedDocuments: async () => ({ rows: [], copies: [], packets: [], bookEntries: [] }),
  keepUploadedDocument: async () => ({ documentName: '' }),
  deleteUploadedDraft: async () => undefined,
  readUploadedPdfFile: async () => new ArrayBuffer(8),
}))
// Printed signing codes (punch list #458, step 8) has its own tests. Here there are none, and nothing is read.
vi.mock('../../hooks/usePrintCodes', () => ({ usePrintCodes: () => ({ read: null, atMs: 0, failure: null, reading: false, retry: () => {} }) }))
vi.mock('../../hooks/useAuth', () => {
  const auth = () => ({ role: io.role, readOnly: false, user: { id: 'u1' } })
  return { useAuth: auth, useOptionalAuth: auth }
})
vi.mock('../../lib/documents/agreementsLedgerIo', () => ({
  readAgreements: async (q: AgreementsQuery) => {
    io.asks.push(q.site ? [...q.site.keys].sort().join(' | ') : 'every')
    io.developmentAsks.push(q.site?.developmentId ?? '')
    if (q.site && io.siteGate) await io.siteGate
    return { rows: q.site ? io.rows.slice(0, 1) : io.rows, more: false }
  },
  countAgreementsWaiting: async () => 1,
  countAgreementsNotSent: async () => 0,
}))
vi.mock('../../hooks/useAddressesOnFile', () => ({
  readAddresses: async () => ({
    rows: [
      { kind: 'job', id: 'j1', address: QUARRY, developmentId: io.developmentId, label: 'J1340' },
      { kind: 'job', id: 'j2', address: QUARRY, developmentId: null, label: 'J1352' },
    ],
    developments: new Map([['3f0c2a44-1111-4222-8333-444455556666', 'Old Quarry Ranch']]),
  }),
}))
vi.mock('../../hooks/useAddressLookAlikes', () => ({
  readAnswers: async () => {
    if (io.answersGate) await io.answersGate
    if (io.failAnswers) throw new Error('refused')
    return io.answers
  },
}))
vi.mock('./AgreementsSendPaper', () => ({ AgreementsSendPaper: () => <button type="button">Send a paper</button> }))
vi.mock('./AgreementsContractLibrary', () => ({ AgreementsContractLibrary: () => null }))
vi.mock('./PaperPartyAddToList', () => ({ PaperPartyAddToList: () => null }))
vi.mock('../contracts/ContractSendWindow', () => ({ ContractSendWindow: () => null }))
vi.mock('../contracts/PersonContractSignedRecordModal', () => ({ PersonContractSignedRecordModal: () => null }))
vi.mock('../jobs/JobContractModal', () => ({ default: () => null }))
vi.mock('../jobs/JobContractRecordModal', () => ({ buildJobContractRecordHtml: () => '<html></html>' }))
vi.mock('../jobs/WorkOrderAssemblerModal', () => ({ WorkOrderAssemblerModal: () => null }))
vi.mock('../../lib/fetchJobWithDetailsById', () => ({ fetchJobWithDetailsById: async () => null }))
vi.mock('../../lib/jobs/jobLienPaperIo', () => ({ loadJobContractRows: async () => [] }))
vi.mock('../../lib/contracts/personPaperSendIo', () => ({ readPersonPaperSendFacts: async () => null, sendPersonPaperForSignature: async () => ({}) }))

const row = (over: Partial<AgreementRow>): AgreementRow => ({
  id: 'supply_house_agreement:d1',
  kind: 'supply_house_agreement',
  source_id: 'd1',
  state: 'waiting',
  paper_name: 'Vendor NDA',
  with_name: 'Tallgrass Supply Co.',
  job_id: null,
  job_hcp_number: null,
  job_click_number: null,
  job_name: null,
  job_address: null,
  more_jobs: 0,
  person_id: null,
  person_kind: null,
  at: '2026-11-20T18:00:00Z',
  at_day: '2026-11-20',
  facts: { status: 'sent', party_kind: 'supply_house', signer_name: 'Lena Park', signer_title: 'Branch manager' },
  ...over,
})

beforeEach(() => {
  io.role = 'assistant'
  io.asks = []
  io.developmentAsks = []
  io.developmentId = null
  io.answers = []
  io.failAnswers = false
  io.siteGate = null
  io.answersGate = null
  io.rows = [row({ site_address_key: KEY_QUARRY, site_address: QUARRY }), row({ id: 'supply_house_agreement:d2', source_id: 'd2', paper_name: 'Vendor terms', with_name: 'Example Pipe & Valve' })]
})
afterEach(() => cleanup())

async function pickQuarry() {
  fireEvent.click(screen.getByRole('button', { name: 'Find by site…' }))
  await screen.findByRole('dialog', { name: 'Which site is it for?' })
  fireEvent.change(screen.getByLabelText('Find an address on file'), { target: { value: '118 old' } })
  fireEvent.click(await screen.findByRole('button', { name: /^118 Old Quarry Trl, Sampleton, TX/ }))
}

describe('Documents → Agreements · the site', () => {
  it('says the site on a line whose paper names one, and nothing on the others', async () => {
    renderWithProviders(<DocumentsAgreementsTab />)
    const lines = await screen.findAllByTestId('documents-agreements-row')
    expect(lines).toHaveLength(2)
    expect(screen.getAllByTestId('agreement-site').map((s) => s.textContent)).toEqual([`for the site at ${QUARRY}`])
    expect(lines[1]?.querySelector('[data-testid="agreement-site"]')).toBeNull()
    expect(io.asks).toEqual(['every'])
    expect(screen.queryByTestId('documents-agreements-site')).toBeNull()
  })

  it('says a line’s paper prints its address when the view says so, and nothing of it otherwise (part 3e)', async () => {
    io.rows = [
      row({ site_address_key: KEY_QUARRY, site_address: QUARRY, site_prints_address: true }),
      row({ id: 'supply_house_agreement:d2', source_id: 'd2', paper_name: 'Vendor terms', with_name: 'Example Pipe & Valve', site_address_key: KEY_QUARRY, site_address: QUARRY, site_prints_address: false }),
      // A line from a view that does not answer the column yet.
      row({ id: 'supply_house_agreement:d3', source_id: 'd3', paper_name: 'Vendor rules', with_name: 'Sample Well Drilling', site_address_key: KEY_QUARRY, site_address: QUARRY }),
    ]
    renderWithProviders(<DocumentsAgreementsTab />)
    await screen.findAllByTestId('documents-agreements-row')
    expect(screen.getAllByTestId('agreement-site').map((s) => s.textContent)).toEqual([`for the site at ${QUARRY}, printed on the paper`, `for the site at ${QUARRY}`, `for the site at ${QUARRY}`])
  })

  it('Find by site… asks the list for the picked address, says so over the list, and Clear the site puts it back', async () => {
    renderWithProviders(<DocumentsAgreementsTab />)
    await screen.findAllByTestId('documents-agreements-row')
    fireEvent.click(screen.getByRole('button', { name: 'Find by site…' }))
    const dialog = await screen.findByRole('dialog', { name: 'Which site is it for?' })
    // The window speaks for the list here, not for a send.
    expect(dialog.textContent).toContain('Pick an address. The list then shows the papers that name it, and the papers for its development.')
    expect(screen.getByRole('button', { name: /^Every site/ }).textContent).toBe('Every siteThe list goes back to every paper.')
    expect(screen.queryByRole('button', { name: /^It is not for a site/ })).toBeNull()
    fireEvent.change(screen.getByLabelText('Find an address on file'), { target: { value: '118 old' } })
    fireEvent.click(await screen.findByRole('button', { name: /^118 Old Quarry Trl, Sampleton, TX/ }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Which site is it for?' })).toBeNull())
    await waitFor(() => expect(io.asks).toEqual(['every', KEY_QUARRY]))
    expect(screen.getByTestId('documents-agreements-site').textContent).toBe(`Papers for the site at ${QUARRY}.Clear the siteCopy a link`)
    await waitFor(() => expect(screen.getAllByTestId('documents-agreements-row')).toHaveLength(1))
    fireEvent.click(screen.getByRole('button', { name: 'Clear the site' }))
    await waitFor(() => expect(io.asks).toEqual(['every', KEY_QUARRY, 'every']))
    expect(screen.queryByTestId('documents-agreements-site')).toBeNull()
  })

  it('while a picked site’s papers are read, the list before it is not drawn under the site’s line (finding 972)', async () => {
    let answer = () => {}
    io.siteGate = new Promise<void>((done) => { answer = done })
    renderWithProviders(<DocumentsAgreementsTab />)
    expect(await screen.findAllByTestId('documents-agreements-row')).toHaveLength(2)
    expect(screen.getByTestId('documents-agreements-count').textContent).toBe('2 agreements')
    await pickQuarry()
    await waitFor(() => expect(screen.getByTestId('documents-agreements-site')).toBeTruthy())
    // The site's line stands, its read has not answered: no row and no count of every paper, only the loading line.
    expect(screen.queryAllByTestId('documents-agreements-row')).toHaveLength(0)
    expect(screen.queryByTestId('documents-agreements-count')).toBeNull()
    expect(screen.getByTestId('documents-agreements-loading')).toBeTruthy()
    answer()
    await waitFor(() => expect(screen.getAllByTestId('documents-agreements-row')).toHaveLength(1))
    expect(screen.getByTestId('documents-agreements-count').textContent).toBe('1 agreement')
    expect(screen.queryByTestId('documents-agreements-loading')).toBeNull()
  })

  it('from the press on a site, while the site’s own place is read, the list before it is not drawn either', async () => {
    let answer = () => {}
    io.answersGate = new Promise<void>((done) => { answer = done })
    renderWithProviders(<DocumentsAgreementsTab />)
    expect(await screen.findAllByTestId('documents-agreements-row')).toHaveLength(2)
    await pickQuarry()
    // The place read has not answered: no site line yet, and already no row and no count from before.
    await waitFor(() => expect(screen.getByTestId('documents-agreements-loading')).toBeTruthy())
    expect(screen.queryByTestId('documents-agreements-site')).toBeNull()
    expect(screen.queryAllByTestId('documents-agreements-row')).toHaveLength(0)
    expect(screen.queryByTestId('documents-agreements-count')).toBeNull()
    answer()
    await waitFor(() => expect(screen.getAllByTestId('documents-agreements-row')).toHaveLength(1))
    expect(screen.getByTestId('documents-agreements-site')).toBeTruthy()
  })

  it('an address in a development asks for that development’s papers too, and the line over the list names it', async () => {
    io.developmentId = DEV_RANCH
    renderWithProviders(<DocumentsAgreementsTab />)
    await screen.findAllByTestId('documents-agreements-row')
    await pickQuarry()
    await waitFor(() => expect(io.asks).toEqual(['every', KEY_QUARRY]))
    expect(io.developmentAsks).toEqual(['', DEV_RANCH])
    expect(screen.getByTestId('documents-agreements-site').textContent).toBe(`Papers for the site at ${QUARRY}, and for its development Old Quarry Ranch.Clear the siteCopy a link`)
    // Cleared, the next read asks for no site and no development.
    fireEvent.click(screen.getByRole('button', { name: 'Clear the site' }))
    await waitFor(() => expect(io.asks).toEqual(['every', KEY_QUARRY, 'every']))
    expect(io.developmentAsks).toEqual(['', DEV_RANCH, ''])
  })

  it('an address in no development asks for its keys alone', async () => {
    renderWithProviders(<DocumentsAgreementsTab />)
    await screen.findAllByTestId('documents-agreements-row')
    await pickQuarry()
    await waitFor(() => expect(io.asks).toEqual(['every', KEY_QUARRY]))
    expect(io.developmentAsks).toEqual(['', ''])
  })

  it('asks for every spelling answered Same place, and for the picked one alone when the answers are refused', async () => {
    io.answers = [{ keyA: KEY_BARN, keyB: KEY_QUARRY, same: true, byName: 'Cora Sample', at: '2026-11-24T15:00:00Z' }]
    renderWithProviders(<DocumentsAgreementsTab />)
    await screen.findAllByTestId('documents-agreements-row')
    await pickQuarry()
    await waitFor(() => expect(io.asks).toEqual(['every', `${KEY_BARN} | ${KEY_QUARRY}`]))
    cleanup()

    io.asks = []
    io.failAnswers = true
    renderWithProviders(<DocumentsAgreementsTab />)
    await screen.findAllByTestId('documents-agreements-row')
    await pickQuarry()
    await waitFor(() => expect(io.asks).toEqual(['every', KEY_QUARRY]))
  })

  it('Every site and Escape each close the window, and only Every site clears a site', async () => {
    renderWithProviders(<DocumentsAgreementsTab />)
    await screen.findAllByTestId('documents-agreements-row')
    await pickQuarry()
    await waitFor(() => expect(screen.getByTestId('documents-agreements-site')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Find by site…' }))
    await screen.findByRole('dialog', { name: 'Which site is it for?' })
    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Which site is it for?' })).toBeNull())
    expect(screen.getByTestId('documents-agreements-site')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Find by site…' }))
    fireEvent.click(await screen.findByRole('button', { name: /^Every site/ }))
    await waitFor(() => expect(screen.queryByTestId('documents-agreements-site')).toBeNull())
    expect(io.asks[io.asks.length - 1]).toBe('every')
  })

  it('a site with no paper says so, and the empty list’s press clears the site', async () => {
    io.rows = []
    renderWithProviders(<DocumentsAgreementsTab />)
    await waitFor(() => expect(io.asks).toEqual(['every']))
    await pickQuarry()
    await waitFor(() => expect(io.asks).toEqual(['every', KEY_QUARRY]))
    // No filter was set by hand, so the words name the site and the press that undoes the pick.
    const empty = await screen.findByTestId('documents-agreements-empty')
    await waitFor(() => expect(empty.textContent).toBe('No paper is on file for this site. Clear the site'))
    expect(screen.queryByRole('button', { name: 'Clear the filters' })).toBeNull()
    fireEvent.click(within(empty).getByRole('button', { name: 'Clear the site' }))
    await waitFor(() => expect(io.asks).toEqual(['every', KEY_QUARRY, 'every']))
    expect(screen.queryByTestId('documents-agreements-site')).toBeNull()
  })

  it('an estimator finds by site too, and the Search tab carries no site', async () => {
    io.role = 'estimator'
    renderWithProviders(<DocumentsAgreementsTab />)
    await screen.findAllByTestId('documents-agreements-row')
    expect(screen.getByRole('button', { name: 'Find by site…' })).toBeTruthy()
    cleanup()
    renderWithProviders(<DocumentsAgreementsTab embedSearch="vendor" />)
    await screen.findAllByTestId('documents-agreements-row')
    expect(screen.queryByRole('button', { name: 'Find by site…' })).toBeNull()
  })
})

describe('Documents → Agreements · the site lives through a page opened again (card #439)', () => {
  it('a page opened again lands on the site that was picked, and asks for it alone', async () => {
    writeDraft(sessionStorage, AGREEMENTS_SITE_KEPT_KEY, { address: QUARRY, keys: [KEY_QUARRY], development: null }, Date.now())
    renderWithProviders(<DocumentsAgreementsTab />)
    await waitFor(() => expect(io.asks).toEqual([KEY_QUARRY]))
    expect(screen.getByTestId('documents-agreements-site').textContent).toBe(`Papers for the site at ${QUARRY}.Clear the siteCopy a link`)
  })

  it('keeps a pick while the tab stands, drops it on Clear the site, and drops it when the tab is left', async () => {
    const first = renderWithProviders(<DocumentsAgreementsTab />)
    await waitFor(() => expect(io.asks).toEqual(['every']))
    expect(readDraft(sessionStorage, AGREEMENTS_SITE_KEPT_KEY, Date.now())).toBeNull()
    await pickQuarry()
    await waitFor(() => expect(io.asks).toEqual(['every', KEY_QUARRY]))
    expect(readDraft<{ address: string }>(sessionStorage, AGREEMENTS_SITE_KEPT_KEY, Date.now())?.address).toBe(QUARRY)
    first.unmount()
    // Leaving the tab inside the app drops the pick, as it always did.
    expect(readDraft(sessionStorage, AGREEMENTS_SITE_KEPT_KEY, Date.now())).toBeNull()
  })
})

