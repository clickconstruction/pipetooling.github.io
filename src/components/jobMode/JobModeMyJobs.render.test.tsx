// @vitest-environment jsdom
/**
 * Render smoke for the Job Mode Inbox's **My jobs** (punch list #498, PR 2). What matters: a job the person is on
 * lists with its newest note and its count of new ones, a press opens the job and takes the count off, a person on
 * no job reads what would list one, and a read that fails offers Retry.
 */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'

import JobModeMyJobs from './JobModeMyJobs'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import { MY_JOBS_COPY, MY_JOBS_NO_NOTE_LINE } from '../../lib/jobMode/myJobs'
import type { MyJobsIo, MyJobsRead } from '../../lib/jobMode/myJobsIo'
import { jobUpdatesLookKey } from '../../lib/phoneLayout/jobUpdatesNewest'
import { OFFLINE_READ_MESSAGE } from '../../lib/offlineRecoveryState'

vi.mock('../../lib/supabase', () => ({ supabase: { from: () => ({}) } }))
// The Retry panel reads the person for its telemetry.
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'helpers' })
})
vi.mock('../../lib/navClickTelemetry', () => ({ recordNavClick: () => {} }))

const TODAY = '2026-12-09'
const at = (ymd: string) => `${ymd}T18:00:00.000Z`

const twoJobs = (): MyJobsRead => ({
  notes: [
    { jobId: 'job-a', createdAt: at(TODAY), body: 'The riser is in.', authorUserId: 'u-office', authorName: 'Rosa Office' },
    { jobId: 'job-a', createdAt: at('2026-12-08'), body: 'Meter set Thursday.', authorUserId: 'u-office', authorName: 'Rosa Office' },
  ],
  blockJobIds: ['job-a', 'job-b'],
  labels: {
    'job-a': { number: 'JP100', name: 'ZZ Test Alder', address: '1 Alder St' },
    'job-b': { number: 'JP200', name: 'ZZ Test Birch', address: null },
  },
})

function memoryStorage(seed: Record<string, string> = {}) {
  const kept = new Map(Object.entries(seed))
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), kept }
}

function mount(io: MyJobsIo, opts: { storage?: ReturnType<typeof memoryStorage>; onOpenJob?: (id: string) => void; fieldSeat?: boolean } = {}) {
  const storage = opts.storage ?? memoryStorage()
  renderWithProviders(<JobModeMyJobs userId="u-me" fieldSeat={opts.fieldSeat ?? true} io={io} storage={storage} todayYmd={TODAY} onOpenJob={opts.onOpenJob ?? (() => {})} />)
  return storage
}

describe('JobModeMyJobs', () => {
  it('lists each job with its newest note, and counts what is new', async () => {
    const load = vi.fn(async () => twoJobs())
    mount({ load })
    await settle()
    expect(load).toHaveBeenCalledWith({ userId: 'u-me', fieldSeat: true, todayYmd: TODAY })
    expect(screen.getByRole('heading', { name: MY_JOBS_COPY.heading })).toBeTruthy()

    const a = screen.getByTestId('my-job-job-a')
    expect(a.textContent).toContain('JP100 · ZZ Test Alder')
    expect(a.textContent).toContain('1 Alder St')
    expect(a.textContent).toContain('Rosa Office, today: The riser is in.')
    // No look is kept yet: only the note written today is new.
    expect(screen.getByTestId('my-job-new-job-a').textContent).toBe('1 new')
    expect(screen.getByTestId('my-jobs-new-count').textContent).toBe('1 new')

    const b = screen.getByTestId('my-job-job-b')
    expect(b.textContent).toContain(MY_JOBS_NO_NOTE_LINE)
    expect(screen.queryByTestId('my-job-new-job-b')).toBeNull()
    // The job with something new is drawn first.
    expect(screen.getAllByRole('button').map((el) => el.getAttribute('data-testid'))).toEqual(['my-job-job-a', 'my-job-job-b'])
  })

  it('counts from the look the Job updates row kept', async () => {
    const storage = memoryStorage({ [jobUpdatesLookKey('u-me', 'job-a')]: at('2026-12-07') })
    mount({ load: async () => twoJobs() }, { storage })
    await settle()
    expect(screen.getByTestId('my-job-new-job-a').textContent).toBe('2 new')
  })

  it('opens the job on a press, keeps the look and takes the count off', async () => {
    const onOpenJob = vi.fn()
    const storage = mount({ load: async () => twoJobs() }, { onOpenJob })
    await settle()
    fireEvent.click(screen.getByTestId('my-job-job-a'))
    expect(onOpenJob).toHaveBeenCalledWith('job-a')
    expect(storage.kept.get(jobUpdatesLookKey('u-me', 'job-a'))).toBeTruthy()
    await waitFor(() => expect(screen.queryByTestId('my-job-new-job-a')).toBeNull())
    expect(screen.queryByTestId('my-jobs-new-count')).toBeNull()
  })

  it('tells a person on no job what would list one', async () => {
    mount({ load: async () => ({ notes: [], blockJobIds: [], labels: {} }) })
    await settle()
    expect(screen.getByText(MY_JOBS_COPY.emptyMain)).toBeTruthy()
    expect(screen.getByText(MY_JOBS_COPY.emptyTail)).toBeTruthy()
    const section = screen.getByRole('region', { name: 'My jobs' })
    expect(section.id).toBe('inbox-jobs')
    section.focus()
    expect(document.activeElement).toBe(section)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('asks for an office seat’s jobs by job', async () => {
    const load = vi.fn(async () => twoJobs())
    mount({ load }, { fieldSeat: false })
    await settle()
    expect(load).toHaveBeenCalledWith({ userId: 'u-me', fieldSeat: false, todayYmd: TODAY })
  })

  it('a lost signal reads the offline sentence with Retry, and Retry reads the list again', async () => {
    let fail = true
    const load = vi.fn(async () => {
      if (fail) throw { message: 'TypeError: Failed to fetch', details: '', hint: '', code: '' }
      return twoJobs()
    })
    mount({ load })
    await waitFor(() => expect(screen.getByText(OFFLINE_READ_MESSAGE)).toBeTruthy())
    expect(screen.queryByTestId('my-job-job-a')).toBeNull()
    fail = false
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(screen.getByTestId('my-job-job-a')).toBeTruthy())
  })

  it('a refused read names its reason, with no Retry', async () => {
    mount({ load: async () => Promise.reject({ message: 'permission denied for table jobs_ledger_thread_notes', code: '42501', details: null, hint: null }) })
    await waitFor(() => expect(screen.getByText(`${MY_JOBS_COPY.loadFailed}. You don't have access to this record.`)).toBeTruthy())
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
  })
})
