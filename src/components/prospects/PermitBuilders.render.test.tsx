// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { answerBook, type CountedBid, type CustomerName } from '../../lib/research/builderAnswers'
import type { NameAnswerRow } from '../../lib/research/nameAnswers'
import type { BuilderRow } from '../../lib/research/permitBuilders'
import type { ResearchPermitRow } from '../../lib/research/permitResearch'
import type { LookupCheckRow, LookupRow } from '../../lib/research/builderLookups'

/**
 * The answers on names as Builders shows them (punch list #307, PR 6's leftovers): the Our bids
 * column counts a tied customer's bids, and a builder's sheet shows each tie with whose word it
 * is, takes it back, asks *Same company?* of a customer whose name begins this one, and ties
 * any other through a search. Every name here is made up.
 */
const research = vi.hoisted(() => ({ loadBuilders: vi.fn(), loadBuildersOf: vi.fn(), loadPermitsOfBuilder: vi.fn(), loadBuilderStanding: vi.fn(), markBuilder: vi.fn(), saveBuilder: vi.fn(), pullPermitsBack: vi.fn(), loadRecordsStart: vi.fn() }))
const siteIo = vi.hoisted(() => ({ loadAllNameAnswers: vi.fn(), loadAllNameContactMatches: vi.fn(), loadCustomerNames: vi.fn(), loadRecentBidsWithCustomer: vi.fn(), loadPermitsByHouseNumber: vi.fn(), recordNameAnswer: vi.fn() }))
const answersIo = vi.hoisted(() => ({ loadBuilderAnswersGround: vi.fn() }))
const marketIo = vi.hoisted(() => ({ loadBuilderLookupOf: vi.fn(), recordLookupCheck: vi.fn() }))
vi.mock('../../lib/research/permitResearchIo', () => research)
vi.mock('../../lib/research/bidSiteIo', () => siteIo)
vi.mock('../../lib/research/builderAnswersIo', () => answersIo)
vi.mock('../../lib/research/permitMarketIo', () => marketIo)
// A company's page reads whether we ever called it (punch list #465). Here it reads no lead.
vi.mock('../../lib/research/builderLastCallIo', () => ({ loadBuilderCalls: vi.fn(async () => ({ leads: 0, calls: 0, last: null })) }))
// The names a person folded together (punch list #465, step 6). The table is absent unless a case says so.
const namesIo = vi.hoisted(() => ({ loadBuilderNameAnswers: vi.fn(), recordBuilderNameAnswers: vi.fn() }))
vi.mock('../../lib/research/builderNamesIo', () => namesIo)

import { PermitBuilders } from './PermitBuilders'

const CUSTOMERS: CustomerName[] = [
  { id: 'c1', name: 'Ridgeway Builders' },
  { id: 'c2', name: 'Ridgeway Builders, LLC' },
  { id: 'c3', name: 'Hartwell Interiors' },
  { id: 'c4', name: 'Tall Pine Development' },
]
const TEXAS = 'ridgewaybuildersoftexas'

function builder(over: Partial<BuilderRow> = {}): BuilderRow {
  return { key: TEXAS, name: null, sample_contact: 'Ridgeway Builders of Texas LLC', kind: null, mark: null, mark_reason: null, mark_by_name: null, mark_at: null, permits: 7, open: 2, last_permit_on: '2026-11-03', plumber: null, plumber_jobs: 0, bids: 0, won: 0, last_bid_on: null, ...over }
}
const copperline = builder({ key: 'copperlinemechanical', sample_contact: 'Copperline Mechanical', permits: 3, open: 0 })

const tie = (over: Partial<NameAnswerRow> = {}): NameAnswerRow => ({ id: 'a1', builder_key: TEXAS, customer_id: 'c2', answer: 'works_for', scope: 'all', permit_id: null, name: 'Ridgeway Builders of Texas LLC', answered_by: 'u2', answered_at: '2026-11-09T18:00:00Z', ...over })
const bid = (id: string, over: Partial<CountedBid> = {}): CountedBid => ({ id, customerId: 'c1', outcome: null, bidOn: '2026-06-01', projectName: 'Mill Street Lofts', legacyGcName: null, ...over })

/** What the list knows about the answers, built by the kernel the screen reads. */
function ground(rows: NameAnswerRow[], bids: CountedBid[] = []) {
  return { book: answerBook(rows, CUSTOMERS), bids, me: 'u1', people: new Map([['u1', 'Eve'], ['u2', 'Sam']]) }
}

function draw(isMobile = false) {
  return renderWithProviders(<PermitBuilders city="San Antonio" authUserId="u1" todayYmd="2026-11-11" isMobile={isMobile} onChanged={() => {}} />)
}

/** A name on the list opens its profile (punch list #465, step 2). */
async function openProfile(name: string) {
  fireEvent.click(await screen.findByRole('button', { name }))
  return await screen.findByRole('heading', { level: 2, name })
}

/** The builder's sheet opens from its profile. */
async function openSheet(name: string) {
  await openProfile(name)
  fireEvent.click(screen.getByRole('button', { name: 'Mark, kind and ties' }))
  return await screen.findByRole('dialog')
}

