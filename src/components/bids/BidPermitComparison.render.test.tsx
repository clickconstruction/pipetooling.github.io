// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { BidPermitComparison } from './BidPermitComparison'

afterEach(cleanup)
const basis = { declared: 500000, city: 'San Antonio', number: 'A123', day: null, stage: 'issued', confirmed: false }

it('opens a board comparison and uses the current price on re-render', () => {
  const view = renderWithProviders(<BidPermitComparison label="Board" basis={basis} amount={20550} />)
  expect(screen.getByText('4.11%')).toBeTruthy()
  fireEvent.click(screen.getByText(/Verify match/))
  expect(view.container.textContent).toContain('$20,000')
  view.rerender(<BidPermitComparison label="Live pricing" basis={basis} amount={25000} />)
  expect(screen.getByText('5.00%')).toBeTruthy()
})
it('clears a temporary value between letters and hides ineligible bids', () => {
  const view = renderWithProviders(<BidPermitComparison key="a" label="Letter" basis={null} amount={20000} />)
  fireEvent.click(screen.getByText(/Compare to/))
  const input = screen.getByLabelText(/Declared value/)
  fireEvent.change(input, { target: { value: '5,00' } })
  expect(screen.queryByText('4.00%')).toBeNull()
  fireEvent.change(input, { target: { value: '500,000' } })
  expect(screen.getByText('4.00%')).toBeTruthy()
  view.rerender(<BidPermitComparison key="b" label="Letter" basis={null} amount={20000} />)
  expect(screen.queryByText('4.00%')).toBeNull()
  view.rerender(<BidPermitComparison label="Letter" amount={20000} />)
  expect(view.container.textContent).toBe('')
})

import { PlumbingHistoryContext } from '../../hooks/usePlumbingHistory'
import { buildHistory } from '../../lib/research/plumbingHistory'

it('shows reviewed sources, rerenders prices, narrows peers and never includes the open bid', () => {
  const jobs = ['a', 'b', 'c'].map((id, i) => ({ id, bid_number: null, address: null, project_name: 'Office',
    bid_date_sent: '2026-03-01', bid_value: [10000, 4000, 9000][i]!, outcome: i === 2 ? 'lost' : 'won', loss_category: i === 2 ? 'gc_lost' : null }))
  const history = buildHistory(jobs, new Map(jobs.map(j => [j.id, null])), new Map(), jobs.map(j => ({
    id: j.id, category: 'Office & banking', work: 'New', number: 'office-' + j.id, declared: 100000, source: j.id === 'b' ? 'Issued' : 'State estimate',
  })))
  const draw = (amount: number) => <PlumbingHistoryContext.Provider value={{ history, failed: false, retry: () => {} }}>
    <BidPermitComparison bidId="a" label="Live pricing" basis={null} amount={amount} />
  </PlumbingHistoryContext.Provider>
  const view = renderWithProviders(draw(10000))
  expect(view.container.textContent).toContain('State estimate')
  expect(view.container.textContent).toContain('Ours 6.00 pts above')
  view.rerender(draw(3000))
  expect(view.container.textContent).toContain('Ours 1.00 pts below')
  fireEvent.click(screen.getByLabelText('Skip GC losses'))
  expect(view.container.textContent).toContain('Lost · 0 bids')
  fireEvent.click(screen.getByText('Reset'))
  expect(view.container.textContent).toContain('Lost · 1 bid')
  fireEvent.click(screen.getByLabelText('Issued permits only'))
  expect(view.container.textContent).toContain('Lost · 0 bids')
  fireEvent.change(screen.getByLabelText('Work'), { target: { value: 'Remodel' } })
  expect(view.container.textContent).toContain('Change the filters')
  fireEvent.click(screen.getByText('Show all'))
  expect(view.container.textContent).toContain('Won · 1 bid')
})
