export { isOwnerOrDev as canReadCallLog } from '../gc/access'
import { APP_CALENDAR_TZ, startOfYmdInAppTzMs, ymdAddDays } from '../../utils/dateUtils'

export interface CallRecord {
  id: string
  at: string
  name: string
  phone: string | null
  contact_id: string
  direction: 'in' | 'out'
  channel: 'call' | 'missed' | 'voicemail'
  handler: string
  mailbox: string | null
  manual: boolean
  seconds: number | null
  job: string
  job_id: string | null
}
export interface CallFilters {
  q: string
  direction: string
  line: string
  kind: string
  start: string
  end: string
}
export const initialFilters: CallFilters = { q: '', direction: '', line: '', kind: '', start: '', end: '' }
export function logParams(filters: CallFilters, after?: Pick<CallRecord, 'at' | 'id'>) {
  const { q, direction, line, kind, start, end } = filters
  const midnight = (day: string) => new Date(startOfYmdInAppTzMs(day)).toISOString()
  return {
    q: q.trim(),
    direction: direction || null,
    line: line || null,
    kind: kind || null,
    since: start ? midnight(start) : null,
    before: end ? midnight(ymdAddDays(end, 1)) : null,
    at: after?.at ?? null,
    id: after?.id ?? null,
  }
}
const stamp = new Intl.DateTimeFormat('en-US', {
  timeZone: APP_CALENDAR_TZ,
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
})
export const phoneTime = (at: string) => stamp.format(new Date(at))
export function callLength(seconds: number | null) {
  if (seconds == null) return 'Duration unknown'
  return Math.floor(seconds / 60) + 'm ' + (seconds % 60) + 's'
}
export function callbackAge(at: string, now: number) {
  const min = Math.max(0, Math.floor((now - Date.parse(at)) / 60000))
  if (min < 60) return min + ' min'
  return min < 1440 ? Math.floor(min / 60) + 'h ' + (min % 60) + 'm' : Math.floor(min / 1440) + 'd ' + Math.floor((min % 1440) / 60) + 'h'
}
export type Task = {
  id: string
  contact_id: string
  what: string
  name: string
  job: string | null
  number: string
  made_at: string
  step_key: string | null
  owner: string | null
  requester: string | null
  job_id: string | null
  due_on: string
}
export type Failed = { id: string; contact_id: string; name: string; at: string; mailbox: string | null }
export type Attention = {
  tasks: Task[]
  failed: Failed[]
  week?: { missed: number; outgoing: number; returned: number; team: string | null; bids: string | null } | null
}
export type FieldStatus = 'ready' | 'pending' | 'called' | 'closed' | 'unavailable'
export function reviewHref(contact: string, id?: string) {
  return '/messages?thread=' + encodeURIComponent(contact) + (id ? '&at=' + encodeURIComponent(id) : '')
}
// Only an actual request from the customer is eligible. The office edits and approves it.
export function callSuggestion(words: string | null | undefined) {
  const match = words
    ?.split(/\n|(?<=[.!?])\s+/)
    .find((s) => /\b(?:please (?:call|text|send)|can you (?:call|text|send)|call me back|text me when)\b/i.test(s))
  if (!match) return null
  const quote = match.trim().slice(0, 240)
  return { quote, what: quote.replace(/^[^:]{1,50}:\s*/, '').slice(0, 120) }
}
