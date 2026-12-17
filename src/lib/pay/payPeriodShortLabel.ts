import { isoWeekNumberFromGregorianYmd, ymdAddDays } from '../../utils/dateUtils'

/**
 * Pay History Ledger period label: M/D range without year, end month elided when it matches the
 * start (e.g. `6/21–27`, cross-month `6/28–7/4`), plus the ISO week number — anchored at
 * periodStart+4 (midweek) like the Draft Payroll print header — e.g. `6/21–27 (w26)`.
 */
export function ledgerPayPeriodShortLabel(periodStartYmd: string, periodEndYmd: string, includeWeek = true): string {
  const start = new Date(periodStartYmd + 'T12:00:00')
  const end = new Date(periodEndYmd + 'T12:00:00')
  const startLabel = `${start.getMonth() + 1}/${start.getDate()}`
  const endLabel = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear()
    ? `${end.getDate()}`
    : `${end.getMonth() + 1}/${end.getDate()}`
  if (!includeWeek) return `${startLabel}–${endLabel}`
  const weekNum = isoWeekNumberFromGregorianYmd(ymdAddDays(periodStartYmd, 4))
  return `${startLabel}–${endLabel}${weekNum === null ? '' : ` (w${weekNum})`}`
}

/** The pay week's number on the calendar, read at midweek like the label's own; '' when the day cannot be read. */
export function payWeekNumberWord(periodStartYmd: string): string {
  const w = isoWeekNumberFromGregorianYmd(ymdAddDays(periodStartYmd, 4))
  return w === null ? '' : `w${w}`
}