beforeEach(() => {
  research.loadBuilders.mockReset().mockResolvedValue([builder(), copperline])
  // The list reads `research_builders_v2` for the cities it is given. Each case sets what a city's read gives, as before.
  research.loadBuildersOf.mockReset().mockImplementation((cities: string[]) => research.loadBuilders(cities[0]))
  research.loadPermitsOfBuilder.mockReset().mockResolvedValue([])
  research.loadBuilderStanding.mockReset().mockResolvedValue([])
  research.markBuilder.mockReset().mockResolvedValue(undefined)
  research.saveBuilder.mockReset().mockResolvedValue(undefined)
  research.pullPermitsBack.mockReset().mockResolvedValue(0)
  research.loadRecordsStart.mockReset().mockResolvedValue(null)
  // The worklist's own reads: the table is absent for it unless a test says so, so no chip.
  siteIo.loadAllNameAnswers.mockReset().mockResolvedValue(null)
  siteIo.loadAllNameContactMatches.mockReset().mockResolvedValue([])
  siteIo.loadCustomerNames.mockReset().mockResolvedValue(CUSTOMERS)
  siteIo.loadRecentBidsWithCustomer.mockReset().mockResolvedValue([])
  siteIo.loadPermitsByHouseNumber.mockReset().mockResolvedValue([])
  siteIo.recordNameAnswer.mockReset().mockResolvedValue(undefined)
  answersIo.loadBuilderAnswersGround.mockReset().mockResolvedValue(ground([]))
  // Nobody looked any name up unless a test says so.
  marketIo.loadBuilderLookupOf.mockReset().mockResolvedValue({ rows: [], checks: [] })
  marketIo.recordLookupCheck.mockReset().mockResolvedValue(undefined)
  namesIo.loadBuilderNameAnswers.mockReset().mockResolvedValue(null)
  namesIo.recordBuilderNameAnswers.mockReset().mockResolvedValue(undefined)
})
afterEach(() => cleanup())

describe('Builders, Our bids', () => {
  it('counts the bids of a customer someone tied the name to, and says through whom', async () => {
    answersIo.loadBuilderAnswersGround.mockResolvedValue(ground([tie()], [bid('b1', { outcome: 'won' }), bid('b2', { customerId: 'c2', bidOn: '2026-10-14' }), bid('b3', { projectName: 'ZZ Shadow MILL STREET LOFTS' })]))
    draw()
    expect(await screen.findByText('2 priced, 1 won')).toBeTruthy()
    expect(screen.getByText('through Ridgeway Builders')).toBeTruthy()
    // The untied name still reads the same-name count alone.
    expect(screen.getByText('never')).toBeTruthy()
    // A tied name is no longer one to get to know: only the other builder is left.
    expect(screen.getByRole('button', { name: '3 or more permits and never bid 1' })).toBeTruthy()
    expect(answersIo.loadBuilderAnswersGround).toHaveBeenCalledTimes(1)
  })

  it('adds the answers to the same-name count the read gave', async () => {
    research.loadBuilders.mockResolvedValue([builder({ bids: 3, won: 1, last_bid_on: '2026-02-01' })])
    answersIo.loadBuilderAnswersGround.mockResolvedValue(ground([tie()], [bid('b1', { outcome: 'won', bidOn: '2026-10-14' })]))
    draw()
    expect(await screen.findByText('4 priced, 2 won')).toBeTruthy()
    const sheet = await openSheet('Ridgeway Builders of Texas LLC')
    // No builder's permits in this city name a plumber, so the sheet says nothing of one.
    expect(within(sheet).getByText('Our bids: 4 priced, 2 won, the last on Oct 14.')).toBeTruthy()
    expect(within(sheet).getByText('1 of them is with Ridgeway Builders, tied to this name by a person’s word.')).toBeTruthy()
    // The page behind the sheet links to the tied customer's record, its Permits tab (punch list #465, step 2).
    const tied = document.querySelector('[data-profile-tied]') as HTMLElement
    expect(tied.textContent).toBe('Their record with us: Ridgeway Builders.')
    expect(within(tied).getByRole('link', { name: 'Ridgeway Builders' }).getAttribute('href')).toMatch(/^\/customers\/c[12]\?tab=permits$/)
  })

  it('says it on a phone card too', async () => {
    answersIo.loadBuilderAnswersGround.mockResolvedValue(ground([tie()], [bid('b1')]))
    draw(true)
    expect(await screen.findByText('Our bids: 1 priced, none won')).toBeTruthy()
  })

  it('draws the plumber column only where some builder’s permits name a plumber', async () => {
    // Nobody named: no column on the desk, and the phone card and the sheet say nothing of a plumber.
    draw()
    await screen.findByText('Ridgeway Builders of Texas LLC')
    expect(screen.queryByRole('columnheader', { name: 'Their plumber' })).toBeNull()
    expect(screen.queryByText(/not named on the permits/)).toBeNull()
    cleanup()
    // One builder's permits name a plumber: the column is back, and the other builder reads not named.
    research.loadBuilders.mockResolvedValue([builder(), builder({ key: 'tallpine', sample_contact: 'Tall Pine Development', plumber: 'Blue Heron Plumbing', plumber_jobs: 2 })])
    draw()
    expect(await screen.findByRole('columnheader', { name: 'Their plumber' })).toBeTruthy()
    expect(screen.getByText('Blue Heron Plumbing on 2')).toBeTruthy()
    expect(screen.getByText('not named on the permits')).toBeTruthy()
  })

  it('reads the same-name count alone before the answers table is on the database, and draws no section on the sheet', async () => {
    answersIo.loadBuilderAnswersGround.mockResolvedValue(null)
    research.loadBuilders.mockResolvedValue([builder({ bids: 3, won: 1 })])
    draw()
    expect(await screen.findByText('3 priced, 1 won')).toBeTruthy()
    const sheet = await openSheet('Ridgeway Builders of Texas LLC')
    expect(within(sheet).queryByTestId('builder-name-ties')).toBeNull()
  })

  it('names the reason when the answers cannot be read, and still lists the builders', async () => {
    answersIo.loadBuilderAnswersGround.mockRejectedValue(new Error('The network dropped.'))
    draw()
    expect(await screen.findByText('The network dropped.')).toBeTruthy()
    expect(screen.getByText('Until the answers on names read, Our bids counts the same name only.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Copperline Mechanical' })).toBeTruthy()
  })
})

