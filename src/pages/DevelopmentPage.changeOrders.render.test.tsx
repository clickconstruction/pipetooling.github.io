// @vitest-environment jsdom
/**
 * The Development page's change orders (punch list #491, PR 5): a site with a change order draws the Change orders
 * card after Jobs & bids, its look on the strip, a tile while one waits, a tag on the piece and lines in History.
 * The amounts are for whoever reads the site's money. The fetch is mocked at its seam, so this holds the wiring.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, within } from '@testing-library/react'
import DevelopmentPage from './DevelopmentPage'
import type { DevelopmentPageData } from '../lib/developments/fetchDevelopmentPage'
import type { MemberBid, MemberJob } from '../lib/developments/overview'
import type { SiteChangeOrderRow } from '../lib/developments/siteChangeOrders'
import { makeUseAuthValue, renderWithProviders, settle } from '../test/renderSmokeMocks'

const authState: { current: Record<string, unknown> } = { current: { role: 'dev' } }
const navigated: string[] = []
vi.mock('../hooks/usePrintCodes', () => ({ usePrintCodes: () => ({ read: null, atMs: 0, failure: null, reading: false, retry: () => {} }) }))
vi.mock('../hooks/useAuth', () => ({
  useAuth: () => makeUseAuthValue(authState.current),
  useOptionalAuth: () => makeUseAuthValue(authState.current),
}))
vi.mock('react-router-dom', async (orig) => ({
  ...(await orig<typeof import('react-router-dom')>()),
  useParams: () => ({ id: 'dev-zz' }),
  useNavigate: () => (to: string) => {
    navigated.push(to)
  },
}))
vi.mock('../hooks/useSiteTrips', () => ({
  useSiteTrips: () => ({ records: null, failure: null, miles: null, sitePoint: null, sitePointKnown: true, shows: false, deleted: [], deletedKnown: true, deletedFailed: false, roster: [], punches: [], punchesFailed: false, dismissals: [], names: new Map(), askRoster: () => {}, reload: () => {}, save: async () => {}, remove: async () => {}, split: async () => null, join: async () => null, dismiss: async () => [], undismiss: async () => {} }),
}))

const billOpens: Array<{ jobId: string; lineIds: string[] }> = []
vi.mock('../hooks/useOpenJobOnBill', () => ({
  useOpenJobOnBill: () => (jobId: string, lineIds: ReadonlyArray<string>) => {
    billOpens.push({ jobId, lineIds: [...lineIds] })
  },
}))

const served: { data: DevelopmentPageData | null } = { data: null }
vi.mock('../lib/developments/fetchDevelopmentPage', () => ({
  readHistoryBody: async () => '',
  readHistoryBodies: async () => new Map<string, string>(),
  fetchDevelopmentPage: async () => {
    if (!served.data) throw new Error('no data served')
    return served.data
  },
}))

function bid(over: Partial<MemberBid> & { id: string }): MemberBid {
  return {
    bid_number: '161', project_name: 'Lot 4', address: '1 Gray Fox Trl', customer_id: null, estimator_id: 'u-est', account_manager_id: null, development_id: 'dev-zz',
    outcome: null, outcome_at: null, bid_value: null, agreed_value: null, priced_revenue_usd: null, bid_date_sent: '2026-10-01', bid_due_date: null, estimated_job_start_date: null,
    plans_link: null, design_drawing_plan_date: null, gc_contact_name: null, gc_contact_phone: null, gc_contact_email: null, created_at: '2026-09-01T00:00:00Z', updated_at: null,
    working_board_archived_at: null, service_type_id: null, last_contact: null, ...over,
  }
}
function job(over: Partial<MemberJob> & { id: string }): MemberJob {
  return {
    hcp_number: '956', click_number: null, job_name: 'Lot 4', job_address: '1 Gray Fox Trl', customer_id: null, customer_name: null, gc_customer_id: null, development_id: 'dev-zz', bid_id: 'b1',
    status: 'working', revenue: null, payments_made: null, last_work_date: '2026-10-20', last_bill_date: null, job_plans_link: null, created_at: '2026-09-02T00:00:00Z', updated_at: null, service_type_id: null, ...over,
  }
}
function changeOrder(over: Partial<SiteChangeOrderRow> & { id: string }): SiteChangeOrderRow {
  return { estimate_number: 300, title: 'Change order', status: 'draft', total_cents: 0, created_at: '2026-11-10T16:00:00Z', sent_at: null, acceptor_consented_at: null, acceptor_printed_name: null, customer_email: null, job_ledger_id: null, bid_id: 'b1', change_order_fields: null, customer_attachment_url: null, ...over }
}
function data(changeOrders: SiteChangeOrderRow[] | undefined, over: Partial<DevelopmentPageData> = {}): DevelopmentPageData {
  return {
    development: { id: 'dev-zz', name: 'ZZ Test development', gc_customer_id: null, city: null, notes: null, archived_at: null, created_at: '2026-08-01T00:00:00Z' },
    gcCustomer: null,
    customer: null,
    customers: [],
    historyEntries: [],
    customerContacts: [],
    inIt: { bids: [bid({ id: 'b1' })], jobs: [job({ id: 'j1' })] },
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
    changeOrders,
    ...over,
  }
}

const SIGNED = changeOrder({ id: 'co-signed', estimate_number: 315, status: 'customer_accepted', total_cents: 465000, created_at: '2026-11-20T16:00:00Z', sent_at: '2026-11-21T16:00:00Z', acceptor_consented_at: '2026-11-24T15:00:00Z', acceptor_printed_name: 'Marla Quist', change_order_fields: { description_of_change: 'Lav faucets to the owner’s pick' } })
const SENT = changeOrder({ id: 'co-sent', estimate_number: 321, status: 'sent', total_cents: 320000, created_at: '2026-11-25T16:00:00Z', sent_at: '2026-11-26T16:00:00Z', customer_email: 'marla@example.com', change_order_fields: { description_of_change: 'Hose bibb at the trash enclosure' } })

beforeEach(() => {
  navigated.length = 0
  window.localStorage.clear()
})
afterEach(() => {
  vi.clearAllMocks()
})

describe('DevelopmentPage: the change orders on a site', () => {
  it('draws the card after Jobs & bids, with the look, the tile, the tag on the piece and the lines in History', async () => {
    authState.current = { role: 'dev' }
    served.data = data([SIGNED, SENT])
    renderWithProviders(<DevelopmentPage />)
    await settle()
    const card = await screen.findByTestId('development-change-orders')
    // The card: the site's sum with its amber line, and each row leading with its job.
    expect(within(card).getByTestId('co-site-sum').textContent).toContain('Signed, not on the job yet (1)')
    expect(within(card).getByTestId('co-site-sum').textContent).toContain('+$4,650.00')
    expect(within(within(card).getByTestId('co-row-co-signed')).getByTestId('co-row-lead').textContent).toBe('J956 Lot 4')
    expect(document.getElementById('development-change-orders')?.textContent).toContain('2 on this site')
    // The look sits third on the strip, after Jobs & bids.
    expect(screen.getAllByTestId('development-jump').map((c) => c.getAttribute('aria-label'))[2]).toBe('Look 3, Change orders, 2, 1 needs you')
    // The tile, while one needs a person.
    expect(screen.getByTestId('development-count-changeOrders').textContent).toContain('1 needs you')
    expect(document.querySelectorAll('.developmentCountTile')).toHaveLength(6)
    // The small tag on the piece.
    expect(screen.getAllByTestId('piece-co-tag')[0]!.textContent).toBe('2 CO · 1 needs you')
    // History names each move.
    expect(document.getElementById('development-what-changed')?.textContent).toContain('Change order signed')
  })

  it('sends a row’s press and its name to the change order’s page', async () => {
    authState.current = { role: 'dev' }
    served.data = data([SIGNED, SENT])
    renderWithProviders(<DevelopmentPage />)
    await settle()
    const card = await screen.findByTestId('development-change-orders')
    fireEvent.click(within(within(card).getByTestId('co-row-co-signed')).getByRole('button', { name: 'Put on job' }))
    fireEvent.click(within(within(card).getByTestId('co-row-co-sent')).getByRole('button', { name: /Hose bibb/ }))
    expect(navigated).toEqual(['/estimates/315?createJob=1', '/estimates/321'])
  })

  it('shows the rows with no amount to a reader who does not read the site’s money', async () => {
    authState.current = { role: 'master_technician' }
    served.data = data([SIGNED, SENT])
    renderWithProviders(<DevelopmentPage />)
    await settle()
    const card = await screen.findByTestId('development-change-orders')
    expect(within(card).queryByTestId('co-site-sum')).toBeNull()
    expect(card.textContent).not.toContain('$')
    expect(within(card).getByTestId('co-row-co-signed').textContent).toContain('Signed')
    expect(document.getElementById('development-what-changed')?.textContent).not.toContain('+$')
  })

  it('draws no card, no look and no tile on a site with no change order, and says so when the read failed', async () => {
    authState.current = { role: 'dev' }
    served.data = data([])
    const first = renderWithProviders(<DevelopmentPage />)
    await settle()
    await screen.findByTestId('development-counts')
    expect(screen.queryByTestId('development-change-orders')).toBeNull()
    expect(screen.queryByTestId('development-count-changeOrders')).toBeNull()
    expect(screen.getAllByTestId('development-jump')).toHaveLength(6)
    first.unmount()

    served.data = data([], { changeOrdersError: 'The change orders could not be read.' })
    renderWithProviders(<DevelopmentPage />)
    await settle()
    expect((await screen.findByTestId('development-change-orders-failed')).textContent).toBe('The change orders on this site did not come: The change orders could not be read. Every other look is here.')
  })

  it('draws the GC desk’s change orders as a group under the list, read only, each a door to the GC desk (PR 6)', async () => {
    authState.current = { role: 'dev' }
    served.data = data([SENT], {
      gcDeskChangeOrders: {
        projects: [{ id: 'p-zz', billing_job_id: 'j1' }],
        rows: [{ id: 'gc-1', project_id: 'p-zz', number: 2, description: 'Owner adds a dog wash station', status: 'sent', sent_on: '2026-12-05', answered_on: null, days: 6, price: 18400 }],
      },
    })
    renderWithProviders(<DevelopmentPage />)
    await settle()
    const card = await screen.findByTestId('development-change-orders')
    const row = within(card).getByTestId('co-gc-row-gc:gc-1')
    expect(within(row).getByTestId('co-gc-row-lead').textContent).toBe('J956 Lot 4')
    expect(row.textContent).toContain('+$18,400.00')
    // Another contract: it stays out of the site's sum, and is counted apart.
    expect(within(card).getByTestId('co-site-sum').textContent).not.toContain('18,400')
    expect(document.getElementById('development-change-orders')?.textContent).toContain('1 on this site · 1 on the GC desk')
    fireEvent.click(within(row).getByRole('button', { name: 'Change order 2 on the GC desk' }))
    expect(navigated).toEqual(['/gc?changes=p-zz'])
  })

  it('draws the look on a site whose only change orders are the GC desk’s, with no price for the office outside the money team', async () => {
    authState.current = { role: 'assistant' }
    served.data = data([], {
      gcDeskChangeOrders: {
        projects: [{ id: 'p-zz', billing_job_id: 'j1' }],
        rows: [{ id: 'gc-1', project_id: 'p-zz', number: 2, description: 'Owner adds a dog wash station', status: 'signed', sent_on: '2026-11-20', answered_on: '2026-11-24', days: 0 }],
      },
    })
    renderWithProviders(<DevelopmentPage />)
    await settle()
    const card = await screen.findByTestId('development-change-orders')
    expect(within(card).queryByTestId('co-list')).toBeNull()
    expect(within(card).queryByTestId('co-site-sum')).toBeNull()
    expect(within(card).getByTestId('co-gc-row-gc:gc-1').textContent).toContain('Signed')
    expect(card.textContent).not.toContain('$')
    expect(document.getElementById('development-change-orders')?.textContent).toContain('1 on the GC desk')
    fireEvent.click(within(card).getByRole('button', { name: 'Change order 2 on the GC desk' }))
    expect(navigated).toEqual(['/gc?focus=p-zz'])
  })

  it('opens the job on its Bill tab from Bill it, the lines on no bill ticked, and from the bill’s door (PR 8)', async () => {
    authState.current = { role: 'dev' }
    billOpens.length = 0
    const onJob = changeOrder({ id: 'co-on-job', estimate_number: 330, status: 'customer_accepted', total_cents: 215000, sent_at: '2026-11-11T16:00:00Z', acceptor_consented_at: '2026-11-26T15:00:00Z', job_ledger_id: 'j1', change_order_fields: { description_of_change: 'Add a floor drain' } })
    const billed = changeOrder({ id: 'co-billed', estimate_number: 331, status: 'customer_accepted', total_cents: 90000, sent_at: '2026-11-12T16:00:00Z', acceptor_consented_at: '2026-11-27T15:00:00Z', job_ledger_id: 'j1', change_order_fields: { description_of_change: 'Move the cleanout' } })
    served.data = data([onJob, billed], {
      changeOrderBilling: {
        'co-on-job': { kind: 'open', lineCount: 2, openLineIds: ['l1', 'l2'] },
        'co-billed': { kind: 'billed', lineCount: 1, bills: [{ id: 'inv-2', name: 'bill 2', draft: false, paid: false }], paid: false },
      },
    })
    renderWithProviders(<DevelopmentPage />)
    await settle()
    const card = await screen.findByTestId('development-change-orders')
    expect(within(card).getByTestId('co-site-sum').textContent).toContain('Signed, not billed yet (1)')
    fireEvent.click(within(within(card).getByTestId('co-row-co-on-job')).getByRole('button', { name: 'Bill it' }))
    // A billed one is done, and Done is folded.
    fireEvent.click(within(card).getByRole('button', { name: /Done/ }))
    fireEvent.click(within(within(card).getByTestId('co-row-co-billed')).getByRole('button', { name: 'Open bill 2' }))
    expect(billOpens).toEqual([
      { jobId: 'j1', lineIds: ['l1', 'l2'] },
      { jobId: 'j1', lineIds: [] },
    ])
  })
})
