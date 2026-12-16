/**
 * The GC desk's change orders, as rows that join the list on a job and on a Development page (punch list #491,
 * PR 6, call 2). A GC desk change order is a different contract with a different party, the owner on a job where
 * we are the GC, and it is finished on its own desk. So a row here is read only: its number, what changed, where
 * it stands, its days, and a door to the GC desk. Nothing here sums into a contract's price.
 *
 * The amount shows to the GC money team alone, as it does on the GC desk (`gc_money_team()`): they read the table
 * `gc_change_orders`. The rest of the GC office reads the view `gc_change_orders_office`, which carries no money.
 * Anyone else reads no row, by the database's own policies.
 */
import { val } from '../valuesInPlace'
import { formatWorkDateYmdMonthDayShort, todayYmdInAppTz, ymdDaysBetween } from '../../utils/dateUtils'
import type { UserRole } from '../../types/userRole'
import { canOpenGcProjects, canSeeGcMoney } from '../gc/access'
import { changeOrdersHref } from '../gc/changeOrdersLink'
import { gcProjectHref } from '../gc/links'
import { changeOrderDaysWords } from './contractChangeOrders'

/**
 * The reader's place on the GC desk: `money` reads its change orders with their price, `office` reads them
 * without, and null reads none. The client's copy of the database's two teams (`../gc/access`).
 */
export type GcDeskSeat = 'money' | 'office'

export function gcDeskSeatFor(role: UserRole | null | undefined): GcDeskSeat | null {
  if (!canOpenGcProjects(role)) return null
  return canSeeGcMoney(role) ? 'money' : 'office'
}

/** The GC project a job bills, as the read hands it. */
export type GcDeskProject = { id: string; billing_job_id: string | null }

/** One change order as either read hands it: the money team's table row, or the office view's row with no `price`. */
export type GcDeskChangeOrderRow = {
  id: string | null
  project_id: string | null
  number: number | null
  description: string | null
  status: string | null
  sent_on: string | null
  answered_on: string | null
  days: number | null
  /** The customer's price in dollars. Absent on the office view's row. */
  price?: number | string | null
}

export type GcDeskChangeOrderState = 'draft' | 'sent' | 'signed' | 'declined'

/** The tone of a row's state chip: amber is the GC desk's move, blue is the customer's, green is done, red is stopped. */
export type GcDeskChangeOrderTone = 'ours' | 'theirs' | 'done' | 'dead'

export type GcDeskChangeOrderLine = {
  key: string
  projectId: string
  /** The job the GC project bills. */
  jobId: string
  number: number
  /** What changed, the change order's own description. */
  what: string
  state: GcDeskChangeOrderState
  stateWord: string
  tone: GcDeskChangeOrderTone
  /** When and how long, in words whose values are marked (`val`): *3 days ago · signs in the portal · +6 days*. */
  detail: string
  /** The customer's price, for the GC money team. Null for everyone else. */
  priceCents: number | null
  /** The days it adds to the schedule, or null when it adds none. */
  days: number | null
  /** The door: the project's Change orders window for the money team, the project itself for the rest of the office. */
  href: string
}

const STATE_WORD: Record<GcDeskChangeOrderState, string> = { draft: 'Draft', sent: 'Sent', signed: 'Signed', declined: 'Declined' }
const STATE_TONE: Record<GcDeskChangeOrderState, GcDeskChangeOrderTone> = { draft: 'ours', sent: 'theirs', signed: 'done', declined: 'dead' }
/** Waiting on the customer first, then the GC desk's own draft, then what is settled. */
const STATE_RANK: Record<GcDeskChangeOrderState, number> = { sent: 0, draft: 1, signed: 2, declined: 3 }

function stateOf(status: string | null): GcDeskChangeOrderState | null {
  return status === 'draft' || status === 'sent' || status === 'signed' || status === 'declined' ? status : null
}

function ymd(value: string | null): string | null {
  const t = (value ?? '').trim().slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : null
}

