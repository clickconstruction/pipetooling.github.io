import { describe, expect, it } from 'vitest'
import type { DashboardFinancials } from '../dashboardFinancialsLoad'
import type { FinancialItem } from '../dashboardFinancials'
import type { BridgeData } from './loadBridgeData'
import { supplyToReview, buildBills, buildReceipts, buildWeekMailFromReads, type MondaySheetReads } from './sheetBuild'
import type { BidSent } from './bidWins'
import type { EstimateSent } from './estimateWins'
import type { DemandInput } from './demandPace'
import { weekMailHtml, weekMailLine, weekMailSubject, weekMailText } from './weekMail'

/** A Monday. The pay week runs Sunday to Saturday, so this one is Oct 25–31. */
const TODAY = '2026-10-26'

function data(over: Partial<BridgeData> = {}): BridgeData {
  return {
    todayYmd: TODAY,
    windowStart: '2026-08-31',
    officeJobLedgerId: null,
    earned: { earnedByDay: new Map(), earnedByJob: new Map(), expectedHoursByJob: new Map(), assumedHalfJobs: [], noRevenueJobs: [] },
    jobs: [],
    jobsWorked: 0,
    earnedByDay: new Map(),
    directByDay: new Map(),
    overheadByDay: new Map(),
    totals: { earnedUsd: 0, fieldLaborUsd: 0, materialsUsd: 0, subLaborUsd: 0, overheadUsd: 0 },
    crew: { fieldHours7d: 0, fieldHoursWindow: 0, officeBidHours7d: 0, pendingClosedHours: 0, pendingClosedSessions: 0 },
    overheadPerDayBaseline: 0,
    hygiene: { unattributedNoncard: null, unlinkedCard: null },
    levers: { rtb: { count: 0, revenueUsd: 0 }, collections: { count: 0, openUsd: 0 }, bidsDue: [] },
    hazards: [],
    targetUsd: null,
    bankFlowByDay: new Map(),
    invoicesSentByDay: new Map(),
    paymentsReceivedByDay: new Map(),
    supplyDatedByDay: new Map(),
    supplyPaidByDay: new Map(),
    cashSetting: null,
    floorUsd: 5000,
    bills: [],
    payrollWeeklyEstUsd: 0,
    dailyDrainUsd: 0,
    paySpeeds: null,
    promisedByJob: null,
    ...over,
  }
}

const item = (key: string, amount: number, dateYmd: string): FinancialItem => ({ key, label: key, sublabel: null, amount, dateYmd, jobId: `job-${key}`, address: null, customerId: null, customerName: null, billToParty: null, billToEmail: null, invoiceStatus: null, billedAt: null, sequenceOrder: null }) as unknown as FinancialItem
const bucket = (items: FinancialItem[] = []) => ({ total: items.reduce((s, i) => s + i.amount, 0), count: items.length, oldestDateYmd: null, items })
function fin(arItems: FinancialItem[] = []): DashboardFinancials {
  return {
    ar: bucket(arItems),
    arCollections: bucket(),
    arUncollectible: bucket(),
    arInKind: bucket(),
    arExcluded: { count: 0, total: 0 },
    ap: { ...bucket(), supplyTotal: 0, payrollTotal: 0, subLaborTotal: 0, upcomingTotal: 0 },
    apUpcoming: { total: 0, count: 0, items: [] },
    apBills: {},
    unbilled: bucket(),
  }
}

const reads = (over: Partial<MondaySheetReads> = {}): MondaySheetReads => ({ data: data(), fin: null, bank: null, vectorInputs: null, weeksInputs: null, buildInputs: null, billJobs: null, demandInputs: null, collectReads: null, gaps: [], ...over })


/** The window's flows, so Collect reads a pace and the stages nominate a link. */
const flows = (): Partial<BridgeData> => ({
  invoicesSentByDay: new Map([['2026-09-15', 20_000], ['2026-10-05', 20_000]]),
  paymentsReceivedByDay: new Map([['2026-09-20', 8_000], ['2026-10-10', 8_000]]),
})

