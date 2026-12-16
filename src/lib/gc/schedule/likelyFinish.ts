/**
 * A likely finish (punch list #505, PR 1): the range this job's own record gives its finish.
 *
 * The Projected finish says when the job ends if every bar goes as drawn. This reads how the job has gone so far
 * and says how far that day is likely to move: a range, set against the contract's day, with the days each fact
 * adds and the one trade whose record would bring it back.
 *
 * It is arithmetic over the app's own record, and every number here can be shown its reading:
 *
 *   - A trade's weeks done as planned. Each trade's verified look-ahead weeks give the share it did not do as
 *     planned. That share of each bar it has left is the most its work stretches, and half of that the least.
 *     The trade read is the one whose stretch moves the finish most: on the critical path, the weakest record.
 *     A trade is read once it has LIKELY_TRADE_WEEKS verified weeks. The company's weeks on the jobs we have
 *     finished count with this job's (`TradeRecord`, PR 2), so a trade new to the job is read by its record.
 *   - What the work waits on. A delivery, a decision, a permit or a utility expected after the work that needs it
 *     starts adds the days the work cannot start.
 *   - The weather. The days lost so far, by the daily log or by the schedule's own weather moves, as a rate on the
 *     work left of the trades the weather has stopped. It adds none at the least.
 *
 * Each fact's days go through the same walk the Projected finish uses (`projectedFinish`), so spare days soak up
 * what they can and the three facts add up to the range.
 *
 * It shows nothing before the job has LIKELY_FINISH_WEEKS verified weeks, and says how many it has. It moves
 * nothing: the customer's day and the baseline stay a person's act. Pure: the state in, the range and words out.
 */
import { addDays } from '../building'
import { val } from '../../valuesInPlace'
import { weatherLostDays } from './daysLost'
import type { ScheduleItem } from './schedule'
import { daysBetween, markState, mondayOf, projectedFinish, scheduleMeasures } from './schedule'
import { waitRows } from './waits'
import type { GcProject, GcState } from '../types'
import { shortDate } from '../words'

/** The verified look-ahead weeks a job needs before it reads a likely finish (the owner's pick, 2026-12-08). */
export const LIKELY_FINISH_WEEKS = 4

/** The verified weeks a trade needs before its record is read: one bad week is not a record. */
export const LIKELY_TRADE_WEEKS = 3

/** A trade's weeks on this job: the weeks with a verified mark, and those where every verified mark was done. */
export interface TradeWeeks {
  packageId: string
  done: number
  of: number
}

/**
 * A company's weeks on the jobs we have finished, as `gc_trade_weeks_on_closed_jobs` answers them (PR 2). Our own
 * crew is the row with no company.
 */
export interface TradeRecord {
  /** The company (`gc_companies.id`, a partner's id). Null: our own crew. */
  partnerId: string | null
  done: number
  of: number
  /** The finished jobs those weeks are on. */
  jobs: number
}

/** The function's rows as the kernel reads them. A row that is not one is left out. */
export function tradeRecordFromRows(rows: unknown): TradeRecord[] {
  if (!Array.isArray(rows)) return []
  return rows.flatMap((row): TradeRecord[] => {
    const r = (row ?? {}) as { company_id?: unknown; ours?: unknown; jobs?: unknown; weeks?: unknown; weeks_done?: unknown }
    const ours = r.ours === true
    const partnerId = typeof r.company_id === 'string' && r.company_id ? r.company_id : null
    const of = Number(r.weeks)
    const done = Number(r.weeks_done)
    if ((!ours && partnerId === null) || !Number.isFinite(of) || !Number.isFinite(done) || of <= 0) return []
    return [{ partnerId: ours ? null : partnerId, done: Math.min(Math.max(0, done), of), of, jobs: Math.max(0, Number(r.jobs) || 0) }]
  })
}

/** What the reading takes beside the job itself. */
export interface LikelyFinishMore {
  /** The newest My finish date on the job, when there is one. */
  said?: FinishWord | null
  /** Each company's weeks on finished jobs. Left out: the job's own record alone. */
  record?: TradeRecord[]
}

