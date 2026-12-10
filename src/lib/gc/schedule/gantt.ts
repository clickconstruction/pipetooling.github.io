/**
 * GC mode, the real build, the schedule's PR 1a: the chart, moved word for word from the GC mode
 * prototype (branch spike/gc-mode, `gcGantt.ts`). Its bars, groups, filters and counts, the axis with
 * its weekends and holidays, the links between bars, the spare days after each, and the rows in view.
 * The chart is read, never stored.
 */
import { ADDED_WHO, OFFICE_WHO } from './addedActivity'
import { addDays } from '../building'
import { SCHEDULE_STAGES, lineStage } from './draft'
import { daysBetween, holidayOn, holidaysIn, isWeekend, weekdayOf, workingDays } from './network'
import type { MilestoneRow, ScheduleItem } from './schedule'

// The calendar lives in `network.ts` (G-130); the chart's readers keep importing it from here.
export { holidayOn, holidaysIn, holidaysOf, isWeekend, isWorkingDay, workingDays } from './network'

// ---------------------------------------------------------------------------------------------
// Each bar's standing
// ---------------------------------------------------------------------------------------------

/** What holds an activity: a submittal not approved, a question not answered, or something the work waits on from outside (a delivery, a decision, a permit, the utility; G-73 to G-75). `paperwork`: the trade's papers are not in before it starts (G-77, `gcNotReady.ts`). `change_order`: a change order to the customer that is not signed holds the work it changes (punch list #507, `changeOrderHolds.ts`). */
export interface GanttHold {
  kind: 'submittal' | 'rfi' | 'delivery' | 'decision' | 'permit' | 'utility' | 'paperwork' | 'change_order'
  /** "submittal 07 62 00-01", "RFI-003", "Rooftop units, expected Oct 20, 8 days after this starts", "change order 3, not sent yet, our move". */
  words: string
  late: boolean
}

export type GanttStatus = 'done' | 'failed' | 'late' | 'held' | 'behind' | 'ahead' | 'onTrack' | 'notStarted'

export interface GanttBar {
  item: ScheduleItem
  id: string
  /** Spare days on the current plan. Zero: on the chain that sets the finish. */
  spare: number
  /** No spare days and not done. */
  critical: boolean
  /** Few spare days and not done (TIGHT_SPARE_DAYS or fewer): a slip of a week moves the finish. Critical bars are tight too. */
  tight: boolean
  status: GanttStatus
  /** Said in the pill beside the name: "done", "3 days late", "held", "behind", "12 spare days". */
  statusWords: string
  tone: 'green' | 'red' | 'amber' | 'blue' | 'grey'
  /** Days past its finish with work left. Zero when not late. */
  daysLate: number
  hold: GanttHold | null
  /** Days it is planned to take: every day is worked. */
  workDays: number
  /** Holidays its days run over, by name. */
  holidays: string[]
  /** Its dates are not the ones in the plan at Start. */
  moved: boolean
  /** It is under way or starts within three weeks of today. */
  soon: boolean
  /** Days a signed change order adds to this work that are not on its dates yet (G-76), drawn as a tail. Null: none. */
  coTail: { days: number; words: string } | null
}

const SOON_DAYS = 21

/** A bar with this many spare days or fewer is tight: drawn and counted with the ones that have none. */
export const TIGHT_SPARE_DAYS = 5

/** Points of percent behind the plan before a bar says so: under it, a bar is on track. */
export const BEHIND_POINTS = 5