/** A bank of two accounts, so one can be left out. */
const bank = { usd: 55_000, accounts: [{ id: 'op', name: 'Mercury Checking ••1111', kind: 'checking', currentBalance: 43_000, availableBalance: 43_000 }, { id: 'ap', name: 'Mercury Checking ••2222', kind: 'checking', currentBalance: 12_000, availableBalance: 12_000 }], readAtIso: '2026-10-26T11:00:00Z' }

const tile = (mail: ReturnType<typeof buildWeekMailFromReads>, id: 'made' | 'cash' | 'step') => mail.model.tiles.find((t) => t.id === id)

describe('buildWeekMailFromReads', () => {
  it('with the Bridge data alone: the tiles and both balances not read, a card that says so, this pay week', () => {
    const mail = buildWeekMailFromReads(reads())
    expect(weekMailLine(mail)).toBe('the week of Oct 25–31, read Oct 26')
    expect(mail.model.tiles.map((t) => t.value)).toEqual(['not read', 'not read', 'not read'])
    expect([mail.money.cash.value, mail.money.accrual.value, mail.money.foot]).toEqual(['not read', 'not read', ''])
    expect(mail.model.card.label).toBe('What to do now')
    expect(mail.model.link).toBeNull()
    expect(mail.model.card.lead).toBe('The five steps are not read yet.')
    expect(mail.strip?.litId).toBeNull()
    expect(mail.gaps).toEqual([])
  })

  it('the narrowest step is named on the card and lit on the strip, with its moves and nobody on them', () => {
    const mail = buildWeekMailFromReads(reads({ data: data({ ...flows(), crew: { fieldHours7d: 0, fieldHoursWindow: 0, officeBidHours7d: 0, pendingClosedHours: 40, pendingClosedSessions: 5 } }), fin: fin([item('a', 10_000, '2026-09-01'), item('b', 30_000, '2026-09-20')]) }))
    expect(mail.model.link).toBe('collect')
    expect(mail.model.card.lead).toBe('Collect is the narrowest step.')
    expect(tile(mail, 'step')?.value).toBe('Collect')
    expect(mail.strip?.litId).toBe('collect')
    expect(mail.model.card.moves.length).toBeGreaterThan(0)
    expect(mail.model.card.moves.every((m) => !('who' in m))).toBe(true)
    // The mail reads no call, so it never asks about one.
    expect(weekMailText(mail, 'u')).not.toMatch(/call|Friday/)
    expect(weekMailText(mail, 'u')).toContain('Open the Bridge: u')
  })

  it('what could not be read is on the mail, in its text and html', () => {
    const mail = buildWeekMailFromReads(reads({ gaps: ['the bank', 'the people'] }))
    expect(mail.gaps).toEqual(['the bank', 'the people'])
    expect(weekMailText(mail, 'u')).toContain('Not read when this was built: the bank, the people. The rest reads without it.')
    expect(weekMailHtml(mail, 'u')).toContain('Not read when this was built: the bank, the people.')
  })

  it('the bank sets cash on hand; the typed figure stands in without it', () => {
    const typed = { cashSetting: { usd: 40_000, asOfYmd: '2026-10-01' } }
    const withBank = buildWeekMailFromReads(reads({ data: data(typed), fin: fin(), bank }))
    expect(tile(withBank, 'cash')).toMatchObject({ value: '$55.0k', tone: 'green' })
    expect(tile(withBank, 'cash')?.note).toBeUndefined()
    expect(withBank.money.cash).toMatchObject({ label: 'Cash balance', value: '$55.0k', tone: 'green' })
    const without = buildWeekMailFromReads(reads({ data: data(typed), fin: fin() }))
    expect(tile(without, 'cash')).toMatchObject({ value: '$40.0k', tone: 'green' })
    expect(without.money.cash.value).toBe('$40.0k')
  })

  it('the balances are the page’s: cash, plus what customers owe, less what the company owes, each with its runway (#334)', () => {
    // Payroll $7k a week is $1k a day, plus $100 of overhead: $1.1k a day.
    const owes = { ...fin([item('a', 10_000, '2026-10-20'), item('b', 30_000, '2026-10-22')]), ap: { ...fin().ap, total: 15_000 } }
    const mail = buildWeekMailFromReads(reads({ data: data({ payrollWeeklyEstUsd: 7_000, dailyDrainUsd: 100 }), fin: owes, bank }))
    expect(mail.money.cash).toMatchObject({ label: 'Cash balance', value: '$55.0k', runway: '50 days of runway' })
    // $55k + $40k - $15k.
    expect(mail.money.accrual).toMatchObject({ label: 'Accrual balance', value: '$80.0k', runway: '72 days of runway', sub: 'Adds $40.0k owed to you. Takes off $15.0k you owe, subs included.' })
    expect(mail.money.foot).toBe('Runway counts payroll and overhead, $1.1k a day.')
    expect(weekMailSubject(mail)).toContain('Cash balance $55.0k.')
    expect(weekMailText(mail, 'u')).toContain('Accrual balance: $80.0k\n  72 days of runway\n')
    // With what is owed not read, the accrual balance says so and cash still reads.
    const noFin = buildWeekMailFromReads(reads({ data: data({ payrollWeeklyEstUsd: 7_000, dailyDrainUsd: 100 }), bank }))
    expect(noFin.money.accrual.value).toBe('not read')
    expect(noFin.money.cash.runway).toBe('50 days of runway')
  })

  it('an account the owner left out is off cash on hand, and the cash balance says which', () => {
    const mail = buildWeekMailFromReads(reads({ data: data(), fin: fin(), bank }), { accountsOut: ['ap'], bankNames: new Map([['ap', 'Accounts Payable']]) })
    expect(tile(mail, 'cash')).toMatchObject({ value: '$43.0k', note: 'Leaves out Accounts Payable, $12.0k.' })
    expect(mail.money.cash).toMatchObject({ value: '$43.0k', note: 'Leaves out Accounts Payable, $12.0k.' })
    expect(weekMailHtml(mail, 'u')).toContain('Leaves out Accounts Payable, $12.0k.')
  })

  it('cash under the floor leads when the bank is read: the card is on cash and the cash balance reads red', () => {
    const low = buildWeekMailFromReads(reads({ data: data({ ...flows(), floorUsd: 60_000 }), fin: fin([item('a', 10_000, '2026-09-01')]), bank }))
    expect(low.model.cashLeads).toBe(true)
    expect(low.model.link).toBe('capital')
    expect(low.model.tiles[0]).toMatchObject({ id: 'cash', wide: true })
    expect(low.money.cash).toMatchObject({ value: '$55.0k', sub: 'Under the $60.0k floor.', tone: 'red' })
    expect(weekMailSubject(low)).toBe('The Bridge, the week of Oct 25–31: Keep cash above the floor. Cash balance $55.0k. Made last week not read.')
    // The typed figure is not the bank's word, so it never leads.
    const typed = buildWeekMailFromReads(reads({ data: data({ ...flows(), floorUsd: 60_000, cashSetting: { usd: 40_000, asOfYmd: '2026-10-26' } }), fin: fin([item('a', 10_000, '2026-09-01')]) }))
    expect(typed.model.cashLeads).toBe(false)
  })
})

