// @vitest-environment jsdom
/**
 * Render smoke for the Overhead pool chart on a phone (punch list #520, PR 4). Ninety bars stand about 3 px wide
 * there and the readout followed a mouse. A phone picks a day with a thumb: a tap or a drag on the chart, or a step
 * under it, and the doors a desk has on the bar are presses under the chart. Every figure here is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { OverheadPoolTrendCard } from './OverheadPoolTrendCard'
import { buildOverheadPoolTrend } from '../../lib/overheadPoolTrend'
import { buildOverheadPoolDayIndex } from '../../lib/overheadPoolDayLines'
import { stubPhoneWidth } from '../../test/phoneWidth'

// Ninety days ending Dec 20. The newest day has office labor alone, and Dec 10 has all three kinds.
const trend = buildOverheadPoolTrend({
  laborDays: [
    { work_date: '2026-12-20', officeLaborUsd: 300, bidLaborUsd: 0 },
    { work_date: '2026-12-10', officeLaborUsd: 200, bidLaborUsd: 150 },
  ],
  partsUsdByDay: new Map([['2026-12-10', 75]]),
  startYmd: '2026-09-22',
  endYmd: '2026-12-20',
})
const dayIndex = buildOverheadPoolDayIndex({ labor: [], parts: [], bucketByTxId: new Map(), ymds: trend.days.map((d) => d.ymd) })
const onOpenDay = vi.fn()
const card = () => render(<OverheadPoolTrendCard trend={trend} loading={false} windowLabel="Sep 22 to Dec 20" dayIndex={dayIndex} onOpenDay={onOpenDay} />)
const chart = () => document.querySelector('svg[role="img"]') as SVGSVGElement
const status = () => screen.getByRole('status').textContent?.replace(/\s+/g, ' ') ?? ''
/** The chart as a 375 px phone draws it: 343 px wide, 16 px in from the left. */
const onAPhoneScreen = () => {
  chart().getBoundingClientRect = () => ({ left: 16, width: 343, top: 0, height: 65, right: 359, bottom: 65, x: 16, y: 0, toJSON: () => ({}) })
}
/** The middle of one day's bar, in the screen's own pixels. */
const barX = (i: number) => 16 + ((46 + (i + 0.5) * ((900 - 46 - 8) / 90)) / 900) * 343

afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
  onOpenDay.mockClear()
})

describe('The Overhead pool chart on a phone', () => {
  it('opens on the newest day, with no bar a door of its own', () => {
    stubPhoneWidth(true)
    card()
    expect(trend.days).toHaveLength(90)
    expect(status()).toContain('Sun, Dec 20 · $300')
    expect(chart().querySelectorAll('g[role="button"]')).toHaveLength(0)
    expect(chart().querySelectorAll('g[data-picked]')).toHaveLength(1)
    expect(screen.getByText('Tap the chart, or drag a finger across it, to pick a day.')).toBeTruthy()
  })

  it('picks the day under a tap, wherever on the chart’s height the finger lands', () => {
    stubPhoneWidth(true)
    card()
    onAPhoneScreen()
    fireEvent.click(chart(), { clientX: barX(79) })
    expect(status()).toContain('Thu, Dec 10 · $425')
    // A touch off the chart's left edge picks the first day.
    fireEvent.click(chart(), { clientX: 2 })
    expect(status()).toContain('Tue, Sep 22 · $0')
  })

  it('steps a day at a time with presses a fingertip square, and stops at the newest day', () => {
    stubPhoneWidth(true)
    card()
    const before = screen.getByRole('button', { name: 'The day before' }) as HTMLButtonElement
    const after = screen.getByRole('button', { name: 'The day after' }) as HTMLButtonElement
    expect(before.style.height).toBe('44px')
    expect(before.style.width).toBe('44px')
    expect(after.disabled).toBe(true)
    fireEvent.click(before)
    expect(status()).toContain('Sat, Dec 19 · $0')
    expect(after.disabled).toBe(false)
    fireEvent.click(after)
    expect(status()).toContain('Sun, Dec 20 · $300')
  })

  it('opens a colour’s lines or the whole day from presses under the chart', () => {
    stubPhoneWidth(true)
    card()
    onAPhoneScreen()
    fireEvent.click(chart(), { clientX: barX(79) })
    const bid = screen.getByRole('button', { name: 'Bid labor $150, open its lines' })
    expect(bid.style.minHeight).toBe('44px')
    fireEvent.click(bid)
    expect(onOpenDay).toHaveBeenLastCalledWith('2026-12-10', 'bid')
    fireEvent.click(screen.getByRole('button', { name: 'Office parts $75, open its lines' }))
    expect(onOpenDay).toHaveBeenLastCalledWith('2026-12-10', 'parts')
    fireEvent.click(screen.getByRole('button', { name: 'Open the whole day' }))
    expect(onOpenDay).toHaveBeenLastCalledWith('2026-12-10', 'day')
    // A colour with nothing in it that day is a figure, and no door.
    fireEvent.click(screen.getByRole('button', { name: 'The day after' }))
    expect(screen.queryByRole('button', { name: /Bid labor .* open its lines/ })).toBeNull()
  })

  it('is as it was at a desk: every bar a door, and no picker under the chart', () => {
    card()
    expect(chart().querySelectorAll('g[role="button"]')).toHaveLength(90)
    expect(document.querySelector('[data-pool-day-picker]')).toBeNull()
    expect(screen.queryByRole('button', { name: 'The day before' })).toBeNull()
    expect(screen.getByText(/Click any bar to see what is in it\./)).toBeTruthy()
    // A tap on the chart's own surface picks nothing there: the bar under the mouse is the door.
    fireEvent.click(chart(), { clientX: 100 })
    expect(chart().querySelectorAll('g[data-picked]')).toHaveLength(0)
  })
})
