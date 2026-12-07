// @vitest-environment jsdom
/**
 * Render smokes for the Bids change-order form as a whole: what is typed is kept on the device
 * and comes back after the page is left, Clear the form empties it and Put it back undoes that,
 * and the document under the form carries its number, the contract summary, the terms and a
 * place to sign once the bid's earlier change orders are read.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import type { User } from '@supabase/supabase-js'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { BidChangeOrderTab } from './BidChangeOrderTab'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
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

function renderTab() {
  return renderWithProviders(
    <BidChangeOrderTab bids={[bid]} onlyMyBids={false} setOnlyMyBids={() => {}} isMyBid={() => true} authUser={authUser} selectedBid={bid} onSelectBid={() => {}} onClose={() => {}} onEditBid={() => {}} />,
  )
}

/** The read of the bid's earlier change orders has landed: the summary shows its figure. */
async function summaryRead() {
  await waitFor(() => expect(screen.getByTestId('co-contract-summary').textContent).toContain('Earlier signed change orders (0)$0.00'))
}

describe('BidChangeOrderTab', () => {
  beforeEach(() => {
    localStorage.clear()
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
})
