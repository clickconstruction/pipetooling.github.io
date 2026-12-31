// @vitest-environment jsdom
/**
 * Render smoke for the Bids page — the safety net for the Bids.tsx second pass
 * (docs/BIDS_TABS_ARCHITECTURE.md, docs/PAGE_DECOMPOSITION_PLAYBOOK.md).
 *
 * It walks the `?tab=` keys per role: each case deep-links to a tab, waits for the page to
 * settle past its role load, and reads where the URL and the strips ended up. What a role may
 * open is `lib/bids/bidsTabAccess` (its own matrix test pins the rule); this pins that the
 * page's router, strips and lens bars follow it without crashing on mount. Not a behavior
 * test of any tab.
 *
 * The supabase stub is table-aware, like the Materials page smoke: the page reads its role
 * from a `users.single()` SELECT on mount and every gate keys off it.
 */
import type { ReactElement, ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { ToastProvider } from '../contexts/ToastContext'
import { ConfirmDialogProvider } from '../contexts/ConfirmDialogContext'
import { ThemeProvider } from '../contexts/ThemeContext'

const smoke = vi.hoisted(() => ({
  role: 'dev' as string,
  review: null as null | ((action: string) => unknown),
  bids: [] as Array<Record<string, unknown>>,
  bidsReads: 0,
  /** The trades the account has; one, unless a test gives it more. */
  trades: [{ id: 'st-1', name: 'Plumbing', sequence_order: 1 }] as Array<Record<string, unknown>>,
  /** v2.4204: the bid's count rows (the Counts smoke). */
  countRows: [] as Array<Record<string, unknown>>,
  /** Every insert / update / upsert / delete the page sends, in order (#51 PR 2). */
  writes: [] as Array<{ table: string; op: string; payload: unknown; filters: Array<[string, unknown]> }>,
  /** Answer `bids` updates with no rows — what RLS does to a write it refuses. */
  refuseBidUpdates: false,
  /** Answer every read of `bids` with this error (finding 607); null answers the rows. */
  failBidsRead: null as null | Record<string, unknown>,
  /** The robot's open questions, how often they were read, and the error their read answers (punch list #517). */
  questions: [] as Array<Record<string, unknown>>,
  questionReads: 0,
  failQuestionsRead: null as null | Record<string, unknown>,
}))

vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../test/renderSmokeMocks')
  const generic = makeSupabaseStub()

  type WriteRecord = { op: string | null; payload: unknown; filters: Array<[string, unknown]>; logged: boolean }

  /**
   * Chainable builder that resolves `rows` (list) / `rows[0] ?? null` (single). A write
   * (insert / update / upsert / delete) is recorded in `smoke.writes` once, when it is awaited.
   */
  function makeTableBuilder(table: string, rows: () => Array<Record<string, unknown>>): Record<string, unknown> {
    const rec: WriteRecord = { op: null, payload: undefined, filters: [], logged: false }
    const build = (single: boolean): Record<string, unknown> => {
      const result = () => {
        if (rec.op && !rec.logged) {
          rec.logged = true
          smoke.writes.push({ table, op: rec.op, payload: rec.payload, filters: rec.filters })
        }
        const refused = rec.op === 'update' && table === 'bids' && smoke.refuseBidUpdates
        const list = refused ? [] : rows()
        if (table === 'bids' && !rec.op && smoke.failBidsRead) return Promise.resolve({ data: null, error: smoke.failBidsRead, count: null })
        if (table === 'twin_questions' && smoke.failQuestionsRead) return Promise.resolve({ data: null, error: smoke.failQuestionsRead, count: null })
        return Promise.resolve({ data: single ? (list[0] ?? null) : list, error: null, count: list.length })
      }
      const b: Record<string, unknown> = {}
      for (const m of [
        'select', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike',
        'is', 'in', 'or', 'not', 'contains', 'filter',
        'order', 'range', 'limit', 'abortSignal',
      ]) {
        b[m] = () => b
      }
      for (const op of ['insert', 'update', 'upsert', 'delete']) {
        b[op] = (payload?: unknown) => {
          rec.op = op
          rec.payload = payload
          return b
        }
      }
      b.eq = (col: string, val: unknown) => {
        rec.filters.push([col, val])
        return b
      }
      b.single = () => build(true)
      b.maybeSingle = () => build(true)
      b.then = (f?: (v: unknown) => unknown, r?: (e: unknown) => unknown) => result().then(f, r)
      b.catch = (r?: (e: unknown) => unknown) => result().catch(r)
      b.finally = (fin?: () => void) => result().finally(fin)
      return b
    }
    return build(false)
  }

  const TABLE_ROWS: Record<string, () => Array<Record<string, unknown>>> = {
    users: () => [{
      // An id and a name, so lists keyed by user id draw without React's missing-key warning.
      id: 'smoke-user',
      name: 'Smoke User',
      role: smoke.role,
      estimator_service_type_ids: null,
      primary_service_type_ids: null,
      superintendent_service_type_ids: null,
    }],
    service_types: () => smoke.trades,
    bids: () => {
      smoke.bidsReads += 1
      return smoke.bids
    },
    bids_count_rows: () => smoke.countRows,
    twin_questions: () => {
      smoke.questionReads += 1
      return smoke.questions
    },
  }

  return {
    supabase: {
      ...generic,
      // Astra answers null, as she does for an account she shows nothing to.
      rpc: (name: string, args?: { p_action?: string }) =>
        name === 'astra_bid' && smoke.review ? Promise.resolve({ data: smoke.review(args?.p_action ?? 'status'), error: null }) :
        (name === 'astra_fleet' ? Promise.resolve({ data: null, error: null }) : (generic.rpc as (n: string) => unknown)(name)),
      from: (table: string) => {
        const rows = TABLE_ROWS[table]
        return rows ? makeTableBuilder(table, rows) : (generic.from as () => unknown)()
      },
    },
  }
})

// v2.6167: the smoke renders a desk. The wide header (≥1151 px) is where the page draws its own New Bid; below
// it the app header's Bid press, which Layout draws and this smoke never mounts, is the one New Bid.
const screenWidth = vi.hoisted(() => ({ phone: false }))
vi.mock('../hooks/useMatchMedia', () => ({
  useMatchMedia: (query: string) => (screenWidth.phone ? query.startsWith('(max-width') : query === '(min-width: 1151px)'),
}))
// The job each bid became (punch list #306, PR 6): the board's own read, stood in so a test can give a bid a job.
const jobDoors = vi.hoisted(() => ({ map: new Map<string, { jobId: string; hcpNumber: string; driveLink: string | null; photoCount: number }>() }))
vi.mock('../hooks/useBidJobDoorsByBid', () => ({ useBidJobDoorsByBid: () => jobDoors.map }))
vi.mock('../components/photos/JobPhotosWindow', () => ({
  JobPhotosWindow: ({ job, onClose }: { job: { id: string; hcp_number?: string | null }; onClose: () => void }) => (
    <div data-job-photos-window={job.id} data-job-number={job.hcp_number ?? ''}>
      <button type="button" onClick={onClose}>
        Close the job photos
      </button>
    </div>
  ),
}))

vi.mock('../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../test/renderSmokeMocks')
  return useAuthModuleMock()
})

import Bids from './Bids'
import { aiListPlaceKey, aiModeKey } from '../lib/bids/aiModePlace'
import { installDomShims, settle, SMOKE_AUTH_USER_ID } from '../test/renderSmokeMocks'
import { BIDS_TABS, bidsTabOpenFor, isFollowupLens, resolveBidsTabRoute, type BidsTabKey } from '../lib/bids/bidsTabAccess'
import { followupLensCaption, followupLenses } from '../lib/bids/bidsLenses'
import { resetRoleGateAnnouncements } from '../hooks/useRoleGate'
import { BID_DATE_SENT_ATTESTATION_NULLS } from '../lib/bids/bidDateSentAttestation'

function LocationProbe() {
  const location = useLocation()
  return <div data-testid="location">{location.pathname + location.search}</div>
}

/** jsdom has no `CSS.escape`; the tab strips use it to find the open tab's button. */
function installCssEscapeShim() {
  const g = globalThis as { CSS?: { escape?: (value: string) => string } }
  if (!g.CSS) g.CSS = {}
  if (!g.CSS.escape) g.CSS.escape = (value: string) => value.replace(/[^a-zA-Z0-9_-]/g, (ch) => `\\${ch}`)
}

function renderBidsAt(url: string, role: string, bids: Array<Record<string, unknown>> = [], countRows: Array<Record<string, unknown>> = []) {
  smoke.role = role
  smoke.bids = bids
  smoke.countRows = countRows
  smoke.bidsReads = 0
  smoke.writes = []
  smoke.refuseBidUpdates = false
  installDomShims()
  installCssEscapeShim()
  return render((<><Bids /><LocationProbe /></>) as ReactElement, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ThemeProvider>
        <ToastProvider>
          <ConfirmDialogProvider>
            <MemoryRouter initialEntries={[url]} future={{ v7_startTransition: false, v7_relativeSplatPath: true }}>
              {children}
            </MemoryRouter>
          </ConfirmDialogProvider>
        </ToastProvider>
      </ThemeProvider>
    ),
  })
}

