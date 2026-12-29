import { ymdAddDays } from '../../utils/dateUtils'
import { formatPayWeekLabel, payWeekContaining } from '../payWeekAnchor'

type Bill = { label: string; usd: number }
type ScheduledBill = Bill & { ymd: string; reserve?: boolean }

/** The cash waterfall and Money owed consume the same scheduled events. Classify once per
 * bill and retain unfamiliar payments so a new source cannot vanish from a weekly total. */
function billSector(label: string) {
  if (/supply/i.test(label)) return 'supply'
  if (/payroll/i.test(label)) return 'payroll'
  if (/sub labor/i.test(label)) return 'subs'
  return 'other'
}

export function forecastAmounts(bills: readonly Bill[]) {
  const amounts = { supply: 0, payroll: 0, subs: 0, other: 0 }
  for (const bill of bills) amounts[billSector(bill.label)] += bill.usd
  return amounts
}

/** A pay week ends Saturday. The existing rolling horizon instead includes today and
 * the next 13 days. Neither one moves a payment to fit a reporting period. */
export function paymentForecast(today: string, bills: readonly ScheduledBill[], dayLabel: (ymd: string) => string) {
  const period = (label: string, start: string, end?: string) => {
    const amounts = forecastAmounts(bills.filter((bill) => bill.ymd >= start && (!end || bill.ymd <= end)))
    const total = amounts.supply + amounts.payroll + amounts.subs + amounts.other
    return { label, dates: !end || start === end ? dayLabel(start) : formatPayWeekLabel({ start, end }), amounts, total }
  }
  const saturday = payWeekContaining(today).end
  const weeks = [period('This week', today, saturday), period('Next week', ymdAddDays(saturday, 1), ymdAddDays(saturday, 7))]
  const rolling = [period('Next 7 days', today, ymdAddDays(today, 6)), period('Days 8–14', ymdAddDays(today, 7), ymdAddDays(today, 13))]
  const horizon = [...rolling, period('Weeks 3–4', ymdAddDays(today, 14), ymdAddDays(today, 27)), period('Later', ymdAddDays(today, 28))]
  const max = Math.max(1, ...horizon.map((p) => p.total))
  const due = horizon.map((p) => ({ label: p.label, usd: p.total, w: Math.max(0, Math.round((p.total / max) * 100)), fill: 'grey' as const }))
  const sub = bills
    .filter((bill) => billSector(bill.label) === 'subs' && bill.usd > 0 && bill.ymd >= today)
    .sort((a, b) => a.ymd.localeCompare(b.ymd))[0]
  const reserved = bills.filter((b) => b.reserve && b.ymd === today)
  const reservedTotal = reserved.reduce((sum, b) => sum + b.usd, 0)
  const rollingDates = { start: today, end: ymdAddDays(today, 13) }
  const weekDates = { start: today, end: ymdAddDays(saturday, 7) }
  return { weeks, rolling, due, reserved, reservedTotal, rollingDates, weekDates, subDate: sub ? dayLabel(sub.ymd) : null }
}
