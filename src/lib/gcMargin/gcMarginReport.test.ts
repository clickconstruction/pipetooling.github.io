import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import {
  MARGIN_AIM_DEFAULT_PCT,
  MARGIN_FROM_DEFAULT_YMD,
  NO_MARGIN_WITHOUT_WORDS,
  aimShortWords,
  buildGcMarginReport,
  jobStarted,
  leftOutPullWords,
  marginBidding,
  crewPayGapWords,
  marginBeforeCrewWords,
  marginLeadWords,
  marginNotCountedWords,
  marginPct,
  outcomeWords,
  pctWords,
  standingWords,
  startedByWords,
  unpaidRowWords,
  type MarginBidRow,
  type MarginJobRow,
} from './gcMarginReport'

// Every job, bid and figure here is made up. The five jobs and twenty bids are the ones drawn on the card's
// mock-up (to-dos/gc-margin-report/mockup.html), so the first tests prove the kernel gives that page's figures.

function job(over: Partial<MarginJobRow> & Pick<MarginJobRow, 'id' | 'number'>): MarginJobRow {
  return { group: 'customer', price: 0, subLabor: 0, parts: 0, paid: 0, invoiced: 0, openBillOn: null, firstWorkOn: null, firstBillOn: null, createdOn: '2026-04-02', ...over }
}

const MOCK_JOBS: MarginJobRow[] = [
  job({ id: 'j1', number: 'ZZ101', price: 40000, subLabor: 16000, parts: 12000, paid: 40000, invoiced: 40000, firstWorkOn: '2026-04-06' }),
  job({ id: 'j2', number: 'ZZ102', price: 30000, subLabor: 12000, parts: 9000, paid: 30000, invoiced: 30000, firstWorkOn: '2026-05-18', crewHours: 40 }),
  job({ id: 'j3', number: 'ZZ103', group: 'gc_only', price: 20000, subLabor: 8000, parts: 7000, paid: 20000, invoiced: 20000, firstWorkOn: '2026-06-02' }),
  job({ id: 'j4', number: 'ZZ104', price: 6000, subLabor: 2500, parts: 1500, paid: 0, invoiced: 6000, openBillOn: '2026-09-14', firstWorkOn: '2026-07-09' }),
  job({ id: 'j5', number: 'ZZ105', group: 'gc_only', price: 4000, subLabor: 1500, parts: 500, paid: 0, invoiced: 0, firstWorkOn: '2026-08-03', pctComplete: 90 }),
]

function bids(n: number, trade: string, outcome: MarginBidRow['outcome'], hours: number, wages: number, from: number): MarginBidRow[] {
  return Array.from({ length: n }, (_, i) => ({ id: `b${from + i}`, trade, outcome, hours, wages }))
}

// 20 bids, 8 with hours: 80 hours and $2,000.00 of wages. Plumbing 15 (6 with hours), Electrical 5 (2 with hours).
const MOCK_BIDS: MarginBidRow[] = [
  ...bids(1, 'Plumbing', 'won', 10, 250, 0),
  ...bids(3, 'Plumbing', 'won', 0, 0, 1),
  ...bids(2, 'Plumbing', 'lost', 10, 250, 4),
  ...bids(1, 'Electrical', 'lost', 10, 250, 6),
  ...bids(3, 'Plumbing', 'lost', 0, 0, 7),
  ...bids(3, 'Plumbing', 'open', 10, 250, 10),
  ...bids(1, 'Electrical', 'open', 10, 250, 13),
  ...bids(3, 'Plumbing', 'open', 0, 0, 14),
  ...bids(3, 'Electrical', 'open', 0, 0, 17),
]

const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