/** One bar per activity, with where it stands today. `building` off (buying out): nothing is late or behind yet. */
export function ganttBars(items: ScheduleItem[], float: Map<string, number>, holds: Map<string, GanttHold>, today: string, building: boolean, tails?: Map<string, { days: number; words: string }>): GanttBar[] {
  return items.map((item) => {
    const a = item.activity
    const spare = float.get(a.lineId) ?? 0
    const done = item.actual >= 100
    const hold = done ? null : (holds.get(a.lineId) ?? null)
    const daysLate = building && !done && a.finish < today ? daysBetween(a.finish, today) : 0
    const started = a.start <= today
    const gap = Math.round(item.plannedToday - item.actual)
    // An inspection or an added activity has no percent to read against the plan: it is done, or not.
    const noReport = Boolean(a.inspection || a.added)
    const behind = building && !done && started && !noReport && gap >= BEHIND_POINTS
    const ahead = building && !done && !noReport && item.actual - item.plannedToday >= BEHIND_POINTS
    // An inspection that failed and has not passed since: the day it is seen again is its new day.
    const fails = a.inspection && !a.inspection.passedOn ? (a.inspection.failed ?? []) : []
    const lastFail = fails[fails.length - 1]
    const status: GanttStatus = done ? 'done' : lastFail ? 'failed' : daysLate > 0 ? 'late' : hold ? 'held' : behind ? 'behind' : ahead ? 'ahead' : started && building ? 'onTrack' : 'notStarted'
    const critical = spare === 0 && !done
    const tight = spare <= TIGHT_SPARE_DAYS && !done
    const spareWords = critical ? 'no spare days' : `${spare} spare ${spare === 1 ? 'day' : 'days'}`
    const words: Record<GanttStatus, string> = {
      done: a.inspection ? 'passed' : 'done',
      failed: 'failed',
      late: `${daysLate} ${daysLate === 1 ? 'day' : 'days'} late`,
      held: 'held',
      behind: a.finish === today ? 'due today' : 'behind',
      ahead: 'ahead',
      onTrack: spareWords,
      notStarted: spareWords,
    }
    const tones: Record<GanttStatus, GanttBar['tone']> = { done: 'green', failed: 'red', late: 'red', held: 'amber', behind: 'amber', ahead: 'green', onTrack: 'grey', notStarted: 'grey' }
    return {
      item,
      id: a.lineId,
      spare,
      critical,
      tight,
      status,
      statusWords: words[status],
      tone: (status === 'onTrack' || status === 'notStarted') && tight ? 'red' : tones[status],
      daysLate,
      hold,
      workDays: workingDays(a.start, a.finish),
      holidays: done ? [] : holidaysIn(a.start, a.finish),
      moved: item.baseline.start !== a.start || item.baseline.finish !== a.finish,
      soon: !done && a.start <= addDays(today, SOON_DAYS) && a.finish >= today,
      coTail: done ? null : (tails?.get(a.lineId) ?? null),
    }
  })
}

/**
 * The last day a bar can finish before the job finishes later (G-08): its finish plus its spare
 * days, the read `ganttBars` already made. Null when it is done or has no spare days. The hover
 * card's Can finish by and the spare-day tail both read it, so the two always name the same day.
 */
export function lastFinishDay(b: GanttBar): string | null {
  return b.status === 'done' || b.spare <= 0 ? null : addDays(b.item.activity.finish, b.spare)
}

/**
 * A bar's spare days as a faint tail after it (G-08): from the day after its finish to
 * `lastFinishDay`. None on the red chain (TIGHT_SPARE_DAYS or fewer, the red edge), so the red
 * stays the one thing that says "this sets the finish", and none on a done bar.
 */
export function spareTail(b: GanttBar): { from: string; to: string; days: number } | null {
  const to = lastFinishDay(b)
  return to && !b.tight ? { from: addDays(b.item.activity.finish, 1), to, days: b.spare } : null
}

// ---------------------------------------------------------------------------------------------
// Filters
// ---------------------------------------------------------------------------------------------

export interface GanttFilters {
  /** Few or no spare days (TIGHT_SPARE_DAYS or fewer). */
  critical: boolean
  /** Past its finish, behind where the plan has it today, or an inspection that failed. */
  late: boolean
  held: boolean
  /** Under way or starting inside three weeks. */
  soon: boolean
  /** Not where the plan at Start had it. */
  moved: boolean
}

export const NO_FILTERS: GanttFilters = { critical: false, late: false, held: false, soon: false, moved: false }

const FILTER_TEST: Record<keyof GanttFilters, (b: GanttBar) => boolean> = {
  critical: (b) => b.tight,
  late: (b) => b.status === 'late' || b.status === 'behind' || b.status === 'failed',
  held: (b) => b.hold !== null,
  soon: (b) => b.soon,
  moved: (b) => b.moved && b.status !== 'done',
}

/**
 * One company's bars (G-13), by the name By company groups them under: the company hired, our own
 * crew, the city for inspections. No company: every bar.
 */
export function ganttCompanyBars(bars: GanttBar[], company?: string): GanttBar[] {
  return company === undefined ? bars : bars.filter((b) => b.item.company === company)
}

/**
 * How many bars each filter would show: the numbers on the filter pills, which are the chart's summary.
 * With a company picked (G-13), only that company's bars are counted, so the pills are their summary.
 */
export function ganttCounts(bars: GanttBar[], company?: string): Record<keyof GanttFilters, number> {
  const theirs = ganttCompanyBars(bars, company)
  const count = (key: keyof GanttFilters) => theirs.filter(FILTER_TEST[key]).length
  return { critical: count('critical'), late: count('late'), held: count('held'), soon: count('soon'), moved: count('moved') }
}

