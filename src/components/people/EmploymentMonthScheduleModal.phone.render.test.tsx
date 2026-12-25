// @vitest-environment jsdom
/**
 * Render smoke for the month schedule window Employment opens (punch list #520, PR 5). At a desk it floats with a
 * margin around it. On a phone that margin and the window's own padding took a fifth of the screen from the day
 * rails, and the steps to the month before and after were 28 px by 24. A phone fills the screen and gives each step
 * a fingertip. The name here is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import { EmploymentMonthScheduleModal } from './EmploymentMonthScheduleModal'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { stubPhoneWidth } from '../../test/phoneWidth'

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'controller' })
})
// Two days of the window, both with nothing on them: the rows are not what this test holds.
vi.mock('../../hooks/usePersonMonthScheduleData', () => ({
  PERSON_MONTH_SCHEDULE_WINDOW_DAYS: 30,
  usePersonMonthScheduleData: () => ({
    loading: false,
    daysYmd: ['2026-12-24', '2026-12-25'],
    blocksByDayYmd: new Map(),
    sessionsByDayYmd: new Map(),
    jobTitleById: new Map(),
    bidTitleById: new Map(),
    reload: async () => {},
  }),
}))

const win = () => renderWithProviders(<EmploymentMonthScheduleModal userId="u1" displayName="Ann Sample" onClose={() => {}} />)
const panel = () => document.querySelector('[data-month-schedule]') as HTMLElement
const overlay = () => screen.getByRole('dialog')

// The window locks the page behind it, which jsdom's `scrollTo` cannot do.
beforeEach(() => {
  window.scrollTo = () => {}
})
afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
})

describe('The month schedule window Employment opens', () => {
  it('on a phone, fills the screen and gives each month step a fingertip', () => {
    stubPhoneWidth(true)
    win()
    expect(panel().getAttribute('data-month-schedule')).toBe('phone')
    expect(panel().style.width).toBe('100%')
    expect(panel().style.height).toBe('100%')
    expect(['0', '0px']).toContain(panel().style.borderRadius)
    expect(overlay().style.padding).not.toContain('1rem')
    expect(overlay().style.padding).toContain('--app-top-chrome')
    for (const name of ['Previous 30 days', 'Next 30 days']) {
      const step = screen.getByRole('button', { name })
      expect(step.style.minWidth).toBe('44px')
      expect(step.style.minHeight).toBe('44px')
    }
    expect(screen.getByText('Ann Sample')).toBeTruthy()
    expect(screen.getAllByText(/No activity/)).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy()
  })

  it('at a desk, floats as it did with its small steps', () => {
    win()
    expect(panel().getAttribute('data-month-schedule')).toBe('desk')
    expect(panel().style.width).toBe('min(96vw, 1400px)')
    expect(panel().style.borderRadius).toBe('8px')
    expect(overlay().style.padding).toBe('calc(1rem + var(--app-top-chrome, 0px)) 1rem 1rem')
    const step = screen.getByRole('button', { name: 'Previous 30 days' })
    expect(step.style.minWidth).toBe('28px')
    expect(step.style.minHeight).toBe('24px')
  })
})
