// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { useLocation } from 'react-router-dom'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { answerBook } from '../../lib/research/builderAnswers'
import type { ContactLine } from '../../lib/research/builderPeople'
import type { BuilderRow } from '../../lib/research/permitBuilders'

/**
 * Builders, the People side (punch list #465, step 4): the switch over the list, the same permits by the person
 * who filed them, and a person's page. Mounted through Builders, so the switch, the address and the side are
 * held together. Every name here is made up.
 */
const research = vi.hoisted(() => ({ loadBuilders: vi.fn(), loadBuildersOf: vi.fn(), loadBuilderContacts: vi.fn(), loadPermitsOfBuilder: vi.fn(), loadBuilderStanding: vi.fn(), markBuilder: vi.fn(), saveBuilder: vi.fn(), pullPermitsBack: vi.fn(), loadRecordsStart: vi.fn() }))
const siteIo = vi.hoisted(() => ({ loadAllNameAnswers: vi.fn(), loadAllNameContactMatches: vi.fn(), loadCustomerNames: vi.fn(), loadRecentBidsWithCustomer: vi.fn(), loadPermitsByHouseNumber: vi.fn(), recordNameAnswer: vi.fn() }))
const answersIo = vi.hoisted(() => ({ loadBuilderAnswersGround: vi.fn() }))
const marketIo = vi.hoisted(() => ({ loadBuilderLookupOf: vi.fn(), recordLookupCheck: vi.fn() }))
vi.mock('../../lib/research/permitResearchIo', () => research)
// A company's page reads whether we ever called it and which names a person folded together (punch list #465). Here it reads neither.
vi.mock('../../lib/research/builderLastCallIo', () => ({ loadBuilderCalls: vi.fn(async () => ({ leads: 0, calls: 0, last: null })) }))
vi.mock('../../lib/research/builderNamesIo', () => ({ loadBuilderNameAnswers: vi.fn(async () => null), recordBuilderNameAnswers: vi.fn() }))
vi.mock('../../lib/research/bidSiteIo', () => siteIo)
vi.mock('../../lib/research/builderAnswersIo', () => answersIo)
vi.mock('../../lib/research/permitMarketIo', () => marketIo)

import { PermitBuilders } from './PermitBuilders'

const builder = (over: Partial<BuilderRow> & Pick<BuilderRow, 'key'>): BuilderRow => ({ name: null, sample_contact: null, kind: null, mark: null, mark_reason: null, mark_by_name: null, mark_at: null, permits: 1, open: 0, last_permit_on: '2026-11-03', plumber: null, plumber_jobs: 0, bids: 0, won: 0, last_bid_on: null, ...over })
const line = (over: Partial<ContactLine> & Pick<ContactLine, 'key' | 'contact'>): ContactLine => ({ permits: 1, open: 0, last_permit_on: '2026-11-01', declared: null, declared_permits: 0, cities: ['Austin'], ...over })

const BUILDERS: BuilderRow[] = [
  builder({ key: 'sablecreekconstruction', sample_contact: 'Dana Whitlock, Sable Creek Construction', permits: 6, open: 4, declared: 600_000, declared_permits: 3, cities: ['Austin'] }),
  builder({ key: 'haldencommercial', name: 'Halden Commercial', sample_contact: 'Halden Commercial Group, Omar Reyes', permits: 7, open: 1, declared: 400_000, declared_permits: 3, bids: 4, won: 1, last_bid_on: '2026-08-26', cities: ['San Antonio'] }),
  builder({ key: 'juniperridgepartners', sample_contact: 'Dana Whitlock, Juniper Ridge Partners', permits: 2, open: 2, cities: ['Austin'] }),
  builder({ key: 'tallpinedevelopment', sample_contact: 'Tall Pine Development', permits: 5, open: 5, declared: 1_000_000, declared_permits: 5, cities: ['Austin'] }),
]
const LINES: ContactLine[] = [
  line({ key: 'sablecreekconstruction', contact: 'Dana Whitlock, Sable Creek Construction', permits: 6, open: 4, last_permit_on: '2026-11-09', declared: 600_000, declared_permits: 3 }),
  line({ key: 'haldencommercial', contact: 'DANA WHITLOCK, Halden Commercial Group', permits: 3, open: 1, last_permit_on: '2026-10-21', declared: 300_000, declared_permits: 1, cities: ['San Antonio'] }),
  line({ key: 'juniperridgepartners', contact: 'Dana Whitlock, Juniper Ridge Partners', permits: 2, open: 2, last_permit_on: '2026-11-06' }),
  line({ key: 'haldencommercial', contact: 'Halden Commercial Group, Omar Reyes', permits: 4, open: 0, declared: 100_000, declared_permits: 2, cities: ['San Antonio'] }),
  line({ key: 'tallpinedevelopment', contact: 'Tall Pine Development', permits: 5, open: 5, declared: 1_000_000, declared_permits: 5 }),
]
const CITIES = ['San Antonio', 'Austin', 'Seguin']

