import { formatWorkDateYmdMonthDayShort, ymdAddDays } from '../../utils/dateUtils'

export type JobRow = {
  id: string
  name: string
  number: string
  address: string
  customer: string | null
  active: boolean
  working: boolean
}
export type Access = { revision: string; entrance: string; until: string }
export type Summary = {
  active: boolean
  today: string
  access: Access | null
  estimators?: Array<{ id: string; name: string; until: string | null }>
}
export type Detail = JobRow &
  Summary & {
    service: string | null
    contact: string | null
    manager: string | null
    bid: string | null
    estimate: number | null
    nextDay: string | null
    nextTime: string | null
    people: Array<{ id: string; name: string; assigned: boolean; planned: boolean; last: string | null }>
    notes: Array<{ id: string; name: string | null; stamp: string; body: string }>
  }
export const dayLabel = formatWorkDateYmdMonthDayShort
export const entrances = ['Side door', 'Front door', 'Gate', 'Lockbox', 'Garage', 'Other entrance']
export function expiry(today: string, next?: string | null) {
  const last = ymdAddDays(today, 6)
  return { last, suggested: next && next >= today && next <= last ? next : today }
}
export function jobLabel(j: JobRow) {
  const n = j.number?.trim()
  return !n ? 'Job' : /^[a-z]/i.test(n) ? n : 'J' + n
}
export function looksLikeCode(body: string) {
  return /\b(pin|password|passcode|keypad|combination|lock\s?box|(door|gate|alarm|entry|access)\s*code)\b|\b(\d[ *#-]?){4,}/i.test(
    body,
  )
}
export function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toUpperCase()
}
export type Change =
  | { action: 'post'; body: string }
  | { action: 'save'; value: string; entrance: string; until: string; revision: string | null }
  | { action: 'remove'; revision: string }
  | { action: 'assign' | 'revoke'; estimator: string }
export const jobUrl = (job: string) => '/estimator-jobs?job=' + encodeURIComponent(job)