/** The bars that pass every filter turned on, within one company when one is picked (G-13). None on: all of them. */
export function ganttFilter(bars: GanttBar[], filters: GanttFilters, company?: string): GanttBar[] {
  const theirs = ganttCompanyBars(bars, company)
  const on = (Object.keys(FILTER_TEST) as (keyof GanttFilters)[]).filter((k) => filters[k])
  return on.length === 0 ? theirs : theirs.filter((b) => on.every((k) => FILTER_TEST[k](b)))
}

/** A company the chart can show alone (G-13): its name, how many bars it has, and how many are late. */
export interface GanttCompany {
  company: string
  bars: number
  late: number
}

/** The companies on the chart, for the one-company picker (G-13): By company's groups, in By company's order, the most late work first. */
export function ganttCompanies(bars: GanttBar[]): GanttCompany[] {
  return ganttGroups(bars, 'company').map((g) => ({ company: g.key, bars: g.bars.length, late: g.late }))
}

// ---------------------------------------------------------------------------------------------
// Groups
// ---------------------------------------------------------------------------------------------

export type GanttGroupBy = 'trade' | 'stage' | 'company' | 'phase'

export interface GanttGroup {
  key: string
  title: string
  /** Said after the title, quieter: the company of a trade, the trades of a stage or company. */
  sub: string
  bars: GanttBar[]
  /** The group as one bar: its first start, last finish, and percent done weighted by what each line is worth. */
  start: string
  finish: string
  pct: number
  late: number
  critical: number
  held: number
}

const INSPECTIONS_KEY = 'inspections'

/**
 * The trade a bar waits on a company for (#204, call 7): a template's row that landed with no package, its who the
 * trade's name, or on a package nobody is awarded on yet. Null: a company, our own crew, the office's own work.
 */
export function noCompanyYet(b: GanttBar): string | null {
  const a = b.item.activity
  if (b.item.pkg) return !b.item.pkg.selfPerform && !b.item.pkg.awardedInviteId ? b.item.pkg.trade : null
  if (!a.added || a.packageId !== '') return null
  const who = a.added.who
  return who === OFFICE_WHO || (ADDED_WHO as readonly string[]).includes(who) ? null : who
}

/** By phase (#204): the bars drawn in no phase, the job's lines a template had no row for, group last. */
const NO_PHASE_KEY = 'no-phase'
export const NO_PHASE_TITLE = 'Not in a phase'

/** Added activities (G-38) group together under the job's own name; by stage they sit where their dates fall. */
const ADDED_KEY = 'added'

function summarize(key: string, title: string, sub: string, bars: GanttBar[]): GanttGroup {
  const worth = bars.reduce((sum, b) => sum + b.item.worth, 0)
  const pct = worth > 0 ? bars.reduce((sum, b) => sum + b.item.worth * Math.min(100, b.item.actual), 0) / worth : bars.reduce((sum, b) => sum + Math.min(100, b.item.actual), 0) / Math.max(1, bars.length)
  return {
    key,
    title,
    sub,
    bars,
    start: bars.reduce((a, b) => (b.item.activity.start < a ? b.item.activity.start : a), bars[0]?.item.activity.start ?? ''),
    finish: bars.reduce((a, b) => (b.item.activity.finish > a ? b.item.activity.finish : a), bars[0]?.item.activity.finish ?? ''),
    pct,
    late: bars.filter(FILTER_TEST.late).length,
    critical: bars.filter((b) => b.tight).length,
    held: bars.filter((b) => b.hold !== null).length,
  }
}

function uniq(words: string[]): string[] {
  return [...new Set(words)]
}

/**
 * The bars in groups. By trade: the order the schedule draws them, the company after the trade's
 * name. By stage: the stages of the job in order, inspections last. By company: the company with
 * the most late work first, the list to work the phone from. By phase (#204): the template's phases
 * in the order the schedule keeps them (`phases`), each bar in the phase it was drawn in, the bars
 * in none last under "Not in a phase".
 */
