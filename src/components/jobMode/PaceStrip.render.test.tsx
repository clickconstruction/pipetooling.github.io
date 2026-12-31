// @vitest-environment jsdom
/**
 * Render smoke for the pace strip (punch list #242, PR 1): the real days as presses, the
 * stages as pieces with a bar where each ends and the bar's card on hover, the expected
 * hours as a mark only when short of the budget, the chip and the legend.
 */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'

import { PaceStrip } from './PaceStrip'
import { superintendentLine } from '../../lib/jobs/superintendentLine'

const days = [
  { ymd: '2026-10-20', hours: 24 },
  { ymd: '2026-10-21', hours: 24 },
  { ymd: '2026-10-22', hours: 32 },
]
const stages = [
  { name: 'Rough In', hours: 56, laborUsd: 2538, pctDone: 40 },
  { name: 'Top Out', hours: 84, laborUsd: 3800, pctDone: null },
  { name: 'Trim Set', hours: 60, laborUsd: 2700, pctDone: null },
]
// 60% done on 80 of 200 h: ahead.
const line = superintendentLine({ pctDone: 60, hoursUsed: 80, hoursBudget: 200, budgetSource: 'bid', money: { spentUsd: 50, budgetUsd: 100 }, plannedFinishYmd: null, checklist: { answered: 0, asked: 0 }, certifiedPct: null, laborDays: days })

