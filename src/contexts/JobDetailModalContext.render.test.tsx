// @vitest-environment jsdom
/**
 * Render smoke for the Job window role branch (v2.2848). The provider decides
 * which surface a tapped job opens: the tabbed Job window (Job · Edit · Bill)
 * for roles whose full-ledger fetch RLS admits, or the read-only Job Detail
 * pane for everyone else. Before this branch, superintendent / estimator /
 * controller got the window, whose embedded edit form fetched null and closed
 * the whole thing ~1 s later — every desktop door to a job was dead for them.
 * Controller moved back to the window in v2.2920 once the jobs_ledger-family
 * policies admitted it (20260906010000_role_sweep_predicates).
 * What matters here: the read-only roles get a dialog with NO tab strip and no
 * "Job not found" toast, and the window roles still get the tabs.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'

import { JobDetailModalProvider, useJobDetailModal } from './JobDetailModalContext'
import { JobsListCacheProvider } from './JobsListCacheContext'
import { UpdateFocusOpenerBridgeProvider } from './UpdateFocusOpenerBridgeContext'
import { makeJob, renderWithProviders, settle } from '../test/renderSmokeMocks'

vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

// Mutable role so one file covers both branches; `useAuth` reads it per render.
let mockRole: string = 'dev'
vi.mock('../hooks/useAuth', async () => {
  const { makeUseAuthValue } = await import('../test/renderSmokeMocks')
  return {
    useAuth: () => makeUseAuthValue({ role: mockRole }),
    useOptionalAuth: () => makeUseAuthValue({ role: mockRole }),
    AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  }
})

const windowJob = makeJob({ id: 'job-1', hcp_number: '9001', job_name: 'Kitchen rough-in' })

// The full-ledger fetch: resolves for the window roles (RLS would admit them);
// returns null for everyone else — exactly what prod RLS does, and what made the
// embedded edit form toast + close the window.
const fullFetch = vi.fn(async () => (mockRole === 'dev' || mockRole === 'controller' ? windowJob : null))
vi.mock('../lib/fetchJobWithDetailsById', () => ({
  fetchJobWithDetailsById: () => fullFetch(),
}))

const recordNavClick = vi.fn()
vi.mock('../lib/navClickTelemetry', () => ({
  recordNavClick: (...args: unknown[]) => recordNavClick(...args),
}))

beforeAll(async () => {
  vi.stubGlobal('scrollTo', vi.fn())
  // The provider loads its two windows on demand (`lazyWindow`). Loading them here is the app's own warm-up:
  // an open then finds the window ready, inside the queries' one second.
  await Promise.all([import('../components/jobs/JobWindowModal'), import('../components/jobs/DetailJobModal')])
}, 120_000)

function Opener() {
  const ctx = useJobDetailModal()
  return (
    <button
      type="button"
      onClick={() =>
        ctx?.openJobDetail({
          jobId: 'job-1',
          prefillRowLabel: '9001 · Kitchen rough-in',
          assignedJobsRows: [
            {
              id: 'job-1',
              hcp_number: '9001',
              job_name: 'Kitchen rough-in',
              job_address: '1 Main St',
              google_drive_link: null,
              job_pictures_link: null,
              job_plans_link: null,
              revenue: null,
            } as never,
          ],
        })
      }
    >
      open job
    </button>
  )
}

const onClosedSpy = vi.fn()
/** A door that opens the job with `onClosed` (v2.4628), as the Lien desk's doors do. */
function OpenerWithClosed() {
  const ctx = useJobDetailModal()
  return (
    <>
      <button type="button" onClick={() => ctx?.openJobDetail({ jobId: 'job-1', assignedJobsRows: [], onClosed: onClosedSpy })}>
        open job with onClosed
      </button>
      <button type="button" onClick={() => ctx?.closeJobDetail()}>
        close it
      </button>
    </>
  )
}

function renderTree(role: string) {
  mockRole = role
  recordNavClick.mockClear()
  fullFetch.mockClear()
  return renderWithProviders(
    <UpdateFocusOpenerBridgeProvider>
      <JobsListCacheProvider>
        <JobDetailModalProvider>
          <Opener />
          <OpenerWithClosed />
        </JobDetailModalProvider>
      </JobsListCacheProvider>
    </UpdateFocusOpenerBridgeProvider>,
  )
}

