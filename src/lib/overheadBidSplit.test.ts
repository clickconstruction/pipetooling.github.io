import { describe, expect, it } from 'vitest'
import type { BidHoursRow } from './bids/bidHours'
import type { OverheadDailyBuildResult, OverheadSessionDetailLine } from './overheadDailyLabor'
import type { OverheadPoolTrend } from './overheadPoolTrend'
import type { ManHoursEntry } from './manHours/manHoursByPeriod'
import { isOverheadSplitLine, moveSplitInLines, moveSplitInManHours, moveSplitInPoolTrend, moveSplitOntoBids, OVERHEAD_BID_SPLIT_NOTE, splitSessionRead } from './overheadBidSplit'

const DAY = '2026-12-01'

/** Every made-up session and whose it is. */
const WHOSE = new Map<string, string>([
  ['s1', 'u-dana'],
  ['s2', 'u-dana'],
  ['k1', 'u-kim'],
  ['k2', 'u-kim'],
])

function office(sessionId: string, hours: number, wage: number | null, more: Partial<OverheadSessionDetailLine> = {}): OverheadSessionDetailLine {
  return {
    sessionId,
    workDate: DAY,
    userName: WHOSE.get(sessionId) === 'u-dana' ? 'Dana Whitlock' : 'Kim Reyes',
    bucket: 'office',
    hours,
    laborUsd: wage == null ? 0 : hours * wage,
    missingWage: wage == null,
    jobLedgerId: 'office-job',
    bidId: null,
    notes: null,
    approved: true,
    wageUsdPerHour: wage,
    ...more,
  }
}

function split(userId: string, bidId: string, seconds: number, more: Partial<BidHoursRow> = {}): BidHoursRow {
  return { kind: 'split', bidId, userId, personId: null, personName: 'x', workDate: DAY, seconds, basis: 'timed', ...more }
}

function labor(lines: OverheadSessionDetailLine[]): OverheadDailyBuildResult {
  const officeUsd = lines.filter((l) => l.bucket === 'office').reduce((s, l) => s + l.laborUsd, 0)
  const bidUsd = lines.filter((l) => l.bucket === 'bid').reduce((s, l) => s + l.laborUsd, 0)
  return {
    byDay: [{ work_date: DAY, officeLaborUsd: officeUsd, bidLaborUsd: bidUsd, totalUsd: officeUsd + bidUsd, laborHours: lines.reduce((s, l) => s + l.hours, 0) }],
    detailByDay: new Map([[DAY, lines]]),
  }
}

const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0)

