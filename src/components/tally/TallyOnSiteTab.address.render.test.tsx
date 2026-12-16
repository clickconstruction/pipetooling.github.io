// @vitest-environment jsdom
/**
 * The address of an open box (punch list #209, v2.6904). A label's scan lands on
 * `/tally?tab=on-site&job=<id>&container=<id>`. The page used to read both once and take them off, so
 * the reload a new build makes a few seconds after a scan came back to the box list. Here the real On
 * site tab runs over `useOnSiteAddress`, wired as `JobTally` wires it: the address keeps the job and
 * the box while the box is open, a second load of that address opens the same box, and leaving the
 * box takes them off.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import { ToastProvider } from '../../contexts/ToastContext'
import { ConfirmDialogProvider } from '../../contexts/ConfirmDialogContext'
import { installDomShims } from '../../test/renderSmokeMocks'

const store = vi.hoisted(() => ({ containers: [] as Array<{ jobId: string }> }))
vi.mock('../../lib/materials/onSiteStore', () => ({
  addContainer: vi.fn(),
  loadJob: vi.fn(async () => {}),
  resolveBoxCode: vi.fn(async () => ({ kind: 'none' })),
  addMovement: vi.fn(),
  addPlace: vi.fn(),
  addPhoto: vi.fn(),
  newId: () => 'id',
  sayBoxLine: vi.fn(),
  updatePhoto: vi.fn(),
  listContainers: (jobId: string) => store.containers.filter((c) => c.jobId === jobId),
  listMovements: () => [],
  listPhotos: () => [],
  listPlaces: () => [],
  moveContainer: vi.fn(),
  pinContainer: vi.fn(),
  retireContainer: vi.fn(),
  unretireContainer: vi.fn(),
  setOnSiteErrorHandler: vi.fn(),
  refreshJob: vi.fn(),
}))
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'helpers', user: { id: 'u1', email: 'mateo@example.com' }, profileName: 'Mateo' })
})
const jobRead = vi.hoisted(() => ({ state: { loaded: true, loading: false, error: null as string | null, raw: null as unknown }, retry: (() => {}) as () => void }))
vi.mock('../../hooks/useOnSiteStore', () => ({ useOnSiteJob: () => ({ ...jobRead.state, retry: jobRead.retry }), useOnSiteStoreVersion: () => 0 }))
vi.mock('../../hooks/useAddressGeocodeCoords', () => ({ useAddressGeocodeCoords: () => ({ coords: new Map() }) }))
vi.mock('../../hooks/useSiteBoxNames', () => ({ useSiteBoxNames: () => ({ rows: [], siteId: null, loaded: true }) }))
// The job's stickers (punch list #329, PR 3): none in these tests.
vi.mock('../../hooks/useJobStickers', () => ({ useJobStickers: () => ({ byBox: new Map(), marksByBox: new Map(), blank: 0, reserved: { count: 0, runs: 0, span: '', names: [], anyNamed: false, printedByName: '', printedAt: '' }, toPrint: [], loaded: true, refresh: () => {} }) }))
vi.mock('../../hooks/useOnSiteDeskJobs', () => ({ useOnSiteDeskJobs: () => ({ jobs: [], rows: [], loading: false, loaded: false, error: null, raw: null, retry: () => {} }) }))
vi.mock('../../lib/materials/shortRequestIo', () => ({ sendShortRequest: vi.fn() }))
// What the database says of a box that is not among the job's (finding 991): `none` unless a test says otherwise.
const reach = vi.hoisted(() => ({ answer: 'none' as string | null, fails: false, asked: [] as string[] }))
vi.mock('../../lib/materials/boxReachIo', () => ({
  fetchBoxReach: async (id: string) => {
    reach.asked.push(id)
    if (reach.fails) throw new TypeError('Failed to fetch')
    return reach.answer
  },
}))

import TallyOnSiteTab from './TallyOnSiteTab'
import { useOnSiteAddress } from '../../hooks/useOnSiteAddress'

const box = (id: string, jobId: string, label: string) => ({ id, jobId, label, kind: 'cage', where: '', locationId: null, lat: null, lng: null, retiredAt: null, createdAt: '2026-10-01T00:00:00Z' })
const jobs = [{ id: 'j1', hcp_number: '9003', job_name: 'ZZ Test', job_address: '1 Test St' }, { id: 'j2', hcp_number: '973', job_name: 'ZZ Test Two', job_address: '2 Test St' }]
const SCAN = '/tally?tab=on-site&job=j2&container=zz1'

/** The Tally page's part in it: the jobs land after the first paint, on the list's first job, as `JobTally` loads them. */
function TallyStandIn() {
  const [loaded, setLoaded] = useState(false)
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null)
  const list = useMemo(() => (loaded ? jobs : []), [loaded])
  const jobIds = useMemo(() => list.map((j) => j.id), [list])
  const address = useOnSiteAddress({ jobIds, onTab: true, selectedJobId, selectJob: setSelectedJobId })
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    if (loaded) setSelectedJobId((id) => id ?? 'j1')
  }, [loaded])
  return (
    <>
      <output data-testid="address">{location.pathname + location.search}</output>
      <button type="button" onClick={() => setLoaded(true)}>jobs load</button>
      <button type="button" onClick={() => address.pickJob('j1')}>choose the first job</button>
      <button type="button" onClick={() => navigate(SCAN)}>a door to the scanned box</button>
      <TallyOnSiteTab jobs={list} jobsLoading={!loaded} selectedJobId={selectedJobId} onPickJob={address.pickJob} byUserId="u1" byName="Mateo" searchParts={async () => []} initialContainerId={address.asked.containerId} askSeq={address.asked.seq} onOpenContainer={address.reportOpen} />
    </>
  )
}

