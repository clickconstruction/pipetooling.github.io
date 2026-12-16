// @vitest-environment jsdom
/**
 * Job Mode's job details draw **Before we start** for the job's superintendent (punch list #382, finding 473). The
 * database lets the office and the job's superintendent press Go or Hold on a stage, and no screen reached the press
 * for him. The section stands under **Is it as told?**, in its Job Mode seat, once the job's row is read. A crew
 * member's card has none, and neither has a superintendent's before the job opens to him. The section has its own
 * tests; here it says what it was handed. The job and its people are made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor } from '@testing-library/react'
import { loadAhead } from '../../test/loadAhead'

// A host here draws this part lazily: it is read before the tests start, so no wait is on its first read.
loadAhead(() => import('../documentBuilder/DocumentBuilderFlow'))

const JOB = 'job-zz-heron'
const seen = vi.hoisted(() => ({ role: 'superintendent', row: null as Record<string, unknown> | null, selects: [] as string[] }))

vi.mock('../../lib/messages/messagesIo', () => ({ loadJobMessages: () => Promise.resolve([]) }))
vi.mock('../../lib/supabase', () => {
  function makeBuilder(table: string) {
    let single = false
    const builder: Record<string, unknown> = {}
    for (const m of ['eq', 'in', 'is', 'order', 'limit']) builder[m] = () => builder
    builder.select = (columns: string) => {
      if (table === 'jobs_ledger') seen.selects.push(columns)
      return builder
    }
    builder.maybeSingle = () => {
      single = true
      return builder
    }
    const result = () => (table === 'jobs_ledger' && single ? Promise.resolve({ data: seen.row, error: null }) : Promise.resolve({ data: single ? null : [], error: null }))
    builder.then = (f?: (v: unknown) => unknown, r?: (e: unknown) => unknown) => result().then(f, r)
    return builder
  }
  const channel = () => {
    const ch: Record<string, unknown> = {}
    ch.on = () => ch
    ch.subscribe = () => ch
    return ch
  }
  return { supabase: { from: (t: string) => makeBuilder(t), channel, removeChannel: () => {}, rpc: () => Promise.resolve({ data: null, error: null }) } }
})
vi.mock('../../lib/fetchStreetViewPreview', () => ({
  fetchStreetViewMeta: () => Promise.resolve(null),
  fetchStreetViewImageBlob: () => Promise.reject(new Error('none')),
  googleStreetViewPanoUrl: () => '',
}))
vi.mock('../../hooks/useCallThrough', () => ({ useCallThrough: () => ({ status:'ready', seat:true, phone:true, kept:null, fromFor:()=>'+15125550144', keep:vi.fn() }) }))
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1' }, role: seen.role, profileName: 'Sam Reyes' }) }))
vi.mock('../../hooks/useJobThreadNotesForModal', () => ({
  useJobThreadNotesForModal: () => ({ activity: [], loading: false, canPost: true, draft: '', setDraft: () => {}, submitting: false, submitNote: () => Promise.resolve(), reload: () => {}, scheduleAssigneeIds: [] }),
}))
vi.mock('./JobModeArrivalCheck', () => ({ JobModeArrivalCheck: () => <div data-testid="arrival-check" /> }))
vi.mock('../jobs/JobDocumentsStartChecks', () => ({
  default: ({ seat, job }: { seat?: string; job: Record<string, unknown> }) => <div data-testid="start-checks-section" data-seat={seat} data-job={JSON.stringify(job)} />,
}))

const ROW = { customer_name: 'Heron Point LLC', customer_phone: '(512) 555-0100', customer_email: null, status: 'working', created_at: '2026-10-01T12:00:00Z', job_plans_link: null, development_id: 'dev-heron', bid_id: 'bid-heron' }

afterEach(() => {
  cleanup()
  seen.role = 'superintendent'
  seen.row = null
  seen.selects.length = 0
})

async function mount() {
  const { renderWithProviders } = await import('../../test/renderSmokeMocks')
  const { default: JobModeDetailsSection } = await import('./JobModeDetailsSection')
  renderWithProviders(<JobModeDetailsSection jobId={JOB} jobAddress="12 Heron Way" hcpNumber="J2101" jobName="Heron Point lot 4" updatesRev={0} />)
}

// The section mounts whole: 15 s rather than the default 5, as its sibling smokes.
describe('Job Mode details — Before we start for the job’s superintendent (finding 473)', { timeout: 15_000 }, () => {
  it('a superintendent’s card draws the section in its Job Mode seat, under Is it as told?, with the job’s site and bid', async () => {
    seen.row = ROW
    await mount()
    const section = await screen.findByTestId('start-checks-section')
    expect(section.getAttribute('data-seat')).toBe('jobMode')
    expect(JSON.parse(section.getAttribute('data-job') as string)).toEqual({ id: JOB, hcp_number: 'J2101', job_address: '12 Heron Way', customer_name: 'Heron Point LLC', development_id: 'dev-heron', bid_id: 'bid-heron', job_name: 'Heron Point lot 4' })
    // It follows the look on arrival, which is asked first.
    const arrival = screen.getByTestId('arrival-check')
    expect(arrival.compareDocumentPosition(screen.getByTestId('job-mode-start-checks')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // The job's row is asked for the bid, which names who we ask.
    expect(seen.selects.some((s) => s.split(', ').includes('bid_id') && s.split(', ').includes('development_id'))).toBe(true)
  })

  it('a crew member’s card has no section', async () => {
    seen.role = 'primary'
    seen.row = ROW
    await mount()
    await screen.findByTestId('arrival-check')
    await waitFor(() => expect(document.body.textContent).toContain('Heron Point LLC'))
    expect(screen.queryByTestId('job-mode-start-checks')).toBeNull()
    expect(screen.queryByTestId('start-checks-section')).toBeNull()
  })

  it('a superintendent’s card has none until the job’s row is read: the job opens to him at the clock-in', async () => {
    seen.row = null
    await mount()
    await screen.findByText('Shows once you clock in here.')
    expect(screen.queryByTestId('job-mode-start-checks')).toBeNull()
  })
})
