// @vitest-environment jsdom
/**
 * The prompt for a login with no People file, as the office meets it (punch list #439): the line says what to press
 * on their own desk, the door opens that desk in a new tab, and coming back reads the papers again, so the card
 * offers Read and sign without being closed and opened. Made-up names only.
 */
import { act, cleanup, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { resetJobsClosedToMeForTest } from '../../hooks/useJobsClosedToMe'
import type { MyJobPapers } from '../../lib/jobs/jobPapers'
import type { JobPapersIo } from '../../lib/jobs/jobPapersIo'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import { JobPapersGate } from './JobPapersGate'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'controller', user: { id: '3f0c2a44-1111-4222-8333-444455556666' } })
})

const owed: MyJobPapers = { jobNumber: 'J2391', linked: false, papers: [{ id: 'site', paperName: 'ZZ Test site paper', isForm: false, documentId: null, status: 'none', signedAt: null }] }

function fakeIo(over: Partial<JobPapersIo> = {}): JobPapersIo {
  return {
    readRoster: vi.fn(async () => ({ jobNumber: 'J2391', papers: [], people: [] })),
    readBook: vi.fn(async () => []),
    requirePapers: vi.fn(async () => 0),
    removePaper: vi.fn(async () => undefined),
    signingLink: vi.fn(async () => 'https://example.test/sign/x'),
    countRequired: vi.fn(async () => 0),
    readClosed: vi.fn(async () => ['job-1']),
    readMine: vi.fn(async () => owed),
    ownSigningLink: vi.fn(async () => 'https://example.test/sign/own'),
    readNeedingMe: vi.fn(async () => []),
    readGcOwn: vi.fn(async () => []),
    setGcOwn: vi.fn(async () => undefined),
    ...over,
  } as JobPapersIo
}

afterEach(() => cleanup())

describe('JobPapersGate, an office login with no file', () => {
  it('says what to press on their own desk and opens that desk in a new tab', async () => {
    const io = fakeIo()
    resetJobsClosedToMeForTest(io)
    renderWithProviders(<JobPapersGate jobId="job-1" io={io} />)
    expect(await screen.findByText('Your login is not tied to your file yet. Open your desk and press Create roster row or Link account. Then come back here and sign.')).toBeTruthy()
    const door = screen.getByRole('link', { name: 'Open your desk' })
    expect(door.getAttribute('href')).toBe('/people?person=u:3f0c2a44-1111-4222-8333-444455556666')
    expect(door.getAttribute('target')).toBe('_blank')
    // The office is not told to call the office.
    expect(screen.queryByRole('link', { name: 'Call office' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Read and sign/ })).toBeNull()
  })

  it('coming back to the tab reads the papers again, and the card offers Read and sign', async () => {
    const readMine = vi.fn<JobPapersIo['readMine']>(async () => owed)
    const io = fakeIo({ readMine })
    resetJobsClosedToMeForTest(io)
    renderWithProviders(<JobPapersGate jobId="job-1" io={io} />)
    await screen.findByRole('link', { name: 'Open your desk' })
    expect(readMine).toHaveBeenCalledTimes(1)
    // The card listens for the come-back in an effect, which runs after the paint that drew the link. Settle first,
    // or the event is fired at a card that is not listening yet and the papers are never read again (the queue's
    // build of #10173 lost that race once, 2026-11-28).
    await settle()
    // The roster row was made on the desk, in the other tab.
    readMine.mockResolvedValue({ ...owed, linked: true })
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await waitFor(() => expect(readMine).toHaveBeenCalledTimes(2))
    expect(await screen.findByRole('button', { name: 'Read and sign: ZZ Test site paper' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Open your desk' })).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