function Address() {
  const { search } = useLocation()
  return <output data-address="">{search}</output>
}
const address = () => document.querySelector('[data-address]')?.textContent ?? ''
const draw = (route?: string, isMobile = false) =>
  renderWithProviders(
    <>
      <PermitBuilders city="San Antonio" cities={CITIES} authUserId="u1" todayYmd="2026-11-11" isMobile={isMobile} onChanged={() => {}} />
      <Address />
    </>,
    { route },
  )
const PEOPLE = '/prospects?tab=permits&view=builders&who=people'
const names = () => [...document.querySelectorAll('tr[data-person]')].map((r) => r.querySelector('button')?.textContent)

beforeEach(() => {
  research.loadBuilders.mockReset().mockResolvedValue(BUILDERS)
  research.loadBuildersOf.mockReset().mockResolvedValue(BUILDERS)
  research.loadBuilderContacts.mockReset().mockResolvedValue(LINES)
  research.loadPermitsOfBuilder.mockReset().mockResolvedValue([])
  research.loadBuilderStanding.mockReset().mockResolvedValue([])
  research.markBuilder.mockReset().mockResolvedValue(undefined)
  research.saveBuilder.mockReset().mockResolvedValue(undefined)
  research.pullPermitsBack.mockReset().mockResolvedValue(0)
  research.loadRecordsStart.mockReset().mockResolvedValue(null)
  siteIo.loadAllNameAnswers.mockReset().mockResolvedValue(null)
  siteIo.loadAllNameContactMatches.mockReset().mockResolvedValue([])
  siteIo.loadCustomerNames.mockReset().mockResolvedValue([])
  siteIo.loadRecentBidsWithCustomer.mockReset().mockResolvedValue([])
  siteIo.loadPermitsByHouseNumber.mockReset().mockResolvedValue([])
  siteIo.recordNameAnswer.mockReset().mockResolvedValue(undefined)
  answersIo.loadBuilderAnswersGround.mockReset().mockResolvedValue({ book: answerBook([], []), bids: [], me: 'u1', people: new Map() })
  marketIo.loadBuilderLookupOf.mockReset().mockResolvedValue({ rows: [], checks: [] })
  marketIo.recordLookupCheck.mockReset().mockResolvedValue(undefined)
})
afterEach(() => cleanup())

