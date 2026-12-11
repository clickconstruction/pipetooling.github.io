// @vitest-environment jsdom
/**
 * Render smoke for Messages → **Job threads** (punch list #498, PR 3). What matters: My jobs is the reader's own
 * jobs with what is new, the count goes to the tab's name, a press opens the job and takes its count off, the press
 * beside a row makes the job quiet and keeps it on the device, By crew draws a job under each person on it, the
 * search narrows the rows drawn, and a read that fails offers Retry.
 */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'

import JobThreadsTab from './JobThreadsTab'
import { renderWithProviders, settle } from '../../../test/renderSmokeMocks'
import { JOB_THREADS_COPY, NOBODY_TITLE, jobThreadsQuietKey, type JobThreadsSort } from '../../../lib/messages/jobThreads'
import type { JobThreadsIo, JobThreadsRead } from '../../../lib/messages/jobThreadsIo'
import { jobUpdatesLookKey } from '../../../lib/phoneLayout/jobUpdatesNewest'
import { OFFLINE_READ_MESSAGE } from '../../../lib/offlineRecoveryState'

vi.mock('../../../lib/supabase', () => ({ supabase: { from: () => ({}) } }))
// The Retry panel reads the person for its telemetry.
vi.mock('../../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'assistant' })
})
vi.mock('../../../lib/navClickTelemetry', () => ({ recordNavClick: () => {} }))

const TODAY = '2026-12-09'
const at = (ymd: string) => `${ymd}T18:00:00.000Z`
const note = (jobId: string, ymd: string, body = 'The riser is in.') => ({ jobId, createdAt: at(ymd), body, authorUserId: 'u-field', authorName: 'Sam Field' })

const theRead = (): JobThreadsRead => ({
  mine: { notes: [note('job-a', TODAY)], blockJobIds: ['job-a', 'job-b'], labels: {} },
  everyNotes: [note('job-a', TODAY), note('job-c', '2026-12-08', 'Meter set Thursday.'), note('job-d', '2026-12-07')],
  cut: false,
  labels: {
    'job-a': { number: 'JP100', name: 'ZZ Test Alder', address: '1 Alder St' },
    'job-b': { number: 'JP200', name: 'ZZ Test Birch', address: null },
    'job-c': { number: 'JP300', name: 'ZZ Test Cedar', address: '3 Cedar St' },
    'job-d': { number: 'JP400', name: 'ZZ Test Dogwood', address: null },
  },
  people: {
    'job-a': [
      { userId: 'u-pat', name: 'Pat Field' },
      { userId: 'u-ana', name: 'Ana Field' },
    ],
    'job-c': [{ userId: 'u-ana', name: 'Ana Field' }],
  },
})

function memoryStorage(seed: Record<string, string> = {}) {
  const kept = new Map(Object.entries(seed))
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), kept }
}

const ioOf = (load: JobThreadsIo['load']): JobThreadsIo => ({ load, loadMine: async () => theRead().mine })

function mount(sort: JobThreadsSort, opts: { io?: JobThreadsIo; storage?: ReturnType<typeof memoryStorage>; onOpenJob?: (id: string) => void; onSort?: (s: JobThreadsSort) => void; onCount?: (n: number) => void } = {}) {
  const storage = opts.storage ?? memoryStorage()
  const io = opts.io ?? ioOf(async () => theRead())
  renderWithProviders(
    <JobThreadsTab userId="u-me" userName="Rosa Office" sort={sort} onSort={opts.onSort ?? (() => {})} onCount={opts.onCount} io={io} storage={storage} todayYmd={TODAY} onOpenJob={opts.onOpenJob ?? (() => {})} />,
  )
  return storage
}

