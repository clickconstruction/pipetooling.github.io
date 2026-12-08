// @vitest-environment jsdom
/**
 * Render smokes for the Bids change-order form as a whole: what is typed is kept on the device
 * and comes back after the page is left, Clear the form empties it and Put it back undoes that,
 * and the document under the form carries its number, the contract summary, the terms and a
 * place to sign once the bid's earlier change orders are read. On a bid that already has change
 * orders the list sits above the form, the form waits behind + New change order, a form typed and
 * not saved shows as a row, and Create draft keeps the person on the bid (punch list #491).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { User } from '@supabase/supabase-js'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { useLocation } from 'react-router-dom'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { ContractChangeOrderRow } from '../../lib/changeOrders/contractChangeOrders'
import { BidChangeOrderTab } from './BidChangeOrderTab'

const { loadBidChangeOrders } = vi.hoisted(() => ({ loadBidChangeOrders: vi.fn() }))
vi.mock('../../lib/bidDocuments/changeOrderContractIo', () => ({ loadBidChangeOrders }))

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  const stub = makeSupabaseStub()
  // The insert of a draft answers with its estimate number, as the database does.
  const from = (table: string) => {
    const builder = stub.from() as Record<string, unknown>
    if (table === 'estimates') builder.single = () => Promise.resolve({ data: { estimate_number: 322 }, error: null })
    return builder
  }
  return { supabase: { ...stub, from } }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})

const authUser = { id: 'user-1', email: 'jane@example.com', user_metadata: { full_name: 'Jane Rowe' } } as unknown as User

const bid = {
  id: 'bid-1',
  project_name: 'Acme Tower',
  address: '456 Job Rd',
  agreed_value: 50000,
  bid_value: 48000,
  bid_date_sent: '2026-01-01',
  customers: { id: 'cust-1', name: 'Kestrin Contracting', address: '1 Main St', master_user_id: 'owner-1' },
  bids_gc_builders: null,
  service_type: null,
} as unknown as BidWithBuilder

/** Where the app stands, so a test can say a press did or did not leave the page. */
function Where() {
  const { pathname, search } = useLocation()
  return <output data-testid="where">{pathname + search}</output>
}

function renderTab() {
  return renderWithProviders(
    <>
      <BidChangeOrderTab bids={[bid]} onlyMyBids={false} setOnlyMyBids={() => {}} isMyBid={() => true} authUser={authUser} selectedBid={bid} onSelectBid={() => {}} onClose={() => {}} onEditBid={() => {}} />
      <Where />
    </>,
  )
}

/** The read of the bid's earlier change orders has landed: the summary shows its figure. */
async function summaryRead() {
  await waitFor(() => expect(screen.getByTestId('co-contract-summary').textContent).toContain('Earlier signed change orders (0)$0.00'))
}

const SENT_ROW: ContractChangeOrderRow = {
  id: 'co-1',
  estimate_number: 318,
  title: 'Change order 1 — Acme Tower',
  status: 'sent',
  total_cents: 1187500,
  created_at: '2026-12-01T16:00:00Z',
  sent_at: '2026-12-01T17:00:00Z',
  acceptor_consented_at: null,
  acceptor_printed_name: null,
  customer_email: 'marla@example.com',
  job_ledger_id: null,
  change_order_fields: { description_of_change: 'Reroute 4-inch main at the footing' },
  customer_attachment_url: null,
}
const DRAFT_ROW: ContractChangeOrderRow = { ...SENT_ROW, id: 'co-2', estimate_number: 322, status: 'draft', total_cents: 120000, created_at: '2026-12-06T16:00:00Z', sent_at: null, customer_email: null, change_order_fields: { description_of_change: 'Add a hose bib' } }

