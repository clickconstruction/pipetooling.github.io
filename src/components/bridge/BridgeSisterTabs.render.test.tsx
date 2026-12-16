// @vitest-environment jsdom
/**
 * Render smoke for the Bridge's row of tabs (punch list #463, step 1): which tabs a login is shown, which one is lit,
 * where each leads, the page's one heading, and a phone's shorter words at a fingertip's height.
 *
 * jsdom lays nothing out, so a tab's height is read from the style that decides it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { BridgeSisterTabs, HOLD_WIDTH_CSS } from './BridgeSisterTabs'
import type { UserRole } from '../../hooks/useAuth'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'
import { monthName, monthOfDay, monthYearWords, monthsBefore } from '../../lib/scoreboard/scoreboardMonths'
import { todayYmdInAppTz } from '../../utils/dateUtils'

// The row's one read: the newest month the morning pull kept, for the value on The Scoreboard's tab.
const { months } = vi.hoisted(() => ({ months: { loadNewestScoreMonth: vi.fn(), newestScoreMonthKnown: vi.fn() } }))
vi.mock('../../lib/scoreboard/scoreboardMonthsIo', () => ({ loadNewestScoreMonth: months.loadNewestScoreMonth, newestScoreMonthKnown: months.newestScoreMonthKnown }))

const THIS_MONTH = monthOfDay(todayYmdInAppTz())
const monthRow = (month: string, place: number | null) => ({ month, asOf: month, place, plumbers: 212 })

beforeEach(() => {
  months.loadNewestScoreMonth.mockReset().mockResolvedValue(null)
  months.newestScoreMonthKnown.mockReset().mockReturnValue(undefined)
})

const realMatchMedia = window.matchMedia

/** The one question the row asks the screen: is it a phone's width? */
function setScreen(phone: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: phone && query.includes('max-width: 640px'),
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia
}

afterEach(() => {
  cleanup()
  window.matchMedia = realMatchMedia
})