export function ganttGroups(bars: GanttBar[], by: GanttGroupBy, phases: readonly string[] = []): GanttGroup[] {
  const keyOf = (b: GanttBar): string => {
    if (by === 'trade') return b.item.pkg?.id ?? (b.item.activity.added ? ADDED_KEY : INSPECTIONS_KEY)
    if (by === 'company') return b.item.company
    if (by === 'phase') return b.item.activity.phase ? `phase:${b.item.activity.phase}` : NO_PHASE_KEY
    return b.item.activity.inspection ? INSPECTIONS_KEY : b.item.activity.added ? ADDED_KEY : lineStage(b.item.trade, b.item.label)
  }
  const order: string[] = []
  const byKey = new Map<string, GanttBar[]>()
  for (const b of bars) {
    const key = keyOf(b)
    if (!byKey.has(key)) {
      byKey.set(key, [])
      order.push(key)
    }
    byKey.get(key)?.push(b)
  }
  const groups = order.map((key) => {
    const list = byKey.get(key) ?? []
    const head = list[0]?.item
    const trades = uniq(list.map((b) => b.item.trade)).join(', ')
    if (by === 'trade') return summarize(key, head?.trade ?? '', key === ADDED_KEY ? uniq(list.map((b) => b.item.company)).join(', ') : (head?.company ?? ''), list)
    if (by === 'company') return summarize(key, key, trades === key ? '' : trades, list)
    if (by === 'phase') return summarize(key, key === NO_PHASE_KEY ? NO_PHASE_TITLE : key.slice('phase:'.length), trades, list)
    const stage = SCHEDULE_STAGES.find((s) => s.key === key)
    return summarize(key, key === INSPECTIONS_KEY ? 'Inspections' : key === ADDED_KEY ? (head?.trade ?? key) : (stage?.label ?? key), trades, list)
  })
  if (by === 'stage') {
    // The added ones sit among the stages where their first start falls.
    const added = groups.find((g) => g.key === ADDED_KEY)
    const stageAt = (key: string) => SCHEDULE_STAGES.findIndex((s) => s.key === key)
    const addedAt = added ? (groups.filter((g) => g.key !== ADDED_KEY && g.key !== INSPECTIONS_KEY && g.start > added.start).map((g) => stageAt(g.key)).sort((a, b) => a - b)[0] ?? 998) - 0.5 : 0
    const at = (key: string) => (key === INSPECTIONS_KEY ? 999 : key === ADDED_KEY ? addedAt : stageAt(key))
    return groups.sort((a, b) => at(a.key) - at(b.key))
  }
  if (by === 'company') return groups.map((g, i) => ({ g, i })).sort((a, b) => b.g.late - a.g.late || a.i - b.i).map((x) => x.g)
  if (by === 'phase') {
    // The schedule's order; a phase it does not list, as drawn; the bars in none last.
    const at = (key: string) => (key === NO_PHASE_KEY ? 9999 : phases.indexOf(key.slice('phase:'.length)) >= 0 ? phases.indexOf(key.slice('phase:'.length)) : 999 + order.indexOf(key))
    return groups.map((g, i) => ({ g, i })).sort((a, b) => at(a.g.key) - at(b.g.key) || a.i - b.i).map((x) => x.g)
  }
  return groups
}

/**
 * The chart as a list for a phone (G-19): the stages of the job, the one running today first, then
 * the ones ahead in order, then the ones done. A stage with every bar done opens folded. Drawn from
 * a template with phases (#204): the phases in its order instead of the stages.
 */
export function ganttListGroups(bars: GanttBar[], today: string, phases: readonly string[] = []): { group: GanttGroup; open: boolean; now: boolean }[] {
  const groups = ganttGroups(bars, phases.length > 0 ? 'phase' : 'stage', phases)
  const rank = (g: GanttGroup) => (g.start <= today && g.finish >= today ? 0 : g.start > today ? 1 : 2)
  return groups
    .map((group, i) => ({ group, i }))
    .sort((a, b) => rank(a.group) - rank(b.group) || (rank(a.group) === 2 ? b.group.finish.localeCompare(a.group.finish) : a.i - b.i))
    .map(({ group }) => ({ group, now: rank(group) === 0, open: !group.bars.every((b) => b.status === 'done') }))
}

/** One row of the chart laid out: a group's header or a bar, with where it sits from the top. A split line's part (G-39) has a row under its line's. */
export type GanttRowEntry =
  | { kind: 'group'; key: string; y: number; height: number }
  | { kind: 'bar'; key: string; y: number; height: number; groupKey: string }
  | { kind: 'part'; key: string; y: number; height: number; groupKey: string; lineId: string }

/**
 * Which rows to draw when only the rows in view are drawn (G-135): the entries whose span crosses
 * the window, with some overscan so a slow scroll never shows a gap. Group headers always draw.
 */
export function rowsInView(entries: GanttRowEntry[], top: number, height: number, overscan = 400): Set<string> {
  const from = top - overscan
  const to = top + height + overscan
  return new Set(entries.filter((e) => e.kind === 'group' || (e.y + e.height >= from && e.y <= to)).map((e) => e.key))
}

// ---------------------------------------------------------------------------------------------
// Links
// ---------------------------------------------------------------------------------------------

export interface GanttLink {
  from: string
  to: string
  /** Both ends are tight: the link is part of the chain that sets the finish. */
  critical: boolean
}