const boardViewKey = 'bid-team-view:' + SMOKE_AUTH_USER_ID

afterEach(() => {
  localStorage.removeItem(boardViewKey)
  localStorage.removeItem(aiModeKey(SMOKE_AUTH_USER_ID))
  sessionStorage.removeItem(aiListPlaceKey(SMOKE_AUTH_USER_ID))
  cleanup()
  resetRoleGateAnnouncements()
})

const BIDS_ROLES = ['dev', 'master_technician', 'assistant', 'controller', 'estimator', 'primary', 'superintendent'] as const

/** The strips' buttons by tab key. The Robots group tab needs robot bids or audits, so it is absent on this empty account. */
const STRIP_TABS: BidsTabKey[] = ['bid-board', 'builder-review', 'working', 'bid-costs', 'estimators', 'robot', 'counts', 'takeoffs', 'labor', 'pricing', 'cover-letter', 'submittals', 'rfi', 'change-order', 'lien-release']

const stripButton = (key: string) => document.querySelector(`[data-tabkey="${key}"]`)
const currentUrl = () => screen.getByTestId('location').textContent
/** The `?tab=` the URL came to rest on — a tab may add params of its own (the Day book's dates). */
const currentTab = () => new URLSearchParams((currentUrl() ?? '').split('?')[1] ?? '').get('tab')

/**
 * The page at rest: its first load of bids has landed and React has nothing pending. A click
 * belongs after this — the load re-applies the URL's tab when it lands, so a tab clicked while
 * it is in flight can be snapped back (the flake this file had on main, 2026-09-28).
 */
async function pageAtRest() {
  await waitFor(() => expect(smoke.bidsReads).toBeGreaterThan(0))
  await settle()
}

/** Deep-links to a tab and waits until the page is past its role load and the URL has come to rest. */
async function landOn(tab: string, role: string): Promise<string> {
  const route = resolveBidsTabRoute(tab, role)
  const expected = route.bounce ? 'bid-board' : route.tab
  renderBidsAt(`/bids?tab=${tab}`, role)
  await waitFor(() => expect(stripButton('bid-board')).toBeTruthy())
  await waitFor(() => expect(currentTab()).toBe(expected))
  await settle()
  return expected as string
}

describe('Bids page render smoke — the default landing', () => {
  it('a dev with no ?tab= lands on the Bid Board, every strip tab drawn', async () => {
    renderBidsAt('/bids', 'dev')
    expect(await screen.findByRole('button', { name: 'Bid Board' })).toBeTruthy()
    await waitFor(() => expect(currentUrl()).toBe('/bids?tab=bid-board'))
    for (const key of STRIP_TABS) expect(stripButton(key)).toBeTruthy()
    expect(stripButton('robot')?.textContent).toBe('Robot Review')
    expect(stripButton('robot')?.nextElementSibling).toBe(stripButton('counts'))
    // The header's New Bid; on this empty account the board's empty state offers the same press (punch list #184, sweep C).
    expect(screen.getAllByRole('button', { name: 'New Bid' }).length).toBeGreaterThan(0)
  })

  it('a role with no Bids access is told so', async () => {
    renderBidsAt('/bids', 'helpers')
    expect(await screen.findByText('You do not have access to Bids.')).toBeTruthy()
    expect(stripButton('bid-board')).toBeNull()
  })

  it('with no signal, a person whose role was not read is told there is no signal, never that they have no access (punch list #306)', async () => {
    const onLine = Object.getOwnPropertyDescriptor(window.navigator, 'onLine')
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => false })
    try {
      // The role read answers no role, as it does when the read fails on a site with the network cut.
      renderBidsAt('/bids', null as unknown as string)
      expect(await screen.findByText('There is no signal, so Bids cannot open. It opens by itself when the signal is back.')).toBeTruthy()
      expect(screen.queryByText('You do not have access to Bids.')).toBeNull()
      expect(stripButton('bid-board')).toBeNull()
      // The signal comes back and the role reads: the page opens by itself, as the sentence said.
      smoke.role = 'dev'
      Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => true })
      act(() => {
        window.dispatchEvent(new Event('online'))
      })
      expect(await screen.findByRole('button', { name: 'Bid Board' })).toBeTruthy()
      expect(screen.queryByText('There is no signal, so Bids cannot open. It opens by itself when the signal is back.')).toBeNull()
    } finally {
      if (onLine) Object.defineProperty(window.navigator, 'onLine', onLine)
      else Reflect.deleteProperty(window.navigator, 'onLine')
    }
  })
})

describe('Bids page render smoke — every ?tab= key, every role', () => {
  it.each(BIDS_ROLES)('%s: each tab mounts or bounces as the rule says, and the strips draw what the role may open', async (role) => {
    for (const tab of [...BIDS_TABS, 'cost-estimate']) {
      const landed = await landOn(tab, role)
      for (const key of STRIP_TABS) {
        expect(!!stripButton(key), `${role} at ?tab=${tab}: the ${key} strip button`).toBe(bidsTabOpenFor(key, role))
      }
      const followupPills = followupLenses({ role, jobAccountsMissing: 0 })
      if (isFollowupLens(landed)) {
        for (const lens of followupPills) expect(screen.getAllByRole('button', { name: new RegExp(`^${lens.label}`) }).length, `${role} at ?tab=${tab}: the ${lens.label} pill`).toBeGreaterThan(0)
        expect(screen.getByText(followupLensCaption(landed))).toBeTruthy()
      } else {
        expect(screen.queryByText(followupLensCaption('call-queue'))).toBeNull()
      }
      cleanup()
    }
  }, 120_000)
})

describe('Bids page render smoke — a refused link', () => {
  it('a superintendent on Pricing is told so and lands on the board', async () => {
    await landOn('pricing', 'superintendent')
    expect(await screen.findByText(/This page is for the office/)).toBeTruthy()
  })

  it('a primary on Counts is told so and lands on the board', async () => {
    await landOn('counts', 'primary')
    expect(await screen.findByText(/This page is for the office/)).toBeTruthy()
  })

  it('an estimator on the Day book lands on the board without a word', async () => {
    await landOn('day-book', 'estimator')
    expect(screen.queryByText(/This page is for the office/)).toBeNull()
  })

  it('an old Cost Estimate link lands on Labor', async () => {
    expect(await landOn('cost-estimate', 'estimator')).toBe('labor')
  })

  it('an old Shadows link lands on the Robot Board', async () => {
    expect(await landOn('robot-shadows', 'estimator')).toBe('robot-board')
  })
})

/** One unsent bid on the account, enough of a row for the board and the workflow tabs to draw. */
const BID = {
  id: 'bid-1',
  bid_number: '482',
  project_name: 'Penmoor Building 2',
  address: '4114 Pen Moor Rd',
  service_type_id: 'st-1',
  outcome: null,
  bid_date_sent: null,
  bid_due_date: '2026-10-01',
  bid_value: null,
  customer_id: null,
  gc_builder_id: null,
  customers: null,
  bids_gc_builders: null,
  estimator_id: null,
  account_manager_id: null,
  created_by: 'someone-else',
  estimator: null,
  account_manager: null,
  adopted_into_bid_id: null,
  working_board_archived_at: null,
  materials_model: 'rough',
}

const currentParam = (name: string) => new URLSearchParams((currentUrl() ?? '').split('?')[1] ?? '').get(name)

