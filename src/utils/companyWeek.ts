import { companyWeekStartSundayContaining, denverCalendarDayKey, ymdAddDays } from './dateUtils'

/**
 * The company's week, Sunday to Saturday, that holds an instant (`APP_CALENDAR_TZ`). The device's
 * own calendar plays no part: late on the company's Saturday a device to the east is already in
 * its Sunday, and a week started from `new Date()` there is next week (run 23, finding 900).
 *
 * It answers what `getDefaultWeekRange()` answers for this moment, for any moment, so a test can
 * name the hour. It lives apart from `dateUtils.ts`, which nearly every test imports.
 */
export function companyWeekRangeAt(ms: number): { start: string; end: string } {
  const today = denverCalendarDayKey(ms)
  const start = companyWeekStartSundayContaining(today) ?? today
  return { start, end: ymdAddDays(start, 6) }
}
