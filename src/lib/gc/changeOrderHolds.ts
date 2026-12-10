/**
 * GC mode, punch list #507, PR 1b: a change order holds its work (to-dos/change-order-holds-its-work/README.md). The
 * scope lines a change order holds and the one the office let start, as their rows keep them (`gc_change_order_holds`
 * and `gc_change_order_hold_lifts`, migration 20261210062159), laid over the board's change orders, and what they hold
 * on the chart. An RFI holds the lines it is about and a submittal does the same; this is the change order's half.
 *
 * The rules are the builder's picks of 2026-12-10, each in one place here so a later PR changes one line:
 *
 *   - `changeOrderHoldsWork`: a change order holds its ticked lines while it is a draft or sent and nobody let it
 *     start. Signed and declined hold nothing, so signing lifts the hold with no write. The rows stay as the record.
 *   - `changeOrderHoldWords`: the words say whose move it is, ours on a draft and the customer's once sent. Never a
 *     dollar figure: a trade and a crew read these words.
 *   - `changeOrderHoldLate`: a hold is late once it is three days or fewer from stopping a crew (the card's PR 2,
 *     `changeOrderHoldDaysLeft`). The day it stops a crew is the day its soonest held line is planned to start.
 *
 * The chart draws one hold a bar (`schedule/chartHolds.ts`), and there a change order fills only a line nothing else
 * holds. The call list reads `changeOrderHoldRows` itself, so the customer is asked for their signature whichever hold
 * took the bar's pill.
 */
import { countedLabel } from '../batchWords'
import { val } from '../valuesInPlace'
import { daysWords } from './ownerBilling'
import type { GanttHold } from './schedule/gantt'
import { daysBetween } from './schedule/network'
import { activityName, scheduleRows } from './schedule/schedule'
import type { ChangeOrder, GcProject, GcState } from './types'
import { shortDate, weekdayDate } from './words'

// ---------- The rows ----------

/** A row of `gc_change_order_holds`: one scope line a change order holds. */
export interface ChangeOrderHoldRow {
  change_order_id: string
  scope_item_id: string
}

/** A row of `gc_change_order_hold_lifts`: the change order the office let start unsigned, as the read takes it. */
export interface ChangeOrderHoldLiftRow {
  change_order_id: string
  lifted_on: string
  lifted_by_name: string
  reason: string
}

/** The two tables' rows for some change orders, as `loadGcChangeOrderHolds` reads them. */
export interface ChangeOrderHoldTables {
  holds: ChangeOrderHoldRow[]
  lifts: ChangeOrderHoldLiftRow[]
}

export const NO_CHANGE_ORDER_HOLDS: ChangeOrderHoldTables = { holds: [], lifts: [] }

/** The columns the io reads. A lift's account id stays in the table: the name read that day is what a screen says. */
export const CHANGE_ORDER_HOLD_COLUMNS = 'change_order_id, scope_item_id'
export const CHANGE_ORDER_HOLD_LIFT_COLUMNS = 'change_order_id, lifted_on, lifted_by_name, reason'

/**
 * The board's change orders with what each holds laid over them, by id: its lines, each once and sorted, and its lift.
 * It lays over whichever read put the change orders there, the money team's table or the office's view. A change order
 * with no row holds nothing, and one read before keeps none of what it carried.
 */
export function withChangeOrderHolds(state: GcState, tables: ChangeOrderHoldTables): GcState {
  const lines = new Map<string, Set<string>>()
  for (const h of tables.holds) lines.set(h.change_order_id, (lines.get(h.change_order_id) ?? new Set<string>()).add(h.scope_item_id))
  const lifts = new Map(tables.lifts.map((l) => [l.change_order_id, l]))
  return {
    ...state,
    projects: state.projects.map((project) =>
      project.changeOrders
        ? {
            ...project,
            changeOrders: project.changeOrders.map((co) => {
              const { holds: _holds, holdLift: _lift, ...rest } = co
              const held = [...(lines.get(co.id) ?? [])].sort()
              const lift = lifts.get(co.id)
              return {
                ...rest,
                ...(held.length > 0 ? { holds: held } : {}),
                ...(lift ? { holdLift: { on: lift.lifted_on, by: lift.lifted_by_name, reason: lift.reason } } : {}),
              }
            }),
          }
        : project,
    ),
  }
}