describe('Bids page render smoke — a link to a bid', () => {
  it('?tab=bid-board&bidId= rings the row and drops the bidId', async () => {
    renderBidsAt('/bids?tab=bid-board&bidId=bid-1', 'estimator', [BID])
    await waitFor(() => expect(document.getElementById('bid-board-row-bid-1')).toBeTruthy())
    await waitFor(() => expect(currentParam('bidId')).toBeNull())
    expect(currentTab()).toBe('bid-board')
    expect(screen.getByRole('button', { name: 'Classic' }).getAttribute('aria-pressed')).toBe('true')
    expect(localStorage.getItem(boardViewKey)).toBeNull()
    expect(document.getElementById('bid-board-row-bid-1')!.getAttribute('data-deeplink-gen')).toBe('1')
  })

  it('a bid that is not on the account keeps its link while the page looks for it', async () => {
    localStorage.setItem(boardViewKey, 'classic')
    renderBidsAt('/bids?tab=bid-board&bidId=bid-404', 'estimator', [BID])
    await waitFor(() => expect(document.getElementById('bid-board-row-bid-1')).toBeTruthy())
    await settle()
    expect(currentParam('bidId')).toBe('bid-404')
    expect(document.getElementById('bid-board-row-bid-1')!.getAttribute('data-deeplink-gen')).toBeNull()
  })

  it('?tab=submission-followup&bidId= lands on By status and drops the bidId', async () => {
    renderBidsAt('/bids?tab=submission-followup&bidId=bid-1', 'estimator', [BID])
    await waitFor(() => expect(currentParam('bidId')).toBeNull())
    expect(currentTab()).toBe('submission-followup')
    expect(screen.getByText(followupLensCaption('submission-followup'))).toBeTruthy()
  })

  it('?tab=builder-review&bidId= on a bid with no customer says so and drops the bidId', async () => {
    renderBidsAt('/bids?tab=builder-review&bidId=bid-1', 'estimator', [BID])
    expect(await screen.findByText('This bid is not linked to a customer. Builder Review lists customers.')).toBeTruthy()
    await waitFor(() => expect(currentParam('bidId')).toBeNull())
    expect(currentTab()).toBe('builder-review')
  })

  it.each(['robot', 'counts', 'takeoffs', 'labor', 'pricing', 'cover-letter', 'submittals', 'rfi', 'change-order', 'lien-release'])('?tab=%s&bidId= opens the tab on that bid and keeps the link', async (tab) => {
    renderBidsAt(`/bids?tab=${tab}&bidId=bid-1`, 'estimator', [BID])
    await waitFor(() => expect(stripButton('bid-board')).toBeTruthy())
    await waitFor(() => expect(screen.getAllByText(/Penmoor Building 2/).length).toBeGreaterThan(0))
    await settle()
    expect(currentTab()).toBe(tab)
    expect(currentParam('bidId')).toBe('bid-1')
  })

  it('opens the selected reference on the same bid without changing a count or a price', async () => {
    const result = {kind:'draft', lines:[{name:'Lavatory',count:2,page:1,source:'P1 Room 101',rate:50,amount:100}]}
    smoke.review = action => {
      if(action==='review_visit') return {current:{revision:'one',decisions:[],draft:result},history:[],oldAnswers:[]}
      if(action==='review_decide') return {saved:'one',at:'2026-12-22T00:00:00Z'}
      return {state:'review',event:'one',visibility:'beside',reviewKey:'token',result}
    }
    try {
      renderBidsAt('/bids?tab=robot&bidId=review-fixture','estimator',[{
        ...BID,id:'review-fixture',estimator_id:SMOKE_AUTH_USER_ID,robot_way:'beside',plans_link:'sample.pdf',
      }])
      await screen.findByText('Your first saved review')
      await settle()
      fireEvent.click(screen.getByText('Select for Takeoffs'))
      fireEvent.click(await screen.findByText('View in Takeoffs'))
      const box=await screen.findByLabelText('Selected worksheet references')
      await within(box).findByText(/PDF 1 · P1 Room 101/)
      expect(currentTab()).toBe('takeoffs')
      expect(currentParam('bidId')).toBe('review-fixture')
      expect(smoke.writes.filter(x=>['bids_count_rows','bid_pricing_assignments'].includes(x.table))).toEqual([])
      fireEvent.click(within(box).getByText('Close comparison'))
      expect(screen.queryByLabelText('Selected worksheet references')).toBeNull()
      await settle()
    } finally {
      smoke.review=null
    }
  })

  it('a superintendent’s link to Pricing on a bid bounces to the board', async () => {
    renderBidsAt('/bids?tab=pricing&bidId=bid-1', 'superintendent', [BID])
    await waitFor(() => expect(currentTab()).toBe('bid-board'))
    expect(await screen.findByText(/This page is for the office/)).toBeTruthy()
  })

  it('?openBidEdit=1&bidId= opens the bid’s window and drops the flag', async () => {
    renderBidsAt('/bids?tab=bid-board&bidId=bid-1&openBidEdit=1', 'estimator', [BID])
    await waitFor(() => expect(currentParam('openBidEdit')).toBeNull())
    await waitFor(() => expect(currentParam('bidId')).toBeNull())
    await waitFor(() => expect(screen.getAllByRole('dialog').length).toBeGreaterThan(0))
  })

  it('a bid with no link draws a grey icon in each slot; one opens the Files window on its row with the box for the link, and Open Edit bid lands on the field (punch list #306)', async () => {
    localStorage.setItem(boardViewKey, 'classic')
    renderBidsAt('/bids?tab=bid-board', 'estimator', [{ ...BID, drive_link: 'https://drive.google.com/drive/folders/1Project' }])
    await waitFor(() => expect(document.getElementById('bid-board-row-bid-1')).toBeTruthy())
    const row = document.getElementById('bid-board-row-bid-1')!
    await waitFor(() => expect(row.querySelector('[data-testid="bid-board-photos-press"]')).toBeTruthy())
    // The folder is linked, so its slot is the blue link; the other three are grey and named for what is missing.
    const grey = [...row.querySelectorAll<HTMLElement>('[data-testid="bid-board-missing-link"]')]
    expect(grey.map((g) => g.getAttribute('data-link-kind'))).toEqual(['plans', 'count', 'submission'])
    expect(grey.map((g) => g.title)).toEqual(['No plans yet', 'No CountTooling project yet', 'No bid submission yet'])
    expect(row.querySelector('a[title="Project folder"]')).toBeTruthy()

    fireEvent.click(grey[1]!)
    await waitFor(() => expect(document.querySelector('[data-bid-files-window="bid-1"]')).toBeTruthy())
    expect(document.querySelector('[data-bid-file-row="count"]')!.getAttribute('data-pressed')).toBe('yes')
    expect(document.querySelector('[data-bid-file-row="folder"]')!.getAttribute('data-there')).toBe('yes')
    expect(document.querySelector('[data-bid-photos-window]')).toBeNull()

    // The box for the missing link is open, and the row the bid has offers Change.
    expect(document.querySelector('[data-bid-file-edit="count"]')).toBeTruthy()
    expect(document.querySelector('[data-bid-file-set="folder"]')!.textContent).toBe('Change')

    fireEvent.click(within(document.querySelector<HTMLElement>('[data-bid-file-edit="count"]')!).getByRole('button', { name: 'Open Edit bid' }))
    await waitFor(() => expect(document.querySelector('[data-bid-files-window]')).toBeNull())
    await waitFor(() => expect(document.getElementById('bid-form-count-tooling-link')).toBeTruthy())
  })

  it('a bid with no job wears B on its own pair and keeps the job’s two slots empty; a bid with a job draws the J camera and the J folder, for an estimator (punch list #306, PR 6)', async () => {
    jobDoors.map = new Map()
    localStorage.setItem(boardViewKey, 'classic')
    const first = renderBidsAt('/bids?tab=bid-board', 'estimator', [{ ...BID, drive_link: 'https://drive.google.com/drive/folders/1Project' }])
    await waitFor(() => expect(document.getElementById('bid-board-row-bid-1')?.querySelector('[data-testid="bid-board-photos-press"]')).toBeTruthy())
    let row = document.getElementById('bid-board-row-bid-1')!
    // The bid's camera and folder each wear a B, and nothing else does.
    expect([...row.querySelectorAll('[data-pair-letter]')].map((l) => l.textContent)).toEqual(['B', 'B'])
    // The job's two slots are there, after the bid's folder, and empty: every icon keeps its place down the column.
    const empty = [...row.querySelectorAll<HTMLElement>('[data-job-pair-slot]')]
    expect(empty.map((e) => e.getAttribute('data-job-pair-slot'))).toEqual(['camera', 'folder'])
    expect(empty.map((e) => e.childElementCount)).toEqual([0, 0])
    expect(row.querySelector('[data-testid="bid-board-job-photos-press"]')).toBeNull()
    first.unmount()

    jobDoors.map = new Map([['bid-1', { jobId: 'job-9102', hcpNumber: '9102', driveLink: 'https://drive.google.com/drive/folders/1Job', photoCount: 3 }]])
    renderBidsAt('/bids?tab=bid-board', 'estimator', [{ ...BID, drive_link: 'https://drive.google.com/drive/folders/1Project' }])
    await waitFor(() => expect(document.getElementById('bid-board-row-bid-1')?.querySelector('[data-testid="bid-board-job-photos-press"]')).toBeTruthy())
    row = document.getElementById('bid-board-row-bid-1')!
    expect([...row.querySelectorAll('[data-pair-letter]')].map((l) => l.textContent)).toEqual(['B', 'B', 'J', 'J'])
    const camera = row.querySelector<HTMLElement>('[data-testid="bid-board-job-photos-press"]')!
    expect(camera.title).toBe('Job photos: 3 photos on job J9102')
    expect(camera.getAttribute('data-photos-state')).toBe('blue')
    expect(camera.textContent).toContain('3')
    const folder = row.querySelector<HTMLAnchorElement>('[data-testid="bid-board-job-folder-link"]')!
    expect(folder.title).toBe('Job folder: job J9102')
    expect(folder.getAttribute('href')).toBe('https://drive.google.com/drive/folders/1Job')
    // The J camera opens the job's photos in the app, whatever the person's Drive access.
    fireEvent.click(camera)
    await waitFor(() => expect(document.querySelector('[data-job-photos-window="job-9102"]')).toBeTruthy())
    expect(document.querySelector('[data-bid-files-window]')).toBeNull()
    jobDoors.map = new Map()
  })
})

