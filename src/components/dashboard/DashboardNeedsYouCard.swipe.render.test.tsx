// @vitest-environment jsdom
/**
 * Walk the list's swipe: a swipe across the card looks at the next card or the one before and writes
 * nothing, the ends hold, a move down is a scroll, a swipe that starts on a button never presses it,
 * and the dashes, the count, the chevrons and the arrow keys all move the same card.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { DashboardNeedsYouCard } from './DashboardNeedsYouCard'
import { recordNavClick } from '../../lib/navClickTelemetry'
import type { NeedsYouItem } from '../../lib/dashboardNeedsYou'

vi.mock('../../lib/navClickTelemetry', () => ({ recordNavClick: vi.fn() }))
const phone = { on: true }
vi.mock('../../hooks/useIsMobile', () => ({ useIsMobile: () => phone.on }))

const item = (key: NeedsYouItem['key'], title: string, actionLabel: string): NeedsYouItem => ({ key, severity: 'amber', kicker: 'Checks', title, detail: 'One line of detail.', figure: '4', actionLabel })
const ITEMS: NeedsYouItem[] = [
  item('ar-deposits', 'Allocate 2 bank deposits', 'Match deposits'),
  item('tally-self', '89 purchases need a job', 'Open tally'),
  item('lost-bids', '61 lost bids have no reason recorded', 'Start call mode'),
  item('gc-review-weekly', 'GC review is due today', 'Open GC Review'),
]

const WIDTH = 300
let clock = 1000

/** One pointer event at a known place and time, so the swipe's speed is the test's to say. */
function pointer(el: Element, type: string, x: number, y = 40, ms = 16) {
  clock += ms
  const ev = new window.MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 })
  Object.defineProperty(ev, 'timeStamp', { value: clock })
  fireEvent(el, ev)
}

/** A slow drag from `from` to `to`, let go at rest: the distance alone decides. */
function drag(el: Element, from: number, to: number, y1 = 40) {
  pointer(el, 'pointerdown', from)
  const steps = 6
  for (let i = 1; i <= steps; i++) pointer(el, 'pointermove', from + ((to - from) * i) / steps, 40 + ((y1 - 40) * i) / steps, 60)
  pointer(el, 'pointerup', to, y1, 200)
}

function renderCard(items: NeedsYouItem[] = ITEMS) {
  const onAction = vi.fn()
  const utils = render(<DashboardNeedsYouCard userId="u-1" role="assistant" items={items} onAction={onAction} />)
  const deck = () => document.querySelector('[data-needs-you-deck]') as HTMLElement
  const card = () => document.querySelector('.needsYouDeckCard') as HTMLElement
  const lit = () => Array.from(document.querySelectorAll('[data-needs-you-dash]')).findIndex((d) => d.getAttribute('data-needs-you-dash') === 'lit')
  /** Let the settle finish, so the neighbours leave the page. */
  const rest = () => act(() => void vi.advanceTimersByTime(500))
  return { ...utils, onAction, deck, card, lit, rest }
}