/** A line from each activity to the ones that wait on it, among the bars given. */
export function ganttLinks(bars: GanttBar[]): GanttLink[] {
  const byId = new Map(bars.map((b) => [b.id, b]))
  return bars.flatMap((to) =>
    to.item.activity.after.flatMap((fromId) => {
      const from = byId.get(fromId)
      return from ? [{ from: from.id, to: to.id, critical: from.spare <= TIGHT_SPARE_DAYS && to.tight }] : []
    }),
  )
}

/** The names of what an activity waits on, and of what waits on it, among every bar. */
export function ganttNeighbors(bars: GanttBar[], id: string): { waitsOn: string[]; holdsUp: string[] } {
  const byId = new Map(bars.map((b) => [b.id, b]))
  const name = (b: GanttBar) => (b.item.activity.inspection ? b.item.label : `${b.item.label} (${b.item.trade})`)
  const me = byId.get(id)
  return {
    waitsOn: (me?.item.activity.after ?? []).flatMap((a) => (byId.get(a) ? [name(byId.get(a) as GanttBar)] : [])),
    holdsUp: bars.filter((b) => b.item.activity.after.includes(id)).map(name),
  }
}

/**
 * The line of a link as an SVG path: out of the right end of the work before, down or up, into the
 * left end of the work after, with an arrow head. When the work after starts before the work
 * before ends, the line leaves the row first so it does not run through the bars.
 */
export function linkPath(x2: number, y1: number, x1: number, y2: number, rowGap: number): string {
  const head = ` l-4 -3 m4 3 l-4 3`
  const out = x2 + 6
  if (x1 - 6 >= out) return `M${x2} ${y1} H${out} V${y2} H${x1}${head}`
  const lane = y1 + (y2 >= y1 ? rowGap / 2 : -rowGap / 2)
  return `M${x2} ${y1} H${out} V${lane} H${x1 - 8} V${y2} H${x1}${head}`
}

// ---------------------------------------------------------------------------------------------
// The time axis
// ---------------------------------------------------------------------------------------------

export type GanttZoom = 'days' | 'weeks' | 'months'

/** How wide a day draws at each zoom. */
export const ZOOM_PX: Record<GanttZoom, number> = { days: 24, weeks: 9, months: 4 }

export interface GanttAxis {
  first: string
  days: number
  /** The months across the top: where each starts, in days from the first day, and how many days of it show. */
  months: { label: string; at: number; days: number }[]
  /** The marks under the months: every day, every Monday, or the 1st and 15th. */
  ticks: { label: string; at: number; strong: boolean }[]
  /** Days marked on the chart: a weekend or a holiday. Both are worked; the mark is only to read the dates by. */
  marked: { at: number; weekend: boolean; holiday: string | null }[]
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** From a week before the first date to two weeks after the last, starting on a Monday. */
export function ganttAxis(bars: GanttBar[], milestones: MilestoneRow[], today: string, zoom: GanttZoom): GanttAxis {
  const dates = bars.flatMap((b) => [b.item.activity.start, b.item.activity.finish, b.item.baseline.start, b.item.baseline.finish]).concat(milestones.map((m) => m.due), [today])
  const min = dates.reduce((a, b) => (a < b ? a : b))
  const max = dates.reduce((a, b) => (a > b ? a : b))
  let first = addDays(min, -5)
  while (weekdayOf(first) !== 1) first = addDays(first, -1)
  const last = addDays(max, 14)
  const days = daysBetween(first, last) + 1
  const months: GanttAxis['months'] = []
  const ticks: GanttAxis['ticks'] = []
  const marked: GanttAxis['marked'] = []
  for (let i = 0; i < days; i++) {
    const on = addDays(first, i)
    const dom = Number(on.slice(8))
    if (i === 0 || dom === 1) months.push({ label: `${MONTH_NAMES[Number(on.slice(5, 7)) - 1] ?? ''} ${on.slice(0, 4)}`, at: i, days: 0 })
    const month = months[months.length - 1]
    if (month) month.days += 1
    const monday = weekdayOf(on) === 1
    if (zoom === 'days') ticks.push({ label: String(dom), at: i, strong: monday })
    else if (zoom === 'weeks' && monday) ticks.push({ label: String(dom), at: i, strong: false })
    else if (zoom === 'months' && (dom === 1 || dom === 15)) ticks.push({ label: String(dom), at: i, strong: dom === 1 })
    const holiday = holidayOn(on)
    if (holiday || isWeekend(on)) marked.push({ at: i, weekend: isWeekend(on), holiday })
  }
  return { first, days, months, ticks, marked }
}
