// @vitest-environment jsdom
/**
 * The bids of a session's day as labels (punch list #469): the sentence, the bar when the day kept its stretches,
 * the first three labels with the press for the rest, a pressed label's box and its way to the bid, and the typed
 * note last. Every bid, name and time here is made up.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { buildSessionBidLabels, type BidDayKeptRow } from '../../lib/clock/bidDayLabels'
import type { SessionBidDay } from '../../hooks/useSessionsBidDay'
import { SessionBidLabels } from './SessionBidLabels'

const at = (hhmm: string) => Date.parse(`2026-11-25T${hhmm}:00-06:00`)
const NAMES: Record<string, { number: string; name: string }> = {
  b1: { number: 'BP901', name: 'ZZ Test Medical Office' },
  b2: { number: 'BP902', name: 'ZZ Test Warehouse' },
  b3: { number: 'BP903', name: 'ZZ Test School' },
  b4: { number: 'BP904', name: 'ZZ Test Clinic' },
}

function kept(bidId: string, extra: Partial<BidDayKeptRow> = {}): BidDayKeptRow {
  return { bidId, state: 'kept', source: 'app', seenSeconds: 600, tabs: ['pricing'], changes: 0, seen: null, ...extra }
}

function dayOf(rows: BidDayKeptRow[], typedNote = ''): SessionBidDay {
  const labels = buildSessionBidLabels({
    rows,
    sessions: [{ id: 's1', inMs: at('08:00'), outMs: at('16:00') }],
    nowMs: at('17:00'),
    nameOf: (id) => NAMES[id] ?? { number: 'A bid', name: 'you cannot open' },
  })
  return { labels: labels.get('s1') ?? null, typedNote, jobWords: null }
}

afterEach(cleanup)

describe('SessionBidLabels', () => {
  it('draws the sentence, three labels and the press for the rest, then the note with the first name', () => {
    const day = dayOf(
      [kept('b1', { changes: 12 }), kept('b2'), kept('b3'), kept('b4', { source: 'person', seenSeconds: null, tabs: [] })],
      'Called the supplier back.',
    )
    const { container } = renderWithProviders(<SessionBidLabels day={day} personName="Dana Sample" />)
    expect(container.textContent).toContain('4 bids.')
    expect(container.querySelectorAll('[data-label-kind]').length).toBe(3)
    // No stretches were kept for this day, so no bar is drawn.
    expect(container.querySelector('[data-bid-day-bar]')).toBeNull()
    expect(container.querySelector('[data-typed-note]')?.textContent).toBe('Dana wrote: Called the supplier back.')

    fireEvent.click(screen.getByRole('button', { name: 'All 4 bids' }))
    expect(container.querySelectorAll('[data-label-kind]').length).toBe(4)
    expect(container.querySelectorAll('[data-label-kind="changed"]').length).toBe(1)
    expect(container.querySelectorAll('[data-label-kind="added"]').length).toBe(1)
    expect(screen.getByRole('button', { name: 'Fewer' })).toBeTruthy()
  })

  it('a pressed label says what was done on the bid and opens it on the Bid Board', () => {
    const { container } = renderWithProviders(<SessionBidLabels day={dayOf([kept('b1', { changes: 12 }), kept('b2')])} personName="Dana Sample" />)
    expect(container.querySelector('[data-label-detail]')).toBeNull()
    const label = container.querySelector('[data-label-kind="changed"]') as HTMLButtonElement
    fireEvent.click(label)
    expect(label.getAttribute('aria-pressed')).toBe('true')
    const box = container.querySelector('[data-label-detail]')
    expect(box?.textContent).toContain('BP901 · ZZ Test Medical Office')
    expect(screen.getByRole('link', { name: 'Open the bid ›' }).getAttribute('href')).toBe('/bids?tab=bid-board&bidId=b1')
    fireEvent.click(label)
    expect(container.querySelector('[data-label-detail]')).toBeNull()
  })

  it('draws the bar of the day when the stretches were kept, a block a stretch', () => {
    const day = dayOf([kept('b1', { changes: 3, seenSeconds: 600, seen: [[at('09:00'), 300], [at('09:05'), 300]] })])
    const { container } = renderWithProviders(<SessionBidLabels day={day} personName={null} />)
    const bar = container.querySelector('[data-bid-day-bar]')
    expect(bar).toBeTruthy()
    expect(bar?.querySelectorAll('[role="img"] > span').length).toBeGreaterThan(0)
  })

  it('a session of the day that holds none of its bids shows the typed note alone, or a dash', () => {
    const noted = renderWithProviders(<SessionBidLabels day={{ labels: null, typedNote: 'Lunch run.', jobWords: null }} personName={null} />)
    expect(noted.container.textContent).toBe('Typed at clock out: Lunch run.')
    cleanup()
    const bare = renderWithProviders(<SessionBidLabels day={{ labels: null, typedNote: '', jobWords: null }} personName="Dana Sample" />)
    expect(bare.container.textContent).toBe('—')
  })
})
