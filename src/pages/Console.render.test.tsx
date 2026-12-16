// @vitest-environment jsdom
/**
 * Render smoke for The Console (punch list #463, step 3): the page at `/console`. The chain is drawn whole, the
 * Prospects, Hires and Subs bands read through the Overview's own readers, lines of the Market, Sales, Build and Collect bands read
 * through their own pages' reads, and a band folds to its bar. Every count here is made up.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { installDomShims, renderWithProviders, settle } from '../test/renderSmokeMocks'
import { buildStageFlow, type StageFlow } from '../lib/bridge/stageFlow'
import type { OnceRead } from '../lib/console/onceRead'
import { CONSOLE_FOLDED_KEY } from '../lib/console/consoleView'
import { resetFunnelCounts } from '../lib/prospects/funnelCountsStore'

const { auth, bill, build, collect, desks, io, market, sales } = vi.hoisted(() => ({
  desks: { flow: { status: 'reading' } as OnceRead<StageFlow>, input: null as unknown, failure: null as unknown, retry: vi.fn(), calls: [] as Array<{ enabled: boolean; salesOpen: boolean; buildOpen: boolean; billOpen: boolean }> },
  bill: { fetchGcReviewWeekStatus: vi.fn(), loadHeld: vi.fn() },
  collect: { loadLienReleasesOwed: vi.fn(), loadArBankUnallocatedCount: vi.fn(), loadOpenArReturnCases: vi.fn() },
  build: { loadPendingHoursApprovals: vi.fn(), loadSubmittalNudgeOrThrow: vi.fn() },
  market: { loadPriceRequestsLate: vi.fn(), loadBidAuditsPending: vi.fn() },
  sales: { loadBidFollowupRows: vi.fn(), countAgreementsWaitingOrThrow: vi.fn(), readAgreementsWaitingAge: vi.fn(), loadJobAccountsMissing: vi.fn() },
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
vi.mock('../hooks/useArBankUnallocatedCount', () => ({ loadArBankUnallocatedCount: collect.loadArBankUnallocatedCount }))
vi.mock('../hooks/useLienReleasesOwedNudge', () => ({ loadLienReleasesOwed: collect.loadLienReleasesOwed }))
vi.mock('../hooks/useBankReturnedPaymentsNudge', () => ({ loadOpenArReturnCases: collect.loadOpenArReturnCases }))
vi.mock('../hooks/usePendingHoursApprovalsNudge', () => ({ loadPendingHoursApprovals: build.loadPendingHoursApprovals }))
vi.mock('../hooks/useSubmittalsNudge', () => ({ loadSubmittalNudgeOrThrow: build.loadSubmittalNudgeOrThrow }))
vi.mock('../hooks/usePriceRequestsLateNudge', () => ({ loadPriceRequestsLate: market.loadPriceRequestsLate }))
vi.mock('../hooks/useBidAuditsPendingCount', () => ({ loadBidAuditsPending: market.loadBidAuditsPending }))
vi.mock('../hooks/useBidFollowupsDue', () => ({ loadBidFollowupRows: sales.loadBidFollowupRows }))
vi.mock('../lib/documents/agreementsLedgerIo', () => ({ countAgreementsWaitingOrThrow: sales.countAgreementsWaitingOrThrow, readAgreementsWaitingAge: sales.readAgreementsWaitingAge }))
vi.mock('../lib/bids/bidJobAccountsIo', () => ({ loadJobAccountsMissing: sales.loadJobAccountsMissing }))
// The Bridge's own reading is pinned by the Bridge's smokes. Here the hook hands the page whatever a test sets.
vi.mock('../hooks/useConsoleDeskReads', () => ({
  useConsoleDeskReads: (input: { enabled: boolean; salesOpen: boolean; buildOpen: boolean; billOpen: boolean }) => {
    desks.calls.push({ enabled: input.enabled, salesOpen: input.salesOpen, buildOpen: input.buildOpen, billOpen: input.billOpen })
    return { input: desks.input, flow: desks.flow, failure: desks.failure, retry: desks.retry }
  },
}))
vi.mock('../lib/gcReviewCertifications', () => ({ fetchGcReviewWeekStatus: bill.fetchGcReviewWeekStatus }))
vi.mock('../lib/materials/lines/heldBillsIo', () => ({ supabaseHeldBillsIo: () => ({ load: () => bill.loadHeld() }) }))

installDomShims()

async function open() {
  const { default: Console } = await import('./Console')
  renderWithProviders(<Console />, { route: '/console' })
  await settle()
}

const text = (testId: string) => screen.getByTestId(testId).textContent ?? ''

/** Three made-up supply-house bills: two whose paper does not add up, which a person can act on, and one that reads clean. */
const heldData = () => ({
  invoices: ['i1', 'i2', 'i3'].map((id) => ({ id, supplyHouseId: 'h1', number: id.toUpperCase(), dateYmd: '2026-12-01', amountCents: 1000, link: 'https://example.com/bill.pdf' })),
  papers: [
    { id: 'p1', invoiceId: 'i1', checkState: 'off', checkNote: 'The lines read do not add up.' },
    { id: 'p2', invoiceId: 'i2', checkState: 'off', checkNote: 'The lines read do not add up.' },
    { id: 'p3', invoiceId: 'i3', checkState: 'ok', checkNote: '' },
  ],
  holds: [],
  houseNames: new Map([['h1', 'Acme Supply']]),
})