describe('moveSplitOntoBids', () => {
  it('moves the made-up day under its bids and leaves the day total and hours as they were', () => {
    // Dana, 8 hours on the office job at 40 an hour. The split gave 3 h 32, 3 h 39, 10 min and 15 min: 24 min stay.
    const before = labor([office('s1', 4, 40), office('s2', 4, 40)])
    const after = moveSplitOntoBids(before, [split('u-dana', 'b412', 12750), split('u-dana', 'b431', 13137), split('u-dana', 'b398', 600), split('u-dana', 'b420', 900)], WHOSE)
    const day = after.byDay[0]!
    expect(day.totalUsd).toBe(320)
    expect(day.laborHours).toBe(8)
    expect(day.officeLaborUsd + day.bidLaborUsd).toBeCloseTo(320, 9)
    const lines = after.detailByDay.get(DAY)!
    const bids = lines.filter((l) => l.bucket === 'bid')
    expect(bids.map((l) => l.bidId)).toEqual(['b398', 'b412', 'b420', 'b431'])
    expect(bids.every((l) => isOverheadSplitLine(l) && l.notes === OVERHEAD_BID_SPLIT_NOTE && l.userName === 'Dana Whitlock')).toBe(true)
    expect(bids.find((l) => l.bidId === 'b412')!.hours).toBeCloseTo(12750 / 3600, 9)
    expect(bids.find((l) => l.bidId === 'b412')!.laborUsd).toBeCloseTo((12750 / 3600) * 40, 9)
    expect(bids.find((l) => l.bidId === 'b412')!.wageUsdPerHour).toBeCloseTo(40, 9)
    // What stays as office time is the 24 minutes the split left as overhead.
    const officeLeft = lines.filter((l) => l.bucket === 'office')
    expect(officeLeft.every((l) => !isOverheadSplitLine(l))).toBe(true)
    expect(sum(officeLeft.map((l) => l.hours))).toBeCloseTo(8 - 27387 / 3600, 9)
    expect(day.bidLaborUsd).toBeCloseTo((27387 / 3600) * 40, 9)
    expect(sum(lines.map((l) => l.hours))).toBeCloseTo(8, 9)
  })

  it('cuts a split that asks for more than the office lines hold, each bid by its share', () => {
    // Two hours on the office job in Overhead; the split, which also counts time on no job, asks for three.
    const after = moveSplitOntoBids(labor([office('k1', 2, 30)]), [split('u-kim', 'b1', 7200), split('u-kim', 'b2', 3600)], WHOSE)
    const lines = after.detailByDay.get(DAY)!
    expect(lines.filter((l) => l.bucket === 'office')).toEqual([])
    expect(lines.find((l) => l.bidId === 'b1')!.hours).toBeCloseTo(4 / 3, 9)
    expect(lines.find((l) => l.bidId === 'b2')!.hours).toBeCloseTo(2 / 3, 9)
    expect(after.byDay[0]!.officeLaborUsd).toBeCloseTo(0, 9)
    expect(after.byDay[0]!.bidLaborUsd).toBeCloseTo(60, 9)
    expect(after.byDay[0]!.totalUsd).toBe(60)
  })

  it('leaves alone a person with no split, a session clocked onto a bid, and a session nobody named', () => {
    const clockedOnBid = office('k2', 1, 30, { bucket: 'bid', bidId: 'b9', jobLedgerId: null })
    const unnamed = office('zz', 2, 40)
    const before = labor([office('s1', 3, 40), office('k1', 2, 30), clockedOnBid, unnamed])
    const after = moveSplitOntoBids(before, [split('u-dana', 'b1', 3600), split('u-nobody', 'b1', 3600), split('u-kim', 'b1', 3600, { workDate: '2026-12-02' })], WHOSE)
    const lines = after.detailByDay.get(DAY)!
    expect(lines.find((l) => l.sessionId === 'k1')).toEqual(before.detailByDay.get(DAY)![1])
    expect(lines.find((l) => l.sessionId === 'k2')).toEqual(clockedOnBid)
    expect(lines.find((l) => l.sessionId === 'zz')).toEqual(unnamed)
    expect(lines.find((l) => l.sessionId === 's1')!.hours).toBeCloseTo(2, 9)
    expect(lines.filter(isOverheadSplitLine).map((l) => `${l.bidId} ${l.hours}`)).toEqual(['b1 1'])
  })

  it('reads only split rows that name a login, and hands back the same object when nothing moves', () => {
    const before = labor([office('s1', 3, 40)])
    expect(moveSplitOntoBids(before, [], WHOSE)).toBe(before)
    expect(moveSplitOntoBids(before, [split('u-dana', 'b1', 3600)], new Map())).toBe(before)
    expect(moveSplitOntoBids(before, [split('u-dana', 'b1', 3600, { kind: 'clocked', basis: 'clocked' }), split('u-dana', 'b1', 3600, { userId: null })], WHOSE)).toBe(before)
    expect(moveSplitOntoBids(before, [split('u-kim', 'b1', 3600)], WHOSE)).toBe(before)
  })

  it('moves the hours of a person with no wage on file, with no dollars and the mark kept', () => {
    const after = moveSplitOntoBids(labor([office('k1', 2, null)]), [split('u-kim', 'b1', 3600)], WHOSE)
    const moved = after.detailByDay.get(DAY)!.find(isOverheadSplitLine)!
    expect(moved.hours).toBeCloseTo(1, 9)
    expect(moved.laborUsd).toBe(0)
    expect(moved.missingWage).toBe(true)
    expect(moved.wageUsdPerHour).toBeNull()
  })
})