describe('Builders, the switch', () => {
  it('opens on Companies and reads no people until People is pressed', async () => {
    draw('/prospects?tab=permits&view=builders')
    const pair = await screen.findByRole('group', { name: 'Companies or people' })
    expect(within(pair).getByRole('button', { name: 'Companies' }).getAttribute('aria-pressed')).toBe('true')
    expect(within(pair).getByRole('button', { name: 'People' }).getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByRole('group', { name: 'Which builders' })).toBeTruthy()
    expect(research.loadBuilderContacts).not.toHaveBeenCalled()
  })

  it('a press on People puts the side on the address and draws the people, and Companies comes back', async () => {
    draw('/prospects?tab=permits&view=builders&looks=1')
    fireEvent.click(await screen.findByRole('button', { name: 'People' }))
    expect(address()).toBe('?tab=permits&view=builders&who=people')
    await waitFor(() => expect(names()).toEqual(['Dana Whitlock', 'Omar Reyes']))
    expect(research.loadBuilderContacts).toHaveBeenCalledWith(CITIES)
    expect(screen.queryByRole('group', { name: 'Which builders' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Companies' }))
    expect(address()).toBe('?tab=permits&view=builders')
    expect(await screen.findByRole('group', { name: 'Which builders' })).toBeTruthy()
  })
})

describe('Builders, People', () => {
  it('opens from its address: a row a person, with what they file, their two shares, who they file for and our bids', async () => {
    draw(PEOPLE)
    await waitFor(() => expect(names()).toEqual(['Dana Whitlock', 'Omar Reyes']))
    expect(screen.getByRole('button', { name: 'People' }).getAttribute('aria-pressed')).toBe('true')
    const dana = document.querySelector('tr[data-person="danawhitlock"]') as HTMLElement
    const cells = [...dana.querySelectorAll('td')].map((c) => c.textContent)
    expect(cells[0]).toBe('Dana Whitlocklast permit Nov 9 · Austin, San Antonio')
    expect(cells[1]).toBe('11')
    expect(cells[2]).toBe('7')
    // 900,000 of the 2,000,000 dollars on every line, and 11 of the 20 permits.
    expect(cells[3]).toBe('45.0%$900,000 declared')
    expect(cells[4]).toBe('55.0%')
    expect(cells[5]).toBe('3 companiesSable Creek Construction, Halden Commercial and 1 more')
    expect(cells[6]).toBe('4 with Halden Commercial')
    expect(cells[7]).toBe('Ours')
    const omar = document.querySelector('tr[data-person="omarreyes"]') as HTMLElement
    expect([...omar.querySelectorAll('td')].slice(5).map((c) => c.textContent)).toEqual(['Halden Commercial', '4 priced, 1 won', 'Ours'])
    expect(document.querySelector('[data-people-drawn]')?.textContent).toBe('2 drawn here of 2 people')
    expect(dana.querySelectorAll('[data-share-bar]')).toHaveLength(2)
  })

  it('sorts on a heading, narrows on a chip and finds by a company', async () => {
    research.loadBuildersOf.mockResolvedValue(BUILDERS.map((b) => ({ ...b, bids: 0, won: 0 })))
    research.loadBuilderContacts.mockResolvedValue([...LINES, line({ key: 'brooklinebuild', contact: 'Ada Brook, Brookline Build', permits: 20 })])
    draw(PEOPLE)
    await waitFor(() => expect(names()).toEqual(['Dana Whitlock', 'Omar Reyes', 'Ada Brook']))
    fireEvent.click(screen.getByRole('button', { name: 'Permits' }))
    expect(names()).toEqual(['Ada Brook', 'Dana Whitlock', 'Omar Reyes'])
    expect(screen.getByRole('columnheader', { name: /Permits/ }).getAttribute('aria-sort')).toBe('descending')
    fireEvent.click(screen.getByRole('button', { name: /^Person/ }))
    expect(names()).toEqual(['Ada Brook', 'Dana Whitlock', 'Omar Reyes'])
    expect(screen.getByRole('button', { name: 'Ours 0' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Not ours yet 3' }))
    expect(names()).toHaveLength(3)
    fireEvent.change(screen.getByLabelText('Search people'), { target: { value: 'juniper' } })
    expect(names()).toEqual(['Dana Whitlock'])
    expect(document.querySelector('[data-people-drawn]')?.textContent).toBe('1 drawn here of 3 people')
    fireEvent.change(screen.getByLabelText('Search people'), { target: { value: 'nobody at all' } })
    expect(document.querySelector('[data-empty-state]')).not.toBeNull()
    fireEvent.click(within(document.querySelector('[data-empty-state]') as HTMLElement).getByRole('button'))
    expect(names()).toHaveLength(3)
  })

  it('draws a card a person on a phone, with a picker to sort by', async () => {
    draw(PEOPLE, true)
    const card = (await waitFor(() => {
      const el = document.querySelector('button[data-person="danawhitlock"]')
      expect(el).not.toBeNull()
      return el
    })) as HTMLElement
    expect(card.textContent).toContain('Files for 3 companies: Sable Creek Construction, Halden Commercial and 1 more')
    expect(card.textContent).toContain('11 permits, 7 with no plumber yet')
    expect(card.textContent).toContain('Our bids: 4 with Halden Commercial')
    expect(screen.getByLabelText('Sort by')).toBeTruthy()
    expect(document.querySelector('table')).toBeNull()
  })

  it('says so when no line names a person with a company', async () => {
    research.loadBuilderContacts.mockResolvedValue([line({ key: 'tallpinedevelopment', contact: 'Tall Pine Development', permits: 5 })])
    draw(PEOPLE)
    expect(await screen.findByText('No people yet.')).toBeTruthy()
    expect(screen.getByText('A person shows here once a commercial building permit names them with a company.')).toBeTruthy()
  })

  it('waits for the database change, and names the reason when the read fails', async () => {
    research.loadBuilderContacts.mockResolvedValueOnce(null)
    const first = draw(PEOPLE)
    expect(await screen.findByText(/People opens once tonight’s database change is in/)).toBeTruthy()
    // The switch is still there, so Companies is one press away.
    expect(screen.getByRole('button', { name: 'Companies' })).toBeTruthy()
    first.unmount()
    research.loadBuilderContacts.mockRejectedValueOnce(new Error('Could not read the people on the permits: the network is down')).mockResolvedValue(LINES)
    draw(PEOPLE)
    expect(await screen.findByText(/the network is down/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(names()).toEqual(['Dana Whitlock', 'Omar Reyes']))
  })
})

describe('A person’s page', () => {
  it('opens from a name: the companies they file for, one row a company, and only what the permits say', async () => {
    draw(PEOPLE)
    fireEvent.click(await screen.findByRole('button', { name: 'Dana Whitlock' }))
    expect(address()).toBe('?tab=permits&view=builders&who=people&person=danawhitlock')
    expect(await screen.findByRole('heading', { level: 2, name: 'Dana Whitlock' })).toBeTruthy()
    const page = document.querySelector('[data-person-page="danawhitlock"]') as HTMLElement
    expect(within(page).getByText('Files permits for 3 companies')).toBeTruthy()
    expect(page.textContent).toContain('named on 11 commercial permits in the last year, 7 of them with no plumber yet')
    expect([...page.querySelectorAll('th')].map((h) => h.textContent)).toEqual(['Files for', 'Permits', 'Open now', 'Newest', 'Ours?'])
    expect([...page.querySelectorAll('tr[data-person-company]')].map((r) => [...r.querySelectorAll('td')].map((c) => c.textContent).join('|'))).toEqual([
      'Sable Creek Construction|6|4|Nov 9|Not ours yet',
      'Halden Commercial|3|1|Oct 21|Ours',
      'Juniper Ridge Partners|2|2|Nov 6|Not ours yet',
    ])
    expect(within(page).getByText('Only what the permits say: the name, the company on the line, and the jobs. Nothing about a private person is looked up.')).toBeTruthy()
    // The switch is the list's, so the page does not draw it.
    expect(screen.queryByRole('group', { name: 'Companies or people' })).toBeNull()
    fireEvent.click(within(page).getByRole('button', { name: 'Back to People' }))
    expect(address()).toBe('?tab=permits&view=builders&who=people')
    await waitFor(() => expect(names()).toEqual(['Dana Whitlock', 'Omar Reyes']))
  })

  it('a company on the page opens the company’s own page, and its Back lands on People', async () => {
    draw(`${PEOPLE}&person=danawhitlock`)
    const page = (await waitFor(() => {
      const el = document.querySelector('[data-person-page]')
      expect(el).not.toBeNull()
      return el
    })) as HTMLElement
    fireEvent.click(within(page).getByRole('button', { name: 'Halden Commercial' }))
    expect(address()).toBe('?tab=permits&view=builders&who=people&builder=haldencommercial')
    expect(await screen.findByRole('heading', { level: 2, name: 'Halden Commercial' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Back to Builders' }))
    expect(address()).toBe('?tab=permits&view=builders&who=people')
  })

  it('says so when no permit of the year names the person, and offers the list', async () => {
    draw(`${PEOPLE}&person=nobodyweknow`)
    expect(await screen.findByText('No permit under this name in the last twelve months.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Back to People' }))
    expect(address()).toBe('?tab=permits&view=builders&who=people')
  })

  it('stacks the companies on a phone', async () => {
    draw(`${PEOPLE}&person=danawhitlock`, true)
    const page = (await waitFor(() => {
      const el = document.querySelector('[data-person-page]')
      expect(el).not.toBeNull()
      return el
    })) as HTMLElement
    expect(page.querySelector('table')).toBeNull()
    expect(page.querySelectorAll('[data-person-company]')).toHaveLength(3)
    expect(page.textContent).toContain('3 permits, 1 with no plumber yet')
  })
})