describe('BridgeSisterTabs', () => {
  it.each<UserRole>(['dev', 'master_technician'])('draws The Bridge, The Scoreboard, then The Punch list, as links for %s', (role) => {
    setScreen(false)
    renderWithProviders(<BridgeSisterTabs role={role} />, { route: '/bridge' })
    // first paint
    const row = screen.getByRole('navigation', { name: 'The Bridge and its sister pages' })
    const links = within(row).getAllByRole('link')
    expect(links.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['The Bridge', '/bridge'],
      ['The Scoreboard', '/scoreboard'],
      ['The Punch list', '/punch-list'],
    ])
  })

  it('on the Bridge lights its tab and makes it the one heading', () => {
    setScreen(false)
    renderWithProviders(<BridgeSisterTabs role="dev" />, { route: '/bridge' })
    // first paint
    const bridge = screen.getByRole('link', { name: 'The Bridge' })
    const punch = screen.getByRole('link', { name: 'The Punch list' })
    expect(bridge.getAttribute('aria-current')).toBe('page')
    expect(punch.getAttribute('aria-current')).toBeNull()
    expect(bridge.style.fontWeight).toBe('700')
    expect(bridge.style.backgroundColor).not.toBe('transparent')
    expect(punch.style.backgroundColor).toBe('transparent')
    const headings = screen.getAllByRole('heading')
    expect(headings).toHaveLength(1)
    expect(headings[0]!.tagName).toBe('H1')
    expect(headings[0]!.contains(bridge)).toBe(true)
  })

  it('on the Punch list lights that tab, whatever the address carries after the path', () => {
    setScreen(false)
    renderWithProviders(<BridgeSisterTabs role="master_technician" />, { route: '/punch-list?view=number&q=ledger#n462' })
    // first paint
    const punch = screen.getByRole('link', { name: 'The Punch list' })
    expect(punch.getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'The Bridge' }).getAttribute('aria-current')).toBeNull()
    expect(screen.getByRole('heading', { level: 1 }).contains(punch)).toBe(true)
    // A tab leads to the page's bare address: the other page's query is not carried across.
    expect(screen.getByRole('link', { name: 'The Bridge' }).getAttribute('href')).toBe('/bridge')
  })

  it('on The Scoreboard lights its tab, the second, as the one heading (punch list #466, step 3)', () => {
    setScreen(false)
    renderWithProviders(<BridgeSisterTabs role="master_technician" />, { route: '/scoreboard' })
    // first paint
    const score = screen.getByRole('link', { name: 'The Scoreboard' })
    expect(score.getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'The Bridge' }).getAttribute('aria-current')).toBeNull()
    expect(screen.getByRole('link', { name: 'The Punch list' }).getAttribute('aria-current')).toBeNull()
    expect(screen.getAllByRole('heading')).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 }).contains(score)).toBe(true)
  })

  it('on a phone drops The, keeps the whole name for a screen reader, and stands a fingertip tall on one line', () => {
    setScreen(true)
    renderWithProviders(<BridgeSisterTabs role="dev" />, { route: '/bridge' })
    // first paint
    const row = screen.getByTestId('bridge-sister-tabs')
    expect(row.style.flexWrap).toBe('nowrap')
    expect(row.style.overflowX).toBe('')
    const links = within(row).getAllByRole('link')
    expect(links.map((a) => a.textContent)).toEqual(['Bridge', 'Scoreboard', 'Punch list'])
    expect(links.map((a) => a.getAttribute('aria-label'))).toEqual(['The Bridge', 'The Scoreboard', 'The Punch list'])
    for (const a of links) {
      expect(a.style.minHeight).toBe(`${PHONE_PRESS_MIN_HEIGHT}px`)
      expect(a.style.boxSizing).toBe('border-box')
      expect(a.style.whiteSpace).toBe('nowrap')
    }
  })

  it('at a desk leaves the height to the page tabs, with no floor', () => {
    setScreen(false)
    renderWithProviders(<BridgeSisterTabs role="dev" />, { route: '/bridge' })
    // first paint
    for (const a of screen.getAllByRole('link')) expect(a.style.minHeight).toBe('')
  })

  it('each tab carries its own words as an unseen heavy copy, so a lit tab is no wider than it was unlit (finding 905)', () => {
    for (const phone of [false, true]) {
      setScreen(phone)
      renderWithProviders(<BridgeSisterTabs role="dev" />, { route: '/scoreboard' })
      const row = screen.getByTestId('bridge-sister-tabs')
      const links = within(row).getAllByRole('link')
      // The copy is the tab's own drawn words, lit or not, so every tab's width is its heavy form's.
      expect(links.map((a) => a.getAttribute('data-sister-tab'))).toEqual(links.map((a) => a.textContent))
      for (const a of links) expect((a as HTMLElement).style.flexDirection).toBe('column')
      const css = row.querySelector('style')?.textContent ?? ''
      expect(css).toBe(HOLD_WIDTH_CSS)
      expect(css).toContain('content: attr(data-sister-tab)')
      expect(css).toContain('font-weight: 700')
      expect(css).toContain('height: 0')
      expect(css).toContain('visibility: hidden')
      cleanup()
    }
  })

  it('carries our place on The Scoreboard’s tab, lit or not, from the newest month on record (punch list #466, step 4)', async () => {
    months.loadNewestScoreMonth.mockResolvedValue(monthRow(THIS_MONTH, 14))
    for (const [route, phone] of [['/bridge', false], ['/scoreboard', false], ['/punch-list', true]] as const) {
      setScreen(phone)
      renderWithProviders(<BridgeSisterTabs role="master_technician" />, { route })
      const pill = await screen.findByTestId('bridge-sister-pill-scoreboard')
      expect(pill.textContent).toBe('#14')
      const tab = screen.getByTestId('bridge-sister-tab-scoreboard')
      expect(tab.getAttribute('aria-label')).toBe('The Scoreboard, our place #14')
      expect(tab.getAttribute('href')).toBe('/scoreboard')
      // The words beside the value hold their own heavy width, so the tab is as wide unlit as lit (finding 905).
      const words = tab.querySelector('span[data-sister-tab]') as HTMLElement
      expect(words.textContent).toBe(phone ? 'Scoreboard' : 'The Scoreboard')
      expect(words.getAttribute('data-sister-tab')).toBe(words.textContent)
      expect(words.style.flexDirection).toBe('column')
      // No other tab carries a value.
      expect(screen.queryByTestId('bridge-sister-pill-bridge')).toBeNull()
      expect(screen.queryByTestId('bridge-sister-pill-punch-list')).toBeNull()
      cleanup()
    }
  })

  it.each(['/bridge', '/scoreboard', '/punch-list'])('dates the previous place on %s on desktop and phone', async (route) => {
    const previous = monthsBefore(THIS_MONTH, 1)
    const reading = monthRow(previous, 12345)
    const words = `${monthName(previous).slice(0, 3)} #12,345`
    const name = `The Scoreboard, our place in ${monthYearWords(previous)} was #12,345`
    months.loadNewestScoreMonth.mockResolvedValue(reading)
    for (const phone of [false, true]) {
      setScreen(phone)
      // Exercise the first read at a desk and the cached first paint on a phone.
      months.newestScoreMonthKnown.mockReturnValue(phone ? reading : undefined)
      renderWithProviders(<BridgeSisterTabs role="dev" />, { route })
      if (phone) expect(screen.getByTestId('bridge-sister-pill-scoreboard').textContent).toBe(words)
      const tab = await screen.findByRole('link', { name })
      expect(within(tab).getByTestId('bridge-sister-pill-scoreboard').textContent).toBe(words)
      expect(tab.getAttribute('aria-current')).toBe(route === '/scoreboard' ? 'page' : null)
      expect(screen.getByRole('heading', { level: 1 }).contains(tab)).toBe(route === '/scoreboard')
      cleanup()
    }
    expect(months.loadNewestScoreMonth).toHaveBeenCalledTimes(2)
  })

  describe('a tab left open across company midnight', () => {
    beforeEach(() => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2027-01-01T05:59:45Z'))
      setScreen(false)
    })

    afterEach(() => {
      cleanup()
      vi.useRealTimers()
    })

    async function openDecemberRank() {
      months.loadNewestScoreMonth.mockResolvedValue(monthRow('2026-12-01', 14))
      renderWithProviders(<BridgeSisterTabs role="dev" />, { route: '/bridge' })
      await act(async () => { await Promise.resolve() })
      const link = screen.getByRole('link', { name: 'The Scoreboard, our place #14' })
      expect(within(link).getByTestId('bridge-sister-pill-scoreboard').textContent).toBe('#14')
      return link
    }

    it('dates the same link in January, then drops the place in February without another read', async () => {
      const link = await openDecemberRank()
      act(() => { vi.advanceTimersByTime(14_999) })
      expect(link.getAttribute('aria-label')).toBe('The Scoreboard, our place #14')
      act(() => { vi.advanceTimersByTime(1) })
      expect(screen.getByRole('link', { name: 'The Scoreboard, our place in December 2026 was #14' })).toBe(link)
      expect(within(link).getByTestId('bridge-sister-pill-scoreboard').textContent).toBe('Dec #14')

      // A full January exceeds the maximum delay of a single browser timer.
      act(() => { vi.advanceTimersByTime(31 * 86_400_000) })
      expect(screen.getByRole('link', { name: 'The Scoreboard' })).toBe(link)
      expect(within(link).queryByTestId('bridge-sister-pill-scoreboard')).toBeNull()
      expect(months.loadNewestScoreMonth).toHaveBeenCalledTimes(1)
    })

    it.each(['visibilitychange', 'focus', 'pageshow'])('catches up on %s after suspended timers and cleans up on unmount', async (event) => {
      const link = await openDecemberRank()
      const target = event === 'visibilitychange' ? document : window
      const resume = () => act(() => { target.dispatchEvent(new Event(event)) })
      vi.setSystemTime(new Date('2027-02-01T05:59:58Z'))
      resume()
      expect(link.getAttribute('aria-label')).toBe('The Scoreboard, our place in December 2026 was #14')
      expect(within(link).getByTestId('bridge-sister-pill-scoreboard').textContent).toBe('Dec #14')
      act(() => { vi.advanceTimersByTime(2_000) })
      expect(link.getAttribute('aria-label')).toBe('The Scoreboard')
      expect(within(link).queryByTestId('bridge-sister-pill-scoreboard')).toBeNull()
      cleanup()
      resume()
      expect(vi.getTimerCount()).toBe(0)
      expect(months.loadNewestScoreMonth).toHaveBeenCalledTimes(1)
    })
  })

  it('draws the value at once on a page opened later in the session, and none when the month holds no place or is too old', async () => {
    months.newestScoreMonthKnown.mockReturnValue(monthRow(THIS_MONTH, 9))
    months.loadNewestScoreMonth.mockResolvedValue(monthRow(THIS_MONTH, 9))
    setScreen(false)
    renderWithProviders(<BridgeSisterTabs role="dev" />, { route: '/bridge' })
    // first paint, before any read lands
    expect(screen.getByTestId('bridge-sister-pill-scoreboard').textContent).toBe('#9')
    cleanup()

    for (const row of [monthRow(THIS_MONTH, null), monthRow(monthsBefore(THIS_MONTH, 2), 9), null]) {
      months.newestScoreMonthKnown.mockReturnValue(undefined)
      months.loadNewestScoreMonth.mockReset().mockResolvedValue(row)
      renderWithProviders(<BridgeSisterTabs role="dev" />, { route: '/bridge' })
      await waitFor(() => expect(months.loadNewestScoreMonth).toHaveBeenCalledTimes(1))
      await Promise.resolve()
      expect(screen.queryByTestId('bridge-sister-pill-scoreboard')).toBeNull()
      expect(screen.getByTestId('bridge-sister-tab-scoreboard').getAttribute('aria-label')).toBe('The Scoreboard')
      cleanup()
    }
  })

  it('reads nothing for a login that cannot open The Scoreboard', () => {
    for (const role of ['assistant', 'controller', 'estimator', 'superintendent', 'primary', 'helpers', 'subcontractor', null] as const) {
      setScreen(false)
      renderWithProviders(<BridgeSisterTabs role={role} />, { route: '/punch-list' })
      expect(screen.queryByTestId('bridge-sister-pill-scoreboard')).toBeNull()
      cleanup()
    }
    expect(months.loadNewestScoreMonth).not.toHaveBeenCalled()
  })

  it('still holds each tab’s width with no value on the row', () => {
    for (const phone of [false]) {
      setScreen(phone)
      renderWithProviders(<BridgeSisterTabs role="dev" />, { route: '/scoreboard' })
      expect(within(screen.getByTestId('bridge-sister-tabs')).getAllByRole('link')).toHaveLength(3)
      cleanup()
    }
  })

  it.each<UserRole | null>(['assistant', 'controller', 'estimator', 'superintendent', 'primary', 'helpers', 'subcontractor', null])(
    'draws nothing for %s, who opens none of the pages',
    (role) => {
      setScreen(false)
      renderWithProviders(<BridgeSisterTabs role={role} />, { route: '/bridge' })
      // first paint
      expect(screen.queryByTestId('bridge-sister-tabs')).toBeNull()
      expect(screen.queryByRole('link')).toBeNull()
    },
  )
})