describe('moveSplitInLines', () => {
  it('moves lines of many days and says what moved on each', () => {
    const next = '2026-12-02'
    const lines = [office('s1', 4, 40), office('s2', 4, 40, { workDate: next }), office('k1', 2, 30)]
    const out = moveSplitInLines(lines, [split('u-dana', 'b1', 1800), split('u-dana', 'b1', 1800), split('u-dana', 'b2', 7200, { workDate: next })], WHOSE)
    expect([...out.movedUsdByDay.entries()].map(([d, usd]) => `${d} ${usd.toFixed(2)}`)).toEqual([`${DAY} 40.00`, `${next} 80.00`])
    // A bid seen on two rows of a day is one line.
    expect(out.lines.filter(isOverheadSplitLine).map((l) => `${l.workDate} ${l.bidId} ${l.hours}`)).toEqual([`${DAY} b1 1`, `${next} b2 2`])
    expect(sum(out.lines.map((l) => l.hours))).toBeCloseTo(10, 9)
    expect(sum(out.lines.map((l) => l.laborUsd))).toBeCloseTo(380, 9)
  })

  it('hands the lines back with nothing moved where no split or no session is named', () => {
    const lines = [office('s1', 4, 40)]
    expect(moveSplitInLines(lines, [], WHOSE)).toEqual({ lines, movedUsdByDay: new Map() })
    expect(moveSplitInLines(lines, [split('u-dana', 'b1', 1800)], new Map())).toEqual({ lines, movedUsdByDay: new Map() })
  })
})

describe('moveSplitInPoolTrend', () => {
  const trend: OverheadPoolTrend = {
    days: [
      { ymd: DAY, officeLaborUsd: 320, bidLaborUsd: 10, officePartsUsd: 5, totalUsd: 335, trailing7AvgUsd: 335 },
      { ymd: '2026-12-02', officeLaborUsd: 20, bidLaborUsd: 0, officePartsUsd: 0, totalUsd: 20, trailing7AvgUsd: 177.5 },
    ],
    totals: { officeLaborUsd: 340, bidLaborUsd: 10, officePartsUsd: 5, totalUsd: 355 },
    compareDays: 30,
    recentAvgDailyUsd: 177.5,
    priorAvgDailyUsd: 0,
    deltaPct: null,
    direction: 'flat',
  }

  it('puts the moved dollars under bid labor and leaves every total, average and direction', () => {
    const out = moveSplitInPoolTrend(trend, new Map([[DAY, 300], ['2026-12-02', 50], ['2026-11-01', 9]]))
    expect(out.days[0]).toEqual({ ...trend.days[0], officeLaborUsd: 20, bidLaborUsd: 310 })
    // Never more than the day's office labor.
    expect(out.days[1]).toEqual({ ...trend.days[1], officeLaborUsd: 0, bidLaborUsd: 20 })
    expect(out.totals).toEqual({ officeLaborUsd: 20, bidLaborUsd: 330, officePartsUsd: 5, totalUsd: 355 })
    expect(out.direction).toBe('flat')
    expect(out.recentAvgDailyUsd).toBe(177.5)
  })

  it('hands the same trend back where nothing moved', () => {
    expect(moveSplitInPoolTrend(trend, new Map())).toBe(trend)
    expect(moveSplitInPoolTrend(trend, new Map([['2026-11-01', 9]]))).toBe(trend)
  })
})

