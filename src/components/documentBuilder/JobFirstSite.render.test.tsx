// @vitest-environment jsdom
/**
 * The site's papers under a picked job (punch list #456; card #457), over fakes: secrecy for a lone job's address, a
 * job in a development with the way to its page, a job with no site, the papers an outside company can be sent with
 * the site to name, and what the card says when no paper is ticked Secrecy agreement or the library does not read.
 * Nothing is sent and no secrecy is turned on. Every name here is made up.
 */
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SiteSecrecyIo } from '../../lib/addresses/siteSecrecyIo'
import type { JobFirstJob } from '../../lib/documentBuilder/jobFirst'
import type { JobFirstPaper } from '../../lib/documentBuilder/jobFirstIo'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { JobFirstSite } from './JobFirstSite'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', () => {
  const auth = () => ({ role: 'dev', user: { id: 'u1' } })
  return { useAuth: auth, useOptionalAuth: auth }
})

afterEach(() => cleanup())

const JOB: JobFirstJob = { id: 'j1', name: 'ZZ Test clubhouse', number: 'J900', address: '200 Example Avenue', gcCustomerId: 'gc-1', developmentId: null, gcName: 'Pennywhistle Builders', createdAt: '2026-11-29T15:00:00.000Z' }
const PAPERS: JobFirstPaper[] = [
  { bookDocumentId: 'book-1', paperName: 'Sample read-in', hasWords: true },
  { bookDocumentId: 'book-2', paperName: 'Sample vendor paper', hasWords: true },
  { bookDocumentId: 'book-3', paperName: 'Sample empty paper', hasWords: false },
]

function secrecyIo(over: Partial<SiteSecrecyIo> = {}): SiteSecrecyIo {
  return { readLive: vi.fn(async () => null), readCounts: vi.fn(async () => ({ jobs: 2, signed: 3 })), preview: vi.fn(async () => ({ jobs: 1, people: 2, outsideJobs: null })), readBook: vi.fn(async () => []), turnOn: vi.fn(async () => ({ id: 'site-1', jobs: 1 })), turnOff: vi.fn(async () => undefined), ...over }
}

function open(opts: { job?: JobFirstJob; papers?: JobFirstPaper[] | null; papersFailed?: string | null; io?: SiteSecrecyIo } = {}) {
  const onChanged = vi.fn()
  const io = opts.io ?? secrecyIo()
  renderWithProviders(<JobFirstSite job={opts.job ?? JOB} role="dev" papers={opts.papers === undefined ? PAPERS : opts.papers} papersFailed={opts.papersFailed ?? null} onChanged={onChanged} secrecyIo={io} />)
  return { io, onChanged }
}

describe('JobFirstSite', () => {
  it('opens a lone job’s address as its site: secrecy for our own people, read for that address', async () => {
    const { io } = open()
    expect(screen.getByRole('heading', { level: 2, name: 'Our own people' })).toBeTruthy()
    expect(document.querySelector('[data-job-first-site]')?.getAttribute('data-job-first-site')).toBe('address')
    await waitFor(() => expect(io.readLive).toHaveBeenCalledWith({ address: '200 Example Avenue' }))
    // The site's own block is the one a job's Documents tab draws, and nothing here turned anything on.
    expect(io.turnOn).not.toHaveBeenCalled()
  })

  it('reads a development’s secrecy for a job in one, with the way to the development’s page', async () => {
    const { io } = open({ job: { ...JOB, developmentId: 'dev-1' } })
    expect(document.querySelector('[data-job-first-site]')?.getAttribute('data-job-first-site')).toBe('development')
    expect(screen.getByText('This job is in a development. Secrecy for the whole development is turned on from its page.')).toBeTruthy()
    const door = screen.getByRole('link', { name: 'Open the development' })
    expect(door.getAttribute('href')).toBe('/developments/dev-1')
    expect(door.style.minHeight).toBe('44px')
    await waitFor(() => expect(io.readLive).toHaveBeenCalledWith({ developmentId: 'dev-1' }))
  })

  it('says a job with no address has no site, and offers the page where one is typed', () => {
    const { io } = open({ job: { ...JOB, address: '' } })
    expect(screen.getByText('This job has no address on file, so it has no site. Type the address on the job first.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Open Jobs' }).getAttribute('href')).toBe('/jobs')
    expect(io.readLive).not.toHaveBeenCalled()
  })

  it('offers each ticked paper that has words as a send, and says which site to name in the window', () => {
    open()
    expect(screen.getByRole('heading', { level: 2, name: 'Outside companies' })).toBeTruthy()
    const read = screen.getByRole('button', { name: 'Send Sample read-in' })
    expect(read.style.minHeight).toBe('44px')
    expect(screen.getByRole('button', { name: 'Send Sample vendor paper' })).toBeTruthy()
    // A paper with nothing to sign is not offered.
    expect(screen.queryByRole('button', { name: 'Send Sample empty paper' })).toBeNull()
    expect(document.querySelector('[data-job-first-name-site]')?.textContent).toBe('In the window, press Which site is it for? and pick 200 Example Avenue.')
    // The send window's own press is there for any other paper.
    expect(screen.getByRole('button', { name: 'Send a paper' })).toBeTruthy()
  })

  it('says what is missing when no paper is ticked Secrecy agreement, and names the press that opens the library', () => {
    open({ papers: [] })
    const none = document.querySelector('[data-job-first-no-papers="outside"]')
    expect(none?.textContent).toContain('No paper in the Contract library is ticked Secrecy agreement yet.')
    expect(none?.textContent).toContain('press Edit on a paper, and tick Secrecy agreement')
    const press = screen.getByRole('button', { name: 'Open the Contract library' })
    expect(press.style.minHeight).toBe('44px')
    expect(screen.queryByRole('button', { name: /^Send / })).toBeNull()
    fireEvent.click(press)
  })

  it('names the reason when the library did not read, and offers no send', () => {
    open({ papers: null, papersFailed: 'permission denied for table contract_template_documents' })
    expect(screen.getByRole('status').textContent).toBe('permission denied for table contract_template_documents')
    expect(screen.queryByRole('button', { name: /^Send / })).toBeNull()
  })
})
