import { describe, expect, it } from 'vitest'
import { marginBidOutcome, marginBidRows, marginBidYmd, marginBidsWithoutZz, type MarginLedgerBid } from './gcMarginBids'
import { crewWagesByBid } from './gcMarginCrew'

// Every bid, person, hour and wage here is made up.

const bid = (id: string, over: Partial<MarginLedgerBid> = {}): MarginLedgerBid => ({ id, project_name: 'Made-up bid', outcome: null, bid_date_sent: '2026-05-01', created_at: '2026-04-20T15:00:00Z', trade: 'Plumbing', ...over })
const crew = (hours: number, wages: number) => ({ hours, wages, hoursAtTodaysWage: 0, hoursNoPay: 0 })

describe("a GC's bids as the report's rows", () => {
  it('reads a bid that became a job as won, a lost one as lost, and every other as no outcome', () => {
    expect(marginBidOutcome('won')).toBe('won')
    expect(marginBidOutcome('started_or_complete')).toBe('won')
    expect(marginBidOutcome('lost')).toBe('lost')
    expect(marginBidOutcome('sent')).toBe('open')
    expect(marginBidOutcome(null)).toBe('open')
  })
  it('dates a bid by the day it was sent, else the day its row was made', () => {
    expect(marginBidYmd(bid('a'))).toBe('2026-05-01')
    expect(marginBidYmd(bid('a', { bid_date_sent: null }))).toBe('2026-04-20')
    expect(marginBidYmd(bid('a', { bid_date_sent: null, created_at: null }))).toBeNull()
  })
  it('counts bids from the day jobs count from, and leaves off a bid with no date', () => {
    const rows = marginBidRows([bid('a'), bid('b', { bid_date_sent: '2026-02-01' }), bid('c', { bid_date_sent: null, created_at: null })], new Map([['a', crew(10, 250)]]), '2026-04-01')
    expect(rows).toEqual([{ id: 'a', trade: 'Plumbing', outcome: 'open', hours: 10, wages: 250 }])
    expect(marginBidRows([bid('a'), bid('b', { bid_date_sent: '2026-02-01' })], new Map(), null).map((r) => r.id)).toEqual(['a', 'b'])
  })
  it('gives a bid nobody clocked on no hours and no wages, and names a missing trade', () => {
    expect(marginBidRows([bid('a', { trade: null })], new Map(), null)).toEqual([{ id: 'a', trade: 'Trade not set', outcome: 'open', hours: 0, wages: 0 }])
  })
  it('hides ZZ test bids from a reader who hides them', () => {
    const bids = [bid('a'), bid('z', { project_name: 'ZZ Test bid' })]
    expect(marginBidsWithoutZz(bids, 'Made-up Builders', true).map((b) => b.id)).toEqual(['a'])
    expect(marginBidsWithoutZz(bids, 'Made-up Builders', false).map((b) => b.id)).toEqual(['a', 'z'])
    expect(marginBidsWithoutZz(bids, 'ZZ Test Builders', true)).toEqual([])
  })
})

describe("a bid's hours at the pay of the day", () => {
  it("splits a person's bidding day over its bids by percent and costs it at that day's pay", () => {
    const out = crewWagesByBid({
      bidIds: ['a', 'b'],
      crewRows: [{ work_date: '2026-05-04', person_name: 'Made-up Pat', person_id: 'p1', bid_assignments: [{ bid_id: 'a', pct: 25 }, { bid_id: 'elsewhere', pct: 75 }] }],
      hoursRows: [{ work_date: '2026-05-04', person_name: 'Made-up Pat', person_id: 'p1', hours: 8 }],
      config: { 'id:p1': { hourly_wage: 40, is_salary: false } },
      payDays: [{ work_date: '2026-05-04', person_name: 'Made-up Pat', person_id: 'p1', rate_at_time: 30, job_rate: null }],
    })
    expect(out.get('a')).toEqual({ hours: 2, wages: 60, hoursAtTodaysWage: 0, hoursNoPay: 0 })
    expect(out.get('b')).toEqual({ hours: 0, wages: 0, hoursAtTodaysWage: 0, hoursNoPay: 0 })
  })
})
