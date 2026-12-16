// @vitest-environment jsdom
/**
 * The Sub NDA's **Which job?** (punch list #456, steps 1 and 2; card #457), over fake reads: the list of jobs with a
 * GC and its count, each line led by its address with whether secrecy is on for its site, the find through every job
 * and its empty words, the note at the top when no paper is ticked Secrecy agreement, a pick handed up, the list
 * folded to the picked job with its site under it, a picked job the list does not hold, and the quiet press to the
 * standard words. The site's own two cards are `JobFirstSite.render.test.tsx`. Every name here is made up.
 */
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SiteSecrecyIo } from '../../lib/addresses/siteSecrecyIo'
import type { JobFirstJob } from '../../lib/documentBuilder/jobFirst'
import type { JobFirstIo } from '../../lib/documentBuilder/jobFirstIo'
import { NO_JOB_SITE_FACTS, type JobSiteFacts } from '../../lib/documentBuilder/jobFirstStanding'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { JobFirstBuilder } from './JobFirstBuilder'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', () => {
  const auth = () => ({ role: 'dev', user: { id: 'u1' } })
  return { useAuth: auth, useOptionalAuth: auth }
})

afterEach(() => cleanup())

const JOBS: JobFirstJob[] = [
  { id: 'j1', name: 'ZZ Test clubhouse', number: 'J900', address: '200 Example Avenue', gcCustomerId: 'gc-1', developmentId: null, gcName: 'Pennywhistle Builders', createdAt: '2026-11-29T15:00:00.000Z' },
  { id: 'j2', name: 'ZZ Test duplex, lot 4', number: 'J901', address: '14 Sample Lane', gcCustomerId: 'gc-2', developmentId: null, gcName: 'Quillfeather Homes', createdAt: '2026-11-20T15:00:00.000Z' },
]
/** A job the list does not hold: it names no GC. */
const OTHER: JobFirstJob = { id: 'j9', name: 'ZZ Test repipe, two baths', number: 'J777', address: '8 Sample Court', gcCustomerId: null, developmentId: null, gcName: '', createdAt: '2026-10-01T15:00:00.000Z' }
const facts = (over: Partial<JobSiteFacts> = {}): JobSiteFacts => ({ ...NO_JOB_SITE_FACTS, ...over })
const PAPERS = [{ bookDocumentId: 'book-1', paperName: 'Sample read-in', hasWords: true }]

function fakeIo(over: Partial<JobFirstIo> = {}): JobFirstIo {
  return { readJobs: vi.fn(async () => JOBS), readJob: vi.fn(async () => null), findJobs: vi.fn(async () => []), readStandings: vi.fn(async () => new Map()), readSecrecyPapers: vi.fn(async () => PAPERS), ...over }
}
/** The site block's reads: the site is off, and nothing is pressed here. */
const secrecyIo = (): SiteSecrecyIo => ({ readLive: vi.fn(async () => null), readCounts: vi.fn(async () => ({ jobs: 0, signed: 0 })), preview: vi.fn(async () => ({ jobs: 1, people: 2, outsideJobs: null })), readBook: vi.fn(async () => []), turnOn: vi.fn(async () => ({ id: 'site-1', jobs: 1 })), turnOff: vi.fn(async () => undefined) })

function open(opts: { io?: JobFirstIo; picked?: string | null } = {}) {
  const onPickJob = vi.fn()
  const onStandardWords = vi.fn()
  const io = opts.io ?? fakeIo()
  renderWithProviders(<JobFirstBuilder findAfterMs={0} today="2026-11-30" bar={<div>The bar</div>} pickedJobId={opts.picked ?? null} onPickJob={onPickJob} onStandardWords={onStandardWords} io={io} secrecyIo={secrecyIo()} />)
  return { io, onPickJob, onStandardWords }
}