describe('Bids page render smoke — the Links row on a phone card (finding 506)', () => {
  it('a phone card’s row of seven slots is never wider than the card: 308 px of presses ran 15 px past a 320 px phone', async () => {
    localStorage.setItem(boardViewKey, 'classic')
    // jsdom lays nothing out, so this pins the styles that make the row fit; `e2e/viewport-smoke.spec.ts` measures the page at 320 px.
    const realMatchMedia = window.matchMedia
    window.matchMedia = ((query: string) => ({ matches: /max-width/.test(query), media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false })) as typeof window.matchMedia
    try {
      jobDoors.map = new Map([['bid-1', { jobId: 'job-9102', hcpNumber: '9102', driveLink: 'https://drive.google.com/drive/folders/1Job', photoCount: 3 }]])
      renderBidsAt('/bids?tab=bid-board', 'estimator', [{ ...BID, drive_link: 'https://drive.google.com/drive/folders/1Project' }])
      await waitFor(() => expect(document.querySelector('[data-testid="bid-board-job-photos-press"]')).toBeTruthy())
      const row = document.querySelector<HTMLElement>('[data-bid-board-link-slots]')!
      // The bid's five slots and the job's two, each a full touch target where the card has the room.
      expect(row.children.length).toBe(7)
      expect(row.style.width).toBe('308px')
      expect(row.style.maxWidth).toBe('100%')
      expect(row.style.display).toBe('grid')
      expect(row.style.gridTemplateColumns).toBe('repeat(7, minmax(0, 44px))')
      // No slot holds a width of its own, and the box round the row takes the card's width.
      expect([...row.children].map((c) => (c as HTMLElement).style.width)).toEqual(['', '', '', '', '', '', ''])
      expect(row.parentElement!.style.display).toBe('flex')
    } finally {
      window.matchMedia = realMatchMedia
      jobDoors.map = new Map()
    }
  })
})

