// @vitest-environment jsdom
/**
 * The Development window's wiring (the owner, 2026-11-28): a bid's house line asks the door, the host
 * in the Layout answers with the window, and the window closes three ways and leaves by one press.
 * The read is mocked at its seam, so this holds what the press opens, what each face draws, where a
 * bid and a job inside it go, and that the window reads once and writes nothing.
 */
import { useState } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { useLocation, useNavigate } from 'react-router-dom'
import type { DevelopmentPageData } from '../../lib/developments/fetchDevelopmentPage'
import type { MemberBid, MemberJob } from '../../lib/developments/overview'
import { resetModalStackForTests, modalStackDepth } from '../../lib/modalStack'
import { makeUseAuthValue, renderWithProviders, settle } from '../../test/renderSmokeMocks'
import { DevelopmentLinePress } from './DevelopmentLinePress'
import { DEVELOPMENT_WINDOWS, DevelopmentWindowHost } from './DevelopmentWindowHost'

const authState: { current: Record<string, unknown> } = { current: { role: 'dev' } }
// Printed signing codes (punch list #458, step 8) has its own tests. Here the site has none, and nothing is read.
vi.mock('../../hooks/usePrintCodes', () => ({ usePrintCodes: () => ({ read: null, atMs: 0, failure: null, reading: false, retry: () => {} }) }))
vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => makeUseAuthValue(authState.current),
  useOptionalAuth: () => makeUseAuthValue(authState.current),
}))

const openBidPreview = vi.fn()
const openJobDetail = vi.fn()
vi.mock('../../contexts/BidPreviewModalContext', () => ({ useBidPreview: () => ({ openBidPreview }) }))
vi.mock('../../contexts/JobDetailModalContext', () => ({ useJobDetailModal: () => ({ openJobDetail }) }))

const fetchCalls: Array<{ id: string; include: boolean; door: string | undefined }> = []
const served: { data: DevelopmentPageData | null; error: unknown } = { data: null, error: null }
vi.mock('../../lib/developments/fetchDevelopmentPage', () => ({
  fetchDevelopmentPage: async (id: string, include: boolean, door?: string) => {
    fetchCalls.push({ id, include, door })
    if (served.error) throw served.error
    if (!served.data) throw new Error('no data served')
    return served.data
  },
}))

// The chip's one read (punch list #439, finding 22): whether the development's secrecy is on.
const secrecy: { on: boolean; error: unknown; calls: string[] } = { on: false, error: null, calls: [] }
vi.mock('../../lib/addresses/developmentSecrecyOn', () => ({
  readDevelopmentSecrecyOn: async (id: string) => {
    secrecy.calls.push(id)
    if (secrecy.error) throw secrecy.error
    return secrecy.on
  },
}))

function bid(over: Partial<MemberBid> & { id: string }): MemberBid {
  return {
    bid_number: '599', project_name: 'ZZ Test tunnel', address: '1 ZZ Test Trl', customer_id: null, estimator_id: 'u-est', account_manager_id: null, development_id: 'dev-zz',
    outcome: null, outcome_at: null, bid_value: 42000, agreed_value: null, priced_revenue_usd: null, bid_date_sent: '2026-10-01', bid_due_date: null, estimated_job_start_date: null,
    plans_link: null, design_drawing_plan_date: null, gc_contact_name: null, gc_contact_phone: null, gc_contact_email: null, created_at: '2026-09-01T00:00:00Z', updated_at: null,
    working_board_archived_at: null, service_type_id: null, last_contact: null, ...over,
  }
}
function job(over: Partial<MemberJob> & { id: string }): MemberJob {
  return {
    hcp_number: '956', click_number: null, job_name: 'ZZ Test tunnel', job_address: '1 ZZ Test Trl', customer_id: null, customer_name: null, gc_customer_id: null, development_id: 'dev-zz', bid_id: 'b1',
    status: 'working', revenue: 5000, payments_made: 0, last_work_date: '2026-10-20', last_bill_date: null, job_plans_link: null, created_at: '2026-09-02T00:00:00Z', updated_at: null, service_type_id: null, ...over,
  }
}
function data(members: { bids: MemberBid[]; jobs: MemberJob[] }): DevelopmentPageData {
  return {
    development: { id: 'dev-zz', name: 'ZZ Test development', gc_customer_id: null, city: null, notes: null, archived_at: null, created_at: '2026-08-01T00:00:00Z' },
    gcCustomer: null,
    customer: null,
    customers: [],
    historyEntries: [{ id: 'h1', developmentId: 'dev-zz', about: { kind: 'bid', id: 'b1' }, happenedAt: '2026-11-11T18:00:00Z', source: 'note', body: 'Checked the gauges.', byUserId: 'u-est', byName: 'Dana', via: 'app', agentLabel: null, createdAt: '2026-11-11T18:00:00Z' }],
    customerContacts: [],
    inIt: members,
    atAddress: { bids: [], jobs: [] },
    requests: [],
    submissionEntries: [],
    bidChanges: [],
    statusEvents: [],
    invoices: [],
    payments: [],
    threadNotes: [],
    bidNotes: [],
    teamMembers: [],
    names: new Map([['u-est', 'Dana']]),
    paySpeed: null,
    twinUserIds: new Set<string>(),
  }
}