describe('Builders, who holds the work (punch list #465, step 1)', () => {
  const halden = builder({ key: 'haldencommercial', sample_contact: 'Halden Commercial', permits: 6, open: 3, declared: 600_000, declared_permits: 5, bids: 4, won: 1, cities: ['Austin', 'San Antonio'] })
  const sable = builder({ key: 'sablecreek', sample_contact: 'Sable Creek Construction', permits: 3, open: 2, declared: 300_000, declared_permits: 3, cities: ['Austin'] })
  const bexley = builder({ key: 'bexleygroup', sample_contact: 'Bexley Group', permits: 1, open: 1, declared: null, declared_permits: 0, cities: ['Seguin'] })
  const names = () => screen.getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('button')[0]?.textContent)
  const everyCity = (isMobile = false) => renderWithProviders(<PermitBuilders city="San Antonio" cities={['San Antonio', 'Austin', 'Seguin']} authUserId="u1" todayYmd="2026-11-11" isMobile={isMobile} onChanged={() => {}} />)

  it('gives each name its share of the dollars and of the permits, each a bar, and says the dollars', async () => {
    research.loadBuilders.mockResolvedValue([halden, sable, bexley])
    draw()
    const row = (await screen.findByRole('button', { name: 'Halden Commercial' })).closest('tr') as HTMLElement
    expect(within(row).getByLabelText('Share of dollars: 66.7%')).toBeTruthy()
    expect(within(row).getByLabelText('Share of permits: 60.0%')).toBeTruthy()
    expect(row.querySelectorAll('[data-share-bar]')).toHaveLength(2)
    expect(row.textContent).toContain('$600,000 declared')
    expect(within(row).getByText('Ours')).toBeTruthy()
    // A name whose permits declare nothing has the permits' bar alone, and is not ours yet.
    const none = screen.getByRole('button', { name: 'Bexley Group' }).closest('tr') as HTMLElement
    expect(within(none).getByLabelText('Share of dollars: none declared')).toBeTruthy()
    expect(none.querySelectorAll('[data-share-bar]')).toHaveLength(1)
    expect(within(none).getByText('Not ours yet')).toBeTruthy()
  })

  it('opens on the most dollars, and a press on a heading sorts and says which way', async () => {
    research.loadBuilders.mockResolvedValue([sable, bexley, halden])
    draw()
    await screen.findByRole('button', { name: 'Halden Commercial' })
    expect(names()).toEqual(['Halden Commercial', 'Sable Creek Construction', 'Bexley Group'])
    expect(screen.getByRole('columnheader', { name: 'Share of dollars ▾' }).getAttribute('aria-sort')).toBe('descending')
    fireEvent.click(screen.getByRole('button', { name: 'Builder' }))
    expect(names()).toEqual(['Bexley Group', 'Halden Commercial', 'Sable Creek Construction'])
    expect(screen.getByRole('columnheader', { name: 'Builder ▴' }).getAttribute('aria-sort')).toBe('ascending')
    fireEvent.click(screen.getByRole('button', { name: 'Builder ▴' }))
    expect(names()).toEqual(['Sable Creek Construction', 'Halden Commercial', 'Bexley Group'])
    fireEvent.click(screen.getByRole('button', { name: 'Open now' }))
    expect(names()).toEqual(['Halden Commercial', 'Sable Creek Construction', 'Bexley Group'])
  })

  it('narrows to ours or not ours yet, counts each, and says how many are drawn', async () => {
    research.loadBuilders.mockResolvedValue([halden, sable, bexley])
    draw()
    await screen.findByRole('button', { name: 'Halden Commercial' })
    const whose = screen.getByRole('group', { name: 'Whose work' })
    expect(within(whose).getByRole('button', { name: 'Everyone 3' }).getAttribute('aria-pressed')).toBe('true')
    expect(whose.parentElement?.textContent).toContain('3 drawn here of 3 companies')
    fireEvent.click(within(whose).getByRole('button', { name: 'Not ours yet 2' }))
    expect(names()).toEqual(['Sable Creek Construction', 'Bexley Group'])
    expect(whose.parentElement?.textContent).toContain('2 drawn here of 3 companies')
    fireEvent.click(within(whose).getByRole('button', { name: 'Ours 1' }))
    expect(names()).toEqual(['Halden Commercial'])
  })

  it('counts a name a person tied to a customer as ours, with no bid of its own', async () => {
    research.loadBuilders.mockResolvedValue([builder({ declared: 100, declared_permits: 1 }), sable])
    answersIo.loadBuilderAnswersGround.mockResolvedValue(ground([tie()]))
    draw()
    const row = (await screen.findByRole('button', { name: 'Ridgeway Builders of Texas LLC' })).closest('tr') as HTMLElement
    expect(within(row).getByText('Ours')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Ours 1' })).toBeTruthy()
  })

  it('reads every city in one call, says a name’s cities, and leaves out what is one city’s', async () => {
    research.loadBuildersOf.mockResolvedValue([halden, sable, bexley])
    research.loadRecordsStart.mockImplementation(async (c: string) => (c === 'Austin' ? '2025-01-01' : c === 'Seguin' ? '2026-08-26' : null))
    siteIo.loadAllNameAnswers.mockResolvedValue([])
    everyCity()
    const row = (await screen.findByRole('button', { name: 'Halden Commercial' })).closest('tr') as HTMLElement
    expect(research.loadBuildersOf).toHaveBeenCalledWith(['San Antonio', 'Austin', 'Seguin'])
    expect(research.loadBuildersOf).toHaveBeenCalledTimes(1)
    expect(row.textContent).toContain('Austin, San Antonio')
    // No one day is where every city's records start: the column says Permits, and the line under the list names the short city.
    expect(screen.getByRole('columnheader', { name: 'Permits' })).toBeTruthy()
    await waitFor(() => expect(document.body.textContent).toContain('The records here start in Seguin on Aug 26. A count covers a year at most, and less where the records start later.'))
    expect(screen.queryByRole('button', { name: /Looks like a customer/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Read back to/ })).toBeNull()
    // The sheet reads the name's permits in every city it is in.
    await openSheet('Halden Commercial')
    expect(research.loadPermitsOfBuilder).toHaveBeenCalledWith(['Austin', 'San Antonio'], 'haldencommercial', '2026-11-11')
  })

  it('draws the two shares and the chip on a phone card, with a picker to sort', async () => {
    research.loadBuilders.mockResolvedValue([sable, halden])
    draw(true)
    const first = await screen.findByRole('button', { name: /Halden Commercial/ })
    expect(within(first).getByLabelText('Share of dollars: 66.7%')).toBeTruthy()
    expect(within(first).getByText('Ours')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'name' } })
    const cards = screen.getAllByRole('button', { name: /Halden Commercial|Sable Creek Construction/ })
    expect(cards[0]?.textContent).toContain('Halden Commercial')
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'open' } })
    expect(screen.getAllByRole('button', { name: /Halden Commercial|Sable Creek Construction/ })[0]?.textContent).toContain('Halden Commercial')
  })

  it('says the database change is not in yet when the read of every city is not on the database', async () => {
    research.loadBuildersOf.mockResolvedValue(null)
    draw()
    expect(await screen.findByText(/Builders opens once tonight’s database change is in/)).toBeTruthy()
  })
})

