// @vitest-environment jsdom
/**
 * The Currently In bar on My Team with nobody clocked in (finding 1092). A person with no team who pressed My Team
 * lost the whole bar, the switch with it. The bar now keeps its head and its switch and says nobody on the team is
 * clocked in, with Company one press away. A person with no team and a team with nobody in read the same here: both
 * hand the bar no open session.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { installDomShims, renderWithProviders, settle } from '../test/renderSmokeMocks'
import { DashboardTeamActiveClockStrip } from './DashboardTeamActiveClockStrip'

vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'dev' })
})

beforeAll(installDomShims)
afterEach(cleanup)

const SWITCH = 'Clocked-in list scope: My Team, Company'

describe('DashboardTeamActiveClockStrip on My Team with nobody clocked in (finding 1092)', () => {
  it('a person with no team keeps the head, the switch and one sentence, and Company is one press away', async () => {
    const onScope = vi.fn()
    renderWithProviders(
      <DashboardTeamActiveClockStrip sessions={[]} hoursTodayByUserId={{}} clockedInTodayRows={[]} showScopeToggle clockStripScope="team" onClockStripScopeChange={onScope} authUserId="u-dev" />,
    )
    await settle()
    const empty = screen.getByTestId('clock-strip-team-empty')
    expect(within(empty).getByText('Currently In (0)')).toBeTruthy()
    expect(within(empty).getByText('Nobody on your team is clocked in.')).toBeTruthy()
    // One sentence, not two: the today list's own empty line rests.
    expect(screen.queryByText('Nobody has clocked in yet today.')).toBeNull()
    // The switch is still drawn, on My Team.
    const group = screen.getByRole('group', { name: SWITCH })
    expect(within(group).getByRole('button', { name: 'My Team' }).getAttribute('aria-pressed')).toBe('true')
    // The empty state's press is the switch's other side, by its own name.
    fireEvent.click(within(empty).getByRole('button', { name: /Company/ }))
    expect(onScope).toHaveBeenCalledWith('everyone')
    onScope.mockClear()
    fireEvent.click(within(group).getByRole('button', { name: 'Company' }))
    expect(onScope).toHaveBeenCalledWith('everyone')
  })

  it('a team with nobody in now, but people who clocked in today, keeps the head and the sentence over today’s list', async () => {
    renderWithProviders(
      <DashboardTeamActiveClockStrip
        sessions={[]}
        hoursTodayByUserId={{ 'u-avery': 4 }}
        clockedInTodayRows={[{ userId: 'u-avery', displayName: 'ZZ Test Avery', firstClockedInAt: '2026-12-10T13:00:00Z', hoursToday: 4, todaySessions: [], hasIntervalOverlapToday: false }]}
        showScopeToggle
        clockStripScope="team"
        onClockStripScopeChange={() => {}}
        authUserId="u-lead"
      />,
    )
    await settle()
    expect(within(screen.getByTestId('clock-strip-team-empty')).getByText('Nobody on your team is clocked in.')).toBeTruthy()
    expect(screen.getByRole('group', { name: SWITCH })).toBeTruthy()
    // Today's list still draws under the line, folded as it always starts.
    expect(document.getElementById('clocked-in-today-section-panel')).toBeTruthy()
    expect(screen.queryByText('Nobody has clocked in yet today.')).toBeNull()
  })

  it('Company with nobody in, and a viewer with no switch, draw no team line', async () => {
    const { unmount } = renderWithProviders(
      <DashboardTeamActiveClockStrip sessions={[]} hoursTodayByUserId={{}} clockedInTodayRows={[]} showScopeToggle clockStripScope="everyone" onClockStripScopeChange={() => {}} authUserId="u-dev" />,
    )
    await settle()
    expect(screen.queryByTestId('clock-strip-team-empty')).toBeNull()
    expect(screen.getByText('Nobody has clocked in yet today.')).toBeTruthy()
    unmount()
    renderWithProviders(<DashboardTeamActiveClockStrip sessions={[]} hoursTodayByUserId={{}} clockedInTodayRows={[]} authUserId="u-crew" />)
    await settle()
    expect(screen.queryByTestId('clock-strip-team-empty')).toBeNull()
  })
})