describe('when a job started', () => {
  it('takes the first clocked day ahead of the bill and the row', () => {
    expect(jobStarted({ firstWorkOn: '2026-04-06', firstBillOn: '2026-03-20', createdOn: '2026-03-01' })).toEqual({ on: '2026-04-06', by: 'clock' })
  })
  it('falls to the first bill, then to the day the row was made', () => {
    expect(jobStarted({ firstWorkOn: null, firstBillOn: '2026-05-02T15:00:00Z', createdOn: '2026-03-01' })).toEqual({ on: '2026-05-02', by: 'bill' })
    expect(jobStarted({ firstWorkOn: null, firstBillOn: null, createdOn: '2026-03-01T09:00:00Z' })).toEqual({ on: '2026-03-01', by: 'row' })
  })
  it('gives nothing for a job with none of the three, or a day that is not a day', () => {
    expect(jobStarted({ firstWorkOn: null, firstBillOn: null, createdOn: null })).toBeNull()
    expect(jobStarted({ firstWorkOn: 'soon', firstBillOn: '', createdOn: null })).toBeNull()
  })
  it('says which record gave the day', () => {
    expect(startedByWords('clock')).toBe('First clocked day')
    expect(startedByWords('bill')).toMatch(/First bill/)
    expect(startedByWords('row')).toMatch(/added/)
  })
})

describe("the mock-up's page, figure for figure", () => {
  const r = buildGcMarginReport({ jobs: MOCK_JOBS, bids: MOCK_BIDS, fromYmd: MARGIN_FROM_DEFAULT_YMD, aimPct: MARGIN_AIM_DEFAULT_PCT })

  it('adds the five jobs', () => {
    expect(r.all).toEqual({ jobs: 5, price: 100000, subLabor: 40000, parts: 30000, cost: 70000, left: 30000, paid: 90000, unpaid: 10000, crewHours: 40, crewWages: 0 })
    expect(r.appMarginPct).toBe(30)
  })
  it('keeps the two groups apart, largest price first', () => {
    expect(r.customer.lines.map((l) => l.number)).toEqual(['ZZ101', 'ZZ102', 'ZZ104'])
    expect(r.customer.totals).toEqual({ jobs: 3, price: 76000, subLabor: 30500, parts: 22500, cost: 53000, left: 23000, paid: 70000, unpaid: 6000, crewHours: 40, crewWages: 0 })
    expect(r.gcOnly.lines.map((l) => l.number)).toEqual(['ZZ103', 'ZZ105'])
    expect(r.gcOnly.totals).toEqual({ jobs: 2, price: 24000, subLabor: 9500, parts: 7500, cost: 17000, left: 7000, paid: 20000, unpaid: 4000, crewHours: 0, crewWages: 0 })
  })
  it('lists the unpaid jobs with what is unpaid and our cost', () => {
    expect(r.unpaid.lines.map((l) => [l.number, l.unpaid, l.ourCost])).toEqual([
      ['ZZ104', 6000, 4000],
      ['ZZ105', 4000, 2000],
    ])
    expect(r.unpaid).toMatchObject({ unpaid: 10000, ourCost: 6000, nothingPaid: 2 })
    expect(unpaidRowWords(r)).toBe('2 jobs with nothing paid')
  })
  it('measures the bidding and stretches it across the bids with no hours', () => {
    expect(r.bidding).toMatchObject({ bids: 20, withHours: 8, hours: 80, wages: 2000, averagePerBid: 250, estimate: 5000, counted: 5000, countedIsEstimate: true })
    expect(r.bidding?.byTrade).toEqual([
      { trade: 'Plumbing', bids: 15, withHours: 6, hours: 60, wages: 1500 },
      { trade: 'Electrical', bids: 5, withHours: 2, hours: 20, wages: 500 },
    ])
    expect(r.bidding?.byOutcome).toEqual([
      { outcome: 'won', bids: 4, hours: 10, wages: 250 },
      { outcome: 'lost', bids: 6, hours: 30, wages: 750 },
      { outcome: 'open', bids: 10, hours: 40, wages: 1000 },
    ])
  })
  it('reaches the two margins', () => {
    expect(r.atCost).toEqual({ lessUnpaid: 6000, left: 19000, marginPct: 19, short: 1000 })
    expect(r.inFull).toEqual({ lessUnpaid: 10000, left: 15000, marginPct: 15, short: 5000 })
    expect(r.aimLeaves).toBe(20000)
  })
  it('shows the same two counting only the measured wages', () => {
    expect(r.measuredOnly).toEqual({ wages: 2000, atCost: { left: 22000, marginPct: 22 }, inFull: { left: 18000, marginPct: 18 } })
  })
  it('says the bottom line in one sentence with its figures marked', () => {
    expect(plainSentence(marginLeadWords(r))).toBe("Our margin on this GC's work is 19.0%, or 15.0% if the unpaid money is counted in full. Both are under the 20% we aim for.")
    expect(marginLeadWords(r)).toContain('⟪pct|19.0%⟫')
    expect(plainSentence(aimShortWords(r, money))).toBe('We are short by $1,000.00 to $5,000.00')
    expect(marginNotCountedWords(r)).toBe("Neither figure counts our own crew's wages on the jobs.")
  })
  it('says where each job stands', () => {
    const day = (ymd: string) => `<${ymd}>`
    const by = new Map([...r.customer.lines, ...r.gcOnly.lines].map((l) => [l.number, standingWords(l, day)]))
    expect(by.get('ZZ101')).toBe('Paid in full')
    expect(by.get('ZZ104')).toBe('Bill open since <2026-09-14>')
    expect(by.get('ZZ105')).toBe('Never invoiced, 90% complete')
  })
  it('names what the figures leave out', () => {
    expect(r.leftOut).toEqual({ crewHours: 40, crewWages: null, noCost: { jobs: 0, price: 0 }, noPrice: { jobs: 0, cost: 0 }, without: null, lost: [], neverInvoiced: 4000 })
  })
})