// ---------- The rules ----------

type Held = Pick<ChangeOrder, 'status' | 'holds' | 'holdLift'>

/** The ticks may change: a draft or a sent one, as `gc_set_change_order_holds` has it. */
export function changeOrderHoldsOpen(co: Pick<ChangeOrder, 'status'>): boolean {
  return co.status === 'draft' || co.status === 'sent'
}

/**
 * Whether a change order holds its ticked lines now. It does while it is a draft or sent, has a line ticked, and the
 * office has not let it start. A signed one's work is free and a declined one's hold has lifted.
 */
export function changeOrderHoldsWork(co: Held): boolean {
  return changeOrderHoldsOpen(co) && !co.holdLift && (co.holds ?? []).length > 0
}

/** Whose move lifts the hold: ours while it is a draft, the customer's once it is sent. */
export function changeOrderHoldMove(co: Pick<ChangeOrder, 'status'>): 'ours' | 'customer' {
  return co.status === 'sent' ? 'customer' : 'ours'
}

/**
 * The hold in the chart's words, after "waits on": "change order 3, not sent yet, our move", "change order 3, not
 * signed yet, the customer's move". Never a dollar figure.
 */
export function changeOrderHoldWords(co: Pick<ChangeOrder, 'number' | 'status'>): string {
  return `change order ${co.number}, ${changeOrderHoldMove(co) === 'customer' ? "not signed yet, the customer's move" : 'not sent yet, our move'}`
}

/** A hold this many days or fewer from stopping a crew is late (the card's decision 7, the owner's pick of 2026-12-08). */
export const CHANGE_ORDER_HOLD_LATE_DAYS = 3

/**
 * The days from today until the hold stops a crew: the day the soonest held line still to do is planned to start
 * (punch list #507, PR 2). Zero: it starts today. Below zero: the start has passed, so the crew is stopped now. Null: it
 * holds no work now, or none of its lines still to do is on the schedule, so no day can be counted.
 */
export function changeOrderHoldDaysLeft(state: GcState, project: GcProject, co: ChangeOrder): number | null {
  const soonest = soonestHeldStart(state, project, co)
  return soonest ? daysBetween(state.today, soonest) : null
}

/** The day the soonest held line still to do is planned to start. Null: it holds no work now, or none is on the schedule. */
function soonestHeldStart(state: GcState, project: GcProject, co: ChangeOrder): string | null {
  if (!changeOrderHoldsWork(co)) return null
  const held = new Set(co.holds ?? [])
  return (
    scheduleRows(state, project)
      .filter((r) => held.has(r.activity.lineId) && r.actual < 100)
      .map((r) => r.activity.start)
      .sort()[0] ?? null
  )
}

/** Whether the hold is late: three days or fewer from stopping a crew, or stopping one now. */
export function changeOrderHoldLate(state: GcState, project: GcProject, co: ChangeOrder): boolean {
  const left = changeOrderHoldDaysLeft(state, project, co)
  return left !== null && left <= CHANGE_ORDER_HOLD_LATE_DAYS
}

/** The kind of value the count's sentence marks (`valuesInPlace.ts`). */
export type HoldCountValue = 'count'

/** What a change order's row says of the days left, and whether it is late. */
export interface ChangeOrderHoldCount {
  /** "⟪count|3 days⟫ until it stops the crew.", "It stops the crew ⟪count|today⟫.", "It has stopped the crew for ⟪count|2 days⟫." */
  words: string
  late: boolean
}