/** A person's own word on the finish, read as a fact beside the schedule's three (My finish date, punch list #396). */
export interface FinishWord {
  on: string
  name: string
}

export type LikelyFactKey = 'trade' | 'wait' | 'weather'

/** One thing the range read, with the days it adds to the early day and to the late day. */
export interface LikelyFact {
  key: LikelyFactKey
  /** "Harlan Mechanical's weeks done as planned: 6 of 10." */
  words: string
  days: { from: number; to: number }
  /** "adds 3 to 8 days", "adds 2 days", "adds no days". */
  adds: string
}

/** The one thing that would bring the finish back: the trade whose record of weeks moves the finish most. */
export interface LikelyLead {
  packageId: string
  company: string
  trade: string
  /** Its earliest work left on the critical path, else its earliest work left. */
  lineId: string
  label: string
  /** Days of its work left on the critical path. 0: its work has spare days, and its record runs past them. */
  criticalDays: number
  /** Days of all its work left. */
  workDays: number
  weeks: { done: number; of: number }
  /** The finished jobs some of those weeks are on. 0: this job's weeks alone. */
  jobs: number
  /** Our own crew: there is nobody to call. */
  ours: boolean
  words: { head: string; why: string }
}

/** Where the range sits against the contract's day. `reaches`: it starts inside and ends past it. */
export type AgainstContract = 'inside' | 'reaches' | 'past'

export interface LikelyRange {
  kind: 'range'
  /** The Projected finish: the day as the schedule stands today. */
  drawn: string
  from: string
  to: string
  /** The contract's day with signed change orders' days, and where the range sits against it. Null: no substantial completion milestone. */
  contract: { on: string; against: AgainstContract } | null
  /** The range reaches past the contract's day, so the project's chip reads Watch (the owner's pick, 2026-12-08). */
  watch: boolean
  /** Null: no trade's record moves the finish. */
  lead: LikelyLead | null
  facts: LikelyFact[]
  /** How much it read: this job's verified weeks, and the finished jobs behind the trade it read. */
  read: { weeks: number; jobs: number }
  said: { on: string; name: string; words: string } | null
  words: { drawn: string; likely: string; read: string }
}

export interface LikelyEarly {
  kind: 'early'
  drawn: string
  /** Verified weeks so far, and how many it needs. */
  weeks: number
  needs: number
  words: { drawn: string; likely: string }
}

export type LikelyFinish = LikelyRange | LikelyEarly

