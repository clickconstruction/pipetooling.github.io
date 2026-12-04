// @vitest-environment jsdom
/**
 * Render smoke for The Console (punch list #463, step 3): the page at `/console`. The chain is drawn whole, the
 * Prospects, Hires and Subs bands read through the Overview's own readers, and a band folds to its bar. Every
 * count here is made up.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { installDomShims, renderWithProviders } from '../test/renderSmokeMocks'
import { CONSOLE_FOLDED_KEY } from '../lib/console/consoleView'
import { resetFunnelCounts } from '../lib/prospects/funnelCountsStore'

const { auth, io } = vi.hoisted(() => ({
  auth: { role: 'dev' as string, teamProspectsAccess: true },
  io: { loadPermitCounts: vi.fn(), loadDeckCounts: vi.fn(), loadRollCounts: vi.fn(), loadHiringCounts: vi.fn(), loadPermitBandCounts: vi.fn() },
}))

vi.mock('../hooks/useAuth', async () => {
  const { makeUseAuthValue } = await import('../test/renderSmokeMocks')
  const useAuth = () => makeUseAuthValue({ role: auth.role, estimatorProspectsAccess: false, teamProspectsAccess: auth.teamProspectsAccess })
  return { useAuth, useOptionalAuth: useAuth }
})
vi.mock('../lib/prospects/funnelOverviewIo', () => io)
vi.mock('../lib/jobs/zzTestJobSwitch', () => ({ useZzTestJobsHidden: () => false }))

installDomShims()

async function open() {
  const { default: Console } = await import('./Console')
  renderWithProviders(<Console />, { route: '/console' })
}

const text = (testId: string) => screen.getByTestId(testId).textContent ?? ''

/** Every part the reader holds has answered and is on screen, so no count lands after a test ends. */
async function settled(hiring = true) {
  await waitFor(() => {
    expect(text('console-people-prospects.identify-count')).toBe('46')
    expect(text('console-people-prospects.contact-count')).toBe('18')
    if (hiring) expect(text('console-people-hires.decide-count')).toBe('6')
  })
}

beforeEach(() => {
  resetFunnelCounts()
  window.localStorage.removeItem(CONSOLE_FOLDED_KEY)
  auth.role = 'dev'
  auth.teamProspectsAccess = true
  for (const fn of Object.values(io)) fn.mockReset()
  io.loadPermitCounts.mockResolvedValue({ onFile: 480, waiting: 46, oldestWaitingYmd: '2026-11-24', skimmed: 434, investigating: 40, pursuing: 3 })
  io.loadDeckCounts.mockResolvedValue({
    deck: { toCall: 18, answeredBefore: 6, landed: 3, lastCallIso: null, onMessages: 2 },
    subs: { listed: 20, ranked: 11, called: 15, answered: 3, landed: 2, bench: 9, lastCallIso: null, onMessages: 1 },
    week: { calls: 0, answered: 0, landed: 0 },
  })
  io.loadRollCounts.mockResolvedValue({ licensed: 700, journeymen: 300 })
  io.loadHiringCounts.mockResolvedValue({ screen: 6, interview: 2, tryout: 1, hired: 1, byRole: [], lastAddedIso: null })
})

describe('The Console', () => {
  it('draws the whole chain, and reads the three funnel bands once', async () => {
    await open()
    await settled()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('The Console')
    for (const band of ['prospects', 'market', 'sales', 'hires', 'subs', 'build', 'bill', 'collect']) expect(screen.getByTestId(`console-band-${band}`)).toBeTruthy()
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(48)
    expect(text('console-paid')).toBe('Paid')

    expect(text('console-people-prospects.identify')).toContain('permits to skim')
    expect(text('console-people-prospects.contact')).toContain('6 answered before. 2 wait on us in Messages.')
    expect(text('console-ratio-prospects.identify')).toBe('↓ 12:1')
    expect(text('console-people-subs.decide-count')).toBe('9')
    expect(text('console-people-hires.contact-count')).toBe('3')
    expect(text('console-band-prospects-people')).toBe('104 waiting')
    expect(text('console-tile-people')).toContain('127 waiting')
    expect(text('console-tile-people')).toContain('Across 7 steps')

    // Each part is read once on opening, and the heavy read by band is never asked for.
    expect(io.loadPermitCounts).toHaveBeenCalledTimes(1)
    expect(io.loadDeckCounts).toHaveBeenCalledTimes(1)
    expect(io.loadRollCounts).toHaveBeenCalledTimes(1)
    expect(io.loadHiringCounts).toHaveBeenCalledTimes(1)
    expect(io.loadPermitBandCounts).not.toHaveBeenCalled()
  })

  it('names the page that counts a line it does not read yet, and says which side nobody works', async () => {
    await open()
    await settled()
    const hours = screen.getByTestId('console-people-build.hours')
    expect(hours.textContent).toContain('Not read here yet')
    expect(within(hours).getByRole('link').getAttribute('href')).toBe('/people?tab=hours&approvals=1')
    expect(text('console-robots-market.plans')).toContain('Not read yet')
    expect(text('console-robots-prospects.contact')).toBe('Nothing here for a robot')
    expect(text('console-people-prospects.ours')).toContain('No count yet')
    expect(text('console-read-here')).toContain('7 of the chain’s')
    expect(within(screen.getByTestId('console-tile-stuck')).getByRole('link').getAttribute('href')).toBe('/bridge')
    expect(screen.getByTestId('console-people-prospects.identify').querySelector('a')?.getAttribute('href')).toBe('/prospects?tab=permits')
  })

  it('folds a band to its bar with its two totals, and the device remembers', async () => {
    await open()
    await settled()
    const bar = screen.getByTestId('console-band-prospects')
    expect(bar.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(bar)
    expect(screen.getByTestId('console-band-prospects').getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByTestId('console-people-prospects.identify')).toBeNull()
    expect(text('console-band-prospects-people')).toBe('104 waiting')
    expect(window.localStorage.getItem(CONSOLE_FOLDED_KEY)).toBe('["prospects"]')

    fireEvent.click(screen.getByTestId('console-hide-all'))
    expect(screen.queryAllByRole('heading', { level: 3 })).toHaveLength(0)
    fireEvent.click(screen.getByTestId('console-show-all'))
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(48)
    expect(window.localStorage.getItem(CONSOLE_FOLDED_KEY)).toBe('[]')
  })

  it('draws a step behind the Hiring switch as words, and reads nothing for it', async () => {
    auth.teamProspectsAccess = false
    await open()
    await settled(false)
    expect(text('console-people-hires.decide')).toBe('The State roll and the Hiring board open with the Hiring switch.')
    expect(screen.getByTestId('console-people-hires.decide').querySelector('a')).toBeNull()
    expect(io.loadRollCounts).not.toHaveBeenCalled()
    expect(io.loadHiringCounts).not.toHaveBeenCalled()
  })

  it('sends every other role away, and reads nothing for them', async () => {
    auth.role = 'assistant'
    await open()
    expect(screen.queryByTestId('console-page')).toBeNull()
    expect(io.loadPermitCounts).not.toHaveBeenCalled()
  })
})
