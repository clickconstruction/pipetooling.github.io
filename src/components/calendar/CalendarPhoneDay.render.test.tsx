// @vitest-environment jsdom
/**
 * The Calendar's month grid on a phone (punch list #487): a cell's lines, and the picked day's list under the grid.
 * Every name here is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { monthCellLines, type MonthCellCounts } from '../../lib/calendarMonthCellWords'
import { CalendarPhoneCellLines, CalendarPhoneDayHint, CalendarPhoneDayList, type CalendarPhoneDayRow } from './CalendarPhoneDay'

afterEach(cleanup)

const none: MonthCellCounts = { bids: 0, stages: 0, callbacks: 0, followups: 0, timeOff: '', noShow: false, planned: 0, workday: false, recorded: false }

describe('CalendarPhoneCellLines', () => {
  it('says a count in words, one line a kind, and nothing for an empty day', () => {
    const { container, rerender } = render(<CalendarPhoneCellLines lines={monthCellLines({ ...none, bids: 3, stages: 1 })} />)
    const lines = Array.from(container.querySelectorAll('[data-cell-line]'))
    expect(lines.map((l) => l.textContent)).toEqual(['3 bids due', '1 stage'])
    expect(lines.map((l) => l.getAttribute('data-cell-line'))).toEqual(['bid', 'stage'])
    rerender(<CalendarPhoneCellLines lines={monthCellLines(none)} />)
    expect(container.querySelector('[data-phone-cell-lines]')).toBeNull()
  })
})

describe('CalendarPhoneDayList', () => {
  const rows = (onPress: () => void): CalendarPhoneDayRow[] => [
    { key: 'b-1', kind: 'bid', name: 'Ridgeway Lofts', sub: 'Bid due · Plumbing', status: { words: 'not sent', color: 'var(--text-red-600)' }, to: '/bids?bidId=1&tab=submission-followup' },
    { key: 's-1', kind: 'stage', name: 'Rough in', sub: 'Stage · Ridgeway Lofts', onPress },
    { key: 'c-1', kind: 'callback', name: 'Call ZZ Test Builder', sub: 'Prospect callback', to: '/prospects?tab=follow-up&prospect_id=9' },
  ]

  it('draws each row whole with its page or its press, and counts them in the head', () => {
    const onPress = vi.fn()
    const onOpenDay = vi.fn()
    render(
      <MemoryRouter>
        <CalendarPhoneDayList dayWords="Thu, Dec 10" rows={rows(onPress)} lines={monthCellLines({ ...none, bids: 1, stages: 1, callbacks: 1 })} onOpenDay={onOpenDay} />
      </MemoryRouter>,
    )
    const list = screen.getByTestId('calendar-phone-day')
    expect(list.textContent).toContain('Thu, Dec 10')
    expect(list.textContent).toContain('3 things')
    const bid = screen.getByRole('link', { name: /Ridgeway Lofts/ })
    expect(bid.getAttribute('href')).toBe('/bids?bidId=1&tab=submission-followup')
    expect(bid.querySelector('[data-row-status]')?.textContent).toBe('not sent')
    fireEvent.click(screen.getByRole('button', { name: /Rough in/ }))
    expect(onPress).toHaveBeenCalledTimes(1)
    // No line the list does not draw: the press alone sits at the foot.
    expect(list.querySelector('[data-day-also]')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Open the day' }))
    expect(onOpenDay).toHaveBeenCalledTimes(1)
  })

  it('names what the list does not draw beside Open the day', () => {
    render(
      <MemoryRouter>
        <CalendarPhoneDayList dayWords="Fri, Dec 11" rows={[]} lines={monthCellLines({ ...none, planned: 2, recorded: true, noShow: true })} onOpenDay={() => {}} />
      </MemoryRouter>,
    )
    const also = Array.from(screen.getByTestId('calendar-phone-day').querySelectorAll('[data-day-also]'))
    expect(also.map((a) => a.textContent)).toEqual(['no-show', '2 planned', 'recorded'])
    expect(screen.getByRole('button', { name: 'Open the day' })).toBeTruthy()
    expect(screen.getByTestId('calendar-phone-day').textContent).not.toContain('thing')
  })

  it('says an empty day is empty and offers no press', () => {
    render(
      <MemoryRouter>
        <CalendarPhoneDayList dayWords="Mon, Dec 14" rows={[]} lines={[]} onOpenDay={() => {}} />
      </MemoryRouter>,
    )
    expect(screen.getByTestId('calendar-phone-day').textContent).toContain('Nothing on this day.')
    expect(screen.queryByRole('button', { name: 'Open the day' })).toBeNull()
  })

  it('has a hint for when no day is in view', () => {
    render(<CalendarPhoneDayHint />)
    expect(screen.getByTestId('calendar-phone-day-hint').textContent).toBe('Tap a day to list it here.')
  })
})