describe('the day jobs count from', () => {
  it('leaves off a job that started before it and counts the ones it left off', () => {
    const r = buildGcMarginReport({ jobs: MOCK_JOBS, fromYmd: '2026-06-01' })
    expect(r.all.jobs).toBe(3)
    expect(r.before).toBe(2)
    expect(r.all.price).toBe(30000)
  })
  it('counts a job that started on the day itself', () => {
    expect(buildGcMarginReport({ jobs: MOCK_JOBS, fromYmd: '2026-04-06' }).all.jobs).toBe(5)
    expect(buildGcMarginReport({ jobs: MOCK_JOBS, fromYmd: '2026-04-07' }).all.jobs).toBe(4)
  })
  it('counts every job with no day set, and leaves off and counts a job with no date at all', () => {
    const r = buildGcMarginReport({ jobs: [...MOCK_JOBS, job({ id: 'j9', number: 'ZZ109', price: 500, createdOn: null })], fromYmd: null })
    expect(r.all.jobs).toBe(5)
    expect(r.undated).toBe(1)
    expect(r.before).toBe(0)
  })
  it('reads the start from the bill, then the row, when nobody clocked', () => {
    const r = buildGcMarginReport({
      jobs: [
        job({ id: 'a', number: 'ZZ201', price: 100, firstBillOn: '2026-04-10', createdOn: '2026-03-01' }),
        job({ id: 'b', number: 'ZZ202', price: 100, createdOn: '2026-03-01' }),
      ],
      fromYmd: '2026-04-01',
    })
    expect(r.customer.lines.map((l) => [l.number, l.started?.by])).toEqual([['ZZ201', 'bill']])
    expect(r.before).toBe(1)
  })
})