describe('buildWeekMailFromReads: Market on the won rates (punch list #318)', () => {
  // Made-up asks: one bid opened and sent in the window, and the record behind the rates.
  const demandInputs: DemandInput = {
    windowStart: '2026-08-31',
    todayYmd: TODAY,
    bids: [{ id: 'b1', createdYmd: '2026-10-01', sentYmd: '2026-10-02', usd: 400_000, outcome: null, outcomeYmd: null, jobCreatedYmd: null, jobUsd: null }],
    estimates: [],
  }
  const bid = (sentYmd: string, usd: number, outcome: string | null): BidSent => ({ sentYmd, usd, outcome, hasJob: false, jobUsd: null })
  // $20k to $50k bids: one won and three lost at $40k each, a quarter by dollars. $160k of that size went out in the 8 weeks.
  const bidsSent: BidSent[] = [bid('2026-09-10', 40_000, 'won'), bid('2026-09-11', 40_000, 'lost'), bid('2026-09-12', 40_000, 'lost'), bid('2026-09-13', 40_000, 'lost')]
  const est = (sentYmd: string, usd: number, status: string): EstimateSent => ({ sentYmd, usd, status, customerKey: null, addressKey: '', answeredYmd: null })
  // Estimates: $8k approved and $8k declined, half by dollars. $16k went out in the 8 weeks.
  const estimatesSent: EstimateSent[] = [est('2026-09-20', 8_000, 'customer_accepted'), est('2026-09-21', 8_000, 'declined')]
  const market = (mail: ReturnType<typeof buildWeekMailFromReads>) => mail.strip?.sections.find((s) => s.id === 'market')

  it('draws Market at what the asks are worth, and says what the amount is made of', () => {
    const mail = buildWeekMailFromReads(reads({ demandInputs, bidsSent, estimatesSent }))
    // Bids: $160k over 8 weeks is $20k a week, a quarter of it won: $5k. Estimates: $2k a week, half sold: $1k.
    expect(market(mail)?.paceUsd).toBeCloseTo(6_000, 6)
    expect(market(mail)?.paceText).toBe('$6k worth')
    // Worth $6k a week is the fewest dollars of any step that reads here, so Market is the narrowest step.
    expect(market(mail)?.label).toBe('Market. Worth $6k a week. The narrowest step.')
    expect(mail.marketParts).toEqual(['bids $5k at 25% won, a thin count', 'estimates $1k at 50% won, a thin count'])
    const text = weekMailText(mail, 'https://app.example/bridge')
    expect(text).toContain('  Market: $6k worth')
    expect(text).toContain('  What Market is worth: bids $5k at 25% won, a thin count. Estimates $1k at 50% won, a thin count.')
    expect(weekMailHtml(mail, 'https://app.example/bridge')).toContain('$6k worth')
  })

  it('reads the dollars that came in, under asked, when the won rates were not read', () => {
    const mail = buildWeekMailFromReads(reads({ demandInputs }))
    expect(market(mail)?.paceText).toBe('$50k asked')
    expect(mail.marketParts).toEqual([])
    expect(weekMailText(mail, 'https://app.example/bridge')).not.toContain('What Market is worth')
  })

  it('waits for both reads, as the page does: with one missing Market still reads asked', () => {
    for (const over of [{ bidsSent, estimatesSent: null }, { bidsSent: null, estimatesSent }]) {
      const mail = buildWeekMailFromReads(reads({ demandInputs, ...over }))
      expect(market(mail)?.paceText).toBe('$50k asked')
      expect(mail.marketParts).toEqual([])
    }
  })
})

