import { companyWeekStartSundayContaining, ymdAddDays } from '../utils/dateUtils'
import { smsHref } from './people/hoursStatementSigning'
import { schedulePreviewDateLabel } from './scheduleSharePreview'

export type ScheduleTextView = 'personal' | 'dispatch'

/** Only calendar dates round-trip. Bad or partial dates must not silently share another day. */
export function scheduleTextDay(value: string | null): string | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value) || ymdAddDays(value, 0) !== value) return undefined
  return value
}

/**
 * A protected app URL, always opened as the recipient. Never include a board snapshot,
 * user id, phone number or anything from the sender's current URL beyond its origin.
 */
export function scheduleTextDraft(origin: string, day: string, view: ScheduleTextView) {
  if (!scheduleTextDay(day)) return null
  const week = companyWeekStartSundayContaining(day)
  if (!week) return null
  const personal = view === 'personal'
  const path = personal ? `/job-mode/schedule?day=${day}` : `/schedule-dispatch?week=${week}&day=${day}&hubTab=day`
  const title = personal ? 'Your schedule' : 'Dispatch schedule'
  const body = `${title} for ${schedulePreviewDateLabel(day)}. Sign in to view it:\n${new URL(path, origin).href}`
  // The recipient is chosen in the messaging app. Never prefill an email recipient's private number.
  return { body, href: smsHref('', body) }
}
