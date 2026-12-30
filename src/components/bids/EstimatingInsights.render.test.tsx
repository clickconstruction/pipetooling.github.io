// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { fireEvent, screen, render, cleanup, waitFor } from '@testing-library/react'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { PlumbingHistoryContext } from '../../hooks/usePlumbingHistory'
import { insightRows } from '../../lib/research/estimatingInsights'
import { BidComparison } from './EstimatingInsights'
vi.mock('../../lib/supabase', () => ({ supabase: {} }))
vi.mock('../../hooks/useAuth', () => ({ useOptionalAuth: () => ({ user: { id: 'test' }, role: 'estimator' }) }))
vi.mock('../map/PinsMapFrame', () => ({ PinsMapFrame: () => null }))
afterEach(cleanup)
function mount(estimator_id: string) {
  const bid = { id: 'one', project_name: 'Juniper Center', bid_value: 84000, estimator_id } as BidWithBuilder
  const rows = insightRows([bid], new Map([['one', null]]), new Map(), null)
  const save = vi.fn(async () => {})
  render(
    <PlumbingHistoryContext.Provider
      value={{
        failed: false,
        history: null,
        retry: vi.fn(),
        references: { rows: new Map(), refresh: vi.fn(), save },
      }}
    >
      <BidComparison rows={rows} row={rows[0]!} edit={vi.fn()} explore={vi.fn()} />
    </PlumbingHistoryContext.Provider>,
  )
  return save
}
it('records an explicit source and requires another check after an amount edit', async () => {
  const save = mount('test')
  fireEvent.click(screen.getByText('+ Project value'))
  const amount = screen.getByLabelText(/Whole project/)
  fireEvent.change(amount, { target: { value: '1900000' } })
  fireEvent.change(screen.getByLabelText(/Record or estimate/), { target: { value: 'EX-17' } })
  const box = screen.getByRole('checkbox') as HTMLInputElement
  fireEvent.click(box)
  fireEvent.change(amount, { target: { value: '2,000,000' } })
  expect(box.checked).toBe(false)
  fireEvent.click(box)
  fireEvent.click(screen.getByText('Save value'))
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith('one', undefined, {
      reference: 'EX-17',
      verified: true,
      source: 'Issued',
      declared: 2000000,
    }),
  )
})
it('keeps another estimator’s source read only', () => {
  mount('other')
  expect(screen.queryByText('+ Project value')).toBeNull()
})