/** Every part the reader holds has answered and is on screen, so no count lands after a test ends. */
async function settled(hiring = true, skim = '46') {
  await waitFor(() => {
    expect(text('console-people-prospects.identify-count')).toBe(skim)
    expect(text('console-people-prospects.contact-count')).toBe('18')
    if (hiring) expect(text('console-people-hires.decide-count')).toBe('6')
    expect(text('console-people-sales.chase-count')).toBe('2')
    expect(text('console-people-market.price-count')).toBe('3')
    expect(text('console-people-build.hours-count')).toBe('12')
    expect(text('console-people-collect.release-count')).toBe('3')
    expect(text('console-people-collect.bank-count')).toBe('7')
  })
}

/** A sent bid with no answer and a call-again day long past. */
const call = (id: string, builderName: string) => ({ id, project_name: `Job ${id}`, bid_value: 1000, bid_date_sent: '2020-01-02', outcome: null, last_contact: null, next_followup_on: '2020-02-03', builderName })

const deskReading = { status: 'reading' } as const

beforeEach(() => {
  resetFunnelCounts()
  desks.input = { sales: deskReading, build: deskReading, noPercent: deskReading, bill: deskReading, collect: deskReading }
  desks.flow = deskReading
  desks.failure = null
  desks.retry.mockReset()
  desks.calls.length = 0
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
  for (const fn of [...Object.values(bill), ...Object.values(build), ...Object.values(collect), ...Object.values(market), ...Object.values(sales)]) fn.mockReset()
  collect.loadArBankUnallocatedCount.mockResolvedValue(7)
  collect.loadOpenArReturnCases.mockResolvedValue([{ opened_at: '2026-12-01T18:00:00Z' }, { opened_at: '2026-12-02T18:00:00Z' }])
  collect.loadLienReleasesOwed.mockResolvedValue({ owed: { count: 3, total: 0, jobIds: ['a', 'b'] }, queue: [] })
  build.loadPendingHoursApprovals.mockResolvedValue({ sessions: 12, totalHours: 96, people: 4, oldestAgeDays: 7, oldestWorkDate: '2026-11-27' })
  build.loadSubmittalNudgeOrThrow.mockResolvedValue({ notStarted: { count: 0, first: null }, unopened: { count: 2, first: { bidId: 'b1', bidLabel: 'B900 ZZ Test job', days: 9, names: [] } }, sentBack: { count: 0, first: null }, leadTime: { count: 0, first: null } })
  market.loadPriceRequestsLate.mockResolvedValue({ count: 3, first: { bidId: 'b1', bidLabel: 'BP100', project: 'ZZ Test job', house: 'ZZ Supply', daysLate: 5 } })
  market.loadBidAuditsPending.mockResolvedValue({ pending: 4, anyAudits: true, questions: 2, plansAsks: { count: 0, first: null } })
  // Three promised calls to two builders, and two job contracts waiting on a signature, one of them sent a month back.
  sales.loadBidFollowupRows.mockResolvedValue([call('a', 'Acme Builders'), call('b', 'Acme Builders'), call('c', 'Birch Homes')])
  sales.countAgreementsWaitingOrThrow.mockResolvedValue(2)
  sales.readAgreementsWaitingAge.mockResolvedValue({ oldestDay: '2026-11-03', quiet: 1 })
  sales.loadJobAccountsMissing.mockResolvedValue({ jobs: 3, houses: 5 })
  bill.fetchGcReviewWeekStatus.mockResolvedValue({ gcs_outstanding: 7, gcs_certified: 3, gcs_sent: 2 })
  bill.loadHeld.mockResolvedValue(heldData())
})

