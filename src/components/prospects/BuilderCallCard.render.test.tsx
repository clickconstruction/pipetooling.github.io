// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { BuilderShare } from '../../lib/research/builderShare'
import type { BuilderRow } from '../../lib/research/permitBuilders'
import type { ResearchPermitRow } from '../../lib/research/permitResearch'

/**
 * One call, every job (punch list #465, step 3): the press on a company's profile, the four answers a
 * job, the save's own words and what the save hands to the writers. The writers are fakes here: the
 * order of a save and what a failure does are held by `builderCall.test.ts`. Every name is made up.
 */
const research = vi.hoisted(() => ({ loadBuilderStanding: vi.fn() }))
const marketIo = vi.hoisted(() => ({ loadBuilderLookupOf: vi.fn(), recordLookupCheck: vi.fn() }))
const callIo = vi.hoisted(() => ({ builderCallWriters: vi.fn() }))
const lastCallIo = vi.hoisted(() => ({ loadBuilderCalls: vi.fn() }))
vi.mock('../../lib/research/permitResearchIo', () => research)
vi.mock('../../lib/research/permitMarketIo', () => marketIo)
vi.mock('../../lib/research/builderCallIo', () => callIo)
vi.mock('../../lib/research/builderLastCallIo', () => lastCallIo)

import { PermitBuilderProfile } from './PermitBuilderProfile'

const SABLE = 'sablecreek'
const row: BuilderRow = { key: SABLE, name: null, sample_contact: 'Dana Whitlock, Sable Creek Construction', kind: 'owner', mark: null, mark_reason: null, mark_by_name: null, mark_at: null, permits: 4, open: 3, last_permit_on: '2026-11-05', plumber: null, plumber_jobs: 0, bids: 0, won: 0, last_bid_on: null, declared: 700_000, declared_permits: 3, cities: ['Austin'] }
const share: BuilderShare = { dollars: 700_000, dollarsShare: 0.7, permitsShare: 0.4, dollarsRank: 1, permitsRank: 2, ours: false }
const job = (id: string, over: Partial<ResearchPermitRow> = {}): ResearchPermitRow =>
  ({ id, city: 'Austin', stage: 'applied', project_name: null, work_type: 'New commercial', area_sf: null, address: '900 Tanner Row', filed_on: '2026-11-05', declared_value: 2_400_000, contact: 'Dana Whitlock, Sable Creek Construction', plumber: null, plumber_permit_on: null, verdict: null, verdict_reason_code: null, builder_key: SABLE, ...over }) as ResearchPermitRow
const JOBS = [
  job('skim'),
  job('kept', { address: '300 Pell Avenue', filed_on: '2026-10-21', verdict: 'look' }),
  job('ours', { address: '12 Harbor Court', filed_on: '2026-10-02', verdict: 'approach' }),
  job('oak', { plumber: 'Lone Oak Plumbing', plumber_permit_on: '2026-10-01' }),
]

const fakes = () => ({
  lead: vi.fn().mockResolvedValue({ prospectId: 'lead-1', made: true }),
  logCall: vi.fn().mockResolvedValue(undefined),
  pursue: vi.fn().mockResolvedValue(undefined),
  close: vi.fn().mockResolvedValue(undefined),
  look: vi.fn().mockResolvedValue(undefined),
  market: vi.fn().mockResolvedValue(undefined),
})
let writers = fakes()
const onCalled = vi.fn()

function draw(isMobile = false) {
  return renderWithProviders(<PermitBuilderProfile row={row} share={share} city="Austin" authUserId="u1" todayYmd="2026-11-11" isMobile={isMobile} ground={null} readAgain={0} onBack={() => {}} onOpenSheet={() => {}} onCalled={onCalled} />)
}

/** The call's screen, opened by the press on the profile. */
async function openCall() {
  fireEvent.click(await screen.findByRole('button', { name: 'Call about all 3 jobs' }))
  return screen.getByRole('region', { name: 'One call, every job' })
}
const answers = (card: HTMLElement, jobId: string) => within(card.querySelector(`[data-call-job="${jobId}"]`) as HTMLElement)
const say = (card: HTMLElement) => (card.querySelector('[data-call-say]') as HTMLElement).textContent

beforeEach(() => {
  research.loadBuilderStanding.mockReset().mockResolvedValue(JOBS)
  marketIo.loadBuilderLookupOf.mockReset().mockResolvedValue({ rows: [], checks: [] })
  marketIo.recordLookupCheck.mockReset().mockResolvedValue(undefined)
  writers = fakes()
  callIo.builderCallWriters.mockReset().mockImplementation(() => writers)
  lastCallIo.loadBuilderCalls.mockReset().mockResolvedValue({ leads: 0, calls: 0, last: null })
  onCalled.mockReset()
})
afterEach(() => cleanup())