function load(at: string) {
  installDomShims()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ToastProvider>
      <ConfirmDialogProvider>
        <MemoryRouter initialEntries={[at]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>{children}</MemoryRouter>
      </ConfirmDialogProvider>
    </ToastProvider>
  )
  return render(<TallyStandIn />, { wrapper })
}
const address = () => screen.getByTestId('address').textContent
const boxOpen = () => screen.findByRole('button', { name: 'Back to the containers' })

beforeEach(() => {
  store.containers = [box('a2', 'j1', 'A2'), box('zz1', 'j2', 'ZZ1')]
  jobRead.state = { loaded: true, loading: false, error: null, raw: null }
  reach.answer = 'none'
  reach.fails = false
  reach.asked = []
  jobRead.retry = () => {}
})
afterEach(() => cleanup())

describe('TallyOnSiteTab · a box’s own address before its job’s boxes are read (finding 970)', () => {
  it('says the boxes are loading while the read runs, never that the box is gone', async () => {
    store.containers = []
    jobRead.state = { loaded: false, loading: true, error: null, raw: null }
    load(SCAN)
    fireEvent.click(screen.getByRole('button', { name: 'jobs load' }))
    await boxOpen()
    expect(screen.getByTestId('on-site-box-unread').textContent).toContain('Loading the boxes…')
    expect(screen.queryByText('That container is not on this job any more.')).toBeNull()
  })

  it('a read that failed says its reason with Retry, and Retry reads again', async () => {
    store.containers = []
    const raw = new TypeError('Failed to fetch')
    jobRead.state = { loaded: false, loading: false, error: raw.message, raw }
    jobRead.retry = vi.fn()
    load(SCAN)
    fireEvent.click(screen.getByRole('button', { name: 'jobs load' }))
    await boxOpen()
    const unread = screen.getByTestId('on-site-box-unread')
    expect(unread.textContent).not.toContain('Loading the boxes…')
    expect(screen.queryByText('That container is not on this job any more.')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Retry|Try again/ }))
    expect(jobRead.retry).toHaveBeenCalledTimes(1)
  })

  it('says the box is gone only once the read came back without it', async () => {
    store.containers = [box('a2', 'j1', 'A2')]
    load(SCAN)
    fireEvent.click(screen.getByRole('button', { name: 'jobs load' }))
    expect(await screen.findByText('That container is not on this job any more.')).toBeTruthy()
    expect(screen.queryByTestId('on-site-box-unread')).toBeNull()
  })
})

