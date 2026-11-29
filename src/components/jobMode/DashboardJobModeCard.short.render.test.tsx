// @vitest-environment jsdom
/**
 * The Job Mode card's `short` prop (punch list #384, the short Job Mode page). Without it the card is as it was:
 * the Materials on site press beside Job calendar and the job's details under the rail. With it the lower half sits behind one row,
 * **Open this job**, a fold in place over the same pieces, and the rail and the press bar do not move.
 *
 * **Is it as told?** is the one piece of the details the short page keeps over the fold (punch list #382): the card
 * draws it above the row, and tells the details not to draw a second one.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { SITE_BOX_COUNT_KEY } from '../../lib/materials/siteBoxCount'
import { loadAhead } from '../../test/loadAhead'

// A host here draws this part lazily: it is read before the tests start, so no wait is on its first read.
loadAhead(() => import('../documentBuilder/DocumentBuilderFlow'))

const JOB_C = '00000000-0000-0000-0000-00000000cccc'
const scenario: { openSession: Record<string, unknown> | null; role: string; on: boolean; tail: Array<{ direction: string; at: string; body: string }>; siteBoxes: number; doorFacts: { boxes: number; due: number; stickers: number } | null } = {
  openSession: { id: 'sess-1', job_ledger_id: JOB_C, bid_id: null },
  role: 'primary',
  on: false,
  tail: [],
  siteBoxes: 0,
  doorFacts: null,
}

vi.mock('../../lib/supabase', () => {
  function makeBuilder(table: string) {
    let single = false
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'insert', 'update', 'eq', 'neq', 'is', 'in', 'or', 'not', 'order', 'range', 'limit', 'abortSignal', 'filter']) builder[m] = () => builder
    builder.single = () => { single = true; return builder }
    builder.maybeSingle = () => { single = true; return builder }
    const result = () => {
      if (table === 'job_schedule_blocks') return Promise.resolve({ data: [{ id: 'blk-3', job_id: JOB_C, time_start: '14:00', time_end: '17:00', jobs_ledger: { hcp_number: '503', click_number: null, job_name: 'Smoke Job 3', job_address: '3 Test St', service_type_id: null } }], error: null, count: 0 })
      if (table === 'clock_sessions') return single ? Promise.resolve({ data: scenario.openSession, error: null, count: 0 }) : Promise.resolve({ data: [], error: null, count: 0 })
      // The head count behind the Materials on site press: the live boxes on the job's site.
      if (table === 'job_containers') return Promise.resolve({ data: null, error: null, count: scenario.siteBoxes })
      if (table === 'job_contracts') return Promise.resolve({ data: [], error: null, count: 0 })
      if (table === 'jobs_ledger') return Promise.resolve({ data: single ? { customer_id: 'cust-dana' } : [], error: null, count: 0 })
      if (table === 'customers') return Promise.resolve({ data: single ? { name: 'Dana Whitfield' } : [], error: null, count: 0 })
      if (table === 'contacts') return Promise.resolve({ data: [{ id: 'contact-dana' }], error: null, count: 0 })
      if (table === 'messages') return Promise.resolve({ data: scenario.tail, error: null, count: 0 })
      return Promise.resolve({ data: single ? null : [], error: null, count: 0 })
    }
    builder.then = (f?: (v: unknown) => unknown, r?: (e: unknown) => unknown) => result().then(f, r)
    builder.catch = (r?: (e: unknown) => unknown) => result().catch(r)
    builder.finally = (f?: () => void) => result().finally(f)
    return builder
  }
  const channel = () => {
    const ch: Record<string, unknown> = {}
    ch.on = () => ch
    ch.subscribe = () => ch
    return ch
  }
  return { supabase: { from: (t: string) => makeBuilder(t), channel, removeChannel: () => undefined, rpc: (name: string) => Promise.resolve({ data: name === 'on_site_door_facts' ? scenario.doorFacts : null, error: null }), functions: { invoke: () => Promise.resolve({ data: { ok: true }, error: null }) }, auth: { getSession: () => Promise.resolve({ data: { session: null } }) } } }
})
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1' }, role: scenario.role, profileName: 'Luis Ortega' }) }))
// The details are their own component with their own tests. Here only where they are drawn matters.
vi.mock('./JobModeDetailsSection', () => ({ default: ({ jobId, arrivalAbove }: { jobId: string; arrivalAbove?: boolean }) => <div data-testid="job-mode-details" data-arrival-above={arrivalAbove ? 'yes' : 'no'}>{jobId}</div> }))
// The look on arrival has its own tests too. Here only who draws it, and where, matters.
vi.mock('./JobModeArrivalCheck', () => ({ JobModeArrivalCheck: ({ jobId }: { jobId: string }) => <div data-testid="arrival-above-the-fold">{jobId}</div> }))

afterEach(() => {
  cleanup()
  scenario.siteBoxes = 0
  scenario.doorFacts = null
  window.localStorage.removeItem(SITE_BOX_COUNT_KEY)
})

async function mount(short: boolean) {
  const { renderWithProviders } = await import('../../test/renderSmokeMocks')
  const { UpdateFocusOpenerBridgeProvider } = await import('../../contexts/UpdateFocusOpenerBridgeContext')
  const { LedgerDisplayPrefixProvider } = await import('../../contexts/LedgerDisplayPrefixContext')
  const { default: DashboardJobModeCard } = await import('./DashboardJobModeCard')
  renderWithProviders(
    <UpdateFocusOpenerBridgeProvider>
      <LedgerDisplayPrefixProvider authUserId="u1">
        <DashboardJobModeCard userId="u1" onLeaveReport={() => {}} onTurnaway={() => {}} canClockOut short={short} />
      </LedgerDisplayPrefixProvider>
    </UpdateFocusOpenerBridgeProvider>,
  )
}

// The whole Job Mode card mounts in each case, so each case has 15 s rather than the default 5.
describe('DashboardJobModeCard — short', { timeout: 15_000 }, () => {
  it('without short the card is whole: the Materials press beside Job calendar, the details under the rail, and no fold', async () => {
    await mount(false)
    await screen.findByLabelText('Leave Report')
    expect(await screen.findByTestId('job-mode-details')).toBeTruthy()
    const doors = within(screen.getByTestId('job-mode-job-doors'))
    expect(doors.getByRole('button', { name: 'Open the job calendar' })).toBeTruthy()
    expect(doors.getByRole('button', { name: 'Materials on site' })).toBeTruthy()
    // Nothing on this job's site: the press carries no count.
    expect(screen.queryByTestId('job-mode-materials-count')).toBeNull()
    expect(screen.queryByTestId('job-mode-short-open-job')).toBeNull()
    // The whole card leaves Is it as told? to the details, which lead with it.
    expect(screen.queryByTestId('arrival-above-the-fold')).toBeNull()
    expect(screen.getByTestId('job-mode-details').getAttribute('data-arrival-above')).toBe('no')
  })

  it('a site with boxes puts its count on the press, and says what it counts', async () => {
    scenario.siteBoxes = 14
    await mount(false)
    await screen.findByLabelText('Leave Report')
    const count = await screen.findByTestId('job-mode-materials-count')
    expect(count.textContent).toBe('14')
    const press = screen.getByTestId('job-mode-materials-on-site')
    expect(press.getAttribute('aria-label')).toBe('Materials on site, 14 cages and boxes on this site')
    expect(press.contains(count)).toBe(true)
  })

  it('a site with news says it on one line under the press: the boxes due a count and the stickers waiting', async () => {
    scenario.doorFacts = { boxes: 14, due: 2, stickers: 6 }
    await mount(false)
    await screen.findByLabelText('Leave Report')
    expect((await screen.findByTestId('job-mode-materials-count')).textContent).toBe('14')
    const news = screen.getByTestId('job-mode-materials-news')
    expect(news.textContent).toBe('2 due a count · 6 stickers ready for a box')
    expect(news.getAttribute('aria-label')).toBe('Materials on site: 2 due a count, 6 stickers ready for a box')
    // Each number is a value drawn apart from its words.
    expect(within(news).getAllByText(/^(2|6)$/).every((el) => el.getAttribute('data-value') === 'worked-out')).toBe(true)
  })

  it('stickers handed out before the first box say so, with no count on the press', async () => {
    scenario.doorFacts = { boxes: 0, due: 0, stickers: 6 }
    await mount(false)
    await screen.findByLabelText('Leave Report')
    expect((await screen.findByTestId('job-mode-materials-news')).textContent).toBe('6 stickers ready for a box')
    expect(screen.queryByTestId('job-mode-materials-count')).toBeNull()
    expect(screen.queryByTestId('job-mode-materials-due')).toBeNull()
  })

  it('a site with nothing due and no stickers draws no line', async () => {
    scenario.doorFacts = { boxes: 14, due: 0, stickers: 0 }
    await mount(false)
    await screen.findByLabelText('Leave Report')
    expect((await screen.findByTestId('job-mode-materials-count')).textContent).toBe('14')
    expect(screen.queryByTestId('job-mode-materials-news')).toBeNull()
  })

  it('with short the lower half sits behind Open this job, and the press bar stays', async () => {
    await mount(true)
    await screen.findByLabelText('Leave Report')
    const row = await screen.findByTestId('job-mode-short-open-job')
    expect(row.textContent).toContain('Open this job')
    expect(row.textContent).toContain('Customer, photos, notes, checklists and materials.')
    expect(row.getAttribute('aria-expanded')).toBe('false')
    // Folded: neither the details nor the Materials link is drawn.
    expect(screen.queryByTestId('job-mode-details')).toBeNull()
    expect(screen.queryByTestId('job-mode-materials-on-site')).toBeNull()
    // The card's top is untouched: the day's press and Turnaway are still there.
    expect(screen.getByLabelText('Leave Report')).toBeTruthy()
  })

  it('with short Is it as told? stays over the fold, on the job the row opens, and is drawn once when the row is open', async () => {
    await mount(true)
    const row = await screen.findByTestId('job-mode-short-open-job')
    // Folded: the look on arrival is on the first screen, right above the row, though the details are not drawn.
    const asked = screen.getByTestId('arrival-above-the-fold')
    expect(asked.textContent).toBe(JOB_C)
    expect(asked.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByTestId('job-mode-details')).toBeNull()
    // Open: still one, and the details are told the card has it.
    fireEvent.click(row)
    await waitFor(() => expect(screen.getByTestId('job-mode-details')).toBeTruthy())
    expect(screen.getAllByTestId('arrival-above-the-fold')).toHaveLength(1)
    expect(screen.getByTestId('job-mode-details').getAttribute('data-arrival-above')).toBe('yes')
  })

  it('a press opens the same pieces in place, and a second press folds them', async () => {
    await mount(true)
    const row = await screen.findByTestId('job-mode-short-open-job')
    fireEvent.click(row)
    await waitFor(() => expect(screen.getByTestId('job-mode-short-open-job').getAttribute('aria-expanded')).toBe('true'))
    expect(screen.getByTestId('job-mode-details').textContent).toBe(JOB_C)
    expect(screen.getByTestId('job-mode-materials-on-site')).toBeTruthy()
    expect(screen.getByTestId('job-mode-short-open-job').textContent).toContain('This job')
    expect(screen.getByTestId('job-mode-short-open-job').textContent).toContain('Tap to fold it away.')
    fireEvent.click(screen.getByTestId('job-mode-short-open-job'))
    await waitFor(() => expect(screen.queryByTestId('job-mode-details')).toBeNull())
    expect(screen.queryByTestId('job-mode-materials-on-site')).toBeNull()
  })

  it('with no job on the card there is no Materials press, short or whole: the card names no job to open it on', async () => {
    scenario.openSession = null
    try {
      for (const short of [true, false]) {
        await mount(short)
        await waitFor(() => expect(screen.queryByText('Loading Job Mode…')).toBeNull())
        // A scheduled next stop gives the card a job, and the whole card then draws the press beside Job calendar.
        const named = screen.queryByTestId('job-mode-job-doors') != null
        if (named && !short) expect(screen.getByTestId('job-mode-materials-on-site')).toBeTruthy()
        else expect(screen.queryByTestId('job-mode-materials-on-site')).toBeNull()
        cleanup()
      }
    } finally {
      scenario.openSession = { id: 'sess-1', job_ledger_id: JOB_C, bid_id: null }
    }
  })
})