describe('One call, every job (punch list #465, step 3)', () => {
  it('the press counts the open jobs and opens the call’s screen: every open job a row, four answers a row, the save dead', async () => {
    draw()
    const card = await openCall()
    expect(within(card).getByRole('heading', { level: 3, name: 'On the phone with Sable Creek Construction' })).toBeTruthy()
    // The open jobs, the newest first, as Working on now lists them. A job with a plumbing permit is not one.
    expect([...card.querySelectorAll('[data-call-job]')].map((j) => j.getAttribute('data-call-job'))).toEqual(['skim', 'kept', 'ours'])
    expect(within(card.querySelector('[data-call-job="skim"]') as HTMLElement).getAllByRole('button').map((b) => b.textContent)).toEqual(['Open to us', 'Has a plumber', 'Not out to bid yet', 'Did not come up'])
    expect(card.querySelector('[data-call-job="ours"]')?.textContent).toContain('Pursuing')
    const save = within(card).getByRole('button', { name: 'Save the call' })
    expect(save.getAttribute('aria-disabled')).toBe('true')
    expect(say(card)).toBe('Nothing answered yet.')
    // The press is gone while the screen is open, and comes back when it is closed.
    expect(screen.queryByRole('button', { name: 'Call about all 3 jobs' })).toBeNull()
    fireEvent.click(save)
    expect(callIo.builderCallWriters).not.toHaveBeenCalled()
    fireEvent.click(within(card).getByRole('button', { name: 'Close the call' }))
    expect(screen.queryByRole('region', { name: 'One call, every job' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Call about all 3 jobs' })).toBeTruthy()
  })

  it('a press lights an answer, a second press takes it off, and the save and its line count what would happen', async () => {
    draw()
    const card = await openCall()
    const open = answers(card, 'skim').getByRole('button', { name: 'Open to us' })
    fireEvent.click(open)
    expect(open.getAttribute('aria-pressed')).toBe('true')
    expect(within(card).getByRole('button', { name: 'Save the call and 1 answer' }).getAttribute('aria-disabled')).toBe('false')
    expect(say(card)).toBe('1 job is open to us and would go to Pursuing. 2 left with no answer stay where they are.')
    fireEvent.click(answers(card, 'kept').getByRole('button', { name: 'Not out to bid yet' }))
    fireEvent.click(answers(card, 'ours').getByRole('button', { name: 'Open to us' }))
    expect(within(card).getByRole('button', { name: 'Save the call and 3 answers' })).toBeTruthy()
    // A job we already pursue is not pursued twice: its answer rides in the call's line.
    expect(say(card)).toBe('1 job is open to us and would go to Pursuing. 1 is not out to bid yet and would go to Investigating. 1 answer moves nothing and is kept in the call’s line.')
    fireEvent.click(open)
    expect(open.getAttribute('aria-pressed')).toBe('false')
    expect(within(card).getByRole('button', { name: 'Save the call and 2 answers' })).toBeTruthy()
  })

  it('one save: the lead and the call once, an answer a job, the saved line, and the page reads again', async () => {
    draw()
    const card = await openCall()
    fireEvent.click(answers(card, 'skim').getByRole('button', { name: 'Open to us' }))
    fireEvent.click(answers(card, 'kept').getByRole('button', { name: 'Has a plumber' }))
    expect(research.loadBuilderStanding).toHaveBeenCalledTimes(1)
    fireEvent.click(within(card).getByRole('button', { name: 'Save the call and 2 answers' }))
    await waitFor(() => expect(say(card)).toBe('Saved. One call on Sable Creek Construction, and 2 answers on its jobs. A lead was made for them on the Jobs to GC deck.'))
    // The writers are made for this company, as the kind on its sheet says who it is, with the call's own line.
    expect(callIo.builderCallWriters).toHaveBeenCalledTimes(1)
    expect(callIo.builderCallWriters.mock.calls[0]?.[0]).toMatchObject({ name: 'Sable Creek Construction', role: 'owner', userId: 'u1', todayYmd: '2026-11-11', note: 'Called about 3 jobs. Open to us: 900 Tanner Row. Has a plumber: 300 Pell Avenue. No answer on 1 more.' })
    expect(writers.lead).toHaveBeenCalledTimes(1)
    expect(writers.logCall).toHaveBeenCalledTimes(1)
    expect(writers.logCall).toHaveBeenCalledWith('lead-1')
    expect(writers.pursue).toHaveBeenCalledWith('skim', 'lead-1')
    expect(writers.close).toHaveBeenCalledWith('kept')
    expect(writers.look).not.toHaveBeenCalled()
    // The answers are off, the save is dead again, and the page read its jobs again.
    expect(within(card).getByRole('button', { name: 'Save the call' }).getAttribute('aria-disabled')).toBe('true')
    expect(card.querySelectorAll('[aria-pressed="true"]').length).toBe(0)
    expect(onCalled).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(research.loadBuilderStanding).toHaveBeenCalledTimes(2))
  })

  it('the role box says where the call is logged, and a change of role changes the deck', async () => {
    draw()
    const card = await openCall()
    const box = within(card).getByLabelText('They are') as HTMLSelectElement
    expect(box.value).toBe('owner')
    expect(card.textContent).toContain('The call is logged on their lead on the Jobs to GC deck.')
    fireEvent.change(box, { target: { value: 'gc' } })
    expect(card.textContent).toContain('The call is logged on their lead on the Customers deck.')
    fireEvent.click(answers(card, 'skim').getByRole('button', { name: 'Did not come up' }))
    fireEvent.click(within(card).getByRole('button', { name: 'Save the call and 1 answer' }))
    await waitFor(() => expect(callIo.builderCallWriters).toHaveBeenCalledTimes(1))
    expect(callIo.builderCallWriters.mock.calls[0]?.[0]).toMatchObject({ role: 'gc' })
    await waitFor(() => expect(say(card)).toBe('Saved. One call on Sable Creek Construction, and 1 answer on its jobs. A lead was made for them on the Customers deck.'))
    expect(writers.pursue).not.toHaveBeenCalled()
  })

  it('an answer that could not be kept stays lit with its reason, and the next press keeps it without a second call', async () => {
    writers.pursue.mockRejectedValueOnce(new Error('Could not put the permit on the lead: no signal'))
    draw()
    const card = await openCall()
    fireEvent.click(answers(card, 'skim').getByRole('button', { name: 'Open to us' }))
    fireEvent.click(answers(card, 'kept').getByRole('button', { name: 'Has a plumber' }))
    fireEvent.click(within(card).getByRole('button', { name: 'Save the call and 2 answers' }))
    await waitFor(() => expect(card.querySelector('[data-call-failed]')?.textContent).toBe('1 answer could not be kept: 900 Tanner Row (Could not put the permit on the lead: no signal). The call is logged, and that answer is still lit.'))
    expect(say(card)).toBe('Saved. One call on Sable Creek Construction, and 1 answer on its jobs. A lead was made for them on the Jobs to GC deck.')
    expect(answers(card, 'skim').getByRole('button', { name: 'Open to us' }).getAttribute('aria-pressed')).toBe('true')
    expect(answers(card, 'kept').getByRole('button', { name: 'Has a plumber' }).getAttribute('aria-pressed')).toBe('false')
    // The role box is gone: the call is on its lead already.
    expect(within(card).queryByLabelText('They are')).toBeNull()
    fireEvent.click(within(card).getByRole('button', { name: 'Keep 1 answer' }))
    await waitFor(() => expect(writers.pursue).toHaveBeenCalledTimes(2))
    expect(writers.lead).toHaveBeenCalledTimes(1)
    expect(writers.logCall).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(card.querySelector('[data-call-failed]')).toBeNull())
    expect(within(card).getByRole('button', { name: 'Save the call' })).toBeTruthy()
  })

  it('a call that cannot be logged says why, keeps the answers lit and touches no job', async () => {
    writers.lead.mockRejectedValue(new Error('Could not make the lead: refused'))
    draw()
    const card = await openCall()
    fireEvent.click(answers(card, 'skim').getByRole('button', { name: 'Open to us' }))
    fireEvent.click(within(card).getByRole('button', { name: 'Save the call and 1 answer' }))
    expect((await within(card).findByRole('alert')).textContent).toBe('Could not make the lead: refused')
    expect(answers(card, 'skim').getByRole('button', { name: 'Open to us' }).getAttribute('aria-pressed')).toBe('true')
    expect(writers.pursue).not.toHaveBeenCalled()
    expect(onCalled).not.toHaveBeenCalled()
  })

  it('a company with no open job has no call to make, and one job is asked about by itself', async () => {
    research.loadBuilderStanding.mockResolvedValue([JOBS[3]!])
    const first = draw()
    await waitFor(() => expect(document.querySelector('[data-profile-tile="open"]')).not.toBeNull())
    expect(screen.queryByRole('button', { name: /^Call about/ })).toBeNull()
    first.unmount()
    research.loadBuilderStanding.mockResolvedValue([JOBS[0]!])
    draw(true)
    expect(await screen.findByRole('button', { name: 'Call about their job' })).toBeTruthy()
  })
})

describe('Us and them says whether we ever called (punch list #465, step 3’s leftover)', () => {
  const lastCall = () => document.querySelector('[data-profile-last-call]')?.textContent ?? null

  it('says Never called for a company with no lead, read by the name on the page', async () => {
    draw()
    await waitFor(() => expect(lastCall()).toBe('Never called.'))
    expect(lastCallIo.loadBuilderCalls).toHaveBeenCalledWith('Sable Creek Construction', [])
  })

  it('says the last call and how many were logged', async () => {
    lastCallIo.loadBuilderCalls.mockResolvedValue({ leads: 1, calls: 2, last: { interaction_type: 'answered', created_at: '2026-11-04T16:20:00Z', created_by: 'u9' } })
    draw()
    await waitFor(() => expect(lastCall()).toBe('Last called Nov 4: they answered. 2 calls logged.'))
  })

  it('draws no line for a reader who may not read leads', async () => {
    lastCallIo.loadBuilderCalls.mockResolvedValue(null)
    draw()
    await waitFor(() => expect(document.querySelector('[data-profile-tile="open"]')).not.toBeNull())
    await waitFor(() => expect(lastCallIo.loadBuilderCalls).toHaveBeenCalled())
    expect(lastCall()).toBeNull()
    expect(screen.queryByText(/Never called/)).toBeNull()
  })

  it('says why when the calls cannot be read, and never says Never called', async () => {
    lastCallIo.loadBuilderCalls.mockRejectedValue(new Error('Could not read their leads: no signal'))
    draw()
    expect(await screen.findByText(/Their calls could not be read: Could not read their leads: no signal/)).toBeTruthy()
    expect(lastCall()).toBeNull()
  })

  it('reads the calls again after a call is saved on the page', async () => {
    draw()
    const card = await openCall()
    await waitFor(() => expect(lastCallIo.loadBuilderCalls).toHaveBeenCalledTimes(1))
    lastCallIo.loadBuilderCalls.mockResolvedValue({ leads: 1, calls: 1, last: { interaction_type: 'answered', created_at: '2026-11-11T16:20:00Z', created_by: 'u1' } })
    fireEvent.click(answers(card, 'skim').getByRole('button', { name: 'Open to us' }))
    fireEvent.click(within(card).getByRole('button', { name: 'Save the call and 1 answer' }))
    await waitFor(() => expect(lastCall()).toBe('Last called Nov 11: they answered.'))
  })
})

describe('A call with a job open to us answers Market’s call list (the owner’s answer of 2026-12-07)', () => {
  const market = (card: HTMLElement) => card.querySelector('[data-call-market]')?.textContent ?? null

  it('says so before the save only while a job is lit Open to us, marks the name on the save, and says the day after', async () => {
    draw()
    const card = await openCall()
    fireEvent.click(answers(card, 'skim').getByRole('button', { name: 'Has a plumber' }))
    expect(market(card)).toBeNull()
    fireEvent.click(answers(card, 'kept').getByRole('button', { name: 'Open to us' }))
    expect(market(card)).toBe('A job open to us also takes them off Market’s call list, as Pursuing.')
    fireEvent.click(within(card).getByRole('button', { name: 'Save the call and 2 answers' }))
    await waitFor(() => expect(writers.market).toHaveBeenCalledWith('kept', 'lead-1'))
    expect(callIo.builderCallWriters.mock.calls[0]?.[0]).toMatchObject({ builderKey: row.key })
    await waitFor(() => expect(market(card)).toBe('Market’s call list reads them as Pursuing. It may offer them again after Feb 9, 2027, once they apply for a new job.'))
  })

  it('a call with no job open to us never touches Market’s list', async () => {
    draw()
    const card = await openCall()
    fireEvent.click(answers(card, 'skim').getByRole('button', { name: 'Not out to bid yet' }))
    fireEvent.click(within(card).getByRole('button', { name: 'Save the call and 1 answer' }))
    await waitFor(() => expect(writers.look).toHaveBeenCalledTimes(1))
    expect(writers.market).not.toHaveBeenCalled()
    expect(market(card)).toBeNull()
  })

  it('a refusal on Market’s list says why, and the call and its answer still stand', async () => {
    writers.market.mockRejectedValue(new Error('Failed to keep the answer: refused'))
    draw()
    const card = await openCall()
    fireEvent.click(answers(card, 'skim').getByRole('button', { name: 'Open to us' }))
    fireEvent.click(within(card).getByRole('button', { name: 'Save the call and 1 answer' }))
    await waitFor(() => expect(card.querySelector('[data-call-market-failed]')?.textContent).toBe('Market’s call list could not be marked: Failed to keep the answer: refused'))
    expect(say(card)).toContain('Saved. One call on Sable Creek Construction, and 1 answer on its jobs.')
    expect(card.querySelector('[data-call-failed]')).toBeNull()
    expect(onCalled).toHaveBeenCalled()
  })
})
