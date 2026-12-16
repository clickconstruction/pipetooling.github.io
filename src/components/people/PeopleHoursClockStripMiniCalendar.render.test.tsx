// @vitest-environment jsdom
/**
 * The eleven days on People → Hours → Week & sessions (finding 969). On a phone the row slides sideways, and it
 * opened at its left end with the chosen day, today, off the right edge. jsdom measures nothing, so the measures
 * here are a 402 point phone's: a day is 56 wide with 6 between, and the row shows 340.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { PeopleHoursClockStripMiniCalendar, buildPeopleHoursClockStripMiniCalendarYmds } from './PeopleHoursClockStripMiniCalendar'

const TODAY = '2026-12-06'
const DAYS = buildPeopleHoursClockStripMiniCalendarYmds(TODAY)
const STEP = 62
const DAY = 56
const SHOWN = 340

const rect = (left: number, width: number) => ({ left, width, right: left + width, top: 0, bottom: 0, height: 0, x: left, y: 0, toJSON: () => ({}) }) as DOMRect
const wasRect = HTMLElement.prototype.getBoundingClientRect
const wasWidth = Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth')

function phoneMeasures() {
  HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    if (this.tagName !== 'BUTTON') return rect(0, SHOWN)
    const i = Array.from(this.parentElement!.querySelectorAll('button')).indexOf(this as HTMLButtonElement)
    const slid = (this.closest('[data-testid="people-hours-mini-calendar"]') as HTMLElement).scrollLeft
    return rect(i * STEP - slid, DAY)
  }
  Object.defineProperty(Element.prototype, 'clientWidth', { configurable: true, get: () => SHOWN })
}

afterEach(() => {
  cleanup()
  HTMLElement.prototype.getBoundingClientRect = wasRect
  if (wasWidth) Object.defineProperty(Element.prototype, 'clientWidth', wasWidth)
})

const draw = (selectedYmd: string) => (
  <PeopleHoursClockStripMiniCalendar miniCalendarYmds={DAYS} todayDenver={TODAY} selectedYmd={selectedYmd} onSelectYmd={() => {}} pendingUnapprovedCountByWorkDate={{}} countsLoading={false} narrowViewport640 />
)

describe('the eleven days on a phone · the chosen day is in view (finding 969)', () => {
  it('opens slid to today, the last day, seen whole at the row’s right end', () => {
    phoneMeasures()
    render(draw(TODAY))
    // Today is the eleventh press: it starts at 620 and ends at 676, so the row slides 676 - 340.
    expect(screen.getByTestId('people-hours-mini-calendar').scrollLeft).toBe(10 * STEP + DAY - SHOWN)
  })

  it('follows the chosen day back, and leaves the row alone while the day is still seen', () => {
    phoneMeasures()
    const view = render(draw(TODAY))
    const row = screen.getByTestId('people-hours-mini-calendar')
    const opened = row.scrollLeft
    // One day back is still inside the row: nothing moves.
    view.rerender(draw(DAYS[9]!))
    expect(row.scrollLeft).toBe(opened)
    // The first day is off the left end: it comes to the row's start.
    view.rerender(draw(DAYS[0]!))
    expect(row.scrollLeft).toBe(0)
  })

  it('moves nothing for a day older than the row, which has no press in it', () => {
    phoneMeasures()
    render(draw('2026-11-01'))
    expect(screen.getByTestId('people-hours-mini-calendar').scrollLeft).toBe(0)
  })

  it('mounted with no width, inside a segment not shown yet, it slides when the row first has width (969 again, v2.9408)', () => {
    let grew: (() => void) | null = null
    vi.stubGlobal('ResizeObserver', class { constructor(cb: () => void) { grew = cb } observe() {} disconnect() {} })
    // No width yet: nothing is measured and nothing moves.
    Object.defineProperty(Element.prototype, 'clientWidth', { configurable: true, get: () => 0 })
    render(draw(TODAY))
    const row = screen.getByTestId('people-hours-mini-calendar')
    expect(row.scrollLeft).toBe(0)
    // The segment shows: the row has a phone's measures, and the observer's call slides it to today.
    phoneMeasures()
    grew!()
    expect(row.scrollLeft).toBe(10 * STEP + DAY - SHOWN)
    vi.unstubAllGlobals()
  })
})
