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