/** The row's count (punch list #507, PR 2). Null: nothing to count (`changeOrderHoldDaysLeft`). */
export function changeOrderHoldCount(state: GcState, project: GcProject, co: ChangeOrder): ChangeOrderHoldCount | null {
  const left = changeOrderHoldDaysLeft(state, project, co)
  if (left === null) return null
  const late = left <= CHANGE_ORDER_HOLD_LATE_DAYS
  if (left > 0) return { words: `${val('count', daysWords(left))} until it stops the crew.`, late }
  if (left === 0) return { words: `It stops the crew ${val('count', 'today')}.`, late }
  return { words: `It has stopped the crew for ${val('count', daysWords(-left))}.`, late }
}

// ---------- Let it start, and the reminder ----------

/** The words of **Let it start** (punch list #507, PR 2). The reason and the name are kept by `gc_let_change_order_start`. */
export const LET_IT_START_WORDS = {
  press: 'Let it start',
  ask: 'Why may this work start before the customer signs?',
  hint: 'The reason and your name are kept with the change order. This cannot be taken back.',
  keep: 'Let it start',
  failed: 'The work was not let start.',
} as const

/** The press that emails the customer about a sent change order again (punch list #507, PR 2). */
export const REMIND_CUSTOMER_PRESS = 'Remind the customer'

/**
 * What the page asks before the reminder goes: who it goes to, the email's own words under the question, and a press
 * that names the act and the person. `customer` is the project's customer by name, the only one a reminder goes to
 * (`gc-customer-email` picks the address from the project, so there is no address to type). Null: the name is not read.
 */
export function remindCustomerConfirm(co: Pick<ChangeOrder, 'number'>, customer: string | null, mail: { subject: string; lines: readonly string[] }): { title: string; message: string; confirmLabel: string } {
  const who = customer?.trim() || 'the customer'
  return {
    title: REMIND_CUSTOMER_PRESS,
    message: [`Email ${who} a reminder that change order ${co.number} still waits on their signature?`, '', 'The email will say:', '', mail.subject, '', ...mail.lines].join('\n'),
    confirmLabel: `Send the reminder to ${who}`,
  }
}

/** Whether the row offers **Let it start**: it holds work now. A signed, a declined or a let start one has nothing to lift. */
export function canLetChangeOrderStart(co: Held): boolean {
  return changeOrderHoldsWork(co)
}

/** Whether the row offers **Remind the customer**: it is sent, so the move is theirs. A draft is ours to send. */
export function canRemindOfChangeOrder(co: Pick<ChangeOrder, 'status'>): boolean {
  return co.status === 'sent'
}

/**
 * What the reminder adds to the change order's own email (`changeOrderReminderMail`, `customerEmail.ts`): the day the
 * held work is planned to start, while the change order holds work that is on the schedule and not yet started.
 */
export function changeOrderReminderStart(state: GcState, project: GcProject, co: ChangeOrder): string | null {
  const soonest = soonestHeldStart(state, project, co)
  return soonest && daysBetween(state.today, soonest) >= 0 ? soonest : null
}

// ---------- What the chart reads ----------

/** One line a change order holds now. */
export interface ChangeOrderHoldOnLine {
  lineId: string
  changeOrder: ChangeOrder
  hold: GanttHold
}

/**
 * Every line an unsigned change order holds now, once a line: where two hold the same line, the lower number says it,
 * since it was written first.
 */
export function changeOrderHoldRows(state: GcState, project: GcProject): ChangeOrderHoldOnLine[] {
  const seen = new Set<string>()
  const out: ChangeOrderHoldOnLine[] = []
  for (const co of [...(project.changeOrders ?? [])].sort((a, b) => a.number - b.number)) {
    if (!changeOrderHoldsWork(co)) continue
    const hold: GanttHold = { kind: 'change_order', words: changeOrderHoldWords(co), late: changeOrderHoldLate(state, project, co) }
    for (const lineId of co.holds ?? []) {
      if (seen.has(lineId)) continue
      seen.add(lineId)
      out.push({ lineId, changeOrder: co, hold })
    }
  }
  return out
}

