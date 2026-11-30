// @vitest-environment jsdom
/**
 * The Hours grid's pending banner in a week that holds no pending session (finding 565). The Approvals count is over
 * every week and the lists are the open week's. The line that joins them, *+N sessions in earlier weeks*, rode on
 * this banner, which drew nothing for an empty week: seven waited, the page showed none, and nothing said where.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { PeopleHoursPendingSummary } from '../../lib/peopleHoursPendingByCell'
import { PeopleHoursPendingBanner } from './PeopleHoursPendingBanner'

const NONE = { totalSessions: 0, peopleCount: 0, totalDiffHours: 0, workDates: [] } as unknown as PeopleHoursPendingSummary
const SOME = { totalSessions: 2, peopleCount: 1, totalDiffHours: 3.5, workDates: ['2026-11-24'] } as unknown as PeopleHoursPendingSummary

afterEach(() => cleanup())

describe('PeopleHoursPendingBanner in a week with nothing pending (finding 565)', () => {
  it('says how many wait in other weeks and offers the press that lists them', () => {
    const onOpenQueue = vi.fn()
    render(<PeopleHoursPendingBanner summary={NONE} canAccessHours canAccessPay={false} onReviewApprove={() => {}} onOpenQueue={onOpenQueue} outsideWeekLine="+7 sessions in earlier weeks" outsideWeekAloneLine="7 sessions wait in earlier weeks." />)
    const line = screen.getByTestId('hours-pending-elsewhere')
    expect(line.getAttribute('role')).toBe('status')
    // Drawn as the app's empty states are: what is true, the press, and what the press does.
    expect(line.textContent).toBe('Nothing is pending in this week. 7 sessions wait in earlier weeks. Open Hours approvals lists them.')
    expect(line.querySelector('[data-empty-state]')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Open Hours approvals' }))
    expect(onOpenQueue).toHaveBeenCalledTimes(1)
  })

  it('draws nothing when no session waits anywhere, and nothing for a role with no hours', () => {
    const empty = render(<PeopleHoursPendingBanner summary={NONE} canAccessHours canAccessPay={false} onReviewApprove={() => {}} outsideWeekLine="" outsideWeekAloneLine="" />)
    expect(empty.container.textContent).toBe('')
    cleanup()
    const closed = render(<PeopleHoursPendingBanner summary={NONE} canAccessHours={false} canAccessPay={false} onReviewApprove={() => {}} outsideWeekAloneLine="7 sessions wait in earlier weeks." />)
    expect(closed.container.textContent).toBe('')
  })

  it('a week that holds pending sessions keeps its own banner, with the count as its suffix', () => {
    render(<PeopleHoursPendingBanner summary={SOME} canAccessHours canAccessPay={false} onReviewApprove={() => {}} onOpenQueue={() => {}} outsideWeekLine="+7 sessions in earlier weeks" outsideWeekAloneLine="7 sessions wait in earlier weeks." />)
    expect(screen.queryByTestId('hours-pending-elsewhere')).toBeNull()
    expect(screen.getByRole('status').textContent).toContain('Pending: 1')
    expect(screen.getByRole('button', { name: '+7 sessions in earlier weeks' })).toBeTruthy()
  })
})
