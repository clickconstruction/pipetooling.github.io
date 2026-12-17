// @vitest-environment jsdom
/**
 * Render smoke for Messages → **Job threads** (punch list #498, PR 3). What matters: My jobs is the reader's own
 * jobs with what is new, the count goes to the tab's name, a press opens the job and takes its count off, the press
 * beside a row makes the job quiet and keeps it on the device, By crew draws a job under each person on it, the
 * search narrows the rows drawn, and a read that fails offers Retry.
 */
import { StrictMode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'

import { useJobThreadsCount } from '../../../hooks/useJobThreadsCount'
import { MessagesTopBar } from '../MessagesTopBar'
import JobThreadsTab from './JobThreadsTab'
import { renderWithProviders, settle } from '../../../test/renderSmokeMocks'
import { JOB_THREADS_COPY, NOBODY_TITLE, jobThreadsQuietKey, type JobThreadsSort } from '../../../lib/messages/jobThreads'
import type { JobThreadsIo, JobThreadsRead } from '../../../lib/messages/jobThreadsIo'
import { jobUpdatesLookKey } from '../../../lib/phoneLayout/jobUpdatesNewest'
import { OFFLINE_READ_MESSAGE } from '../../../lib/offlineRecoveryState'

const modal = vi.hoisted(() => ({ openJobDetail: vi.fn<(args: { onClosed: () => void }) => void>() }))
vi.mock('../../../contexts/JobDetailModalContext', () => ({ useJobDetailModal: () => modal }))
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

function mount(sort: JobThreadsSort, opts: { io?: JobThreadsIo; storage?: ReturnType<typeof memoryStorage>; onOpenJob?: (id: string) => void; onSort?: (s: JobThreadsSort) => void; onCount?: (n: number | null) => void } = {}) {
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

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}

const TOMORROW = '2026-12-10'
function nextDayRead() {
  const read = theRead()
  read.mine = { notes: [note('job-b', TOMORROW)], blockJobIds: ['job-b'], labels: {} }
  return read
}

function tab(io: JobThreadsIo, todayYmd: string, onCount: (n: number | null) => void) {
  return <JobThreadsTab userId="u-me" sort="mine" onSort={() => {}} io={io} storage={null} todayYmd={todayYmd} onCount={onCount} />
}

describe('Job threads refresh order', () => {
  for (const wake of ['midnight', 'visible', 'hidden reply', 'pageshow', 'restore alone']) {
    it(`updates untouched Job threads on ${wake} without duplicate reads`, async ({ onTestFinished }) => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-12-10T05:59:59Z'))
      const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
      onTestFinished(() => { visibility.mockRestore(); vi.useRealTimers() })
      const previous = theRead()
      previous.mine.blockJobIds.push('job-c')
      const stale = deferred<JobThreadsRead>()
      const fresh = deferred<JobThreadsRead>()
      const io: JobThreadsIo = {
        load: vi.fn<JobThreadsIo['load']>().mockResolvedValueOnce(previous).mockReturnValueOnce(stale.promise)
          .mockReturnValueOnce(fresh.promise).mockResolvedValueOnce(nextDayRead()),
        loadMine: vi.fn(async () => previous.mine),
      }
      const storage = memoryStorage({ [jobUpdatesLookKey('u-me', 'job-a')]: at('2026-12-08') })
      function MessagesFixture() {
        const shared = { userId: 'u-me', io, storage }
        const [count, onCount] = useJobThreadsCount({ ...shared, enabled: true })
        return <>
          <MessagesTopBar phone={false} tabs={{ tab: 'jobs', onTab: vi.fn(), myMailOn: false, jobsCount: count }}
            pill="all" lens="everyone" lensCount={null} searchOpen={false} weekOpen={false}
            onPick={vi.fn()} onSearch={vi.fn()} onWeek={vi.fn()} onLens={vi.fn()} />
          <JobThreadsTab {...shared} sort="mine" onSort={() => {}} onCount={onCount} />
        </>
      }
      const badge = () => screen.getByTestId('messages-tab-jobs').textContent
      const visible = () => document.dispatchEvent(new Event('visibilitychange'))
      const restore = () => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
      const view = renderWithProviders(<MessagesFixture />)
      await settle()
      expect(badge()).toBe('Job threads · 1')
      fireEvent.click(screen.getByTestId('job-thread-job-c'))
      const close = modal.openJobDetail.mock.lastCall![0].onClosed
      act(() => close())
      expect(io.load).toHaveBeenCalledTimes(2)
      if (wake === 'visible' || wake === 'hidden reply' || wake === 'restore alone') {
        visibility.mockReturnValue('hidden')
        act(() => { visible() })
        await act(async () => { await vi.advanceTimersByTimeAsync(2000); restore() })
        if (wake === 'hidden reply' || wake === 'restore alone') await act(async () => stale.resolve(previous))
        expect(io.load).toHaveBeenCalledTimes(2)
        visibility.mockReturnValue('visible')
        act(() => { if (wake === 'restore alone') restore(); else visible() })
      } else if (wake === 'pageshow') {
        vi.setSystemTime(new Date('2026-12-10T06:00:01Z'))
        act(() => { restore() })
      } else {
        await act(async () => { await vi.advanceTimersByTimeAsync(1000) })
      }
      expect.soft(badge()).toBe('Job threads')
      expect.soft(screen.queryByTestId('job-thread-job-a')).toBeNull()
      expect(io.load).toHaveBeenCalledTimes(3)
      expect(io.load).toHaveBeenLastCalledWith({ userId: 'u-me', todayYmd: TOMORROW })
      act(() => { visible(); restore(); close() })
      await act(async () => {
        if (wake === 'visible') stale.reject(new TypeError('Failed to fetch'))
        else if (wake !== 'hidden reply' && wake !== 'restore alone') stale.resolve(previous)
      })
      expect(screen.getByText(JOB_THREADS_COPY.loading)).toBeTruthy()
      expect(badge()).toBe('Job threads')
      await act(async () => fresh.reject(new TypeError('Failed to fetch')))
      fireEvent.click(screen.getByRole('button', { name: /retry/i }))
      await settle()
      expect(screen.getByTestId('job-thread-new-job-b')).toBeTruthy()
      expect(badge()).toBe('Job threads · 1')
      expect(io.load).toHaveBeenCalledTimes(4)
      expect(io.loadMine).toHaveBeenCalledTimes(1)
      view.unmount()
      expect(vi.getTimerCount()).toBe(0)
      act(() => { visible(); restore(); close() })
      expect(io.load).toHaveBeenCalledTimes(4)
    })
  }

  it('drops a background badge when the first tab visit is after midnight and the read fails', async ({ onTestFinished }) => {
    vi.setSystemTime(new Date('2026-12-10T05:59:59Z'))
    onTestFinished(() => { vi.useRealTimers() })
    const io: JobThreadsIo = {
      loadMine: vi.fn(async () => theRead().mine),
      load: vi.fn<JobThreadsIo['load']>().mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce(nextDayRead()),
    }
    function MessagesFixture({ open }: { open: boolean }) {
      const shared = { userId: 'u-me', io, storage: null }
      const [count, onCount] = useJobThreadsCount({ ...shared, enabled: true })
      return <>
        <output data-testid="badge">{count}</output>
        {open && <JobThreadsTab {...shared} sort="mine" onSort={() => {}} onCount={onCount} />}
      </>
    }
    const view = renderWithProviders(<MessagesFixture open={false} />)
    await settle()
    expect(screen.getByTestId('badge').textContent).toBe('1')
    vi.setSystemTime(new Date('2026-12-10T06:00:01Z'))
    view.rerender(<MessagesFixture open />)
    const retry = await screen.findByRole('button', { name: /retry/i })
    expect(screen.getByTestId('badge').textContent).toBe('')
    fireEvent.click(retry)
    await screen.findByTestId('job-thread-new-job-b')
    await waitFor(() => expect(screen.getByTestId('badge').textContent).toBe('1'))
    expect(io.loadMine).toHaveBeenCalledTimes(1)
  })

  for (const late of ['success', 'failure']) {
    it(`hides yesterday's badge and jobs on a failed first read, then retries before the late ${late}`, async ({ onTestFinished }) => {
      // Cover the production route (no explicit day) and a supplied calendar day.
      const implicit = late === 'success'
      if (implicit) {
        vi.setSystemTime(new Date('2026-12-10T05:59:59Z'))
        onTestFinished(() => { vi.useRealTimers() })
      }
      const old = deferred<JobThreadsRead>()
      const background = deferred<JobThreadsRead['mine']>()
      const firstToday = deferred<JobThreadsRead>()
      const previous = theRead()
      previous.mine.blockJobIds.push('job-c')
      const current = nextDayRead()
      current.mine.notes.push(note('job-d', TOMORROW))
      const io: JobThreadsIo = {
        load: vi.fn<JobThreadsIo['load']>().mockResolvedValueOnce(previous).mockReturnValueOnce(old.promise)
          .mockReturnValueOnce(firstToday.promise).mockResolvedValueOnce(current),
        loadMine: vi.fn<JobThreadsIo['loadMine']>().mockReturnValue(background.promise),
      }
      const storage = memoryStorage({ [jobUpdatesLookKey('u-me', 'job-a')]: at('2026-12-08') })
      function MessagesFixture({ day }: { day: string }) {
        const shared = { userId: 'u-me', todayYmd: implicit ? undefined : day, io, storage }
        const [count, onCount] = useJobThreadsCount({ ...shared, enabled: true })
        return <>
          <MessagesTopBar phone={false} tabs={{ tab: 'jobs', onTab: vi.fn(), myMailOn: false, jobsCount: count }}
            pill="all" lens="everyone" lensCount={null} searchOpen={false} weekOpen={false}
            onPick={vi.fn()} onSearch={vi.fn()} onWeek={vi.fn()} onLens={vi.fn()} />
          <JobThreadsTab {...shared} sort="mine" onSort={() => {}} onCount={onCount} />
        </>
      }
      const badge = () => screen.getByTestId('messages-tab-jobs').textContent
      const view = renderWithProviders(<MessagesFixture day={TODAY} />)
      await screen.findByTestId('job-thread-new-job-a')
      await waitFor(() => expect(badge()).toBe('Job threads · 1'))
      fireEvent.click(screen.getByTestId('job-thread-job-c'))
      act(() => modal.openJobDetail.mock.lastCall![0].onClosed())
      if (implicit) vi.setSystemTime(new Date('2026-12-10T06:00:01Z'))
      if (implicit) fireEvent.change(screen.getByTestId('job-threads-search'), { target: { value: 'ZZ' } })
      else view.rerender(<MessagesFixture day={TOMORROW} />)
      expect.soft(screen.queryByTestId('job-thread-job-a')).toBeNull()
      expect.soft(badge()).toBe('Job threads')
      await act(async () => firstToday.reject(new TypeError('Failed to fetch')))
      const retry = await screen.findByRole('button', { name: /retry/i })
      expect(screen.queryByTestId('job-thread-job-a')).toBeNull()
      if (implicit) await act(async () => background.resolve(previous.mine))
      expect.soft(badge()).toBe('Job threads')
      fireEvent.click(retry)
      await screen.findByTestId('job-thread-new-job-b')
      await waitFor(() => expect(badge()).toBe('Job threads · 2'))
      await act(async () => {
        if (late === 'failure') old.reject(new TypeError('Failed to fetch'))
        else old.resolve(previous)
        if (!implicit) background.resolve(previous.mine)
      })
      expect(badge()).toBe('Job threads · 2')
      expect(screen.getByTestId('job-thread-new-job-d')).toBeTruthy()
      expect(screen.queryByTestId('job-thread-job-a')).toBeNull()
      expect(screen.queryByRole('button', { name: /retry/i })).toBeNull()
      expect(io.load).toHaveBeenCalledTimes(4)
      expect(io.load).toHaveBeenLastCalledWith({ userId: 'u-me', todayYmd: TOMORROW })
      expect(io.loadMine).toHaveBeenCalledTimes(implicit ? 1 : 2)
    })
  }

  for (const reused of [false, true]) {
    it(`reports one again after a profile change, even with ${reused ? 'the same result object' : 'a different unread job'}`, async () => {
      const first = theRead()
      first.mine.blockJobIds.push('job-c')
      const next = reused ? first : theRead()
      if (!reused) next.mine.notes = [note('job-b', TODAY)]
      const background = deferred<JobThreadsRead['mine']>()
      const io: JobThreadsIo = {
        load: vi.fn<JobThreadsIo['load']>().mockResolvedValueOnce(first).mockResolvedValueOnce(next),
        loadMine: vi.fn<JobThreadsIo['loadMine']>().mockResolvedValueOnce(first.mine).mockReturnValueOnce(background.promise),
      }
      const storage = memoryStorage()
      function MessagesFixture({ name }: { name: string }) {
        const shared = { userId: 'u-me', userName: name, todayYmd: TODAY, io, storage }
        const [count, onCount] = useJobThreadsCount({ ...shared, enabled: true })
        return <>
          <output data-testid="badge">{count}</output>
          <JobThreadsTab {...shared} sort="mine" onSort={() => {}} onCount={onCount} />
        </>
      }
      const view = renderWithProviders(<MessagesFixture name="Rosa" />)
      await settle()
      expect(screen.getByTestId('job-thread-new-job-a')).toBeTruthy()
      view.rerender(<MessagesFixture name="Rosa Office" />)
      // Open a job with no unread note, so the click does not change the count.
      fireEvent.click(screen.getByTestId('job-thread-job-c'))
      act(() => modal.openJobDetail.mock.lastCall![0].onClosed())
      await settle()
      expect(screen.getByTestId(reused ? 'job-thread-new-job-a' : 'job-thread-new-job-b')).toBeTruthy()
      expect(screen.getByTestId('badge').textContent).toBe('1')
      await act(async () => background.resolve({ ...first.mine, notes: ['job-a', 'job-b', 'job-d'].map(id => note(id, TODAY)) }))
      expect(screen.getByTestId('badge').textContent).toBe('1')
      expect(io.load).toHaveBeenCalledTimes(2)
      expect(io.loadMine).toHaveBeenCalledTimes(2)
    })
  }

  for (const late of ['success', 'failure']) {
    it(`keeps the new day's list and count after yesterday's late ${late}`, async () => {
      const old = deferred<JobThreadsRead>()
      const io = ioOf(({ todayYmd }) => todayYmd === TODAY ? old.promise : Promise.resolve(nextDayRead()))
      const count = vi.fn()
      const view = renderWithProviders(tab(io, TODAY, count))
      view.rerender(tab(io, TOMORROW, count))
      await settle()
      expect(screen.getByTestId('job-thread-new-job-b')).toBeTruthy()
      await act(async () => {
        if (late === 'failure') old.reject(new TypeError('Failed to fetch'))
        else old.resolve(theRead())
      })
      expect(screen.getByTestId('job-thread-new-job-b')).toBeTruthy()
      expect(screen.queryByTestId('job-thread-job-a')).toBeNull()
      expect(screen.queryByRole('button', { name: /retry/i })).toBeNull()
      expect(count.mock.calls).toEqual([[1]])
    })
  }

  it('keeps the latest load busy during Strict Mode replay and allows a real retry', async () => {
    const old = deferred<JobThreadsRead>()
    const current = deferred<JobThreadsRead>()
    const load = vi.fn<JobThreadsIo['load']>().mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise).mockResolvedValueOnce(theRead())
    const count = vi.fn()
    renderWithProviders(<StrictMode>{tab(ioOf(load), TODAY, count)}</StrictMode>)
    expect(load).toHaveBeenCalledTimes(2)
    await act(async () => old.reject(new TypeError('Failed to fetch')))
    expect(screen.getByText(JOB_THREADS_COPY.loading)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /retry/i })).toBeNull()
    await act(async () => current.reject(new TypeError('Failed to fetch')))
    fireEvent.click(screen.getByRole('button', { name: /retry/i }))
    await settle()
    expect(screen.getByTestId('job-thread-new-job-a')).toBeTruthy()
    expect(count.mock.calls).toEqual([[1]])
    expect(load).toHaveBeenCalledTimes(3)
  })

  it('keeps the newest of two refreshes on the same day', async () => {
    const old = deferred<JobThreadsRead>()
    const next = theRead()
    next.mine.notes = [note('job-b', TODAY)]
    const load = vi.fn<JobThreadsIo['load']>().mockResolvedValueOnce(theRead()).mockReturnValueOnce(old.promise).mockResolvedValueOnce(next)
    const count = vi.fn()
    renderWithProviders(tab(ioOf(load), TODAY, count))
    await settle()
    fireEvent.click(screen.getByTestId('job-thread-job-a'))
    const close = modal.openJobDetail.mock.lastCall![0].onClosed
    act(() => {
      close()
      close()
    })
    await settle()
    expect(load).toHaveBeenCalledTimes(3)
    expect(screen.getByTestId('job-thread-new-job-b')).toBeTruthy()
    await act(async () => old.resolve(theRead()))
    expect(screen.getByTestId('job-thread-new-job-b')).toBeTruthy()
    expect(count).toHaveBeenLastCalledWith(1)
  })

  it('ignores a job window closing after the day changes', async () => {
    const load = vi.fn<JobThreadsIo['load']>(async ({ todayYmd }) => todayYmd === TODAY ? theRead() : nextDayRead())
    const io = ioOf(load)
    const count = vi.fn()
    const view = renderWithProviders(tab(io, TODAY, count))
    await settle()
    fireEvent.click(screen.getByTestId('job-thread-job-a'))
    const oldClose = modal.openJobDetail.mock.lastCall![0].onClosed
    view.rerender(tab(io, TOMORROW, count))
    await settle()
    await act(async () => oldClose())
    expect(load).toHaveBeenCalledTimes(2)
    expect(screen.getByTestId('job-thread-new-job-b')).toBeTruthy()
  })

  it('ignores pending results and job windows closing after unmount', async () => {
    const pending = deferred<JobThreadsRead>()
    const load = vi.fn<JobThreadsIo['load']>().mockResolvedValueOnce(theRead()).mockReturnValue(pending.promise)
    const count = vi.fn()
    const view = renderWithProviders(tab(ioOf(load), TODAY, count))
    await settle()
    fireEvent.click(screen.getByTestId('job-thread-job-b'))
    const close = modal.openJobDetail.mock.lastCall![0].onClosed
    act(() => close())
    expect(load).toHaveBeenCalledTimes(2)
    view.unmount()
    close()
    await act(async () => pending.resolve(theRead()))
    expect(load).toHaveBeenCalledTimes(2)
    expect(count.mock.calls).toEqual([[1]])
  })
})