/** What the job's unsigned change orders hold, by line, as the chart draws a hold. */
export function changeOrderHolds(state: GcState, project: GcProject): Map<string, GanttHold> {
  return new Map(changeOrderHoldRows(state, project).map((r) => [r.lineId, r.hold]))
}

// ---------- What the people at the work read (PR 3a) ----------

/** The languages a trade's page speaks (`portalLang.ts`). */
export type HoldWordsLang = 'en' | 'es'

/**
 * The hold as the people at the work read it, on a trade's look-ahead: what it waits on, the added work by the
 * change order's own description, and the plain order. Never a dollar figure, a number of the change order, or a
 * name: it reads only the status and the description. The description stays as the office wrote it, in either language.
 */
export function changeOrderHoldCrewWords(co: Pick<ChangeOrder, 'status' | 'description'>, lang: HoldWordsLang = 'en'): string {
  const what = co.description.trim().replace(/[.\s]+$/, '')
  const customer = changeOrderHoldMove(co) === 'customer'
  if (lang === 'es') {
    const waits = customer ? 'Espera la firma del cliente' : 'Espera una orden de cambio que aún no se envía'
    return `${waits}${what ? `: ${what}` : ''}. No empiece el trabajo agregado.`
  }
  const waits = customer ? "Waits on the customer's signature" : 'Waits on a change order we have not sent yet'
  return `${waits}${what ? `: ${what}` : ''}. Do not start the added work.`
}

/** What a trade's page is told of a hold: whose move it is and the added work. Nothing else of the change order leaves. */
export interface LookAheadHold {
  status: 'draft' | 'sent'
  description: string
}

/** That, for one line of a job, or null when no unsigned change order holds it now. The page words it in its language. */
export function lookAheadHold(state: GcState, project: GcProject, lineId: string): LookAheadHold | null {
  const held = changeOrderHoldRows(state, project).find((r) => r.lineId === lineId)
  if (!held) return null
  return { status: held.changeOrder.status === 'sent' ? 'sent' : 'draft', description: held.changeOrder.description }
}

/** Those words for one line of a job, or null when no unsigned change order holds it now. */
export function lookAheadHoldWords(state: GcState, project: GcProject, lineId: string, lang: HoldWordsLang = 'en'): string | null {
  const held = changeOrderHoldRows(state, project).find((r) => r.lineId === lineId)
  return held ? changeOrderHoldCrewWords(held.changeOrder, lang) : null
}

/**
 * What the customer reads on the change order they are asked to sign, on their own page: that work waits on them,
 * and its planned day when there is one. `day` is the day already in the page's words.
 */
export function changeOrderWaitsOnYouWords(day: string | null): string {
  return day ? `Work waits on your signature. It is planned to start ${day}.` : 'Work waits on your signature.'
}

// ---------- The lines, by name ----------

/** A scope line a change order may hold: its name, and its start once it is on the schedule. */
export interface HoldLine {
  lineId: string
  /** "Plumbing · Trim". */
  name: string
  /** The day its bar starts. Null: not on the schedule. */
  start: string | null
}

/** A scope line under its trade: "Plumbing · Trim", as the schedule names a bar. */
function scopeLineNames(project: GcProject): Map<string, string> {
  return new Map(project.packages.flatMap((pkg) => pkg.scope.map((line): [string, string] => [line.id, `${pkg.trade} · ${line.label}`])))
}

/** Soonest first; a line with no bar goes after, in the order given. */
function byStart(a: HoldLine, b: HoldLine): number {
  if (a.start && b.start) return a.start.localeCompare(b.start)
  return a.start ? -1 : b.start ? 1 : 0
}

/**
 * The lines the form offers to tick: this job's scope lines, since the database takes no other. The ones on the
 * schedule come first, soonest first, with their start. Work already done is left out, unless it is ticked, so a tick
 * can always be taken off.
 */
