// @vitest-environment jsdom
import { fireEvent, render, screen, cleanup } from '@testing-library/react'
import { afterEach, describe, it, vi, expect } from 'vitest'
import { EstimateHistory } from './EstimateHistory'
import { savePriceDecision } from '../../hooks/usePriceDecisions'
import type { DecisionInput } from '../../lib/bids/priceDecisions'
const user = vi.hoisted(() => ({ role: 'estimator', readOnly: false }))
vi.mock('../../hooks/useAuth', () => ({ useOptionalAuth: () => user }))
vi.mock('../../hooks/usePriceDecisions', () => ({
  decisionsForBid: vi.fn(async () => []),
  historyForBid: vi.fn(async () => ({ partial: false, sends: [], best: null, robots: [] })),
  savePriceDecision: vi.fn(async (input: DecisionInput) => ({
    ...input,
    id: '1',
    recorded_at: '2026-11-10T13:00:00Z',
  })),
}))
const bid = { id: 'bid', bid_number: '100', bid_date_sent: null, bid_value: null }
const price = { id: 'price', bid_id: 'bid', bid_version_id: null, name: 'First price', is_robot: false }
const props = { bid, price, grid: 10000, context: 'pricing' as const }
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  user.role = 'estimator'
  user.readOnly = false
})
describe('estimate history', () => {
  it('saves a separate strategy and only previews the target on request', async () => {
    const preview = vi.fn()
    render(<EstimateHistory {...props} onPreview={preview} />)
    fireEvent.click(screen.getByRole('button', { name: /Estimate history/ }))
    await screen.findByText(/No saved strategy/)
    fireEvent.click(screen.getByText('Pricing strategy'))
    fireEvent.change(screen.getByRole('combobox', { name: 'Adjust by' }), { target: { value: 'Percent' } })
    fireEvent.change(screen.getByLabelText('Change (%)'), { target: { value: '12.5' } })
    fireEvent.change(screen.getByRole('combobox', { name: 'Strategy' }), { target: { value: 'Risk premium' } })
    fireEvent.click(screen.getByText('Save strategy'))
    await screen.findByText('Saved to history')
    expect(savePriceDecision).toHaveBeenCalledWith(
      expect.objectContaining({
        strategy: 'Risk premium',
        grid_amount: 10000,
        target_amount: 11250,
        pricing_id: price.id,
      }),
    )
    expect(preview).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText('Preview in Solver'))
    expect(preview).toHaveBeenCalledWith(11250)
  })
  it('keeps the sent price locked until an explicit revisit', async () => {
    const reopen = vi.fn()
    render(<EstimateHistory {...props} locked onRevisit={reopen} />)
    fireEvent.click(screen.getByRole('button', { name: /Estimate history/ }))
    await screen.findByText('Submitted prices')
    expect((screen.getByText('Pricing strategy') as HTMLButtonElement).disabled).toBe(true)
    expect(reopen).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText('Revisit bid'))
    expect(reopen).toHaveBeenCalledOnce()
    expect(savePriceDecision).not.toHaveBeenCalled()
  })
  it('keeps private history away from other roles and sister shells', () => {
    user.role = 'superintendent'
    const { rerender, container } = render(<EstimateHistory {...props} />)
    expect(container.children).toHaveLength(0)
    user.role = 'estimator'
    rerender(<EstimateHistory {...props} bid={{ ...bid, twin_source_bid_id: 'parent' }} />)
    expect(container.children).toHaveLength(0)
  })
})
