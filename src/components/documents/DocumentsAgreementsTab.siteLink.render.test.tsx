// @vitest-environment jsdom
/**
 * Documents → Agreements, a site's link (punch list #439, the owner's nine picks): **Copy a link** on the site's
 * line, the words after it, the link in a box when the browser refuses the clipboard, and what an address with
 * `site=` draws for each answer of the database. Every name and address here is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { useLocation } from 'react-router-dom'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { AGREEMENTS_SITE_KEPT_KEY, type AgreementsQuery, type AgreementsSitePick } from '../../lib/documents/agreementsLedger'
import { SITE_LINK_WORDS, type SiteLinkAnswer } from '../../lib/documents/siteLink'
import { readDraft, writeDraft } from '../../lib/reloadDraft'
import { DocumentsAgreementsTab } from './DocumentsAgreementsTab'

const QUARRY = '118 Old Quarry Trl, Sampleton, TX'
const KEY_QUARRY = '118 old quarry trail sampleton tx'
const ID = 'k7q2m9x4t3hd'
const LINK = `/documents?tab=agreements&site=${ID}`
const PICK: AgreementsSitePick = { address: QUARRY, keys: [KEY_QUARRY], development: null }

const io = vi.hoisted(() => ({
  role: 'assistant' as string,
  /** The site each read of the list asked for: its keys, or `every`. */
  asks: [] as string[],
  /** What `site_link_open` answers, in order; the last one repeats. Null throws, as a database that does not know the ask. */
  opens: [] as Array<unknown>,
  opened: [] as string[],
  made: [] as Array<{ address: string; key: string }>,
  failMake: null as string | null,
}))
vi.mock('../../lib/documents/uploadedDocumentIo', () => ({
  readUploadedDocuments: async () => ({ rows: [], copies: [], packets: [], bookEntries: [] }),
  keepUploadedDocument: async () => ({ documentName: '' }),
  deleteUploadedDraft: async () => undefined,
  readUploadedPdfFile: async () => new ArrayBuffer(8),
}))
vi.mock('../../hooks/usePrintCodes', () => ({ usePrintCodes: () => ({ read: null, atMs: 0, failure: null, reading: false, retry: () => {} }) }))
vi.mock('../../hooks/useAuth', () => {
  const auth = () => ({ role: io.role, readOnly: false, user: { id: 'u1' } })
  return { useAuth: auth, useOptionalAuth: auth }
})
vi.mock('../../lib/documents/agreementsLedgerIo', () => ({
  readAgreements: async (q: AgreementsQuery) => {
    io.asks.push(q.site ? [...q.site.keys].sort().join(' | ') : 'every')
    return { rows: [], more: false }
  },
  countAgreementsWaiting: async () => 0,
  countAgreementsNotSent: async () => 0,
}))
vi.mock('../../lib/documents/siteLinkIo', () => ({
  makeSiteLink: async (pick: AgreementsSitePick) => {
    if (io.failMake) throw new Error(io.failMake)
    io.made.push({ address: pick.address, key: pick.keys[0] ?? '' })
    return 'k7q2m9x4t3hd'
  },
  openSiteLink: async (id: string) => {
    io.opened.push(id)
    const answer = io.opens.length > 1 ? io.opens.shift() : io.opens[0]
    if (answer == null) throw new Error('Could not find the function public.site_link_open')
    return answer
  },
}))
vi.mock('../../hooks/useAddressesOnFile', () => ({ readAddresses: async () => ({ rows: [], developments: new Map() }) }))
vi.mock('../../hooks/useAddressLookAlikes', () => ({ readAnswers: async () => [] }))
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
// The window of a person's own papers has its own tests. Here it says it is open and offers a way out.
vi.mock('../jobs/JobPapersWaitingWindow', () => ({
  JobPapersWaitingWindow: (p: { onClose: () => void }) => (
    <div role="dialog" aria-label="Papers to sign">
      <button type="button" onClick={p.onClose}>
        Close my papers
      </button>
    </div>
  ),
}))

