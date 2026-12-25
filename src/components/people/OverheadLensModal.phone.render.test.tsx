// @vitest-environment jsdom
/**
 * Render smoke for the Overhead lens window on a phone (punch list #520, PR 4). Each week's sum lived in the bar's
 * SVG title, which a touch cannot read: a tap on a week now says it under the chart. Every figure here is made up.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { OverheadLensModal } from './OverheadLensModal'
import { buildOverheadLensSeries } from '../../lib/overheadLensSeries'
import type { OverheadLensDetail } from '../../lib/overheadLensDetail'
import { stubPhoneWidth } from '../../test/phoneWidth'

// Four weeks ending Dec 19. The last week's pool is $700 over 35 field hours, which is $20.00 an hour.
const days = Array.from({ length: 28 }, (_, i) => `2026-${i < 9 ? '11' : '12'}-${String(i < 9 ? 22 + i : i - 8).padStart(2, '0')}`)
const series = buildOverheadLensSeries({
  poolUsdByDay: new Map(days.map((d) => [d, 100])),
  denominatorByDay: new Map(days.map((d) => [d, 5])),
  startYmd: days[0]!,
  endYmd: days[27]!,
})
const detail: OverheadLensDetail = { series: { A: series, B: series, C: series }, denominators: { fieldHours: 140, invoicedRevenueUsd: 0, fieldLaborUsd: 0 }, pendingFieldHours: 0, overlapSessions: 0 }
const win = () =>
  render(<OverheadLensModal lens="A" windowLabel="Nov 22 to Dec 19" pool={{ officeLaborUsd: 2000, bidLaborUsd: 500, officePartsUsd: 300, totalUsd: 2800 }} rates={{ A: 20, B: null, C: null }} detail={detail} onClose={() => {}} />)
const chart = () => document.querySelector('svg[role="img"]') as SVGSVGElement
const week = () => document.querySelector('[data-lens-week]')?.textContent?.replace(/\s+/g, ' ') ?? null
/** The chart 300 px wide at the screen's left edge. Its plot runs from 52 to 750 of 760 units, in four bars. */
const tapWeek = (i: number) => {
  chart().getBoundingClientRect = () => ({ left: 0, width: 300, top: 0, height: 71, right: 300, bottom: 71, x: 0, y: 0, toJSON: () => ({}) })
  fireEvent.click(chart(), { clientX: ((52 + (i + 0.5) * ((760 - 52 - 10) / 4)) / 760) * 300 })
}

afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
})

describe('The Overhead lens window', () => {
  it('on a phone, says a tap will show a week, then shows the tapped week’s sum under the chart', () => {
    stubPhoneWidth(true)
    win()
    expect(series.weeks).toHaveLength(4)
    expect(week()).toBeNull()
    expect(screen.getByText('Tap a week to see its sum.')).toBeTruthy()
    tapWeek(3)
    expect(week()).toBe('Dec 13 – Dec 19: $700 ÷ 35 hr = $20.00/hr')
    expect(screen.queryByText('Tap a week to see its sum.')).toBeNull()
    expect(chart().querySelectorAll('g[data-picked]')).toHaveLength(1)
    // Another week takes its place, and a second tap on the same week puts the line away.
    tapWeek(0)
    expect(week()).toContain('Nov 22 – Nov 28')
    tapWeek(0)
    expect(week()).toBeNull()
  })

  it('lets a column go under 300 px, so the window fits a small phone', () => {
    stubPhoneWidth(true)
    win()
    const grids = [...document.querySelectorAll<HTMLElement>('div')].filter((d) => d.style.gridTemplateColumns.includes('auto-fit'))
    expect(grids).toHaveLength(2)
    for (const g of grids) expect(g.style.gridTemplateColumns).toBe('repeat(auto-fit, minmax(min(300px, 100%), 1fr))')
  })

  it('at a desk draws no hint, keeps each bar’s hover, and a click still shows the week', () => {
    win()
    expect(screen.queryByText('Tap a week to see its sum.')).toBeNull()
    expect(week()).toBeNull()
    expect(chart().querySelectorAll('title')).toHaveLength(4)
    expect(chart().querySelector('title')!.textContent).toContain('Nov 22 – Nov 28')
    tapWeek(3)
    expect(week()).toBe('Dec 13 – Dec 19: $700 ÷ 35 hr = $20.00/hr')
  })
})