describe('Builders, the chips', () => {
  it('draws the lit chip bold at the chip size from the first draw, and moves the weight with a press (v2.7907)', async () => {
    draw()
    const all = await screen.findByRole('button', { name: /^All \d/ })
    const never = screen.getByRole('button', { name: /^3 or more permits and never bid/ })
    expect(all.getAttribute('aria-pressed')).toBe('true')
    // The whole-font shorthand came last in the style and reset both. jsdom drops the shorthand, so the family is the tell.
    expect(all.style.fontFamily).toBe('inherit')
    expect(all.style.fontWeight).toBe('600')
    expect(all.style.fontSize).toBe('0.78rem')
    expect(never.style.fontWeight).toBe('400')
    const warned = vi.spyOn(console, 'error').mockImplementation(() => {})
    fireEvent.click(never)
    expect(never.style.fontWeight).toBe('600')
    expect(all.style.fontWeight).toBe('400')
    expect(warned).not.toHaveBeenCalled()
    warned.mockRestore()
  })
})

describe('the builder’s sheet, the answer on a name', () => {
  it('shows which customer the name is tied to with whose word, and takes it back on the row it was written on', async () => {
    answersIo.loadBuilderAnswersGround.mockResolvedValue(ground([tie()]))
    draw()
    const sheet = await openSheet('Ridgeway Builders of Texas LLC')
    const section = within(sheet).getByTestId('builder-name-ties')
    expect(within(section).getByText('Our customer under this name')).toBeTruthy()
    expect(within(section).getByText('Ridgeway Builders')).toBeTruthy()
    expect(within(section).getByText('Same company · Sam’s word, Nov 9')).toBeTruthy()
    // Tied already: nothing is asked.
    expect(within(section).queryByText('Same company?')).toBeNull()
    fireEvent.click(within(section).getByRole('button', { name: 'Take back the answer on Ridgeway Builders' }))
    await waitFor(() => expect(siteIo.recordNameAnswer).toHaveBeenCalledWith({ builderKey: TEXAS, customerId: 'c2', answer: 'taken_back', scope: null, permitId: null, name: 'Ridgeway Builders of Texas LLC' }))
    // The list reads the answers again, once.
    await waitFor(() => expect(answersIo.loadBuilderAnswersGround).toHaveBeenCalledTimes(2))
  })

  it('asks Same company? of a customer whose name begins this one, and writes the same row as the bid’s window', async () => {
    draw()
    const sheet = await openSheet('Ridgeway Builders of Texas LLC')
    const section = within(sheet).getByTestId('builder-name-ties')
    expect(within(section).getByText('No customer is tied to this name. Our bids count the exact same name only.')).toBeTruthy()
    expect(within(section).getByText('Your customer is Ridgeway Builders.')).toBeTruthy()
    expect(within(section).getByText('Same company?')).toBeTruthy()
    expect(within(section).getByText('Asked because one name begins the other. Asked once.')).toBeTruthy()
    expect(siteIo.recordNameAnswer).not.toHaveBeenCalled()
    fireEvent.click(within(section).getByRole('button', { name: 'Same company' }))
    await waitFor(() => expect(siteIo.recordNameAnswer).toHaveBeenCalledWith({ builderKey: TEXAS, customerId: 'c1', answer: 'works_for', scope: 'all', permitId: null, name: 'Ridgeway Builders of Texas LLC' }))
  })

  it('keeps a No, and a Not sure, each as its own answer', async () => {
    const first = draw()
    let sheet = await openSheet('Ridgeway Builders of Texas LLC')
    fireEvent.click(within(sheet).getByRole('button', { name: 'Not them' }))
    await waitFor(() => expect(siteIo.recordNameAnswer).toHaveBeenCalledWith(expect.objectContaining({ customerId: 'c1', answer: 'someone_else', scope: null })))
    first.unmount()
    siteIo.recordNameAnswer.mockClear()
    draw()
    sheet = await openSheet('Ridgeway Builders of Texas LLC')
    fireEvent.click(within(sheet).getByRole('button', { name: 'Not sure' }))
    await waitFor(() => expect(siteIo.recordNameAnswer).toHaveBeenCalledWith(expect.objectContaining({ customerId: 'c1', answer: 'not_sure', scope: null })))
  })

  it('shows a No with whose word it is, and asks nothing more of that customer', async () => {
    answersIo.loadBuilderAnswersGround.mockResolvedValue(ground([tie({ customer_id: 'c1', answer: 'someone_else', scope: null, answered_by: 'u1' })]))
    draw()
    const sheet = await openSheet('Ridgeway Builders of Texas LLC')
    expect(within(sheet).getByText('Not them · your word, Nov 9')).toBeTruthy()
    expect(within(sheet).queryByText('Same company?')).toBeNull()
    // A No ties nobody, so the sheet still says the name is not tied.
    expect(within(sheet).getByText('No customer is tied to this name. Our bids count the exact same name only.')).toBeTruthy()
  })

  it('says a name is not tied, and ties it to a customer found by a search', async () => {
    draw()
    const sheet = await openSheet('Copperline Mechanical')
    const section = within(sheet).getByTestId('builder-name-ties')
    expect(within(section).getByText('No customer is tied to this name. Our bids count the exact same name only.')).toBeTruthy()
    expect(within(section).queryByText('Same company?')).toBeNull()
    fireEvent.click(within(section).getByRole('button', { name: 'Tie to a customer' }))
    const search = within(section).getByLabelText('Search our customers')
    fireEvent.change(search, { target: { value: 'zzz' } })
    expect(within(section).getByText('No customer begins with those words.')).toBeTruthy()
    fireEvent.change(search, { target: { value: 'hart' } })
    fireEvent.click(within(section).getByRole('button', { name: 'Same company: Hartwell Interiors' }))
    await waitFor(() => expect(siteIo.recordNameAnswer).toHaveBeenCalledWith({ builderKey: 'copperlinemechanical', customerId: 'c3', answer: 'works_for', scope: 'all', permitId: null, name: 'Copperline Mechanical' }))
  })

  it('never offers to tie a name that files for others', async () => {
    research.loadBuilders.mockResolvedValue([builder({ kind: 'files_for_others' })])
    draw()
    const sheet = await openSheet('Ridgeway Builders of Texas LLC')
    expect(within(sheet).getByText('No customer is tied to this name. A name that files for others is never tied to one customer.')).toBeTruthy()
    expect(within(sheet).queryByRole('button', { name: 'Tie to a customer' })).toBeNull()
    expect(within(sheet).queryByText('Same company?')).toBeNull()
  })

  it('names the reason when an answer cannot be saved', async () => {
    siteIo.recordNameAnswer.mockRejectedValue(new Error('Sign in again to answer.'))
    draw()
    const sheet = await openSheet('Ridgeway Builders of Texas LLC')
    fireEvent.click(within(sheet).getByRole('button', { name: 'Same company' }))
    expect(await within(sheet).findByText('Sign in again to answer.')).toBeTruthy()
  })
})

