// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, fireEvent, screen, waitFor } from '@testing-library/react'
import { PlumbingHistoryContext } from '../../hooks/usePlumbingHistory'
import type { BidLabels, LabelBid } from '../../lib/research/bidLabels'
import { BidLabelDesk, BidLabelLine, ReviewLabels } from './BidLabelDesk'

const auth = vi.hoisted(() => ({ user: { id: 'me' }, role: 'estimator', readOnly: false }))
vi.mock('../../hooks/useAuth', () => ({ useOptionalAuth: () => auth }))
vi.mock('../../lib/supabase', () => ({ supabase: {} }))
const sample: LabelBid = {
  id: 'a', bid_number: '12', project_name: 'Juniper Square', estimator_id: 'me', account_manager_id: null,
  bid_date_sent: null, working_board_archived_at: null, twin_source_bid_id: null, adopted_into_bid_id: null,
}
const before: BidLabels = { bid_id: 'a', revision: 'one', reviewed: false, category: 'Veterinary', work: null,
  seed: [{ state: 'clear', v: 'Veterinary', e: [['Bid name', 'Veterinary', 0, false]] },
    { state: 'conflict', v: 'New', e: [['Sheet title', 'New', 2, false], ['Bid name', 'Remodel', 0, false]] }] }
const save = vi.fn(async () => {})
const refresh = vi.fn(async () => {})
function mount() {
  const bids = [sample, { ...sample, id: 'b', project_name: 'Garden Corner', estimator_id: null },
    { ...sample, id: 'c', project_name: 'ZZ Example' }, { ...sample, id: 'd', twin_source_bid_id: 'a' },
    { ...sample, id: 'e', adopted_into_bid_id: 'a' }, { ...sample, id: 'f', project_name: 'Other trade' }]
  const labels = { rows: new Map([['a', before]]), refresh, save }
  render(<PlumbingHistoryContext.Provider value={{ history: null, failed: false, retry: vi.fn(), labels }}>
    <BidLabelDesk bids={bids} comparisons={new Map(bids.slice(0, 5).map(b => [b.id, null]))}>
      <ReviewLabels />{bids.map(b => <BidLabelLine key={b.id} bid={b} />)}
    </BidLabelDesk>
  </PlumbingHistoryContext.Provider>)
}
beforeEach(() => {
  auth.readOnly = false
  vi.clearAllMocks()
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false }
})
afterEach(cleanup)
describe('Plumbing label review', () => {
  it('includes missing project values, excludes copies and other trades, and keeps suggestions separate', async () => {
    mount()
    expect(screen.getAllByText('+ Work')).toHaveLength(2)
    fireEvent.click(screen.getByText(/Needs labels/))
    expect(screen.queryByText(/Garden Corner/)).toBeNull()
    fireEvent.click(screen.getByText(/Unassigned · 1/))
    expect(screen.getByText(/Garden Corner/)).toBeTruthy()
    fireEvent.click(screen.getByText(/Mine · 1/))
    fireEvent.click(screen.getByText(/Juniper Square/))
    expect(screen.getByText(/Sheet title p. 2/)).toBeTruthy()
    expect((screen.getByLabelText('Work') as HTMLSelectElement).value).toBe('')
    fireEvent.click(screen.getByRole('button', { name: 'Remodel' }))
    fireEvent.click(screen.getByText('Save & next'))
    await waitFor(() => expect(save).toHaveBeenCalledWith('a', before, 'Veterinary', 'Remodel'))
  })
  it('hides edits from a read-only viewer', () => {
    auth.readOnly = true
    mount()
    fireEvent.click(screen.getByText('Veterinary'))
    expect(screen.queryByText('Save partial')).toBeNull()
    expect(screen.getByText(/View only/)).toBeTruthy()
  })
  it('refreshes a rejected save and leaves the editor open', async () => {
    save.mockRejectedValueOnce(Error('stale'))
    mount()
    fireEvent.click(screen.getByText('Veterinary'))
    fireEvent.click(screen.getByText('Save partial'))
    expect(await screen.findByText(/Could not save/)).toBeTruthy()
    expect(refresh).toHaveBeenCalledOnce()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })
})
