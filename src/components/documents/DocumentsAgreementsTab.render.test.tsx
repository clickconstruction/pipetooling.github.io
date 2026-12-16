// @vitest-environment jsdom
/**
 * Documents → Agreements (punch list #376): every agreement on file, newest first under a band per month, with a kind
 * and a state to pick and a box to type in; a line says its kind, its name, who it is with, the job, where it stands
 * and its day, and a press opens the window that kind already has; the list says so when nothing matches or nothing is
 * on file; a read that fails says so with Retry; under the Search tab it asks only for the words it is handed. A paper
 * that waits acts where it sits: a job's contract opens its Contract window, and a staff, sub or partner paper carries
 * Send again and Show the signing link, both through the one sender, and the list reads again after. An outside
 * party's paper that is not signed also carries Take back: it asks first, deletes through the one guarded delete, says
 * what came of it, and reads again. A signed paper carries none. A party's paper that was made and never sent reads
 * not sent under a chip that shows while one exists, says what kind of paper it is when it is not an agreement, and
 * carries Send, which opens the Send window for a first send.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { AgreementRow, AgreementsQuery } from '../../lib/documents/agreementsLedger'
import { stubPhoneWidth } from '../../test/phoneWidth'
import { DocumentsAgreementsTab } from './DocumentsAgreementsTab'
import { dropSigningLink, keepSigningLink } from '../../lib/contracts/signingLinkKept'

const io = vi.hoisted(() => ({
  rows: [] as unknown[],
  more: false,
  waiting: 0 as number | null,
  asks: [] as Array<{ kind: string; state: string; typed: string; limit: number }>,
  counts: [] as string[],
  fail: null as null | Error,
  jobs: [] as string[],
  windows: [] as string[],
  facts: [] as string[],
  sends: [] as Array<Record<string, unknown>>,
  sendFail: null as null | Error,
  /** The reads of a paper's row the signing link's window is opened on, and what the row's opened stamp was. */
  linkReads: [] as string[],
  linkViewedAt: null as string | null,
  linkReadFail: null as null | Error,
  /** The ask a saved paper's facts carry when its copy holds older words than the library (change 3). */
  wordingAsk: null as null | { docId: string; source: Record<string, unknown> },
  reminderSwitch: false,
  reminders: {} as Record<string, Record<string, unknown>>,
  reminderReads: [] as string[][],
  reminderWrites: [] as Array<{ id: string; turnOn: boolean }>,
  reminderFail: null as null | Error,
  /** How many papers were made and never sent; the Not sent chip shows while it is above none. */
  notSent: 0 as number | null,
  notSentCounts: [] as string[],
  /** The forms the list of uploaded documents reads. */
  uploaded: [] as unknown[],
  /** Who is signed in. The office's assistant unless a test says otherwise. */
  role: 'assistant' as string,
  takeBacks: [] as string[],
  /** How many times *Uploaded documents* was read. */
  uploadReads: 0,
  takeBackOutcome: { kind: 'taken' } as { kind: string },
  takeBackFail: null as null | Error,
}))
vi.mock('../../lib/documents/paperTakeBackIo', () => ({
  takeBackPartyPaper: async (documentId: string) => {
    io.takeBacks.push(documentId)
    if (io.takeBackFail) throw io.takeBackFail
    return io.takeBackOutcome
  },
  // A trade company's own paper goes through its function, never the plain delete.
  takeBackCompanyPaper: async (documentId: string) => {
    io.takeBacks.push(`company:${documentId}`)
    if (io.takeBackFail) throw io.takeBackFail
    return io.takeBackOutcome
  },
}))
vi.mock('../../lib/contracts/personPaperReminderIo', () => ({
  NO_PAPER_REMINDERS: { switchOn: false, byId: new Map() },
  readPaperReminders: async (ids: string[]) => {
    io.reminderReads.push(ids)
    return { switchOn: io.reminderSwitch, byId: new Map(Object.entries(io.reminders)) }
  },
  writePaperReminderSwitch: async (id: string, turnOn: boolean) => {
    io.reminderWrites.push({ id, turnOn })
    if (io.reminderFail) throw io.reminderFail
  },
}))
// Punch list #453: the list of uploaded documents reads through its own io, held here so the tab's smoke reads no network.
vi.mock('../../lib/documents/uploadedDocumentIo', () => ({
  readUploadedDocuments: async () => {
    io.uploadReads += 1
    return { rows: io.uploaded, copies: [], packets: [], bookEntries: [] }
  },
  keepUploadedDocument: async () => ({ documentName: '' }),
  deleteUploadedDraft: async () => undefined,
  readUploadedPdfFile: async () => new ArrayBuffer(8),
}))
// Printed signing codes (punch list #458, step 8) has its own tests. Here there are none, and nothing is read.
vi.mock('../../hooks/usePrintCodes', () => ({ usePrintCodes: () => ({ read: null, atMs: 0, failure: null, reading: false, retry: () => {} }) }))
vi.mock('../../hooks/useAuth', () => {
  const auth = () => ({ role: io.role, user: { id: 'u1' } })
  return { useAuth: auth, useOptionalAuth: auth }
})
vi.mock('../../lib/documents/agreementsLedgerIo', () => ({
  readAgreements: async (q: AgreementsQuery) => {
    io.asks.push({ kind: q.kind, state: q.state, typed: q.typed, limit: q.limit })
    if (io.fail) throw io.fail
    return { rows: io.rows, more: io.more }
  },
  countAgreementsWaiting: async (kind: string) => {
    io.counts.push(kind)
    return io.waiting
  },
  countAgreementsNotSent: async (kind: string) => {
    io.notSentCounts.push(kind)
    return io.notSent
  },
}))
vi.mock('../../lib/contracts/personPaperSendIo', () => ({
  readPersonPaperSendFacts: async (documentId: string) => {
    io.facts.push(documentId)
    return { target: { personName: 'Bryce Tolland', documentName: 'Referral partner agreement' }, initialEmail: 'bryce@example.com', personId: null, sender: null, ...(io.wordingAsk ? { wordingAsk: io.wordingAsk } : {}) }
  },
  sendPersonPaperForSignature: async (input: Record<string, unknown>) => {
    io.sends.push(input)
    if (io.sendFail) throw io.sendFail
    return { acceptUrl: 'https://x/contract/accept?t=new', emailed: false, emailNote: null }
  },
  readSigningLinkRow: async (documentId: string) => {
    io.linkReads.push(documentId)
    if (io.linkReadFail) throw io.linkReadFail
    return { status: 'sent', signer_last_viewed_at: io.linkViewedAt, signer_consented_at: null, signed_at: null, signer_printed_name: null }
  },
  readLinkBlankHold: async () => null,
}))
// The signing link's window is its own file's to test: here it says what it was opened on, and its buttons close it and say signed.
vi.mock('../contracts/SigningLinkWindow', () => ({
  SigningLinkWindow: (p: { url: string; documentId: string; paperName: string; withName: string | null; before: string | null | undefined; firstRow?: { signer_last_viewed_at: string | null } | null; pressLabel: string; again?: boolean; againLabel?: string | null; onClose: () => void; onSigned?: () => void }) => (
    <div data-testid="signing-link-window" data-again={p.again ? 'yes' : 'no'} data-again-label={p.againLabel ?? ''} data-first-viewed={p.firstRow?.signer_last_viewed_at ?? ''}>
      {`${p.url}|${p.documentId}|${p.paperName}|${p.withName}|${p.before === undefined ? 'no stamp' : p.before}|${p.pressLabel}`}
      <button type="button" onClick={() => p.onSigned?.()}>
        fake signed
      </button>
      <button type="button" onClick={p.onClose}>
        fake close
      </button>
    </div>
  ),
}))
// The Send window is its own file's to test: here it says what it was opened on, and its button says it sent.
// Add to a list is its own file's to test: here it says which paper it was opened on, and its button says it added them.
vi.mock('./PaperPartyAddToList', () => ({
  PaperPartyAddToList: (p: { documentId: string; onAdded: (words: string) => void }) => (
    <div data-testid="add-to-list-window">
      {p.documentId}
      <button type="button" onClick={() => p.onAdded('Noor Haddad is with Ridgeway Builders now.')}>
        fake add
      </button>
    </div>
  ),
}))
vi.mock('../contracts/ContractSendWindow', () => ({
  ContractSendWindow: (p: { again?: boolean; firstEmail?: boolean; docId: string | null; target: { personName: string; documentName: string } | null; initialEmail: string; wordingAsk?: { docId: string; source: { signingBodyHtml: string | null } } | null; onSent: (s: { docId: string; emailed: boolean; planKind: null }) => void }) => (
    <div data-testid="send-window" data-first-email={p.firstEmail ? 'yes' : 'no'}>
      {`${p.again ? 'again' : 'first'}|${p.docId}|${p.target?.personName}|${p.target?.documentName}|${p.initialEmail}`}
      <span data-testid="send-window-wording">{p.wordingAsk ? `asks ${p.wordingAsk.docId} ${p.wordingAsk.source.signingBodyHtml}` : 'asks nothing'}</span>
      <button type="button" onClick={() => p.onSent({ docId: p.docId ?? '', emailed: true, planKind: null })}>
        fake send
      </button>
    </div>
  ),
}))
// The library door is its own file's to test: here it says it is open, and its button closes it.
vi.mock('./AgreementsContractLibrary', () => ({
  AgreementsContractLibrary: (p: { open: boolean; onClose: () => void }) =>
    p.open ? (
      <div data-testid="contract-library">
        open
        <button type="button" onClick={p.onClose}>
          fake close
        </button>
      </div>
    ) : null,
}))
vi.mock('../../lib/fetchJobWithDetailsById', () => ({
  fetchJobWithDetailsById: async (id: string) => {
    io.jobs.push(id)
    return { id, hcp_number: '2418', click_number: '', job_name: 'Pierce kitchen repipe', job_address: '410 Maple St', customer_name: 'Harlan Pierce' }
  },
}))
vi.mock('../../lib/jobs/jobLienPaperIo', () => ({ loadJobContractRows: async () => [] }))
// The windows themselves are their own files' to test: here each says it opened, and on what.
vi.mock('../jobs/JobContractModal', () => ({
  default: (p: { open: boolean; job: { id: string } | null; initialRecordId?: string | null }) => (p.open ? <div data-testid="contract-window">{`${p.job?.id}|${p.initialRecordId}`}</div> : null),
}))
vi.mock('../jobs/JobContractRecordModal', () => ({ buildJobContractRecordHtml: () => '<html></html>' }))
vi.mock('../contracts/PersonContractSignedRecordModal', () => ({
  PersonContractSignedRecordModal: (p: { open: boolean; documentId: string | null; onAddToList?: () => void; onTied?: () => void }) =>
    p.open ? (
      <div data-testid="signed-record-window" data-offers-a-list={p.onAddToList ? 'yes' : 'no'}>
        {p.documentId}
        {p.onTied ? (
          <button type="button" onClick={p.onTied}>
            fake tie
          </button>
        ) : null}
      </div>
    ) : null,
}))
vi.mock('../jobs/WorkOrderAssemblerModal', () => ({
  WorkOrderAssemblerModal: (p: { open: boolean; jobs: Array<{ id: string }>; initial: { commitmentId?: string | null } | null }) =>
    p.open ? <div data-testid="work-order-window">{`${p.jobs[0]?.id}|${p.initial?.commitmentId}`}</div> : null,
}))

