// @vitest-environment jsdom
/**
 * *Can't be scored* (team scorecard, punch list #360, PR 2): the Bid Board's chip and the line on the
 * Pricing workbench, its send window and the Cover Letter's Mark sent. A bid on the desk gets the door
 * to the tab that mends it, Labor for hours and Takeoffs for a takeoff cost; a bid that went out only says so.
 */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import BidScoreHoldChip from './BidScoreHoldChip'
import BidScoreHoldLine from './BidScoreHoldLine'
import { bidScoreReadiness, laborCompleteness } from '../../lib/scorecard/scoreReadiness'

const row = (h: number) => ({ kind: 'fixture', rough_in_hrs_per_unit: h, top_out_hrs_per_unit: 0, trim_set_hrs_per_unit: 0 })
/** Every row has hours, and part of the price sits on rows with no takeoff cost (finding 1068's hold). */
const takeoffHold = () => {
  const r = bidScoreReadiness({ pricedRevenueUsd: 21000, pricedCostUsd: 9000, pricedUncostedUsd: 700, labor: laborCompleteness([row(1), row(2)], 80), sent: false })
  if (r.kind !== 'hold' || r.reason !== 'uncosted') throw new Error('expected the takeoff hold')
  return r
}
const holdOf = (sent: boolean) => {
  const r = bidScoreReadiness({ pricedRevenueUsd: 21000, pricedCostUsd: 9000, pricedUncostedUsd: 0, labor: laborCompleteness([row(1), row(0), row(0)], 80), sent })
  if (r.kind !== 'hold') throw new Error('expected a hold')
  return r
}

describe('BidScoreHoldChip', () => {
  it('on a bid still on the desk: a press that opens Labor and does not open the row', () => {
    const onOpenDoor = vi.fn()
    const onRow = vi.fn()
    render(
      <div onClick={onRow}>
        <BidScoreHoldChip hold={holdOf(false)} onOpenDoor={onOpenDoor} />
      </div>,
    )
    const chip = screen.getByTestId('bid-score-hold-chip')
    expect(chip.tagName).toBe('BUTTON')
    expect(chip.textContent).toBe('Can’t be scored')
    expect(chip.getAttribute('title')).toBe('Labor not estimated: 1 of 3 rows has hours. The cost has little or no labor in it, so this bid cannot be scored. Fill the hours on the Labor tab before it goes out.')
    fireEvent.click(chip)
    expect(onOpenDoor).toHaveBeenCalledTimes(1)
    expect(onOpenDoor).toHaveBeenCalledWith('labor')
    expect(onRow).not.toHaveBeenCalled()
  })
  it('on a bid that went out: words only', () => {
    render(<BidScoreHoldChip hold={holdOf(true)} onOpenDoor={null} />)
    const chip = screen.getByTestId('bid-score-hold-chip')
    expect(chip.tagName).toBe('SPAN')
    expect(chip.getAttribute('title')).toContain('Its margin was kept when it was sent.')
  })
  it('a hold for a takeoff cost opens Takeoffs, and says so to a reader', () => {
    const onOpenDoor = vi.fn()
    render(<BidScoreHoldChip hold={takeoffHold()} onOpenDoor={onOpenDoor} />)
    const chip = screen.getByTestId('bid-score-hold-chip')
    expect(chip.getAttribute('aria-label')).toBe('Can’t be scored. $700 of the price is on rows with no takeoff cost, so the margin is partial and this bid cannot be scored. Give every priced row a takeoff cost before it goes out. Open Takeoffs.')
    fireEvent.click(chip)
    expect(onOpenDoor).toHaveBeenCalledWith('takeoffs')
  })
  it('nothing held, nothing drawn', () => {
    const { container } = render(<BidScoreHoldChip hold={null} />)
    expect(container.textContent).toBe('')
  })
})

describe('BidScoreHoldLine', () => {
  it('says the reason and the fix, with the door to Labor', () => {
    const onOpenDoor = vi.fn()
    render(<BidScoreHoldLine hold={holdOf(false)} onOpenDoor={onOpenDoor} />)
    expect(screen.getByTestId('bid-score-hold-line').textContent).toBe('Can’t be scored.Labor not estimated: 1 of 3 rows has hours. The cost has little or no labor in it, so this bid cannot be scored. Fill the hours on the Labor tab before it goes out.Open Labor')
    fireEvent.click(screen.getByRole('button', { name: 'Open Labor' }))
    expect(onOpenDoor).toHaveBeenCalledTimes(1)
    expect(onOpenDoor).toHaveBeenCalledWith('labor')
  })
  it('a hold for a takeoff cost offers Open Takeoffs, never Open Labor', () => {
    const onOpenDoor = vi.fn()
    render(<BidScoreHoldLine hold={takeoffHold()} onOpenDoor={onOpenDoor} />)
    expect(screen.getByTestId('bid-score-hold-line').textContent).toBe('Can’t be scored.$700 of the price is on rows with no takeoff cost, so the margin is partial and this bid cannot be scored. Give every priced row a takeoff cost before it goes out.Open Takeoffs')
    expect(screen.queryByRole('button', { name: 'Open Labor' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Open Takeoffs' }))
    expect(onOpenDoor).toHaveBeenCalledWith('takeoffs')
  })
  it('no door where there is none to offer, and no line with nothing held', () => {
    const { container, rerender } = render(<BidScoreHoldLine hold={holdOf(false)} />)
    expect(screen.queryByRole('button')).toBeNull()
    rerender(<BidScoreHoldLine hold={null} />)
    expect(container.textContent).toBe('')
  })
})