describe('Looks like a customer, beside the answers', () => {
  it('drops a pair someone has since answered on a builder’s sheet from the count', async () => {
    siteIo.loadAllNameAnswers.mockResolvedValue({ rows: [], me: 'u1' })
    const open = draw()
    expect(await screen.findByRole('button', { name: 'Looks like a customer 1' })).toBeTruthy()
    open.unmount()
    answersIo.loadBuilderAnswersGround.mockResolvedValue(ground([tie()]))
    draw()
    expect(await screen.findByRole('button', { name: 'Looks like a customer 0' })).toBeTruthy()
  })
})

describe('A builder’s sheet, Ask for (punch list #405, v2.8732)', () => {
  const fact = (over: Partial<LookupRow>): LookupRow => ({ id: 'f-phone', builder_key: TEXAS, fact: 'phone', value: '(210) 555-0142', detail: '', source_url: 'https://ridgewaybuilders.example/contact', looked_up_on: '2026-11-08', looked_up_by: 'dev', looked_up_how: 'agent', city: 'San Antonio', created_at: '2026-11-08T18:00:00Z', ...over })
  const FACTS = [
    fact({ id: 'f-kind', fact: 'kind', value: 'builder', source_url: 'https://ridgewaybuilders.example/about' }),
    fact({}),
    fact({ id: 'f-person', fact: 'person', value: 'Dana Whitlock', detail: 'Director of Preconstruction', source_url: 'https://ridgewaybuilders.example/team' }),
  ]
  const states = (sheet: HTMLElement) => [...sheet.querySelectorAll('[data-lookup-fact]')].map((el) => [el.getAttribute('data-lookup-fact'), el.getAttribute('data-lookup-state')])

  it('says nobody looked a name up, with the Google press, once the read lands', async () => {
    draw()
    const sheet = await openSheet('Ridgeway Builders of Texas LLC')
    expect(await within(sheet).findByText('Nobody looked this name up yet.')).toBeTruthy()
    expect(marketIo.loadBuilderLookupOf).toHaveBeenCalledWith(TEXAS)
    expect(sheet.querySelector('[data-builder-ask-for] [data-ask-for="none"]')).toBeTruthy()
    expect(within(sheet).getByText('Google the builder')).toBeTruthy()
  })

  it('shows the Google press alone while the read is out, and never says nobody looked before it knows', async () => {
    marketIo.loadBuilderLookupOf.mockReturnValue(new Promise(() => {}))
    draw()
    const sheet = await openSheet('Ridgeway Builders of Texas LLC')
    expect(within(sheet).getByText('Google the builder')).toBeTruthy()
    expect(sheet.querySelector('[data-ask-for]')).toBeNull()
    expect(within(sheet).queryByText('Nobody looked this name up yet.')).toBeNull()
  })

  it('draws what was looked up about the one name, each fact grey with its page, as the call list does', async () => {
    marketIo.loadBuilderLookupOf.mockResolvedValue({ rows: FACTS, checks: [] })
    draw()
    const sheet = await openSheet('Ridgeway Builders of Texas LLC')
    expect(await within(sheet).findByText('Looked up, not checked')).toBeTruthy()
    expect(states(sheet)).toEqual([
      ['kind', 'unchecked'],
      ['phone', 'unchecked'],
      ['person', 'unchecked'],
    ])
    // No looked-up fact reads as worked out before a person checks it.
    expect(sheet.querySelector('[data-ask-for] [data-value="worked-out"]')).toBeNull()
    expect(within(sheet).getByRole('link', { name: '(210) 555-0142' }).getAttribute('href')).toBe('tel:+12105550142')
    expect(within(sheet).getByRole('link', { name: 'ridgewaybuilders.example/team' }).getAttribute('href')).toBe('https://ridgewaybuilders.example/team')
    expect(within(sheet).getByText(/Director of Preconstruction/)).toBeTruthy()
    expect(within(sheet).queryByText('Nobody looked this name up yet.')).toBeNull()
  })

  it('keeps a press of Checked, says so, and reads the name’s facts again', async () => {
    const pressed: LookupCheckRow = { id: 'c1', lookup_id: 'f-phone', verdict: 'checked', said_by: 'u1', said_at: '2026-11-11T15:00:00Z' }
    // The profile behind the sheet reads the name's facts too, so two reads come before the press and two after.
    marketIo.loadBuilderLookupOf.mockResolvedValueOnce({ rows: FACTS, checks: [] }).mockResolvedValueOnce({ rows: FACTS, checks: [] }).mockResolvedValue({ rows: FACTS, checks: [pressed] })
    draw()
    const sheet = await openSheet('Ridgeway Builders of Texas LLC')
    fireEvent.click(await within(sheet).findByRole('button', { name: /^Checked.*office phone/i }))
    await waitFor(() => expect(marketIo.recordLookupCheck).toHaveBeenCalledWith({ lookupId: 'f-phone', verdict: 'checked' }))
    expect(await screen.findByText('Checked the office phone of Ridgeway Builders of Texas LLC.')).toBeTruthy()
    await waitFor(() => expect(marketIo.loadBuilderLookupOf).toHaveBeenCalledTimes(4))
    await waitFor(() => expect((sheet.querySelector('[data-lookup-fact="phone"]') as HTMLElement).getAttribute('data-lookup-state')).toBe('checked'))
    expect((sheet.querySelector('[data-lookup-fact="phone"]') as HTMLElement).textContent).toContain('Checked by you, ')
  })

  it('names who checked a fact by the people the sheet knows', async () => {
    marketIo.loadBuilderLookupOf.mockResolvedValue({ rows: FACTS, checks: [{ id: 'c1', lookup_id: 'f-person', verdict: 'checked', said_by: 'u2', said_at: '2026-11-10T15:00:00Z' }] })
    draw()
    const sheet = await openSheet('Ridgeway Builders of Texas LLC')
    await waitFor(() => expect(sheet.querySelector('[data-lookup-fact="person"]')?.getAttribute('data-lookup-state')).toBe('checked'))
    expect((sheet.querySelector('[data-lookup-fact="person"]') as HTMLElement).textContent).toContain('Checked by Sam, ')
  })

  it('names the reason when a press cannot be kept, and reads nothing again', async () => {
    marketIo.loadBuilderLookupOf.mockResolvedValue({ rows: FACTS, checks: [] })
    marketIo.recordLookupCheck.mockRejectedValue(new Error('Could not keep the check: the network is down'))
    draw()
    const sheet = await openSheet('Ridgeway Builders of Texas LLC')
    fireEvent.click(await within(sheet).findByRole('button', { name: /^Wrong.*office phone/i }))
    expect(await screen.findByText(/the network is down/)).toBeTruthy()
    // The two reads are the profile's and the sheet's own, as each opened.
    expect(marketIo.loadBuilderLookupOf).toHaveBeenCalledTimes(2)
    expect((sheet.querySelector('[data-lookup-fact="phone"]') as HTMLElement).getAttribute('data-lookup-state')).toBe('unchecked')
  })

  it('says the lookups could not be read, and does not claim nobody looked', async () => {
    marketIo.loadBuilderLookupOf.mockRejectedValue(new Error('Could not read what was looked up about this builder'))
    draw()
    const sheet = await openSheet('Ridgeway Builders of Texas LLC')
    expect(await within(sheet).findByText('What was looked up could not be read.')).toBeTruthy()
    expect(within(sheet).queryByText('Nobody looked this name up yet.')).toBeNull()
    expect(within(sheet).getByText('Google the builder')).toBeTruthy()
  })

  it('reads as not looked up before the tables are on the database', async () => {
    marketIo.loadBuilderLookupOf.mockResolvedValue(null)
    draw()
    const sheet = await openSheet('Ridgeway Builders of Texas LLC')
    expect(await within(sheet).findByText('Nobody looked this name up yet.')).toBeTruthy()
  })
})

