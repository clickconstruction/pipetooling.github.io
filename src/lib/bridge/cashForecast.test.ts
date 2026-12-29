import { describe, expect, it } from 'vitest'
import { buildCashForecast, scheduleReceipt, upcomingFridays } from './cashForecast'

describe('buildCashForecast', () => {
  it('steps down on bills, up on receipts, drains daily, and finds the lowest point', () => {
    const f = buildCashForecast({
      todayYmd: '2026-09-03',
      daysAhead: 5,
      cashTodayUsd: 10_000,
      floorUsd: 5_000,
      dailyDrainUsd: 100,
      events: [
        { ymd: '2026-09-05', usd: 6_000, label: 'supply', kind: 'bill' },
        { ymd: '2026-09-07', usd: 8_000, label: 'draw', kind: 'receipt' },
        { ymd: '2026-09-01', usd: 500, label: 'overdue', kind: 'bill' }, // past → first forecast day
        { ymd: '2026-10-01', usd: 999, label: 'beyond window', kind: 'bill' },
      ],
    })
    expect(f.days.map((d) => d.cashUsd)).toEqual([9_500, 9_400, 3_300, 3_200, 11_100, 11_000])
    expect(f.lowest).toEqual({ ymd: '2026-09-06', offset: 3, cashUsd: 3_200 })
    expect(f.clearsFloor).toBe(false)
    expect(f.daysUnderFloor).toBe(2)
    expect(f.totalBillsUsd).toBe(6_500)
    expect(f.totalReceiptsUsd).toBe(8_000)
    expect(f.endUsd).toBe(11_000)
  })

  it('clears the floor when nothing dips under it', () => {
    const f = buildCashForecast({ todayYmd: '2026-09-03', daysAhead: 3, cashTodayUsd: 1_000, floorUsd: 500, events: [] })
    expect(f.clearsFloor).toBe(true)
    expect(f.lowest.cashUsd).toBe(1_000)
  })
})

describe('upcomingFridays', () => {
  it('lists the Fridays after today within the window', () => {
    // 2026-09-03 is a Thursday.
    expect(upcomingFridays('2026-09-03', 15)).toEqual(['2026-09-04', '2026-09-11', '2026-09-18'])
  })
})

describe('scheduleReceipt', () => {
  it('on-time stays put; recently late waits the grace window; very late is doubtful', () => {
    expect(scheduleReceipt('2026-09-10', '2026-09-03')).toEqual({ ymd: '2026-09-10', status: 'on-time' })
    expect(scheduleReceipt('2026-08-30', '2026-09-03')).toEqual({ ymd: '2026-09-17', status: 'late', daysLate: 4 })
    expect(scheduleReceipt('2026-09-03', '2026-09-03')).toEqual({ ymd: '2026-09-17', status: 'late', daysLate: 0 })
    expect(scheduleReceipt('2026-06-01', '2026-09-03')).toEqual({ ymd: null, status: 'doubtful', daysLate: 94 })
    expect(scheduleReceipt('2026-08-01', '2026-09-03', { graceDays: 7, doubtfulAfterDays: 30 })).toEqual({ ymd: null, status: 'doubtful', daysLate: 33 })
  })
})

it('sees a shortfall today before tomorrow’s receipt, net of credits and without another day of overhead', () => {
  const f = buildCashForecast({
    todayYmd: '2026-09-03', daysAhead: 1, cashTodayUsd: 100, floorUsd: 50, dailyDrainUsd: 5,
    events: [
      { kind: 'bill', ymd: '2026-09-03', label: 'Payroll', usd: 95 },
      { kind: 'bill', ymd: '2026-09-03', label: 'Supply credit', usd: -10 },
      { kind: 'receipt', ymd: '2026-09-04', label: 'Paid', usd: 100 },
    ],
  })
  expect(f.lowest).toEqual({ ymd: '2026-09-03', offset: 0, cashUsd: 15 })
  expect(f.totalBillsUsd).toBe(85)
  expect(f.endUsd).toBe(110)
})