describe('the corners', () => {
  it('counts a part paid job at its share of our cost', () => {
    const r = buildGcMarginReport({ jobs: [job({ id: 'a', number: 'ZZ301', price: 1000, subLabor: 300, parts: 300, paid: 500, invoiced: 1000, openBillOn: '2026-06-01' })] })
    expect(r.unpaid.lines[0]).toMatchObject({ unpaid: 500, ourCost: 300 })
    expect(r.atCost).toMatchObject({ lessUnpaid: 300, left: 100, marginPct: 10 })
    expect(r.inFull).toMatchObject({ lessUnpaid: 500, left: -100, marginPct: -10 })
    expect(unpaidRowWords(r)).toBe('One job with money unpaid')
  })
  it('never counts an overpaid job as owed money back', () => {
    const r = buildGcMarginReport({ jobs: [job({ id: 'a', number: 'ZZ302', price: 1000, parts: 100, paid: 1200, invoiced: 1000 })] })
    expect(r.all.unpaid).toBe(0)
    expect(r.unpaid.lines).toEqual([])
    expect(unpaidRowWords(r)).toBe('No job has money unpaid')
    expect(plainSentence(marginLeadWords(r))).toBe("Our margin on this GC's work is 90.0%. Nothing is unpaid. It meets the 20% we aim for.")
  })
  it('counts the jobs that lift or sink the margin, and the margin without them', () => {
    const r = buildGcMarginReport({
      jobs: [
        job({ id: 'a', number: 'ZZ401', price: 1000, subLabor: 400, parts: 200, paid: 1000, invoiced: 1000 }),
        job({ id: 'b', number: 'ZZ402', price: 500, paid: 500, invoiced: 500 }),
        job({ id: 'c', number: 'ZZ403', price: null, parts: 250 }),
      ],
    })
    expect(r.leftOut.noCost).toEqual({ jobs: 1, price: 500 })
    expect(r.leftOut.noPrice).toEqual({ jobs: 1, cost: 250 })
    expect(r.all.left).toBe(650)
    expect(r.leftOut.without).toEqual({ left: 400, marginPct: 40 })
    expect(standingWords(r.customer.lines.find((l) => l.number === 'ZZ403')!, String)).toBe('No price entered')
  })
  it('has no margin without the short jobs when every job is short a cost or a price', () => {
    // Finding 901: the page wrote a dash where this margin goes.
    const r = buildGcMarginReport({
      jobs: [
        job({ id: 'a', number: 'ZZ411', price: 500, paid: 500, invoiced: 500 }),
        job({ id: 'b', number: 'ZZ412', price: null, parts: 5 }),
      ],
    })
    expect(r.leftOut.noCost.jobs).toBe(1)
    expect(r.leftOut.noPrice).toEqual({ jobs: 1, cost: 5 })
    expect(r.leftOut.without).toEqual({ left: 0, marginPct: null })
    expect(NO_MARGIN_WITHOUT_WORDS).toBe('No job is left with a price, so there is no margin to show.')
    expect(NO_MARGIN_WITHOUT_WORDS).not.toMatch(/[—–]/)
  })
  it('says one short job as It and more as They', () => {
    expect(leftOutPullWords(1, 'sink')).toBe('It sinks the margin.')
    expect(leftOutPullWords(1, 'lift')).toBe('It lifts the margin.')
    expect(leftOutPullWords(2, 'sink')).toBe('They sink the margin.')
    expect(leftOutPullWords(3, 'lift')).toBe('They lift the margin.')
  })
  it('lists the jobs that lost money, largest loss first', () => {
    const r = buildGcMarginReport({
      jobs: [
        job({ id: 'a', number: 'ZZ501', price: 1000, subLabor: 900, parts: 300, paid: 1000, invoiced: 1000 }),
        job({ id: 'b', number: 'ZZ502', price: 1000, subLabor: 900, parts: 600, paid: 1000, invoiced: 1000 }),
      ],
    })
    expect(r.leftOut.lost).toEqual([
      { id: 'b', number: 'ZZ502', loss: 500 },
      { id: 'a', number: 'ZZ501', loss: 200 },
    ])
  })
  it('says a job in collections or marked uncollectible ahead of its bill', () => {
    const r = buildGcMarginReport({
      jobs: [
        job({ id: 'a', number: 'ZZ601', price: 1000, invoiced: 1000, openBillOn: '2026-05-01', inCollections: true }),
        job({ id: 'b', number: 'ZZ602', price: 900, invoiced: 900, openBillOn: '2026-05-01', uncollectible: true, inCollections: true }),
        job({ id: 'c', number: 'ZZ603', price: 800, invoiced: 300, paid: 300 }),
      ],
    })
    expect(r.customer.lines.map((l) => standingWords(l, String))).toEqual(['In collections', 'Marked uncollectible', 'Part of the price is not on a bill'])
    expect(r.leftOut.neverInvoiced).toBe(500)
  })
  it('adds cents without drift', () => {
    const r = buildGcMarginReport({ jobs: Array.from({ length: 30 }, (_, i) => job({ id: `x${i}`, number: `ZZ7${i}`, price: 0.1, parts: 0.03, paid: 0.1, invoiced: 0.1 })) })
    expect(r.all.price).toBe(3)
    expect(r.all.left).toBe(2.1)
    expect(r.appMarginPct).toBe(70)
  })
  it('has no margin when nothing is priced, and says so', () => {
    const r = buildGcMarginReport({ jobs: [job({ id: 'a', number: 'ZZ801', price: null, parts: 50 })] })
    expect(r.atCost.marginPct).toBeNull()
    expect(marginLeadWords(r)).toMatch(/no margin to show/)
    expect(marginLeadWords(buildGcMarginReport({ jobs: [] }))).toBe('No job counts yet.')
    expect(pctWords(null)).toBe('no margin yet')
    expect(marginPct(10, 0)).toBeNull()
  })
  it('falls back to the aim of 20 for an aim that is not a number', () => {
    expect(buildGcMarginReport({ jobs: MOCK_JOBS, aimPct: Number.NaN }).aimPct).toBe(20)
    expect(buildGcMarginReport({ jobs: MOCK_JOBS, aimPct: -5 }).aimPct).toBe(20)
    expect(buildGcMarginReport({ jobs: MOCK_JOBS, aimPct: 17.5 }).aimLeaves).toBe(17500)
  })
  it('says when one margin meets the aim and the other does not', () => {
    const r = buildGcMarginReport({ jobs: MOCK_JOBS, aimPct: 22 })
    // No bidding read: 30,000 less 6,000 is 24.0%, less 10,000 is 20.0%.
    expect(plainSentence(marginLeadWords(r))).toBe("Our margin on this GC's work is 24.0%, or 20.0% if the unpaid money is counted in full. The first meets the 22% we aim for. The second is under it.")
    expect(plainSentence(aimShortWords(r, money))).toBe('One margin meets it. The other is short by $2,000.00')
    expect(plainSentence(aimShortWords(buildGcMarginReport({ jobs: MOCK_JOBS, aimPct: 10 }), money))).toBe('Both margins meet it')
  })
  // Finding 1074: the tile read *The other is short by 200.00*, the amount with no dollar sign.
  it('writes the amounts with their dollar sign when no formatter is handed in', () => {
    expect(plainSentence(aimShortWords(buildGcMarginReport({ jobs: MOCK_JOBS, aimPct: 22 })))).toBe('One margin meets it. The other is short by $2,000.00')
    const both = aimShortWords(buildGcMarginReport({ jobs: MOCK_JOBS, aimPct: 30 }))
    expect(plainSentence(both)).toMatch(/^We are short by \$[\d,]+\.\d{2}( to \$[\d,]+\.\d{2})?$/)
  })
})