describe('a bill an in kind deal pays (punch list #301)', () => {
  // The loader's AR bucket already leaves a deal's bills out (`buildArBuckets`), so the mail's part is to say so.
  const finWith = (arItems: FinancialItem[], inKindItems: FinancialItem[]): DashboardFinancials => ({ ...fin(arItems), arInKind: bucket(inKindItems) })

  it('a covered bill is in no receipt and no late count, and the mail says where it went', () => {
    const f = finWith([], [item('inv:deal', 14_643.46, null as unknown as string)])
    expect(buildReceipts({ data: data(), fin: f, collectDesk: null })).toEqual({ receipts: [], doubtful: [] })
    const mail = buildWeekMailFromReads(reads({ fin: f }))
    expect(mail.leftOut).toBe('$14,643 on 1 bill is scheduled in kind, not money owed.')
    expect(weekMailText(mail, 'https://app.example/bridge')).toContain('$14,643 on 1 bill is scheduled in kind, not money owed.')
  })

  it('a payer part covered: the bill off the deal is still a receipt, and the line counts the covered one alone', () => {
    const f = finWith([item('inv:money', 900, '2026-04-01')], [item('inv:deal', 4_200, null as unknown as string)])
    const { receipts, doubtful } = buildReceipts({ data: data(), fin: f, collectDesk: null })
    expect([...receipts, ...doubtful].map((r) => r.usd)).toEqual([900])
    expect(buildWeekMailFromReads(reads({ fin: f, leftOut: [{ kind: 'development', key: 'd1', label: 'Oak Hollow' }] })).leftOut).toBe('Leaves out Oak Hollow. $4,200 on 1 bill is scheduled in kind, not money owed.')
  })

  it('an ordinary late bill, with no deal anywhere: the mail says nothing of in kind', () => {
    const f = finWith([item('inv:late', 1_800, '2026-04-01')], [])
    const { receipts, doubtful } = buildReceipts({ data: data(), fin: f, collectDesk: null })
    expect(receipts.length + doubtful.length).toBe(1)
    expect(buildWeekMailFromReads(reads({ fin: f })).leftOut).toBe('')
  })
})

