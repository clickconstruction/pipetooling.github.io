// @vitest-environment jsdom
/**
 * Render smoke for the job window's Documents tab (v2.4491): the job's saved pay applications
 * with the link to each sent file, the row's Open handing the AIA window that application, New
 * application handing it none, the list reloading when the window closes, and the job's folders.
 * Since v2.4495 the tab also lists the job's bills and test reports, and since v2.4496 its
 * contract and lien paper.
 *
 * No read here leaves the test. Every section that reads on mount has its read faked below, and the
 * run's `fetch` is a spy that refuses: a call that still goes out fails the test that made it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { makeInvoice, makeJob, renderWithProviders } from '../../test/renderSmokeMocks'
import type { SiteSecrecyRow } from '../../lib/addresses/siteSecrecy'
import type { TestReportDocumentRow } from '../../lib/jobsDocuments/testReportDocumentRow'
import type { JobContractRow } from '../../lib/jobs/jobContractLifecycle'
import type { JobLienPaper } from '../../lib/jobs/jobLienPaperRows'
import type { SentCopy } from '../../lib/sent/sentCopies'
import type { ChargeStatementRow } from '../../lib/charges/chargeStatementsIo'
import type { MaterialLineInput } from '../../lib/charges/materialsCharged'
import { type JobPapersRoster, parseJobPapersRoster } from '../../lib/jobs/jobPapers'
import type { JobPlansRead } from '../../lib/plans/planSetsIo'
import type { PlanPartRow, PlanSetRow } from '../../lib/plans/planSets'
import type { JobFolderFilesRead } from '../../lib/jobs/jobFolderFiles'
import type { JobPhotosRead } from '../../lib/photos/jobPhotos'
import { payApplicationSnapshot } from '../../lib/aiaPayApplicationHistory'
import { PAINTED_MAP_DOCUMENT_WORDS } from '../../lib/paintedMap/paintedMapDocuments'
import { announceSentCopy } from '../../lib/sent/sentCopyEvents'
import { JobWindowDocumentsTab } from './JobWindowDocumentsTab'
import { payApplicationWriteFromForm, savedPayApplicationFromRow, type PayApplicationRow, type SavedPayApplication } from '../../lib/aiaPayApplications'
import { moneyText } from '../../test/moneyText'

let onJob: SavedPayApplication[] = []
const loadSpy = vi.fn((_jobId: string) => Promise.resolve(onJob))
let deletedOnJob: SavedPayApplication[] = []
// Put it back (#92): the row moves from the deleted list to the live one.
const restoreSpy = vi.fn((app: SavedPayApplication) => {
  deletedOnJob = deletedOnJob.filter((a) => a.id !== app.id)
  onJob = [...onJob, { ...app, deletedAt: null, deletedByName: '' }]
  return Promise.resolve()
})
// The papers of the job's site are their own file's to test: here the section reads nothing and draws nothing.
// Secrecy on this site (punch list #439, piece 4c): the block's first read. `'not-there'` is a database before its
// migration, where the block draws nothing, which is how every other case here leaves it.
let secrecyLive: SiteSecrecyRow | null | 'not-there' = 'not-there'
const secrecyReadSpy = vi.fn((_site: unknown) => Promise.resolve(secrecyLive))
vi.mock('../../lib/addresses/siteSecrecyIo', () => ({
  supabaseSiteSecrecyIo: { readLive: (site: unknown) => secrecyReadSpy(site), readCounts: () => Promise.resolve({ jobs: 2, signed: 1 }) },
}))
vi.mock('../../hooks/useSitePapers', () => ({ useSitePapers: () => ({ rows: [], answers: [], failure: null, reading: false, retry: () => {} }) }))
// Printed signing codes (punch list #458, step 8) has its own tests. Here the site has none, and nothing is read.
vi.mock('../../hooks/usePrintCodes', () => ({ usePrintCodes: () => ({ read: null, atMs: 0, failure: null, reading: false, retry: () => {} }) }))
// A lone job's ask reads the site's jobs and bids only at the press (punch list #439): here it must never be asked.
const addressReachSpy = vi.fn((_address: string) => Promise.resolve({ jobs: [], bidIds: [] }))
vi.mock('../../lib/addresses/addressReachIo', () => ({ readAddressReach: (address: string) => addressReachSpy(address) }))
vi.mock('../../lib/aiaPayApplicationsIo', () => ({
  PayApplicationNumberTaken: class extends Error {},
  loadPayApplications: (jobId: string) => loadSpy(jobId),
  loadDeletedPayApplications: () => Promise.resolve(deletedOnJob),
  restorePayApplication: (app: SavedPayApplication) => restoreSpy(app),
}))

// Test reports: the rows the tab is given, the PDF link, and the Test report window's opener.
let reports: TestReportDocumentRow[] = []
const signedUrlSpy = vi.fn((path: string) => Promise.resolve(`https://files.example/${path}`))
vi.mock('../../lib/jobs/testReportDocumentOpen', () => ({
  loadJobTestReportRows: () => Promise.resolve(reports),
  testReportPdfSignedUrl: (path: string) => signedUrlSpy(path),
}))
const externalSpy = vi.fn((_url: string) => undefined)
vi.mock('../../lib/openInExternalBrowser', () => ({ openInExternalBrowser: (url: string) => externalSpy(url) }))
const openTestReportSpy = vi.fn((_opts: { reportId?: string | null }) => undefined)
vi.mock('../../contexts/TestReportModalContext', () => ({
  useTestReportModalOptional: () => ({ openTestReport: openTestReportSpy, closeTestReport: () => undefined }),
}))

// Bills: View bill is a stub that names its bill and its layer; the PDF opener is watched.
vi.mock('./BilledBillViewModal', () => ({
  default: ({ invoice, onClose, overlayZIndex }: { invoice: { id: string } | null; onClose: () => void; overlayZIndex?: number }) =>
    invoice ? (
      <div data-testid="bill-view-stub">
        bill {invoice.id} at {overlayZIndex}
        <button type="button" onClick={onClose}>
          close bill
        </button>
      </div>
    ) : null,
}))
vi.mock('./HostedStripeBillPanel', () => ({ billingTypeLabel: () => 'Stripe' }))
const pdfSpy = vi.fn((_inv: { id: string; job_id: string }, _cb: unknown) => Promise.resolve(true))
vi.mock('../../lib/openBilledInvoicePdf', () => ({ openBilledInvoicePdfInNewTab: (inv: { id: string; job_id: string }, cb: unknown) => pdfSpy(inv, cb) }))

vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1', email: 'office@example.com' }, role: authRole, profileName: 'Dana Office' }) }))

// The job's Drive folders (v2.6054): the function's answer, as the io hands it over.
const foldersAnswer = {
  appEmail: 'drive-intake@example.iam.gserviceaccount.com',
  folder: { url: 'https://drive.google.com/drive/folders/1AAAAAAAAAAAAAAAAAAAAAAAAAAA', source: 'made' as const, writable: true },
  pictures: { url: 'https://drive.google.com/drive/folders/1BBBBBBBBBBBBBBBBBBBBBBBBBBB', source: 'made' as const, writable: true },
  plans: { url: 'https://drive.google.com/drive/folders/1CCCCCCCCCCCCCCCCCCCCCCCCCCC', source: 'made' as const, writable: true },
  teamUrl: 'https://drive.google.com/drive/folders/1DDDDDDDDDDDDDDDDDDDDDDDDDDD',
  photosUrl: 'https://drive.google.com/drive/folders/1EEEEEEEEEEEEEEEEEEEEEEEEEEE',
  sentUrl: 'https://drive.google.com/drive/folders/1FFFFFFFFFFFFFFFFFFFFFFFFFFF',
  stamped: ['google_drive_link', 'job_pictures_link', 'job_plans_link'],
}
const makeFoldersSpy = vi.fn((_jobId: string) => Promise.resolve(foldersAnswer))
vi.mock('../../lib/jobs/jobDriveFoldersIo', () => ({ makeJobDriveFolders: (jobId: string) => makeFoldersSpy(jobId) }))

// Contract and lien paper: the rows the tab is given; their windows are stubs that say what they were handed.
let contracts: JobContractRow[] = []
let lienPaper: JobLienPaper = { filings: [], letters: [], releases: [] }
vi.mock('../../lib/jobs/jobLienPaperIo', () => ({
  loadJobContractRows: () => Promise.resolve(contracts),
  loadJobLienPaper: () => Promise.resolve(lienPaper),
}))
vi.mock('./JobContractModal', () => ({
  default: ({ open, onClose, initialRecordId }: { open: boolean; onClose: () => void; initialRecordId?: string | null }) =>
    open ? (
      <div data-testid="contract-window-stub">
        contract window on {initialRecordId ?? 'no record'}
        <button type="button" onClick={onClose}>
          close contract
        </button>
      </div>
    ) : null,
}))
vi.mock('./JobContractRecordModal', () => ({ buildJobContractRecordHtml: (row: { id: string }) => `<p>contract ${row.id}</p>` }))
vi.mock('./LienInstrumentsModal', () => ({
  default: ({ open, onClose, initialTab, signerNameFallback, authEmail }: { open: boolean; onClose: () => void; initialTab?: string; signerNameFallback: string; authEmail: string }) =>
    open ? (
      <div data-testid="lien-window-stub">
        lien window on {initialTab} for {signerNameFallback} {authEmail}
        <button type="button" onClick={onClose}>
          close lien
        </button>
      </div>
    ) : null,
}))
// The Lien window's place on the desk is read while it is open (punch list #335); `JobDocumentsLienPaper.render.test.tsx` holds that read.
vi.mock('../../hooks/useJobLienDeskEntry', () => ({ useJobLienDeskEntry: () => ({ deskNotice: null, deskAffidavit: null, deskLeader: '', refetch: () => {} }) }))
const previewSpy = vi.fn((_html: string) => true)
const whenReadySpy = vi.fn((_build: () => Promise<string>) => Promise.resolve(true))
vi.mock('../../lib/jobsDocuments/printWindow', () => ({
  openHtmlPreviewWindow: (html: string) => previewSpy(html),
  openHtmlWindowWhenReady: (build: () => Promise<string>) => whenReadySpy(build),
}))
vi.mock('../../lib/jobs/lienReleaseInk', () => ({ lienReleaseRowSignatureWithInk: () => Promise.resolve(null) }))

// Sent from this job (v2.4554): the rows the tab is given, and the two doors to a kept copy.
let sent: SentCopy[] = []
let authRole = 'dev'
const openCopySpy = vi.fn((_row: { copyPath: string | null }, _label: string) => Promise.resolve(true))
const openFileSpy = vi.fn((_path: string) => Promise.resolve(true))
vi.mock('../../lib/sent/sentCopiesIo', () => ({
  loadSentCopiesForJob: () => Promise.resolve(sent),
  openSentCopy: (row: { copyPath: string | null }, label: string) => openCopySpy(row, label),
  openSentFile: (path: string) => openFileSpy(path),
}))

// Painted maps (punch list #345): the section reads on mount, and it has its own render test. Here its read
// is faked, so no test looks up the run's dead address, and a job with no map is what every test sees.
const mapsReadSpy = vi.fn((_home: { jobId?: string | null }) => Promise.resolve({ ok: true as const, value: [] }))
vi.mock('../../lib/paintedMap/paintedMapIo', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/paintedMap/paintedMapIo')>()),
  loadPaintedMapsFor: (home: { jobId?: string | null }) => mapsReadSpy(home),
  loadPainterNames: () => Promise.resolve(new Map<string, string>()),
}))

// Five more sections read on mount, each with its own render test: Plans, the papers before the job opens,
// Statements of charges, In the folders and Photos. Their reads went to the run's dead address too, eight of
// them, and two tried again for seconds after the test had moved on. Here each read is faked, and a job with
// none of them is what every test sees unless it says otherwise.
const NO_PLANS: JobPlansRead = { job: { id: 'job-1', plan_part_id: null, development_id: null, development_name: null, job_plans_link: null }, part: null, sets: [], developmentParts: [], names: {} }
let plans: JobPlansRead = NO_PLANS
const plansReadSpy = vi.fn((_jobId: string) => Promise.resolve(plans))
vi.mock('../../lib/plans/planSetsIo', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../lib/plans/planSetsIo')>()
  // A job with a set also reads the papers that came with it; none did.
  return { ...real, supabaseJobPlansIo: () => ({ ...real.supabaseJobPlansIo(), read: (jobId: string) => plansReadSpy(jobId), readPapers: () => Promise.resolve({ rows: [], requests: [] }) }) }
})

const NO_PAPERS: JobPapersRoster = parseJobPapersRoster({ job_number: 'J1042', papers: [], people: [] })
let papers: JobPapersRoster = NO_PAPERS
const papersReadSpy = vi.fn((_jobId: string) => Promise.resolve(papers))
vi.mock('../../lib/jobs/jobPapersIo', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../lib/jobs/jobPapersIo')>()
  return { ...real, supabaseJobPapersIo: { ...real.supabaseJobPapersIo, readRoster: (jobId: string) => papersReadSpy(jobId) } }
})
// A job with papers also reads which of them are built from the job's own settings (punch list #389); none is.
const settingsPapersReadSpy = vi.fn((_jobId: string) => Promise.resolve([]))
vi.mock('../../lib/jobs/jobPaperSettingsIo', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../lib/jobs/jobPaperSettingsIo')>()
  return { ...real, supabaseJobPaperSettingsIo: { ...real.supabaseJobPaperSettingsIo, readSettingsPapers: (jobId: string) => settingsPapersReadSpy(jobId) } }
})

let chargeStatements: ChargeStatementRow[] = []
const chargeStatementsReadSpy = vi.fn((_jobId: string) => Promise.resolve(chargeStatements))
vi.mock('../../lib/charges/chargeStatementsIo', () => ({
  listChargeStatementsForJob: (jobId: string) => chargeStatementsReadSpy(jobId),
  saveChargeStatement: () => Promise.reject(new Error('not here')),
}))
let materialLines: MaterialLineInput[] = []
const materialLinesReadSpy = vi.fn((_jobId: string) => Promise.resolve(materialLines))
vi.mock('../../lib/charges/jobChargesRead', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/charges/jobChargesRead')>()),
  loadMaterialLines: (jobId: string) => materialLinesReadSpy(jobId),
}))

const NO_FOLDER_FILES: JobFolderFilesRead = { job: { folderId: null, url: null, hold: null }, sections: [] }
let folderFiles: JobFolderFilesRead = NO_FOLDER_FILES
const folderFilesReadSpy = vi.fn((_jobId: string) => Promise.resolve(folderFiles))
vi.mock('../../lib/jobs/jobFolderFilesIo', () => ({ supabaseJobFolderFilesIo: () => ({ list: (jobId: string) => folderFilesReadSpy(jobId) }) }))

const NO_PHOTOS: JobPhotosRead = { folder: { kind: 'pictures', url: 'https://drive.google.com/drive/folders/abc' }, photos: [], capped: false, waiting: 0 }
let photos: JobPhotosRead = NO_PHOTOS
const photosReadSpy = vi.fn((_jobId: string) => Promise.resolve(photos))
vi.mock('../../lib/photos/jobPhotosIo', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../lib/photos/jobPhotosIo')>()
  return { ...real, supabaseJobPhotosIo: () => ({ ...real.supabaseJobPhotosIo(), list: (jobId: string) => photosReadSpy(jobId) }) }
})

// Before we start has its own render test (`JobDocumentsStartChecks.render.test.tsx`). Here the database says this
// person is not on the job's desk, so the section draws nothing and reads nothing more.
vi.mock('../../lib/startChecks/startChecksIo', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../lib/startChecks/startChecksIo')>()
  return { ...real, supabaseStartChecksIo: { ...real.supabaseStartChecksIo, onDesk: () => Promise.resolve(false) } }
})

// The guard: the run's `fetch` refuses and keeps the address. Nothing above should ever reach it.
const fetchSpy = vi.fn((input: RequestInfo | URL, _init?: RequestInit) => {
  const address = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  return Promise.reject<Response>(new Error(`A read that is not faked went out: ${address}`))
})
vi.stubGlobal('fetch', fetchSpy)
const wentOut = () => fetchSpy.mock.calls.map(([input]) => (typeof input === 'string' ? input : input instanceof URL ? input.href : input.url))

// The AIA window has its own render test; here it is a stub that says what it was handed.
vi.mock('./AiaG702G703Modal', () => ({
  default: ({ open, onClose, initialApplicationNumber, startOn, zIndex }: { open: boolean; onClose: () => void; initialApplicationNumber?: number | null; startOn?: string; zIndex?: number }) =>
    open ? (
      <div data-testid="aia-stub">
        application {initialApplicationNumber ?? 'new'} at {zIndex} starting on {startOn}
        <button type="button" onClick={onClose}>
          close aia
        </button>
      </div>
    ) : null,
}))

function app(no: number, thisPeriod: number, previous: number, certified: number, link = '', reason?: string): SavedPayApplication {
  const w = payApplicationWriteFromForm(
    'job-1',
    {
      values: {
        g702_n5_project: String(no),
        g702_n6_period_to: no === 1 ? '09/30/2026' : '10/31/2026',
        g702_h18_original_contract_sum: 48500,
        g702_c28_retainage_percent: 10,
        g702_h40_less_previous_certificates: certified,
      },
      lines: [{ id: 'line-1', label: 'Plumbing', scheduledValue: 48500, labor: null, stage: null, fromPrevious: previous, thisPeriod, stored: 0 }],
      splitLaborMaterial: false,
    },
    link,
    reason,
  )
  if (!w.ok) throw new Error(w.reason)
  return savedPayApplicationFromRow({ id: `app-${no}`, updated_at: null, ...w.row } as PayApplicationRow)
}

const job = makeJob({ id: 'job-1', google_drive_link: 'https://drive.google.com/drive/folders/abc', job_plans_link: '', job_pictures_link: null })

beforeEach(() => {
  onJob = []
  reports = []
  contracts = []
  lienPaper = { filings: [], letters: [], releases: [] }
  sent = []
  deletedOnJob = []
  authRole = 'dev'
  secrecyLive = 'not-there'
  secrecyReadSpy.mockClear()
  openCopySpy.mockClear()
  openFileSpy.mockClear()
  previewSpy.mockClear()
  whenReadySpy.mockClear()
  loadSpy.mockClear()
  signedUrlSpy.mockClear()
  externalSpy.mockClear()
  openTestReportSpy.mockClear()
  pdfSpy.mockClear()
  mapsReadSpy.mockClear()
  plans = NO_PLANS
  papers = NO_PAPERS
  chargeStatements = []
  materialLines = []
  folderFiles = NO_FOLDER_FILES
  photos = NO_PHOTOS
  plansReadSpy.mockClear()
  folderFilesReadSpy.mockClear()
  papersReadSpy.mockClear()
  settingsPapersReadSpy.mockClear()
  chargeStatementsReadSpy.mockClear()
  materialLinesReadSpy.mockClear()
  photosReadSpy.mockClear()
})

// No test sends a read to the network. One that does fails here, with the address it asked for. Hooks run
// last one first, so this one runs after the wait below. A hook that throws stops the hooks after it, so the
// page is taken down here first: the next test starts clean and the failure stays on the test that made the call.
afterEach(() => {
  const addresses = wentOut()
  fetchSpy.mockClear()
  cleanup()
  expect(addresses).toEqual([])
})

// No test ends with the maps' read still out. A read that landed after the page was gone once failed a
// whole build with `window is not defined`. This runs before the tab is taken down, and a test that
// mounted no tab has nothing to wait for.
afterEach(async () => {
  await waitFor(() => expect(document.querySelector('[data-job-documents-painted-maps]')?.textContent ?? '').not.toContain(PAINTED_MAP_DOCUMENT_WORDS.loading))
})

describe('JobWindowDocumentsTab', () => {
  it('lists the job\'s pay applications with their files, and opens one in the AIA window', async () => {
    onJob = [app(1, 19400, 0, 0, 'https://docs.google.com/spreadsheets/d/abc123/edit'), app(2, 9700, 19400, 17460)]
    const escSpy = vi.fn()
    renderWithProviders(<JobWindowDocumentsTab job={job} onOverlayOpenChange={escSpy} />)

    const rows = await screen.findAllByTestId('job-documents-pay-app')
    expect(rows.map((r) => r.textContent)).toEqual(['109/30/2026$17,460.00Open the file—Open', '210/31/2026$8,730.00Not yet—Open'])
    expect((screen.getByRole('link', { name: 'Open the file' }) as HTMLAnchorElement).href).toBe('https://docs.google.com/spreadsheets/d/abc123/edit')
    // 29,100 to date at 10%.
    expect(screen.getByText(moneyText('Retainage held as of application 2: $2,910.00'))).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Open application 2' }))
    expect(screen.getByTestId('aia-stub').textContent).toContain('application 2 at 1030 starting on new')
    expect(escSpy).toHaveBeenLastCalledWith(true)

    // Closing the window reads the list again: what was saved in it shows here.
    onJob = [...onJob, app(3, 4850, 29100, 26190)]
    fireEvent.click(screen.getByRole('button', { name: 'close aia' }))
    expect(escSpy).toHaveBeenLastCalledWith(false)
    await waitFor(() => expect(screen.getAllByTestId('job-documents-pay-app')).toHaveLength(3))
    expect(loadSpy).toHaveBeenCalledTimes(2)
  })

  it('shows a saved application\'s name beside its number', async () => {
    onJob = [{ ...app(1, 19400, 0, 0), name: 'Sent to the GC' }, app(2, 9700, 19400, 17460)]
    renderWithProviders(<JobWindowDocumentsTab job={job} />)
    const rows = await screen.findAllByTestId('job-documents-pay-app')
    expect(rows[0]!.textContent).toContain('1 · Sent to the GC')
    expect(screen.getAllByTestId('job-documents-pay-app-name')).toHaveLength(1)
  })

  it('lists each workbook that went out under its application, with who saved it, and keeps them out of Sent from this job', async () => {
    onJob = [{ ...app(1, 19400, 0, 0), createdAt: '2026-10-02T15:00:00Z', updatedAt: '2026-10-02T15:00:00Z', createdByName: 'Taunya', updatedByName: 'Taunya' }]
    const base: Omit<SentCopy, 'id' | 'sentAt'> = { kind: 'pay_application', title: 'Pay application 1 · AIA G702-G703', how: 'download', recipientName: '', recipientEmails: [], subject: '', sourceTable: 'job_pay_applications', sourceId: 'app-1', copyPath: 'c1/J1-App1.xlsx', copyType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', copyHash: 'w1', attachments: [], sentByName: 'Taunya', sourceSnapshot: null }
    sent = [
      { ...base, id: 'c1', sentAt: '2026-10-02T15:12:00Z' },
      { ...base, id: 'c2', sentAt: '2026-10-02T15:40:00Z', copyPath: 'c2/J1-App1.xlsx', copyHash: 'w2' },
      { ...base, id: 'c3', sourceId: null, sentAt: '2026-10-01T15:00:00Z', copyPath: 'c3/J1-App.xlsx', copyHash: 'w3' },
      { ...base, id: 's1', kind: 'owner_records_packet', title: 'Records for 9703 Linmor Hill', how: 'print', recipientName: 'Ulric Karrow', sourceTable: '', sourceId: null, copyPath: 's1/copy.html', copyType: 'text/html', copyHash: 'h1', sentByName: 'Dana', sentAt: '2026-10-05T20:30:00Z' },
    ]
    renderWithProviders(<JobWindowDocumentsTab job={job} />)
    const rows = await screen.findAllByTestId('job-documents-pay-app')
    // Newest workbook first, then who saved it.
    expect(rows[0]!.textContent).toBe('109/30/2026$17,460.00J1-App1.xlsx · Oct 2, 10:40 AMJ1-App1.xlsx · Oct 2, 10:12 AMOct 2 by TaunyaOpen')
    expect(screen.getAllByTestId('job-documents-pay-app-workbook')).toHaveLength(2)
    fireEvent.click(screen.getAllByRole('button', { name: 'J1-App1.xlsx' })[0]!)
    await waitFor(() => expect(openFileSpy).toHaveBeenCalledWith('c2/J1-App1.xlsx'))
    expect(screen.getByTestId('job-documents-pay-app-unsaved').textContent).toContain('J1-App.xlsx Oct 1, 10:00 AM')
    // Sent from this job lists the records packet alone.
    const sentRows = await screen.findAllByTestId('job-documents-sent-row')
    expect(sentRows.map((r) => r.textContent?.slice(0, 28))).toEqual(['Records for 9703 Linmor Hill'])
  })

  it('says what moved since the workbook went out', async () => {
    // Went out at 19,400 this period; saved again at 21,000.
    const went = payApplicationSnapshot(app(1, 19400, 0, 0))
    onJob = [app(1, 21000, 0, 0)]
    sent = [{ kind: 'pay_application', title: 'Pay application 1 · AIA G702-G703', how: 'download', recipientName: '', recipientEmails: [], subject: '', sourceTable: 'job_pay_applications', sourceId: 'app-1', copyPath: 'c1/J1-App1.xlsx', copyType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', copyHash: 'w1', attachments: [], sentByName: 'Taunya', sourceSnapshot: went as unknown as Record<string, unknown>, id: 'c1', sentAt: '2026-10-02T15:12:00Z' }]
    renderWithProviders(<JobWindowDocumentsTab job={job} />)
    await screen.findAllByTestId('job-documents-pay-app')
    expect(screen.getByTestId('job-documents-pay-app-changed').textContent).toBe('⚠ Changed after it went out Oct 2: Plumbing this period $19,400.00 → $21,000.00 · completed and stored $19,400.00 → $21,000.00 · retainage held $1,940.00 → $2,100.00 · payment due $17,460.00 → $18,900.00. The GC has the Oct 2 workbook.')
  })

  it('lists an application taken off the job after the live ones, saying who deleted it', async () => {
    onJob = [app(2, 9700, 19400, 17460)]
    deletedOnJob = [{ ...app(1, 19400, 0, 0), id: 'app-1-old', deletedAt: '2026-10-03T15:00:00Z', deletedByName: 'Robert' }]
    renderWithProviders(<JobWindowDocumentsTab job={job} />)
    const rows = await screen.findAllByTestId('job-documents-pay-app')
    expect(rows).toHaveLength(1)
    const gone = screen.getByTestId('job-documents-pay-app-deleted')
    expect(gone.textContent).toBe('1 · deleted09/30/2026$17,460.00—Deleted Oct 3 by RobertPut it back')
    expect(screen.queryByRole('button', { name: 'Open application 1' })).toBeNull()
  })

  it('Put it back on a deleted row returns the application to the job and the table reads again (#92)', async () => {
    onJob = [app(2, 9700, 19400, 17460)]
    deletedOnJob = [{ ...app(1, 19400, 0, 0), id: 'app-1-old', deletedAt: '2026-10-03T15:00:00Z', deletedByName: 'Robert' }]
    renderWithProviders(<JobWindowDocumentsTab job={job} />)
    await screen.findAllByTestId('job-documents-pay-app')
    fireEvent.click(screen.getByRole('button', { name: 'Put application 1 back' }))
    expect(await screen.findByText('Application 1 is back on the job.')).toBeTruthy()
    expect(restoreSpy).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'app-1-old', applicationNumber: 1 }))
    await waitFor(() => expect(screen.getAllByTestId('job-documents-pay-app')).toHaveLength(2))
    expect(screen.queryByTestId('job-documents-pay-app-deleted')).toBeNull()
    expect(screen.getByRole('button', { name: 'Open application 1' })).toBeTruthy()
  })

  it('marks an application that no longer matches the one before it, with its reason', async () => {
    // Application 1 now reads 21,000 of work; 2 and 3 went out on 19,400.
    onJob = [app(1, 21000, 0, 0), app(2, 9700, 19400, 17460, '', 'It went out this way on Nov 2.'), app(3, 4850, 29100, 26190)]
    renderWithProviders(<JobWindowDocumentsTab job={job} />)
    await screen.findAllByTestId('job-documents-pay-app')
    const flags = screen.getAllByTestId('job-documents-pay-app-flag')
    // 2 differs from 1; 3 still follows 2 as 2 was saved.
    expect(flags.map((f) => f.textContent)).toEqual(['⚠ No longer matches application 1. Kept as it is: It went out this way on Nov 2.'])
  })

  it('says so when nothing is saved, and New application opens the window on a new one', async () => {
    renderWithProviders(<JobWindowDocumentsTab job={job} />)
    const empty = (await screen.findByText(/No pay applications are saved on this job\./)).closest('[data-empty-state]') as HTMLElement
    // The empty state names the heading's own press (#184).
    expect(empty.textContent).toBe('No pay applications are saved on this job. New application makes one, or adds one you already sent.')
    fireEvent.click(within(empty).getByRole('button', { name: 'New application' }))
    expect(screen.getByTestId('aia-stub').textContent).toContain('application new')
  })

  it('lists the job\'s folders that are set', async () => {
    renderWithProviders(<JobWindowDocumentsTab job={job} />)
    await screen.findByText(/No pay applications are saved/)
    expect((screen.getByRole('link', { name: 'Job folder' }) as HTMLAnchorElement).href).toBe('https://drive.google.com/drive/folders/abc')
    expect(screen.queryByRole('link', { name: 'Plans' })).toBeNull()
  })

  it('lists the bills that went out; a row opens View bill above the job window and PDF rebuilds it', async () => {
    const billed = makeJob({
      id: 'job-1',
      invoices: [
        makeInvoice({ id: 'inv-draft', job_id: 'job-1', status: 'ready_to_bill', sequence_order: 3, amount: 500 }),
        makeInvoice({ id: 'inv-1', job_id: 'job-1', status: 'paid', sequence_order: 1, amount: 17460, sent_to_customer_at: '2026-10-02T15:00:00Z' }),
        makeInvoice({ id: 'inv-2', job_id: 'job-1', status: 'billed', sequence_order: 2, amount: 8730, sent_to_customer_at: '2026-11-03T16:00:00Z', hosted_invoice_url: 'https://invoice.stripe.com/i/abc' }),
      ],
    })
    const escSpy = vi.fn()
    renderWithProviders(<JobWindowDocumentsTab job={billed} onOverlayOpenChange={escSpy} />)
    await screen.findByText(/No pay applications are saved/)

    expect(screen.getAllByTestId('job-documents-bill').map((r) => r.textContent)).toEqual([
      'Bill 1Stripe$17,460.00PaidPDF',
      "Bill 2Stripe$8,730.00Sent 11/03/2026 · Customer's pagePDF",
    ])
    expect((screen.getByRole('link', { name: "Customer's page" }) as HTMLAnchorElement).href).toBe('https://invoice.stripe.com/i/abc')

    fireEvent.click(screen.getByRole('button', { name: 'Bill 2' }))
    expect(screen.getByTestId('bill-view-stub').textContent).toContain('bill inv-2 at 1030')
    expect(escSpy).toHaveBeenLastCalledWith(true)
    fireEvent.click(screen.getByRole('button', { name: 'close bill' }))
    expect(screen.queryByTestId('bill-view-stub')).toBeNull()
    expect(escSpy).toHaveBeenLastCalledWith(false)

    fireEvent.click(screen.getByRole('button', { name: 'Open the PDF of Bill 1' }))
    expect(pdfSpy.mock.calls[0]![0]).toEqual({ id: 'inv-1', job_id: 'job-1' })
  })

  it('says so when no bill has gone out, and names the Bill tab (#184)', async () => {
    const onRequestTab = vi.fn()
    renderWithProviders(<JobWindowDocumentsTab job={job} onRequestTab={onRequestTab} />)
    const empty = (await screen.findByText(/^No bill has gone out on this job\./)).closest('[data-empty-state]') as HTMLElement
    expect(empty.textContent).toBe('No bill has gone out on this job. Bill is the tab that sends one.')
    fireEvent.click(within(empty).getByRole('button', { name: 'Bill' }))
    expect(onRequestTab).toHaveBeenCalledWith('bill')
  })

  it('with no folder link, names the Edit tab the same way (#184)', async () => {
    authRole = 'superintendent'
    const onRequestTab = vi.fn()
    renderWithProviders(<JobWindowDocumentsTab job={makeJob({ id: 'job-1', google_drive_link: null, job_plans_link: '', job_pictures_link: null })} onRequestTab={onRequestTab} />)
    const folders = (await screen.findByText(/^No folder links are on this job\./)).closest('[data-empty-state]') as HTMLElement
    expect(folders.textContent).toBe('No folder links are on this job. Edit is the tab that adds them.')
    fireEvent.click(within(folders).getByRole('button', { name: 'Edit' }))
    expect(onRequestTab).toHaveBeenCalledWith('edit')
  })

  it('offers the office Make the job’s Drive folders when the job has no job folder, and hands the window the links (v2.6054)', async () => {
    makeFoldersSpy.mockClear()
    const onFoldersMade = vi.fn()
    const onRequestTab = vi.fn()
    renderWithProviders(<JobWindowDocumentsTab job={makeJob({ id: 'job-9', google_drive_link: null, job_plans_link: '', job_pictures_link: null })} onRequestTab={onRequestTab} onFoldersMade={onFoldersMade} />)
    const folders = (await screen.findByText(/^No folder links are on this job\./)).closest('[data-empty-state]') as HTMLElement
    expect(folders.textContent).toBe('No folder links are on this job. Make the job’s Drive folders makes them under Jobs, shared with the office, or Edit')
    fireEvent.click(within(folders).getByRole('button', { name: 'Make the job’s Drive folders' }))
    await waitFor(() => expect(onFoldersMade).toHaveBeenCalledTimes(1))
    expect(makeFoldersSpy).toHaveBeenCalledWith('job-9')
    expect(onFoldersMade).toHaveBeenCalledWith({ google_drive_link: foldersAnswer.folder.url, job_pictures_link: foldersAnswer.pictures.url, job_plans_link: foldersAnswer.plans.url })
    // The line under the press and the toast both say it.
    expect((await screen.findAllByText('The job’s folders are ready under Jobs.')).length).toBeGreaterThan(0)
  })

  it('offers the press under the list when the job has a folder but no plans or pictures link, and says it fills what is missing (v2.6055)', async () => {
    renderWithProviders(<JobWindowDocumentsTab job={makeJob({ id: 'job-9', google_drive_link: 'https://drive.google.com/drive/folders/1AAAAAAAAAAAAAAAAAAAAAAAAAAA', job_plans_link: '', job_pictures_link: null })} />)
    expect((await screen.findByRole('link', { name: 'Job folder' })).getAttribute('href')).toBe('https://drive.google.com/drive/folders/1AAAAAAAAAAAAAAAAAAAAAAAAAAA')
    expect(screen.getByRole('button', { name: 'Make the job’s Drive folders' })).toBeTruthy()
    expect(screen.getByText('fills in what is missing inside the job’s folder, and the links.')).toBeTruthy()
  })

  it('offers no press when the job has all three links', async () => {
    renderWithProviders(<JobWindowDocumentsTab job={makeJob({ id: 'job-9', google_drive_link: 'https://drive.google.com/drive/folders/1AAAAAAAAAAAAAAAAAAAAAAAAAAA', job_plans_link: 'https://drive.google.com/drive/folders/1CCCCCCCCCCCCCCCCCCCCCCCCCCC', job_pictures_link: 'https://drive.google.com/drive/folders/1BBBBBBBBBBBBBBBBBBBBBBBBBBB' })} />)
    await screen.findByRole('link', { name: 'Plans' })
    expect(screen.queryByRole('button', { name: 'Make the job’s Drive folders' })).toBeNull()
  })

  it('offers the press under the list when the job has a pictures link but no job folder (v2.6054)', async () => {
    renderWithProviders(<JobWindowDocumentsTab job={makeJob({ id: 'job-9', google_drive_link: null, job_plans_link: '', job_pictures_link: 'https://drive.google.com/drive/folders/1KKKKKKKKKKKKKKKKKKKKKKKKKKK' })} />)
    expect((await screen.findByRole('link', { name: 'Pictures' })).getAttribute('href')).toBe('https://drive.google.com/drive/folders/1KKKKKKKKKKKKKKKKKKKKKKKKKKK')
    expect(screen.getByRole('button', { name: 'Make the job’s Drive folders' })).toBeTruthy()
  })

  it('lists the test reports: a sent one opens its stored PDF, a draft opens the Test report window', async () => {
    reports = [
      { id: 'tr-1', title: 'Sewer Pre-Test report', detail: 'tested Sep 10', chips: [{ label: 'PASS', tone: 'pass' }, { label: 'Sent Sep 11', tone: 'sent' }], door: { kind: 'pdf', path: 'job-1/tr-1.pdf' }, searchText: '' },
      { id: 'tr-2', title: 'Gas test report', detail: 'tested Oct 1', chips: [{ label: 'Draft', tone: 'draft' }], door: { kind: 'modal' }, searchText: '' },
    ]
    renderWithProviders(<JobWindowDocumentsTab job={job} />)
    const rows = await screen.findAllByTestId('job-documents-test-report')
    expect(rows.map((r) => r.textContent)).toEqual(['Sewer Pre-Test reporttested Sep 10PASSSent Sep 11', 'Gas test reporttested Oct 1Draft'])

    fireEvent.click(screen.getByRole('button', { name: 'Sewer Pre-Test report' }))
    await waitFor(() => expect(externalSpy).toHaveBeenCalledWith('https://files.example/job-1/tr-1.pdf'))
    expect(openTestReportSpy).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Gas test report' }))
    await waitFor(() => expect(openTestReportSpy).toHaveBeenCalledTimes(1))
    expect(openTestReportSpy.mock.calls[0]![0]).toMatchObject({ reportId: 'tr-2' })

    // The heading's button starts one.
    fireEvent.click(screen.getByRole('button', { name: 'Test report' }))
    expect(openTestReportSpy).toHaveBeenCalledTimes(2)
    expect(openTestReportSpy.mock.calls[1]![0].reportId).toBeUndefined()
  })

  it('says so when the job has no test report, and Test report starts one (#184)', async () => {
    openTestReportSpy.mockClear()
    renderWithProviders(<JobWindowDocumentsTab job={job} />)
    const empty = (await screen.findByText(/^No test report is on this job\./)).closest('[data-empty-state]') as HTMLElement
    expect(empty.textContent).toBe('No test report is on this job. Test report starts the first.')
    fireEvent.click(within(empty).getByRole('button', { name: 'Test report' }))
    expect(openTestReportSpy).toHaveBeenCalledTimes(1)
    expect(openTestReportSpy.mock.calls[0]![0].reportId).toBeUndefined()
  })

  it('lists the job\'s contracts: a signed one opens the Contract window on its record, one only sent opens the page', async () => {
    contracts = [
      { id: 'con-1', job_id: 'job-1', status: 'sent', revision: 1, template_name: 'Service Agreement', signed_at: null, last_sent_at: '2026-09-10T15:00:00Z', voided_at: null, signed_document_url: null },
      { id: 'con-2', job_id: 'job-1', status: 'signed', revision: 2, template_name: 'Service Agreement', signed_at: '2026-09-12T15:00:00Z', signer_mode: 'type', signer_printed_name: 'Pat Heron', last_sent_at: '2026-09-11T15:00:00Z', voided_at: null, signed_document_url: 'drive.google.com/file/d/signed' },
    ] as unknown as JobContractRow[]
    const escSpy = vi.fn()
    renderWithProviders(<JobWindowDocumentsTab job={job} onOverlayOpenChange={escSpy} />)
    const rows = await screen.findAllByTestId('job-documents-contract-row')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.textContent).toContain('Service Agreementrev 1')
    expect(rows[1]!.textContent).toContain('Service Agreementrev 2')
    expect((screen.getByRole('link', { name: 'Signed copy' }) as HTMLAnchorElement).href).toBe('https://drive.google.com/file/d/signed')

    const names = screen.getAllByRole('button', { name: 'Service Agreement' })
    fireEvent.click(names[0]!)
    expect(previewSpy).toHaveBeenCalledWith('<p>contract con-1</p>')
    expect(screen.queryByTestId('contract-window-stub')).toBeNull()

    fireEvent.click(names[1]!)
    expect(screen.getByTestId('contract-window-stub').textContent).toContain('contract window on con-2')
    expect(escSpy).toHaveBeenLastCalledWith(true)
    fireEvent.click(screen.getByRole('button', { name: 'close contract' }))
    expect(escSpy).toHaveBeenLastCalledWith(false)

    // The heading's button opens the window with no record picked.
    fireEvent.click(screen.getByRole('button', { name: 'Contract window' }))
    expect(screen.getByTestId('contract-window-stub').textContent).toContain('contract window on no record')
  })

  it('lists the job\'s lien paper: a filing or a letter opens the Lien window on its tab, a release opens its page', async () => {
    lienPaper = {
      filings: [{ id: 'f1', job_id: 'job-1', kind: 'notice_53_056', amount: 4200, months_covered: [], recording_number: '', document_url: 'drive.google.com/file/d/notice', filed_at: null, served_at: '2026-09-14T15:00:00Z', serve_due: null, voided_at: null, created_at: '2026-09-14T00:00:00Z' }],
      letters: [{ id: 'l1', job_id: 'job-1', amount: 4200, sent_at: '2026-09-30T16:00:00Z', sent_method: 'certified_mail', deadline_date: '2026-10-14', voided_at: null, created_at: '2026-09-30T00:00:00Z' }],
      releases: [{ id: 'r1', job_id: 'job-1', form_type: 'conditional_progress', status: 'signed', amount: 17460, voided_at: null, created_at: '2026-10-05T00:00:00Z', fields: {}, invoice_ids: [] }],
    } as unknown as JobLienPaper
    const escSpy = vi.fn()
    renderWithProviders(<JobWindowDocumentsTab job={job} onOverlayOpenChange={escSpy} />)
    const rows = await screen.findAllByTestId('job-documents-lien-row')
    expect(rows[0]!.textContent).toBe('§ 53.056 noticeServed 09/14/2026Saved copy$4,200.00')
    expect(rows[1]!.textContent).toBe('Demand letterSent 09/30/2026 by certified mail · reply by 10/14/2026$4,200.00')
    expect(rows[2]!.textContent).toContain('Release of lien')
    expect(rows[2]!.textContent).toContain('$17,460.00')
    expect((screen.getByRole('link', { name: 'Saved copy' }) as HTMLAnchorElement).href).toBe('https://drive.google.com/file/d/notice')

    fireEvent.click(screen.getByRole('button', { name: '§ 53.056 notice' }))
    expect(screen.getByTestId('lien-window-stub').textContent).toContain('lien window on notice for Dana Office office@example.com')
    expect(escSpy).toHaveBeenLastCalledWith(true)
    fireEvent.click(screen.getByRole('button', { name: 'close lien' }))
    expect(escSpy).toHaveBeenLastCalledWith(false)

    fireEvent.click(screen.getByRole('button', { name: 'Demand letter' }))
    expect(screen.getByTestId('lien-window-stub').textContent).toContain('lien window on demand')
    fireEvent.click(screen.getByRole('button', { name: 'close lien' }))

    fireEvent.click(screen.getByRole('button', { name: 'Release of lien' }))
    expect(whenReadySpy).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('lien-window-stub')).toBeNull()
  })

  it('lists what was sent from the job, newest first: a line opens its copy, a repeat folds, an email shows its attachment', async () => {
    const base: Omit<SentCopy, 'id' | 'sentAt'> = { kind: 'owner_records_packet', title: 'Records for 9703 Linmor Hill', how: 'print', recipientName: 'Ulric Karrow', recipientEmails: [], subject: '', sourceTable: '', sourceId: null, copyPath: 's1/copy.html', copyType: 'text/html', copyHash: 'h1', attachments: [], sentByName: 'Dana', sourceSnapshot: null }
    sent = [
      { ...base, id: 's1', sentAt: '2026-10-05T20:30:00Z' },
      { ...base, id: 's2', sentAt: '2026-10-05T20:34:00Z' },
      { ...base, id: 's3', kind: 'bill', title: 'Bill 2', how: 'email', recipientName: '', recipientEmails: ['ap@gc.example'], copyPath: 's3/copy.html', copyHash: 'h3', attachments: [{ name: 'Bill 2.pdf', path: 's3/Bill-2.pdf', type: 'application/pdf' }], sentAt: '2026-10-06T15:00:00Z' },
      { ...base, id: 's4', kind: 'demand_letter', title: 'Demand letter', how: 'mail', copyPath: null, copyType: '', copyHash: '', sentAt: '2026-10-01T15:00:00Z' },
    ]
    renderWithProviders(<JobWindowDocumentsTab job={job} />)
    const rows = await screen.findAllByTestId('job-documents-sent-row')
    expect(rows).toHaveLength(3)
    expect(rows[0]!.textContent).toMatch(/^Bill 2Emailed Oct 6, 2026, .* · to ap@gc\.example · by DanaBill 2\.pdf$/)
    expect(rows[1]!.textContent).toMatch(/^Records for 9703 Linmor HillPrinted 2 times, last Oct 5, 2026, .* · to Ulric Karrow · by Dana$/)
    expect(rows[2]!.textContent).toMatch(/^Demand letterMailed Oct 1, 2026, .* · to Ulric Karrow · by DanaThe copy was not kept\. The send went out, and this row is the record\.$/)

    fireEvent.click(screen.getByRole('button', { name: 'Records for 9703 Linmor Hill' }))
    await waitFor(() => expect(openCopySpy).toHaveBeenCalledTimes(1))
    expect(openCopySpy.mock.calls[0]![0]).toMatchObject({ id: 's2', copyPath: 's1/copy.html' })
    expect(openCopySpy.mock.calls[0]![1]).toMatch(/^Copy as it went out · Records for 9703 Linmor Hill · Printed 2 times/)
    fireEvent.click(screen.getByRole('button', { name: 'Bill 2.pdf' }))
    await waitFor(() => expect(openFileSpy).toHaveBeenCalledWith('s3/Bill-2.pdf'))
    // A row whose copy was not kept has nothing to open.
    expect(screen.queryByRole('button', { name: 'Demand letter' })).toBeNull()
  })

  it('says so when nothing has been filed, and leaves the list out for a role outside the office', async () => {
    const first = renderWithProviders(<JobWindowDocumentsTab job={job} />)
    expect((await screen.findByTestId('job-documents-sent-empty')).textContent).toBe('No copy is on file for this job yet. A copy is kept each time something about the job is printed or sent.')
    first.unmount()
    authRole = 'primary'
    renderWithProviders(<JobWindowDocumentsTab job={job} />)
    await screen.findByText(/^No contract has been sent or signed on this job\./)
    expect(screen.queryByRole('heading', { name: 'Sent from this job' })).toBeNull()
  })

  it('reads the copies again when one is filed about this job while the tab is open (finding 1020)', async () => {
    renderWithProviders(<JobWindowDocumentsTab job={job} />)
    await screen.findByTestId('job-documents-sent-empty')
    // A print in a window over the tab (the Lien window's copies to mail) files its copy and announces it.
    sent = [{ id: 's1', kind: 'lien_affidavit_copy', title: 'Copy of lien affidavit', how: 'print', recipientName: '', recipientEmails: [], subject: '', sourceTable: '', sourceId: null, copyPath: 's1/copy.html', copyType: 'text/html', copyHash: 'h1', attachments: [], sentByName: 'Dana', sourceSnapshot: null, sentAt: '2026-12-07T16:28:00Z' }]
    // A copy about another job, or about no job, is not this tab's to read.
    act(() => announceSentCopy(['another-job']))
    act(() => announceSentCopy([]))
    await act(async () => {
      await Promise.resolve()
    })
    expect(screen.queryByTestId('job-documents-sent-row')).toBeNull()
    act(() => announceSentCopy(['another-job', job.id]))
    const rows = await screen.findAllByTestId('job-documents-sent-row')
    expect(rows).toHaveLength(1)
    expect(rows[0]!.textContent).toMatch(/^Copy of lien affidavitPrinted Dec 7, 2026/)
    expect(screen.queryByTestId('job-documents-sent-empty')).toBeNull()
    // A filing is the proof a row exists: a read that answers none failed, and the list stands.
    sent = []
    act(() => announceSentCopy([job.id]))
    await act(async () => {
      await Promise.resolve()
    })
    expect(screen.getAllByTestId('job-documents-sent-row')).toHaveLength(1)
  })

  it('says so when the job has no contract and no lien paper, and each names its window (#184)', async () => {
    renderWithProviders(<JobWindowDocumentsTab job={job} />)
    const contract = (await screen.findByText(/^No contract has been sent or signed on this job\./)).closest('[data-empty-state]') as HTMLElement
    expect(contract.textContent).toBe('No contract has been sent or signed on this job. Contract window sends one or files a signed one.')
    const lien = (await screen.findByText(/^No lien notice, demand letter or release is on this job\./)).closest('[data-empty-state]') as HTMLElement
    expect(lien.textContent).toBe('No lien notice, demand letter or release is on this job. Lien window starts one.')
    fireEvent.click(within(contract).getByRole('button', { name: 'Contract window' }))
    expect(screen.getByTestId('contract-window-stub').textContent).toContain('contract window on no record')
    fireEvent.click(screen.getByRole('button', { name: 'close contract' }))
    fireEvent.click(within(lien).getByRole('button', { name: 'Lien window' }))
    expect(screen.getByTestId('lien-window-stub').textContent).toContain('lien window on demand')
  })
})

// Hours statements (punch list #212, PR 2): the section's reads, and the viewer's pay access.
let hoursStatements: Array<Record<string, unknown>> = []
vi.mock('../../lib/people/hoursStatementsIo', () => ({
  listHoursStatementsForJob: () => Promise.resolve(hoursStatements),
  listHoursStatementsForUser: () => Promise.resolve([]),
  saveHoursStatement: () => Promise.reject(new Error('not here')),
}))
vi.mock('../../lib/people/hoursStatementRead', () => ({
  listHoursStatementPeople: () => Promise.resolve([{ userId: 'u-marcus', name: 'Marcus Reyes', role: 'helpers', firstDay: '2026-06-01', lastDay: '2026-06-02', sessions: 1 }]),
  listHoursStatementJobs: () => Promise.resolve([]),
  loadHoursStatementInputs: () => Promise.reject(new Error('not here')),
  hoursStatementJobNumber: (j: { id: string; hcp_number: string | null; click_number: string | null }) => (j.hcp_number ?? '').trim() || (j.click_number ?? '').trim() || j.id.slice(0, 8),
}))
vi.mock('../../hooks/usePeopleAccess', () => ({ usePeopleAccess: () => ({ canAccessPay: true, accessResolved: true }) }))

// Stage checklists (punch list #237, PR 1): the section's read over a fake io, one stage with the company's question
// and one item added for the job.
vi.mock('../../lib/jobs/stageChecklistSheetIo', () => ({
  supabaseStageChecklistSheetIo: () => ({
    stages: () => Promise.resolve([{ fixtureId: 'f3', name: 'Trim Set', sequenceOrder: 3 }]),
    questions: () =>
      Promise.resolve([
        { id: 't1', kind: 'trim_set', order: 1, words: 'Did the final water test hold?', asksPhoto: false },
        { id: 'j1', kind: 'trim_set', order: 0, words: 'Are the carriers in units 7 and 8 set?', asksPhoto: false, fixtureId: 'f3', addedById: 'u-pat', addedBy: 'Pat Sample', addedAt: '2026-11-01T15:00:00.000Z' },
      ]),
    answers: () => Promise.resolve([{ id: 'a1', fixtureId: 'f3', questionId: 't1', pick: 'yes', note: '', photo: null, answeredBy: 'Luis Ortega', answeredAt: '2026-11-01T15:14:00.000Z', storagePath: null, reportPhotoId: null }]),
    pick: () => Promise.reject(new Error('not here')),
    note: () => Promise.reject(new Error('not here')),
    photo: () => Promise.reject(new Error('not here')),
    photoUrl: () => Promise.resolve(null),
    sign: () => Promise.reject(new Error('not here')),
    takeBack: () => Promise.reject(new Error('not here')),
    inkUrl: () => Promise.resolve(null),
    records: () => Promise.resolve([]),
    amend: () => Promise.reject(new Error('not here')),
    addItem: () => Promise.reject(new Error('not here')),
    retireItem: () => Promise.reject(new Error('not here')),
    mayAuthor: () => Promise.resolve(false),
    skip: () => Promise.reject(new Error('not here')),
    putBack: () => Promise.reject(new Error('not here')),
    reorder: () => Promise.reject(new Error('not here')),
    promote: () => Promise.reject(new Error('not here')),
  }),
}))

describe('Stage checklists on the Documents tab (punch list #237, PR 1)', () => {
  it('reads the stage with its standing, the stamped answer, and the item added for the job with who added it', async () => {
    renderWithProviders(<JobWindowDocumentsTab job={makeJob({ id: 'job-1', hcp_number: '1042' })} />)
    const section = await screen.findByTestId('job-documents-checklists')
    expect(await within(section).findByText('Not ready · 1 of 2')).toBeTruthy()
    expect(within(section).getByTestId('job-documents-checklists-summary').textContent).toBe('0 of 1 stage ready · 1 item added on this job')
    const rows = within(section).getAllByTestId('job-documents-checklist-row')
    expect(rows[0]!.textContent).toContain('Yes · Luis Ortega · Nov 1 · 9:14 am')
    expect(rows[1]!.textContent).toContain('Added by Pat Sample · Nov 1')
    expect(within(section).getByRole('button', { name: '+ Add a check for Trim Set' })).toBeTruthy()
  })
})

describe('Hours statements on the Documents tab (punch list #212, PR 2)', () => {
  it('lists the job’s statements with their state and offers the press with its count', async () => {
    hoursStatements = [
      {
        id: 'hs-1', record_id: 'HS-1042-0001', job_ledger_id: 'job-1', person_id: null, user_id: 'u-marcus', labor_company: null, period_start: '2026-06-01', period_end: '2026-06-13', with_pay: true, kind: 'clock', stated_days: [], gap_from: null, gap_to: null,
        snapshot: null, prepared_by: 'u1', prepared_at: '2026-10-29T20:00:00Z', contract_document_id: null, matter_document_id: null, state: 'draft', created_at: '2026-10-29T20:00:00Z', updated_at: '2026-10-29T20:00:00Z',
        worker: { name: 'Marcus Reyes' }, prepared_by_user: { name: 'Dana Office' }, job: { hcp_number: '1042', click_number: null, job_name: 'Ridgeway Lofts' },
      },
    ]
    renderWithProviders(<JobWindowDocumentsTab job={makeJob({ id: 'job-1', hcp_number: '1042' })} />)
    const row = await screen.findByTestId('hours-statement-row')
    expect(row.textContent).toContain('HS-1042-0001')
    expect(row.textContent).toContain('Draft')
    expect(row.textContent).toContain('Marcus Reyes')
    expect(screen.getByRole('button', { name: 'Hours statement… · 1 person clocked here' })).toBeTruthy()
    expect(screen.queryByText(/dev only, PR 1/)).toBeNull()
  })
})

describe('the Plans section sits first (v2.6791)', () => {
  it('draws Plans above Pay applications, under the banner the window draws', async () => {
    renderWithProviders(<JobWindowDocumentsTab job={job} onOverlayOpenChange={vi.fn()} />)
    await screen.findByRole('heading', { name: 'Pay applications' })
    const plansEl = document.querySelector('section[aria-labelledby="job-documents-plans"]')
    const payApps = document.querySelector('section[aria-labelledby="job-documents-pay-apps"]')
    expect(plansEl).toBeTruthy()
    expect(payApps).toBeTruthy()
    // DOCUMENT_POSITION_FOLLOWING: pay apps comes after plans.
    expect(plansEl!.compareDocumentPosition(payApps!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

// Every name, job and number below is made up.
describe('the five sections with a read of their own draw what the fake answers', () => {
  const FOLDER = 'https://drive.google.com/drive/folders/1AAAAAAAAAAAAAAAAAAAAAAAAAAA'
  const linked = makeJob({ id: 'job-7', hcp_number: '1042', google_drive_link: FOLDER, job_plans_link: '', job_pictures_link: null })

  it('reads each one once for the job on screen, and each draws its row', async () => {
    const part: PlanPartRow = { id: 'part-1', development_id: null, job_id: 'job-7', name: 'Ridgeway Lofts', position: 0, current_set_id: 'set-1', current_set_by: 'u1', current_set_at: '2026-10-20T15:00:00Z', created_by: 'u1', created_at: '2026-10-01T12:00:00Z', updated_at: '2026-10-20T15:00:00Z' }
    const set: PlanSetRow = { id: 'set-1', part_id: 'part-1', name: 'Zebra permit set', kind: 'permit', source: 'gc', dated: '2026-10-18', came_at: '2026-10-20T15:00:00Z', memo: '', link: 'https://drive.google.com/drive/folders/1ZZZZZZZZZZZZZZZZZZZZZZZZZZZ', replaces_set_id: null, marks_up_set_id: null, job_id: null, file_name: null, file_size: null, file_count: null, checked_at: null, check_note: null, owed: false, ask_lane: null, ask_request_id: null, created_by: 'u1', created_at: '2026-10-20T15:00:00Z', updated_at: '2026-10-20T15:00:00Z' }
    plans = { job: { id: 'job-7', plan_part_id: 'part-1', development_id: null, development_name: null, job_plans_link: null }, part, sets: [set], developmentParts: [], names: { u1: 'Dana Office' } }
    papers = parseJobPapersRoster({
      job_number: 'J1042',
      papers: [{ id: 'nda', paper_name: 'Quillfeather site NDA', is_form: false, book_document_id: 'book-nda' }],
      people: [
        { key: 'p1', person_id: 'p1', user_id: 'u-1', name: 'Pat Sample', role: 'assistant', ways: ['office'], has_login: true, linked: true, papers: [{ required_paper_id: 'nda', document_id: 'd1', status: 'signed', signed_at: '2026-11-16' }] },
        { key: 'p2', person_id: 'p2', user_id: 'u-2', name: 'Lee Sample', role: 'helpers', ways: ['crew'], has_login: true, linked: true, papers: [] },
      ],
    })
    chargeStatements = [{ id: 'sc-1', record_id: 'SC-1042-0007', job_ledger_id: 'job-7', period_start: '2026-04-01', period_end: '2026-04-30', snapshot: null, labor_usd: 4970, materials_usd: 1778.85, charges_usd: 6748.85, premium_usd: 3251.15, state: 'printed', prepared_by: 'u1', prepared_at: '2026-11-03T15:00:00Z', created_at: '2026-11-03T15:00:00Z', updated_at: '2026-11-03T15:00:00Z', prepared_by_user: { name: 'Dana Office' } }]
    materialLines = [
      { id: 'm1', kind: 'typed_charge', label: 'Zebra fittings', dateKey: '2026-04-10', cost: 120 },
      { id: 'm2', kind: 'tally_part', label: 'Quill valve × 2', dateKey: null, cost: 64 },
    ]
    folderFiles = { job: { folderId: '1job', url: FOLDER, hold: null }, sections: [{ key: 'job', name: 'Job folder', folderId: '1job', url: FOLDER, files: [{ id: 'f1', name: 'zebra-permit.pdf', mime: 'application/pdf', bytes: 2_200_000, modified: '2026-11-01T20:00:00Z', by: 'Dana Office', url: 'https://drive.google.com/file/d/f1/view', from: null }], more: false }] }
    photos = { folder: { kind: 'pictures', url: FOLDER }, photos: [{ id: '1axxxxxxxxxxx', name: 'a.jpg', mime: 'image/jpeg', bytes: 300000, modified: '2026-11-01T20:00:00Z', from: 'pictures' }, { id: '1bxxxxxxxxxxx', name: 'b.jpg', mime: 'image/jpeg', bytes: 300000, modified: '2026-10-24T19:00:00Z', from: 'pictures' }], capped: false, waiting: 1 }

    renderWithProviders(<JobWindowDocumentsTab job={linked} />)

    // Plans: the set the job builds from.
    await waitFor(() => expect(document.querySelector('[data-job-documents-plans]')?.getAttribute('data-job-documents-plans')).toBe('current'))
    expect(document.querySelector('[data-job-documents-plans]')?.textContent).toContain('Zebra permit set')
    // The papers before the job opens: who has signed.
    expect((await screen.findByTestId('job-papers-summary')).textContent).toBe('1 of 2 have signed. 1 still owes a paper.')
    // Statements of charges: the saved row, and the press counting the material lines.
    expect((await screen.findByTestId('soc-row')).textContent).toContain('SC-1042-0007')
    await waitFor(() => expect(screen.getByTestId('soc-press').textContent).toBe('Statement of charges… · 1 person, 2 material lines'))
    // In the folders: the file in the job folder.
    expect(await screen.findByText('zebra-permit.pdf')).toBeTruthy()
    // Photos: the count line.
    expect(await screen.findByRole('button', { name: '2 in Drive · 1 on its way · the newest Nov 1: open the job’s photos' })).toBeTruthy()

    for (const spy of [plansReadSpy, papersReadSpy, settingsPapersReadSpy, chargeStatementsReadSpy, materialLinesReadSpy, folderFilesReadSpy, photosReadSpy]) {
      expect(spy).toHaveBeenCalledTimes(1)
      expect(spy).toHaveBeenCalledWith('job-7')
    }
  })

  it('refuses a read that is not faked and names its address', async () => {
    await expect(fetch('https://example.supabase.co/rest/v1/not_faked')).rejects.toThrow('A read that is not faked went out: https://example.supabase.co/rest/v1/not_faked')
    expect(wentOut()).toEqual(['https://example.supabase.co/rest/v1/not_faked'])
    fetchSpy.mockClear()
  })
})

describe('Ask every outside company on this site, on a lone job’s Documents tab (punch list #439)', () => {
  it('a lone job’s tab is the door for the office, with the site as the job’s address', async () => {
    secrecyLive = null
    authRole = 'assistant'
    renderWithProviders(<JobWindowDocumentsTab job={makeJob({ id: 'job-1', development_id: null, job_address: '12 Sample St' })} />)
    const block = await screen.findByTestId('job-site-ask')
    expect(within(block).getByRole('heading', { name: 'Outside companies on this site' })).toBeTruthy()
    expect(within(block).getByRole('button', { name: 'Ask every outside company on this site…' })).toBeTruthy()
    // Nothing of the site's jobs and bids is read while the press is not pressed.
    expect(addressReachSpy).not.toHaveBeenCalled()
  })

  it('a job in a development has no press here: the development’s page asks its companies', async () => {
    secrecyLive = null
    renderWithProviders(<JobWindowDocumentsTab job={makeJob({ id: 'job-1', development_id: 'dev-1', job_address: '12 Sample St' })} />)
    await screen.findByText(/Papers before this job opens/i)
    expect(screen.queryByTestId('job-site-ask')).toBeNull()
  })

  it('a job with no address has no site, and an estimator sends no paper', async () => {
    secrecyLive = null
    renderWithProviders(<JobWindowDocumentsTab job={makeJob({ id: 'job-1', development_id: null, job_address: '  ' })} />)
    await screen.findByText(/Papers before this job opens/i)
    expect(screen.queryByTestId('job-site-ask')).toBeNull()
    cleanup()
    authRole = 'estimator'
    renderWithProviders(<JobWindowDocumentsTab job={makeJob({ id: 'job-1', development_id: null, job_address: '12 Sample St' })} />)
    await new Promise((r) => setTimeout(r, 30))
    expect(screen.queryByTestId('job-site-ask')).toBeNull()
  })
})

describe('Secrecy on this site on the Documents tab (punch list #439, piece 4c)', () => {
  const ON: SiteSecrecyRow = { id: 'site-1', development_id: 'dev-1', address_key: null, address: null, book_document_id: 'book-sec', paper_name: 'ZZ Test site secrecy paper', turned_on_at: '2026-11-27T18:00:00Z', turned_off_at: null }

  it('a lone job’s tab is the door: the block reads the job’s address and offers the press', async () => {
    secrecyLive = null
    renderWithProviders(<JobWindowDocumentsTab job={makeJob({ id: 'job-1', development_id: null, job_address: '12 Sample St' })} />)
    const block = await screen.findByTestId('job-site-secrecy')
    expect(secrecyReadSpy).toHaveBeenCalledWith({ address: '12 Sample St' })
    expect(within(block).getByText(/every job at this address/)).toBeTruthy()
    expect(within(block).getByRole('button', { name: 'Turn on secrecy for this site' })).toBeTruthy()
  })

  it('a lone job that already carries another site’s paper is offered no second site for the same place (finding 45)', async () => {
    secrecyLive = null
    papers = parseJobPapersRoster({
      job_number: 'J2391',
      papers: [{ id: 'site-paper', paper_name: 'ZZ Test site secrecy paper', is_form: false, book_document_id: 'book-sec', site_secrecy_id: 'site-of-a-development' }],
      people: [],
    })
    renderWithProviders(<JobWindowDocumentsTab job={makeJob({ id: 'job-1', development_id: null, job_address: '12 Sample St' })} />)
    const held = await screen.findByTestId('job-site-secrecy-held-elsewhere')
    expect(held.textContent).toContain('This job already carries the paper of another site that holds this address.')
    expect(held.textContent).toContain('Its paper is listed above. That site turns it on and off on its own page.')
    expect(within(screen.getByTestId('job-site-secrecy')).queryByRole('button', { name: 'Turn on secrecy for this site' })).toBeNull()
  })

  it('a job in a development reads the development’s secrecy and has no press', async () => {
    secrecyLive = ON
    renderWithProviders(<JobWindowDocumentsTab job={makeJob({ id: 'job-1', development_id: 'dev-1', job_address: '12 Sample St' })} />)
    const block = await screen.findByTestId('job-site-secrecy')
    expect(secrecyReadSpy).toHaveBeenCalledWith({ developmentId: 'dev-1' })
    expect(within(block).getByText('ZZ Test site secrecy paper')).toBeTruthy()
    expect(within(block).getByText('This job’s development has secrecy on. Turn it off on the development’s page.')).toBeTruthy()
    expect(within(block).queryByRole('button')).toBeNull()
  })

  it('a job in a development whose secrecy is off says nothing here', async () => {
    secrecyLive = null
    renderWithProviders(<JobWindowDocumentsTab job={makeJob({ id: 'job-1', development_id: 'dev-1', job_address: '12 Sample St' })} />)
    await waitFor(() => expect(secrecyReadSpy).toHaveBeenCalled())
    expect(screen.queryByTestId('job-site-secrecy')).toBeNull()
  })

  it('nothing is read or drawn for a role that is not the office or the estimator, or for a job with no site', async () => {
    authRole = 'superintendent'
    secrecyLive = null
    const { unmount } = renderWithProviders(<JobWindowDocumentsTab job={makeJob({ id: 'job-1', development_id: null, job_address: '12 Sample St' })} />)
    await screen.findByText(/^No contract has been sent or signed on this job\./)
    expect(screen.queryByTestId('job-site-secrecy')).toBeNull()
    unmount()
    authRole = 'dev'
    renderWithProviders(<JobWindowDocumentsTab job={makeJob({ id: 'job-1', development_id: null, job_address: '  ' })} />)
    await screen.findByText(/^No contract has been sent or signed on this job\./)
    expect(screen.queryByTestId('job-site-secrecy')).toBeNull()
    expect(secrecyReadSpy).not.toHaveBeenCalled()
  })

  it('offers Show a signing code at the top of the tab too, over the plans, for a job with an address (finding 719)', async () => {
    authRole = 'master_technician'
    renderWithProviders(<JobWindowDocumentsTab job={makeJob({ id: 'job-1', development_id: null, job_address: '12 Sample St' })} />)
    await screen.findByText(/^No contract has been sent or signed on this job\./)
    const top = screen.getByTestId('job-signing-code-top')
    // It is the tab's first thing, so no scroll stands before it.
    expect(top.parentElement?.firstElementChild).toBe(top)
    const presses = screen.getAllByRole('button', { name: 'Show a signing code' })
    // The section's own press is still where it was, beside the site's papers.
    expect(presses).toHaveLength(2)
    expect(top.contains(presses[0]!)).toBe(true)
    expect(screen.getByTestId('job-signing-code').contains(presses[1]!)).toBe(true)
    expect(Number.parseFloat(presses[0]!.style.minHeight)).toBeGreaterThanOrEqual(44)
  })

  it('draws no press at the top for a job with no address, where the section says why, or for a role that shows no code', async () => {
    renderWithProviders(<JobWindowDocumentsTab job={makeJob({ id: 'job-1', development_id: null, job_address: '  ' })} />)
    await screen.findByText(/^No contract has been sent or signed on this job\./)
    expect(screen.queryByTestId('job-signing-code-top')).toBeNull()
    expect(screen.getByTestId('job-signing-code-dead')).toBeTruthy()
    cleanup()
    authRole = 'superintendent'
    renderWithProviders(<JobWindowDocumentsTab job={makeJob({ id: 'job-1', development_id: null, job_address: '12 Sample St' })} />)
    await screen.findByText(/^No contract has been sent or signed on this job\./)
    expect(screen.queryByTestId('job-signing-code-top')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Show a signing code' })).toBeNull()
  })
})

