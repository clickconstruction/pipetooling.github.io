// @vitest-environment jsdom
/**
 * Render smoke for The Scoreboard (punch list #466, step 2): the page at `/scoreboard`. One read hands over the
 * permits, and the two switches and the cities' chips count what is held. Every company and count here is made up,
 * and every day is counted back from today so the smoke reads the same on any date.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { installDomShims, renderWithProviders } from '../test/renderSmokeMocks'
import { todayYmdInAppTz, ymdAddDays } from '../utils/dateUtils'
import { parseScoreboardDoc } from '../lib/scoreboard/scoreboardRead'
import { OUR_SCORE_KEY } from '../lib/scoreboard/scoreboard'
import { plumberKey } from '../lib/research/permitMarketShape'
import { monthName, monthOfDay, monthYearWords, monthsBefore } from '../lib/scoreboard/scoreboardMonths'

const { auth, io } = vi.hoisted(() => ({
  auth: { role: 'dev' as string },
  io: { loadScoreboardDoc: vi.fn(), loadScoreRecordsStarts: vi.fn(), loadOurNames: vi.fn(), loadScoreMonths: vi.fn(), loadNewestScoreMonth: vi.fn() },
}))

vi.mock('../hooks/useAuth', async () => {
  const { makeUseAuthValue } = await import('../test/renderSmokeMocks')
  const useAuth = () => makeUseAuthValue({ role: auth.role })
  return { useAuth, useOptionalAuth: useAuth }
})
vi.mock('../lib/scoreboard/scoreboardIo', () => ({
  SCORE_CITIES: ['San Antonio', 'Austin', 'New Braunfels', 'San Marcos', 'Seguin'],
  loadScoreboardDoc: io.loadScoreboardDoc,
  loadScoreRecordsStarts: io.loadScoreRecordsStarts,
}))
vi.mock('../lib/research/ourNamesIo', () => ({ loadOurNames: io.loadOurNames }))
// The record the morning pull keeps: the months of the line and last month's places for the page, the newest month for the tab.
vi.mock('../lib/scoreboard/scoreboardMonthsIo', () => ({
  NO_SCORE_MONTHS: { rows: [], lastMonthPlaces: {} },
  loadScoreMonths: io.loadScoreMonths,
  loadNewestScoreMonth: io.loadNewestScoreMonth,
  newestScoreMonthKnown: () => undefined,
}))

installDomShims()

const TODAY = todayYmdInAppTz()
const OLD = ymdAddDays(TODAY, -200)

const DOC = parseScoreboardDoc({
  permits: [
    ['San Antonio', 'Lone Oak Plumbing', 'Plumbing General Permit', TODAY, false, 9],
    ['San Antonio', 'Marlow Mechanical', 'Plumbing General Permit', TODAY, false, 5],
    ['San Antonio', 'Alder Creek Plumbing', 'Plumbing General Permit', TODAY, false, 3],
    ['San Antonio', 'Quarry Street Plumbing', 'Plumbing General Permit', TODAY, false, 2],
    ['San Antonio', 'Green Arc Irrigation', 'Plumbing Irrigation Permit', TODAY, false, 40],
    ['San Antonio', 'Dana Whitlock, Ridgeway Builders', 'Plumbing General Permit', TODAY, true, 6],
    ['Austin', 'Alder Creek Plumbing', 'Plumbing Permit', TODAY, false, 1],
    ['Austin', 'Juniper Pipe Co', 'Plumbing Permit', OLD, false, 7],
    ['Seguin', null, 'Residential Plumbing', TODAY, false, 4],
  ],
  jobs: [
    ['San Antonio', 'Marlow Mechanical', TODAY, 'Ridgeway Builders', 'Dana Whitlock, Ridgeway Builders'],
    ['San Antonio', 'Marlow Mechanical', TODAY, 'Ridgeway Builders', 'Dana Whitlock, Ridgeway Builders'],
    ['Austin', 'Alder Creek Plumbing', TODAY, null, 'Halden Commercial'],
  ],
})

async function open() {
  const { default: Scoreboard } = await import('./Scoreboard')
  renderWithProviders(<Scoreboard />, { route: '/scoreboard' })
}

const rows = () => within(screen.getByTestId('scoreboard-list')).getAllByRole('row').slice(1).map((r) => r.textContent ?? '')

describe('The Scoreboard page (punch list #466, step 2)', () => {
  beforeEach(() => {
    auth.role = 'dev'
    io.loadScoreboardDoc.mockReset().mockResolvedValue(DOC)
    io.loadScoreRecordsStarts.mockReset().mockResolvedValue([
      { city: 'San Antonio', recordsStartYmd: ymdAddDays(TODAY, -900) },
      { city: 'Austin', recordsStartYmd: ymdAddDays(TODAY, -100) },
    ])
    io.loadOurNames.mockReset().mockResolvedValue({ names: ['Alder Creek Plumbing'], companyName: 'Alder Creek Plumbing' })
    io.loadScoreMonths.mockReset().mockResolvedValue({ rows: [], lastMonthPlaces: {} })
    io.loadNewestScoreMonth.mockReset().mockResolvedValue(null)
  })

  it('draws our place by month, how far we moved since last month, and how far each plumber did (step 4)', async () => {
    const thisMonth = monthOfDay(TODAY)
    const lastMonth = monthsBefore(thisMonth, 1)
    io.loadScoreMonths.mockResolvedValue({
      rows: [
        { month: monthsBefore(thisMonth, 2), asOf: monthsBefore(thisMonth, 2), place: 6, plumbers: 5 },
        { month: lastMonth, asOf: lastMonth, place: 5, plumbers: 5 },
        { month: thisMonth, asOf: thisMonth, place: 4, plumbers: 5 },
      ],
      // Last month: Juniper first, Lone Oak second, Marlow third, and Alder Creek, ours, fifth. Nobody held the fifth plumber.
      lastMonthPlaces: { [plumberKey('Juniper Pipe Co')]: 1, [plumberKey('Lone Oak Plumbing')]: 2, [plumberKey('Marlow Mechanical')]: 3, [OUR_SCORE_KEY]: 5 },
    })
    io.loadNewestScoreMonth.mockResolvedValue({ month: thisMonth, asOf: thisMonth, place: 4, plumbers: 5 })
    await open()
    expect((await screen.findByTestId('scoreboard-our-place')).textContent).toBe('#4')
    expect(screen.getByTestId('scoreboard-our-moved').textContent).toBe(`Up 1 place since ${monthName(lastMonth)}.`)
    // The third tile: the line, where it starts, and the one count it is kept by.
    expect(screen.getByTestId('scoreboard-month-line').getAttribute('aria-label')).toBe(
      `Our place by month: ${monthName(monthsBefore(thisMonth, 2))} #6, ${monthName(lastMonth)} #5, ${monthName(thisMonth)} #4`,
    )
    expect(screen.getByTestId('scoreboard-month-words').textContent).toBe(`#6 in ${monthYearWords(monthsBefore(thisMonth, 2))}. Up is better.`)
    expect(screen.getByText('By every plumbing permit, twelve months, all five cities.')).toBeTruthy()
    // The list's Moved column, between the share and the builder.
    expect(within(screen.getByTestId('scoreboard-list')).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Place', 'Plumber', 'Permits', 'Share', 'Moved', 'Plumbs most for'])
    fireEvent.click(screen.getByTestId('scoreboard-below'))
    const moved = () => [...screen.getByTestId('scoreboard-list').querySelectorAll('td[data-moved]')].map((td) => [td.textContent, td.getAttribute('title')])
    expect(moved()).toEqual([
      ['▲ 1', 'Up 1'],
      ['▼ 1', 'Down 1'],
      ['·', 'No change'],
      ['▲ 1', 'Up 1'],
      ['·', 'Not on last month’s list'],
    ])
    // Our place rides the page's own tab.
    expect((await screen.findByTestId('bridge-sister-pill-scoreboard')).textContent).toBe('#4')
    // Off the count the record is kept by, nothing says how far anybody moved. The third tile stays.
    fireEvent.click(screen.getByRole('button', { name: '90 days' }))
    expect(screen.queryByTestId('scoreboard-our-moved')).toBeNull()
    expect(within(screen.getByTestId('scoreboard-list')).getAllByRole('columnheader').map((h) => h.textContent)).not.toContain('Moved')
    expect(screen.getByTestId('scoreboard-month-words').textContent).toContain('Up is better.')
    fireEvent.click(screen.getByRole('button', { name: '12 months' }))
    expect(screen.getByTestId('scoreboard-our-moved')).toBeTruthy()
    expect(io.loadScoreMonths).toHaveBeenCalledTimes(1)
  })

  it('with no month on record says so on the third tile, and draws no Moved column and no value on the tab', async () => {
    await open()
    expect((await screen.findByTestId('scoreboard-month-words')).textContent).toBe('No month is on record yet. The first is kept the next morning the permits are read.')
    expect(screen.queryByTestId('scoreboard-month-line')).toBeNull()
    expect(screen.getByTestId('scoreboard-our-moved').textContent).toBe(`No place of ours is on record for ${monthName(monthsBefore(monthOfDay(TODAY), 1))}.`)
    expect(within(screen.getByTestId('scoreboard-list')).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Place', 'Plumber', 'Permits', 'Share', 'Plumbs most for'])
    expect(screen.queryByTestId('bridge-sister-pill-scoreboard')).toBeNull()
  })

  it('opens on every plumbing permit over twelve months: our place, the next place up, and the list from first place down to us', async () => {
    await open()
    expect((await screen.findByTestId('scoreboard-our-place')).textContent).toBe('#4')
    // 9 + 7 + 5 + (3 + 1) + 2 = 27 counted. The sprinkler permits, the applicant's and the unnamed are out.
    expect(screen.getByTestId('scoreboard-our-words').textContent).toBe('of 5 plumbers. 4 permits, 14.8% of all of it.')
    expect(screen.getByTestId('scoreboard-next-up').textContent).toBe('2 more permits passes Marlow Mechanical, who has 5.')
    expect(rows()).toEqual([
      '#1Lone Oak Plumbing933.3%·',
      '#2Juniper Pipe Co725.9%·',
      '#3Marlow Mechanical518.5%Ridgeway Builders',
      '#4Alder Creek Plumbing414.8%Halden Commercial',
    ])
    // Ours is the one row tinted and marked.
    expect(screen.getByTestId('scoreboard-list').querySelectorAll('tr[data-ours="yes"]')).toHaveLength(1)
    expect(screen.getByTestId('scoreboard-below').textContent).toBe('Show the 1 plumber below us')
    fireEvent.click(screen.getByTestId('scoreboard-below'))
    expect(rows()).toHaveLength(5)
    expect(screen.getByTestId('scoreboard-below').textContent).toBe('Hide the plumbers below us')
    // What is counted, what is left out, how far back, and the names counted as ours.
    expect(screen.getByTestId('scoreboard-counted').textContent).toBe('Counted: 27 plumbing permits that name a plumber, in the five cities we read, Austin to San Antonio.')
    expect(screen.getByTestId('scoreboard-left-out').textContent).toBe(
      'Left out: 40 irrigation, gas, sewer and other permits that are not a building\'s plumbing, 6 that carry the building permit\'s own applicant and no plumber and 4 that name nobody.',
    )
    expect(screen.getByText(/name no plumber on a permit/).textContent).toBe('New Braunfels, San Marcos and Seguin name no plumber on a permit, so they add nothing.')
    expect(screen.getByText(/do not reach twelve months/).textContent).toContain('Austin since ')
    expect(screen.getByTestId('scoreboard-our-names').textContent).toContain('Counted as ours: Alder Creek Plumbing.')
    // One read on opening, and a press reads nothing more.
    expect(io.loadScoreboardDoc).toHaveBeenCalledTimes(1)
  })

  it('counts the commercial jobs on the switch\'s other side, and a shorter span on the second switch', async () => {
    await open()
    await screen.findByTestId('scoreboard-our-place')
    fireEvent.click(screen.getByRole('button', { name: 'Commercial jobs only' }))
    expect(rows()).toEqual(['#1Marlow Mechanical266.7%Ridgeway Builders', '#2Alder Creek Plumbing133.3%Halden Commercial'])
    expect(screen.getByTestId('scoreboard-next-up').textContent).toBe('2 more jobs passes Marlow Mechanical, who has 2.')
    expect(screen.getByTestId('scoreboard-counted').textContent).toBe('Counted: 3 commercial jobs that name a plumber, in the five cities we read, Austin to San Antonio.')
    expect(screen.queryByTestId('scoreboard-left-out')).toBeNull()
    expect(screen.getByText(/San Antonio writes the applicant/)).toBeTruthy()
    // Back to every permit, 90 days: the plumber whose permits are 200 days old is off the list.
    fireEvent.click(screen.getByRole('button', { name: 'Every plumbing permit' }))
    fireEvent.click(screen.getByRole('button', { name: '90 days' }))
    expect(rows().some((r) => r.includes('Juniper Pipe Co'))).toBe(false)
    expect(screen.getByTestId('scoreboard-our-place').textContent).toBe('#3')
    expect(io.loadScoreboardDoc).toHaveBeenCalledTimes(1)
  })

  it('narrows to one city on its chip, and a city that names nobody is no press', async () => {
    await open()
    await screen.findByTestId('scoreboard-our-place')
    const cities = screen.getByRole('group', { name: 'City' })
    expect(within(cities).getByRole('button', { name: /All five cities/ }).textContent).toBe('All five cities #4')
    expect(within(cities).getByRole('button', { name: /Austin/ }).textContent).toBe('Austin #2 · 1')
    expect(within(cities).queryByRole('button', { name: /Seguin/ })).toBeNull()
    expect(within(cities).getByText('Seguin, no plumber named')).toBeTruthy()
    fireEvent.click(within(cities).getByRole('button', { name: /Austin/ }))
    expect(rows()).toEqual(['#1Juniper Pipe Co787.5%·', '#2Alder Creek Plumbing112.5%Halden Commercial'])
    expect(screen.getByTestId('scoreboard-counted').textContent).toBe('Counted: 8 plumbing permits that name a plumber, in Austin.')
    // The chip for every city keeps the place over all five.
    expect(within(cities).getByRole('button', { name: /All five cities/ }).textContent).toBe('All five cities #4')
  })

  it('says so when no counted permit names us, and points at the names that are us', async () => {
    io.loadOurNames.mockResolvedValue({ names: [], companyName: null })
    await open()
    await screen.findByTestId('scoreboard-list')
    expect(screen.queryByTestId('scoreboard-our-place')).toBeNull()
    expect(screen.getByText('Check the names that are us').getAttribute('href')).toBe('/settings?tab=settings-company#settings-company-our-permit-names')
    expect(screen.getByTestId('scoreboard-next-up').textContent).toBe('A permit that names us puts us on the list.')
    expect(screen.getByTestId('scoreboard-our-names').textContent).toContain('No counted permit carries a name that is ours.')
  })

  it('opens under the Bridge\'s row of tabs, with The Scoreboard lit as its one top heading (step 3)', async () => {
    await open()
    await screen.findByTestId('scoreboard-our-place')
    const row = screen.getByRole('navigation', { name: 'The Bridge and its sister pages' })
    expect(within(row).getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['The Bridge', '/bridge'],
      ['The Scoreboard', '/scoreboard'],
      ['The Punch list', '/punch-list'],
    ])
    const here = within(row).getByRole('link', { name: 'The Scoreboard' })
    expect(here.getAttribute('aria-current')).toBe('page')
    const tops = screen.getAllByRole('heading', { level: 1 })
    expect(tops).toHaveLength(1)
    expect(tops[0]!.contains(here)).toBe(true)
    // The row is the first thing the page draws.
    expect(screen.getByTestId('scoreboard-page').firstElementChild).toBe(row)
  })

  it('says the count is not on the database yet before the read exists', async () => {
    io.loadScoreboardDoc.mockResolvedValue(null)
    await open()
    expect((await screen.findByTestId('scoreboard-not-yet')).textContent).toContain('not on the database yet')
    expect(screen.queryByTestId('scoreboard-list')).toBeNull()
  })

  it('draws a failed read\'s reason and no count', async () => {
    io.loadScoreboardDoc.mockRejectedValue(new Error('permission denied for table permits'))
    await open()
    expect(await screen.findByText(/permission denied for table permits/)).toBeTruthy()
    expect(screen.queryByTestId('scoreboard-list')).toBeNull()
    expect(screen.queryByTestId('scoreboard-reading')).toBeNull()
  })

  it('is the owner\'s and a dev\'s: another role is sent away and reads nothing', async () => {
    auth.role = 'assistant'
    await open()
    await waitFor(() => expect(screen.queryByTestId('scoreboard-page')).toBeNull())
    expect(io.loadScoreboardDoc).not.toHaveBeenCalled()
    auth.role = 'master_technician'
    await open()
    expect(await screen.findByTestId('scoreboard-our-place')).toBeTruthy()
  })
})