describe('splitSessionRead', () => {
  it('names the split people and the first day, and nothing where the split names nobody', () => {
    expect(splitSessionRead([split('u-kim', 'b1', 60, { workDate: '2026-12-03' }), split('u-dana', 'b1', 60), split('u-kim', 'b2', 60)])).toEqual({ userIds: ['u-dana', 'u-kim'], fromYmd: DAY })
    expect(splitSessionRead([])).toBeNull()
    expect(splitSessionRead([split('u-kim', 'b1', 60, { kind: 'clocked', basis: 'clocked' }), split('u-kim', 'b1', 60, { userId: null })])).toBeNull()
  })
})

describe('isOverheadSplitLine', () => {
  it('knows a moved line by its id, on a detail line and on a cell line', () => {
    expect(isOverheadSplitLine({ sessionId: 'split:u:2026-12-01:b1' })).toBe(true)
    expect(isOverheadSplitLine({ id: 'split:u:2026-12-01:b1' })).toBe(true)
    expect(isOverheadSplitLine({ sessionId: '6f1c0e3a-0000-4000-8000-000000000001' })).toBe(false)
    expect(isOverheadSplitLine({})).toBe(false)
  })
})

describe('moveSplitInManHours', () => {
  const entry = (userId: string, side: ManHoursEntry['side'], hours: number, more: Partial<ManHoursEntry> = {}): ManHoursEntry => ({ workDate: DAY, userId, side, hours, pending: false, ...more })
  const hoursOf = (entries: ManHoursEntry[], side: ManHoursEntry['side'], pending?: boolean): number =>
    entries.filter((e) => e.side === side && (pending == null || e.pending === pending)).reduce((s, e) => s + e.hours, 0)

  it('moves the split from the office side to the bid side and keeps the total', () => {
    const entries = [entry('u-dana', 'office', 6), entry('u-dana', 'office', 2), entry('u-dana', 'field', 1), entry('u-kim', 'office', 8)]
    // 3 h 30 and 30 min of the day's 8 office hours.
    const out = moveSplitInManHours(entries, [split('u-dana', 'b412', 12600), split('u-dana', 'b398', 1800)])
    expect(hoursOf(out, 'office')).toBeCloseTo(12, 9)
    expect(hoursOf(out, 'bid')).toBeCloseTo(4, 9)
    expect(hoursOf(out, 'field')).toBe(1)
    expect(out.reduce((s, e) => s + e.hours, 0)).toBeCloseTo(17, 9)
    // Kim kept no bids, so her entry is the one handed in.
    expect(out).toContain(entries[3])
  })

  it('never moves more than the day\'s office hours, and leaves time on no job where it is', () => {
    const entries = [entry('u-dana', 'office', 1), entry('u-dana', 'unassigned', 5)]
    const out = moveSplitInManHours(entries, [split('u-dana', 'b412', 4 * 3600)])
    expect(hoursOf(out, 'office')).toBe(0)
    expect(hoursOf(out, 'bid')).toBe(1)
    expect(hoursOf(out, 'unassigned')).toBe(5)
  })

  it('keeps each hour\'s waiting mark', () => {
    const entries = [entry('u-dana', 'office', 4), entry('u-dana', 'office', 4, { pending: true })]
    const out = moveSplitInManHours(entries, [split('u-dana', 'b412', 2 * 3600)])
    expect(hoursOf(out, 'bid', true)).toBeCloseTo(1, 9)
    expect(hoursOf(out, 'bid', false)).toBeCloseTo(1, 9)
    expect(hoursOf(out, 'office', true)).toBeCloseTo(3, 9)
  })

  it('moves nothing on another day, for a clocked line or with no split', () => {
    const entries = [entry('u-dana', 'office', 8)]
    expect(moveSplitInManHours(entries, [])).toEqual(entries)
    expect(moveSplitInManHours(entries, [split('u-dana', 'b412', 3600, { workDate: '2026-12-02' })])).toEqual(entries)
    expect(moveSplitInManHours(entries, [split('u-dana', 'b412', 3600, { kind: 'clocked', basis: 'clocked' })])).toEqual(entries)
  })
})