let reduced = false
beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('pipetooling_needs_you_mode_u-1', 'walk')
  phone.on = true
  reduced = false
  vi.useFakeTimers()
  vi.mocked(recordNavClick).mockClear()
  // jsdom lays nothing out: give the card a phone's width so a swipe has a distance to cross.
  vi.spyOn(window.HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: WIDTH, height: 180, top: 0, left: 0, right: WIDTH, bottom: 180, x: 0, y: 0, toJSON: () => ({}) })
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({ matches: reduced && query.includes('prefers-reduced-motion'), media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false }),
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('Needs you, Walk the list: a swipe looks at the other cards', () => {
  it('a swipe left brings the next card, and the dashes and the count follow it', () => {
    const { deck, lit, rest } = renderCard()
    expect(screen.getByText('1 of 4')).toBeTruthy()
    drag(deck(), 260, 120)
    expect(screen.getByText('2 of 4')).toBeTruthy()
    expect(lit()).toBe(1)
    rest()
    expect(screen.getByText('89 purchases need a job')).toBeTruthy()
    expect(screen.getByText(/Next: 61 lost bids/)).toBeTruthy()
    expect(screen.getByText(/Then: GC review is due today/)).toBeTruthy()
  })

  it('a swipe right brings the card before', () => {
    const { deck, rest } = renderCard()
    drag(deck(), 260, 120)
    rest()
    drag(deck(), 60, 200)
    rest()
    expect(screen.getByText('1 of 4')).toBeTruthy()
    expect(screen.getByText('Allocate 2 bank deposits')).toBeTruthy()
  })

  it('a swipe only looks: nothing is marked handled, nothing is recorded, and no card is pressed', () => {
    const { deck, rest, onAction, container } = renderCard()
    drag(deck(), 260, 120)
    rest()
    drag(deck(), 260, 120)
    rest()
    expect(screen.getByText('3 of 4')).toBeTruthy()
    expect(container.querySelector('[data-needs-you-trail]')).toBeNull()
    expect(recordNavClick).not.toHaveBeenCalled()
    expect(onAction).not.toHaveBeenCalled()
  })

  it('a short drag springs back, and a flick moves the card', () => {
    const { deck, rest } = renderCard()
    drag(deck(), 260, 215)
    rest()
    expect(screen.getByText('1 of 4')).toBeTruthy()
    // 50 px in 40 ms, let go while still moving.
    pointer(deck(), 'pointerdown', 260)
    pointer(deck(), 'pointermove', 245, 40, 10)
    pointer(deck(), 'pointermove', 225, 40, 10)
    pointer(deck(), 'pointermove', 200, 40, 10)
    pointer(deck(), 'pointerup', 195, 40, 10)
    rest()
    expect(screen.getByText('2 of 4')).toBeTruthy()
  })

  it('there is no card before the first or after the last', () => {
    const { deck, rest } = renderCard()
    drag(deck(), 60, 260)
    rest()
    expect(screen.getByText('1 of 4')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^Card 4 of 4/ }))
    rest()
    expect(screen.getByText('4 of 4')).toBeTruthy()
    drag(deck(), 260, 40)
    rest()
    expect(screen.getByText('4 of 4')).toBeTruthy()
    // After the last card nothing is next.
    expect(screen.queryByText(/Next:/)).toBeNull()
  })

  it('a move that is mostly down is a scroll, and the card stays', () => {
    const { deck, rest } = renderCard()
    drag(deck(), 260, 200, 240)
    rest()
    expect(screen.getByText('1 of 4')).toBeTruthy()
  })

  it('a swipe that starts on a button never presses it, and the next tap does', () => {
    const { deck, rest, onAction } = renderCard()
    const press = screen.getByText('Match deposits')
    drag(press, 260, 120)
    // The browser's click at the end of the drag.
    fireEvent.click(deck())
    fireEvent.click(press)
    expect(onAction).not.toHaveBeenCalled()
    rest()
    const next = screen.getByText('Open tally')
    pointer(next, 'pointerdown', 100)
    pointer(next, 'pointerup', 100)
    fireEvent.click(next)
    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ key: 'tally-self' }))
  })

  it('while the card moves its neighbour is drawn beside it, out of reach, and it leaves when the deck rests', () => {
    const { deck, rest } = renderCard()
    pointer(deck(), 'pointerdown', 260)
    // The card moves from the slop past where the finger landed, so it never jumps as the swipe is read.
    pointer(deck(), 'pointermove', 250, 40, 30)
    pointer(deck(), 'pointermove', 192, 40, 30)
    const next = document.querySelector('[data-needs-you-neighbour="next"]') as HTMLElement
    expect(next.textContent).toContain('89 purchases need a job')
    expect(next.getAttribute('aria-hidden')).toBe('true')
    expect(next.hasAttribute('inert')).toBe(true)
    expect(document.querySelector('[data-needs-you-neighbour="earlier"]')).toBeNull()
    expect((document.querySelector('.needsYouDeckCard') as HTMLElement).style.transform).toContain('-60px')
    pointer(deck(), 'pointerup', 192, 40, 300)
    rest()
    expect(document.querySelector('[data-needs-you-neighbour]')).toBeNull()
    expect((document.querySelector('.needsYouDeckCard') as HTMLElement).style.transform).toBe('')
    expect(screen.getByText('1 of 4')).toBeTruthy()
  })

  it('a person who asked for less motion gets the same move with no slide', () => {
    reduced = true
    const { deck } = renderCard()
    pointer(deck(), 'pointerdown', 260)
    pointer(deck(), 'pointermove', 250, 40, 60)
    pointer(deck(), 'pointermove', 180, 40, 60)
    expect(document.querySelector('[data-needs-you-neighbour]')).toBeNull()
    expect((document.querySelector('.needsYouDeckCard') as HTMLElement).style.transform).toBe('')
    pointer(deck(), 'pointermove', 120, 40, 60)
    pointer(deck(), 'pointerup', 120, 40, 200)
    expect(screen.getByText('2 of 4')).toBeTruthy()
    expect(document.querySelector('[data-needs-you-neighbour]')).toBeNull()
  })
})

