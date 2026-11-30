// @vitest-environment jsdom
/**
 * The Sub NDA's **Which job?** (punch list #456, steps 1 and 2), over fake reads: the list of jobs with a GC and its
 * count, each line led by its address with how far its paper has come, a GC who waits first, the find through every
 * job and its empty words, a pick handed up to whoever keeps the address, the job's own settings window opened
 * on a picked job, the question with more than one paper, the note when the library has nothing to build from, and
 * the quiet press to the standard words. Every name here is made up.
 */
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { parseSettingsDef, type SettingsDef } from '../../lib/contracts/paperSettings'
import type { JobFirstJob, JobFirstPick } from '../../lib/documentBuilder/jobFirst'
import type { JobFirstIo } from '../../lib/documentBuilder/jobFirstIo'
import { NO_JOB_PAPER_FACTS, type JobPaperFacts } from '../../lib/documentBuilder/jobFirstStanding'
import type { JobPaperSettingsIo, JobSettingsPaper } from '../../lib/jobs/jobPaperSettingsIo'
import type { BookPaperRow } from '../../lib/jobs/jobPapers'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { JobFirstBuilder } from './JobFirstBuilder'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
// A failed read draws the retry panel, which reads who is signed in.
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})

afterEach(() => cleanup())

const JOBS: JobFirstJob[] = [
  { id: 'j1', name: 'ZZ Test clubhouse', number: 'J900', address: '200 Example Avenue', gcCustomerId: 'gc-1', gcName: 'Pennywhistle Builders', createdAt: '2026-11-29T15:00:00.000Z' },
  { id: 'j2', name: 'ZZ Test duplex, lot 4', number: 'J901', address: '14 Sample Lane', gcCustomerId: 'gc-2', gcName: 'Quillfeather Homes', createdAt: '2026-11-20T15:00:00.000Z' },
]
/** A job the list does not hold: it names no GC. */
const OTHER: JobFirstJob = { id: 'j9', name: 'ZZ Test repipe, two baths', number: 'J777', address: '8 Sample Court', gcCustomerId: null, gcName: '', createdAt: '2026-10-01T15:00:00.000Z' }
const facts = (over: Partial<JobPaperFacts> = {}): JobPaperFacts => ({ ...NO_JOB_PAPER_FACTS, ...over })

const DEF = parseSettingsDef({
  settings: [{ key: 'photos', label: 'Photos and video', choices: [{ key: 'off', label: 'Off', says: 'No photo rule.', out: true }, { key: 'ask', label: 'Ask first', says: 'Ask before a photo.' }] }],
  fields: [],
  levels: [{ key: 'standard', label: 'Standard', alignedWith: 'Aligned with a placeholder place', picks: { photos: 'ask' } }],
  notice: { title: 'Read this first', tick: 'I have read it.', lines: ['Notice one.'] },
}) as SettingsDef

const built = (over: Partial<BookPaperRow> = {}): BookPaperRow => ({ id: 'book-1', document_name: 'Sample secrecy paper', book_body_html: null, canonical_document_url: null, form_template_id: null, book_version_date: null, updated_at: null, audience: 'sub', flow_kind: null, settings_def: { topics: [] }, ...over }) as BookPaperRow
const set = (over: Partial<JobSettingsPaper> = {}): JobSettingsPaper => ({ requiredPaperId: 'req-1', bookDocumentId: 'book-1', picks: { photos: 'ask' }, typed: null, basis: 'standard', gcView: 'businesses', settingsRevision: 1, bookRevision: 4, signed: 0, ...over })

const NONE: JobFirstPick = { book: [], live: [], set: [] }

function fakeIo(over: Partial<JobFirstIo> = {}): JobFirstIo {
  return { readJobs: vi.fn(async () => JOBS), findJobs: vi.fn(async () => []), readStandings: vi.fn(async () => new Map()), readLibraryBuilds: vi.fn(async () => true), readPick: vi.fn(async () => ({ book: [built()], live: [], set: [] })), ...over }
}

function fakeSettingsIo(): JobPaperSettingsIo {
  return {
    readJob: vi.fn(async () => ({ number: 'J900', job_name: 'ZZ Test clubhouse', customer_name: null })),
    readBookPaper: vi.fn(async () => ({ id: 'book-1', name: 'Sample secrecy paper', def: DEF, revision: 4, readRevision: null })),
    readSettingsPapers: vi.fn(async () => []),
    requireWithSettings: vi.fn(async () => undefined),
    setSettings: vi.fn(async (id: string) => ({ state: 'saved' as const, requiredPaperId: id, signAgain: 0 })),
    setBasis: vi.fn(async () => undefined),
    setGcView: vi.fn(async () => undefined),
  }
}

