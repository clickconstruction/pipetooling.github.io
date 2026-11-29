import type { EstimatorUser } from '../types/bidWithBuilder'

export function normalizeBidDateInput(value: string | null | undefined): string {
  if (value == null || !String(value).trim()) return ''
  return String(value).slice(0, 10)
}

const DAY_MS = 86400000

/** A plain day as a count of days, or null for words that are no day. Never read as an instant: a day has no zone. */
function dayNumber(ymd: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(normalizeBidDateInput(ymd))
  if (!m) return null
  return Math.round(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / DAY_MS)
}

/**
 * Whole days from the sent day to today, both plain days: 0 for today, below zero for a day still to come, null
 * when either is no day. `todayYmd` is the company's today (`todayYmdInAppTz`), not the browser's.
 */
export function calendarDaysSinceSentDay(sentYmd: string, todayYmd: string): number | null {
  const sent = dayNumber(sentYmd)
  const today = dayNumber(todayYmd)
  return sent == null || today == null ? null : today - sent
}

/**
 * The line under **Bid Date Sent** (finding 559). A day still to come read *Sent 0 days ago*, since the count stopped
 * at zero. It now says the day is still to come and nothing of days ago, and today reads as today.
 */
export function sentDayLine(sentYmd: string, todayYmd: string): string {
  const days = calendarDaysSinceSentDay(sentYmd, todayYmd)
  if (days == null) return ''
  if (days < 0) return days === -1 ? 'This day is still to come. It is tomorrow.' : `This day is still to come. It is ${-days} days ahead.`
  if (days === 0) return 'Sent today.'
  return `Sent ${days} day${days === 1 ? '' : 's'} ago (by calendar date).`
}

export function bidAttestationDisplayName(
  users: EstimatorUser[],
  userId: string | null | undefined,
): string {
  if (!userId) return 'Unknown'
  const u = users.find((x) => x.id === userId)
  return (u?.name?.trim() || u?.email || userId).slice(0, 120)
}