describe('TallyOnSiteTab · a box’s own address for a box the reader may not read (finding 991)', () => {
  it('a box on a job the reader is not on says so, with the next step and nothing of that job', async () => {
    store.containers = [box('a2', 'j1', 'A2')]
    reach.answer = 'out_of_reach'
    load(SCAN)
    fireEvent.click(screen.getByRole('button', { name: 'jobs load' }))
    expect(await screen.findByText('This box is on a job you are not on.')).toBeTruthy()
    expect(screen.getByText('Ask the office to add you to that job.')).toBeTruthy()
    const missing = screen.getByTestId('on-site-box-missing')
    expect(missing.getAttribute('data-kind')).toBe('out_of_reach')
    // The other job's name, number and address are nowhere in the words.
    expect(missing.textContent).not.toMatch(/973|ZZ Test Two|2 Test St|j2/)
    expect(screen.queryByText('That container is not on this job any more.')).toBeNull()
    expect(reach.asked).toEqual(['zz1'])
    fireEvent.click(screen.getByRole('button', { name: 'Back to the containers' }))
    await waitFor(() => expect(screen.queryByTestId('on-site-box-missing')).toBeNull())
  })

  it('a box on a job closed by unsigned papers says the papers come first', async () => {
    store.containers = [box('a2', 'j1', 'A2')]
    reach.answer = 'shut'
    load(SCAN)
    fireEvent.click(screen.getByRole('button', { name: 'jobs load' }))
    expect(await screen.findByText('This box is on a job with papers to sign first.')).toBeTruthy()
    expect(screen.getByText('Read and sign, then the job opens.')).toBeTruthy()
  })

  it('an ask that fails reads as it did before the question existed', async () => {
    store.containers = [box('a2', 'j1', 'A2')]
    reach.fails = true
    load(SCAN)
    fireEvent.click(screen.getByRole('button', { name: 'jobs load' }))
    expect(await screen.findByText('That container is not on this job any more.')).toBeTruthy()
    expect(screen.getByTestId('on-site-box-missing').getAttribute('data-kind')).toBe('gone')
  })

  it('asks nothing while the job’s boxes are still being read, and nothing for a box the job holds', async () => {
    store.containers = []
    jobRead.state = { loaded: false, loading: true, error: null, raw: null }
    const first = load(SCAN)
    fireEvent.click(screen.getByRole('button', { name: 'jobs load' }))
    await boxOpen()
    expect(reach.asked).toEqual([])
    first.unmount()
    store.containers = [box('a2', 'j1', 'A2'), box('zz1', 'j2', 'ZZ1')]
    jobRead.state = { loaded: true, loading: false, error: null, raw: null }
    load(SCAN)
    fireEvent.click(screen.getByRole('button', { name: 'jobs load' }))
    await boxOpen()
    expect(screen.getByText('ZZ1')).toBeTruthy()
    expect(reach.asked).toEqual([])
  })
})

describe('TallyOnSiteTab · the address of an open box', () => {
  it('a scan keeps its job and box on the address while the box is open, so a reload opens it again', async () => {
    const first = load(SCAN)
    // Nothing is read, and nothing taken off, before the jobs load.
    expect(address()).toBe(SCAN)
    fireEvent.click(screen.getByRole('button', { name: 'jobs load' }))
    await boxOpen()
    expect(screen.getByText('ZZ1')).toBeTruthy()
    await waitFor(() => expect(address()).toBe(SCAN))
    // The reload: a new page at the address the first one left.
    const left = address() ?? ''
    first.unmount()
    load(left)
    fireEvent.click(screen.getByRole('button', { name: 'jobs load' }))
    await boxOpen()
    expect(screen.getByText('ZZ1')).toBeTruthy()
    expect(address()).toBe(SCAN)
  })

  it('leaving the box takes the job and the box off the address', async () => {
    load(SCAN)
    fireEvent.click(screen.getByRole('button', { name: 'jobs load' }))
    fireEvent.click(await boxOpen())
    await waitFor(() => expect(address()).toBe('/tally?tab=on-site'))
    expect(screen.getByRole('searchbox', { name: 'Find a part on this job' })).toBeTruthy()
  })

  it('a box opened by a press goes on the address with its job', async () => {
    load('/tally?tab=on-site')
    fireEvent.click(screen.getByRole('button', { name: 'jobs load' }))
    fireEvent.click(await screen.findByRole('button', { name: /A2/ }))
    await boxOpen()
    await waitFor(() => expect(address()).toBe('/tally?tab=on-site&job=j1&container=a2'))
  })

  it('after a scan, choosing another job opens that job’s boxes, not the scanned box on the wrong job', async () => {
    load(SCAN)
    fireEvent.click(screen.getByRole('button', { name: 'jobs load' }))
    fireEvent.click(await boxOpen())
    fireEvent.click(screen.getByRole('button', { name: 'choose the first job' }))
    expect(await screen.findByRole('button', { name: /A2/ })).toBeTruthy()
    expect(screen.queryByText('That container is not on this job any more.')).toBeNull()
    expect(address()).toBe('/tally?tab=on-site')
  })

  it('a link that names only a job is read and taken off, whether the job was already chosen, another one or unknown', async () => {
    for (const [job, opens] of [['j1', /A2/], ['j2', /ZZ1/], ['nope', /A2/]] as const) {
      const page = load(`/tally?tab=on-site&job=${job}`)
      fireEvent.click(screen.getByRole('button', { name: 'jobs load' }))
      expect(await screen.findByRole('button', { name: opens })).toBeTruthy()
      await waitFor(() => expect(address()).toBe('/tally?tab=on-site'))
      page.unmount()
    }
  })

  it('a door to the box that was scanned and left opens it again', async () => {
    load(SCAN)
    fireEvent.click(screen.getByRole('button', { name: 'jobs load' }))
    fireEvent.click(await boxOpen())
    await waitFor(() => expect(address()).toBe('/tally?tab=on-site'))
    fireEvent.click(screen.getByRole('button', { name: 'a door to the scanned box' }))
    await boxOpen()
    expect(screen.getByText('ZZ1')).toBeTruthy()
    await waitFor(() => expect(address()).toBe(SCAN))
  })
})
