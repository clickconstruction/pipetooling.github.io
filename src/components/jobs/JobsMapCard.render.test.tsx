// @vitest-environment jsdom
/**
 * Render smokes for the Pipeline "Jobs on a map" card (v2.3396): nothing with
 * no jobs; pins from the geocode cache in the board's section colors with the
 * office anchor and the Collections ring; a cold address lands in the "no map
 * location yet" line whose number lights the row; legend chips toggle pins
 * only and Paid starts off (its first tap asks the board to load Paid rows);
 * a pin click focuses its row; Hide map collapses to the header and persists
 * per device; the phone bar's buttons. v2.3397: the rail's distance buckets
 * hide pins, an ask row selects its pin, and a Pipeline row hover pulses the
 * pin by delegation on `data-stages-job-id`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { JobsMapCard } from './JobsMapCard'
import type { JobWithDetails } from '../../types/jobWithDetails'
import type { PinsMapCanvasProps } from '../map/PinsMapCanvas'
import { todayYmdInAppTz, ymdAddDays } from '../../utils/dateUtils'
import { settle } from '../../test/renderSmokeMocks'
import { loadAhead } from '../../test/loadAhead'

// A host here draws this part lazily: it is read before the tests start, so no wait is on its first read.
loadAhead(() => import('../map/PinsMapImageryCanvas'))

const cacheRows = vi.fn<() => { address_normalized: string; lat: number; lng: number }[]>(() => [])
const invokeMock = vi.fn()
vi.mock('../../lib/supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        in: async () => ({ data: cacheRows(), error: null }),
      }),
    }),
    functions: { invoke: (...args: unknown[]) => invokeMock(...args) },
  },
}))
vi.mock('../../utils/errorHandling', () => ({
  withSupabaseRetry: async <T,>(op: () => PromiseLike<{ data: T; error: null }>) => (await op()).data,
}))
vi.mock('../../hooks/useOfficeAnchor', () => ({
  useOfficeAnchor: (enabled: boolean) => (enabled ? { lat: 29.653, lng: -97.797, source: 'map_default_view', label: '62552 FM 20, Kingsbury' } : null),
}))
const openExternal = vi.fn()
// Time (punch list #395): the photo archive's walk, answered here with today's photograph and one older.
vi.mock('../../lib/map/olderPhotosIo', () => ({
  walkOlderPhotos: async (_spot: unknown, opts: { onChange: (found: unknown[]) => void }) => {
    const found = [
      { release: 900, publishedYmd: '2026-10-29', size: 5, takenYmd: '2025-02-09' },
      { release: 700, publishedYmd: '2022-03-01', size: 3, takenYmd: '2021-03-20' },
    ]
    opts.onChange(found)
    return found
  },
}))
vi.mock('../../lib/openInExternalBrowser', () => ({ openInExternalBrowser: (u: string) => openExternal(u) }))
// v2.3398: the As-of history — a small world with one job that did not exist yet on the rewound day.
const historyMock = vi.fn(async () => ({
  jobs: [
    { id: 'a', hcp_number: '1019', click_number: null, job_name: 'Varga pretest', job_address: '441 Averill, Kyle', status: 'billed', created_ymd: '2026-03-01', collections_ymd: null, customer_id: 'c1', customer_name: 'Maria Varga', gc_customer_id: null, gc_name: null, bill_to_party: null },
    { id: 'new', hcp_number: '1030', click_number: null, job_name: 'Born yesterday', job_address: '441 Averill, Kyle', status: 'working', created_ymd: ymdAddDays(todayYmdInAppTz(), -5), collections_ymd: null, customer_id: 'c2', customer_name: 'New One', gc_customer_id: null, gc_name: null, bill_to_party: null },
  ],
  moves: [{ job_id: 'a', from_status: 'working', to_status: 'billed', ymd: ymdAddDays(todayYmdInAppTz(), -5) }],
  bills: [],
  payments: [],
  loadedAt: 0,
}))
vi.mock('../../lib/jobs/loadJobsMapHistory', () => ({ loadJobsMapHistory: () => historyMock() }))
// v2.3399: the crew layer — one person on job 'a' on any day asked for.
const crewMock = vi.fn(async (ymd: string) => ({ ymd, peopleByJob: new Map([['a', new Set(['u1', 'u2'])]]), peopleCount: 2 }))
vi.mock('../../lib/jobs/loadJobsMapCrewDay', () => ({ loadJobsMapCrewDay: (ymd: string) => crewMock(ymd) }))
vi.mock('../map/PinsMapGoogleCanvas', () => ({
  default: (p: PinsMapCanvasProps & { apiKey: string; onUnavailable: (r: string) => void }) => <div data-testid="google-canvas" data-key={p.apiKey} data-scroll-gate={String(p.scrollZoomAfterClick ?? false)} />,
}))
// The Leaflet canvas is lazy + heavy; stand in with a list of pin buttons that drive the same callbacks.
vi.mock('../map/PinsMapCanvas', () => ({
  default: (p: PinsMapCanvasProps) => (
    <div data-testid="canvas" data-cluster-noun={p.clusterNoun ?? ''} data-anchor={p.anchor ? `${p.anchor.label}:${(p.anchor.ringMiles ?? []).join('/')}` : ''} data-pulse={p.pulseId ?? ''} data-scroll-gate={String(p.scrollZoomAfterClick ?? false)}>
      {p.pins.map((pin) => (
        <button key={pin.id} type="button" onClick={() => p.onSelect(pin.id)} data-color={pin.color} data-ring={pin.ringColor ?? ''}>
          pin {pin.title}
        </button>
      ))}
      {!p.isMobile && p.selectedId && p.renderPopup ? <div data-testid="popup">{p.renderPopup(p.selectedId)}</div> : null}
    </div>
  ),
}))

function job(p: Partial<JobWithDetails> & { id: string }): JobWithDetails {
  return {
    hcp_number: '1019',
    click_number: null,
    job_name: 'Varga pretest',
    job_address: '441 Averill, Kyle',
    status: 'working',
    collections_at: null,
    pct_complete: 60,
    customer_name: 'Maria Varga',
    customer_id: 'c1',
    gc_customer_id: null,
    bill_to_party: null,
    invoices: [],
    payments: [],
    materials: [],
    fixtures: [],
    team_members: [],
    ...p,
  } as unknown as JobWithDetails
}

const onOpenJob = vi.fn()
const onEditJob = vi.fn()
const onFocusJob = vi.fn()
const onLoadPaid = vi.fn()
const onNeedLiveRows = vi.fn()

function renderCard(jobs: JobWithDetails[], opts: { isMobile?: boolean; paidLoaded?: boolean } = {}) {
  return render(
    <JobsMapCard
      jobs={jobs}
      isMobile={opts.isMobile ?? false}
      loading={false}
      paidLoaded={opts.paidLoaded ?? false}
      onLoadPaid={onLoadPaid}
      onNeedLiveRows={onNeedLiveRows}
      onOpenJob={onOpenJob}
      onEditJob={onEditJob}
      onFocusJob={onFocusJob}
    />,
  )
}

beforeEach(() => {
  vi.unstubAllEnvs()
  // Blank the key a developer's .env.local may set, so the OpenStreetMap path is the default here as in CI.
  vi.stubEnv('VITE_GOOGLE_MAPS_BROWSER_KEY', '')
  localStorage.clear()
  cacheRows.mockReset()
  cacheRows.mockReturnValue([])
  invokeMock.mockReset()
  invokeMock.mockResolvedValue({ data: { results: [], failures: [] }, error: null })
  onOpenJob.mockReset()
  onEditJob.mockReset()
  onFocusJob.mockReset()
  onLoadPaid.mockReset()
  onNeedLiveRows.mockReset()
  openExternal.mockReset()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('JobsMapCard', () => {
  it('renders nothing when the board has no jobs', () => {
    const { container } = renderCard([])
    expect(container.innerHTML).toBe('')
  })

  it('asks the board for the live sections’ rows while it is showing, and not while hidden', async () => {
    cacheRows.mockReturnValue([{ address_normalized: '441 averill, kyle', lat: 30.0, lng: -97.9 }])
    renderCard([job({ id: 'a' })])
    await screen.findByTestId('canvas')
    expect(onNeedLiveRows).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByText('Hide map'))
    fireEvent.click(screen.getByText('Show map'))
    expect(onNeedLiveRows).toHaveBeenCalledTimes(2)
  })

  it('pins cached addresses in section colors with the office anchor and the Collections ring, and lists a job the geocoder could not place', async () => {
    cacheRows.mockReturnValue([{ address_normalized: '441 averill, kyle', lat: 30.0, lng: -97.9 }])
    renderCard([
      job({ id: 'a', status: 'billed', collections_at: '2026-08-01T00:00:00Z' }),
      job({ id: 'b', hcp_number: '1002', job_name: 'Palvern lot 14', job_address: '5100 Pine Ridge Blvd' }),
    ])
    await settle()
    expect(screen.getByText('Jobs on a map')).toBeTruthy()
    const pinButton = await screen.findByText(/^pin 1019 · Varga pretest$/)
    expect(pinButton.getAttribute('data-color')).toBe('#f97316')
    expect(pinButton.getAttribute('data-ring')).toBe('#dc2626')
    expect(screen.getByTestId('canvas').getAttribute('data-anchor')).toBe('Office:25/50')
    // A group of its pins is named *jobs* (finding 327): it read *N bids here*, the canvases' old word for every map.
    expect(screen.getByTestId('canvas').getAttribute('data-cluster-noun')).toBe('jobs')
    expect(screen.getByTitle(/Hide Billed pins/).textContent).toContain('1')
    // the cold address went to the geocoder once, and its miss lands in the footer line as a door to the row
    await waitFor(() => expect(invokeMock).toHaveBeenCalledTimes(1))
    expect((invokeMock.mock.calls[0]![1] as { body: { addresses: string[] } }).body.addresses).toEqual(['5100 Pine Ridge Blvd'])
    await waitFor(() => expect(screen.getByText(/1 job has no map location yet/)).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: /^1002$/ }))
    expect(onFocusJob).toHaveBeenCalledWith('b', '1002')
  })

  it('legend chips toggle pins on the map only; Paid starts off and its first tap asks the board to load Paid rows', async () => {
    cacheRows.mockReturnValue([{ address_normalized: '441 averill, kyle', lat: 30.0, lng: -97.9 }])
    renderCard([job({ id: 'k' }), job({ id: 'p', hcp_number: '900', job_name: 'Paid One', status: 'paid' })])
    await screen.findByText(/^pin 1019 · Varga pretest$/)
    expect(screen.queryByText(/^pin 900 · Paid One$/)).toBeNull()
    const paidChip = screen.getByTitle(/Paid jobs load when their section opens/)
    expect(paidChip.getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByText(/1 pinned · \$0 to collect · Paid 1 off/)).toBeTruthy()
    fireEvent.click(paidChip)
    expect(onLoadPaid).toHaveBeenCalledTimes(1)
    expect(screen.getByText(/^pin 900 · Paid One$/)).toBeTruthy()
    fireEvent.click(screen.getByTitle(/Hide Working pins/))
    expect(screen.queryByText(/^pin 1019 · Varga pretest$/)).toBeNull()
  })

  it('a pin click focuses the row and the popup carries the payer, the status, the address and the three doors', async () => {
    cacheRows.mockReturnValue([{ address_normalized: '441 averill, kyle', lat: 30.0, lng: -97.9 }])
    renderCard([job({ id: 'a', gc_customer_id: 'g1', bill_to_party: 'gc', gcCustomer: { id: 'g1', name: 'Dead Level Foundation' } } as Partial<JobWithDetails> & { id: string })])
    await settle()
    fireEvent.click(await screen.findByText(/^pin 1019 · Varga pretest$/))
    expect(onFocusJob).toHaveBeenCalledWith('a', '1019')
    const popup = screen.getByTestId('popup')
    expect(popup.textContent).toContain('Bills go to Dead Level Foundation')
    expect(popup.textContent).toContain('60% done')
    expect(popup.textContent).toContain('441 Averill, Kyle')
    fireEvent.click(screen.getByRole('button', { name: 'Open job' }))
    expect(onOpenJob).toHaveBeenCalledWith('a')
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    expect(onEditJob).toHaveBeenCalledWith('a')
    fireEvent.click(screen.getByRole('button', { name: 'Directions' }))
    expect(openExternal).toHaveBeenCalledWith(expect.stringContaining('441%20Averill'))
  })

  it('Hide map is the header row’s last piece, outside the group that wraps (v2.4509)', async () => {
    cacheRows.mockReturnValue([{ address_normalized: '441 averill, kyle', lat: 30.0, lng: -97.9 }])
    renderCard([job({ id: 'a' })])
    await waitFor(() => expect(screen.getByTestId('canvas')).toBeTruthy())
    const hide = screen.getByTestId('jobs-map-hide')
    const row = hide.parentElement!
    expect(row.lastElementChild).toBe(hide)
    expect(row.style.flexWrap).toBe('')
    const wrapping = row.firstElementChild as HTMLElement
    expect(wrapping.style.flexWrap).toBe('wrap')
    expect(wrapping.contains(screen.getByRole('button', { name: 'Jobs on a map' }))).toBe(true)
    expect(wrapping.contains(hide)).toBe(false)
  })

  it('Hide map collapses to the header and persists per device', async () => {
    cacheRows.mockReturnValue([{ address_normalized: '441 averill, kyle', lat: 30.0, lng: -97.9 }])
    const view = renderCard([job({ id: 'a' })])
    await waitFor(() => expect(screen.getByTestId('canvas')).toBeTruthy())
    fireEvent.click(screen.getByText('Hide map'))
    expect(screen.queryByTestId('canvas')).toBeNull()
    expect(screen.getByText('Show map')).toBeTruthy()
    expect(localStorage.getItem('pipetooling_jobs_map_hidden')).toBe('1')
    view.unmount()
    renderCard([job({ id: 'a' })])
    await settle()
    expect(screen.queryByTestId('canvas')).toBeNull()
  })

  it('on a phone a tapped pin becomes a bar with the three buttons', async () => {
    cacheRows.mockReturnValue([{ address_normalized: '441 averill, kyle', lat: 30.0, lng: -97.9 }])
    renderCard([job({ id: 'a', status: 'billed', invoices: [{ id: 'i1', status: 'billed', amount: 18400 }] as unknown as JobWithDetails['invoices'] })], { isMobile: true })
    await settle()
    fireEvent.click(await screen.findByText(/^pin 1019 · Varga pretest$/))
    expect(screen.getByText('$18,400 owed')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Directions' }))
    expect(openExternal).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Open job' }))
    expect(onOpenJob).toHaveBeenCalledWith('a')
  })

  it('v2.3397: the rail buckets hide pins by distance, and an ask row selects its pin and lights the row', async () => {
    cacheRows.mockReturnValue([
      { address_normalized: '441 averill, kyle', lat: 29.7, lng: -97.8 },
      { address_normalized: '9 far rd, dallas', lat: 32.8, lng: -96.8 },
    ])
    renderCard([
      job({ id: 'near', status: 'billed', invoices: [{ id: 'i1', status: 'billed', amount: 18400, billed_at: '2026-07-30T14:00:00Z', estimated_bill_date: null }] as unknown as JobWithDetails['invoices'] }),
      job({ id: 'far', hcp_number: '700', job_name: 'Dallas one', job_address: '9 Far Rd, Dallas' }),
    ])
    await screen.findByText(/^pin 700 · Dallas one$/)
    fireEvent.click(screen.getByTitle(/Hide the 50 mi \+ pins/))
    expect(screen.queryByText(/^pin 700 · Dallas one$/)).toBeNull()
    expect(screen.getByText(/^pin 1019 · Varga pretest$/)).toBeTruthy()
    // the ask list names the oldest bill with its age and distance; tapping it selects the pin and lights the row
    const askRow = screen.getByTitle(/1019 · Varga pretest — show it on the map/)
    expect(askRow.textContent).toMatch(/Billed \d+ d/)
    fireEvent.click(askRow)
    expect(onFocusJob).toHaveBeenCalledWith('near', '1019')
    expect(screen.getByTestId('popup').textContent).toContain('$18,400 owed')
    expect(screen.getByText(/2 pinned · \$18\.4k to collect/)).toBeTruthy()
  })

  it('v2.3397: hovering a Pipeline row pulses its pin; leaving the rows clears it', async () => {
    cacheRows.mockReturnValue([{ address_normalized: '441 averill, kyle', lat: 30.0, lng: -97.9 }])
    renderCard([job({ id: 'a' })])
    const canvas = await screen.findByTestId('canvas')
    const row = document.createElement('div')
    row.setAttribute('data-stages-job-id', 'a')
    document.body.appendChild(row)
    act(() => {
      fireEvent.mouseOver(row)
    })
    expect(canvas.getAttribute('data-pulse')).toBe('a')
    act(() => {
      fireEvent.mouseOver(document.body)
    })
    expect(canvas.getAttribute('data-pulse')).toBe('')
    row.remove()
  })

  it('v2.3398: As of rewinds the pins to the day — a job created since is gone, a since-billed job reads Working, the strip says what moved', async () => {
    cacheRows.mockReturnValue([{ address_normalized: '441 averill, kyle', lat: 30.0, lng: -97.9 }])
    renderCard([job({ id: 'a', status: 'billed' }), job({ id: 'new', hcp_number: '1030', job_name: 'Born yesterday' })])
    await screen.findByText(/^pin 1030 · Born yesterday$/)
    fireEvent.click(screen.getByRole('button', { name: '⏮ As of' }))
    await waitFor(() => expect(historyMock).toHaveBeenCalledTimes(1))
    // today is the slider's right end; nothing changes until it moves
    expect(screen.getByText(/^pin 1030 · Born yesterday$/)).toBeTruthy()
    const slider = screen.getByLabelText(/As-of day/) as HTMLInputElement
    const max = Number(slider.max)
    fireEvent.change(slider, { target: { value: String(max - 30) } })
    await waitFor(() => expect(screen.queryByText(/^pin 1030 · Born yesterday$/)).toBeNull())
    const a = screen.getByText(/^pin 1019 · Varga pretest$/)
    expect(a.getAttribute('data-color')).toBe('#3b82f6')
    expect(screen.getByTestId('jobs-map-since-then').textContent).toContain('+1 job started · 1 billed')
    expect(screen.getByText('30 d ago')).toBeTruthy()
    // the jump chip back to today restores the world
    fireEvent.click(screen.getByRole('button', { name: 'today' }))
    await waitFor(() => expect(screen.getByText(/^pin 1030 · Born yesterday$/)).toBeTruthy())
  })

  it('v2.3397: the rail buckets hide pins by distance, and an ask row selects its pin and lights the row', async () => {
    cacheRows.mockReturnValue([
      { address_normalized: '441 averill, kyle', lat: 29.7, lng: -97.8 },
      { address_normalized: '9 far rd, dallas', lat: 32.8, lng: -96.8 },
    ])
    renderCard([
      job({ id: 'near', status: 'billed', invoices: [{ id: 'i1', status: 'billed', amount: 18400, billed_at: '2026-07-30T14:00:00Z', estimated_bill_date: null }] as unknown as JobWithDetails['invoices'] }),
      job({ id: 'far', hcp_number: '700', job_name: 'Dallas one', job_address: '9 Far Rd, Dallas' }),
    ])
    await screen.findByText(/^pin 700 · Dallas one$/)
    fireEvent.click(screen.getByTitle(/Hide the 50 mi \+ pins/))
    expect(screen.queryByText(/^pin 700 · Dallas one$/)).toBeNull()
    expect(screen.getByText(/^pin 1019 · Varga pretest$/)).toBeTruthy()
    // the ask list names the oldest bill with its age and distance; tapping it selects the pin and lights the row
    const askRow = screen.getByTitle(/1019 · Varga pretest — show it on the map/)
    expect(askRow.textContent).toMatch(/Billed \d+ d/)
    fireEvent.click(askRow)
    expect(onFocusJob).toHaveBeenCalledWith('near', '1019')
    expect(screen.getByTestId('popup').textContent).toContain('$18,400 owed')
    expect(screen.getByText(/2 pinned · \$18\.4k to collect/)).toBeTruthy()
  })

  it('v2.3397: hovering a Pipeline row pulses its pin; leaving the rows clears it', async () => {
    cacheRows.mockReturnValue([{ address_normalized: '441 averill, kyle', lat: 30.0, lng: -97.9 }])
    renderCard([job({ id: 'a' })])
    const canvas = await screen.findByTestId('canvas')
    const row = document.createElement('div')
    row.setAttribute('data-stages-job-id', 'a')
    document.body.appendChild(row)
    act(() => {
      fireEvent.mouseOver(row)
    })
    expect(canvas.getAttribute('data-pulse')).toBe('a')
    act(() => {
      fireEvent.mouseOver(document.body)
    })
    expect(canvas.getAttribute('data-pulse')).toBe('')
    row.remove()
  })

  it('v2.3399: the Crews layer rings the pins with a crew that day, says so in the popup and on the rail, and remembers the choice', async () => {
    cacheRows.mockReturnValue([{ address_normalized: '441 averill, kyle', lat: 30.0, lng: -97.9 }])
    renderCard([job({ id: 'a', status: 'billed', collections_at: '2026-08-01T00:00:00Z' }), job({ id: 'b', hcp_number: '1002', job_name: 'Quiet one' })])
    const pinA = await screen.findByText(/^pin 1019 · Varga pretest$/)
    expect(pinA.getAttribute('data-ring')).toBe('#dc2626')
    expect(crewMock).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Crews' }))
    await waitFor(() => expect(crewMock).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByText(/^pin 1019 · Varga pretest$/).getAttribute('data-ring')).toBe('#8b5cf6'))
    expect(screen.getByText(/^pin 1002 · Quiet one$/).getAttribute('data-ring')).toBe('')
    expect(screen.getByTestId('jobs-map-crew-line').textContent).toContain('Crews today: 2 people on 1 job')
    fireEvent.click(screen.getByText(/^pin 1019 · Varga pretest$/))
    expect(screen.getByTestId('popup').textContent).toContain('2 people clocked in here today')
    expect(localStorage.getItem('pipetooling_jobs_map_crews')).toBe('1')
  })

  it('punch list #395: two clocks on one card — Time moves the photograph, As of moves the pins, and the row names the pins’ own day', async () => {
    cacheRows.mockReturnValue([{ address_normalized: '441 averill, kyle', lat: 30.0, lng: -97.9 }])
    renderCard([job({ id: 'a', status: 'billed' })])
    await screen.findByText(/^pin 1019 · Varga pretest$/)
    expect(screen.getByRole('button', { name: 'Streets' }).getAttribute('aria-pressed')).toBe('true')
    // One job is one pin, so Time needs no press on it.
    fireEvent.click(document.querySelector('[data-map-time-press]') as HTMLButtonElement)
    const caption = () => document.querySelector('[data-map-time-caption]')?.textContent
    await waitFor(() => expect(caption()).toBe('Today’s photo of 1019 · Varga pretest, taken February 9, 2025. 1 older photo.'))
    expect(document.querySelector('[data-map-provider]')?.getAttribute('data-map-provider')).toBe('archive')
    fireEvent.click(screen.getByRole('button', { name: 'Mar 2021' }))
    expect(caption()).toBe('Photo taken March 20, 2021. The pins are today’s.')

    // As of rewinds the pins under the same photograph, and the row follows the pins' day.
    fireEvent.click(screen.getByRole('button', { name: '⏮ As of' }))
    await waitFor(() => expect(historyMock).toHaveBeenCalled())
    const slider = screen.getByLabelText(/As-of day/) as HTMLInputElement
    fireEvent.change(slider, { target: { value: String(Number(slider.max) - 30) } })
    await waitFor(() => expect(caption()).toMatch(/^Photo taken March 20, 2021\. The pins are as of \w{3} \w{3} \d{1,2}\.$/))
    expect(screen.getByText('30 d ago')).toBeTruthy()
    // The photograph did not move with the pins.
    expect((document.querySelector('[data-map-time-press]') as HTMLButtonElement).textContent).toBe('Time · Mar 2021')
  })

  it('uses the Google canvas when a browser key is configured', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_BROWSER_KEY', 'test-key')
    cacheRows.mockReturnValue([{ address_normalized: '441 averill, kyle', lat: 30.0, lng: -97.9 }])
    renderCard([job({ id: 'a' })])
    await waitFor(() => expect(screen.getByTestId('google-canvas').getAttribute('data-key')).toBe('test-key'))
  })

  it('v2.3951: asks both canvases to keep the wheel for the page until the map is clicked', async () => {
    cacheRows.mockReturnValue([{ address_normalized: '441 averill, kyle', lat: 30.0, lng: -97.9 }])
    const osm = renderCard([job({ id: 'a' })])
    expect((await screen.findByTestId('canvas')).getAttribute('data-scroll-gate')).toBe('true')
    osm.unmount()
    vi.stubEnv('VITE_GOOGLE_MAPS_BROWSER_KEY', 'test-key')
    renderCard([job({ id: 'a' })])
    expect((await screen.findByTestId('google-canvas')).getAttribute('data-scroll-gate')).toBe('true')
  })
})
