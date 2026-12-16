// @vitest-environment jsdom
/**
 * Render smokes for "Where everyone is" (v2.3756): the stops rail from the
 * strip's sessions with head counts; pins from the geocode cache carry the
 * count badge and the office anchor; an unplaced address lands in the
 * "no map location yet" line; a stop click selects its pin and a pin click
 * selects its row; Open job goes through the strip's opener and closes;
 * Directions opens Google Maps; the office and the Not-on-a-job list read
 * from the same sessions; Esc closes; the phone form shows the selected bar.
 * v2.3764: Travel times routes each placed stop to the office and the rail
 * reads miles · minutes; a refused stop reads the ≈ estimate.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import ClockedInMapModal from './ClockedInMapModal'
import type { PinsMapCanvasProps } from './PinsMapCanvas'
import type { ClockSessionRow } from '../../types/clockSessions'
import { resetTravelMemoForTests } from '../../lib/clockedInMapTravel'
import { loadAhead } from '../../test/loadAhead'
import { ToastProvider } from '../../contexts/ToastContext'
import { normalizeAddressForGeocodeKey } from '../../lib/map/normalizeAddressForGeocode'

// A host here draws this part lazily: it is read before the tests start, so no wait is on its first read.
loadAhead(() => import('./PinsMapImageryCanvas'))

const cacheRows = vi.fn<() => { address_normalized: string; lat: number; lng: number }[]>(() => [])
const invokeMock = vi.fn(async (..._args: unknown[]) => ({ data: { results: [] } as unknown, error: null }))
vi.mock('../../lib/supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        in: async () => ({ data: cacheRows(), error: null }),
      }),
    }),
    functions: { invoke: (...args: unknown[]) => invokeMock(...(args as [])) },
  },
}))
vi.mock('../../utils/errorHandling', () => ({
  withSupabaseRetry: async <T,>(op: () => PromiseLike<{ data: T; error: null }>) => (await op()).data,
}))
vi.mock('../../hooks/useOfficeAnchor', () => ({
  useOfficeAnchor: () => ({ lat: 29.653, lng: -97.797, source: 'office_address', label: '62552 FM 20, Kingsbury, TX 78638' }),
}))
vi.mock('../../hooks/useOverheadOfficeJobId', () => ({ useOverheadOfficeJobId: () => 'office-job' }))
// Where each clock in was pressed (punch list #504, PR 3b): the reads are the hook's seam, stood in for here.
const pressIo = vi.hoisted(() => ({ readSetup: vi.fn(), readJobPoints: vi.fn(), readPhones: vi.fn() }))
vi.mock('../../lib/clock/pressPlaceLineIo', () => ({ supabasePressLineIo: pressIo }))
let mobile = false
vi.mock('../../hooks/useIsMobile', () => ({ useIsMobile: () => mobile }))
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
vi.mock('../clock-sessions/AssignSessionJobPopover', async () => {
  const { useState } = await import('react')
  // Stand-in with the real popover's shape: a trigger, then its own dialog while open.
  const AssignSessionJobPopover = (p: { session: { id: string } }) => {
    const [open, setOpen] = useState(false)
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Assign {p.session.id}
        </button>
        {open ? (
          <div role="dialog" aria-label="Assign job or bid">
            <button type="button" onClick={() => setOpen(false)}>
              close assign
            </button>
          </div>
        ) : null}
      </>
    )
  }
  return { AssignSessionJobPopover }
})
vi.mock('./PinsMapGoogleCanvas', () => ({ default: () => <div data-testid="google-canvas" /> }))
vi.mock('./PinsMapCanvas', () => ({
  default: (p: PinsMapCanvasProps) => (
    <div data-testid="canvas" data-anchor={p.anchor ? `${p.anchor.label}:${(p.anchor.ringMiles ?? []).join('/')}` : ''} data-selected={p.selectedId ?? ''}>
      {p.pins.map((pin) => (
        <button key={pin.id} type="button" onClick={() => p.onSelect(pin.id)} data-color={pin.color} data-label={pin.label ?? ''}>
          pin {pin.title}
        </button>
      ))}
      {!p.isMobile && p.selectedId && p.renderPopup ? <div data-testid="popup">{p.renderPopup(p.selectedId)}</div> : null}
    </div>
  ),
}))

const VELLANO = '5057 Lowell Vista Dr, San Marcos, TX 78666'
const NOW = new Date('2026-09-22T16:45:00Z').getTime()

function s(p: Partial<ClockSessionRow> & { id: string; user_id: string }): ClockSessionRow {
  return {
    clocked_in_at: '2026-09-22T13:00:00Z',
    clocked_out_at: null,
    work_date: '2026-09-22',
    notes: '',
    job_ledger_id: null,
    bid_id: null,
    clock_in_lat: null,
    clock_in_lng: null,
    clock_out_lat: null,
    clock_out_lng: null,
    clock_in_location_source: null,
    clock_out_location_source: null,
    approved_at: null,
    approved_by: null,
    rejected_at: null,
    rejected_by: null,
    revoked_at: null,
    revoked_by: null,
    users: { name: p.user_id },
    approved_by_user: null,
    rejected_by_user: null,
    revoked_by_user: null,
    jobs_ledger: null,
    bids: null,
    ...p,
  }
}
const vellano = (id: string, who: string, at = '2026-09-22T13:00:00Z') =>
  s({ id, user_id: who, job_ledger_id: 'j1', clocked_in_at: at, jobs_ledger: { hcp_number: '1021', click_number: null, job_name: 'Vellano Pinpoint', job_address: VELLANO } })
const echols = s({ id: 'e', user_id: 'Malachi', job_ledger_id: 'j2', jobs_ledger: { hcp_number: '1039', click_number: null, job_name: 'Echols', job_address: '1 Echols Rd, Kingsbury, TX' } })
const office = s({ id: 'o', user_id: 'Grace', job_ledger_id: 'office-job', notes: 'New bid', jobs_ledger: { hcp_number: '000', click_number: null, job_name: 'Office', job_address: null } })
const isiah = s({ id: 'i', user_id: 'Isiah', notes: 'Working with micheal' })

const onClose = vi.fn()
const onOpenJob = vi.fn()

function mount(sessions: ClockSessionRow[], canOpenFullMap = true) {
  return render(
    <MemoryRouter>
      <ClockedInMapModal sessions={sessions} prefixMap={{}} nowMs={NOW} onClose={onClose} onOpenJob={onOpenJob} workDateYmd="2026-09-22" canOpenFullMap={canOpenFullMap} />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  mobile = false
  resetTravelMemoForTests()
  invokeMock.mockImplementation(async (...args: unknown[]) =>
    args[0] === 'driving-distance' ? { data: { ok: true, meters: 32186, seconds: 1920 }, error: null } : { data: { results: [] }, error: null },
  )
  cacheRows.mockReturnValue([{ address_normalized: '5057 lowell vista dr, san marcos, tx 78666', lat: 29.88, lng: -97.94 }])
  vi.stubEnv('VITE_GOOGLE_MAPS_BROWSER_KEY', '')
})
afterEach(() => {
  vi.clearAllMocks()
  vi.unstubAllEnvs()
})

describe('ClockedInMapModal', () => {
  it('lists the stops most people first with counts, the office and the not-on-a-job people; the placed stop is a badged pin; the cold one is in the unmapped line', async () => {
    mount([vellano('a', 'Abraham'), echols, vellano('p', 'Paige', '2026-09-22T12:18:00Z'), office, isiah])
    const dialog = screen.getByRole('dialog', { name: 'Where everyone is' })
    expect(dialog).toBeTruthy()
    // a computer's window keeps its 1rem and adds an iPad's status bar (v2.4444)
    expect(dialog.style.padding).toBe('calc(1rem + var(--app-top-chrome, 0px)) 1rem 1rem')
    const rows = screen.getAllByRole('button', { pressed: false }).filter((b) => /Vellano|Echols/.test(b.textContent ?? ''))
    expect(rows.map((r) => r.textContent?.slice(0, 22))).toEqual(['2J1021 · Vellano Pinpo', '1J1039 · Echols1 Echol'])
    expect(rows[0]?.textContent).toContain('Paige 4h 27m · Abraham 3h 45m')
    expect(screen.getByText('Office').parentElement?.textContent).toContain('Grace 3h 45m')
    expect(screen.getByText('Not on a job').parentElement?.textContent).toContain('Isiah 3h 45m · Working with micheal')
    expect(screen.getByRole('button', { name: 'Assign i' })).toBeTruthy()
    expect(screen.getByText('2 stops · 5 people')).toBeTruthy()
    expect(screen.getByText(/Sep 22 · .* · live/)).toBeTruthy()

    const pin = await screen.findByRole('button', { name: 'pin J1021 · Vellano Pinpoint · 2' })
    expect(pin.getAttribute('data-label')).toBe('2')
    expect(pin.getAttribute('data-color')).toBe('#3b82f6')
    expect(screen.getByTestId('canvas').getAttribute('data-anchor')).toBe('Office:25')
    await waitFor(() => expect(screen.getByText(/1 job has no map location yet/)).toBeTruthy())
    expect(screen.getByText(/1 job has no map location yet/).textContent).toContain('J1039 · Echols')
    // The legend counts stops by kind and people at the office.
    expect(dialog.textContent).toContain('2 jobs')
    expect(dialog.textContent).toContain('0 bids')
    expect(dialog.textContent).toContain('office 1')
  })

  it('a stop row selects its pin (the popup shows the people with since · elapsed); Open job goes through the strip opener and closes; Directions opens Google Maps', async () => {
    mount([vellano('a', 'Abraham'), vellano('p', 'Paige', '2026-09-22T12:18:00Z')])
    await screen.findByRole('button', { name: 'pin J1021 · Vellano Pinpoint · 2' })
    fireEvent.click(screen.getByRole('button', { name: /J1021 · Vellano Pinpoint.*Paige/ }))
    expect(screen.getByTestId('canvas').getAttribute('data-selected')).toBe('job:j1')
    const popup = screen.getByTestId('popup')
    expect(popup.textContent).toContain('Paige')
    expect(popup.textContent).toMatch(/since \d{1,2}:\d{2} [AP]M · 4h 27m/)
    expect(popup.textContent).toContain('18 mi')
    fireEvent.click(screen.getAllByRole('button', { name: 'Directions' })[0]!)
    expect(openExternal).toHaveBeenCalledWith(expect.stringContaining('google.com/maps/search/?api=1&query=5057%20Lowell%20Vista'))
    fireEvent.click(screen.getAllByRole('button', { name: 'Open job' })[0]!)
    expect(onOpenJob).toHaveBeenCalledWith('j1', expect.objectContaining({ job_name: 'Vellano Pinpoint' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('a pin click selects its row; Esc and × close; the Fit all button shows with a pin and the anchor', async () => {
    mount([vellano('a', 'Abraham')])
    fireEvent.click(await screen.findByRole('button', { name: 'pin J1021 · Vellano Pinpoint · 1' }))
    expect(screen.getByRole('button', { name: /J1021 · Vellano Pinpoint.*Abraham/ }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'Fit all' })).toBeTruthy()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('punch list #395: Time shows the one stop on earlier days, says the pins are people there now, and opens no popup over the photograph', async () => {
    mount([vellano('a', 'Abraham')])
    fireEvent.click(await screen.findByRole('button', { name: 'pin J1021 · Vellano Pinpoint · 1' }))
    expect(screen.getByTestId('popup')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Streets' }).getAttribute('aria-pressed')).toBe('true')
    const time = document.querySelector('[data-map-time-press]') as HTMLButtonElement
    fireEvent.click(time)
    await waitFor(() => expect(document.querySelector('[data-map-time-caption]')?.textContent).toBe('Today’s photo of J1021 · Vellano Pinpoint, taken February 9, 2025. 1 older photo.'))
    expect(document.querySelector('[data-map-provider]')?.getAttribute('data-map-provider')).toBe('archive')
    expect(screen.queryByTestId('popup')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Mar 2021' }))
    expect(document.querySelector('[data-map-time-caption]')?.textContent).toBe('Photo taken March 20, 2021. The pins show who is there now.')
    // The stop is still open in the list beside the map, with its doors.
    expect(screen.getByRole('button', { name: /J1021 · Vellano Pinpoint.*Abraham/ }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(time)
    expect(document.querySelector('[data-map-time-row]')).toBeNull()
    expect(screen.getByTestId('popup')).toBeTruthy()
  })

  it('on a phone: the summary line, the selected stop as a bar under the map with two big buttons, the rest listed beneath', async () => {
    mobile = true
    mount([vellano('a', 'Abraham'), echols, isiah])
    // a phone's sheet is the full height: it starts below the status bar (v2.4444)
    expect(screen.getByRole('dialog', { name: 'Where everyone is' }).style.padding).toBe('var(--app-top-chrome, 0px) 0 0')
    expect(screen.getByText('3 in · 2 stops · 1 not on a job')).toBeTruthy()
    fireEvent.click(await screen.findByRole('button', { name: 'pin J1021 · Vellano Pinpoint · 1' }))
    const openJob = screen.getByRole('button', { name: 'Open job' })
    expect(openJob.style.minHeight).toBe('44px')
    // The selected stop left the list below — it is the bar now.
    expect(screen.queryByRole('button', { name: /J1021 · Vellano Pinpoint.*Abraham/ })).toBeNull()
    expect(screen.getAllByRole('button', { name: /J1039 · Echols/ }).some((b) => b.getAttribute('aria-pressed') === 'false')).toBe(true)
    expect(screen.queryByRole('button', { name: 'Fit all' })).toBeNull()
  })

  it('Escape while the Assign door is open leaves the map up; once it is closed, Escape closes the map', () => {
    mount([isiah])
    fireEvent.click(screen.getByRole('button', { name: 'Assign i' }))
    expect(screen.getByRole('dialog', { name: 'Assign job or bid' })).toBeTruthy()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'close assign' }))
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('Travel times routes each placed stop to the office once: the rail reads miles · minutes, the button ticks, the footer counts; a refused stop reads the ≈ estimate', async () => {
    cacheRows.mockReturnValue([
      { address_normalized: '5057 lowell vista dr, san marcos, tx 78666', lat: 29.88, lng: -97.94 },
      { address_normalized: '1 echols rd, kingsbury, tx', lat: 29.7, lng: -97.6 },
    ])
    invokeMock.mockImplementation(async (...args: unknown[]) => {
      if (args[0] !== 'driving-distance') return { data: { results: [] }, error: null }
      const body = (args[1] as { body: { origin: { lat: number }; destination: { lat: number; lng: number } } }).body
      expect(body.destination).toEqual({ lat: 29.653, lng: -97.797 })
      return body.origin.lat === 29.7 ? { data: { ok: false, error: 'no_route' }, error: null } : { data: { ok: true, meters: 32186, seconds: 1920 }, error: null }
    })
    mount([vellano('a', 'Abraham'), echols])
    await screen.findByRole('button', { name: 'pin J1039 · Echols · 1' })
    const button = screen.getByRole('button', { name: 'Travel times' })
    expect(button.hasAttribute('disabled')).toBe(false)
    fireEvent.click(button)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Travel times ✓' }).hasAttribute('disabled')).toBe(true))
    const routedCalls = invokeMock.mock.calls.filter((c) => c[0] === 'driving-distance')
    expect(routedCalls).toHaveLength(2)
    const vellanoRow = screen.getByRole('button', { name: /J1021 · Vellano Pinpoint.*Abraham/ })
    expect(vellanoRow.textContent).toContain('20 mi · 32 min to the office')
    const echolsRow = screen.getAllByRole('button', { name: /J1039 · Echols/ }).find((b) => b.getAttribute('aria-pressed') === 'false')
    expect(echolsRow?.textContent).toMatch(/≈ \d+ mi · ≈ \d+ min to the office/)
    expect(screen.getByText('Drive times: 1 routed · 1 estimated (≈ straight line × 1.3 at 35 mph)')).toBeTruthy()
    // The popup reads the same line.
    fireEvent.click(vellanoRow)
    expect(screen.getByTestId('popup').textContent).toContain('20 mi · 32 min to the office')
  })

  it('with nobody on a job the map says so and the anchor still draws', () => {
    cacheRows.mockReturnValue([])
    mount([isiah])
    expect(screen.getAllByText('Nobody is clocked on a job right now.').length).toBeGreaterThan(0)
    // Under the office anchor the line is the map's empty state (punch list #184, sweep C).
    expect(screen.getByText('Nobody is clocked on a job right now.').closest('[data-empty-state]')).toBeTruthy()
    expect(screen.getByTestId('canvas').getAttribute('data-anchor')).toBe('Office:25')
  })
})

describe('ClockedInMapModal — Open the full map follows the Map route (v2.4897)', () => {
  it('shows the link for a role the map opens for, and hides it for one the route bounces', () => {
    const { unmount } = mount([vellano('v1', 'Abraham')], true)
    expect(screen.getByText('Open the full map ›')).toBeTruthy()
    unmount()
    mount([vellano('v1', 'Abraham')], false)
    expect(screen.queryByText('Open the full map ›')).toBeNull()
  })
})

describe('ClockedInMapModal — where each clock in was pressed (punch list #504, PR 3b)', () => {
  // Abraham pressed on the lot, Paige about 4 miles north of it. Both with the phone's own place and its error kept.
  const pressed = (id: string, who: string, lat: number, over: Partial<ClockSessionRow> = {}) => ({
    ...vellano(id, who),
    clock_in_lat: lat,
    clock_in_lng: -97.94,
    clock_in_location_source: 'gps',
    clock_in_accuracy_m: 20,
    ...over,
  })
  const onLot = pressed('a', 'Abraham', 29.881)
  const away = pressed('p', 'Paige', 29.938, { clock_in_away_answer: 'supply_house' })

  function mountAs(sessions: ClockSessionRow[], props: { showPressPlace?: boolean; viewerId?: string }) {
    pressIo.readSetup.mockResolvedValue({ offLotMiles: 0.25, officeJobId: 'office-job', officePoint: null })
    pressIo.readJobPoints.mockResolvedValue(new Map([[normalizeAddressForGeocodeKey(VELLANO), { lat: 29.88, lng: -97.94 }]]))
    pressIo.readPhones.mockResolvedValue(new Map([['Paige', '555-555-0142']]))
    return render(
      <MemoryRouter>
        <ToastProvider>
          <ClockedInMapModal sessions={sessions} prefixMap={{}} nowMs={NOW} onClose={onClose} onOpenJob={onOpenJob} workDateYmd="2026-09-22" canOpenFullMap {...props} />
        </ToastProvider>
      </MemoryRouter>,
    )
  }

  it('for a viewer who approves hours the pin counts only the press made there, the rail says who is away, and the popup draws one row a person', async () => {
    mountAs([onLot, away], { showPressPlace: true, viewerId: 'office' })
    const pin = await screen.findByRole('button', { name: 'pin J1021 · Vellano Pinpoint · 1' })
    expect(pin.getAttribute('data-label')).toBe('1')
    expect(screen.getByTestId('clocked-in-who-away').textContent).toBe(', 4 mi away')
    // The rail still names both people, and its dot reads the pin's number.
    const row = screen.getAllByRole('button', { pressed: false }).find((b) => /Vellano/.test(b.textContent ?? ''))
    expect(row?.textContent?.startsWith('1J1021')).toBe(true)
    expect(screen.getByText('1 stop · 2 people')).toBeTruthy()
    fireEvent.click(pin)
    const popup = await screen.findByTestId('popup')
    expect(popup.querySelectorAll('[data-testid="press-place-on-lot"]')).toHaveLength(1)
    expect(popup.querySelector('[data-testid="press-place-away"]')?.textContent).toContain('clocked in 4 mi from the job · said: at the supply house')
    await waitFor(() => expect(screen.getByLabelText('Call Paige — copies the number')).toBeTruthy())
  })

  it('says the map’s own rule under the map for everyone', () => {
    mountAs([onLot, away], {})
    expect(screen.getByTestId('clocked-in-map-place-rule').textContent).toBe('A place is kept when a person presses. Nobody is followed between presses.')
  })

  it('for anyone else the pin counts everyone, no line is drawn and nothing is read', async () => {
    mountAs([onLot, away], { viewerId: 'crew' })
    const pin = await screen.findByRole('button', { name: 'pin J1021 · Vellano Pinpoint · 2' })
    fireEvent.click(pin)
    const popup = await screen.findByTestId('popup')
    expect(popup.querySelector('[data-testid="press-place-away"]')).toBeNull()
    expect(popup.querySelector('[data-testid="press-place-on-lot"]')).toBeNull()
    expect(screen.queryByTestId('clocked-in-who-away')).toBeNull()
    expect(pressIo.readSetup).not.toHaveBeenCalled()
  })

  it('never draws a line on the viewer’s own row, and keeps them on the pin', async () => {
    mountAs([onLot, away], { showPressPlace: true, viewerId: 'Paige' })
    const pin = await screen.findByRole('button', { name: 'pin J1021 · Vellano Pinpoint · 2' })
    fireEvent.click(pin)
    const popup = await screen.findByTestId('popup')
    await waitFor(() => expect(popup.querySelectorAll('[data-testid="press-place-on-lot"]')).toHaveLength(1))
    expect(popup.querySelector('[data-testid="press-place-away"]')).toBeNull()
  })
})
