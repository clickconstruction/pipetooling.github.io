// @vitest-environment jsdom
/**
 * Render smokes for the Bids change-order form's cost lines: a row shows its worked-out amount,
 * typing is cleaned as it goes (a credit keeps its minus), Add puts a blank row under the others
 * and × takes one row away and leaves the rest.
 */
import { describe, expect, it } from 'vitest'
import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { BidChangeOrderCostLines } from './BidChangeOrderCostLines'
import type { ChangeOrderCostLine } from '../../lib/bidDocuments/changeOrderLines'

function Harness({ initial }: { initial: ChangeOrderCostLine[] }) {
  const [lines, setLines] = useState(initial)
  return <BidChangeOrderCostLines lines={lines} onChange={setLines} />
}

describe('BidChangeOrderCostLines', () => {
  it('with no lines it offers the first one and says what a line does', () => {
    render(<Harness initial={[]} />)
    expect(screen.getByText(/Each one becomes its own cost line on the draft/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Add a cost line' }))
    expect(screen.getByLabelText('Item, cost line 1')).toBeTruthy()
  })

  it('a row works out its amount as it is typed, and a credit keeps its minus', () => {
    render(<Harness initial={[{ id: '1', item: '', quantity: '', unitPrice: '' }]} />)
    expect(screen.getByLabelText('Amount, cost line 1').textContent).toBe('—')
    fireEvent.change(screen.getByLabelText('Quantity, cost line 1'), { target: { value: '2 ea' } })
    fireEvent.change(screen.getByLabelText('Unit price, cost line 1'), { target: { value: '$15,617' } })
    expect((screen.getByLabelText('Quantity, cost line 1') as HTMLInputElement).value).toBe('2')
    expect(screen.getByLabelText('Amount, cost line 1').textContent).toBe('$31,234.00')
    fireEvent.change(screen.getByLabelText('Unit price, cost line 1'), { target: { value: '-390' } })
    expect(screen.getByLabelText('Amount, cost line 1').textContent).toBe('−$780.00')
  })

  it('× removes its own row and leaves the others', () => {
    render(
      <Harness
        initial={[
          { id: '1', item: 'Tank', quantity: '', unitPrice: '100' },
          { id: '2', item: 'Freight', quantity: '', unitPrice: '50' },
        ]}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Remove cost line 1' }))
    expect((screen.getByLabelText('Item, cost line 1') as HTMLInputElement).value).toBe('Freight')
    expect(screen.queryByLabelText('Item, cost line 2')).toBeNull()
  })

  it('an item named with no price reads To be priced, and a price takes the words away', () => {
    render(<Harness initial={[{ id: '1', item: 'Larger excavator', quantity: '', unitPrice: '' }]} />)
    expect(screen.getByLabelText('Amount, cost line 1').textContent).toBe('To be priced')
    fireEvent.change(screen.getByLabelText('Unit price, cost line 1'), { target: { value: '4000' } })
    expect(screen.getByLabelText('Amount, cost line 1').textContent).toBe('$4,000.00')
  })
})