describe('Needs you, Walk the list: the same move without a swipe', () => {
  it('the arrow keys move between the cards and stop at the ends', () => {
    const { card, rest } = renderCard()
    fireEvent.keyDown(card(), { key: 'ArrowRight' })
    rest()
    expect(screen.getByText('2 of 4')).toBeTruthy()
    fireEvent.keyDown(card(), { key: 'ArrowLeft' })
    fireEvent.keyDown(card(), { key: 'ArrowLeft' })
    rest()
    expect(screen.getByText('1 of 4')).toBeTruthy()
  })

  it('a dash brings its card, and the card says its place to a screen reader', () => {
    const { card, lit, rest } = renderCard()
    fireEvent.click(screen.getByRole('button', { name: 'Card 3 of 4: 61 lost bids have no reason recorded' }))
    rest()
    expect(screen.getByText('3 of 4')).toBeTruthy()
    expect(lit()).toBe(2)
    expect(card().getAttribute('aria-label')).toBe('Card 3 of 4')
    // Tab passes the dashes by.
    expect(Array.from(document.querySelectorAll('[data-needs-you-dash]')).every((d) => d.getAttribute('tabindex') === '-1')).toBe(true)
  })

  it('at a desk two chevrons sit beside the count, and one that leads nowhere is dead', () => {
    phone.on = false
    const { rest } = renderCard()
    const earlier = screen.getByRole('button', { name: 'Earlier card' }) as HTMLButtonElement
    const next = screen.getByRole('button', { name: 'Next card' }) as HTMLButtonElement
    expect(earlier.disabled).toBe(true)
    fireEvent.click(next)
    rest()
    expect(screen.getByText('2 of 4')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Earlier card' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('a phone has no chevrons: the swipe and the dashes are its way', () => {
    renderCard()
    expect(screen.queryByRole('button', { name: 'Next card' })).toBeNull()
  })

  it('Skip for now on a card the person swiped to goes on to the next card, not back to the top', () => {
    const { deck, rest, container } = renderCard()
    drag(deck(), 260, 120)
    rest()
    fireEvent.click(screen.getByText('Skip for now'))
    rest()
    expect(screen.getByText('3 of 4')).toBeTruthy()
    expect((container.querySelector('[data-needs-you-trail]') as HTMLElement).textContent).toContain('89 purchases need a job')
  })

  it('the card in view stays put when a line leaves the list ahead of it', () => {
    const onAction = vi.fn()
    const { rerender } = render(<DashboardNeedsYouCard userId="u-1" role="assistant" items={ITEMS} onAction={onAction} />)
    fireEvent.click(screen.getByRole('button', { name: /^Card 3 of 4/ }))
    act(() => void vi.advanceTimersByTime(500))
    rerender(<DashboardNeedsYouCard userId="u-1" role="assistant" items={ITEMS.slice(1)} onAction={onAction} />)
    expect(screen.getByText('2 of 3')).toBeTruthy()
    expect(screen.getByText('61 lost bids have no reason recorded')).toBeTruthy()
  })
})