const daysWords = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`

const weeksWords = (n: number) => `${n} ${n === 1 ? 'week' : 'weeks'}`

/** "Rough in" reads "rough in" inside a sentence. "TPO membrane" and "HVAC" keep their capitals. */
function lowerFirst(label: string): string {
  const second = label.charAt(1)
  return second && second === second.toUpperCase() && second !== second.toLowerCase() ? label : label.charAt(0).toLowerCase() + label.slice(1)
}

/** The marks that count: verified, for a week that has come. */
function verifiedMarks(project: GcProject, today: string) {
  const thisWeek = mondayOf(today)
  return (project.schedule?.lookAhead ?? []).filter((m) => m.verifiedOn && m.weekOf <= thisWeek)
}

/** How many weeks of this job have a verified look-ahead mark. */
export function verifiedWeeks(project: GcProject, today: string): number {
  return new Set(verifiedMarks(project, today).map((m) => m.weekOf)).size
}

/** Each trade's weeks on this job. A week is done as planned when every verified mark of the trade's that week is done. */
export function tradeWeeks(project: GcProject, today: string): TradeWeeks[] {
  const byTrade = new Map<string, Map<string, boolean>>()
  for (const m of verifiedMarks(project, today)) {
    const weeks = byTrade.get(m.packageId) ?? new Map<string, boolean>()
    weeks.set(m.weekOf, (weeks.get(m.weekOf) ?? true) && markState(m) === 'done')
    byTrade.set(m.packageId, weeks)
  }
  return [...byTrade].map(([packageId, weeks]) => ({ packageId, done: [...weeks.values()].filter(Boolean).length, of: weeks.size }))
}

/** The work left on a bar as the projection reads it: the rest from today if under way, the whole of it if not. */
function leftOf(item: ScheduleItem, today: string): number {
  const a = item.activity
  const length = daysBetween(a.start, a.finish) + 1
  return a.start <= today ? Math.max(1, Math.ceil((length * (100 - item.actual)) / 100)) : length
}

function addsWords(days: { from: number; to: number }): string {
  if (days.from === 0 && days.to === 0) return 'adds no days'
  if (days.from === days.to) return `adds ${val('count', daysWords(days.to))}`
  if (days.from < days.to) return `adds ${val('count', `${days.from} to ${daysWords(days.to)}`)}`
  // The fact sits under another at the late day: a wait off the critical path, once a trade's slip passes it.
  return `adds ${val('count', daysWords(days.from))} to the early day and ${val('count', days.to === 0 ? 'none' : String(days.to))} to the late day`
}

/**
 * The likely finish of a job being built. Null: not a job being built, a job closed, or no schedule drawn.
 */
export function likelyFinish(state: GcState, project: GcProject, more: LikelyFinishMore = {}): LikelyFinish | null {
  const said = more.said ?? null
  const past = more.record ?? []
  const schedule = project.schedule
  // A closed job still reads as building, with the day it closed: it has finished, so it has no likely finish.
  if (project.stage !== 'building' || project.closedOn || !schedule || schedule.activities.length === 0) return null
  const today = state.today
  const measures = scheduleMeasures(state, project)
  const drawn = measures.finish
  if (!drawn) return null
  // The drawn day, named as the plan's: the chip above it gives the contract's day (finding 1099).
  const drawnWords = `As drawn, the plan finishes ${val('day', shortDate(drawn.on))}.`

  const weeks = verifiedWeeks(project, today)
  if (weeks < LIKELY_FINISH_WEEKS) {
    return {
      kind: 'early',
      drawn: drawn.on,
      weeks,
      needs: LIKELY_FINISH_WEEKS,
      words: {
        drawn: drawnWords,
        likely: `Too early for a likely finish. It needs ${val('count', `${LIKELY_FINISH_WEEKS} verified weeks`)}, and this job has ${val('count', String(weeks))}.`,
      },
    }
  }

  const open = measures.items.filter((i) => i.actual < 100)
  const left = open.filter((i) => !i.activity.inspection && !i.activity.added && i.pkg)

  // Each fact's days are read through the projection's own walk, so spare days soak up what they can.
  const later = (...parts: Map<string, number>[]): number => {
    const added = new Map<string, number>()
    for (const part of parts) for (const [lineId, days] of part) added.set(lineId, (added.get(lineId) ?? 0) + days)
    const on = added.size === 0 ? drawn.on : (projectedFinish(project, today, added)?.on ?? drawn.on)
    return Math.max(0, daysBetween(drawn.on, on))
  }

  // The trade whose record moves the finish most. Its share of weeks not done as planned stretches each bar it
  // has left: all of that share at the most, half at the least.
  const critical = new Set(measures.critical.map((i) => i.activity.lineId))
  const here = new Map(tradeWeeks(project, today).map((r) => [r.packageId, r]))
  const trades = [...new Set(left.map((i) => i.activity.packageId))].flatMap((packageId) => {
    const items = left.filter((i) => i.activity.packageId === packageId).sort((x, y) => x.activity.start.localeCompare(y.activity.start))
    const first = items[0]
    const pkg = first?.pkg
    if (!first || !pkg) return []
    // The company's weeks on finished jobs join this job's: a trade new to the job is read by its record.
    const partnerId = pkg.selfPerform ? null : pkg.invites.find((i) => i.id === pkg.awardedInviteId)?.partnerId
    const before = partnerId === undefined ? undefined : past.find((r) => r.partnerId === partnerId)
    const mine = here.get(packageId)
    const record = { packageId, done: (mine?.done ?? 0) + (before?.done ?? 0), of: (mine?.of ?? 0) + (before?.of ?? 0) }
    const jobs = before?.jobs ?? 0
    if (record.of < LIKELY_TRADE_WEEKS) return []
    const kept = record.done / record.of
    const most = new Map<string, number>()
    const least = new Map<string, number>()
    for (const item of items) {
      const days = Math.round(leftOf(item, today) * (1 - kept))
      if (days > 0) most.set(item.activity.lineId, days)
      if (days > 1) least.set(item.activity.lineId, Math.floor(days / 2))
    }
    const onPath = items.filter((i) => critical.has(i.activity.lineId))
    return [{ record, jobs, kept, items, first, most, least, moves: later(most), onPath, pathDays: onPath.reduce((n, i) => n + leftOf(i, today), 0), workDays: items.reduce((n, i) => n + leftOf(i, today), 0) }]
  })
  const weakest = [...trades].sort((x, y) => y.moves - x.moves || x.kept - y.kept || y.workDays - x.workDays)[0]

  // What the work waits on, expected after it starts: the days the work cannot start. One whose day has passed
  // with nothing in is late too, with no day to count from until it is given a new one.
  const waitMore = new Map<string, number>()
  const lateWaits = waitRows(state, project)
    .filter((r) => r.state !== 'done' && r.late)
    .flatMap((row) => {
      const arrives = today > row.wait.expectedOn ? today : row.wait.expectedOn
      const held = row.holds.filter((h) => open.some((i) => i.activity.lineId === h.lineId))
      let most = 0
      for (const h of held) {
        const days = Math.max(0, daysBetween(h.start > today ? h.start : today, arrives))
        if (days > (waitMore.get(h.lineId) ?? 0)) waitMore.set(h.lineId, days)
        most = Math.max(most, days)
      }
      return held.length > 0 ? [{ row, days: most }] : []
    })
    .sort((a, b) => b.days - a.days)

  // The weather: the days lost so far as a rate, on the work left of the trades it has stopped.
  const logLost = weatherLostDays(project).filter((d) => d.date <= today)
  const weatherMoves = (schedule.moves ?? []).filter((m) => m.reason === 'weather' && !m.undoneOn)
  const logDays = new Set(logLost.map((d) => d.date)).size
  const moveDays = weatherMoves.reduce((s, m) => s + Math.max(0, daysBetween(m.from.finish, m.to.finish)), 0)
  const lost = Math.max(logDays, moveDays)
  const fromLog = logDays > 0 && logDays >= moveDays
  const stopped = new Set([...logLost.map((d) => d.packageId), ...weatherMoves.flatMap((m) => schedule.activities.filter((a) => a.lineId === m.lineId).map((a) => a.packageId))])
  const began = schedule.activities.reduce((m, a) => (a.start < m ? a.start : m), project.startedOn ?? today)
  const span = Math.max(1, daysBetween(began, today) + 1)
  const weatherMore = new Map<string, number>()
  for (const item of left) {
    if (!stopped.has(item.activity.packageId)) continue
    const days = Math.round((leftOf(item, today) * lost) / span)
    if (days > 0) weatherMore.set(item.activity.lineId, days)
  }

  // Each fact's days on top of the ones before it, so the three add up to the range.
  const none = new Map<string, number>()
  const early = { trade: later(weakest?.least ?? none), waits: later(weakest?.least ?? none, waitMore) }
  const late = { trade: later(weakest?.most ?? none), waits: later(weakest?.most ?? none, waitMore), all: later(weakest?.most ?? none, waitMore, weatherMore) }
  const from = addDays(drawn.on, early.waits)
  const to = addDays(drawn.on, late.all)

  const tradeDays = { from: early.trade, to: late.trade }
  const waitDays = { from: early.waits - early.trade, to: late.waits - late.trade }
  const weatherDays = { from: 0, to: late.all - late.waits }

  const lowerOurs = (company: string) => (company === 'Our own crew' ? 'our own crew' : company)
  const ours = Boolean(weakest?.first.pkg?.selfPerform)
  const tradeWords = !weakest
    ? `No trade with work left has ${val('count', `${LIKELY_TRADE_WEEKS} verified weeks`)} yet.`
    : `${val('name', weakest.first.company)}'s weeks done as planned: ${val('count', `${weakest.record.done} of ${weakest.record.of}`)}${weakest.jobs > 0 ? `, with ${val('count', `${weakest.jobs} finished ${weakest.jobs === 1 ? 'job' : 'jobs'}`)}` : ''}.`
  const worst = lateWaits[0]
  const others = lateWaits.length - 1
  const waitWords = !worst
    ? 'Nothing the work waits on is expected late.'
    : `${val('name', worst.row.wait.title)}, ${
        today > worst.row.wait.expectedOn
          ? `expected ${val('day', shortDate(worst.row.wait.expectedOn))} and not in`
          : `expected ${val('count', daysWords(worst.row.daysLate))} after ${worst.row.holds[0]?.name ?? 'its work'} starts`
      }.${others > 0 ? ` ${val('count', String(others))} more ${others === 1 ? 'is' : 'are'} late too.` : ''}`
  const rate = Math.round((lost / span) * 30)
  const weatherWords =
    lost === 0
      ? `Weather: ${val('count', 'no days')} lost so far.`
      : `Weather: ${val('count', rate === 0 ? 'under 1 day' : daysWords(rate))} lost a month so far, by ${fromLog ? 'the daily log' : "the schedule's moves"}.`

  const facts: LikelyFact[] = [
    { key: 'trade', words: tradeWords, days: tradeDays, adds: addsWords(tradeDays) },
    { key: 'wait', words: waitWords, days: waitDays, adds: addsWords(waitDays) },
    { key: 'weather', words: weatherWords, days: weatherDays, adds: addsWords(weatherDays) },
  ]

  // It leads with the trade only when its record moves the day: a forecast with nothing to press is a worry.
  const lead: LikelyLead | null =
    weakest && tradeDays.to > 0
      ? {
          packageId: weakest.record.packageId,
          company: weakest.first.company,
          trade: weakest.first.trade,
          lineId: (weakest.onPath[0] ?? weakest.first).activity.lineId,
          label: (weakest.onPath[0] ?? weakest.first).label,
          criticalDays: weakest.pathDays,
          workDays: weakest.workDays,
          weeks: { done: weakest.record.done, of: weakest.record.of },
          jobs: weakest.jobs,
          ours,
          words: {
            head: `What would bring it back: ${val('name', `${lowerOurs(weakest.first.company)}'s ${lowerFirst((weakest.onPath[0] ?? weakest.first).label)}`)}.`,
            why: `${
              weakest.pathDays > 0
                ? `It is on the critical path for ${val('count', String(weakest.pathDays))} more ${weakest.pathDays === 1 ? 'day' : 'days'}`
                : `It has ${val('count', daysWords(weakest.workDays))} of work left`
            }, and ${ours ? 'we' : 'they'} have done ${val('count', `${weakest.record.done} of ${weeksWords(weakest.record.of)}`)} as planned.`,
          },
        }
      : null

  const contractOn = measures.contract?.on ?? null
  const against: AgainstContract | null = contractOn === null ? null : to <= contractOn ? 'inside' : from > contractOn ? 'past' : 'reaches'
  const contractWords =
    contractOn === null || against === null
      ? ''
      : against === 'inside'
        ? `, inside the contract's ${val('day', shortDate(contractOn))}`
        : against === 'past'
          ? `, past the contract's ${val('day', shortDate(contractOn))}`
          : `, which reaches past the contract's ${val('day', shortDate(contractOn))}`
  const likely =
    late.all === 0
      ? `Its record adds no days${contractWords.replace(', which reaches past', ', past')}.`
      : from === to
        ? `More likely ${val('day', shortDate(to))}${contractWords}.`
        : `More likely ${val('day', shortDate(from))} to ${val('day', shortDate(to))}${contractWords}.`

  return {
    kind: 'range',
    drawn: drawn.on,
    from,
    to,
    contract: contractOn !== null && against !== null ? { on: contractOn, against } : null,
    watch: against === 'past' || against === 'reaches',
    lead,
    facts,
    read: { weeks, jobs: weakest?.jobs ?? 0 },
    said: said ? { on: said.on, name: said.name, words: `${val('name', said.name)} says ${val('day', shortDate(said.on))}.` } : null,
    words: { drawn: drawnWords, likely, read: `It read ${val('count', `${weeks} verified weeks`)} of this job.` },
  }
}