describe('JobFirstBuilder', () => {
  it('opens on Which job?, with the jobs that name a GC, their count and the two steps that follow', async () => {
    open()
    expect(screen.getByRole('heading', { level: 2, name: 'Which job?' })).toBeTruthy()
    expect(screen.getByText('The bar')).toBeTruthy()
    expect(screen.getByText('Reading the jobs…')).toBeTruthy()
    expect(await screen.findByRole('button', { name: /ZZ Test clubhouse/ })).toBeTruthy()
    // A line leads with the job's address. Its name, number and GC are under it.
    expect(screen.getByText('200 Example Avenue').tagName).toBe('B')
    expect(screen.getByText('ZZ Test clubhouse · Job J900 · GC: Pennywhistle Builders')).toBeTruthy()
    expect(document.querySelector('[data-job-first-count]')?.textContent).toBe('2 jobs with a GC, newest first.')
    expect(screen.getByText('After you pick a job')).toBeTruthy()
    for (const step of ['Our own people', 'Outside companies']) expect(screen.getByText(step)).toBeTruthy()
    // A job's line is one whole press, a finger tall.
    expect(screen.getByRole('button', { name: /ZZ Test clubhouse/ }).style.minHeight).toBe('44px')
    // A paper is ticked in this made-up library, so the top says nothing.
    expect(document.querySelector('[data-job-first-no-papers]')).toBeNull()
  })

  it('says on each line whether secrecy is on for its site, with the day and the count drawn as values', async () => {
    const readStandings = vi.fn<JobFirstIo['readStandings']>(async () => new Map([['j1', facts({ on: { id: 'site-1', since: '2026-11-28', paperName: 'Sample read-in', signed: 3 } })], ['j2', facts()]]))
    open({ io: fakeIo({ readStandings }) })
    const on = (await screen.findByText('Secrecy on')).closest('button')
    expect(readStandings).toHaveBeenCalledWith(JOBS)
    expect(on?.getAttribute('data-standing')).toBe('secrecy-on')
    expect(on?.textContent).toContain('ZZ Test clubhouse · Job J900 · GC: Pennywhistle Builders · since Nov 28 · 3 people have signed')
    const off = screen.getByText('Secrecy off').closest('button')
    expect(off?.getAttribute('data-standing')).toBe('secrecy-off')
    expect(off?.textContent).toContain('no paper asked at this site')
  })

  it('keeps the list, with no chip, and names the reason when the sites do not read', async () => {
    open({ io: fakeIo({ readStandings: vi.fn(async () => Promise.reject(new Error('permission denied for table site_secrecy'))) }) })
    expect((await screen.findByText(/permission denied for table site_secrecy/)).getAttribute('role')).toBe('status')
    expect(screen.getByRole('button', { name: /ZZ Test clubhouse/ })).toBeTruthy()
    expect(screen.queryByText('Secrecy off')).toBeNull()
  })

  it('says at the top, before any pick, that no paper is ticked Secrecy agreement, and names the press', async () => {
    open({ io: fakeIo({ readSecrecyPapers: vi.fn(async () => []) }) })
    const note = await screen.findByRole('status')
    expect(note.getAttribute('data-job-first-no-papers')).toBe('top')
    expect(note.textContent).toContain('No paper in the Contract library is ticked Secrecy agreement yet.')
    expect(note.textContent).toContain('Open the Contract library, press Edit on a paper, and tick Secrecy agreement.')
    const press = screen.getByRole('button', { name: 'Open the Contract library' })
    expect(press.style.minHeight).toBe('44px')
    // The jobs still list under it.
    expect(await screen.findByRole('button', { name: /ZZ Test clubhouse/ })).toBeTruthy()
  })

  it('says nothing at the top when the library did not read', async () => {
    open({ io: fakeIo({ readSecrecyPapers: vi.fn(async () => Promise.reject(new Error('Failed to fetch'))) }) })
    await screen.findByRole('button', { name: /ZZ Test clubhouse/ })
    expect(document.querySelector('[data-job-first-no-papers]')).toBeNull()
  })

  it('finds a job by its address, and says how to clear a find that leaves none', async () => {
    open()
    await screen.findByRole('button', { name: /ZZ Test clubhouse/ })
    const box = screen.getByRole('searchbox', { name: 'Find a job by its address, name, number or GC' })
    expect(box.style.minHeight).toBe('44px')
    fireEvent.change(box, { target: { value: 'sample lane' } })
    expect(screen.queryByRole('button', { name: /ZZ Test clubhouse/ })).toBeNull()
    expect(screen.getByRole('button', { name: /14 Sample Lane/ })).toBeTruthy()
    expect(document.querySelector('[data-job-first-count]')?.textContent).toBe('1 of 2 jobs with a GC.')
    fireEvent.change(box, { target: { value: 'nowhere' } })
    expect(await screen.findByText('No jobs match ‘nowhere’.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Clear the search' }))
    expect(screen.getByRole('button', { name: /ZZ Test clubhouse/ })).toBeTruthy()
  })

  it('finds any other job through every job: one with no GC, under its own count, with its chip', async () => {
    const findJobs = vi.fn<JobFirstIo['findJobs']>(async () => [OTHER, JOBS[1]!])
    const readStandings = vi.fn<JobFirstIo['readStandings']>(async (jobs) => new Map(jobs.map((j) => [j.id, facts()])))
    const { onPickJob } = open({ io: fakeIo({ findJobs, readStandings }) })
    await screen.findByRole('button', { name: /ZZ Test clubhouse/ })
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'sample' } })
    const other = await screen.findByRole('button', { name: /8 Sample Court/ })
    expect(findJobs).toHaveBeenCalledWith('sample')
    expect(other.textContent).toContain('ZZ Test repipe, two baths · Job J777 · No GC on this job')
    expect(screen.getAllByRole('button', { name: /14 Sample Lane/ })).toHaveLength(1)
    expect(document.querySelector('[data-job-first-others]')?.textContent).toBe('1 other job, with no GC or older than the list.')
    await waitFor(() => expect(other.getAttribute('data-standing')).toBe('secrecy-off'))
    fireEvent.click(other)
    expect(onPickJob).toHaveBeenCalledWith('j9')
  })

  it('looks through every job only once two letters are typed, and says why when that read fails', async () => {
    const findJobs = vi.fn<JobFirstIo['findJobs']>(async () => Promise.reject(new Error('Failed to fetch')))
    open({ io: fakeIo({ findJobs }) })
    await screen.findByRole('button', { name: /ZZ Test clubhouse/ })
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'z' } })
    expect(findJobs).not.toHaveBeenCalled()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zz' } })
    await waitFor(() => expect(document.querySelector('[data-job-first-find-failed]')).not.toBeNull())
    expect(screen.getByRole('button', { name: /ZZ Test clubhouse/ })).toBeTruthy()
  })

  it('hands a pick up', async () => {
    const { onPickJob } = open()
    fireEvent.click(await screen.findByRole('button', { name: /14 Sample Lane/ }))
    expect(onPickJob).toHaveBeenCalledWith('j2')
  })

  it('folds the list to the picked job at the head of the card, and opens its site under it (finding 675)', async () => {
    const { onPickJob } = open({ picked: 'j1', io: fakeIo({ readStandings: vi.fn<JobFirstIo['readStandings']>(async (jobs) => new Map(jobs.map((j) => [j.id, facts()]))) }) })
    expect(await screen.findByRole('heading', { level: 2, name: 'Our own people' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: 'Outside companies' })).toBeTruthy()
    // The picked job's line stands alone, marked, and is no press: the find and the other jobs are folded away.
    const line = document.querySelector('[data-job-first-picked="j1"]')
    expect(line?.textContent).toContain('200 Example Avenue')
    expect(line?.textContent).toContain('Picked')
    expect(line?.tagName).toBe('DIV')
    await waitFor(() => expect(line?.textContent).toContain('Secrecy off'))
    expect(screen.queryByRole('searchbox')).toBeNull()
    expect(screen.queryByRole('button', { name: /14 Sample Lane/ })).toBeNull()
    // The steps are the cards now, so the list of what follows is gone.
    expect(document.querySelector('[data-job-first-steps]')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Pick another job' }))
    expect(onPickJob).toHaveBeenCalledWith(null)
  })

  it('reads a picked job the list does not hold by itself, so a reload on an older job still opens its site', async () => {
    const readJob = vi.fn<JobFirstIo['readJob']>(async () => OTHER)
    open({ io: fakeIo({ readJob }), picked: 'j9' })
    expect(await screen.findByRole('heading', { level: 2, name: 'Our own people' })).toBeTruthy()
    expect(readJob).toHaveBeenCalledWith('j9')
    expect(document.querySelector('[data-job-first-picked="j9"]')?.textContent).toContain('8 Sample Court')
  })

  it('shows the list again when the picked job is gone, so nothing hides behind a job nobody can read', async () => {
    open({ picked: 'gone' })
    expect(await screen.findByRole('button', { name: /ZZ Test clubhouse/ })).toBeTruthy()
    expect(screen.getByRole('searchbox')).toBeTruthy()
    expect(document.querySelector('[data-job-first-picked]')).toBeNull()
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
    const press = screen.getByRole('button', { name: 'Change the builder’s standard words' })
    expect(press.style.minHeight).toBe('44px')
    fireEvent.click(press)
    expect(onStandardWords).toHaveBeenCalledTimes(1)
  })
})