describe('Bridge sub pay runs on the screen and weekly sheet', () => {
  it('sums open balances once per run and leaves waiting sheets in AP', () => {
    const f = fin()
    const items = [55.25, 12.5, 16, 300].map((amount, i) => item('sublabor:' + i, amount, TODAY))
    Object.assign(f.ap, bucket(items), {
      subLaborTotal: 383.75,
      subPay: {
        'sublabor:0': { ymd: TODAY, reason: 'Ready' },
        'sublabor:1': { ymd: TODAY, reason: 'Ready' },
        'sublabor:2': { ymd: '2026-11-02', reason: 'Queued' },
        'sublabor:3': { ymd: null, reason: 'On hold' },
      },
    })
    expect(buildBills(data({ bills: [] }), f)).toEqual([
      { ymd: TODAY, label: 'Sub labor owed', usd: 67.75 },
      { ymd: '2026-11-02', label: 'Sub labor owed', usd: 16 },
    ])
    f.ap.subPay = null
    expect(buildBills(data({ bills: [] }), f)).toEqual([])
    expect(f.ap.total).toBe(383.75)
  })
})

describe('Bridge reserves and future payments', () => {
  it('counts open balances once, keeps credits signed and estimates only future days', () => {
    const f = fin()
    const items = [100, -30, 12, 5, 20, 7].map((amount, i) => item('supply:' + i, amount, TODAY))
    const dates = ['2026-10-25', '2026-10-23', null, TODAY, '2026-10-30', '2026-12-22']
    for (const [i, bill] of items.entries()) {
      f.apBills[bill.key] = { itemKey: bill.key, houseName: 'Supply', invoiceNumber: '', purchaseOrderNumber: null, invoiceDateYmd: TODAY, dueDateYmd: dates[i] ?? null, amount: bill.amount + 10, amountPaid: 10, open: bill.amount, link: null, jobs: [] }
    }
    Object.assign(f.ap, bucket([...items, item('stub:1', 80, TODAY), item('upcoming:1', 40, TODAY)]), { payrollTotal: 80, upcomingTotal: 40, supplyTotal: 114 })
    const d = data({ payrollWeeklyEstUsd: 700, bills: [{ label: 'Supply invoices due', ymd: '2026-10-30', usd: 20 }, { label: 'Payroll (estimated)', ymd: '2026-10-30', usd: 700 }] })
    const bills = buildBills(d, f)
    expect(bills.filter((b) => b.reserve).map((b) => b.usd)).toEqual([70, 12, 80, 40])
    expect(bills.filter((b) => b.ymd === TODAY).reduce((s, b) => s + b.usd, 0)).toBe(207)
    expect(bills.filter((b) => b.ymd === '2026-10-30').map((b) => b.usd)).toEqual([20, 400])
    expect(bills.filter((b) => b.usd === 700)).toHaveLength(7)
    expect(bills.some((b) => b.ymd === '2026-12-22')).toBe(false)
    expect(supplyToReview(bills, TODAY)).toMatchObject({ overdue: true, usd: 70 })
    expect(buildBills(d, null)).toEqual(d.bills)
  })

  it('starts the next full week on a Friday without another estimate today', () => {
    const d = data({ todayYmd: '2026-10-30', payrollWeeklyEstUsd: 700 })
    const f = fin()
    f.ap.upcomingTotal = 500
    expect(buildBills(d, f).slice(0, 2)).toMatchObject([{ ymd: d.todayYmd, usd: 500 }, { ymd: '2026-11-06', usd: 700 }])
  })
})
