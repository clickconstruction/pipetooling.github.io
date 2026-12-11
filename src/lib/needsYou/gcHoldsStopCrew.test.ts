import { describe, expect, it } from 'vitest'
import { gcHoldsStopCrewDetail, gcHoldsStopCrewTitle } from './gcHoldsStopCrew'

/**
 * The Needs you line's title is true on every day of a hold (finding 1101, punch list #507). `daysLeft` counts from
 * today to the held work's planned start: above zero is ahead, zero is today, below zero has passed.
 */
describe('gcHoldsStopCrewTitle: about to, or has stopped (finding 1101)', () => {
  it('says about to while the start day is ahead or is today', () => {
    expect(gcHoldsStopCrewTitle([3])).toBe('An unsigned change order is about to stop a crew')
    expect(gcHoldsStopCrewTitle([0])).toBe('An unsigned change order is about to stop a crew')
    expect(gcHoldsStopCrewTitle([0, 2])).toBe('2 unsigned change orders are about to stop a crew')
  })

  it('says has stopped once the start day has passed', () => {
    expect(gcHoldsStopCrewTitle([-1])).toBe('An unsigned change order has stopped a crew')
    expect(gcHoldsStopCrewTitle([-9, -1, -1])).toBe('3 unsigned change orders have stopped a crew')
  })

  it('says both when some have stopped a crew and some have not yet', () => {
    expect(gcHoldsStopCrewTitle([-1, 0])).toBe('2 unsigned change orders have stopped a crew or are about to')
    expect(gcHoldsStopCrewTitle([-4, -1, 2, 3])).toBe('4 unsigned change orders have stopped a crew or are about to')
  })

  it('never says about to over a second line that says the day has passed', () => {
    for (const d of [-30, -2, -1]) {
      expect(gcHoldsStopCrewTitle([d])).not.toMatch(/about to/)
      expect(gcHoldsStopCrewDetail(d)).toMatch(/was planned to start .* ago\./)
    }
    for (const d of [0, 1, 3]) {
      expect(gcHoldsStopCrewTitle([d])).toMatch(/about to/)
      expect(gcHoldsStopCrewDetail(d)).not.toMatch(/ago\./)
    }
  })
})