/** A board row that opens on a click, with the house line in it, the host beside it, and the address shown. */
function Board({ withDevelopment = true }: { withDevelopment?: boolean }) {
  const [rowOpen, setRowOpen] = useState(false)
  const [, setTick] = useState(0)
  const { pathname } = useLocation()
  const navigate = useNavigate()
  return (
    <div>
      <div
        data-testid="row"
        data-open={rowOpen ? '1' : '0'}
        onClick={(e) => {
          // The Bid Board's own rule (`handleBidBoardRowClick`): a click on a press is not the row's.
          if ((e.target as HTMLElement).closest('a, button, input, textarea, select, label')) return
          setRowOpen((v) => !v)
        }}
      >
        <span>ZZ Test tunnel</span>
        <DevelopmentLinePress bid={{ development: withDevelopment ? { id: 'dev-zz', name: 'ZZ Test development' } : null }} />
      </div>
      <button type="button" onClick={() => setTick((n) => n + 1)}>
        draw again
      </button>
      <button type="button" onClick={() => navigate('/jobs')}>
        go elsewhere
      </button>
      <span data-testid="address">{pathname}</span>
      <DevelopmentWindowHost />
    </div>
  )
}

async function openWindow() {
  fireEvent.click(screen.getByTestId('bid-development-press'))
  await settle()
  return screen.findByTestId('development-window')
}

beforeAll(async () => {
  // The window is a chunk of its own; loaded first, it opens in the same frame as the press.
  await Promise.all(DEVELOPMENT_WINDOWS.map((w) => w.preload()))
})
beforeEach(() => {
  fetchCalls.length = 0
  served.data = data({ bids: [bid({ id: 'b1' })], jobs: [job({ id: 'j1' })] })
  served.error = null
  authState.current = { role: 'dev' }
  secrecy.on = false
  secrecy.error = null
  secrecy.calls.length = 0
  window.localStorage.clear()
  resetModalStackForTests()
})
afterEach(() => {
  vi.clearAllMocks()
})