export function changeOrderHoldChoices(state: GcState, project: GcProject, ticked: readonly string[] = []): HoldLine[] {
  const rows = new Map(scheduleRows(state, project).map((r) => [r.activity.lineId, r]))
  return [...scopeLineNames(project)]
    .flatMap(([lineId, name]): HoldLine[] => {
      const row = rows.get(lineId)
      if (row && row.actual >= 100 && !ticked.includes(lineId)) return []
      return [{ lineId, name: row ? activityName(row) : name, start: row?.activity.start ?? null }]
    })
    .sort(byStart)
}

/** The lines a change order holds or held, by name, soonest first. A line gone from the job's scope is left out. */
export function changeOrderHeldLines(state: GcState, project: GcProject, co: Pick<ChangeOrder, 'holds'>): HoldLine[] {
  const names = scopeLineNames(project)
  const rows = new Map(scheduleRows(state, project).map((r) => [r.activity.lineId, r]))
  return (co.holds ?? [])
    .flatMap((lineId): HoldLine[] => {
      const row = rows.get(lineId)
      const name = row ? activityName(row) : names.get(lineId)
      return name ? [{ lineId, name, start: row?.activity.start ?? null }] : []
    })
    .sort(byStart)
}

// ---------- The row's words ----------

/** The kinds of value the row's sentence marks (`valuesInPlace.ts`): the held lines, and a day. */
export type HoldLineValue = 'held' | 'day'

/** What a change order's row says of the work it holds. */
export interface ChangeOrderHoldLine {
  /**
   * The sentence, its values marked with `val`: "Holds ⟪held|Plumbing · Trim, HVAC · Startup⟫, starts ⟪day|Mon Nov
   * 30⟫." in the RFI row's style.
   */
  words: string
  /** The ticks may still change: a draft or a sent one nobody let start. The screen offers the press to the money team. */
  open: boolean
  /** The lines ticked, as the form opens on them. */
  ticked: string[]
}

/** What the value reads when nothing is ticked on a change order that may still hold work. */
export const HOLDS_NOTHING = 'no work'

/**
 * The row's line. A draft or a sent one says what it holds, or that it holds no work. A signed, a declined or a let
 * start one says what it held and why that ended. Null: a signed or declined one that held nothing has nothing to say.
 */
export function changeOrderHoldLine(state: GcState, project: GcProject, co: ChangeOrder): ChangeOrderHoldLine | null {
  const lines = changeOrderHeldLines(state, project, co)
  const ticked = [...(co.holds ?? [])]
  const names = lines.map((l) => l.name).join(', ')
  if (co.holdLift) {
    if (lines.length === 0) return null
    return { words: `Held ${val('held', names)}. The office let it start ${val('day', shortDate(co.holdLift.on))}.`, open: false, ticked }
  }
  if (!changeOrderHoldsOpen(co)) {
    if (lines.length === 0) return null
    return { words: `Held ${val('held', names)} until it was ${co.status === 'signed' ? 'signed' : 'declined'}.`, open: false, ticked }
  }
  if (lines.length === 0) return { words: `Holds ${val('held', HOLDS_NOTHING)}.`, open: true, ticked }
  const start = lines[0]?.start ?? null
  return { words: `Holds ${val('held', names)}${start ? `, starts ${val('day', weekdayDate(start))}` : ''}.`, open: true, ticked }
}

/** The press that keeps the ticks, naming what it will do with its count: "Hold 2 lines", "Hold 1 line", "Hold no work". */
export function keepHoldsLabel(count: number): string {
  return count > 0 ? countedLabel('Hold', count, 'line') : `Hold ${HOLDS_NOTHING}`
}

/** The ticks as the functions take them: each line once. */
export function holdsPayload(lineIds: readonly string[]): string[] {
  return [...new Set(lineIds.map((id) => id.trim()).filter(Boolean))]
}