describe('bidding', () => {
  it('is left out of the bottom line when it was not read, and the small print says so', () => {
    const r = buildGcMarginReport({ jobs: MOCK_JOBS })
    expect(r.bidding).toBeNull()
    expect(r.measuredOnly).toBeNull()
    expect(r.atCost.left).toBe(24000)
    expect(marginNotCountedWords(r)).toMatch(/or the cost of bidding their work/)
  })
  it('stretches nothing when every bid has hours', () => {
    const b = marginBidding(bids(4, 'Plumbing', 'won', 2, 50, 0))
    expect(b).toMatchObject({ bids: 4, withHours: 4, wages: 200, estimate: null, counted: 200, countedIsEstimate: false })
  })
  it('has nothing to stretch from when no bid has hours', () => {
    const b = marginBidding(bids(3, 'Plumbing', 'open', 0, 0, 0))
    expect(b).toMatchObject({ bids: 3, withHours: 0, wages: 0, averagePerBid: null, estimate: null, counted: 0, countedIsEstimate: false })
  })
  it('gives a bid with no trade a row of its own, and never counts wages on a bid with no hours', () => {
    const b = marginBidding([
      { id: 'a', trade: '', outcome: 'open', hours: 0, wages: 99 },
      { id: 'b', trade: 'Plumbing', outcome: 'won', hours: 1, wages: 30 },
    ])
    expect(b?.wages).toBe(30)
    expect(b?.byTrade.map((t) => t.trade)).toEqual(['No trade set', 'Plumbing'])
  })
  it('names the outcomes', () => {
    expect([outcomeWords('won'), outcomeWords('lost'), outcomeWords('open')]).toEqual(['Won or started', 'Lost', 'No outcome recorded'])
  })
})

