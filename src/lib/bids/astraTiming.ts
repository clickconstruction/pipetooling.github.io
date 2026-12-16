import { APP_CALENDAR_TZ } from '../../utils/dateUtils'
import type { AstraRow } from './astraFleet'

const clock = new Intl.DateTimeFormat('en-US', {
  timeZone: APP_CALENDAR_TZ, hour: 'numeric', minute: '2-digit', second: '2-digit',
})
const date = new Intl.DateTimeFormat('en-US', {
  timeZone: APP_CALENDAR_TZ, month: 'short', day: 'numeric', year: 'numeric',
})

export function elapsedTime(start: number, end: number) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return ''
  const s = Math.floor((end - start) / 1000)
  const m = Math.floor(s / 60)
  if (s < 1) return '<1s'
  if (m < 1) return s + 's'
  if (m < 60) return m + 'm' + (s % 60 ? ' ' + (s % 60) + 's' : '')
  return Math.floor(m / 60) + 'h' + (m % 60 ? ' ' + (m % 60) + 'm' : '')
}

// A completed draft spans the entire request, including queue and answer time.
// Live work and older servers report the current turn. Never time a draft from a heartbeat.
export function astraTiming(row: AstraRow, asOf: string) {
  const running = row.state === 'running'
  if (!running && row.state !== 'review' && row.state !== 'approved') return null
  const total = !running && !!row.requestedAt
  const start = Date.parse((total ? row.requestedAt : row.pickupAt) ?? '')
  const legacy = total && !row.pickupAt && row.state === 'review' ? row.legacyDraftAt : null
  const end = Date.parse(running ? asOf : row.completedAt ?? legacy ?? '')
  const elapsed = elapsedTime(start, end)
  if (!elapsed) return null
  const day = date.format(start)
  const finish = running ? '' : ' – ' + (day === date.format(end) ? '' : date.format(end) + ' ') + clock.format(end)
  const label = running ? 'Started ' : total ? 'Request to draft · ' : 'Latest turn · '
  const hint = label + day + ' ' + clock.format(start) + finish + ' CT'
  return { elapsed: total ? elapsed + ' elapsed' : elapsed, hint }
}