describe('JobDetailModalProvider role branch', () => {
  it('a helper whose job cannot be read is offered Check again under the not-found line, and an office role is not (finding 12)', async () => {
    const view = renderTree('helpers')
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'open job with onClosed' }))
    expect(await screen.findByText('Job not found or you do not have access.')).toBeTruthy()
    const check = await screen.findByTestId('job-not-found-check')
    expect(check.textContent).toContain('This job may be waiting on a paper you sign. Check again to bring the paper up.')
    const press = screen.getByRole('button', { name: 'Check again' })
    expect(press.style.minHeight).toBe('44px')
    // The press reads the lock and the job again. With nothing changed, the line stands and the press comes back.
    fireEvent.click(press)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Check again' })).toBeTruthy())
    expect(screen.getByText('Job not found or you do not have access.')).toBeTruthy()
    view.unmount()

    renderTree('assistant')
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'open job with onClosed' }))
    expect(await screen.findByText('Job not found or you do not have access.')).toBeTruthy()
    expect(screen.queryByTestId('job-not-found-check')).toBeNull()
  })

  it('superintendent: opens the read-only pane — no tab strip, no self-close, telemetry says read-only', async () => {
    renderTree('superintendent')
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'open job' }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toBeTruthy()
    // The pane's own status pills are tabs too — the window's Edit / Bill are what must be absent.
    expect(screen.queryByRole('tab', { name: 'Edit' })).toBeNull()
    expect(screen.queryByRole('tab', { name: 'Bill' })).toBeNull()
    // The pane stays open (the window used to close itself ~1 s in).
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByRole('dialog')).toBeTruthy()
    expect(screen.queryByText('Job not found or you do not have access.')).toBeNull()
    // The edit form never mounted, so the full-ledger fetch never ran.
    expect(fullFetch).not.toHaveBeenCalled()
    expect(recordNavClick).toHaveBeenCalledWith(expect.any(String), 'superintendent', 'job_window_opened', '#read-only')
  })

  it('estimator takes the same read-only branch', async () => {
    for (const role of ['estimator']) {
      const view = renderTree(role)
      await settle()
      fireEvent.click(screen.getByRole('button', { name: 'open job' }))
      await screen.findByRole('dialog')
      expect(screen.queryByRole('tab', { name: 'Edit' })).toBeNull()
      expect(screen.queryByRole('tab', { name: 'Bill' })).toBeNull()
      expect(recordNavClick).toHaveBeenCalledWith(expect.any(String), role, 'job_window_opened', '#read-only')
      view.unmount()
    }
  })

  it('controller: gets the tabbed Job window now that the jobs_ledger policies admit it (v2.2920)', async () => {
    renderTree('controller')
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'open job' }))
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Edit' })).toBeTruthy())
    expect(screen.getByRole('tab', { name: 'Bill' })).toBeTruthy()
    expect(recordNavClick).toHaveBeenCalledWith(expect.any(String), 'controller', 'job_window_opened', '#window')
  })

  it('dev: still gets the tabbed Job window', async () => {
    renderTree('dev')
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'open job' }))
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Edit' })).toBeTruthy())
    expect(screen.getByRole('tab', { name: 'Bill' })).toBeTruthy()
    expect(recordNavClick).toHaveBeenCalledWith(expect.any(String), 'dev', 'job_window_opened', '#window')
  })
})

describe('JobDetailModalProvider · onClosed (v2.4628)', () => {
  it('fires once when the window closes by any route, and never on open', async () => {
    onClosedSpy.mockClear()
    renderTree('superintendent')
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'open job with onClosed' }))
    await screen.findByRole('dialog')
    expect(onClosedSpy).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'close it' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(onClosedSpy).toHaveBeenCalledTimes(1)
    // A second close finds nothing to call.
    fireEvent.click(screen.getByRole('button', { name: 'close it' }))
    expect(onClosedSpy).toHaveBeenCalledTimes(1)
  })
})