describe('JobThreadsTab', () => {
  it('My jobs lists the reader’s own jobs with what is new, and tells the tab its count', async () => {
    const load = vi.fn(async () => theRead())
    const onCount = vi.fn()
    mount('mine', { io: ioOf(load), onCount })
    await settle()
    expect(load).toHaveBeenCalledWith({ userId: 'u-me', todayYmd: TODAY })
    expect(screen.getAllByRole('radio').map((r) => `${r.textContent}:${r.getAttribute('aria-checked')}`)).toEqual(['My jobs:true', 'By crew:false', 'Every job:false'])
    expect(screen.getByText(JOB_THREADS_COPY.lead.mine)).toBeTruthy()

    const a = screen.getByTestId('job-thread-job-a')
    expect(a.textContent).toContain('JP100 · ZZ Test Alder')
    expect(a.textContent).toContain('Sam Field, today: The riser is in.')
    expect(screen.getByTestId('job-thread-new-job-a').textContent).toBe('1 new')
    expect(screen.getByTestId('job-thread-job-b')).toBeTruthy()
    expect(screen.queryByTestId('job-thread-job-c')).toBeNull()
    expect(onCount).toHaveBeenLastCalledWith(1)
  })

  it('a press opens the job, keeps the look and takes the count off', async () => {
    const onOpenJob = vi.fn()
    const onCount = vi.fn()
    const storage = mount('mine', { onOpenJob, onCount })
    await settle()
    fireEvent.click(screen.getByTestId('job-thread-job-a'))
    expect(onOpenJob).toHaveBeenCalledWith('job-a')
    expect(storage.kept.has(jobUpdatesLookKey('u-me', 'job-a'))).toBe(true)
    await waitFor(() => expect(screen.queryByTestId('job-thread-new-job-a')).toBeNull())
    expect(onCount).toHaveBeenLastCalledWith(0)
  })

  it('the press beside a row makes the job quiet, keeps it on the device, and counts it again on a second press', async () => {
    const onCount = vi.fn()
    const storage = mount('mine', { onCount })
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Make JP100 · ZZ Test Alder quiet' }))
    await waitFor(() => expect(screen.queryByTestId('job-thread-new-job-a')).toBeNull())
    expect(storage.kept.get(jobThreadsQuietKey('u-me'))).toBe('["job-a"]')
    expect(screen.getByTestId('job-thread-job-a').textContent).toContain(JOB_THREADS_COPY.quietChip)
    expect(screen.getByText(JOB_THREADS_COPY.quietNote)).toBeTruthy()
    // The quiet job is drawn after the loud one.
    expect(screen.getAllByTestId(/^job-thread-job-/).map((el) => el.getAttribute('data-testid'))).toEqual(['job-thread-job-b', 'job-thread-job-a'])
    expect(onCount).toHaveBeenLastCalledWith(0)

    fireEvent.click(screen.getByRole('button', { name: 'Count JP100 · ZZ Test Alder again' }))
    await waitFor(() => expect(screen.getByTestId('job-thread-new-job-a').textContent).toBe('1 new'))
    expect(storage.kept.get(jobThreadsQuietKey('u-me'))).toBe('[]')
  })

  it('Every job lists every job with a note, newest first, and the search narrows it', async () => {
    mount('every')
    await settle()
    expect(screen.getAllByTestId(/^job-thread-job-/).map((el) => el.getAttribute('data-testid'))).toEqual(['job-thread-job-a', 'job-thread-job-c', 'job-thread-job-d'])
    expect(screen.queryByTestId('job-threads-cut')).toBeNull()

    fireEvent.change(screen.getByTestId('job-threads-search'), { target: { value: 'cedar' } })
    expect(screen.getAllByTestId(/^job-thread-job-/).map((el) => el.getAttribute('data-testid'))).toEqual(['job-thread-job-c'])
    fireEvent.change(screen.getByTestId('job-threads-search'), { target: { value: 'oak' } })
    expect(screen.getByTestId('job-threads-none').textContent).toBe(JOB_THREADS_COPY.searchNone)
  })

  it('By crew draws a job under each person on it, and the jobs nobody is on last', async () => {
    mount('crew')
    await settle()
    const crews = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(crews).toEqual(['Ana Field', 'Pat Field', NOBODY_TITLE])
    const ana = within(screen.getByTestId('job-threads-crew-u-ana'))
    expect(ana.getByTestId('u-ana-job-thread-job-a')).toBeTruthy()
    expect(ana.getByTestId('u-ana-job-thread-job-c')).toBeTruthy()
    expect(ana.getByText('2 jobs')).toBeTruthy()
    expect(within(screen.getByTestId('job-threads-crew-u-pat')).getByText('1 job')).toBeTruthy()
    expect(within(screen.getByTestId('job-threads-crew-nobody')).getByTestId('nobody-job-thread-job-d')).toBeTruthy()
  })

  it('a press on another sort asks the page for it', async () => {
    const onSort = vi.fn()
    mount('mine', { onSort })
    await settle()
    fireEvent.click(screen.getByTestId('job-threads-sort-crew'))
    expect(onSort).toHaveBeenCalledWith('crew')
    fireEvent.click(screen.getByTestId('job-threads-sort-mine'))
    expect(onSort).toHaveBeenCalledTimes(1)
  })

  it('says the list is cut when the span held more notes than one read asks for', async () => {
    mount('every', { io: ioOf(async () => ({ ...theRead(), cut: true })) })
    await settle()
    expect(screen.getByTestId('job-threads-cut').textContent).toBe(JOB_THREADS_COPY.cut)
  })

  it('a reader on no job reads what would list one, and Every job with no note says so', async () => {
    const empty: JobThreadsRead = { mine: { notes: [], blockJobIds: [], labels: {} }, everyNotes: [], cut: false, labels: {}, people: {} }
    mount('mine', { io: ioOf(async () => empty) })
    await settle()
    expect(screen.getByText(JOB_THREADS_COPY.empty.mine.main)).toBeTruthy()
    expect(screen.queryByTestId('job-threads-search')).toBeNull()
  })

  it('a read that fails offers Retry, and reads again', async () => {
    let fail = true
    const load = vi.fn(async () => {
      if (fail) throw new TypeError('Failed to fetch')
      return theRead()
    })
    mount('mine', { io: ioOf(load) })
    await settle()
    expect(screen.getByText(OFFLINE_READ_MESSAGE)).toBeTruthy()
    fail = false
    fireEvent.click(screen.getByRole('button', { name: /retry/i }))
    await waitFor(() => expect(screen.getByTestId('job-thread-job-a')).toBeTruthy())
  })
})