/** Every name, job and date here is made up. */
const row = (over: Partial<AgreementRow>): AgreementRow => ({
  id: 'job_contract:c1',
  kind: 'job_contract',
  source_id: 'c1',
  state: 'signed',
  paper_name: 'Residential plumbing contract',
  with_name: 'Harlan Pierce',
  job_id: 'j1',
  job_hcp_number: '2418',
  job_click_number: '',
  job_name: 'Pierce kitchen repipe',
  job_address: '410 Maple St',
  more_jobs: 0,
  person_id: null,
  person_kind: null,
  at: '2026-11-14T18:00:00Z',
  at_day: '2026-11-14',
  facts: { status: 'signed', signer_mode: 'type', signed_at: '2026-11-14T18:00:00Z' },
  ...over,
})
const lastAsk = () => io.asks[io.asks.length - 1]
const lines = () => screen.findAllByTestId('documents-agreements-row')

beforeEach(() => {
  io.rows = []
  io.more = false
  io.waiting = 0
  io.asks = []
  io.counts = []
  io.fail = null
  io.jobs = []
  io.facts = []
  io.sends = []
  dropSigningLink('d2')
  io.sendFail = null
  io.linkReads = []
  io.linkViewedAt = null
  io.linkReadFail = null
  io.wordingAsk = null
  io.reminderSwitch = false
  io.reminders = {}
  io.reminderReads = []
  io.reminderWrites = []
  io.reminderFail = null
  io.role = 'assistant'
  io.notSent = 0
  io.notSentCounts = []
  io.takeBacks = []
  io.takeBackOutcome = { kind: 'taken' }
  io.takeBackFail = null
})
afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('DocumentsAgreementsTab', () => {
  it('lists each agreement as a line under its month: kind, name, who and which job, where it stands, its day', async () => {
    io.waiting = 1
    io.rows = [
      row({ id: 'job_contract:c2', source_id: 'c2', state: 'waiting', at_day: '2026-11-16', facts: { status: 'sent', send_count: 2, view_count: 3, sent_channel: 'link' } }),
      row({ id: 'person_agreement:d1', kind: 'person_agreement', source_id: 'd1', paper_name: 'Employee handbook', with_name: 'Priya Nair', job_id: null, job_hcp_number: null, job_click_number: null, job_name: null, job_address: null, person_kind: 'helper', at_day: '2026-10-20', facts: { status: 'signed' } }),
      row({ id: 'job_contract:c5', source_id: 'c5', paper_name: '', with_name: 'Dalton Property Group', job_id: 'j3', job_hcp_number: '2377', job_name: 'Dalton duplex A', more_jobs: 2, at_day: '2026-10-30', facts: { status: 'signed', signer_mode: 'paper', has_upload: true, signed_at: '2026-10-30T12:00:00Z' } }),
    ]
    renderWithProviders(<DocumentsAgreementsTab />)
    const rows = await lines()
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringMatching(/^ContractResidential plumbing contractWith Harlan Pierce · J2418 · Pierce kitchen repipe · 410 Maple Stsent ×2 · opened 3×Sent Nov 16$/),
      expect.stringMatching(/^StaffEmployee handbookWith Priya Nairsigned ✓Signed Oct 20$/),
      expect.stringMatching(/^ContractSigned paper · scanWith Dalton Property Group · J2377 · Dalton duplex A · and 2 more jobson file · paperSigned Oct 30$/),
    ])
    expect(screen.getAllByTestId('documents-agreements-month').map((h) => h.textContent)).toEqual(['November 20261 agreement', 'October 20262 agreements'])
    expect(screen.getByTestId('documents-agreements-count').textContent).toBe('3 agreements')
    // The job on a line opens the job; the chip that waits carries its count.
    expect(screen.getByRole('link', { name: 'J2377 · Dalton duplex A' }).getAttribute('href')).toBe('/jobs?edit=j3')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Waiting on a signature · 1' })).toBeTruthy())
    expect(io.asks[0]).toEqual({ kind: 'all', state: 'live', typed: '', limit: 100 })
    expect(screen.getByTestId('documents-agreements-doors').textContent).toBe('A job with no contract is in the Contract sweep, under Tools on the Pipeline. An accepted estimate is on the Estimates tab.')
  })

  it('says the business a paper names when its party is another: someone added to a list under a second company', async () => {
    io.rows = [
      row({ id: 'customer_agreement:d9', kind: 'customer_agreement', source_id: 'd9', state: 'waiting', paper_name: 'Mutual secrecy agreement', with_name: 'Ridgeway Builders', job_id: null, job_hcp_number: null, job_name: null, job_address: null, at_day: '2026-11-18', facts: { status: 'sent', party_kind: 'customer', signer_name: 'Noor Haddad', signing_for: 'Haddad Engineering' } }),
      row({ id: 'customer_agreement:d8', kind: 'customer_agreement', source_id: 'd8', state: 'waiting', paper_name: 'Site secrecy agreement', with_name: 'Ridgeway Builders', job_id: null, job_hcp_number: null, job_name: null, job_address: null, at_day: '2026-11-17', facts: { status: 'sent', party_kind: 'customer', signer_name: 'Dana Ruiz', signer_title: 'Project manager', signing_for: 'Ridgeway Builders' } }),
    ]
    renderWithProviders(<DocumentsAgreementsTab />)
    const words = (await lines()).map((r) => r.textContent ?? '')
    expect(words[0]).toContain('With Ridgeway Builders · Noor Haddad signs · signing for Haddad Engineering')
    expect(words[1]).toContain('With Ridgeway Builders · Dana Ruiz signs, Project manager')
    expect(words[1]).not.toContain('signing for')
  })

  it('opens on the two chips a link picks, and reads under them from the first ask (finding 886)', async () => {
    io.waiting = 3
    renderWithProviders(<DocumentsAgreementsTab />, { route: '/documents?tab=agreements&kind=jobs&state=waiting' })
    await screen.findByTestId('documents-agreements-empty')
    expect(io.asks[0]).toEqual({ kind: 'jobs', state: 'waiting', typed: '', limit: 100 })
    expect(io.counts[0]).toBe('jobs')
    expect(screen.getByRole('button', { name: 'Job contracts' }).getAttribute('aria-pressed')).toBe('true')
    expect((await screen.findByRole('button', { name: 'Waiting on a signature · 3' })).getAttribute('aria-pressed')).toBe('true')
    // A chip pressed by hand wins, and stays picked.
    fireEvent.click(screen.getByRole('button', { name: 'All' }))
    await waitFor(() => expect(lastAsk()).toEqual({ kind: 'all', state: 'waiting', typed: '', limit: 100 }))
    expect(screen.getByRole('button', { name: 'All' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'Job contracts' }).getAttribute('aria-pressed')).toBe('false')
  })

  it('asks again for a chip at once, and for typed words once the typing rests', async () => {
    renderWithProviders(<DocumentsAgreementsTab />)
    await screen.findByTestId('documents-agreements-empty')
    fireEvent.click(screen.getByRole('button', { name: 'Work orders' }))
    await waitFor(() => expect(lastAsk()).toEqual({ kind: 'orders', state: 'live', typed: '', limit: 100 }))
    await waitFor(() => expect(io.counts[io.counts.length - 1]).toBe('orders'))
    fireEvent.click(screen.getByRole('button', { name: 'Voided or ended' }))
    await waitFor(() => expect(lastAsk()).toEqual({ kind: 'orders', state: 'ended', typed: '', limit: 100 }))
    expect(screen.getByRole('button', { name: 'Voided or ended' }).getAttribute('aria-pressed')).toBe('true')
    vi.useFakeTimers()
    const before = io.asks.length
    fireEvent.change(screen.getByLabelText('Find an agreement'), { target: { value: 'cedar' } })
    expect(io.asks.length).toBe(before)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(350)
    })
    expect(lastAsk()).toEqual({ kind: 'orders', state: 'ended', typed: 'cedar', limit: 100 })
  })

  it('with nothing on file names the page that fills it, and with nothing matching offers to clear', async () => {
    renderWithProviders(<DocumentsAgreementsTab />)
    const empty = await screen.findByTestId('documents-agreements-empty')
    expect(empty.textContent).toBe('No agreements yet. Pipeline is where a contract is sent to sign.')
    expect(screen.getAllByRole('link', { name: 'Pipeline' })[0]?.getAttribute('href')).toBe('/jobs?tab=stages')
    fireEvent.click(screen.getByRole('button', { name: 'Partners' }))
    await waitFor(() => expect(screen.getByTestId('documents-agreements-empty').textContent).toBe('No agreements match the filters. Clear the filters'))
    fireEvent.click(screen.getByRole('button', { name: 'Clear the filters' }))
    await waitFor(() => expect(lastAsk()).toEqual({ kind: 'all', state: 'live', typed: '', limit: 100 }))
    expect(screen.getByRole('button', { name: 'All' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('reads the next page on Show more, and says the list is the newest while more waits', async () => {
    io.rows = [row({})]
    io.more = true
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    expect(screen.getByTestId('documents-agreements-count').textContent).toBe('The newest 1 agreement')
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }))
    await waitFor(() => expect(lastAsk()?.limit).toBe(200))
  })

  it('says so when the read fails, and reads again on Retry', async () => {
    io.fail = new Error('Failed to fetch')
    renderWithProviders(<DocumentsAgreementsTab />)
    const retry = await screen.findByRole('button', { name: /retry/i })
    expect(screen.queryByTestId('documents-agreements-empty')).toBeNull()
    io.fail = null
    io.rows = [row({})]
    fireEvent.click(retry)
    expect((await lines()).length).toBe(1)
  })

  it('a signed contract opens the Contract window on its record', async () => {
    io.rows = [row({})]
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    fireEvent.click(screen.getByRole('button', { name: 'Residential plumbing contract' }))
    expect((await screen.findByTestId('contract-window')).textContent).toBe('j1|c1')
    expect(io.jobs).toEqual(['j1'])
  })

  it('a contract that waits on a signature opens its Contract window, where it is sent again or voided', async () => {
    io.rows = [row({ state: 'waiting', facts: { status: 'sent', send_count: 1 } })]
    const opened = vi.spyOn(window, 'open').mockReturnValue(null)
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    fireEvent.click(screen.getByRole('button', { name: 'Residential plumbing contract' }))
    expect((await screen.findByTestId('contract-window')).textContent).toBe('j1|c1')
    expect(opened).not.toHaveBeenCalled()
    // A job's contract carries no presses on its line: its acts are in its window.
    expect(screen.queryByRole('button', { name: /^Send again(,|$)/ })).toBeNull()
  })

  it('a voided contract opens its preview in a window, inside the press', async () => {
    io.rows = [row({ state: 'ended', facts: { status: 'voided', voided_at: '2026-10-15T12:00:00Z' } })]
    const opened = vi.spyOn(window, 'open').mockReturnValue(null)
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    fireEvent.click(screen.getByRole('button', { name: 'Residential plumbing contract' }))
    expect(opened).toHaveBeenCalledWith('', '_blank')
    // A blocked popup says so in words, and no Contract window opens in its place.
    expect(await screen.findByText('The contract did not open. Allow popups for this page, then press it again.')).toBeTruthy()
    expect(screen.queryByTestId('contract-window')).toBeNull()
  })

  it('a person’s signed agreement opens its record, and one still waiting is a link to People → Contracts', async () => {
    io.rows = [
      row({ id: 'person_agreement:d1', kind: 'person_agreement', source_id: 'd1', paper_name: 'Employee handbook', with_name: 'Priya Nair', job_id: null, job_name: null, job_hcp_number: null, facts: { status: 'signed' } }),
      row({ id: 'partner_agreement:d2', kind: 'partner_agreement', source_id: 'd2', state: 'waiting', paper_name: 'Referral partner agreement', with_name: 'Bryce Tolland', job_id: null, job_name: null, job_hcp_number: null, facts: { status: 'sent' } }),
    ]
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    expect(screen.getByRole('link', { name: 'Referral partner agreement' }).getAttribute('href')).toBe('/people?tab=contracts&doc=d2')
    fireEvent.click(screen.getByRole('button', { name: 'Employee handbook' }))
    expect((await screen.findByTestId('signed-record-window')).textContent).toBe('d1')
  })

  const waitingPaper = () =>
    row({ id: 'partner_agreement:d2', kind: 'partner_agreement', source_id: 'd2', state: 'waiting', paper_name: 'Referral partner agreement', with_name: 'Bryce Tolland', job_id: null, job_name: null, job_hcp_number: null, facts: { status: 'sent' } })
  const signedPaper = () =>
    row({ id: 'person_agreement:d1', kind: 'person_agreement', source_id: 'd1', paper_name: 'Employee handbook', with_name: 'Priya Nair', job_id: null, job_name: null, job_hcp_number: null, facts: { status: 'signed' } })
  /** A supply house's paper that is out and not signed. */
  const partyPaper = (over: Partial<AgreementRow> = {}) =>
    row({
      id: 'supply_house_agreement:p1',
      kind: 'supply_house_agreement',
      source_id: 'p1',
      state: 'waiting',
      paper_name: 'Mutual secrecy agreement',
      with_name: 'Tallgrass Supply Co',
      job_id: null,
      job_name: null,
      job_hcp_number: null,
      job_click_number: null,
      job_address: null,
      facts: { status: 'sent', party_kind: 'supply_house', signer_name: 'Lena Park' },
      ...over,
    })

  it('an outside party’s paper says what the party is and who signs, and one that waits acts on its line', async () => {
    const off = { job_id: null, job_name: null, job_hcp_number: null, job_click_number: null, job_address: null }
    io.rows = [
      row({ id: 'outside_agreement:p4', kind: 'outside_agreement', source_id: 'p4', state: 'waiting', paper_name: 'Mutual secrecy agreement', with_name: 'Haddad Engineering', ...off, at_day: '2026-11-19', facts: { status: 'sent', party_kind: 'none', signer_name: 'Noor Haddad', signer_title: 'Structural engineer' } }),
      row({ id: 'supply_house_agreement:p1', kind: 'supply_house_agreement', source_id: 'p1', state: 'waiting', paper_name: 'Mutual secrecy agreement', with_name: 'Tallgrass Supply Co.', ...off, at_day: '2026-11-18', facts: { status: 'sent', party_kind: 'supply_house', signer_name: 'Lena Park', signer_title: 'Branch manager' } }),
      row({ id: 'customer_agreement:p2', kind: 'customer_agreement', source_id: 'p2', state: 'signed', paper_name: 'Site secrecy agreement', with_name: 'Ridgeway Builders', ...off, at_day: '2026-11-17', facts: { status: 'signed', party_kind: 'customer', signer_name: 'Dana Ruiz', signer_title: 'Project manager', signer_printed_name: 'Dana M. Ruiz' } }),
    ]
    renderWithProviders(<DocumentsAgreementsTab />)
    const rows = await lines()
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringMatching(/^Not on a listMutual secrecy agreementWith Haddad Engineering · Noor Haddad signs, Structural engineernever openedSent Nov 19Add to a listSend againShow the signing link$/),
      expect.stringMatching(/^Supply houseMutual secrecy agreementWith Tallgrass Supply Co\. · Lena Park signs, Branch managernever openedSent Nov 18Send againShow the signing link$/),
      expect.stringMatching(/^CustomerSite secrecy agreementWith Ridgeway Builders · signed by Dana M\. Ruiz, Project managersigned ✓Signed Nov 17$/),
    ])
    // A waiting party's paper has no page of its own to open: its name is words. A signed one opens its record.
    expect(rows[1]?.querySelector('a')).toBeNull()
    expect(Array.from(rows[2]?.querySelectorAll('button') ?? []).map((b) => b.textContent)).toEqual(['Site secrecy agreement'])
    // The chip that asks for them.
    fireEvent.click(screen.getByRole('button', { name: 'Outside companies' }))
    await waitFor(() => expect(io.asks[io.asks.length - 1]).toMatchObject({ kind: 'outside' }))
  })

  it('a paper whose party is on no list carries Add to a list, signed or not, and nobody else does', async () => {
    const off = { job_id: null, job_name: null, job_hcp_number: null, job_click_number: null, job_address: null }
    io.rows = [
      row({ id: 'outside_agreement:p4', kind: 'outside_agreement', source_id: 'p4', state: 'waiting', paper_name: 'Mutual secrecy agreement', with_name: 'Haddad Engineering', ...off, facts: { status: 'sent', party_kind: 'none', signer_name: 'Noor Haddad' } }),
      row({ id: 'outside_agreement:p5', kind: 'outside_agreement', source_id: 'p5', state: 'signed', paper_name: 'Credit terms letter', with_name: 'Haddad Engineering', ...off, facts: { status: 'signed', party_kind: 'none', signer_name: 'Noor Haddad' } }),
      row({ id: 'supply_house_agreement:p1', kind: 'supply_house_agreement', source_id: 'p1', state: 'waiting', paper_name: 'Mutual secrecy agreement', with_name: 'Tallgrass Supply Co.', ...off, facts: { status: 'sent', party_kind: 'supply_house', signer_name: 'Lena Park' } }),
    ]
    renderWithProviders(<DocumentsAgreementsTab />)
    const rows = await lines()
    expect(Array.from(rows[0]?.querySelectorAll('button') ?? []).map((b) => b.textContent)).toEqual(['Add to a list', 'Send again', 'Show the signing link'])
    expect(Array.from(rows[1]?.querySelectorAll('button') ?? []).map((b) => b.textContent)).toEqual(['Credit terms letter', 'Add to a list'])
    expect(Array.from(rows[2]?.querySelectorAll('button') ?? []).map((b) => b.textContent)).toEqual(['Send again', 'Show the signing link'])
    // The press opens the window on that paper, and once they are on a list the list reads again.
    const asksBefore = io.asks.length
    fireEvent.click(within(rows[0]!).getByRole('button', { name: /^Add to a list(,|$)/ }))
    expect((await screen.findByTestId('add-to-list-window')).textContent).toContain('p4')
    fireEvent.click(screen.getByRole('button', { name: 'fake add' }))
    expect(await screen.findByText('Noor Haddad is with Ridgeway Builders now.')).toBeTruthy()
    await waitFor(() => expect(io.asks.length).toBeGreaterThan(asksBefore))
    expect(screen.queryByTestId('add-to-list-window')).toBeNull()
  })

  it('a paper tied to a record from its own window reads the list again, and the window stops offering a list (finding 999)', async () => {
    const off = { job_id: null, job_name: null, job_hcp_number: null, job_click_number: null, job_address: null }
    io.rows = [
      row({ id: 'outside_agreement:p5', kind: 'outside_agreement', source_id: 'p5', state: 'signed', paper_name: 'Credit terms letter', with_name: 'Haddad Engineering', ...off, facts: { status: 'signed', party_kind: 'none', signer_name: 'Noor Haddad' } }),
    ]
    renderWithProviders(<DocumentsAgreementsTab />)
    const rows = await lines()
    fireEvent.click(within(rows[0]!).getByRole('button', { name: 'Credit terms letter' }))
    const record = await screen.findByTestId('signed-record-window')
    expect(record.getAttribute('data-offers-a-list')).toBe('yes')
    const asksBefore = io.asks.length
    fireEvent.click(within(record).getByRole('button', { name: 'fake tie' }))
    await waitFor(() => expect(io.asks.length).toBeGreaterThan(asksBefore))
    // The window stays open on the paper, with no Add to a list of its own any more.
    await waitFor(() => expect(screen.getByTestId('signed-record-window').getAttribute('data-offers-a-list')).toBe('no'))
    expect(screen.getByTestId('signed-record-window').textContent).toBe('p5')
  })

  it('only a paper that waits carries Send again and Show the signing link', async () => {
    io.rows = [signedPaper(), waitingPaper()]
    renderWithProviders(<DocumentsAgreementsTab />)
    const rows = await lines()
    expect(rows[0]?.querySelectorAll('button').length).toBe(1)
    expect(Array.from(rows[1]?.querySelectorAll('button') ?? []).map((b) => b.textContent)).toEqual(['Send again', 'Show the signing link'])
  })

  it('a waiting paper says nothing about reminders until one is set, and asks only for the staff and sub papers that wait', async () => {
    io.rows = [signedPaper(), waitingPaper(), row({ id: 'job_contract:c2', source_id: 'c2', state: 'waiting', facts: { status: 'sent' } })]
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    await waitFor(() => expect(io.reminderReads).toEqual([['d2']]))
    expect(screen.queryByTestId('documents-agreements-reminders')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Turn reminders off(,|$)/ })).toBeNull()
  })

  it('a paper with a reminder set counts what went, names the next day, and turns off on its line', async () => {
    io.rows = [waitingPaper()]
    io.reminderSwitch = true
    io.reminders = { d2: { status: 'sent', doc_type: 'agreement', person_name: 'Bryce Tolland', signer_email: 'bryce@example.com', reminders_enabled: true, reminder_count: 1, next_reminder_at: '2026-11-23T18:00:00Z' } }
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    expect((await screen.findByTestId('documents-agreements-reminders')).textContent).toBe('1 of 3 reminders sent · next Nov 23')
    const before = io.asks.length
    fireEvent.click(screen.getByRole('button', { name: /^Turn reminders off(,|$)/ }))
    await waitFor(() => expect(io.reminderWrites).toEqual([{ id: 'd2', turnOn: false }]))
    expect(await screen.findByText('Reminders are off for this paper. Bryce Tolland gets no more.')).toBeTruthy()
    await waitFor(() => expect(io.asks.length).toBe(before + 1))
  })

  it('a paper turned off reads so and turns on again, and a write that fails says why', async () => {
    io.rows = [waitingPaper()]
    io.reminderSwitch = true
    io.reminders = { d2: { status: 'sent', doc_type: 'agreement', person_name: 'Bryce Tolland', signer_email: 'bryce@example.com', reminders_enabled: false, reminder_count: 1, next_reminder_at: null } }
    io.reminderFail = new Error('The paper is no longer waiting on a signature. Read the list again.')
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    expect((await screen.findByTestId('documents-agreements-reminders')).textContent).toBe('Reminders off · 1 of 3 sent')
    fireEvent.click(screen.getByRole('button', { name: /^Turn reminders on(,|$)/ }))
    await waitFor(() => expect(io.reminderWrites).toEqual([{ id: 'd2', turnOn: true }]))
    expect(await screen.findByText('The paper is no longer waiting on a signature. Read the list again.')).toBeTruthy()
  })

  it('all three sent reads so with no press, and a paper with no address cannot be turned on', async () => {
    io.rows = [waitingPaper()]
    io.reminderSwitch = true
    io.reminders = { d2: { status: 'sent', doc_type: 'agreement', person_name: 'Bryce Tolland', signer_email: 'bryce@example.com', reminders_enabled: true, reminder_count: 3, next_reminder_at: null } }
    const view = renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    expect((await screen.findByTestId('documents-agreements-reminders')).textContent).toBe('All 3 reminders sent')
    expect(screen.queryByRole('button', { name: /Turn reminders/ })).toBeNull()
    view.unmount()
    io.reminders = { d2: { status: 'sent', doc_type: 'agreement', person_name: 'Bryce Tolland', signer_email: null, reminders_enabled: true, reminder_count: 0, next_reminder_at: null } }
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    expect((await screen.findByTestId('documents-agreements-reminders')).textContent).toBe('Reminders off')
    expect(screen.queryByRole('button', { name: /Turn reminders/ })).toBeNull()
  })

  it('each press of a line says its paper and who it is with, so two waiting papers read apart (finding 529)', async () => {
    // The NDA road's walk read three presses named Show the signing link, none naming its paper.
    const second = { ...waitingPaper(), id: 'partner_agreement:d3', source_id: 'd3', with_name: 'Marisol Vance' }
    io.rows = [waitingPaper(), second]
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    for (const press of ['Send again', 'Show the signing link']) {
      const bryce = screen.getByRole('button', { name: `${press}, Referral partner agreement with Bryce Tolland` })
      const marisol = screen.getByRole('button', { name: `${press}, Referral partner agreement with Marisol Vance` })
      expect(bryce).not.toBe(marisol)
      // The words on the press are as they were, and no press is left with the act alone for its name.
      expect(bryce.textContent).toBe(press)
      expect(screen.queryByRole('button', { name: press })).toBeNull()
    }
  })

  it('a paper whose link was only made by hand reads Made on its line, and its Send again is told it is the first email (findings 692 and 695)', async () => {
    io.rows = [{ ...waitingPaper(), at_day: '2026-11-30', facts: { status: 'sent', link_made_by_hand: true } }]
    renderWithProviders(<DocumentsAgreementsTab />)
    const [line] = await lines()
    expect(line?.textContent).toContain('Made Nov 30')
    expect(line?.textContent).not.toContain('Sent Nov 30')
    fireEvent.click(screen.getByRole('button', { name: /^Send again(,|$)/ }))
    expect((await screen.findByTestId('send-window')).getAttribute('data-first-email')).toBe('yes')
  })

  it('a paper that was emailed reads Sent, and its Send again is a send again', async () => {
    io.rows = [{ ...waitingPaper(), at_day: '2026-11-30' }]
    renderWithProviders(<DocumentsAgreementsTab />)
    const [line] = await lines()
    expect(line?.textContent).toContain('Sent Nov 30')
    fireEvent.click(screen.getByRole('button', { name: /^Send again(,|$)/ }))
    expect((await screen.findByTestId('send-window')).getAttribute('data-first-email')).toBe('no')
  })

  it('Send again opens the Send window on that paper, and the list reads again once it is sent', async () => {
    io.rows = [waitingPaper()]
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    const before = io.asks.length
    fireEvent.click(screen.getByRole('button', { name: /^Send again(,|$)/ }))
    expect((await screen.findByTestId('send-window')).textContent).toContain('again|d2|Bryce Tolland|Referral partner agreement|bryce@example.com')
    expect(io.facts).toEqual(['d2'])
    // Nothing is sent by opening the window.
    expect(io.sends).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'fake send' }))
    await waitFor(() => expect(screen.queryByTestId('send-window')).toBeNull())
    await waitFor(() => expect(io.asks.length).toBe(before + 1))
  })

  it('Send again hands the window the ask when the copy holds older words than the library, and nothing when it does not', async () => {
    io.rows = [waitingPaper()]
    io.wordingAsk = { docId: 'd2', source: { kind: 'book', appliedTemplateDocumentId: 'book-1', signingBodyHtml: '<p>Today’s placeholder words.</p>', signingBodyFormat: 'html', canonicalDocumentUrl: null } }
    const first = renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    fireEvent.click(screen.getByRole('button', { name: /^Send again(,|$)/ }))
    expect((await screen.findByTestId('send-window-wording')).textContent).toBe('asks d2 <p>Today’s placeholder words.</p>')
    // Opening the window writes no words and sends nothing: the press in the window does.
    expect(io.sends).toEqual([])
    first.unmount()

    io.wordingAsk = null
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    fireEvent.click(screen.getByRole('button', { name: /^Send again(,|$)/ }))
    expect((await screen.findByTestId('send-window-wording')).textContent).toBe('asks nothing')
  })

  it('Show the signing link asks first, makes the link with nothing emailed, and shows it in its window; closing reads again', async () => {
    io.rows = [waitingPaper()]
    io.linkViewedAt = '2026-11-20T15:00:00Z'
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    fireEvent.click(screen.getByRole('button', { name: /^Show the signing link(,|$)/ }))
    expect(await screen.findByText('This makes a new signing link for Referral partner agreement with Bryce Tolland, to copy or to show as a code. The link made before stops working. Nothing is emailed.')).toBeTruthy()
    // Nothing is read or made until the confirm's own press.
    expect(io.sends).toEqual([])
    expect(io.linkReads).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Make the link' }))
    const shown = await screen.findByTestId('signing-link-window')
    // The window gets the link, the paper, who it is with, and the opened stamp the row had before the link was made.
    expect(shown.textContent).toContain('https://x/contract/accept?t=new|d2|Referral partner agreement|Bryce Tolland|2026-11-20T15:00:00Z|Show the signing link')
    expect(io.linkReads).toEqual(['d2'])
    expect(io.sends).toEqual([{ documentId: 'd2', mode: 'link' }])
    const before = io.asks.length
    fireEvent.click(screen.getByRole('button', { name: 'fake signed' }))
    await waitFor(() => expect(io.asks.length).toBe(before + 1))
    fireEvent.click(screen.getByRole('button', { name: 'fake close' }))
    await waitFor(() => expect(screen.queryByTestId('signing-link-window')).toBeNull())
    await waitFor(() => expect(io.asks.length).toBe(before + 2))
  })

  it('Show the code again opens the link this tab kept, makes no link and ends none (finding 691)', async () => {
    io.rows = [waitingPaper()]
    io.linkViewedAt = '2026-11-20T15:00:00Z'
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    // A tab that made no link for this paper has no such press.
    expect(screen.queryByRole('button', { name: /^Show the code again(,|$)/ })).toBeNull()
    // The link is made once, and the window that shows it keeps it for the tab. The stand-in window keeps nothing, so the test does.
    fireEvent.click(screen.getByRole('button', { name: /^Show the signing link(,|$)/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Make the link' }))
    await screen.findByTestId('signing-link-window')
    keepSigningLink('d2', 'https://x/contract/accept?t=new')
    fireEvent.click(screen.getByRole('button', { name: 'fake close' }))
    await waitFor(() => expect(screen.queryByTestId('signing-link-window')).toBeNull())
    expect(io.sends).toEqual([{ documentId: 'd2', mode: 'link' }])
    fireEvent.click(await screen.findByRole('button', { name: /^Show the code again(,|$)/ }))
    const shown = await screen.findByTestId('signing-link-window')
    expect(shown.textContent).toContain('https://x/contract/accept?t=new|d2|Referral partner agreement|Bryce Tolland|2026-11-20T15:00:00Z|Show the signing link')
    expect(shown.getAttribute('data-again')).toBe('yes')
    expect(shown.getAttribute('data-again-label')).toBe('Show the code again')
    // No confirm was asked and no second link was made: the code just scanned still works.
    expect(io.sends).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Make the link' })).toBeNull()
  })

  it('Show the code again hands the window the stamp from before the link, so a paper opened on it reads Opened (finding 709)', async () => {
    io.rows = [waitingPaper()]
    // The tab made the link when the paper had never been opened, and kept that beside it. The signer opened it since.
    keepSigningLink('d2', 'https://x/contract/accept?t=new', null)
    io.linkViewedAt = '2026-11-30T20:15:00Z'
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    fireEvent.click(await screen.findByRole('button', { name: /^Show the code again(,|$)/ }))
    const shown = await screen.findByTestId('signing-link-window')
    // The stamp handed over is the one from before the link (none), not the row's stamp as it stands now.
    expect(shown.textContent).toContain('https://x/contract/accept?t=new|d2|Referral partner agreement|Bryce Tolland|null|Show the signing link')
    expect(shown.getAttribute('data-first-viewed')).toBe('2026-11-30T20:15:00Z')
    expect(io.sends).toHaveLength(0)
    dropSigningLink('d2')
  })

  it('a row that cannot be read before the link is made still shows the link, with no stamp', async () => {
    io.rows = [waitingPaper()]
    io.linkReadFail = new Error('offline')
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    fireEvent.click(screen.getByRole('button', { name: /^Show the signing link(,|$)/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Make the link' }))
    expect((await screen.findByTestId('signing-link-window')).textContent).toContain('|no stamp|')
    expect(io.sends).toEqual([{ documentId: 'd2', mode: 'link' }])
  })

  it('Cancel on the confirm makes no link, and a link that fails says why', async () => {
    io.rows = [waitingPaper()]
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    fireEvent.click(screen.getByRole('button', { name: /^Show the signing link(,|$)/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Make the link' })).toBeNull())
    expect(io.sends).toEqual([])
    io.sendFail = new Error('This document is already signed')
    fireEvent.click(screen.getByRole('button', { name: /^Show the signing link(,|$)/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Make the link' }))
    expect(await screen.findByText('This document is already signed')).toBeTruthy()
    expect(screen.queryByTestId('signing-link-window')).toBeNull()
  })

  it('Take back asks first, deletes the paper, says its link no longer works, and reads again', async () => {
    io.role = 'controller'
    io.rows = [partyPaper()]
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    const before = io.asks.length
    fireEvent.click(screen.getByRole('button', { name: /^Take back(,|$)/ }))
    expect(
      await screen.findByText('This deletes the copy of Mutual secrecy agreement that is with Tallgrass Supply Co. The signing link sent to Lena Park stops working. Nobody is emailed. It cannot be undone.'),
    ).toBeTruthy()
    // Nothing is deleted until the confirm's own press, which names the act.
    expect(io.takeBacks).toEqual([])
    const uploadReadsBefore = io.uploadReads
    fireEvent.click(screen.getByRole('button', { name: 'Take back the paper' }))
    expect(await screen.findByText('Mutual secrecy agreement was taken back from Tallgrass Supply Co. Its signing link no longer works.')).toBeTruthy()
    expect(io.takeBacks).toEqual(['p1'])
    // Uploaded documents counts the papers out on each document, so it reads again too (finding 984).
    await waitFor(() => expect(io.uploadReads).toBe(uploadReadsBefore + 1))
    await waitFor(() => expect(io.asks.length).toBe(before + 1))
  })

  it('Cancel on the confirm deletes nothing', async () => {
    io.role = 'controller'
    io.rows = [partyPaper()]
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    fireEvent.click(screen.getByRole('button', { name: /^Take back(,|$)/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Take back the paper' })).toBeNull())
    expect(io.takeBacks).toEqual([])
  })

  it('a paper signed a moment before the press is kept, and the office is told why', async () => {
    io.role = 'controller'
    io.rows = [partyPaper()]
    io.takeBackOutcome = { kind: 'signed-since' }
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    const before = io.asks.length
    fireEvent.click(screen.getByRole('button', { name: /^Take back(,|$)/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Take back the paper' }))
    expect(await screen.findByText('Mutual secrecy agreement was signed before it could be taken back. A signed paper is kept.')).toBeTruthy()
    // The list reads again, so the line says signed.
    await waitFor(() => expect(io.asks.length).toBe(before + 1))
  })

  it('a take-back the database refuses says its reason, and one the account may not make says so', async () => {
    io.role = 'controller'
    io.rows = [partyPaper()]
    io.takeBackFail = new Error('This account is in training and cannot change anything.')
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    fireEvent.click(screen.getByRole('button', { name: /^Take back(,|$)/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Take back the paper' }))
    expect(await screen.findByText('This account is in training and cannot change anything.')).toBeTruthy()
    io.takeBackFail = null
    io.takeBackOutcome = { kind: 'refused' }
    fireEvent.click(screen.getByRole('button', { name: /^Take back(,|$)/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Take back the paper' }))
    expect(await screen.findByText('Mutual secrecy agreement was not taken back. Your account cannot delete a paper.')).toBeTruthy()
  })

  it('a trade company’s own paper is taken back through its function, and a paper GC mode is waiting on says so', async () => {
    const off = { job_id: null, job_name: null, job_hcp_number: null, job_click_number: null, job_address: null }
    io.role = 'controller'
    io.rows = [row({ id: 'company_agreement:g1', kind: 'company_agreement', source_id: 'g1', state: 'waiting', paper_name: 'Trade agreement', with_name: 'Juniper Mechanical LLC', ...off, facts: { status: 'sent', signer_name: 'Pat Sample' } })]
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    fireEvent.click(screen.getByRole('button', { name: /^Take back(,|$)/ }))
    expect(
      await screen.findByText('This deletes the copy of Trade agreement that is with Juniper Mechanical LLC. The signing link sent to Pat Sample stops working. Nobody is emailed. It cannot be undone.'),
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Take back the paper' }))
    expect(await screen.findByText('Trade agreement was taken back from Juniper Mechanical LLC. Its signing link no longer works.')).toBeTruthy()
    expect(io.takeBacks).toEqual(['company:g1'])

    // The function's refusal is the office's to read, in its own words.
    io.takeBackFail = new Error('Trade agreement stays with Juniper Mechanical LLC, since GC mode asked for it by Nov 30. It is GC mode’s paper to chase.')
    fireEvent.click(screen.getByRole('button', { name: /^Take back(,|$)/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Take back the paper' }))
    expect(await screen.findByText('Trade agreement stays with Juniper Mechanical LLC, since GC mode asked for it by Nov 30. It is GC mode’s paper to chase.')).toBeTruthy()
  })

  it('only an unsigned paper of an outside party or a trade company carries Take back: not a signed one, a job’s or a teammate’s', async () => {
    const off = { job_id: null, job_name: null, job_hcp_number: null, job_click_number: null, job_address: null }
    io.role = 'dev'
    io.rows = [
      partyPaper(),
      partyPaper({ id: 'customer_agreement:p2', kind: 'customer_agreement', source_id: 'p2', state: 'signed', facts: { status: 'signed', party_kind: 'customer', signer_name: 'Dana Ruiz' } }),
      partyPaper({ id: 'customer_agreement:p3', kind: 'customer_agreement', source_id: 'p3', job_id: 'j9', job_name: 'Ridgeway tower', facts: { status: 'sent', party_kind: 'customer', signer_name: 'Dana Ruiz' } }),
      waitingPaper(),
      row({ id: 'company_agreement:g1', kind: 'company_agreement', source_id: 'g1', state: 'waiting', paper_name: 'Trade agreement', with_name: 'Juniper Mechanical LLC', ...off, facts: { status: 'sent' } }),
    ]
    renderWithProviders(<DocumentsAgreementsTab />)
    const rows = await lines()
    const hasTakeBack = rows.map((r) => within(r).queryByRole('button', { name: /^Take back(,|$)/ }) != null)
    expect(hasTakeBack).toEqual([true, false, false, false, true])
  })

  it('Take back is a dev’s and the controller’s: an assistant and the leader send again and copy a link, and delete nothing', async () => {
    io.rows = [partyPaper()]
    for (const role of ['assistant', 'master_technician']) {
      io.role = role
      renderWithProviders(<DocumentsAgreementsTab />)
      const rows = await lines()
      expect(Array.from(rows[0]?.querySelectorAll('button') ?? []).map((b) => b.textContent)).toEqual(['Send again', 'Show the signing link'])
      cleanup()
    }
    for (const role of ['controller', 'dev']) {
      io.role = role
      renderWithProviders(<DocumentsAgreementsTab />)
      const rows = await lines()
      expect(Array.from(rows[0]?.querySelectorAll('button') ?? []).map((b) => b.textContent)).toEqual(['Send again', 'Show the signing link', 'Take back'])
      cleanup()
    }
  })

  it('a paper that was made and never sent reads not sent, says its kind, and carries Send, then Take back for the controller', async () => {
    io.role = 'controller'
    io.notSent = 2
    io.rows = [
      partyPaper({ id: 'supply_house_agreement:p7', source_id: 'p7', state: 'not_sent', paper_name: 'Request for taxpayer number', at_day: '2026-11-21', facts: { status: 'unsent', party_kind: 'supply_house', doc_type: 'w9' } }),
      partyPaper({ id: 'outside_agreement:p8', kind: 'outside_agreement', source_id: 'p8', state: 'not_sent', with_name: 'Haddad Engineering', at_day: '2026-11-20', facts: { status: 'unsent', party_kind: 'none', doc_type: 'agreement' } }),
    ]
    renderWithProviders(<DocumentsAgreementsTab />)
    const rows = await lines()
    expect(rows.map((r) => r.textContent)).toEqual([
      'Supply houseW-9Request for taxpayer numberWith Tallgrass Supply Conot sentMade Nov 21SendTake back',
      'Not on a listMutual secrecy agreementWith Haddad Engineeringnot sentMade Nov 20Add to a listSendTake back',
    ])
    // Its name is words: a paper that was never sent has no record to open.
    expect(Array.from(rows[0]?.querySelectorAll('button') ?? []).map((b) => b.textContent)).toEqual(['Send', 'Take back'])
    // Send opens the Send window on that paper, for a first send, and the list reads again once it is sent.
    const before = io.asks.length
    fireEvent.click(within(rows[0]!).getByRole('button', { name: /^Send(,|$)/ }))
    expect((await screen.findByTestId('send-window')).textContent).toContain('first|p7|')
    expect(io.facts).toEqual(['p7'])
    fireEvent.click(screen.getByRole('button', { name: 'fake send' }))
    await waitFor(() => expect(io.asks.length).toBe(before + 1))
    expect(screen.queryByTestId('send-window')).toBeNull()
  })

  it('Upload a document stands beside Contract library for the office’s four roles, with their list over the ledger', async () => {
    // Punch list #453: the person's pick of 2026-11-29. An estimator reads the tab and has neither.
    for (const role of ['dev', 'master_technician', 'assistant', 'controller']) {
      io.role = role
      const r = renderWithProviders(<DocumentsAgreementsTab />)
      await screen.findByRole('button', { name: 'Contract library' })
      expect(screen.getByRole('button', { name: 'Upload a document' }), role).toBeTruthy()
      // With nothing uploaded the list draws nothing.
      expect(screen.queryByTestId('uploaded-documents')).toBeNull()
      r.unmount()
    }
    io.role = 'assistant'
    io.uploaded = [{ id: 'f1', name: 'Site access agreement', status: 'draft', doc_type: 'agreement', page_count: 1, created_at: '2026-11-28T18:00:00Z', schema: { version: 1, pages: [{ width: 612, height: 792 }], boxes: [], groups: [], oneOfs: [], upload: { file: 'a.pdf', kind: 'pdf' } } }]
    const second = renderWithProviders(<DocumentsAgreementsTab />)
    expect(await screen.findByRole('region', { name: 'Uploaded documents' })).toBeTruthy()
    second.unmount()
    io.role = 'estimator'
    const third = renderWithProviders(<DocumentsAgreementsTab />)
    await screen.findByRole('button', { name: /Find by site/ })
    expect(screen.queryByRole('button', { name: 'Upload a document' })).toBeNull()
    expect(screen.queryByTestId('uploaded-documents')).toBeNull()
    third.unmount()
    io.uploaded = []
  })

  it('Take back on a paper that was never sent says nobody holds a link', async () => {
    io.role = 'dev'
    io.notSent = 1
    io.rows = [partyPaper({ id: 'supply_house_agreement:p7', source_id: 'p7', state: 'not_sent', facts: { status: 'unsent', party_kind: 'supply_house' } })]
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    fireEvent.click(screen.getByRole('button', { name: /^Take back(,|$)/ }))
    expect(await screen.findByText('This deletes the copy of Mutual secrecy agreement made for Tallgrass Supply Co. It was never sent, so nobody holds a link. It cannot be undone.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Take back the paper' }))
    expect(await screen.findByText('Mutual secrecy agreement was taken back. It was never sent.')).toBeTruthy()
    expect(io.takeBacks).toEqual(['p7'])
  })

  it('the Not sent chip shows while a paper is not sent, carries the count, and asks for that state', async () => {
    io.rows = [waitingPaper()]
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    // Nothing is unsent: no chip.
    expect(screen.queryByRole('button', { name: /^Not sent/ })).toBeNull()
    expect(io.notSentCounts).toEqual(['all'])
    cleanup()
    io.notSent = 2
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    const chip = await screen.findByRole('button', { name: 'Not sent · 2' })
    fireEvent.click(chip)
    await waitFor(() => expect(lastAsk()).toMatchObject({ state: 'not_sent' }))
    // The chip stays while it is the one picked, also once the last unsent paper is sent or taken back.
    expect(screen.getByRole('button', { name: 'Not sent · 2' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('a count that cannot be read draws no Not sent chip, and the list is as it was', async () => {
    io.notSent = null
    io.rows = [waitingPaper()]
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    expect(screen.queryByRole('button', { name: /^Not sent/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Sent and signed' })).toBeTruthy()
  })

  it('an assistant sends a paper that was never sent and takes none back', async () => {
    io.notSent = 1
    io.rows = [partyPaper({ id: 'supply_house_agreement:p7', source_id: 'p7', state: 'not_sent', facts: { status: 'unsent', party_kind: 'supply_house' } })]
    renderWithProviders(<DocumentsAgreementsTab />)
    const rows = await lines()
    expect(Array.from(rows[0]?.querySelectorAll('button') ?? []).map((b) => b.textContent)).toEqual(['Send'])
  })

  it('a work order opens its window on the job, and one with no job is not a press', async () => {
    io.rows = [
      row({ id: 'work_order:w1', kind: 'work_order', source_id: 'w1', paper_name: 'WO-2418-01', with_name: 'Tall Pine Excavating', state: 'waiting', facts: { status: 'offered', offered_at: '2026-11-05T15:00:00Z' } }),
      row({ id: 'work_order:w2', kind: 'work_order', source_id: 'w2', paper_name: 'WO-2360-02', with_name: 'Granite Core Drilling', state: 'ended', job_id: null, job_name: null, job_hcp_number: null, facts: { status: 'declined' } }),
    ]
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    expect(screen.queryByRole('button', { name: 'WO-2360-02' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'WO-2418-01' }))
    expect((await screen.findByTestId('work-order-window')).textContent).toBe('j1|w1')
  })

  it('a GC project’s paper names its project and is a link to GC mode', async () => {
    io.rows = [
      row({ id: 'sow:s1', kind: 'sow', source_id: 's1', state: 'waiting', paper_name: 'Statement of work · Electrical', with_name: 'Brightline Electric', job_id: null, job_hcp_number: null, job_click_number: null, job_name: 'Westfield Clinic', job_address: null, at_day: '2026-09-24', facts: { status: 'sent', sent_on: '2026-09-24' } }),
    ]
    renderWithProviders(<DocumentsAgreementsTab />)
    const rows = await lines()
    expect(rows[0]?.textContent).toBe('Statement of workStatement of work · ElectricalWith Brightline Electric · Westfield Clinicwaiting on their signatureSent Sep 24')
    expect(screen.getByRole('link', { name: 'Statement of work · Electrical' }).getAttribute('href')).toBe('/gc')
    // The project is not a job, so its name is words and not a link to a job.
    expect(screen.queryByRole('link', { name: 'Westfield Clinic' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'GC projects' }))
    await waitFor(() => expect(lastAsk()).toEqual({ kind: 'gc', state: 'live', typed: '', limit: 100 }))
  })

  it('under the Search tab draws no box and no chips, stays quiet until two letters, then asks every state for the words it is handed', async () => {
    const view = renderWithProviders(<DocumentsAgreementsTab embedSearch="" />)
    expect(screen.getByTestId('documents-agreements-embed-hint').textContent).toBe('Results appear when you type a search above.')
    expect(screen.queryByLabelText('Find an agreement')).toBeNull()
    expect(io.asks).toEqual([])
    io.rows = [row({})]
    view.rerender(<DocumentsAgreementsTab embedSearch="pierce" />)
    await lines()
    // Every kind and every state: a search must find a voided paper too. No chips and no doors line under Search.
    expect(lastAsk()).toEqual({ kind: 'all', state: 'any', typed: 'pierce', limit: 100 })
    expect(io.counts).toEqual([])
    expect(screen.queryByRole('group', { name: 'Kind of agreement' })).toBeNull()
    expect(screen.queryByRole('group', { name: 'State' })).toBeNull()
    expect(screen.queryByTestId('documents-agreements-doors')).toBeNull()
    // Send a paper belongs to the tab, beside its own box: the Search tab has neither.
    expect(screen.queryByRole('button', { name: 'Send a paper' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Contract library' })).toBeNull()
  })

  it('stands the bar’s presses and its find box one height on a line: the box and the group of presses stretch on the bar, and each press in its group (finding 727)', async () => {
    renderWithProviders(<DocumentsAgreementsTab />)
    await screen.findByTestId('documents-agreements-empty')
    const bar = screen.getByTestId('documents-agreements-bar')
    expect(bar.style.alignItems).toBe('stretch')
    // The presses are one group since v2.9296, so the group is the bar's own child and stretches its presses itself.
    const group = screen.getByTestId('documents-agreements-bar-presses')
    expect(group.parentElement).toBe(bar)
    expect(group.style.alignItems).toBe('stretch')
    for (const name of ['Send a paper', 'Show a signing code', 'Contract library']) expect(screen.getByRole('button', { name }).parentElement, name).toBe(group)
    expect(screen.getByLabelText('Find an agreement').parentElement).toBe(bar)
    // Nothing pins a press to a height of its own at a desk, which would stop the stretch.
    for (const name of ['Send a paper', 'Show a signing code', 'Contract library']) expect(screen.getByRole('button', { name }).style.height, name).toBe('')
  })

  it('a desk’s bar draws Send a paper in words and the other presses as icons, each found by its name (v2.9296)', async () => {
    const onFindByAddress = vi.fn()
    io.role = 'dev'
    renderWithProviders(<DocumentsAgreementsTab onFindByAddress={onFindByAddress} />)
    await screen.findByTestId('documents-agreements-empty')
    const group = screen.getByTestId('documents-agreements-bar-presses')
    const names = Array.from(group.querySelectorAll('button')).map((b) => b.getAttribute('aria-label') ?? b.textContent)
    // Send a paper stands first after the find box, in words. The five after it are icons, in the order of the pick.
    expect(names).toEqual(['Send a paper', 'Show a signing code', 'Contract library', 'Upload a document', 'Find by site…', 'Find by address…'])
    const send = screen.getByRole('button', { name: 'Send a paper' })
    expect(send.textContent).toBe('Send a paper')
    expect(send.className).not.toContain('iconPress')
    for (const name of ['Show a signing code', 'Contract library', 'Upload a document', 'Find by site…', 'Find by address…']) {
      const press = screen.getByRole('button', { name })
      expect(press.className, name).toBe('iconPress')
      expect(press.getAttribute('data-size'), name).toBe('bar')
      // The name hangs under the icon on hover and on keyboard focus. The drawing is silent.
      expect(press.querySelector('.iconPressTip')!.firstChild!.textContent, name).toBe(name)
      expect(press.querySelector('svg')!.getAttribute('aria-hidden'), name).toBe('true')
      expect(press.hasAttribute('title'), name).toBe(false)
    }
    expect(screen.getByTestId('agreements-signing-code')).toBe(screen.getByRole('button', { name: 'Show a signing code' }))
    // A pin and a house are near in meaning, so each says under its name what it finds, to a screen reader too.
    const describes = (name: string) => document.getElementById(screen.getByRole('button', { name }).getAttribute('aria-describedby')!)!.textContent
    expect(describes('Find by site…')).toBe('The papers for one site and its development.')
    expect(describes('Find by address…')).toBe('Everything filed at one address.')
    // The two at the bar's end hang their labels from their own end, so none runs past the page.
    expect(screen.getByRole('button', { name: 'Find by site…' }).getAttribute('data-tip-side')).toBe('end')
    expect(screen.getByRole('button', { name: 'Find by address…' }).getAttribute('data-tip-side')).toBe('end')
    // Find by address… opens the page's own picker: the tab only asks for it.
    expect(onFindByAddress).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Find by address…' }))
    expect(onFindByAddress).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('the presses are one group that wraps under the find box whole, and the box keeps a floor (v2.9296)', async () => {
    renderWithProviders(<DocumentsAgreementsTab />)
    await screen.findByTestId('documents-agreements-empty')
    const bar = screen.getByTestId('documents-agreements-bar')
    const group = screen.getByTestId('documents-agreements-bar-presses')
    // The bar wraps, the group never does: in a narrow window the group goes under the box in one row.
    expect(bar.style.flexWrap).toBe('wrap')
    expect(group.style.flexWrap).toBe('nowrap')
    expect(group.style.flex).toBe('0 0 auto')
    expect(Array.from(bar.children)).toEqual([screen.getByLabelText('Find an agreement'), group])
    // The box's floor decides where the fold comes. It gives the box the row when the group no longer fits beside it.
    const box = screen.getByLabelText('Find an agreement')
    expect(box.style.flex).toBe('1 1 27rem')
    expect(box.style.minWidth).toBe('0')
    // With nobody handing it the page's picker, the tab draws no Find by address…, and Find by site… is the last.
    expect(screen.queryByRole('button', { name: 'Find by address…' })).toBeNull()
    expect(group.lastElementChild).toBe(screen.getByRole('button', { name: 'Find by site…' }))
  })

  it('Sort stands at the end of the State row at a desk, and the kinds keep their own row (v2.9296)', async () => {
    renderWithProviders(<DocumentsAgreementsTab />)
    await screen.findByTestId('documents-agreements-empty')
    const row = screen.getByTestId('documents-agreements-state-row')
    const state = screen.getByRole('group', { name: 'State' })
    const sort = screen.getByTestId('documents-address-sort')
    expect(Array.from(row.children)).toEqual([state, sort])
    // Sort is pushed to the row's end, and it wraps under the chips by itself in a narrow window.
    expect(row.style.justifyContent).toBe('space-between')
    expect(row.style.flexWrap).toBe('wrap')
    const kinds = screen.getByRole('group', { name: 'Kind of agreement' })
    expect(row.contains(kinds)).toBe(false)
    expect(kinds.nextElementSibling).toBe(row)
    // The sort still sorts.
    fireEvent.click(within(sort).getByRole('button', { name: 'By address' }))
    expect(within(sort).getByRole('button', { name: 'By address' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('Send a paper and Contract library sit beside the find box, and the library opens in place', async () => {
    renderWithProviders(<DocumentsAgreementsTab />)
    await screen.findByTestId('documents-agreements-empty')
    const row = screen.getByLabelText('Find an agreement').parentElement
    expect(row?.contains(screen.getByRole('button', { name: 'Send a paper' }))).toBe(true)
    // Punch list #458: the code anyone at the table can use has its press on the same bar, and opens nothing by itself.
    expect(row?.contains(screen.getByRole('button', { name: 'Show a signing code' }))).toBe(true)
    expect(screen.queryByRole('dialog', { name: 'Signing code' })).toBeNull()
    expect(screen.queryByTestId('contract-library')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Contract library' }))
    expect((await screen.findByTestId('contract-library')).textContent).toContain('open')
    fireEvent.click(screen.getByRole('button', { name: 'fake close' }))
    await waitFor(() => expect(screen.queryByTestId('contract-library')).toBeNull())
  })
})

describe('DocumentsAgreementsTab · the presses on a phone', () => {
  const off = { job_id: null, job_name: null, job_hcp_number: null, job_click_number: null, job_address: null }
  /** A signed contract (its name a press, its job a link), a waiting partner paper (its name a link, two acts), and a supply house's paper a dev can take back. */
  const rows = () => [
    row({}),
    row({ id: 'partner_agreement:d2', kind: 'partner_agreement', source_id: 'd2', state: 'waiting', paper_name: 'Referral partner agreement', with_name: 'Bryce Tolland', ...off, facts: { status: 'sent' } }),
    row({ id: 'supply_house_agreement:p1', kind: 'supply_house_agreement', source_id: 'p1', state: 'waiting', paper_name: 'Mutual secrecy agreement', with_name: 'Tallgrass Supply Co.', ...off, facts: { status: 'sent', party_kind: 'supply_house', signer_name: 'Lena Park' } }),
  ]
  /** Every press the tab draws itself: Send a paper is its own file's, and is faked here. */
  const presses = () => {
    const tab = screen.getByRole('region', { name: 'Agreements' })
    const buttons = Array.from(tab.querySelectorAll('button')).filter((b) => b.textContent !== 'Send a paper')
    return [...buttons, screen.getByRole('link', { name: 'Referral partner agreement' }), screen.getByLabelText('Find an agreement')]
  }

  it('stands every press 44 px tall at a phone width: a name, an act, a chip, the find box, Contract library and Show more', async () => {
    stubPhoneWidth(true)
    io.role = 'dev'
    io.more = true
    io.rows = rows()
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    const all = presses()
    // A phone's header (the owner's go of 2026-12-01): the filters press, More and Change stand in the page, and the
    // chips and Contract library stand one tap away.
    expect(all.map((el) => el.textContent || el.getAttribute('aria-label'))).toEqual(
      expect.arrayContaining(['Filters', 'More', 'Change', 'Residential plumbing contract', 'Referral partner agreement', 'Send again', 'Show the signing link', 'Take back', 'Show more', 'Find an agreement']),
    )
    for (const el of all) expect(`${el.textContent || el.getAttribute('aria-label')}: ${el.style.minHeight}`).toMatch(/: 44px$/)
    expect(all.map((el) => el.textContent)).not.toEqual(expect.arrayContaining(['Contract library']))
    // The one line over the list says what it shows, and the list's own count line is not drawn twice.
    expect(screen.getByTestId('documents-agreements-line').textContent).toMatch(/agreements? · Sent and signed · Newest firstChange$/)
    expect(screen.queryByTestId('documents-agreements-count')).toBeNull()
    // The filters press opens the one sheet with every chip, each a fingertip tall. A pick shows on the press.
    fireEvent.click(screen.getByTestId('documents-agreements-filters'))
    const sheet = screen.getByRole('dialog', { name: 'What the list shows' })
    const chips = Array.from(sheet.querySelectorAll<HTMLElement>('[role="group"] button'))
    expect(chips.map((el) => el.textContent)).toEqual(expect.arrayContaining(['All', 'Job contracts', 'Warranties', 'Sent and signed', 'Signed', 'Newest first', 'By address']))
    for (const el of chips) expect(`${el.textContent}: ${el.style.minHeight}`).toMatch(/: 44px$/)
    fireEvent.click(within(sheet).getByRole('button', { name: 'Signed' }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('dialog', { name: 'What the list shows' })).toBeNull()
    expect(screen.getByTestId('documents-agreements-filters').textContent).toBe('Filters · 1')
    expect(screen.getByRole('button', { name: 'Filters, 1 on' })).toBeTruthy()
    await waitFor(() => expect(screen.getByTestId('documents-agreements-line').textContent).toMatch(/· Signed · Newest firstChange$/))
    // Change opens the same sheet.
    fireEvent.click(screen.getByRole('button', { name: 'Change' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'What the list shows' })).getByRole('button', { name: 'Sent and signed' }))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'What the list shows' })).toBeNull()
    await lines()
    // More holds the quiet presses: Contract library and Find by site… here, each a fingertip tall.
    fireEvent.click(screen.getByTestId('documents-agreements-more'))
    const more = screen.getByRole('dialog', { name: 'More for agreements' })
    expect(Array.from(more.querySelectorAll('button')).map((el) => el.textContent)).toEqual(expect.arrayContaining(['Contract library', 'Find by site…']))
    for (const el of Array.from(more.querySelectorAll<HTMLElement>('button')).filter((el) => el.textContent !== '×')) expect(`${el.textContent}: ${el.style.minHeight}`).toMatch(/: 44px$/)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'More for agreements' })).toBeNull()
    // A name's words sit in the middle of the press, as a button's and as a link's.
    expect(screen.getByRole('button', { name: 'Residential plumbing contract' }).style.display).toBe('inline-flex')
    expect(screen.getByRole('link', { name: 'Referral partner agreement' }).style.display).toBe('inline-flex')
    // A job's name inside the sentence stays the height of its words: growing it is a layout call (v2.8430's fragment).
    expect(screen.getByRole('link', { name: /^J2418/ }).style.minHeight).toBe('')
  })

  it('a phone’s sheets keep the title’s gutter, take the cursor and hand it back, and More closes on Upload a document (findings 772 to 774)', async () => {
    stubPhoneWidth(true)
    io.role = 'dev'
    io.rows = rows()
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    // Finding 774: the cursor moves onto the sheet's title. It stood on the press behind the sheet.
    const filtersPress = screen.getByTestId('documents-agreements-filters')
    fireEvent.click(filtersPress)
    const sheet = screen.getByRole('dialog', { name: 'What the list shows' })
    expect(document.activeElement?.tagName).toBe('H2')
    expect(sheet.contains(document.activeElement)).toBe(true)
    // Finding 773: the body stands in from the screen's edge as far as the title does.
    expect(within(sheet).getByTestId('documents-agreements-sheet-body').style.padding).toBe('0.75rem 1rem')
    // Done hands the cursor back to the press that opened the sheet. It rested on no press.
    fireEvent.click(within(sheet).getByRole('button', { name: 'Done' }))
    expect(document.activeElement).toBe(filtersPress)
    // Change opens the same sheet, and Escape hands the cursor back to Change.
    const change = screen.getByRole('button', { name: 'Change' })
    fireEvent.click(change)
    expect(screen.getByRole('dialog', { name: 'What the list shows' }).contains(document.activeElement)).toBe(true)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(document.activeElement).toBe(change)
    // More takes the cursor the same way, with the same gutter.
    const morePress = screen.getByTestId('documents-agreements-more')
    fireEvent.click(morePress)
    const more = screen.getByRole('dialog', { name: 'More for agreements' })
    expect(document.activeElement?.tagName).toBe('H2')
    expect(more.contains(document.activeElement)).toBe(true)
    expect(within(more).getByTestId('documents-agreements-sheet-body').style.padding).toBe('0.75rem 1rem')
    // Finding 772: Upload a document closes More, and its window opens alone. It opened inside the sheet.
    fireEvent.click(within(more).getByRole('button', { name: 'Upload a document' }))
    expect(screen.queryByRole('dialog', { name: 'More for agreements' })).toBeNull()
    const upload = screen.getByRole('dialog', { name: 'Upload a document' })
    expect(document.activeElement).toBe(morePress)
    fireEvent.click(within(upload).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    // The press opens the window again: each press is a new ask.
    fireEvent.click(morePress)
    fireEvent.click(screen.getByRole('button', { name: 'Upload a document' }))
    expect(screen.getByRole('dialog', { name: 'Upload a document' })).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: 'More for agreements' })).toBeNull()
  })

  it('a phone’s header is as it was: no icon press, and Find by address… in words under More (v2.9296)', async () => {
    stubPhoneWidth(true)
    io.role = 'dev'
    io.rows = rows()
    const onFindByAddress = vi.fn()
    renderWithProviders(<DocumentsAgreementsTab onFindByAddress={onFindByAddress} />)
    await lines()
    const tab = screen.getByRole('region', { name: 'Agreements' })
    // The icons are a desk's. A phone keeps its three rows: the find box with Filters, Send a paper with Code and More, and the line.
    expect(tab.querySelector('.iconPress')).toBeNull()
    expect(screen.queryByTestId('documents-agreements-bar-presses')).toBeNull()
    expect(screen.queryByTestId('documents-agreements-state-row')).toBeNull()
    expect(Array.from(screen.getByTestId('documents-agreements-bar').children).map((el) => el.textContent || el.getAttribute('aria-label'))).toEqual(['Find an agreement', 'Filters'])
    expect(Array.from(screen.getByTestId('documents-agreements-presses').querySelectorAll('button')).map((el) => el.textContent)).toEqual(['Send a paper', 'Code', 'More'])
    expect(screen.getByTestId('agreements-signing-code').getAttribute('aria-label')).toBe('Show a signing code')
    // More holds the quiet presses in words, Find by address… among them, and its press opens the page's picker.
    fireEvent.click(screen.getByTestId('documents-agreements-more'))
    const more = screen.getByRole('dialog', { name: 'More for agreements' })
    expect(Array.from(more.querySelectorAll('button')).map((el) => el.textContent).filter((t) => t !== '×')).toEqual(['Contract library', 'Upload a document', 'Find by address…', 'Find by site…'])
    fireEvent.click(within(more).getByRole('button', { name: 'Find by address…' }))
    expect(onFindByAddress).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog', { name: 'More for agreements' })).toBeNull()
    // The sheet of filters keeps its three groups one under another.
    fireEvent.click(screen.getByTestId('documents-agreements-filters'))
    const body = within(screen.getByRole('dialog', { name: 'What the list shows' })).getByTestId('documents-agreements-sheet-body')
    expect(Array.from(body.children).map((el) => el.getAttribute('aria-label') ?? el.textContent)).toEqual(['Kind of agreement', 'State', 'Sort', 'Done'])
  })

  it('a desk draws Upload a document’s own press in the bar, as it was', async () => {
    stubPhoneWidth(false)
    io.role = 'dev'
    io.rows = rows()
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    fireEvent.click(screen.getByRole('button', { name: 'Upload a document' }))
    expect(screen.getByRole('dialog', { name: 'Upload a document' })).toBeTruthy()
  })

  it('adds no floor at a desk width: the look there is as it was', async () => {
    stubPhoneWidth(false)
    io.role = 'dev'
    io.more = true
    io.rows = rows()
    renderWithProviders(<DocumentsAgreementsTab />)
    await lines()
    for (const el of presses()) expect(`${el.textContent || el.getAttribute('aria-label')}: ${el.style.minHeight}`).toMatch(/: $/)
    expect(screen.getByRole('button', { name: 'Residential plumbing contract' }).style.display).toBe('')
    expect(screen.getByRole('link', { name: 'Referral partner agreement' }).style.display).toBe('inline')
  })
})