describe('PaceStrip', () => {
  it('draws each real day as a press, the stages as pieces with an end bar each, and the legend', () => {
    const onDay = vi.fn()
    render(<PaceStrip line={line} hoursBudget={200} days={days} stages={stages} targetHours={150} onDay={onDay} />)
    expect(screen.getAllByTestId('pace-day')).toHaveLength(3)
    expect(screen.getAllByTestId('pace-stage')).toHaveLength(3)
    // A bar where each stage ends, none after the last.
    expect(screen.getAllByTestId('pace-stage-end')).toHaveLength(2)
    expect(screen.getByTitle('expected 150 h')).toBeTruthy()
    expect(screen.getByText('+2 d')).toBeTruthy()
    expect(screen.getByText(/done 60%/)).toBeTruthy()
    expect(screen.getByText(/hours 40% · 3 days, tap one/)).toBeTruthy()
    // The count is a press since punch list #397 PR 5: a phone cannot hover, so it lists the stages instead.
    expect(screen.getByTestId('pace-stage-list-press').textContent).toBe('3 stages ▾')
    expect(screen.queryByTestId('pace-stage-list')).toBeNull()
    expect(screen.getByText(/money 50%/)).toBeTruthy()
    fireEvent.click(screen.getAllByTestId('pace-day')[2]!)
    expect(onDay).toHaveBeenCalledWith('2026-10-22')
  })

  it('opens the stage\'s card off the cursor at its end bar', () => {
    render(<PaceStrip line={line} hoursBudget={200} days={days} stages={stages} />)
    expect(screen.queryByTestId('stage-end-card')).toBeNull()
    fireEvent.mouseEnter(screen.getAllByTestId('pace-stage-end')[0]!, { clientX: 100, clientY: 100 })
    const card = screen.getByTestId('stage-end-card')
    expect(card.textContent).toContain('End of Rough In')
    expect(card.textContent).toContain('stage 1 of 3')
    expect(card.textContent).toContain('Budget to reach here')
    expect(card.textContent).toContain('56 h · $2,538')
    // 80 h in by Oct 22 passed the 56 h mark on Oct 22 (24 + 24 + 32).
    expect(card.textContent).toContain('The crew passed here on Oct 22, 80 h in.')
    fireEvent.mouseLeave(screen.getAllByTestId('pace-stage-end')[0]!)
    expect(screen.queryByTestId('stage-end-card')).toBeNull()
  })

  it('draws the expected hours only when they are short of the budget, and no dividers under two stages', () => {
    const { rerender } = render(<PaceStrip line={line} hoursBudget={200} days={days} targetHours={200} stages={[stages[0]!]} />)
    expect(screen.queryByTitle('expected 200 h')).toBeNull()
    expect(screen.queryAllByTestId('pace-stage')).toHaveLength(0)
    rerender(<PaceStrip line={line} hoursBudget={200} days={days} targetHours={120} stages={stages} stageWords />)
    expect(screen.getByTitle('expected 120 h')).toBeTruthy()
    // The large view names each stage under its piece.
    expect(screen.getByTestId('pace-stage-words').textContent).toContain('Rough In')
    expect(screen.getByTestId('pace-stage-words').textContent).toContain('40%')
  })

  it('gives money ahead the wider side of the actual mark, including a shorter target', () => {
    const warning = superintendentLine({
      pctDone: 71, hoursUsed: 92, hoursBudget: 100, budgetSource: 'bid',
      money: { spentUsd: 95, budgetUsd: 100 }, plannedFinishYmd: null,
      checklist: { answered: 0, asked: 0 }, certifiedPct: null,
    })
    const { rerender } = render(<PaceStrip line={warning} hoursBudget={100} />)
    const label = screen.getByText('money ahead')
    expect(label.style.right).toBe('calc(29% + 8px)')
    expect(label.style.left).toBe('')
    rerender(<PaceStrip line={warning} hoursBudget={100} targetHours={50} />)
    expect(label.style.left).toBe('calc(35.5% + 8px)')
    expect(label.style.right).toBe('')
  })

  it('sets the work done on the plan: the budget, the expected hours, or the edge of a track run past it', () => {
    const at = () => screen.getByTestId('pace-done').style.left
    const { unmount } = render(<PaceStrip line={line} hoursBudget={200} days={days} />)
    // 60% of the 200 h budget.
    expect(at()).toBe('calc(60% - 2px)')
    unmount()
    const short = render(<PaceStrip line={line} hoursBudget={200} targetHours={100} days={days} />)
    // 60% of the 100 h expected, on a 200 h track.
    expect(at()).toBe('calc(30% - 2px)')
    short.unmount()
    const over = superintendentLine({ pctDone: 80, hoursUsed: 289, hoursBudget: 47, budgetSource: 'bid', money: null, plannedFinishYmd: null, checklist: { answered: 0, asked: 0 }, certifiedPct: null })
    render(<PaceStrip line={over} hoursBudget={289} targetHours={47} />)
    // 80% of a 47 h budget, on a track as long as the 289 h used: about 13%, not 80%.
    expect(parseFloat(at().replace('calc(', ''))).toBeCloseTo(13, 0)
  })

  it('leaves a touch screen\'s taps to the days: no hover offered, and a stage\'s bar lets the tap through', () => {
    const was = window.matchMedia
    window.matchMedia = ((q: string) => ({ matches: false, media: q })) as unknown as typeof window.matchMedia
    try {
      const onHover = vi.fn()
      render(<PaceStrip line={line} hoursBudget={200} days={days} stages={stages} onDayHover={onHover} />)
      // On a touch screen the count is the way in: a press that lists the stages (punch list #397 PR 5).
      expect(screen.getByTestId('pace-stage-list-press').textContent).toBe('3 stages ▾')
      expect(screen.queryByText(/hover one/)).toBeNull()
      fireEvent.click(screen.getByTestId('pace-stage-list-press'))
      expect(screen.getAllByTestId('pace-stage-list-row')).toHaveLength(3)
      const bar = screen.getAllByTestId('pace-stage-end')[0]! as HTMLElement
      expect(bar.style.pointerEvents).toBe('none')
      fireEvent.mouseEnter(bar)
      expect(screen.queryByTestId('stage-end-card')).toBeNull()
      fireEvent.mouseEnter(screen.getAllByTestId('pace-day')[0]!)
      expect(onHover).not.toHaveBeenCalled()
    } finally {
      window.matchMedia = was
    }
  })

  it('says no days at the crew day when no hour is in', () => {
    const none = superintendentLine({ pctDone: null, hoursUsed: 0, hoursBudget: 200, budgetSource: 'assumed', money: null, plannedFinishYmd: null, checklist: { answered: 0, asked: 0 }, certifiedPct: null })
    render(<PaceStrip line={none} hoursBudget={200} />)
    expect(screen.getByText(/hours 0%/).textContent).not.toMatch(/ d at /)
  })

  it('falls back to one fill with no days and reads the days used at the crew day', () => {
    const plain = superintendentLine({ pctDone: 50, hoursUsed: 100, hoursBudget: 200, budgetSource: 'assumed', money: null, plannedFinishYmd: null, checklist: { answered: 0, asked: 0 }, certifiedPct: null })
    render(<PaceStrip line={plain} hoursBudget={200} />)
    expect(screen.queryAllByTestId('pace-day')).toHaveLength(0)
    expect(screen.getByText('on pace')).toBeTruthy()
    // One day reads in the singular.
    render(<PaceStrip line={plain} hoursBudget={200} days={[{ ymd: '2026-10-20', hours: 100 }]} />)
    expect(screen.getByText(/1 day, tap one/)).toBeTruthy()
    expect(screen.getByText(/hours 50% · 4 d at 24 h\?/)).toBeTruthy()
  })

  it('lists the stages under the legend when the count is pressed, and folds them again (punch list #397 PR 5)', () => {
    render(<PaceStrip line={line} hoursBudget={200} days={days} stages={stages} />)
    fireEvent.click(screen.getByTestId('pace-stage-list-press'))
    expect(screen.getByTestId('pace-stage-list-press').getAttribute('aria-expanded')).toBe('true')
    const rows = screen.getAllByTestId('pace-stage-list-row').map((r) => r.textContent)
    expect(rows).toHaveLength(3)
    for (const r of rows) expect(r).toMatch(/\d+ h(\d+%|not reported)$/)
    fireEvent.click(screen.getByTestId('pace-stage-list-press'))
    expect(screen.queryByTestId('pace-stage-list')).toBeNull()
  })

  it('draws no stage list press when the stages are named under the strip', () => {
    render(<PaceStrip line={line} hoursBudget={200} days={days} stages={stages} stageWords />)
    expect(screen.queryByTestId('pace-stage-list-press')).toBeNull()
  })
})