function open(opts: { io?: JobFirstIo; picked?: string | null; settingsIo?: JobPaperSettingsIo } = {}) {
  const onPickJob = vi.fn()
  const onStandardWords = vi.fn()
  const io = opts.io ?? fakeIo()
  renderWithProviders(<JobFirstBuilder builderKey="sub-nda" findAfterMs={0} today="2026-11-30" bar={<div>The bar</div>} pickedJobId={opts.picked ?? null} onPickJob={onPickJob} onStandardWords={onStandardWords} io={io} settingsIo={opts.settingsIo ?? fakeSettingsIo()} />)
  return { io, onPickJob, onStandardWords }
}

describe('JobFirstBuilder', () => {
  it('opens on Which job?, with the jobs that name a GC, their count and the three steps that follow', async () => {
    open()
    expect(screen.getByRole('heading', { level: 2, name: 'Which job?' })).toBeTruthy()
    expect(screen.getByText('The bar')).toBeTruthy()
    expect(screen.getByText('Reading the jobs…')).toBeTruthy()
    expect(await screen.findByRole('button', { name: /ZZ Test clubhouse/ })).toBeTruthy()
    // A line leads with the job's address. Its name, number and GC are under it.
    expect(screen.getByText('200 Example Avenue').tagName).toBe('B')
    expect(screen.getByText('ZZ Test clubhouse · Job J900 · GC: Pennywhistle Builders')).toBeTruthy()
    expect(screen.getByText('14 Sample Lane').tagName).toBe('B')
    expect(screen.getByText('ZZ Test duplex, lot 4 · Job J901 · GC: Quillfeather Homes')).toBeTruthy()
    // The count is a value, drawn apart from its words.
    expect(document.querySelector('[data-job-first-count]')?.textContent).toBe('2 jobs with a GC, newest first.')
    expect(screen.getByText('After you pick a job')).toBeTruthy()
    for (const step of ['Who sets the levels?', 'Review the paper', 'Require it on the job']) expect(screen.getByText(step)).toBeTruthy()
    // A job's line is one whole press, a finger tall.
    expect(screen.getByRole('button', { name: /ZZ Test clubhouse/ }).style.minHeight).toBe('44px')
  })

  it('finds a job by its address, and says how to clear a find that leaves none', async () => {
    open()
    await screen.findByRole('button', { name: /ZZ Test clubhouse/ })
    const box = screen.getByRole('searchbox', { name: 'Find a job by its address, name, number or GC' })
    expect(box.style.minHeight).toBe('44px')
    fireEvent.change(box, { target: { value: 'sample lane' } })
    expect(screen.queryByRole('button', { name: /ZZ Test clubhouse/ })).toBeNull()
    expect(screen.getByRole('button', { name: /ZZ Test duplex, lot 4/ })).toBeTruthy()
    expect(document.querySelector('[data-job-first-count]')?.textContent).toBe('1 of 2 jobs with a GC.')
    fireEvent.change(box, { target: { value: 'nowhere' } })
    expect(await screen.findByText('No jobs match ‘nowhere’.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Clear the search' }))
    expect(screen.getByRole('button', { name: /ZZ Test clubhouse/ })).toBeTruthy()
  })

  it('says on each line how far its paper has come, with the count of who signed drawn as a value', async () => {
    const readStandings = vi.fn<JobFirstIo['readStandings']>(async () => new Map([['j1', facts({ askedOn: '2026-11-29' })], ['j2', facts({ paper: { counts: { signed: 2, people: 3 } } })]]))
    open({ io: fakeIo({ readStandings }) })
    const asked = await screen.findByText('Asked the GC')
    expect(readStandings).toHaveBeenCalledWith('sub-nda', JOBS)
    expect(asked.closest('button')?.getAttribute('data-standing')).toBe('asked')
    expect(asked.closest('button')?.textContent).toContain('ZZ Test clubhouse · Job J900 · GC: Pennywhistle Builders · asked Nov 29')
    const required = screen.getByText('Required').closest('button')
    expect(required?.getAttribute('data-standing')).toBe('required')
    expect(required?.textContent).toContain('2 of 3 signed')
    // The two counts are values, bold and apart from the words.
    expect(Array.from(required?.querySelectorAll('strong, b') ?? []).map((el) => el.textContent)).toEqual(expect.arrayContaining(['2', '3']))
  })

  it('says Not started on a job with no paper and no send', async () => {
    open({ io: fakeIo({ readStandings: vi.fn(async () => new Map([['j1', facts()], ['j2', facts()]])) }) })
    expect(await screen.findAllByText('Not started')).toHaveLength(2)
    expect(screen.getAllByText(/no secrecy paper yet/)).toHaveLength(2)
  })

  it('puts a job whose GC waits on the reader first, in amber', async () => {
    // The older job is the one that waits: it moves over the newer one.
    open({ io: fakeIo({ readStandings: vi.fn(async () => new Map([['j1', facts()], ['j2', facts({ gcLevelsSentOn: '2026-11-28' })]])) }) })
    expect(await screen.findByText('The GC’s levels wait on you')).toBeTruthy()
    const lines = Array.from(document.querySelectorAll('[data-job-first-job]')).map((el) => el.getAttribute('data-job-first-job'))
    expect(lines).toEqual(['j2', 'j1'])
    expect(document.querySelector('[data-job-first-job="j2"]')?.textContent).toContain('sent their levels Nov 28')
  })

  it('keeps the list, with no chip, and names the reason when the standings do not read', async () => {
    open({ io: fakeIo({ readStandings: vi.fn(async () => Promise.reject(new Error('permission denied for table job_required_papers'))) }) })
    expect((await screen.findByText(/permission denied for table job_required_papers/)).getAttribute('role')).toBe('status')
    expect(screen.getByRole('button', { name: /ZZ Test clubhouse/ })).toBeTruthy()
    expect(screen.queryByText('Not started')).toBeNull()
  })

  it('finds any other job through every job: one with no GC, under its own count, with its chip', async () => {
    const findJobs = vi.fn<JobFirstIo['findJobs']>(async () => [OTHER, JOBS[1]!])
    const readStandings = vi.fn<JobFirstIo['readStandings']>(async (_key, jobs) => new Map(jobs.map((j) => [j.id, facts()])))
    const { onPickJob } = open({ io: fakeIo({ findJobs, readStandings }) })
    await screen.findByRole('button', { name: /ZZ Test clubhouse/ })
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'sample' } })
    const other = await screen.findByRole('button', { name: /8 Sample Court/ })
    expect(findJobs).toHaveBeenCalledWith('sample')
    expect(other.textContent).toContain('ZZ Test repipe, two baths · Job J777 · No GC on this job')
    // The job the list already holds is not drawn twice.
    expect(screen.getAllByRole('button', { name: /14 Sample Lane/ })).toHaveLength(1)
    expect(document.querySelector('[data-job-first-others]')?.textContent).toBe('1 other job, with no GC or older than the list.')
    await waitFor(() => expect(other.getAttribute('data-standing')).toBe('not-started'))
    fireEvent.click(other)
    expect(onPickJob).toHaveBeenCalledWith('j9')
  })

  it('looks through every job only once two letters are typed, and says why when that read fails', async () => {
    const findJobs = vi.fn<JobFirstIo['findJobs']>(async () => Promise.reject(new Error('Failed to fetch')))
    open({ io: fakeIo({ findJobs }) })
    await screen.findByRole('button', { name: /ZZ Test clubhouse/ })
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'z' } })
    expect(screen.queryByText('Looking through every job…')).toBeNull()
    expect(findJobs).not.toHaveBeenCalled()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zz' } })
    expect(await screen.findByText(/The other jobs did not read|Failed to fetch|signal/)).toBeTruthy()
    expect(document.querySelector('[data-job-first-find-failed]')).not.toBeNull()
    // The list's own jobs still show.
    expect(screen.getByRole('button', { name: /ZZ Test clubhouse/ })).toBeTruthy()
  })

  it('hands a pick up, and reads nothing of the job until the address names it', async () => {
    const { io, onPickJob } = open()
    fireEvent.click(await screen.findByRole('button', { name: /ZZ Test duplex, lot 4/ }))
    expect(onPickJob).toHaveBeenCalledWith('j2')
    expect(io.readPick).not.toHaveBeenCalled()
  })

  it('opens the picked job’s own settings window on the paper the library builds, and closes it with no job', async () => {
    const { io, onPickJob } = open({ picked: 'j1' })
    expect(await screen.findByRole('dialog', { name: 'Sample secrecy paper, job J900' })).toBeTruthy()
    expect(io.readPick).toHaveBeenCalledWith('j1')
    expect(await screen.findByText('Notice one.')).toBeTruthy()
    expect(screen.getByRole('button', { name: /ZZ Test clubhouse/ }).getAttribute('aria-current')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onPickJob).toHaveBeenCalledWith(null)
  })

  it('opens a job that already built the paper on its one page, to change it', async () => {
    const io = fakeIo({ readPick: vi.fn(async () => ({ book: [built()], live: [{ id: 'req-1', paperName: 'Sample secrecy paper', isForm: false, bookDocumentId: 'book-1' }], set: [set()] })) })
    open({ io, picked: 'j1' })
    expect(await screen.findByRole('dialog', { name: 'Sample secrecy paper, job J900' })).toBeTruthy()
    // The one page of a required paper, and no notice to tick a second time.
    await waitFor(() => expect(screen.queryByText('Loading…')).toBeNull())
    expect(screen.queryByText('Notice one.')).toBeNull()
  })

  it('asks which paper when the library builds more than one, and opens the one picked', async () => {
    const io = fakeIo({ readPick: vi.fn(async () => ({ book: [built(), built({ id: 'book-2', document_name: 'Sample site paper' })], live: [], set: [] })) })
    open({ io, picked: 'j1' })
    expect(await screen.findByText('Which paper is it built from?')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Sample site paper' }))
    expect(await screen.findByRole('dialog', { name: 'Sample site paper, job J900' })).toBeTruthy()
  })

  it('says why nothing opens when the library has no paper built from settings, with the page that makes one', async () => {
    open({ io: fakeIo({ readPick: vi.fn(async () => NONE) }), picked: 'j1' })
    const note = await screen.findByRole('status')
    expect(note.textContent).toContain('No paper in the Contract library is built from settings yet.')
    expect(screen.getByRole('link', { name: 'Open Contracts and clauses' }).getAttribute('href')).toBe('/settings?tab=settings-clauses')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('says once, before any pick, that the library has nothing to build from, and does not say it again on a pick', async () => {
    open({ io: fakeIo({ readLibraryBuilds: vi.fn(async () => false) }) })
    const note = await screen.findByRole('status')
    expect(note.getAttribute('data-job-first-held')).toBe('library')
    expect(note.textContent).toContain('No paper in the Contract library is built from settings yet.')
    expect(screen.getByRole('link', { name: 'Open Contracts and clauses' })).toBeTruthy()
    // The jobs still list under it.
    expect(await screen.findByRole('button', { name: /ZZ Test clubhouse/ })).toBeTruthy()
    cleanup()
    open({ io: fakeIo({ readLibraryBuilds: vi.fn(async () => false), readPick: vi.fn(async () => NONE) }), picked: 'j1' })
    await screen.findByRole('button', { name: /ZZ Test clubhouse/ })
    await waitFor(() => expect(document.querySelectorAll('[data-job-first-held]')).toHaveLength(1))
    expect(document.querySelector('[data-job-first-held]')?.getAttribute('data-job-first-held')).toBe('library')
  })

  it('says nothing at the top while the library has a paper, or when that read fails', async () => {
    open()
    await screen.findByRole('button', { name: /ZZ Test clubhouse/ })
    expect(document.querySelector('[data-job-first-held]')).toBeNull()
    cleanup()
    open({ io: fakeIo({ readLibraryBuilds: vi.fn(async () => Promise.reject(new Error('Failed to fetch'))) }) })
    await screen.findByRole('button', { name: /ZZ Test clubhouse/ })
    expect(document.querySelector('[data-job-first-held]')).toBeNull()
  })

  it('names the reason when a picked job’s papers do not read', async () => {
    open({ io: fakeIo({ readPick: vi.fn(async () => Promise.reject(new Error('permission denied for function job_papers_roster'))) }), picked: 'j1' })
    expect((await screen.findByRole('alert')).textContent).toContain('permission denied')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('says what fills an empty list, offers the page, and still finds a job with no GC', async () => {
    open({ io: fakeIo({ readJobs: vi.fn(async () => []), findJobs: vi.fn(async () => [OTHER]) }) })
    expect(await screen.findByText('No job names a GC yet.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Open Jobs' }).getAttribute('href')).toBe('/jobs')
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'sample court' } })
    expect(await screen.findByRole('button', { name: /8 Sample Court/ })).toBeTruthy()
    expect(screen.queryByText('No job names a GC yet.')).toBeNull()
  })

  it('draws the failed read with its reason and a Retry that reads again', async () => {
    const readJobs = vi.fn<JobFirstIo['readJobs']>().mockRejectedValueOnce(new Error('Failed to fetch')).mockResolvedValue(JOBS)
    open({ io: fakeIo({ readJobs }) })
    fireEvent.click(await screen.findByRole('button', { name: /Retry/ }))
    expect(await screen.findByRole('button', { name: /ZZ Test clubhouse/ })).toBeTruthy()
    expect(readJobs).toHaveBeenCalledTimes(2)
  })

  it('keeps the standard words behind one quiet press at the foot', async () => {
    const { onStandardWords } = open()
    await screen.findByRole('button', { name: /ZZ Test clubhouse/ })
    expect(screen.getByText('The words every job starts from are set rarely, and apart from any job.')).toBeTruthy()
    const press = screen.getByRole('button', { name: 'Change the builder’s standard words' })
    expect(press.style.minHeight).toBe('44px')
    fireEvent.click(press)
    expect(onStandardWords).toHaveBeenCalledTimes(1)
  })
})