describe('the house line and the Development window', () => {
  it('a bid with no development draws no press', () => {
    renderWithProviders(<Board withDevelopment={false} />, { route: '/bids' })
    expect(screen.queryByTestId('bid-development-press')).toBeNull()
  })

  it('the press opens the window over the board and leaves the row under it as it was', async () => {
    renderWithProviders(<Board />, { route: '/bids' })
    const press = screen.getByTestId('bid-development-press')
    expect(press.tagName).toBe('BUTTON')
    expect(press.getAttribute('title')).toBe('Open ZZ Test development: its bids and jobs, the counts and what changed last')
    const win = await openWindow()
    expect(screen.getByTestId('row').getAttribute('data-open')).toBe('0')
    expect(win.getAttribute('role')).toBe('dialog')
    expect(win.getAttribute('aria-modal')).toBe('true')
    await screen.findByTestId('development-counts')
    expect(screen.getByRole('heading', { name: /ZZ Test development/ })).toBeTruthy()
    // The office door: five plain tiles, with no card under them and no press on them.
    expect(screen.getByText('Bid, undecided')).toBeTruthy()
    expect(win.querySelectorAll('[data-testid^="development-count-"]')).toHaveLength(5)
    expect(win.querySelector('[data-testid="development-counts"] [role="button"]')).toBeNull()
    expect(screen.getAllByTestId('piece-row')).toHaveLength(1)
    expect(win.querySelector('[data-testid="history-entry-line"]')?.textContent).toContain('Checked the gauges.')
    // The one read, for the development's own pieces, through the reader's door.
    expect(fetchCalls).toEqual([{ id: 'dev-zz', include: false, door: 'office' }])
  })

  it('a working job with nobody on it says nobody yet, and names its team once it has one (finding 1060)', async () => {
    renderWithProviders(<Board />, { route: '/bids' })
    const win = await openWindow()
    const nobody = await screen.findByTestId('on-site-nobody')
    expect(nobody.textContent).toBe('nobody yet')
    expect(nobody.parentElement?.textContent).toMatch(/^On site nobody yet on /)
    expect(win.textContent).not.toContain('a crew')
    cleanup()
    served.data = { ...data({ bids: [bid({ id: 'b1' })], jobs: [job({ id: 'j1' })] }), teamMembers: [{ job_id: 'j1', user_id: 'u-est' }] }
    renderWithProviders(<Board />, { route: '/bids' })
    const withTeam = await openWindow()
    await screen.findByTestId('development-counts')
    expect(screen.queryByTestId('on-site-nobody')).toBeNull()
    expect(withTeam.textContent).toMatch(/On site Dana on /)
  })

  it('one press goes on to the Development page, by its name, and the window closes behind it', async () => {
    renderWithProviders(<Board />, { route: '/bids' })
    await openWindow()
    const door = await screen.findByTestId('development-window-page')
    expect(door.textContent).toBe('Open the Development page ›')
    expect(door.getAttribute('href')).toBe('/developments/dev-zz')
    fireEvent.click(door)
    await settle()
    expect(screen.getByTestId('address').textContent).toBe('/developments/dev-zz')
    expect(screen.queryByTestId('development-window')).toBeNull()
  })

  it('closes on its ×, on Escape and on a click on the backdrop, and not on a click inside it', async () => {
    renderWithProviders(<Board />, { route: '/bids' })
    const win = await openWindow()
    fireEvent.click(win)
    expect(screen.queryByTestId('development-window')).toBeTruthy()
    fireEvent.click(screen.getByTestId('development-window-close'))
    expect(screen.queryByTestId('development-window')).toBeNull()

    await openWindow()
    expect(modalStackDepth()).toBe(1)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('development-window')).toBeNull()
    expect(modalStackDepth()).toBe(0)

    await openWindow()
    fireEvent.click(screen.getByTestId('development-window-backdrop'))
    expect(screen.queryByTestId('development-window')).toBeNull()
    expect(screen.getByTestId('address').textContent).toBe('/bids')
    expect(screen.getByTestId('row').getAttribute('data-open')).toBe('0')
  })

  it('a bid and a job inside it open the way they do on the page', async () => {
    renderWithProviders(<Board />, { route: '/bids' })
    const win = await openWindow()
    await screen.findByTestId('development-counts')
    const row = win.querySelector('[data-testid="piece-row"]') as HTMLElement
    fireEvent.click(Array.from(row.querySelectorAll('button')).find((b) => /599/.test(b.textContent ?? ''))!)
    expect(openBidPreview).toHaveBeenCalledWith('b1')
    fireEvent.click(Array.from(row.querySelectorAll('button')).find((b) => /956/.test(b.textContent ?? ''))!)
    expect(openJobDetail).toHaveBeenCalledWith({ jobId: 'j1' })
    // The window stays under what it opened, and Escape is not its own while a window stands on top of it.
    expect(screen.queryByTestId('development-window')).toBeTruthy()
    const bidWindow = document.createElement('div')
    bidWindow.setAttribute('role', 'dialog')
    document.body.appendChild(bidWindow)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('development-window')).toBeTruthy()
    bidWindow.remove()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('development-window')).toBeNull()
  })

  it('an estimator reads through the overview door: three tiles, no dollar, and a job number that says where the job opens', async () => {
    authState.current = { role: 'estimator' }
    served.data = data({ bids: [bid({ id: 'b1', bid_value: null })], jobs: [job({ id: 'j1', revenue: null, payments_made: null })] })
    renderWithProviders(<Board />, { route: '/bids' })
    const win = await openWindow()
    await screen.findByTestId('development-counts')
    expect(fetchCalls.map((c) => c.door)).toEqual(['overview'])
    expect(win.querySelectorAll('[data-testid^="development-count-"]')).toHaveLength(3)
    expect(win.textContent).not.toMatch(/\$/)
    const row = win.querySelector('[data-testid="piece-row"]') as HTMLElement
    fireEvent.click(Array.from(row.querySelectorAll('button')).find((b) => /956/.test(b.textContent ?? ''))!)
    expect(openJobDetail).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.getByText(/opens for the office and Dispatch\./)).toBeTruthy())
  })

  it('waits for the role before its read, as the page does', async () => {
    authState.current = { role: null, loading: true }
    renderWithProviders(<Board />, { route: '/bids' })
    await openWindow()
    expect(fetchCalls).toEqual([])
    expect(screen.getByText('Reading the site…')).toBeTruthy()
  })

  it('a development the reader may not read says so in its own words, with no press to the page', async () => {
    served.error = new Error('This development is not here. It may have been deleted, or it belongs to another company.')
    renderWithProviders(<Board />, { route: '/bids' })
    await openWindow()
    const closed = await screen.findByTestId('development-window-closed')
    expect(closed.textContent).toBe('ZZ Test development does not open for you. It may have been deleted, or your role may not read it. Ask the office to check.')
    expect(screen.queryByTestId('development-window-page')).toBeNull()
    expect(screen.getByTestId('development-window-close')).toBeTruthy()
  })

  it('a read that fails names its reason, and the press to the page stays', async () => {
    served.error = { code: '57014', message: 'canceling statement due to statement timeout' }
    renderWithProviders(<Board />, { route: '/bids' })
    const win = await openWindow()
    await waitFor(() => expect(win.textContent).toContain('The development could not be read: canceling statement due to statement timeout'))
    expect(screen.queryByTestId('development-window-closed')).toBeNull()
    expect(screen.getByTestId('development-window-page')).toBeTruthy()
  })

  it('a lost signal offers Retry, and the read that then lands draws the look', async () => {
    served.error = new TypeError('Failed to fetch')
    renderWithProviders(<Board />, { route: '/bids' })
    await openWindow()
    const retry = await screen.findByRole('button', { name: /retry/i })
    served.error = null
    fireEvent.click(retry)
    await screen.findByTestId('development-counts')
    expect(fetchCalls).toHaveLength(2)
  })

  it('a development with nothing in it says so and names the press', async () => {
    served.data = data({ bids: [], jobs: [] })
    renderWithProviders(<Board />, { route: '/bids' })
    const win = await openWindow()
    await waitFor(() => expect(win.textContent).toContain('Nothing in ZZ Test development yet.'))
    expect(win.querySelector('[data-empty-state]')?.textContent).toBe('Nothing in ZZ Test development yet. Open the Development page shows how a bid or a job is put in it.')
    expect(screen.queryByTestId('development-counts')).toBeNull()
  })

  it('says nothing of secrecy while the site is off, and asks once', async () => {
    renderWithProviders(<Board />, { route: '/bids' })
    await openWindow()
    await screen.findByTestId('development-counts')
    expect(secrecy.calls).toEqual(['dev-zz'])
    expect(screen.queryByTestId('development-window-secrecy-chip')).toBeNull()
  })

  it('draws the chip Secrecy is on in its head while the site is on, as the page does, and it is no press', async () => {
    secrecy.on = true
    renderWithProviders(<Board />, { route: '/bids' })
    const win = await openWindow()
    const chip = await screen.findByTestId('development-window-secrecy-chip')
    expect(chip.textContent).toBe('🔒 Secrecy is on')
    expect(chip.getAttribute('title')).toBe('Secrecy is on for this site. The paper and who has signed are on the Development page.')
    // In the head, read out with the development's name. Neither a button nor a link.
    expect(screen.getByRole('heading', { name: /ZZ Test development.*Secrecy is on/ })).toBeTruthy()
    expect(chip.closest('button, a')).toBeNull()
    expect(win.querySelector('header')?.contains(chip)).toBe(true)
  })

  it('an estimator reads the chip too, and a role the block is not drawn for is never asked', async () => {
    secrecy.on = true
    authState.current = { role: 'estimator' }
    const first = renderWithProviders(<Board />, { route: '/bids' })
    await openWindow()
    expect(await screen.findByTestId('development-window-secrecy-chip')).toBeTruthy()
    first.unmount()
    secrecy.calls.length = 0
    authState.current = { role: 'superintendent' }
    renderWithProviders(<Board />, { route: '/bids' })
    await openWindow()
    await screen.findByTestId('development-counts')
    expect(secrecy.calls).toEqual([])
    expect(screen.queryByTestId('development-window-secrecy-chip')).toBeNull()
  })

  it('a secrecy read that fails draws no chip and leaves the look as it is', async () => {
    secrecy.error = { code: '57014', message: 'canceling statement due to statement timeout' }
    renderWithProviders(<Board />, { route: '/bids' })
    const win = await openWindow()
    await screen.findByTestId('development-counts')
    expect(secrecy.calls).toEqual(['dev-zz'])
    expect(screen.queryByTestId('development-window-secrecy-chip')).toBeNull()
    expect(win.textContent).not.toContain('statement timeout')
  })

  it('a development that does not open draws no chip', async () => {
    secrecy.on = true
    served.error = new Error('This development is not here. It may have been deleted, or it belongs to another company.')
    renderWithProviders(<Board />, { route: '/bids' })
    await openWindow()
    await screen.findByTestId('development-window-closed')
    await settle()
    expect(secrecy.calls).toEqual(['dev-zz'])
    expect(screen.queryByTestId('development-window-secrecy-chip')).toBeNull()
  })

  it('reads once however often the page behind it draws again, and closes when the address moves on', async () => {
    renderWithProviders(<Board />, { route: '/bids' })
    await openWindow()
    await screen.findByTestId('development-counts')
    for (let i = 0; i < 5; i += 1) {
      fireEvent.click(screen.getByText('draw again'))
      await settle()
    }
    // The same development asked for again keeps the window and its read.
    fireEvent.click(screen.getByTestId('bid-development-press'))
    await settle()
    expect(fetchCalls).toHaveLength(1)
    fireEvent.click(screen.getByText('go elsewhere'))
    await settle()
    expect(screen.queryByTestId('development-window')).toBeNull()
  })
})
