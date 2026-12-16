// @vitest-environment jsdom
/**
 * Render tests for the tabbed Job window (v2.1675) — Job · Edit · Bill in one
 * modal. What matters here: the three tabs show the right pane, everything
 * stays MOUNTED across tab switches (typed-but-unsaved form state must
 * survive), the Bill tab carries the billing half and the Edit tab doesn't,
 * and the ✕ routes through the form's guarded close. Section internals are
 * covered by the form's own section tests.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'

import { JobWindowModal } from './JobWindowModal'
import { UpdateFocusOpenerBridgeProvider } from '../../contexts/UpdateFocusOpenerBridgeContext'
import { makeJob, renderSettled, renderWithProviders } from '../../test/renderSmokeMocks'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})

const windowJob = makeJob({ id: 'job-1', hcp_number: '9001', job_name: 'Kitchen rough-in' })

vi.mock('../../lib/fetchJobWithDetailsById', () => ({
  fetchJobWithDetailsById: async () => windowJob,
}))

vi.mock('../projects/ProjectsJobHistoryTab', () => ({
  ProjectsJobHistoryTab: ({ jobId }: { jobId?: string | null }) => <div data-testid="history-grid-stub">history for {jobId}</div>,
}))

// The lien timeline above the grid (v2.3879) has its own render test; here it is a stub that names its job.
vi.mock('./JobHistoryLienTimeline', () => ({
  default: ({ timeline }: { timeline: { steps: unknown[] } }) => <div data-testid="history-lien-timeline-stub">timeline with {timeline.steps.length} steps</div>,
}))

// The Documents pane (v2.4491) has its own render test; here it is a stub that names its job.
vi.mock('./JobWindowDocumentsTab', () => ({
  JobWindowDocumentsTab: ({ job }: { job: { id: string } }) => <div data-testid="documents-tab-stub">documents for {job.id}</div>,
}))

beforeAll(() => {
  vi.stubGlobal('scrollTo', vi.fn())
})

function windowUi(onClose: () => void, initialTab: 'job' | 'edit' | 'bill' | 'costs' | 'history' = 'job', authRole = 'dev') {
  return (
    <UpdateFocusOpenerBridgeProvider>
      <JobWindowModal
        jobId="job-1"
        initialTab={initialTab}
        onClose={onClose}
        authRole={authRole}
        scheduleContext={null}
        assignedJobsRows={[]}
        initialJob={windowJob}
        billingCustomerHighlightInitial={false}
        fixturesSectionHighlightInitial={false}
        jobPicturesLinkHighlightInitial={false}
        alsoOpenCreateCustomerModal={false}
        onSaved={null}
      />
    </UpdateFocusOpenerBridgeProvider>
  )
}

function renderWindow(onClose: () => void, initialTab: 'job' | 'edit' | 'bill' | 'costs' | 'history' = 'job') {
  return renderWithProviders(windowUi(onClose, initialTab))
}

const tab = (name: string) => screen.getByRole('tab', { name })

describe('JobWindowModal', () => {
  it('the ? at the end of the tab bar opens the card of what each tab holds (punch list #187 PR 3)', async () => {
    await renderSettled(windowUi(vi.fn()), {
      loaded: async () => {
        await screen.findByDisplayValue('Kitchen rough-in')
      },
    })
    fireEvent.click(screen.getByRole('button', { name: 'What this window holds' }))
    const card = screen.getByTestId('legend-card-job-window')
    expect(card.textContent).toContain('Documents')
    expect(card.textContent).toContain('The icons')
    expect((screen.getByTestId('legend-card-job-window-guide') as HTMLAnchorElement).getAttribute('href')).toBe('/help?g=job-window-tabs&via=legend')
    fireEvent.click(within(card).getByRole('button', { name: 'Close' }))
    expect(screen.queryByTestId('legend-card-job-window')).toBeNull()
  })

  it('Documents is the last tab: it mounts on first visit, hides the form pane and stays mounted (v2.4491)', async () => {
    await renderSettled(windowUi(vi.fn()), {
      loaded: async () => {
        await screen.findByRole('button', { name: 'Add job account' })
        await screen.findByDisplayValue('Kitchen rough-in')
      },
    })
    expect(screen.queryByTestId('documents-tab-stub')).toBeNull()
    fireEvent.click(tab('Documents'))
    await waitFor(() => expect(screen.getByTestId('documents-tab-stub').textContent).toBe('documents for job-1'))
    expect(tab('Documents').getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('tabpanel', { name: 'Documents' })).toBeTruthy()
    fireEvent.click(tab('Job'))
    expect(screen.getByTestId('documents-tab-stub')).toBeTruthy()
  })

  it('History is the fourth tab: it mounts the single-job day grid on first visit and hides the form pane (T5-05)', async () => {
    // Let the window finish its first load before touching the tabs (the other tests
    // here do the same): the Job pane's header icons and the form's name field both
    // land once the stubbed job is in. Clicking History mid-load parks the lazy pane's
    // reveal (a low-priority Suspense retry) behind that re-render cascade, and on a
    // busy machine the 1s wait below runs out before React gets to it (v2.3771).
    await renderSettled(windowUi(vi.fn()), {
      loaded: async () => {
        await screen.findByRole('button', { name: 'Add job account' })
        await screen.findByDisplayValue('Kitchen rough-in')
      },
    })
    expect(tab('History')).toBeTruthy()
    expect(screen.queryByTestId('history-grid-stub')).toBeNull()
    fireEvent.click(tab('History'))
    await waitFor(() => expect(screen.getByTestId('history-grid-stub').textContent).toBe('history for job-1'))
    expect(screen.getByTestId('history-lien-timeline-stub').textContent).toBe('timeline with 6 steps')
    expect(tab('History').getAttribute('aria-selected')).toBe('true')
    fireEvent.click(tab('Job'))
    // Stays mounted (state survives), just hidden.
    expect(screen.getByTestId('history-grid-stub')).toBeTruthy()
  })
  it('at desktop the title row sits above the tabs with the number, the name, the ? and the ✕, and the pane keeps its own title out (v2.6539)', async () => {
    await renderSettled(windowUi(vi.fn()), {
      loaded: async () => {
        await screen.findByDisplayValue('Kitchen rough-in')
      },
    })
    const head = screen.getByTestId('job-window-head')
    expect(screen.getByRole('button', { name: 'Review issue' })).toBeTruthy()
    expect(head.textContent).toContain('9001')
    expect(head.textContent).toContain('Kitchen rough-in')
    expect(within(head).getByLabelText('Close job window').getAttribute('title')).toBe('Close · esc')
    expect(within(head).getByRole('button', { name: 'What this window holds' })).toBeTruthy()
    // The window is named by its own title row, and the tab strip follows it.
    const dialog = screen.getByRole('dialog', { name: /Kitchen rough-in/ })
    expect(dialog.querySelector('[data-testid="job-window-head"] + [role="tablist"]')).toBeTruthy()
    expect(document.getElementById('detail-job-modal-title')).toBeNull()
    expect(screen.queryByText('esc to close')).toBeNull()
  })

  it('opens on the Job tab with Edit, Bill and Costs available, one ✕, no per-pane Close', async () => {
    renderWindow(vi.fn())
    expect(tab('Job').getAttribute('aria-selected')).toBe('true')
    expect(tab('Edit')).toBeTruthy()
    expect(tab('Bill')).toBeTruthy()
    expect(tab('Costs')).toBeTruthy()
    // Job · Edit · Bill · Costs · History · Documents · Materials, in that order (v2.3182, v2.4491, v2.6043).
    expect(within(screen.getByRole('tablist', { name: 'Job window tabs' })).getAllByRole('tab').map((t) => t.textContent)).toEqual(['Job', 'Edit', 'Bill', 'Costs', 'History', 'Documents', 'Materials', 'Map'])
    expect(screen.getByLabelText('Close job window')).toBeTruthy()
    // The panes' own close affordances are gone — one window, one ✕.
    expect(screen.queryByLabelText('Close job detail')).toBeNull()
    await waitFor(() => expect(screen.getAllByText(/Kitchen rough-in/).length).toBeGreaterThan(0))
  })

  it('the Materials tab’s press is the office’s page for the office and the Tally’s On site tab for a primary', async () => {
    // Jobs → Materials turns a primary to Reports, so a primary's press opens the boxes on the Tally.
    for (const [role, words] of [['dev', 'Open the materials page'], ['primary', 'Open Materials on site']] as const) {
      const view = renderWithProviders(windowUi(vi.fn(), 'job', role))
      fireEvent.click(tab('Materials'))
      expect((await screen.findByTestId('job-window-materials-door')).textContent, role).toBe(words)
      view.unmount()
    }
  })

  it('Edit shows the form half, Bill shows the billing half, and typed state survives switching', async () => {
    renderWindow(vi.fn(), 'edit')
    const name = (await screen.findByDisplayValue('Kitchen rough-in')) as HTMLInputElement

    fireEvent.change(name, { target: { value: 'Kitchen rough-in B' } })

    // Billing lives on the Bill tab, not Edit (since v2.4307 the ② money card).
    const billingRow = () => screen.getByTestId('money-card')
    expect(billingRow().closest('div[style*="none"]')).toBeTruthy()

    fireEvent.click(tab('Bill'))
    expect(tab('Bill').getAttribute('aria-selected')).toBe('true')
    expect(billingRow().closest('div[style*="none"]')).toBeNull()

    // Back to Edit: the unsaved keystroke is still there — nothing unmounted.
    fireEvent.click(tab('Edit'))
    expect((screen.getByDisplayValue('Kitchen rough-in B') as HTMLInputElement)).toBeTruthy()
  })

  it('Costs is its own tab (v2.3182): the parts accordions and Cost Timeline live there, not on Bill', async () => {
    renderWindow(vi.fn(), 'bill')
    await screen.findByDisplayValue('Kitchen rough-in')
    // v2.3361: the "Where the money went" table names the source too; the accordion row is the last match.
    const partsRow = () => screen.getAllByText('Supply house invoices').slice(-1)[0]!
    // Hidden while Bill shows…
    expect(partsRow().closest('div[style*="none"]')).toBeTruthy()
    fireEvent.click(tab('Costs'))
    expect(tab('Costs').getAttribute('aria-selected')).toBe('true')
    // …visible on Costs, and the billing half is now the hidden one.
    expect(partsRow().closest('div[style*="none"]')).toBeNull()
    expect(screen.getByTestId('money-card').closest('div[style*="none"]')).toBeTruthy()
  })

  it('the ✕ routes through the form close and closes the window', async () => {
    const onClose = vi.fn()
    renderWindow(onClose, 'edit')
    await screen.findByDisplayValue('Kitchen rough-in')
    fireEvent.click(screen.getByLabelText('Close job window'))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })

  it('carries no ⚙ Edit gear — the Edit tab replaced it (v2.1677)', async () => {
    renderWindow(vi.fn(), 'job')
    await screen.findByRole('button', { name: 'Add job account' })
    expect(screen.queryByLabelText('Edit job')).toBeNull()
  })

  it('keeps the job header — title + live action icons — on the Bill tab (v2.1676)', async () => {
    renderWindow(vi.fn(), 'bill')
    // The header's icon cluster renders even though the read-view body is hidden…
    const share = await screen.findByRole('button', { name: 'Add job account' })
    expect(share.closest('div[style*="none"]')).toBeNull()
    // …the read-view body itself is display-toggled off…
    const jobPane = document.querySelector('[role="tabpanel"][aria-label="Job"]')!
    expect(jobPane.querySelector('div[style*="none"]')).toBeTruthy()
    // …and a header icon still WORKS from Bill: the calendar opens on top.
    fireEvent.click(screen.getByLabelText('Open the job calendar'))
    await screen.findByText('Open week dispatch')
  })
})