// The mock-up's crew (the card's call 3): 160 clocked hours and $4,000.00 of wages on the five jobs.
describe("our crew's wages, as their own line under the app's profit", () => {
  const CREW: Record<string, [number, number]> = { j1: [60, 1500], j2: [40, 1000], j3: [30, 750], j4: [20, 500], j5: [10, 250] }
  const jobs = MOCK_JOBS.map((j) => ({ ...j, crewHours: CREW[j.id]![0], crewWages: CREW[j.id]![1], crewHoursAtTodaysWage: j.id === 'j5' ? 10 : 0, crewHoursNoPay: 0 }))
  const r = buildGcMarginReport({ jobs, bids: MOCK_BIDS, fromYmd: MARGIN_FROM_DEFAULT_YMD, aimPct: MARGIN_AIM_DEFAULT_PCT })

  it('takes the wages off both margins whole, and leaves the unpaid line as it was', () => {
    expect(r.atCost).toEqual({ lessUnpaid: 6000, left: 15000, marginPct: 15, short: 5000 })
    expect(r.inFull).toEqual({ lessUnpaid: 10000, left: 11000, marginPct: 11, short: 9000 })
    expect(r.measuredOnly).toEqual({ wages: 2000, atCost: { left: 18000, marginPct: 18 }, inFull: { left: 14000, marginPct: 14 } })
  })
  it('keeps the old figure beside the new one', () => {
    expect(r.crew?.before).toEqual({ atCost: { left: 19000, marginPct: 19 }, inFull: { left: 15000, marginPct: 15 } })
    expect(plainSentence(marginBeforeCrewWords(r))).toBe("Both count our crew's wages on the jobs. Before the wages were counted they read 19.0% and 15.0%.")
    expect(marginNotCountedWords(r)).toBe('')
  })
  it('adds the hours and the wages, and the profit after them', () => {
    expect(r.crew).toMatchObject({ hours: 160, wages: 4000, left: 26000, marginPct: 26, hoursAtTodaysWage: 10, hoursNoPay: 0 })
    expect(r.all).toMatchObject({ left: 30000, crewHours: 160, crewWages: 4000 })
    expect(r.customer.totals).toMatchObject({ crewHours: 120, crewWages: 3000 })
  })
  it('lists each job with its profit before and after, largest wages first', () => {
    expect(r.crew?.lines.map((l) => [l.number, l.hours, l.wages, l.before, l.after])).toEqual([
      ['ZZ101', 60, 1500, 12000, 10500],
      ['ZZ102', 40, 1000, 9000, 8000],
      ['ZZ103', 30, 750, 5000, 4250],
      ['ZZ104', 20, 500, 2000, 1500],
      ['ZZ105', 10, 250, 2000, 1750],
    ])
  })
  it('says how many hours no pay report prices', () => {
    expect(plainSentence(crewPayGapWords({ hoursAtTodaysWage: 10, hoursNoPay: 0 }))).toBe("10.0 of the hours are on no pay report yet and cost the person's wage today.")
    expect(plainSentence(crewPayGapWords({ hoursAtTodaysWage: 0, hoursNoPay: 12.5 }))).toBe('12.5 of the hours have no pay on file. They are counted as hours and cost nothing here.')
    expect(crewPayGapWords({ hoursAtTodaysWage: 0, hoursNoPay: 0 })).toBe('')
  })
  it('counts no wage when pay was not read, and says so', () => {
    const unread = buildGcMarginReport({ jobs: MOCK_JOBS, bids: MOCK_BIDS, fromYmd: MARGIN_FROM_DEFAULT_YMD, aimPct: MARGIN_AIM_DEFAULT_PCT })
    expect(unread.crew).toBeNull()
    expect(unread.atCost.left).toBe(19000)
    expect(marginBeforeCrewWords(unread)).toBe('')
  })
  it('leaves a job that started too early out of the wages too', () => {
    const late = buildGcMarginReport({ jobs, fromYmd: '2026-06-01', aimPct: 20 })
    expect(late.crew?.wages).toBe(1500)
    expect(late.crew?.lines.map((l) => l.number)).toEqual(['ZZ103', 'ZZ104', 'ZZ105'])
  })
  it('says one margin when nothing is unpaid', () => {
    const paid = buildGcMarginReport({ jobs: [{ ...MOCK_JOBS[0]!, crewHours: 60, crewWages: 1500 }], aimPct: 20 })
    expect(plainSentence(marginBeforeCrewWords(paid))).toBe("It counts our crew's wages on the jobs. Before the wages were counted it read 30.0%.")
  })
})