describe('BidChangeOrderTab', () => {
  beforeEach(() => {
    localStorage.clear()
    loadBidChangeOrders.mockReset()
    loadBidChangeOrders.mockResolvedValue([])
  })
  afterEach(() => {
    cleanup()
  })

  it('keeps what is typed on the device and brings it back after the page is left', async () => {
    const first = renderTab()
    await summaryRead()
    expect(screen.queryByTestId('co-form-kept')).toBeNull()
    fireEvent.change(screen.getByLabelText('Notes on cost'), { target: { value: 'Pricing holds 14 days.' } })
    expect(screen.getByTestId('co-form-kept').textContent).toContain('Kept on this device as you type')
    first.unmount()

    renderTab()
    await summaryRead()
    expect((screen.getByLabelText('Notes on cost') as HTMLTextAreaElement).value).toBe('Pricing holds 14 days.')
    expect(screen.getByTestId('co-form-kept').textContent).toContain('Picked up what you typed on this device')
  })

  it('Clear the form empties it, and Put it back undoes the press', async () => {
    renderTab()
    await summaryRead()
    fireEvent.change(screen.getByLabelText('Notes on cost'), { target: { value: 'Pricing holds 14 days.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Clear the form' }))
    expect((screen.getByLabelText('Notes on cost') as HTMLTextAreaElement).value).toBe('')
    expect(localStorage.length).toBe(0)
    fireEvent.click(screen.getByRole('button', { name: 'Put it back' }))
    expect((screen.getByLabelText('Notes on cost') as HTMLTextAreaElement).value).toBe('Pricing holds 14 days.')
    expect(localStorage.length).toBe(1)
  })

  it('the document carries its number, the contract summary, the terms and a place to sign', async () => {
    renderTab()
    await summaryRead()
    fireEvent.click(screen.getByRole('button', { name: 'Add a cost line' }))
    fireEvent.change(screen.getByLabelText('Item, cost line 1'), { target: { value: 'Hose bib' } })
    fireEvent.change(screen.getByLabelText('Unit price, cost line 1'), { target: { value: '1200' } })
    fireEvent.change(screen.getByLabelText('Days added or removed'), { target: { value: '2' } })
    const summary = screen.getByTestId('co-contract-summary').textContent ?? ''
    expect(summary).toContain('Original contract price$50,000.00')
    expect(summary).toContain('Revised contract price$51,200.00')
    const page = document.body.textContent ?? ''
    expect(page).toContain('Change Order No. 1')
    expect(page).toContain('Contract Summary')
    expect(page).toContain('Change in contract time: 2 days added')
    expect(page).toContain('1. This change order amends the contract')
    expect(page).toContain('Customer: Kestrin Contracting')
  })
  it('a bid with no change order shows no list, and the form is open as it always was', async () => {
    renderTab()
    await summaryRead()
    expect(screen.queryByTestId('co-list')).toBeNull()
    expect(screen.queryByRole('button', { name: '+ New change order' })).toBeNull()
    expect(screen.getByLabelText('Notes on cost')).toBeTruthy()
  })

  it('a bid with change orders shows the list, and the form waits behind + New change order', async () => {
    loadBidChangeOrders.mockResolvedValue([SENT_ROW])
    renderTab()
    const list = await screen.findByTestId('co-list')
    expect(list.textContent).toContain('CO 1Reroute 4-inch main at the footing')
    expect(list.textContent).toContain('Contract$50,000.00')
    expect(list.textContent).toContain('Waiting on the customer (1)+$11,875.00')
    expect(within(list).getByRole('button', { name: 'Remind' })).toBeTruthy()
    expect(screen.queryByLabelText('Notes on cost')).toBeNull()

    // The row's name opens the change order, and nothing else on the row leaves the page.
    expect(screen.getByTestId('where').textContent).toBe('/')
    fireEvent.click(within(list).getByRole('button', { name: /CO 1/ }))
    expect(screen.getByTestId('where').textContent).toBe('/estimates/318')

    fireEvent.click(screen.getByRole('button', { name: '+ New change order' }))
    expect(screen.getByLabelText('Notes on cost')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'New change order' })).toBeTruthy()
    // The next one takes the number after the one already written.
    expect(document.body.textContent).toContain('Change Order No. 2')
    expect(screen.queryByRole('button', { name: '+ New change order' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Close the form' }))
    expect(screen.queryByLabelText('Notes on cost')).toBeNull()
  })

  it('a form typed and not saved shows as a row, and Keep writing opens it', async () => {
    loadBidChangeOrders.mockResolvedValue([SENT_ROW])
    renderTab()
    await screen.findByTestId('co-list')
    fireEvent.click(screen.getByRole('button', { name: '+ New change order' }))
    fireEvent.change(screen.getByLabelText('Detailed Description of the Change'), { target: { value: 'Swap the lav faucets' } })
    fireEvent.click(screen.getByRole('button', { name: 'Close the form' }))
    const device = screen.getByTestId('co-row-device')
    expect(device.textContent).toContain('CO 2Swap the lav faucets')
    expect(device.textContent).toContain('On this device')
    fireEvent.click(within(device).getByRole('button', { name: 'Keep writing' }))
    expect((screen.getByLabelText('Detailed Description of the Change') as HTMLTextAreaElement).value).toBe('Swap the lav faucets')
    expect(screen.queryByTestId('co-row-device')).toBeNull()
  })

  it('Create draft keeps the person on the bid: the list is read again and the form folds', async () => {
    loadBidChangeOrders.mockResolvedValueOnce([])
    loadBidChangeOrders.mockResolvedValue([DRAFT_ROW])
    renderTab()
    await summaryRead()
    fireEvent.change(screen.getByLabelText('Detailed Description of the Change'), { target: { value: 'Add a hose bib' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send for signature →' }))
    fireEvent.change(screen.getByPlaceholderText('e.g. 2450.00 or -390'), { target: { value: '1200' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create draft →' }))
    const list = await screen.findByTestId('co-list')
    expect(list.textContent).toContain('CO 1Add a hose bib')
    expect(within(list).getByRole('button', { name: 'Finish and send' })).toBeTruthy()
    expect(loadBidChangeOrders).toHaveBeenCalledTimes(2)
    expect(screen.getByTestId('where').textContent).toBe('/')
    // The form is folded and the copy kept on the device is gone, so no second copy shows as a row.
    expect(screen.queryByLabelText('Notes on cost')).toBeNull()
    expect(screen.queryByTestId('co-row-device')).toBeNull()
    expect(localStorage.length).toBe(0)
  })

  it('Write it again puts a declined change order\u2019s words in the form', async () => {
    loadBidChangeOrders.mockResolvedValue([{ ...SENT_ROW, status: 'declined', change_order_fields: { description_of_change: 'Upgrade to tankless heaters', reason_for_change: 'Owner request' } }])
    renderTab()
    const list = await screen.findByTestId('co-list')
    fireEvent.click(within(list).getByRole('button', { name: 'Write it again' }))
    await waitFor(() => expect((screen.getByLabelText('Detailed Description of the Change') as HTMLTextAreaElement).value).toBe('Upgrade to tankless heaters'))
    expect((screen.getByLabelText('Reason for the Change') as HTMLTextAreaElement).value).toBe('Owner request')
  })

  it('a failed read leaves the form open and says why', async () => {
    loadBidChangeOrders.mockRejectedValue(new Error('Failed to load the change orders on this bid: timeout'))
    renderTab()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('could not be read'))
    expect(screen.queryByTestId('co-list')).toBeNull()
    expect(screen.getByLabelText('Notes on cost')).toBeTruthy()
  })
})
