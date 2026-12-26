// @vitest-environment jsdom
/**
 * People → Hours → Due by Team and Teams at a phone's width (punch list #523, PR 5): the sections carry the pay
 * windows' mark, the weekday cost table reads as rows, a team's line says it opens a ledger, and each × has a name.
 * A desk draws them as it did. Every name here is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { stubPhoneWidth } from '../../test/phoneWidth'
import { PeopleHoursDueSummaries } from './PeopleHoursDueSummaries'
import { PeopleHoursTeams } from './PeopleHoursTeams'
import { WeekdayCostTable } from './WeekdayCostTable'
import type { PeopleHoursTeamsApi } from '../../hooks/usePeopleHoursTeams'

afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
})

// 2026-09-21 is a Monday and 2026-09-22 a Tuesday, at $100 a person a day.
const TEAM = { id: 't1', name: 'Service', members: ['Ada Example', 'Ben Sample'] }

function teamsApi(over: Partial<PeopleHoursTeamsApi> = {}): PeopleHoursTeamsApi {
  return {
    setTeams: vi.fn(),
    teamsFiltered: [TEAM],
    teamPeriodStart: '2026-09-21',
    setTeamPeriodStart: vi.fn(),
    teamPeriodEnd: '2026-09-22',
    setTeamPeriodEnd: vi.fn(),
    showMaxHoursTeams: false,
    setShowMaxHoursTeams: vi.fn(),
    teamToDelete: null,
    setTeamToDelete: vi.fn(),
    teamDeletingId: null,
    loadTeams: vi.fn(() => Promise.resolve()),
    addTeam: vi.fn(() => Promise.resolve()),
    updateTeamName: vi.fn(() => Promise.resolve()),
    addTeamMember: vi.fn(() => Promise.resolve()),
    removeTeamMember: vi.fn(() => Promise.resolve()),
    deleteTeam: vi.fn(() => Promise.resolve()),
    getCostForPersonDateTeams: vi.fn(() => 100),
    ...over,
  }
}

describe('the weekday cost table', () => {
  it('says what each cell is, so a phone reads it as rows', () => {
    const { container } = render(<WeekdayCostTable rows={[{ label: 'Ada Example', byDay: [0, 100, 100, 0, 0, 0, 0], total: 200 }]} />)
    const table = container.querySelector('table')!
    expect(table.hasAttribute('data-phone-stack')).toBe(true)
    const cells = [...table.querySelectorAll('tbody tr')[0]!.querySelectorAll('td')]
    expect(cells[0]!.getAttribute('data-cell')).toBe('title')
    expect(cells[cells.length - 1]!.getAttribute('data-cell')).toBe('end')
    // A day that cost nothing is left out of a phone's row. A desk still draws its $0.
    expect(cells.filter((c) => c.hasAttribute('data-blank')).map((c) => c.getAttribute('data-label'))).toEqual(['Sun', 'Wed', 'Thu', 'Fri', 'Sat'])
    expect(cells.filter((c) => c.hasAttribute('data-label') && !c.hasAttribute('data-blank')).map((c) => `${c.getAttribute('data-label')} ${c.textContent}`)).toEqual(['Mon $100', 'Tue $100'])
    expect(cells[1]!.textContent).toBe('$0')
  })
})

describe('Due by Team on a phone', () => {
  it('a team’s line says it opens a ledger, and the ledger carries the mark', () => {
    stubPhoneWidth(true)
    const { container } = render(<PeopleHoursDueSummaries open onToggle={vi.fn()} teams={teamsApi()} />)
    expect(container.querySelector('#people-hours-due-summaries')?.hasAttribute('data-pay-window')).toBe(true)
    const line = screen.getByRole('button', { name: /Service: \$400/ })
    expect(line.querySelector('[data-ledger-cue]')?.textContent).toBe('Ledger ›')
    expect(line.style.minHeight).toBe('44px')
    fireEvent.click(line)
    expect(screen.getByRole('dialog').hasAttribute('data-pay-window')).toBe(true)
    expect(screen.getByRole('dialog').querySelector('table[data-phone-stack]')).toBeTruthy()
  })

  it('a desk draws the line as it did', () => {
    render(<PeopleHoursDueSummaries open onToggle={vi.fn()} teams={teamsApi()} />)
    const line = screen.getByText('Service: $400')
    expect(line.querySelector('[data-ledger-cue]')).toBeNull()
    expect(line.style.minHeight).toBe('')
    expect(line.getAttribute('title')).toBe('Click to view ledger')
  })
})

describe('Teams on a phone', () => {
  it('carries the mark, names each ×, and its delete window is no wider than the screen', () => {
    stubPhoneWidth(true)
    const api = teamsApi({ teamToDelete: { id: 't1', name: 'Service' } })
    const { container } = render(<PeopleHoursTeams open onToggle={vi.fn()} canAccessPay showPeopleForMatrix={['Ada Example', 'Ben Sample', 'Cy Made Up']} teams={api} />)
    expect(container.querySelector('#people-hours-teams')?.hasAttribute('data-pay-window')).toBe(true)
    const off = screen.getByRole('button', { name: 'Remove Ada Example from Service' })
    expect(off.hasAttribute('data-press-in-line')).toBe(true)
    expect(off.style.minWidth).toBe('44px')
    fireEvent.click(off)
    expect(api.removeTeamMember).toHaveBeenCalledWith('t1', 'Ada Example')
    expect(screen.getByRole('button', { name: 'Delete team Service' }).style.minWidth).toBe('44px')
    const dialog = screen.getByRole('dialog')
    expect(dialog.hasAttribute('data-pay-window')).toBe(true)
    expect(dialog.style.minWidth).toBe('min(320px, 100%)')
  })

  it('a desk keeps each × as small as it was, with its name', () => {
    render(<PeopleHoursTeams open onToggle={vi.fn()} canAccessPay showPeopleForMatrix={['Ada Example', 'Ben Sample']} teams={teamsApi()} />)
    expect(screen.getByRole('button', { name: 'Remove Ada Example from Service' }).style.minWidth).toBe('')
    expect(screen.getByRole('button', { name: 'Delete team Service' }).style.minWidth).toBe('')
  })
})