describe('A company’s profile (punch list #465, step 2)', () => {
  const SABLE = 'sablecreek'
  const sable = builder({ key: SABLE, sample_contact: 'Dana Whitlock, Sable Creek Construction', kind: 'gc', permits: 5, open: 3, declared: 700_000, declared_permits: 4, cities: ['Austin', 'San Antonio'] })
  const halden = builder({ key: 'haldencommercial', sample_contact: 'Halden Commercial', permits: 6, open: 3, declared: 300_000, declared_permits: 5, bids: 4, won: 1, last_bid_on: '2026-08-26', cities: ['Austin'] })
  let n = 0
  const job = (over: Partial<ResearchPermitRow> = {}): ResearchPermitRow =>
    ({ id: `p${++n}`, city: 'Austin', stage: 'applied', project_name: null, work_type: 'New commercial', area_sf: null, address: '900 Tanner Row', filed_on: '2026-11-05', declared_value: 2_400_000, contact: 'Dana Whitlock, Sable Creek Construction', plumber: null, plumber_permit_on: null, verdict: null, verdict_reason_code: null, builder_key: SABLE, ...over }) as ResearchPermitRow
  const JOBS = [
    job({ id: 'skim' }),
    job({ id: 'kept', city: 'San Antonio', address: '300 Pell Avenue', filed_on: '2026-10-21', stage: 'issued', declared_value: 1_100_000, verdict: 'look' }),
    job({ id: 'far', address: null, filed_on: '2026-11-02', declared_value: null, contact: 'Sable Creek Const. LLC', verdict: 'not_for_us', verdict_reason_code: 'too_far' }),
    job({ id: 'oak1', plumber: 'Lone Oak Plumbing', plumber_permit_on: '2026-10-01' }),
    job({ id: 'oak2', plumber: 'Lone Oak Plumbing', plumber_permit_on: '2026-10-02' }),
  ]
  const everyCity = (route?: string, isMobile = false) => renderWithProviders(<PermitBuilders city="San Antonio" cities={['San Antonio', 'Austin', 'Seguin']} authUserId="u1" todayYmd="2026-11-11" isMobile={isMobile} onChanged={() => {}} />, { route })

  beforeEach(() => {
    research.loadBuildersOf.mockResolvedValue([sable, halden])
    research.loadBuilderStanding.mockResolvedValue(JOBS)
  })

  it('opens from a name on the list: the chips, the four numbers, the open jobs with where each stands, and the rest', async () => {
    everyCity()
    await openProfile('Sable Creek Construction')
    const page = document.querySelector('[data-builder-profile]') as HTMLElement
    expect(page.getAttribute('data-builder-profile')).toBe(SABLE)
    // The list is gone while the page is open, and the read is of the cities the name files in.
    expect(screen.queryByRole('group', { name: 'Which builders' })).toBeNull()
    expect(research.loadBuilderStanding).toHaveBeenCalledWith(['Austin', 'San Antonio'], SABLE, '2026-11-11')
    await waitFor(() => expect(page.querySelector('[data-profile-tile="open"]')).not.toBeNull())
    expect(within(page).getByText('Not ours yet')).toBeTruthy()
    expect(within(page).getByText('General contractor')).toBeTruthy()
    expect(within(page).getByText('also files as Sable Creek Const. LLC')).toBeTruthy()
    // Every spelling the page folded, with its count, the page's own name marked (step 6).
    const filed = within(page).getByRole('region', { name: 'Filed under' })
    expect(filed.textContent).toBe('Filed under2 spellings on their permits are folded into this page.Each count is of the permits this page reads, 5 in all.Sable Creek Construction · this page’s nameon 4 permitsSable Creek Const. LLCon 1 permitA spelling that is missing here has a page of its own. Search Builders for it.')
    const tile = (key: string) => (page.querySelector(`[data-profile-tile="${key}"]`) as HTMLElement).textContent
    expect(tile('open')).toBe('3jobs open now')
    expect(tile('share')).toBe('70.0%of the dollars declared · 1st45.5% of the permits · 2nd')
    expect(tile('plumbers')).toBe('1plumber on 2 jobs that name one')
    expect(tile('bids')).toBe('0bids from us in two years')
    // The open jobs, the newest first, each with its chip. A job with a plumbing permit is not one.
    const now = within(page).getByRole('region', { name: 'Working on now' })
    expect([...now.querySelectorAll('[data-profile-job]')].map((j) => j.getAttribute('data-profile-job'))).toEqual(['skim', 'far', 'kept'])
    expect(now.textContent).toContain('3 open jobs in 2 cities. 2 more have a plumbing permit.')
    expect((now.querySelector('[data-profile-job="skim"]') as HTMLElement).textContent).toBe('New commercial · $2.4M900 Tanner Row · Austin · applied 6 days agoSkim')
    expect((now.querySelector('[data-profile-job="kept"]') as HTMLElement).textContent).toContain('Investigating')
    expect((now.querySelector('[data-profile-job="far"]') as HTMLElement).textContent).toBe('New commercialNo address on the permit · Austin · applied 9 days agoPassed: too far')
    expect(within(page).getByRole('region', { name: 'Who to ask for' }).textContent).toContain('Dana Whitlock, on 4 of the 5.')
    expect(within(page).getByRole('region', { name: 'Who they use' }).textContent).toBe('Who they useLone Oak Plumbing on 2 of the 2 jobs that name a plumber.')
    expect(within(page).getByRole('region', { name: 'Us and them' }).textContent).toBe('Us and themNo bid in two years.Never called.No mark.')
    expect(page.textContent).toContain('Their commercial building permits of the last twelve months in Austin, San Antonio.')
    // Back leaves the page for the list.
    fireEvent.click(within(page).getByRole('button', { name: 'Back to Builders' }))
    expect(await screen.findByRole('group', { name: 'Which builders' })).toBeTruthy()
    expect(document.querySelector('[data-builder-profile]')).toBeNull()
  })

  it('opens straight from its address, with our bids, the mark and the tie in words', async () => {
    research.loadBuildersOf.mockResolvedValue([sable, builder({ ...halden, mark: 'good', mark_reason: 'Pays on time.', mark_by_name: 'Sam' })])
    research.loadBuilderStanding.mockResolvedValue([])
    everyCity('/prospects?tab=permits&view=builders&builder=haldencommercial', true)
    expect(await screen.findByRole('heading', { level: 2, name: 'Halden Commercial' })).toBeTruthy()
    const page = document.querySelector('[data-builder-profile]') as HTMLElement
    await waitFor(() => expect(page.querySelector('[data-profile-tile="open"]')).not.toBeNull())
    expect(within(page).getByText('Ours')).toBeTruthy()
    expect(within(page).getByRole('region', { name: 'Us and them' }).textContent).toBe('Us and them4 priced, 1 won in two years, the last on Aug 26.Never called.Marked Good by Sam: Pays on time.')
    // Builders counts 6 permits and 3 open for the name, and the page's own read holds none of them: the page says the
    // list's counts, never *No permit* or *No plumbing permit* beside a row that counts them (finding 895).
    expect(within(page).getByRole('region', { name: 'Working on now' }).textContent).toBe('Working on nowNo job is listed here. Builders counts 3 permits with no plumbing permit and 3 with one.')
    expect(within(page).getByRole('region', { name: 'Who they use' }).textContent).toBe('Who they useA plumbing permit is on 3 of their jobs, and none names the plumber.')
    expect((page.querySelector('[data-profile-tile="open"]') as HTMLElement).textContent).toBe('0jobs open now3 more on Builders, not listed here')
  })

  it('says so when no permit of the year names the key, and offers the list', async () => {
    everyCity('/prospects?tab=permits&view=builders&builder=nobodyweknow')
    expect(await screen.findByText('No permit under this name in the last twelve months.')).toBeTruthy()
    expect(research.loadBuilderStanding).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Back to Builders' }))
    expect(await screen.findByRole('group', { name: 'Which builders' })).toBeTruthy()
  })

  it('names the reason when the jobs cannot be read, and reads again on Retry', async () => {
    research.loadBuilderStanding.mockRejectedValueOnce(new Error('Could not read this builder’s jobs: the network is down')).mockResolvedValue(JOBS)
    everyCity()
    await openProfile('Sable Creek Construction')
    expect(await screen.findByText(/the network is down/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(document.querySelector('[data-profile-tile="open"]')).not.toBeNull())
    expect(research.loadBuilderStanding).toHaveBeenCalledTimes(2)
  })

  it('opens the builder’s sheet for the mark, and reads the jobs again once it is kept', async () => {
    everyCity()
    const sheet = await openSheet('Sable Creek Construction')
    // The sheet is over the company's own page here, so it offers no press to it.
    expect(within(sheet).queryByRole('link', { name: 'Everything they are working on' })).toBeNull()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Good' }))
    fireEvent.change(within(sheet).getByLabelText('Why, in a line'), { target: { value: 'Pays on time.' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Mark as Good' }))
    await waitFor(() => expect(research.markBuilder).toHaveBeenCalledWith(SABLE, 'good', 'Pays on time.', 'u1'))
    await waitFor(() => expect(research.loadBuilderStanding).toHaveBeenCalledTimes(2))
    // The page is still the one open behind the sheet.
    expect(document.querySelector('[data-builder-profile]')?.getAttribute('data-builder-profile')).toBe(SABLE)
  })
})

describe('Two names a person said are one company (punch list #465, step 6)', () => {
  const SABLE = 'sablecreek'
  const SCC = 'sccbuilders'
  const sable = builder({ key: SABLE, sample_contact: 'Dana Whitlock, Sable Creek Construction', permits: 5, open: 3, declared: 700_000, declared_permits: 4, cities: ['Austin', 'San Antonio'] })
  const scc = builder({ key: SCC, sample_contact: 'SCC Builders', permits: 2, open: 1, declared: 100_000, declared_permits: 1, cities: ['Seguin'] })
  const halden = builder({ key: 'haldencommercial', sample_contact: 'Halden Commercial', permits: 6, open: 3, declared: 200_000, declared_permits: 5, cities: ['Austin'] })
  const SAME = [{ id: 'n1', builder_key: SABLE, other_key: SCC, answer: 'same', name: 'Sable Creek Construction', other_name: 'SCC Builders', answered_by: 'u2', answered_at: '2026-11-10T18:00:00Z' }]
  const everyCity = (route?: string) => renderWithProviders(<PermitBuilders city="San Antonio" cities={['San Antonio', 'Austin', 'Seguin']} authUserId="u1" todayYmd="2026-11-11" isMobile={false} onChanged={() => {}} />, { route })

  beforeEach(() => {
    research.loadBuildersOf.mockResolvedValue([sable, halden, scc])
  })

  it('lists each name on its own before the table is read, and offers no press on a page', async () => {
    everyCity()
    expect(await screen.findByRole('button', { name: 'SCC Builders' })).toBeTruthy()
    await openProfile('Sable Creek Construction')
    expect(screen.queryByRole('button', { name: 'Fold in another name' })).toBeNull()
    expect(research.loadBuilderStanding).toHaveBeenCalledWith(['Austin', 'San Antonio'], SABLE, '2026-11-11')
  })

  it('adds the two rows up as one company on the list', async () => {
    namesIo.loadBuilderNameAnswers.mockResolvedValue(SAME)
    everyCity()
    await screen.findByRole('button', { name: 'Sable Creek Construction' })
    await waitFor(() => expect(screen.queryByRole('button', { name: 'SCC Builders' })).toBeNull())
    expect(namesIo.loadBuilderNameAnswers).toHaveBeenCalledTimes(1)
  })

  it('opens the company’s page from either name, reads the jobs of both and lists the folded name with Take back', async () => {
    namesIo.loadBuilderNameAnswers.mockResolvedValue(SAME)
    everyCity(`/prospects?tab=permits&view=builders&builder=${SCC}`)
    const page = (await screen.findByRole('heading', { level: 2, name: 'Sable Creek Construction' })).closest('[data-builder-profile]') as HTMLElement
    expect(page.getAttribute('data-builder-profile')).toBe(SABLE)
    await waitFor(() => expect(research.loadBuilderStanding).toHaveBeenCalledWith(['Austin', 'San Antonio', 'Seguin'], [SABLE, SCC], '2026-11-11'))
    const filed = within(page).getByRole('region', { name: 'Filed under' })
    expect((filed.querySelector(`[data-profile-folded-name="${SCC}"]`) as HTMLElement).textContent).toBe('SCC Builders · 2 permits, 1 open · Folded in by Sam, Nov 10.Take back')
    expect(within(filed).getByRole('button', { name: 'Fold in another name' })).toBeTruthy()
  })

  it('reads the names again after a take-back, and the two stand apart', async () => {
    namesIo.loadBuilderNameAnswers.mockResolvedValue(SAME)
    everyCity(`/prospects?tab=permits&view=builders&builder=${SABLE}`)
    fireEvent.click(await screen.findByRole('button', { name: 'Take back SCC Builders' }))
    namesIo.loadBuilderNameAnswers.mockResolvedValue([...SAME, { ...SAME[0], id: 'n2', answer: 'taken_back', answered_at: '2026-11-11T18:00:00Z' }])
    fireEvent.click(await within(await screen.findByRole('alertdialog')).findByRole('button', { name: 'Take SCC Builders back' }))
    await waitFor(() => expect(namesIo.recordBuilderNameAnswers).toHaveBeenCalledWith([{ builderKey: SABLE, otherKey: SCC, answer: 'taken_back', name: 'Sable Creek Construction', otherName: 'SCC Builders' }]))
    await waitFor(() => expect(namesIo.loadBuilderNameAnswers).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(document.querySelector(`[data-profile-folded-name="${SCC}"]`)).toBeNull())
    await waitFor(() => expect(research.loadBuilderStanding).toHaveBeenLastCalledWith(['Austin', 'San Antonio'], SABLE, '2026-11-11'))
  })
})