/** The page's own address, as the tab leaves it. */
function Where() {
  const at = useLocation()
  return <output data-testid="where">{at.pathname + at.search}</output>
}
const tab = (
  <>
    <DocumentsAgreementsTab />
    <Where />
  </>
)
const open = (secret = false): SiteLinkAnswer => ({ state: 'open', pick: PICK, secret })
const clipboard = { writeText: vi.fn(async (_text: string) => undefined) }

beforeEach(() => {
  io.role = 'assistant'
  io.asks = []
  io.opens = [open()]
  io.opened = []
  io.made = []
  io.failMake = null
  clipboard.writeText = vi.fn(async () => undefined)
  Object.defineProperty(navigator, 'clipboard', { value: clipboard, configurable: true })
  window.sessionStorage.clear()
})
afterEach(() => cleanup())

describe('Documents → Agreements · a site’s link', () => {
  it('a link opens the tab with its site picked, asks the list for that site, and keeps the id in the address', async () => {
    renderWithProviders(tab, { route: LINK })
    const line = await screen.findByTestId('documents-agreements-site')
    expect(line.textContent).toContain(QUARRY)
    expect(io.opened).toEqual([ID])
    await waitFor(() => expect(io.asks).toContain(KEY_QUARRY))
    expect(screen.getByTestId('where').textContent).toBe(LINK)
    expect(screen.queryByTestId('documents-agreements-site-secret')).toBeNull()
  })

  it('Copy a link on a site opened by its link copies that link and makes no other', async () => {
    renderWithProviders(tab, { route: LINK })
    await screen.findByTestId('documents-agreements-site')
    fireEvent.click(screen.getByRole('button', { name: 'Copy a link' }))
    const said = await screen.findByTestId('documents-agreements-site-link')
    expect(said.textContent).toBe(SITE_LINK_WORDS.copied)
    expect(clipboard.writeText).toHaveBeenCalledWith(`${window.location.origin}/documents?tab=agreements&site=${ID}`)
    expect(io.made).toEqual([])
  })

  it('Clear the site takes the id off the address and the words off the page', async () => {
    renderWithProviders(tab, { route: LINK })
    await screen.findByTestId('documents-agreements-site')
    fireEvent.click(screen.getByRole('button', { name: 'Copy a link' }))
    await screen.findByTestId('documents-agreements-site-link')
    // The empty list offers the same press. This is the one on the site's own line.
    fireEvent.click(within(screen.getByTestId('documents-agreements-site')).getByRole('button', { name: 'Clear the site' }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/documents?tab=agreements'))
    expect(screen.queryByTestId('documents-agreements-site')).toBeNull()
    expect(screen.queryByTestId('documents-agreements-site-link')).toBeNull()
  })

  it('a site picked by hand makes its link at the first press, by the picked spelling, and puts no id in the address', async () => {
    writeDraft(sessionStorage, AGREEMENTS_SITE_KEPT_KEY, PICK, Date.now())
    renderWithProviders(tab, { route: '/documents?tab=agreements' })
    await screen.findByTestId('documents-agreements-site')
    expect(io.opened).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Copy a link' }))
    expect((await screen.findByTestId('documents-agreements-site-link')).textContent).toBe(SITE_LINK_WORDS.copied)
    expect(io.made).toEqual([{ address: QUARRY, key: KEY_QUARRY }])
    expect(screen.getByTestId('where').textContent).toBe('/documents?tab=agreements')
    // A second press reads the id it has and makes nothing.
    fireEvent.click(screen.getByRole('button', { name: 'Copy a link' }))
    await waitFor(() => expect(clipboard.writeText).toHaveBeenCalledTimes(2))
    expect(io.made).toHaveLength(1)
  })

  it('a site under a secrecy paper carries its chip, and the words after the press say to send nothing else', async () => {
    io.opens = [open(true)]
    renderWithProviders(tab, { route: LINK })
    expect((await screen.findByTestId('documents-agreements-site-secret')).textContent).toBe('Secrecy on this site')
    fireEvent.click(screen.getByRole('button', { name: 'Copy a link' }))
    expect((await screen.findByTestId('documents-agreements-site-link')).textContent).toBe(SITE_LINK_WORDS.copiedSecret)
  })

  it('a browser that refuses the clipboard is shown the link in a box to select', async () => {
    clipboard.writeText = vi.fn(async () => {
      throw new Error('NotAllowedError')
    })
    renderWithProviders(tab, { route: LINK })
    await screen.findByTestId('documents-agreements-site')
    fireEvent.click(screen.getByRole('button', { name: 'Copy a link' }))
    const said = await screen.findByTestId('documents-agreements-site-link')
    expect(said.textContent).toBe(SITE_LINK_WORDS.shown)
    expect((screen.getByLabelText('The link') as HTMLInputElement).value).toBe(`${window.location.origin}/documents?tab=agreements&site=${ID}`)
  })

  it('a link that was not made says why and leaves no words on the page', async () => {
    io.failMake = 'Read-only (training) mode: changes are blocked.'
    writeDraft(sessionStorage, AGREEMENTS_SITE_KEPT_KEY, PICK, Date.now())
    renderWithProviders(tab, { route: '/documents?tab=agreements' })
    await screen.findByTestId('documents-agreements-site')
    fireEvent.click(screen.getByRole('button', { name: 'Copy a link' }))
    expect(await screen.findByText(/Read-only \(training\) mode/)).toBeTruthy()
    expect(screen.queryByTestId('documents-agreements-site-link')).toBeNull()
  })

  it('an id that names no site says so over every site’s list, and shows no kept site', async () => {
    io.opens = [{ state: 'none' }]
    writeDraft(sessionStorage, AGREEMENTS_SITE_KEPT_KEY, PICK, Date.now())
    renderWithProviders(tab, { route: LINK })
    expect((await screen.findByTestId('documents-agreements-site-link-none')).textContent).toBe(SITE_LINK_WORDS.none)
    expect(screen.queryByTestId('documents-agreements-site')).toBeNull()
    expect(io.asks.every((a) => a === 'every')).toBe(true)
    expect(readDraft(sessionStorage, AGREEMENTS_SITE_KEPT_KEY, Date.now())).toBeNull()
  })

  it('a reader who owes the site’s paper is shown nothing of the site, and the link is asked again once their papers close', async () => {
    io.opens = [{ state: 'owes_paper' }, open(true)]
    renderWithProviders(tab, { route: LINK })
    const hold = await screen.findByTestId('site-link-owes')
    expect(hold.textContent).toContain(SITE_LINK_WORDS.owes.title)
    expect(hold.textContent).not.toContain('Quarry')
    expect(screen.queryByTestId('documents-agreements-site')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Find by site…' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Open my paper' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Close my papers' }))
    expect((await screen.findByTestId('documents-agreements-site')).textContent).toContain(QUARRY)
    expect(io.opened).toEqual([ID, ID])
  })

  it('a login the database does not hold to the tab reads the refusal, with a way to its day', async () => {
    io.opens = [{ state: 'not_yours' }]
    renderWithProviders(tab, { route: LINK })
    const refusal = await screen.findByTestId('site-link-not-yours')
    expect(refusal.textContent).toContain(SITE_LINK_WORDS.notYours.title)
    expect(screen.getByRole('link', { name: 'Go to my day' }).getAttribute('href')).toBe('/dashboard')
  })

  it('an ask the database does not know is no link: the tab draws its list as with no pick', async () => {
    io.opens = [null]
    renderWithProviders(tab, { route: LINK })
    await waitFor(() => expect(io.asks).toContain('every'))
    expect(screen.queryByTestId('documents-agreements-site')).toBeNull()
    expect(screen.queryByTestId('documents-agreements-site-link-none')).toBeNull()
    expect(screen.queryByTestId('site-link-owes')).toBeNull()
  })
})