describe('Bids page render smoke — Counts with an alternate (v2.4204)', () => {
  const countRow = (id: string, fixture: string, count: number, group_tag: string | null) => ({
    id, bid_id: 'bid-1', bid_version_id: null, fixture, count, group_tag, page: null, unit: null, sequence_order: 1, created_at: '2026-09-30T00:00:00Z', fixture_type_id: null,
  })
  const ROWS = [countRow('c1', 'Toilets', 3, 'Restroom A'), countRow('c2', 'Toilets', 1, 'Break room'), countRow('c3', 'Gas drops', 5, null)]

  it('the totals line counts the alternate and the ALT mark draws; By group shows the alternate heading with its own add, which fills quick add’s Group box', async () => {
    renderBidsAt('/bids?tab=counts&bidId=bid-1', 'estimator', [{ ...BID, alternate_group_tags: ['Break room'] }], ROWS)
    await waitFor(() => expect(stripButton('bid-board')).toBeTruthy())
    // v2.9860: the Alternates tile became a fact on the totals line beside the view switch.
    await waitFor(() => expect(screen.getByTestId('count-sheet-facts').textContent).toContain('1 alternate'))
    await waitFor(() => expect(screen.getAllByText('ALT').length).toBeGreaterThan(0))
    fireEvent.click(screen.getByRole('button', { name: 'By group' }))
    expect(await screen.findByText(/Alternate: Break room/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Add a row to Break room' }))
    const group = (await screen.findByLabelText('Group')) as HTMLInputElement
    expect(group.value).toBe('Break room')
    expect(document.querySelector('#count-sheet-qa-groups option[value="Restroom A"]')).toBeTruthy()
    await settle()
  })
})

describe('Bids page render smoke — the Counts import is one run and one insert (v2.4720)', () => {
  it('pressing Import twice during a run writes one batch insert, and the button reads Importing…', async () => {
    renderBidsAt('/bids?tab=counts&bidId=bid-1', 'estimator', [BID], [])
    await waitFor(() => expect(stripButton('bid-board')).toBeTruthy())
    // jsdom has no clipboard, so the door falls through to the paste box.
    fireEvent.click(await screen.findByRole('button', { name: 'Import from /Tooling' }))
    const box = (await screen.findByPlaceholderText(/Fixture or Tie-in/)) as HTMLTextAreaElement
    fireEvent.change(box, { target: { value: 'WC\t4\t2\nLAV\t3\t2' } })
    const importBtn = screen.getByRole('button', { name: 'Import' })
    fireEvent.click(importBtn)
    fireEvent.click(importBtn)
    await waitFor(() => expect(smoke.writes.filter((w) => w.table === 'bids_count_rows' && w.op === 'insert')).toHaveLength(1))
    const insert = smoke.writes.find((w) => w.table === 'bids_count_rows' && w.op === 'insert')!
    expect(Array.isArray(insert.payload)).toBe(true)
    expect((insert.payload as Array<Record<string, unknown>>).map((r) => [r.fixture, r.count, r.sequence_order])).toEqual([['WC', 4, 1], ['LAV', 3, 2]])
    await settle()
    expect(smoke.writes.filter((w) => w.table === 'bids_count_rows' && w.op === 'insert')).toHaveLength(1)
    expect(screen.queryByText('Importing…')).toBeNull()
  })
})

describe('Bids page render smoke — an old link to the Day book', () => {
  const dayBookParams = () => [...new URLSearchParams((currentUrl() ?? '').split('?')[1] ?? '').keys()].filter((k) => k.startsWith('dayb_'))

  it.each(['dev', 'controller'])('a %s lands on People with the same week and person, and Bids draws no Day book tab', async (role) => {
    renderBidsAt('/bids?tab=day-book&dayb_from=2026-08-10&dayb_to=2026-08-16&dayb_person=u-1', role)
    await waitFor(() => expect(currentUrl()).toBe('/people?tab=day_book&dayb_from=2026-08-10&dayb_to=2026-08-16&dayb_person=u-1'))
    expect(stripButton('day-book')).toBeNull()
  })

  it('Estimators links a dev to the Day book', async () => {
    await landOn('estimators', 'dev')
    expect((await screen.findByRole('link', { name: 'Day book →' })).getAttribute('href')).toBe('/people?tab=day_book')
  })

  it('Estimators draws no link for an estimator, who may not open it', async () => {
    await landOn('estimators', 'estimator')
    expect(screen.queryByRole('link', { name: 'Day book →' })).toBeNull()
  })

  it('a Day book link someone may not open lands on the board without its week', async () => {
    renderBidsAt('/bids?tab=day-book&dayb_from=2026-08-10&dayb_to=2026-08-16&dayb_person=u-1', 'estimator')
    await waitFor(() => expect(currentTab()).toBe('bid-board'))
    expect(dayBookParams()).toEqual([])
  })
})

/**
 * Edit Bid — the guard for punch list #51 (the Edit Bid controller moves out of the page).
 * What the page sends to `bids` when a bid is edited, closed, or created: recorded by the
 * stub, asserted exactly. These cases must pass before each of #51's moves and after it.
 */
describe('Bids page render smoke — Edit Bid writes', () => {
  const bidWrites = () => smoke.writes.filter((w) => w.table === 'bids')
  const projectName = () => document.getElementById('bid-form-project-name') as HTMLInputElement | null
  const bidWindowOpen = () => !!screen.queryByRole('button', { name: 'Close bid window' })

  /** Opens BID on the Bid window's Edit face and waits until the form holds the bid. */
  async function openBidOnEdit(row: Record<string, unknown> = BID) {
    renderBidsAt('/bids?tab=bid-board&bidId=bid-1&openBidEdit=1', 'estimator', [row])
    await waitFor(() => expect(projectName()?.value).toBe('Penmoor Building 2'))
    await pageAtRest()
    smoke.writes = []
  }

  /** Real timers for the page, fake ones for the debounce that starts after this call. */
  async function runTheDebounce(change: () => void) {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      change()
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1300)
      })
    } finally {
      vi.useRealTimers()
    }
    await settle()
  }

  it('opening a bid and closing it untouched writes nothing', async () => {
    await openBidOnEdit()
    fireEvent.click(screen.getByRole('button', { name: 'Close bid window' }))
    await waitFor(() => expect(bidWindowOpen()).toBe(false))
    expect(bidWrites()).toEqual([])
  })

  it('a change saves itself after the pause — one update, that field only, on that bid', async () => {
    await openBidOnEdit()
    await runTheDebounce(() => fireEvent.change(projectName()!, { target: { value: 'Penmoor Building 3' } }))
    await waitFor(() => expect(bidWrites()).toHaveLength(1))
    expect(bidWrites()[0]).toEqual({ table: 'bids', op: 'update', payload: { project_name: 'Penmoor Building 3' }, filters: [['id', 'bid-1']] })
    expect(bidWindowOpen()).toBe(true)
  })

  it('emptying a sent date writes the date and its eight stamps as null — the only save that sends the stamps', async () => {
    await openBidOnEdit({ ...BID, bid_date_sent: '2026-09-01' })
    const sent = screen.getByDisplayValue('2026-09-01') as HTMLInputElement
    await runTheDebounce(() => fireEvent.change(sent, { target: { value: '' } }))
    await waitFor(() => expect(bidWrites()).toHaveLength(1))
    expect(bidWrites()[0]).toEqual({ table: 'bids', op: 'update', payload: { bid_date_sent: null, ...BID_DATE_SENT_ATTESTATION_NULLS }, filters: [['id', 'bid-1']] })
  })

  it('closing inside the pause saves the change first, once, then closes', async () => {
    await openBidOnEdit()
    fireEvent.change(projectName()!, { target: { value: 'Penmoor Building 3' } })
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Close bid window' }))
    await waitFor(() => expect(bidWindowOpen()).toBe(false))
    expect(bidWrites()).toEqual([{ table: 'bids', op: 'update', payload: { project_name: 'Penmoor Building 3' }, filters: [['id', 'bid-1']] }])
  })

  it('a refused write keeps the window open and says so; Close without saving closes it with no second write', async () => {
    await openBidOnEdit()
    smoke.refuseBidUpdates = true
    fireEvent.change(projectName()!, { target: { value: 'Penmoor Building 3' } })
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Close bid window' }))
    expect(await screen.findByText(/Couldn’t save your latest changes/)).toBeTruthy()
    expect(bidWindowOpen()).toBe(true)
    expect(bidWrites().filter((w) => w.op === 'update')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Close without saving' }))
    await waitFor(() => expect(bidWindowOpen()).toBe(false))
    await settle()
    expect(bidWrites().filter((w) => w.op === 'update')).toHaveLength(1)
  })

  it('a required field left blank holds the save — nothing is written, not even on close', async () => {
    await openBidOnEdit()
    await runTheDebounce(() => fireEvent.change(projectName()!, { target: { value: '' } }))
    expect(screen.getByText(/Required: Job name/)).toBeTruthy()
    expect(bidWrites()).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Close bid window' }))
    await waitFor(() => expect(bidWindowOpen()).toBe(false))
    expect(bidWrites()).toEqual([])
  })

  // A date box reports the year "2026" as 0002, 0020, 0202, 2026 — one change per digit.
  const dueDate = () => document.getElementById('bid-form-bid-due-date') as HTMLInputElement
  const HELD_DATE_LINE = /That date was not finished, so it was not saved\. Type the year in full/

  it('a due date caught mid-year is left out of the save — never written, never nulled — while the other change saves, and a line says so once', async () => {
    await openBidOnEdit()
    expect(dueDate().value).toBe('2026-10-01')
    await runTheDebounce(() => {
      fireEvent.change(dueDate(), { target: { value: '0002-10-08' } })
      fireEvent.change(projectName()!, { target: { value: 'Penmoor Building 3' } })
    })
    await waitFor(() => expect(bidWrites()).toHaveLength(1))
    expect(bidWrites()[0]).toEqual({ table: 'bids', op: 'update', payload: { project_name: 'Penmoor Building 3' }, filters: [['id', 'bid-1']] })
    expect(screen.getAllByText(HELD_DATE_LINE)).toHaveLength(1)
    // A second pause, still mid-year: nothing to write, nothing said again.
    await runTheDebounce(() => fireEvent.change(dueDate(), { target: { value: '0202-10-08' } }))
    expect(bidWrites()).toHaveLength(1)
    expect(screen.getAllByText(HELD_DATE_LINE)).toHaveLength(1)
    expect(bidWindowOpen()).toBe(true)
  })

  it('the finished year writes the due date', async () => {
    await openBidOnEdit()
    await runTheDebounce(() => fireEvent.change(dueDate(), { target: { value: '0020-10-08' } }))
    expect(bidWrites()).toEqual([])
    await runTheDebounce(() => fireEvent.change(dueDate(), { target: { value: '2026-10-08' } }))
    await waitFor(() => expect(bidWrites()).toHaveLength(1))
    expect(bidWrites()[0]).toEqual({ table: 'bids', op: 'update', payload: { bid_due_date: '2026-10-08', bid_due_time: null }, filters: [['id', 'bid-1']] })
  })

  it('closing with the year half typed closes and leaves the saved due date as it was', async () => {
    await openBidOnEdit()
    fireEvent.change(dueDate(), { target: { value: '0002-10-08' } })
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Close bid window' }))
    await waitFor(() => expect(bidWindowOpen()).toBe(false))
    expect(bidWrites()).toEqual([])
  })

  it('Delete bid: held until the project name is typed, then one delete of that bid and the window closes', async () => {
    await openBidOnEdit()
    fireEvent.click(screen.getByRole('button', { name: 'Delete bid…' }))
    const typed = await screen.findByPlaceholderText('Project name')
    const confirm = () => screen.getByRole('button', { name: 'Delete bid' }) as HTMLButtonElement
    expect(confirm().disabled).toBe(true)
    fireEvent.change(typed, { target: { value: 'Penmoor' } })
    expect(confirm().disabled).toBe(true)
    fireEvent.change(typed, { target: { value: 'Penmoor Building 2' } })
    expect(confirm().disabled).toBe(false)
    fireEvent.click(confirm())
    await waitFor(() => expect(bidWindowOpen()).toBe(false))
    expect(bidWrites()).toEqual([{ table: 'bids', op: 'delete', payload: undefined, filters: [['id', 'bid-1']] }])
  })

  it('Delete bid → Cancel writes nothing and leaves the bid open', async () => {
    await openBidOnEdit()
    fireEvent.click(screen.getByRole('button', { name: 'Delete bid…' }))
    fireEvent.change(await screen.findByPlaceholderText('Project name'), { target: { value: 'Penmoor Building 2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await settle()
    expect(screen.queryByPlaceholderText('Project name')).toBeNull()
    expect(bidWindowOpen()).toBe(true)
    expect(bidWrites()).toEqual([])
  })

  it('Go/no-go: the checklist opens over the bid, starts empty every time, and writes nothing', async () => {
    await openBidOnEdit()
    const checklist = () => screen.queryByRole('heading', { name: 'Go/no-go checklist' })
    const boxes = () => screen.getAllByRole('checkbox', { name: /^(LOCATION|PAYMENT TERMS|BID DOCUMENTS|COMPETITION|STRENGTHS)$/ }) as HTMLInputElement[]
    fireEvent.click(screen.getByRole('button', { name: 'Go/no-go' }))
    expect(checklist()).toBeTruthy()
    expect(boxes().map((b) => b.checked)).toEqual([false, false, false, false, false])
    fireEvent.click(screen.getByRole('checkbox', { name: 'LOCATION' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'COMPETITION' }))
    expect(boxes().map((b) => b.checked)).toEqual([true, false, false, true, false])
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(checklist()).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Go/no-go' }))
    expect(boxes().map((b) => b.checked)).toEqual([false, false, false, false, false])
    fireEvent.click(screen.getByRole('checkbox', { name: 'STRENGTHS' }))
    fireEvent.click(screen.getByRole('button', { name: '×' }))
    expect(checklist()).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Go/no-go' }))
    expect(boxes().every((b) => !b.checked)).toBe(true)
    expect(bidWindowOpen()).toBe(true)
    expect(smoke.writes).toEqual([])
  })

  it('Open Counts on an open bid saves the pending change, closes, and lands on its Counts tab', async () => {
    await openBidOnEdit()
    fireEvent.change(projectName()!, { target: { value: 'Penmoor Building 3' } })
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Open Counts' }))
    await waitFor(() => expect(currentTab()).toBe('counts'))
    await waitFor(() => expect(bidWindowOpen()).toBe(false))
    expect(currentParam('bidId')).toBe('bid-1')
    expect(bidWrites()).toEqual([{ table: 'bids', op: 'update', payload: { project_name: 'Penmoor Building 3' }, filters: [['id', 'bid-1']] }])
  })

  it('New Bid → Start counting fixtures inserts one bid and lands on Counts', async () => {
    renderBidsAt('/bids?tab=bid-board', 'estimator', [BID])
    await waitFor(() => expect(stripButton('bid-board')).toBeTruthy())
    await pageAtRest()
    smoke.writes = []
    fireEvent.click(screen.getByRole('button', { name: 'New Bid' }))
    await waitFor(() => expect(projectName()).toBeTruthy())
    fireEvent.change(projectName()!, { target: { value: 'Smoke Test Clinic' } })
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Start counting fixtures' }))
    await waitFor(() => expect(currentTab()).toBe('counts'))
    expect(bidWrites().filter((w) => w.op === 'insert')).toHaveLength(1)
    expect(bidWrites().find((w) => w.op === 'insert')!.payload).toMatchObject({ project_name: 'Smoke Test Clinic', service_type_id: 'st-1', materials_model: 'rough', robot_way: 'beside' })
    expect(bidWrites().filter((w) => w.op === 'update')).toEqual([])
  })

  it('New Bid → Save bid for later inserts one bid in the picked trade, and updates nothing', async () => {
    renderBidsAt('/bids?tab=bid-board', 'estimator', [BID])
    await waitFor(() => expect(stripButton('bid-board')).toBeTruthy())
    await pageAtRest()
    smoke.writes = []
    fireEvent.click(screen.getByRole('button', { name: 'New Bid' }))
    await waitFor(() => expect(projectName()).toBeTruthy())
    fireEvent.change(projectName()!, { target: { value: 'Smoke Test Clinic' } })
    await settle()
    const choice = screen.getByTestId('robot-way-choice')
    expect(choice.querySelector('[data-way="beside"]')?.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(choice.querySelector('[data-way="blind"]')!)
    fireEvent.click(screen.getByRole('button', { name: 'Save bid for later' }))
    await waitFor(() => expect(bidWrites().filter((w) => w.op === 'insert')).toHaveLength(1))
    const insert = bidWrites().find((w) => w.op === 'insert')!
    expect(insert.payload).toMatchObject({ project_name: 'Smoke Test Clinic', service_type_id: 'st-1', robot_way: 'blind' })
    expect(bidWrites().filter((w) => w.op === 'update')).toEqual([])
  })
})

describe('Bids page render smoke — an empty list names the next press (punch list #184, sweep C)', () => {
  const emptyLines = () => Array.from(document.querySelectorAll('[data-empty-state]')).map((e) => e.textContent)
  const projectNameBox = () => document.getElementById('bid-form-project-name') as HTMLInputElement | null

  it('an empty board offers New Bid beside the header’s, and it opens the Bid window', async () => {
    renderBidsAt('/bids?tab=bid-board', 'estimator')
    await pageAtRest()
    await waitFor(() => expect(emptyLines()).toEqual(['No bids yet. New Bid adds the first.']))
    expect(screen.getAllByRole('button', { name: 'New Bid' })).toHaveLength(2)
    fireEvent.click(within(document.querySelector('[data-empty-state]') as HTMLElement).getByRole('button', { name: 'New Bid' }))
    await waitFor(() => expect(projectNameBox()).toBeTruthy())
  })

  it('a primary, who has no New Bid, reads the words alone', async () => {
    renderBidsAt('/bids?tab=bid-board', 'primary')
    await pageAtRest()
    await waitFor(() => expect(emptyLines()).toEqual(['No bids yet.']))
    expect(screen.queryByRole('button', { name: 'New Bid' })).toBeNull()
  })

  it('around one unsent bid, each empty pile says its own good state', async () => {
    localStorage.setItem(boardViewKey, 'classic')
    renderBidsAt('/bids?tab=bid-board', 'estimator', [BID])
    await pageAtRest()
    await waitFor(() => expect(screen.getAllByText(/Penmoor Building 2/).length).toBeGreaterThan(0))
    // The last line is the Health section's chart of wins by bid size (punch list #318): no sent bid is marked yet.
    expect(emptyLines()).toEqual(['Nothing waiting on a GC.', 'No won bid is waiting for its job.', 'No won bid has a job yet.', 'No sent bid on this board is marked won or lost yet. Mark a bid won or lost and its size fills in here.'])
  })

  it('Submission follow-up: each empty pile says its good state, and a search with no bid offers Clear the search', async () => {
    renderBidsAt('/bids?tab=submission-followup', 'estimator', [BID])
    await pageAtRest()
    await waitFor(() => expect(screen.getAllByText(/Penmoor Building 2/).length).toBeGreaterThan(0))
    expect(emptyLines()).toEqual(['Nothing waiting on a GC.', 'No won bid is waiting for its job.', 'No won bid has a job yet.'])
    fireEvent.change(screen.getByPlaceholderText('Search bids (project name or GC/Builder)...'), { target: { value: 'Ridgeway' } })
    expect(emptyLines()).toEqual([
      'No unsent bids match ‘Ridgeway’. Clear the search',
      'No pending bids match ‘Ridgeway’. Clear the search',
      'No won bids match ‘Ridgeway’. Clear the search',
      'No started bids match ‘Ridgeway’. Clear the search',
    ])
    fireEvent.click(screen.getAllByRole('button', { name: 'Clear the search' })[0]!)
    expect((screen.getByPlaceholderText('Search bids (project name or GC/Builder)...') as HTMLInputElement).value).toBe('')
    expect(emptyLines()).toEqual(['Nothing waiting on a GC.', 'No won bid is waiting for its job.', 'No won bid has a job yet.'])
  })

  it('an empty Working board points at the Bid Board, and the press opens it', async () => {
    await landOn('working', 'estimator')
    await waitFor(() => expect(emptyLines()).toEqual(['Nothing is assigned to you on Plumbing. Bid Board lists every bid.']))
    fireEvent.click(within(document.querySelector('[data-empty-state]') as HTMLElement).getByRole('button', { name: 'Bid Board' }))
    await waitFor(() => expect(currentTab()).toBe('bid-board'))
  })
})

/*
 * Kept last in this file. With these cases ahead of them, three of the deep-link cases above read their bids twice
 * after the Retry press here (a ring counted 2, a toast drawn twice). It is the same with the board's own handler
 * switched off, so it is this file's harness and the shared panel's press, not the board. The cause is not found.
 */
describe('Bids page render smoke — a first read of the bids that fails (finding 607)', () => {
  const failedBox = () =>
    waitFor(() => {
      const box = document.querySelector<HTMLElement>('[data-bids-read-failed]')
      expect(box).toBeTruthy()
      return box!
    })

  it('a read the server refused draws its reason, never No bids yet', async () => {
    smoke.failBidsRead = { message: 'canceling statement due to statement timeout', code: '57014', details: null, hint: null }
    try {
      renderBidsAt('/bids', 'dev')
      await pageAtRest()
      const failed = await failedBox()
      expect(failed.textContent).toContain('The bids could not be read: canceling statement due to statement timeout')
      expect(screen.queryByText(/No bids yet/)).toBeNull()
      // The board says it once: the page's own error line stays clear.
      expect(screen.queryByText(/Failed to load bids/)).toBeNull()
    } finally {
      smoke.failBidsRead = null
    }
  })

  it('a read that never went out (the sign-in was busy renewing) offers Retry, and Retry reads again', async () => {
    // What the simulator saw with many tabs open: each tab renewing the one sign-in.
    smoke.failBidsRead = { message: 'AbortError: Lock was stolen by another request' }
    try {
      renderBidsAt('/bids', 'dev')
      await pageAtRest()
      const failed = await failedBox()
      expect(screen.queryByText(/No bids yet/)).toBeNull()
      const readsBefore = smoke.bidsReads
      smoke.failBidsRead = null
      fireEvent.click(within(failed).getByRole('button', { name: 'Retry' }))
      await waitFor(() => expect(smoke.bidsReads).toBeGreaterThan(readsBefore))
      await waitFor(() => expect(document.querySelector('[data-bids-read-failed]')).toBeNull())
      // The read answered no bids on this empty account, so now the board is truly empty and says so.
      expect(await screen.findByText(/No bids yet/)).toBeTruthy()
    } finally {
      smoke.failBidsRead = null
    }
  })
})

describe('Bids page render smoke — the trade picker in the header', () => {
  const ONE = smoke.trades
  const THREE = [...ONE, { id: 'st-2', name: 'Electrical', sequence_order: 2 }, { id: 'st-3', name: 'HVAC', sequence_order: 3 }]
  afterEach(() => {
    smoke.trades = ONE
  })
  const picker = (trade: string) => screen.getByRole('button', { name: `Trade: ${trade}` })

  it('a pick reads that trade’s bids, closes the open bid, drops its bidId and keeps the tab', async () => {
    smoke.trades = THREE
    renderBidsAt('/bids?tab=counts&bidId=bid-1', 'estimator', [BID])
    await pageAtRest()
    await waitFor(() => expect(currentParam('bidId')).toBe('bid-1'))
    const reads = smoke.bidsReads
    fireEvent.click(picker('Plumbing'))
    expect(screen.getAllByRole('menuitemradio').map((r) => r.textContent)).toEqual(['Plumbing', 'Electrical', 'HVAC'])
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Electrical' }))
    expect(document.activeElement).toBe(picker('Electrical'))
    await waitFor(() => expect(smoke.bidsReads).toBeGreaterThan(reads))
    await settle()
    expect(currentParam('bidId')).toBeNull()
    expect(currentTab()).toBe('counts')
    expect(picker('Electrical')).toBeTruthy()
    expect(smoke.writes.filter((w) => w.table === 'bids')).toEqual([])
  })

  it('it stands off on Builder Review, and one trade is a label with nothing to press', async () => {
    smoke.trades = THREE
    renderBidsAt('/bids?tab=builder-review', 'dev')
    await pageAtRest()
    expect((picker('Plumbing') as HTMLButtonElement).disabled).toBe(true)
    cleanup()
    smoke.trades = ONE
    renderBidsAt('/bids?tab=bid-board', 'dev')
    await pageAtRest()
    expect(screen.getByRole('group', { name: 'Trade: Plumbing' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Trade: / })).toBeNull()
  })
})

describe('AI mode on the live Bids page', () => {
  // An estimator starts on their own bids (punch list #517, pick 2).
  const OWN_BID = { ...BID, estimator_id: SMOKE_AUTH_USER_ID }
  it('starts in Human and opens one bid across Plans and Counts without changing a bid', async () => {
    renderBidsAt('/bids?tab=bid-board', 'estimator', [BID])
    await pageAtRest()
    const mode = screen.getByRole('group', { name: 'Bid mode' })
    expect(within(mode).getByText('All boards').getAttribute('aria-pressed')).toBe(
      'true',
    )
    fireEvent.click(within(mode).getByText('Open bids'))
    const board = screen.getByRole('region', { name: 'AI bid board' })
    fireEvent.change(within(board).getByRole('searchbox'), { target: { value: 'missing project' } })
    fireEvent.click(within(board).getByRole('button', { name: 'Clear filters' }))
    expect((within(board).getByRole('searchbox') as HTMLInputElement).value).toBe('')
    fireEvent.change(within(board).getByRole('searchbox'), {
      target: { value: 'Penmoor' },
    })
    fireEvent.click(
      within(board).getAllByRole('button', {
        name: /Search drawings for Penmoor/,
      })[0]!,
    )
    const dialog = await screen.findByRole('dialog', {
      name: /Search drawings · Penmoor/,
    })
    expect(
      within(dialog).getByText('No drawings linked to this bid.'),
    ).toBeTruthy()
    const switcher = within(dialog).getByRole('combobox', { name: 'Bid tab' })
    const options = within(switcher).getAllByRole('option')
    expect(options).toHaveLength(11)
    expect(options.slice(0, 3).map(o => o.textContent)).toEqual(['Search drawings', 'Robot Review', 'Counts'])
    fireEvent.change(switcher, { target: { value: 'robot' } })
    await screen.findByRole('dialog', { name: /Robot Review · Penmoor/ })
    fireEvent.change(switcher, { target: { value: 'counts' } })
    await screen.findByRole('dialog', { name: /Counts · Penmoor/ })
    // One way back (punch list #517, finding 20): the tab's own × is Human's alone.
    expect(within(dialog).getByRole('heading', { name: /Penmoor Building 2/ })).toBeTruthy()
    expect(within(dialog).queryByRole('button', { name: /^Close/ })).toBeNull()
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Back to board' }),
    )
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: /Counts · Penmoor/ }),
      ).toBeNull(),
    )
    expect(
      (within(board).getByRole('searchbox') as HTMLInputElement).value,
    ).toBe('Penmoor')
    expect(smoke.writes.filter((w) => w.table === 'bids')).toEqual([])
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Bid mode' })).getByText(
        'All boards',
      ),
    )
    expect(screen.queryByRole('region', { name: 'AI bid board' })).toBeNull()
  })
  it('leaves Counts its own × in Human', async () => {
    renderBidsAt(`/bids?tab=counts&bidId=${BID.id}`, 'estimator', [BID])
    await pageAtRest()
    fireEvent.click(await screen.findByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('heading', { name: /Penmoor Building 2/ })).toBeNull())
  })
  it('Add plans opens Edit Bid with the cursor in the plans field', async () => {
    renderBidsAt('/bids?tab=bid-board', 'estimator', [OWN_BID])
    await pageAtRest()
    fireEvent.click(within(screen.getByRole('group', { name: 'Bid mode' })).getByText('Open bids'))
    const board = screen.getByRole('region', { name: 'AI bid board' })
    expect(within(board).getByText('Needs your attention · 1')).toBeTruthy()
    fireEvent.click(within(board).getByRole('button', { name: 'Add plans for Penmoor Building 2' }))
    expect(await screen.findByRole('heading', { name: 'Edit Bid' })).toBeTruthy()
    await waitFor(() => expect(document.activeElement?.id).toBe('bid-form-plans-link'))
    expect(smoke.writes.filter((w) => w.table === 'bids')).toEqual([])
  })
  it('Plans with no drawing offers Add plans, which opens Edit Bid over the open bid', async () => {
    renderBidsAt(`/bids?tab=plans&bidId=${BID.id}&mode=ai`, 'estimator', [BID])
    const dialog = await screen.findByRole('dialog', { name: /Search drawings · Penmoor/ })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add plans' }))
    expect(await screen.findByRole('heading', { name: 'Edit Bid' })).toBeTruthy()
    await waitFor(() => expect(document.activeElement?.id).toBe('bid-form-plans-link'))
    expect(smoke.writes.filter((w) => w.table === 'bids')).toEqual([])
  })
  it('says the robot’s questions could not be read, and Refresh reads them again', async () => {
    smoke.failQuestionsRead = { code: '42501', message: 'permission denied' }
    try {
      renderBidsAt('/bids?tab=bid-board', 'estimator', [OWN_BID])
      await pageAtRest()
      fireEvent.click(within(screen.getByRole('group', { name: 'Bid mode' })).getByText('Open bids'))
      const board = screen.getByRole('region', { name: 'AI bid board' })
      expect(await within(board).findByText('The robot’s questions could not be read.')).toBeTruthy()
      expect(within(board).getByText("You don't have access to this robot question.")).toBeTruthy()
      expect(within(board).getByRole('button', { name: 'Needs you' })).toBeTruthy()
      smoke.failQuestionsRead = null
      smoke.questions = [{ id: 'q-1', question: 'Which schedule?', kind: 'decision', about_bid_id: BID.id, created_at: '2026-12-01T00:00:00Z', audience: 'estimator', status: 'open' }]
      const before = smoke.questionReads
      fireEvent.click(within(board).getByRole('button', { name: 'Refresh' }))
      expect((await within(board).findAllByRole('button', { name: /^Answer 1 question/ })).length).toBe(2)
      expect(smoke.questionReads).toBe(before + 1)
      expect(within(board).queryByTestId('ai-board-failed-reads')).toBeNull()
      expect(within(board).getByRole('button', { name: 'Needs you 1' })).toBeTruthy()
    } finally {
      smoke.failQuestionsRead = null
      smoke.questions = []
    }
  })
  const aiBoard = () => screen.queryByRole('region', { name: 'AI bid board' })
  const pressMode = (name: string) => fireEvent.click(within(screen.getByRole('group', { name: 'Bid mode' })).getByText(name))
  const openCounts = () => fireEvent.click(within(aiBoard()!).getAllByRole('button', { name: /^Open Counts for Penmoor/ })[0]!)

  it('remembers the mode on this device until Human is pressed', async () => {
    renderBidsAt('/bids?tab=bid-board', 'estimator', [BID])
    await pageAtRest()
    pressMode('Open bids')
    expect(currentUrl()).toBe('/bids?tab=bid-board&mode=ai')
    cleanup()
    renderBidsAt('/bids?tab=bid-board', 'estimator', [BID])
    await pageAtRest()
    expect(aiBoard()).toBeTruthy()
    pressMode('All boards')
    expect(currentUrl()).toBe('/bids?tab=bid-board')
    cleanup()
    renderBidsAt('/bids?tab=bid-board', 'estimator', [BID])
    await pageAtRest()
    expect(aiBoard()).toBeNull()
  })
  it('keeps the open bid in the address, and goes back to the board it came from', async () => {
    renderBidsAt('/bids?tab=bid-board', 'estimator', [OWN_BID])
    await pageAtRest()
    pressMode('Open bids')
    openCounts()
    const dialog = await screen.findByRole('dialog', { name: /Counts · Penmoor/ })
    await waitFor(() => expect(currentUrl()).toBe(`/bids?tab=counts&mode=ai&bidId=${BID.id}`))
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'Bid tab' }), { target: { value: 'plans' } })
    await waitFor(() => expect(currentUrl()).toBe(`/bids?tab=plans&mode=ai&bidId=${BID.id}`))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Back to board' }))
    await waitFor(() => expect(currentUrl()).toBe('/bids?tab=bid-board&mode=ai'))
    expect(screen.queryByRole('dialog', { name: /Penmoor/ })).toBeNull()
    expect(document.activeElement?.getAttribute('aria-label')).toMatch(/^Open Counts for Penmoor/)
  })
  it.each(['counts', 'plans'])('an address with %s open comes back to that bid, with the board under it', async (tab) => {
    renderBidsAt(`/bids?tab=${tab}&bidId=${BID.id}&mode=ai`, 'estimator', [BID])
    const dialog = await screen.findByRole('dialog', { name: new RegExp(`${tab === 'plans' ? 'Search drawings' : tab} · Penmoor`, 'i') })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Back to board' }))
    await waitFor(() => expect(currentUrl()).toBe('/bids?tab=bid-board&mode=ai'))
    expect(aiBoard()).toBeTruthy()
    // It is someone else's bid, and its row is there to come back to.
    expect(document.getElementById(`ai-board-row-${BID.id}`)).toBeTruthy()
    // An address is not a press: the device still remembers nothing.
    expect(localStorage.getItem(aiModeKey(SMOKE_AUTH_USER_ID))).toBeNull()
  })
  it('on a phone a link to the details of someone else’s bid closes onto its row', async () => {
    screenWidth.phone = true
    try {
      renderBidsAt(`/bids?tab=bid-board&mode=ai&details=${BID.id}`, 'estimator', [BID])
      const sheet = await screen.findByRole('dialog', { name: /^Details · Penmoor/ })
      await pageAtRest()
      fireEvent.click(within(sheet).getByRole('button', { name: 'Close' }))
      await waitFor(() => expect(screen.queryByRole('dialog', { name: /Penmoor/ })).toBeNull())
      await waitFor(() => expect(document.getElementById(`ai-board-row-${BID.id}`)?.contains(document.activeElement)).toBe(true))
    } finally {
      screenWidth.phone = false
    }
  })
  it('on a phone a bid’s details have an address: a bid opened from them goes back to them, and they go back to the row', async () => {
    screenWidth.phone = true
    try {
      renderBidsAt('/bids?tab=bid-board', 'estimator', [OWN_BID])
      await pageAtRest()
      pressMode('Open bids')
      const name = () => aiBoard()!.querySelector<HTMLElement>('.aiJob .aiName')!
      fireEvent.click(name())
      const sheet = await screen.findByRole('dialog', { name: /^Details · Penmoor/ })
      await waitFor(() => expect(currentUrl()).toBe(`/bids?tab=bid-board&mode=ai&details=${BID.id}`))
      fireEvent.click(within(sheet).getByRole('button', { name: /^Open Counts for Penmoor/ }))
      const dialog = await screen.findByRole('dialog', { name: /^Counts · Penmoor/ })
      fireEvent.click(within(dialog).getByRole('button', { name: 'Back to board' }))
      await waitFor(() => expect(currentUrl()).toBe(`/bids?tab=bid-board&mode=ai&details=${BID.id}`))
      fireEvent.click(within(await screen.findByRole('dialog', { name: /^Details · Penmoor/ })).getByRole('button', { name: 'Close' }))
      await waitFor(() => expect(currentUrl()).toBe('/bids?tab=bid-board&mode=ai'))
      expect(screen.queryByRole('dialog', { name: /Penmoor/ })).toBeNull()
      expect(document.activeElement).toBe(name())
      cleanup()
      // A reload, or the address on its own: the details are there, and Close leaves the board under them.
      renderBidsAt(`/bids?tab=bid-board&mode=ai&details=${BID.id}`, 'estimator', [BID])
      fireEvent.click(within(await screen.findByRole('dialog', { name: /^Details · Penmoor/ })).getByRole('button', { name: 'Close' }))
      await waitFor(() => expect(currentUrl()).toBe('/bids?tab=bid-board&mode=ai'))
      await pageAtRest()
    } finally {
      screenWidth.phone = false
    }
  })
  it('keeps the search through Human and back', async () => {
    renderBidsAt('/bids?tab=bid-board', 'estimator', [BID])
    await pageAtRest()
    pressMode('Open bids')
    fireEvent.change(within(aiBoard()!).getByRole('searchbox'), { target: { value: 'Penmoor' } })
    pressMode('All boards')
    pressMode('Open bids')
    expect((within(aiBoard()!).getByRole('searchbox') as HTMLInputElement).value).toBe('Penmoor')
  })
  it('an estimator starts on My bids, the page’s own rule, and the filter outlives an open bid and a reload', async () => {
    const mine = { ...BID, id: 'bid-2', project_name: 'Sample Clinic', account_manager_id: SMOKE_AUTH_USER_ID }
    const names = () => [...aiBoard()!.querySelectorAll('.aiJob .aiName > b')].map((e) => e.textContent)
    renderBidsAt('/bids?tab=bid-board', 'estimator', [BID, mine])
    await pageAtRest()
    pressMode('Open bids')
    expect(names()).toEqual(['Sample Clinic'])
    fireEvent.click(within(aiBoard()!).getByRole('button', { name: /^All/ }))
    expect(names()).toHaveLength(2)
    fireEvent.click(within(aiBoard()!).getByRole('button', { name: /^My bids/ }))
    expect(names()).toEqual(['Sample Clinic'])
    expect(within(aiBoard()!).getByText('1 of 2 open bids')).toBeTruthy()
    fireEvent.click(within(aiBoard()!).getAllByRole('button', { name: /^Search drawings for Sample Clinic/ })[0]!)
    const dialog = await screen.findByRole('dialog', { name: /Search drawings · Sample Clinic/ })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Back to board' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /Sample Clinic/ })).toBeNull())
    expect(names()).toEqual(['Sample Clinic'])
    cleanup()
    renderBidsAt('/bids?tab=bid-board&mode=ai', 'estimator', [BID, mine])
    await pageAtRest()
    expect(names()).toEqual(['Sample Clinic'])
    expect(within(aiBoard()!).getByRole('button', { name: /^My bids/ }).getAttribute('aria-pressed')).toBe('true')
  })
  it('the office starts on every bid', async () => {
    renderBidsAt('/bids?tab=bid-board&mode=ai', 'assistant', [BID])
    await pageAtRest()
    expect(within(aiBoard()!).getByRole('button', { name: /^All/ }).getAttribute('aria-pressed')).toBe('true')
    expect(aiBoard()!.querySelectorAll('.aiJob')).toHaveLength(1)
  })
  it('a link to an open bid picks it in AI mode; a link to a sent bid opens in Human and the device still remembers AI mode', async () => {
    localStorage.setItem(aiModeKey(SMOKE_AUTH_USER_ID), '1')
    renderBidsAt(`/bids?tab=bid-board&bidId=${BID.id}`, 'estimator', [BID])
    await waitFor(() => expect(aiBoard()?.querySelector('[data-selected="true"]')?.id).toBe(`ai-board-row-${BID.id}`))
    await pageAtRest()
    expect(aiBoard()).toBeTruthy()
    expect(currentUrl()).toBe('/bids?tab=bid-board')
    cleanup()
    renderBidsAt(`/bids?tab=bid-board&bidId=${BID.id}`, 'estimator', [{ ...BID, bid_date_sent: '2026-12-01' }])
    await waitFor(() => expect(screen.queryByText('This bid is outside Open bids. It opened in All boards.')).toBeTruthy())
    expect(aiBoard()).toBeNull()
    expect(localStorage.getItem(aiModeKey(SMOKE_AUTH_USER_ID))).toBe('1')
  })
  it('a link to a development opens Human, where its filter is', async () => {
    localStorage.setItem(aiModeKey(SMOKE_AUTH_USER_ID), '1')
    renderBidsAt('/bids?tab=bid-board&development=dev-1', 'estimator', [BID])
    await pageAtRest()
    expect(aiBoard()).toBeNull()
    pressMode('Open bids')
    expect(aiBoard()).toBeTruthy()
    expect(currentUrl()).toBe('/bids?tab=bid-board&mode=ai')
  })
  it('a superintendent who opens an AI mode Plans link gets the bid on the board', async () => {
    renderBidsAt(`/bids?tab=plans&bidId=${BID.id}&mode=ai`, 'superintendent', [BID])
    // The tab changes first and the bid leaves the address after it, so a loaded runner needs more than a second.
    await waitFor(() => expect(currentUrl()).toBe('/bids?tab=bid-board'), { timeout: 4000 })
    expect(aiBoard()).toBeNull()
  })
  it.each(['primary', 'superintendent'])(
    'keeps the restricted %s board in Human',
    async (role) => {
      renderBidsAt('/bids?tab=bid-board', role, [BID])
      await pageAtRest()
      expect(screen.queryByRole('group', { name: 'Bid mode' })).toBeNull()
    },
  )
})
