// @vitest-environment jsdom
/**
 * Render smoke for the Bridge's row of tabs (punch list #463, step 1): which tabs a login is shown, which one is lit,
 * where each leads, the page's one heading, and a phone's shorter words at a fingertip's height.
 *
 * jsdom lays nothing out, so a tab's height is read from the style that decides it.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { BridgeSisterTabs, HOLD_WIDTH_CSS } from './BridgeSisterTabs'
import type { UserRole } from '../../hooks/useAuth'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'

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