describe('The Console', () => {
  it('keeps the Bridge amount and narrowest label on the folded button and names the same step on the tile', async () => {
    desks.flow = { status: 'ok', value: buildStageFlow({
      market: null, sales: null, build: null, collect: null, fieldPerWeekUsd: null, heldLinkId: null,
      bill: { pileUsd: 89_000, pileCount: 7, inPerWeekUsd: 17_000, outPerWeekUsd: 12_400 },
    }) }
    await open()
    await settled()
    const band = screen.getByRole('button', { name: /Bill.*The narrowest step.*\$12.4k billed a week/ })
    expect(band.getAttribute('data-lit')).toBe('true')
    expect(screen.getAllByRole('button', { name: /The narrowest step/ })).toHaveLength(1)
    expect(text('console-tile-stuck')).toContain('Bill')
    expect(text('console-tile-stuck')).toContain('$12.4k billed a week')
    expect(text('console-band-market')).toContain('Weekly pace unavailable')
    fireEvent.click(band)
    expect(screen.getByRole('button', { name: /Bill.*The narrowest step.*\$12.4k billed a week/, expanded: false })).toBeTruthy()
  })

  it.each(['reading', 'failed'] as const)('names the %s state without a false zero or a lit band', async (status) => {
    desks.flow = { status }
    await open()
    await settled()
    expect(text('console-tile-stuck')).toContain(status === 'reading' ? 'Reading the Bridge' : 'Could not read the Bridge')
    expect(screen.getAllByText(status === 'reading' ? 'Reading weekly pace…' : 'Could not read weekly pace')).toHaveLength(5)
    expect(screen.queryByText(/\$0 .*a week/)).toBeNull()
    expect(document.querySelector('[data-lit="true"]')).toBeNull()
  })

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
    expect(text('console-tile-people')).toContain('173 waiting')
    expect(text('console-tile-people')).toContain('Across 19 steps')
    // Finding 887: GCs to call and others state no day, so the tile says which lines its oldest is among.
    expect(text('console-tile-people')).toContain('Of the lines that say how long, the oldest has waited')

    // Each part is read once on opening, and the heavy read by band is never asked for.
    expect(io.loadPermitCounts).toHaveBeenCalledTimes(1)
    expect(io.loadDeckCounts).toHaveBeenCalledTimes(1)
    expect(io.loadRollCounts).toHaveBeenCalledTimes(1)
    expect(io.loadHiringCounts).toHaveBeenCalledTimes(1)
    expect(io.loadPermitBandCounts).not.toHaveBeenCalled()
  })

  it('reads two lines of the Market band once each, through their own pages’ reads', async () => {
    await open()
    await settled()
    expect(text('console-people-market.price')).toContain('price requests to chase')
    expect(text('console-people-market.price')).toContain('The longest is 5 days past the date asked for.')
    expect(screen.getByTestId('console-people-market.price').querySelector('a')?.getAttribute('href')).toBe('/bids?tab=pricing')
    expect(text('console-people-market.robot_bid-count')).toBe('4')
    expect(text('console-people-market.robot_bid')).toContain('robot bids to audit')
    expect(text('console-people-market.robot_bid')).toContain('2 robot questions wait on an answer.')
    expect(text('console-band-market-people')).toBe('7 waiting')
    expect(market.loadPriceRequestsLate).toHaveBeenCalledTimes(1)
    expect(market.loadBidAuditsPending).toHaveBeenCalledTimes(1)
  })

  it('reads the Bill band’s GC review once, through the week’s own status, and names GCs', async () => {
    await open()
    await settled()
    expect(text('console-people-bill.gc_review-count')).toBe('4')
    expect(text('console-people-bill.gc_review')).toContain('GCs waiting on this week’s review')
    expect(text('console-people-bill.gc_review')).toContain('3 of 7 GCs certified this week.')
    expect(screen.getByTestId('console-people-bill.gc_review').querySelector('a')?.getAttribute('href')).toBe('/jobs?tab=stages&gcReview=1')
    expect(text('console-band-bill-people')).toBe('6 waiting')
    expect(bill.fetchGcReviewWeekStatus).toHaveBeenCalledTimes(1)
  })

  it('reads the held supply-house bills once, through Supply houses’ own reads and kernel', async () => {
    await open()
    await settled()
    await waitFor(() => expect(text('console-people-bill.supply-count')).toBe('2'))
    expect(text('console-people-bill.supply')).toContain('bills held for a person')
    expect(text('console-people-bill.supply')).toContain('Of 3 supply-house bills on file.')
    expect(screen.getByTestId('console-people-bill.supply').querySelector('a')?.getAttribute('href')).toBe('/materials?tab=supply-houses')
    expect(bill.loadHeld).toHaveBeenCalledTimes(1)
  })

  it('opens the first folded band with work and moves focus to that step', async () => {
    window.localStorage.setItem(CONSOLE_FOLDED_KEY, JSON.stringify(['prospects', 'bill']))
    await open()
    await waitFor(() => expect(text('console-band-prospects-people')).toBe('104 waiting'))
    expect(screen.queryByTestId('console-step-prospects.identify')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /^Go to / }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('console-step-prospects.identify')))
    expect(JSON.parse(window.localStorage.getItem(CONSOLE_FOLDED_KEY)!)).toEqual(['bill'])
  })

  it('leaves the held bills unread while the Bill band is folded, reads them once when it opens, and never again', async () => {
    window.localStorage.setItem(CONSOLE_FOLDED_KEY, JSON.stringify(['bill']))
    await open()
    await settled()
    expect(bill.fetchGcReviewWeekStatus).toHaveBeenCalledTimes(1)
    expect(bill.loadHeld).not.toHaveBeenCalled()
    const press = () => fireEvent.click(screen.getByTestId('console-band-bill'))
    press()
    await waitFor(() => expect(text('console-people-bill.supply-count')).toBe('2'))
    press()
    press()
    await waitFor(() => expect(text('console-people-bill.supply-count')).toBe('2'))
    expect(bill.loadHeld).toHaveBeenCalledTimes(1)
  })

  it('says the GC review could not be read when its status comes back with no counts', async () => {
    bill.fetchGcReviewWeekStatus.mockResolvedValue(null)
    await open()
    await settled()
    await waitFor(() => expect(text('console-people-bill.gc_review')).toContain('This count could not be read.'))
  })

  it('reads three lines of the Sales band once each, through their own pages’ reads', async () => {
    await open()
    await settled()
    expect(text('console-people-sales.chase')).toContain('GCs to call')
    expect(text('console-people-sales.chase')).toContain('3 promised calls are due. 3 are past the day picked.')
    expect(screen.getByTestId('console-people-sales.chase').querySelector('a')?.getAttribute('href')).toBe('/bids?tab=call-queue')
    expect(text('console-people-sales.sign-count')).toBe('2')
    expect(text('console-people-sales.sign')).toContain('papers waiting on a signature')
    expect(text('console-people-sales.sign')).toContain('1 sent 7 days ago or more.')
    expect(text('console-people-sales.account-count')).toBe('3')
    expect(text('console-people-sales.account')).toContain('won jobs with no account')
    expect(text('console-people-sales.account')).toContain('5 supply-house accounts are still to open.')
    expect(screen.getByTestId('console-people-sales.account').querySelector('a')?.getAttribute('href')).toBe('/bids?tab=job-accounts')
    expect(text('console-band-sales-people')).toBe('7 waiting')
    // Finding 886: the line reads the count of Agreements' own two chips, and its door opens the tab on them.
    expect(screen.getByTestId('console-people-sales.sign').querySelector('a')?.getAttribute('href')).toBe('/documents?tab=agreements&kind=jobs&state=waiting')
    expect(sales.countAgreementsWaitingOrThrow).toHaveBeenCalledWith('jobs')
    expect(sales.readAgreementsWaitingAge).toHaveBeenCalledWith('jobs', expect.any(String))
    expect(sales.loadBidFollowupRows).toHaveBeenCalledTimes(1)
    expect(sales.countAgreementsWaitingOrThrow).toHaveBeenCalledTimes(1)
    expect(sales.loadJobAccountsMissing).toHaveBeenCalledTimes(1)
  })

  it('draws the lines the Bridge’s desks work out, and says so where a desk could not be read', async () => {
    const payer = (payerName: string, usd: number) => ({ key: payerName, payerName, payerId: null, usd, bills: [], billCount: 1, oldestAgeDays: 20, isGc: false, paceDays: null, promise: { state: 'none', promise: null, usd: 0 }, byState: { collections: 0, promised: 0, broken: 0, doubtful: 0, late: usd, notdue: 0 }, lastTouch: null, misses: 0 })
    const payers = [payer('ZZ Small Payer', 2_400), payer('ZZ Big Payer', 48_000)]
    desks.input = {
      sales: { status: 'ok', value: { askers: [{ bids: [{ pastDays: 4, sentYmd: '2026-10-30' }, { pastDays: 0, sentYmd: '2026-12-01' }] }], pile: { estimates: 5 }, calls: { count: 1 } } },
      build: { status: 'failed' },
      noPercent: { status: 'ok', value: 4 },
      bill: { status: 'ok', value: { leaks: [{ kind: 'no-price' }, { kind: 'never-billed' }, { kind: 'remainder' }], handMarked: [{}, {}] } },
      collect: { status: 'ok', value: { cut: { payers, cut: payers, cutUsd: 0, cutShare: 1, rest: { payers: 0, bills: 0, usd: 0, maxUsd: 0, oldestAgeDays: null, latePileUsd: 0 } }, todayYmd: '2026-12-08', brokenBills: 3 } },
    }
    await open()
    await settled()
    expect(text('console-people-sales.record-count')).toBe('1')
    expect(text('console-people-sales.record')).toContain('The Sales desk names 1 call this week.')
    expect(text('console-people-sales.estimate-count')).toBe('5')
    expect(text('console-people-build.percent-count')).toBe('4')
    expect(text('console-people-build.stalled')).toContain('This count could not be read.')
    expect(text('console-people-build.waits')).toContain('This count could not be read.')
    expect(text('console-people-bill.price-count')).toBe('1')
    expect(text('console-people-bill.missed-count')).toBe('2')
    expect(text('console-people-bill.send-count')).toBe('2')
    expect(text('console-people-collect.statement-count')).toBe('1')
    expect(text('console-people-collect.call-count')).toBe('1')
    expect(text('console-people-collect.promise-count')).toBe('3')
    // Every band is open, so each desk is asked for. A folded band's desk is not.
    expect(desks.calls[desks.calls.length - 1]).toEqual({ enabled: true, salesOpen: true, buildOpen: true, billOpen: true })
    fireEvent.click(screen.getByTestId('console-band-bill'))
    await waitFor(() => expect(desks.calls[desks.calls.length - 1]?.billOpen).toBe(false))
  })

  it('says a count could not be read, keeps the other lines, and reads the failed one again on Retry', async () => {
    sales.countAgreementsWaitingOrThrow.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await open()
    await settled()
    await waitFor(() => expect(text('console-people-sales.sign')).toBe('This count could not be read.'))
    expect(screen.getByTestId('console-people-sales.sign').querySelector('a')).toBeNull()
    expect(text('console-people-sales.chase-count')).toBe('2')
    fireEvent.click(await screen.findByRole('button', { name: /retry/i }))
    await waitFor(() => expect(text('console-people-sales.sign-count')).toBe('2'))
    expect(sales.countAgreementsWaitingOrThrow).toHaveBeenCalledTimes(2)
    expect(sales.loadBidFollowupRows).toHaveBeenCalledTimes(1)
    expect(market.loadPriceRequestsLate).toHaveBeenCalledTimes(1)
  })

  it('names the page that counts a line it does not read yet, and says which side nobody works', async () => {
    await open()
    await settled()
    const hours = screen.getByTestId('console-people-build.hours')
    expect(hours.textContent).toContain('time cards to approve')
    expect(hours.textContent).toContain('From 4 people.')
    expect(within(hours).getByRole('link').getAttribute('href')).toBe('/people?tab=hours&approvals=1')
    expect(build.loadPendingHoursApprovals).toHaveBeenCalledTimes(1)
    const submittals = screen.getByTestId('console-people-build.submittals')
    expect(text('console-people-build.submittals-count')).toBe('2')
    expect(submittals.textContent).toContain('answers to chase')
    expect(submittals.textContent).toContain('The oldest was shared 9 days ago and nobody has opened it.')
    expect(within(submittals).getByRole('link').getAttribute('href')).toBe('/bids?tab=submittals')
    expect(build.loadSubmittalNudgeOrThrow).toHaveBeenCalledTimes(1)
    expect(text('console-people-collect.release')).toContain('releases owed')
    expect(text('console-people-collect.release')).toContain('On 2 jobs.')
    expect(collect.loadLienReleasesOwed).toHaveBeenCalledTimes(1)
    expect(text('console-people-collect.bank')).toContain('payments with no job')
    expect(collect.loadArBankUnallocatedCount).toHaveBeenCalledTimes(1)
    expect(text('console-people-collect.returned-count')).toBe('2')
    expect(text('console-people-collect.returned')).toContain('returned checks to answer')
    expect(collect.loadOpenArReturnCases).toHaveBeenCalledTimes(1)
    const crew = screen.getByTestId('console-people-build.crew')
    expect(crew.textContent).toContain('Not read here yet')
    expect(text('console-robots-market.plans')).toContain('Not read yet')
    expect(text('console-robots-prospects.contact')).toBe('Nothing here for a robot')
    expect(text('console-people-prospects.ours')).toContain('No count yet')
    expect(text('console-read-here')).toContain('30 of the chain’s')
    expect(within(screen.getByTestId('console-tile-stuck')).getByRole('link').getAttribute('href')).toBe('/bridge')
    expect(screen.getByTestId('console-people-prospects.identify').querySelector('a')?.getAttribute('href')).toBe('/prospects?tab=permits')
  })

  it('groups the thousands of a band’s total, as the step’s own count and the tile do (finding 885)', async () => {
    io.loadPermitCounts.mockResolvedValue({ onFile: 1680, waiting: 1246, oldestWaitingYmd: '2026-11-24', skimmed: 434, investigating: 40, pursuing: 3 })
    await open()
    await settled(true, '1,246')
    expect(text('console-band-prospects-people')).toBe('1,304 waiting')
    expect(text('console-tile-people')).toContain('1,373 waiting')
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
