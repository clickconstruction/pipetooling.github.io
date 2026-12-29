import { describe, expect, it } from 'vitest'
import { paymentForecast } from './paymentForecast'

const day = (date: string) => date
const bill = (ymd: string, usd: number, label = 'Supply invoices due') => ({ ymd, usd, label })

describe('Payment forecast by sector', () => {
  it('shows the remainder of this pay week and the following Sunday through Saturday across New Year', () => {
    const p = paymentForecast(
      '2026-12-29',
      [
        bill('2026-12-29', 30),
        bill('2026-12-31', -10),
        bill('2027-01-01', 43.25, 'Payroll (estimated)'),
        bill('2027-01-02', 5),
        bill('2027-01-03', 20),
        bill('2027-01-08', 45, 'Payroll (estimated)'),
        bill('2027-01-09', 60, 'Sub labor owed'),
        bill('2027-01-10', 100),
      ],
      day,
    )
    expect(p.weeks).toEqual([
      { label: 'This week', dates: 'Dec 29 – Jan 2', total: 68.25, amounts: { supply: 25, payroll: 43.25, subs: 0, other: 0 } },
      { label: 'Next week', dates: 'Jan 3–9', total: 125, amounts: { supply: 20, payroll: 45, subs: 60, other: 0 } },
    ])
    expect(p.rolling.map((r) => r.total)).toEqual([88.25, 205])
    expect(p.due.map((r) => r.usd)).toEqual([88.25, 205, 0, 0])
  })

  it('distinguishes the last day of a week, the next week, and a subcontractor projection beyond day 14', () => {
    const p = paymentForecast(
      '2026-10-10',
      [
        bill('2026-10-09', 500),
        bill('2026-10-10', -5),
        bill('2026-10-11', 10, 'Other cost'),
        bill('2026-10-17', 2),
        bill('2026-10-23', 3),
        bill('2026-10-24', 55, 'Sub labor owed'),
      ],
      day,
    )
    expect(p.weeks[0]).toMatchObject({ dates: '2026-10-10', total: -5 })
    expect(p.weeks[1]).toMatchObject({ total: 12, amounts: { other: 10 } })
    expect(p.due.map((r) => r.usd)).toEqual([5, 5, 55, 0])
    expect(p.subDate).toBe('2026-10-24')
    expect(p.weeks.every((r) => r.amounts.subs === 0)).toBe(true)
  })

  it('keeps empty weeks visible and has no projected date without subcontractor bills', () => {
    const p = paymentForecast('2026-10-11', [], day)
    expect(p.weeks.map((r) => r.total)).toEqual([0, 0])
    expect(p.weeks.map((r) => r.dates)).toEqual(p.rolling.map((r) => r.dates))
    expect(p.subDate).toBeNull()
  })
})