function agoWords(day: string, today: string): string {
  const days = ymdDaysBetween(day, today)
  if (days === null || days < 0) return formatWorkDateYmdMonthDayShort(day)
  if (days === 0) return 'today'
  return `${days} ${days === 1 ? 'day' : 'days'} ago`
}

function detailOf(state: GcDeskChangeOrderState, row: GcDeskChangeOrderRow, days: number | null, today: string): string {
  const daysPart = days !== null ? val('days', changeOrderDaysWords(days)) : null
  const join = (parts: Array<string | null>) => parts.filter((p): p is string => Boolean(p)).join(' · ')
  switch (state) {
    case 'draft':
      return join(['not sent yet', daysPart])
    case 'sent': {
      const sent = ymd(row.sent_on)
      return join([sent ? val('wait', agoWords(sent, today)) : null, 'signs in the portal', daysPart])
    }
    case 'signed': {
      const answered = ymd(row.answered_on)
      return join([answered ? val('date', formatWorkDateYmdMonthDayShort(answered)) : null, daysPart])
    }
    case 'declined': {
      const answered = ymd(row.answered_on)
      return answered ? val('date', formatWorkDateYmdMonthDayShort(answered)) : ''
    }
  }
}

function centsOf(price: number | string | null | undefined): number | null {
  if (price === null || price === undefined || price === '') return null
  const n = Number(price)
  return Number.isFinite(n) ? Math.round(n * 100) : null
}

/**
 * Pure: the GC desk's change orders on a set of jobs, as read-only lines. A row whose project bills none of the
 * jobs, or whose state the app does not know, is left out. `money` is whether the reader is on the GC money team:
 * it decides the amount and the door, never which rows are drawn.
 */
export function gcDeskChangeOrderLines(input: {
  projects: ReadonlyArray<GcDeskProject>
  rows: ReadonlyArray<GcDeskChangeOrderRow>
  money: boolean
  now?: Date
}): GcDeskChangeOrderLine[] {
  const jobOf = new Map<string, string>()
  for (const p of input.projects) if (p.billing_job_id) jobOf.set(p.id, p.billing_job_id)
  const today = todayYmdInAppTz(input.now ?? new Date())
  const seen = new Set<string>()
  const lines: GcDeskChangeOrderLine[] = []
  for (const row of input.rows) {
    if (!row.id || !row.project_id || row.number === null || seen.has(row.id)) continue
    const jobId = jobOf.get(row.project_id)
    const state = stateOf(row.status)
    if (!jobId || !state) continue
    seen.add(row.id)
    const days = row.days !== null && row.days !== 0 ? row.days : null
    lines.push({
      key: `gc:${row.id}`,
      projectId: row.project_id,
      jobId,
      number: row.number,
      what: (row.description ?? '').trim() || 'Change order',
      state,
      stateWord: STATE_WORD[state],
      tone: STATE_TONE[state],
      detail: detailOf(state, row, days, today),
      priceCents: input.money ? centsOf(row.price) : null,
      days,
      href: input.money ? changeOrdersHref(row.project_id) : gcProjectHref(row.project_id),
    })
  }
  return lines.sort((a, b) => STATE_RANK[a.state] - STATE_RANK[b.state] || a.jobId.localeCompare(b.jobId) || a.number - b.number)
}

/** Pure: the lines on one job. */
export function gcDeskLinesForJob(lines: ReadonlyArray<GcDeskChangeOrderLine>, jobId: string): GcDeskChangeOrderLine[] {
  return lines.filter((l) => l.jobId === jobId)
}

/** The group's words, in one place for the job window and the Development page. */
export const GC_DESK_CHANGE_ORDER_WORDS = {
  group: 'From the GC desk',
  chip: 'GC desk',
  door: 'GC desk ›',
  doorTitle: 'Open this change order’s project on the GC desk',
  /** The group's own tip: why a row here has no press. */
  note: 'The owner’s change orders on a job we build as the GC. They are written and sent on the GC desk.',
} as const

/** Pure: "1 on the GC desk", for a card's quiet count. Null with none. */
export function gcDeskCountWords(count: number): string | null {
  return count > 0 ? `${count} on the GC desk` : null
}
